# NakedTruth

Testy a porovnání pro páry i jednotlivce. Next.js 15 (App Router), React 19, TypeScript, Tailwind, Neon Postgres.

- **Kinkometr** (`/kinkometr`) — anonymní solo test. 23 oblastí („pohárů“) v pěti skupinách se plní podle odpovědí. První kolo je krátké a mírné, druhé jde u vybraných pohárů do hloubky a měří i směr (dávat / přijímat). Výsledek nabídne aktivity, polohy, místa a tipy, kde potkat podobně naladěné lidi. Poháry jde porovnat s partnerem přes pozvánku; porovnání ukáže jen to, na čem se oba shodnou.
- **Párový kvíz naslepo** (`/`) — oba partneři odpoví zvlášť na stejné otázky, odpovědi se odhalí až po dokončení obou.

## Languages

The whole site exists in Czech, English, German, French and Spanish: Kinkometr, the blind couples quiz (interface, 330 questions, e-mails) and the share page. Czech is the source language. Wording lives in `src/lib/kink-content/` and `src/lib/quiz-content/`; question translations are in `db/seed_question_translations.sql` and are loaded in the viewer's language, so two partners can answer the same session in different languages.

## Payments

Stripe Checkout, enabled by `STRIPE_SECRET_KEY`:

- **Detailed Kinkometr report** (`/kinkometr/rozbor/[id]`, 79 Kč / 3.49 €) — unlocked per result. The report page verifies the payment with Stripe on return, so it works without a webhook; the webhook unlocks it too if configured.
- **Premium packs** for the couples quiz (29 Kč / 1.49 €) — also verified with Stripe on return. The webhook (`STRIPE_WEBHOOK_SECRET`) is the safety net for buyers who close the tab before returning.
- **Tip jar** (`/api/tip`) — no webhook needed.

## Legal pages, consent and measurement

- `/podminky` (terms) and `/soukromi` (privacy policy), Czech and English; other languages read the English text. **Fill in `src/lib/operator.ts`** — until then both pages show a warning that the operator's details are missing.
- Answers are data about sex life, so each test asks for explicit consent before the first answer, and each purchase for consent to immediate delivery of digital content.
- A result can be erased by its owner ("Delete my result"); the daily cron removes everything older than 24 months.
- Usage is measured with anonymous daily counters in the `events` table (no cookies, no IP, no visitor id). Overview at `/stats?key=<STATS_KEY>`; without `STATS_KEY` the page does not exist.

- Purchases are confirmed by e-mail from the app (`src/lib/purchase.ts`, `src/lib/mail.ts`); this needs `RESEND_API_KEY` and a verified sender in `EMAIL_FROM`.
- A second paid product, the couple report (`/kinkometr/parovy-rozbor/...`), is sold from the comparison page; one payment unlocks it for both partners.
- A result's owner can have the link e-mailed; `/obnova` mails every link stored for an address. An unfinished test resumes from the browser's local storage.
- `/bdsm-test`, `/kink-test` and `/dom-sub-test` are search landing pages in all five languages. `/kinkometr/sdilet` is the public share page; its image comes from `/api/og/kink`.

- VIP codes unlock paid content without payment, for testing and for reviewers. The owner creates them on `/stats?key=<STATS_KEY>`; a recipient opens `/vip/<code>` once and then unlocks with one click on any paywall.

## Run locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in `DATABASE_URL` (pooled connection string from the Neon console).
3. Create the schema and seed the question bank (idempotent, runs over HTTPS):
   ```bash
   npm run db:setup
   ```
4. Start dev server:
   ```bash
   npm run dev
   ```

## Structure

- `src/app` - App Router pages, server actions (`actions/`) and API routes
- `src/app/kinkometr` - Kinkometr test, result and comparison pages
- `src/components/ui` - Shadcn-compatible UI primitives
- `src/lib/db.ts` - Neon client (`getSql()`), server-side only
- `src/lib/kink.ts` - Kinkometr structure and scoring (language-neutral)
- `src/lib/kink-content/` - all Kinkometr wording, one file per language (`cs` is the source)
- `src/lib/extra-content/` - wording for e-mails, sharing, the couple report and the landing pages
- `src/lib/i18n.ts`, `src/middleware.ts` - locales: Czech at the root, `/en`, `/de`, `/fr`, `/es` as prefixes
- `db/schema.sql`, `db/seed_questions.sql` - database schema and question bank
