'use client';

import { useState, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitAnswers } from "../../actions/session";
import { fmt, localePath, type Locale } from "@/lib/i18n";
import { track } from "@/lib/track";
import type { QuizContent } from "@/lib/quiz-content";

// Unfinished answers are kept in this browser only, under the participant's own
// token, so a reload or a closed tab does not throw them away.
const PROGRESS_PREFIX = 'nt_quiz_progress_';
const PROGRESS_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

// Answers to the first questions, in order. Null when there is nothing usable.
function readProgress(key: string, questions: any[]): any[] | null {
  try {
    const p = JSON.parse(window.localStorage.getItem(key) ?? 'null');
    if (!p || !Array.isArray(p.answers) || p.answers.length === 0) return null;
    if (Date.now() - p.at > PROGRESS_MAX_AGE) {
      window.localStorage.removeItem(key);
      return null;
    }
    const fits = p.answers.length <= questions.length && p.answers.every((a: any, i: number) => a?.questionId === questions[i].id && typeof a.value === 'string');
    return fits ? p.answers : null;
  } catch {
    return null;
  }
}

function writeProgress(key: string, answers: any[]) {
  try {
    if (answers.length === 0) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify({ at: Date.now(), answers }));
  } catch {
    // storage full or blocked: the quiz still works, it just cannot resume
  }
}

