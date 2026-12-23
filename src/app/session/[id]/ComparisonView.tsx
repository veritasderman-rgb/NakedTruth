'use client';

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { generateNextSession } from "../../actions/session";
import { categoryLabelKey, computeScore, matchLevel } from "@/lib/scoring";
import { fmt, localePath, type Locale } from "@/lib/i18n";
import type { QuizContent } from "@/lib/quiz-content";
import { ChevronRight, BarChart3, Share2 } from "lucide-react";

function parseScaleLabels(prompt: string, t: QuizContent): { low: string; high: string; cleanPrompt: string } {
  const match = prompt.match(/\(1\s*=\s*(.+?),\s*5\s*=\s*(.+?)\)\s*$/);
  if (match) {
    return { low: match[1].trim(), high: match[2].trim(), cleanPrompt: prompt.replace(match[0], '').trim() };
  }
  return { low: t.scaleLow, high: t.scaleHigh, cleanPrompt: prompt };
}

function formatValue(val: any, kind: string, t: QuizContent, labels?: { low: string; high: string } | null) {
  if (val === null || val === undefined) return t.noAnswer;
  if (kind === 'yes_no') return val === 'true' ? t.yes : t.no;
  if (kind === 'frequency_1_5') {
    const n = parseInt(val);
    if (n === 1) return labels?.low ?? t.scaleLow;
    if (n === 5) return labels?.high ?? t.scaleHigh;
    return `${n}/5`;
  }
  return val;
}