export default function QuestionnaireForm({ sessionId, token, questions, t, locale }: { sessionId: string, token: string, questions: any[], t: QuizContent, locale: Locale }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<any[]>([]);
  const [currentValue, setCurrentValue] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Answers are about sex life: explicit consent is needed before the first one.
  const [consent, setConsent] = useState(false);

  const progressKey = PROGRESS_PREFIX + token;

  // Pick up where this browser left off. Saved answers imply the consent, which
  // is required before the first of them. A fully answered quiz whose submit
  // failed reopens on its last question.
  useEffect(() => {
    const saved = readProgress(progressKey, questions);
    if (!saved) return;
    const index = Math.min(saved.length, questions.length - 1);
    setAnswers(saved.slice(0, index));
    setCurrentIndex(index);
    setCurrentValue(saved[index]?.value ?? null);
    setConsent(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progressKey]);

  const currentQuestion = questions[currentIndex];
  const progress = ((currentIndex) / questions.length) * 100;

  const parseScaleLabels = useCallback((prompt: string): { low: string; high: string; cleanPrompt: string } => {
    const match = prompt.match(/\(1\s*=\s*(.+?),\s*5\s*=\s*(.+?)\)\s*$/);
    if (match) {
      return {
        low: match[1].trim(),
        high: match[2].trim(),
        cleanPrompt: prompt.replace(match[0], '').trim(),
      };
    }
    return { low: t.scaleLow, high: t.scaleHigh, cleanPrompt: prompt };
  }, [t]);

  const scaleLabels = currentQuestion.kind === 'frequency_1_5'
    ? parseScaleLabels(currentQuestion.prompt)
    : null;

  const handleNext = () => {
    setError(null);
    const newAnswers = [...answers, {
      questionId: currentQuestion.id,
      kind: currentQuestion.kind,
      value: currentValue
    }];
    writeProgress(progressKey, newAnswers);

    if (currentIndex < questions.length - 1) {
      setAnswers(newAnswers);
      setCurrentIndex(currentIndex + 1);
      setCurrentValue(null);
    } else {
      handleSubmit(newAnswers);
    }
  };

  const handleBack = () => {
    if (currentIndex > 0) {
      setError(null);
      const prevAnswer = answers[answers.length - 1];
      setCurrentValue(prevAnswer?.value ?? null);
      setAnswers(answers.slice(0, -1));
      writeProgress(progressKey, answers.slice(0, -1));
      setCurrentIndex(currentIndex - 1);
    }
  };

  const handleSubmit = async (finalAnswers: any[]) => {
    setSubmitting(true);
    setError(null);
    try {
      await submitAnswers(sessionId, token, finalAnswers);
      writeProgress(progressKey, []);
      track('quiz_submitted');
      window.location.reload();
    } catch (err: any) {
      console.error(err);
      setError(t.submitError);
      setSubmitting(false);
    }
  };

  const isLastQuestion = currentIndex >= questions.length - 1;
  const canProceed = consent && currentValue !== null && (currentQuestion.kind !== 'short_answer' || currentValue.trim().length > 0);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-6 py-12">
      <div className="w-full space-y-4">
        <div className="flex justify-between items-end">
          <span className="text-xs font-medium text-muted-foreground">{fmt(t.questionOf, { i: currentIndex + 1, n: questions.length })}</span>
          <span className="text-xs font-medium text-muted-foreground">{Math.round(progress)}%</span>
        </div>
        <Progress value={progress} className="h-2" />

        <Card className="mt-8 border-none shadow-lg">
          <CardHeader>
            <CardTitle className="text-xl leading-tight font-semibold">
              {scaleLabels ? scaleLabels.cleanPrompt : currentQuestion.prompt}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {currentQuestion.kind === 'yes_no' && (
              <RadioGroup value={currentValue || ""} onValueChange={setCurrentValue} className="flex flex-col space-y-3">
                <Label htmlFor="yes" className="flex items-center space-x-2 rounded-lg border p-4 hover:bg-accent cursor-pointer transition-colors">
                  <RadioGroupItem value="true" id="yes" />
                  <span className="font-medium">{t.yes}</span>
                </Label>
                <Label htmlFor="no" className="flex items-center space-x-2 rounded-lg border p-4 hover:bg-accent cursor-pointer transition-colors">
                  <RadioGroupItem value="false" id="no" />
                  <span className="font-medium">{t.no}</span>
                </Label>
              </RadioGroup>
            )}

            {currentQuestion.kind === 'frequency_1_5' && (
              <RadioGroup value={currentValue || ""} onValueChange={setCurrentValue} className="flex flex-col space-y-3">
                {[1, 2, 3, 4, 5].map((val) => (
                  <Label key={val} htmlFor={`f-${val}`} className="flex items-center space-x-2 rounded-lg border p-3 hover:bg-accent cursor-pointer transition-colors">
                    <RadioGroupItem value={val.toString()} id={`f-${val}`} />
                    <span className="font-medium">
                      {val === 1 ? scaleLabels!.low : val === 5 ? scaleLabels!.high : val}
                    </span>
                  </Label>
                ))}
              </RadioGroup>
            )}

            {currentQuestion.kind === 'short_answer' && (
              <Textarea
                placeholder={t.answerPlaceholder}
                value={currentValue || ''}
                onChange={(e) => setCurrentValue(e.target.value)}
                className="min-h-[150px] resize-none"
              />
            )}

            {currentIndex === 0 && (
              <label className="flex cursor-pointer items-start gap-3 text-xs text-muted-foreground">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" />
                <span>
                  {t.consent}{' '}
                  <a href={localePath(locale, '/soukromi')} target="_blank" rel="noopener" className="underline">
                    {t.privacyLink}
                  </a>
                </span>
              </label>
            )}

            {error && (
              <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
                {error}
              </div>
            )}
          </CardContent>
          <CardFooter className="flex gap-3">
            {currentIndex > 0 && (
              <Button
                variant="outline"
                className="h-12"
                onClick={handleBack}
                disabled={submitting}
              >
                {t.back}
              </Button>
            )}
            <Button
              className="flex-1 h-12 text-base"
              onClick={handleNext}
              disabled={!canProceed || submitting}
            >
              {isLastQuestion
                ? (submitting ? t.sending : t.finishRound)
                : t.nextQuestion}
            </Button>
          </CardFooter>
        </Card>
      </div>
    </main>
  );
}