export default function ComparisonView({ session, questions, answers, myUserId, token, locale, t }: { session: any, questions: any[], answers: any[], myUserId: string, token: string, locale: Locale, t: QuizContent }) {
  const [generating, setGenerating] = useState(false);
  const [revealedCount, setRevealedCount] = useState(0);
  const [showSummary, setShowSummary] = useState(false);

  const partnerAId = session.partner_a_user_id;
  const partnerBId = session.partner_b_user_id;

  // Compute match stats
  const questionData = questions.map((q) => {
    const question = q.questions;
    const ansA = answers.find((a: any) => a.question_id === question.id && a.user_id === partnerAId);
    const ansB = answers.find((a: any) => a.question_id === question.id && a.user_id === partnerBId);
    const valA = ansA?.answer_yes_no?.toString() ?? ansA?.answer_frequency?.toString() ?? ansA?.answer_text;
    const valB = ansB?.answer_yes_no?.toString() ?? ansB?.answer_frequency?.toString() ?? ansB?.answer_text;
    const isMatch = valA === valB && valA !== null && valA !== undefined && question.kind !== 'short_answer';
    const labels = question.kind === 'frequency_1_5' ? parseScaleLabels(question.prompt, t) : null;
    const displayPrompt = labels ? labels.cleanPrompt : question.prompt;
    return { question, valA, valB, isMatch, labels, displayPrompt };
  });

  // Headline + per-category stats from the shared scoring module so the
  // comparison view, share page and OG image always agree.
  const score = computeScore(questions.map((q: any) => q.questions), answers, partnerAId, partnerBId);
  const matchPercent = score.percent;
  const matchCount = score.matchCount;
  const comparableTotal = score.total;
  const label = matchLevel(matchPercent);
  const labelText = t[`level${label.level}`];

  const allRevealed = revealedCount >= questions.length;

  // Show summary after all revealed
  useEffect(() => {
    if (allRevealed && !showSummary) {
      const timer = setTimeout(() => setShowSummary(true), 400);
      return () => clearTimeout(timer);
    }
  }, [allRevealed, showSummary]);

  const handleRevealNext = () => {
    if (revealedCount < questions.length) {
      setRevealedCount(prev => prev + 1);
    }
  };

  const handleRevealAll = () => {
    setRevealedCount(questions.length);
  };

  const handleNextSession = async () => {
    setGenerating(true);
    try {
      await generateNextSession(session.id, token);
    } catch (error) {
      console.error(error);
      setGenerating(false);
    }
  };

  const handleShare = async () => {
    const text = fmt(t.shareResultText, { p: matchPercent, label: labelText });
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    // Share the privacy-safe results landing (aggregate numbers only, no answers)
    // so the link renders a tempting OG card and funnels viewers into their own quiz.
    const url = `${origin}${localePath(locale, `/share?p=${matchPercent}&m=${matchCount}&t=${comparableTotal}`)}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: 'NakedTruth', text, url });
      } catch { /* cancelled */ }
    } else {
      navigator.clipboard.writeText(`${text} ${url}`);
    }
  };

  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12">
      {/* Header with score teaser */}
      <header className="mb-8 text-center">
        <h1 className="text-3xl font-bold">{t.resultsTitle}</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          {t.resultsLead}
        </p>

        {/* Progress bar */}
        <div className="mt-6 space-y-2">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{fmt(t.revealed, { i: revealedCount, n: questions.length })}</span>
            {!allRevealed && (
              <button onClick={handleRevealAll} className="underline hover:text-foreground transition-colors">
                {t.revealAll}
              </button>
            )}
          </div>
          <Progress value={(revealedCount / questions.length) * 100} className="h-2" />
        </div>
      </header>

      {/* Questions - progressive reveal */}
      <div className="space-y-4">
        {questionData.map((item, index) => {
          const isRevealed = index < revealedCount;

          if (!isRevealed) {
            // Show the "reveal next" button only on the first hidden card
            if (index === revealedCount) {
              return (
                <button
                  key={item.question.id}
                  onClick={handleRevealNext}
                  className="w-full group"
                >
                  <Card className="border-dashed border-2 border-muted-foreground/20 bg-muted/30 hover:bg-muted/50 hover:border-muted-foreground/40 transition-all cursor-pointer">
                    <CardContent className="flex items-center justify-center gap-2 py-8">
                      <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-foreground transition-colors" />
                      <span className="text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors">
                        {fmt(t.revealQuestion, { n: index + 1 })}
                      </span>
                    </CardContent>
                  </Card>
                </button>
              );
            }
            return null; // Hide remaining unrevealed cards
          }

          return (
            <div
              key={item.question.id}
              className="animate-in fade-in slide-in-from-bottom-4 duration-500"
              style={{ animationDelay: `${Math.min(index * 50, 200)}ms`, animationFillMode: 'backwards' }}
            >
              <Card className={`transition-all ${item.isMatch ? "border-emerald-500/40 bg-emerald-500/10" : "border-none shadow-sm"}`}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold text-muted-foreground">
                        {index + 1}
                      </span>
                      <CardTitle className="text-base font-medium leading-snug">{item.displayPrompt}</CardTitle>
                    </div>
                    {item.isMatch && (
                      <Badge variant="secondary" className="bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/20 border-none shrink-0">
                        {t.match}
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-6 pt-2 border-t border-muted/50">
                    <div className="space-y-1">
                      <span className="text-[9px] uppercase tracking-wider font-bold text-muted-foreground/70">{t.partnerA}</span>
                      <p className="text-sm font-semibold text-foreground/90">{formatValue(item.valA, item.question.kind, t, item.labels)}</p>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[9px] uppercase tracking-wider font-bold text-muted-foreground/70">{t.partnerB}</span>
                      <p className="text-sm font-semibold text-foreground/90">{formatValue(item.valB, item.question.kind, t, item.labels)}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          );
        })}
      </div>

      {/* Summary card — appears after all revealed */}
      {allRevealed && (
        <div className={`mt-10 transition-all duration-700 ${showSummary ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <Card className="border-2 border-primary/20 bg-primary/5 shadow-lg">
            <CardContent className="py-8 text-center space-y-4">
              <BarChart3 className="h-8 w-8 mx-auto text-primary" />
              <div>
                <p className="text-5xl font-bold text-primary">{matchPercent}%</p>
                <p className="text-sm text-muted-foreground mt-1">
                  {fmt(t.matchIn, { m: matchCount, t: comparableTotal })}
                </p>
              </div>
              <p className="text-lg font-semibold" style={{ color: label.color }}>
                {labelText}
              </p>

              {/* Per-category breakdown */}
              {score.categories.length > 1 && (
                <div className="space-y-2 pt-2 text-left">
                  {score.categories.map((cat) => (
                    <div key={cat.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground/80">{t[categoryLabelKey(cat.key)]}</span>
                        <span className="text-muted-foreground">
                          {cat.percent}% · {cat.matchCount}/{cat.total}
                        </span>
                      </div>
                      <Progress value={cat.percent} className="h-1.5" />
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 pt-4">
                <Button
                  className="flex-1 h-12 text-base shadow-lg"
                  onClick={handleNextSession}
                  disabled={generating}
                >
                  {generating ? t.generating : t.nextRound}
                </Button>
                <Button
                  variant="outline"
                  className="flex-1 h-12 text-base"
                  onClick={handleShare}
                >
                  <Share2 className="h-4 w-4 mr-2" />
                  {t.shareResult}
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground">
                {t.nextRoundNote}
              </p>
            </CardContent>
          </Card>
        </div>
      )}
    </main>
  );
}
