# LUNARA

One record for Nigerian grassroots football: fixtures in one tap, results from the
pitch, and a public page that stays correct by itself.

This repository is the **P0 pilot** from the LUNARA PRD: the organiser console and the
public pages, built mobile-first on Next.js App Router + TypeScript. The database layer
is Postgres-compatible SQL running on embedded [PGlite](https://pglite.dev) locally and
on any standard Postgres server in production, with no rewrite.

## Run it locally

```bash
npm install
cp .env.example .env.local   # optional for local development
npm run dev                  # http://localhost:3000
```

The first request creates `./.data/lunara` and applies `src/lib/schema.ts`.

There is no seeded content and no demo login. Sign in with a real Nigerian mobile
number, receive a one-time code, and your organisation is created on first verify. In
local development, set `DEV_SHOW_OTP=1` in `.env.local` to show the code on screen when
no Termii key is configured; this is ignored in production.

Other scripts:

```bash
npm run typecheck
npm test
npm run build
npm run db:purge-demo   # one-time cleanup for databases created before v1
```

Once the server is running, `GET /api/health` reports the database dialect and which
services (SMS, Paystack) are configured.

## What is implemented

**Organiser console (`/app`)**

- Phone OTP sign-in with resend cooldown, attempt limits and hashed, expiring codes.
- Organisation settings (name, owner profile) and a full audit log of every write.
- Tournament create/update, draft → published → live → completed → archived, with draft
  deletion and archive-instead-of-delete for published competitions.
- Teams (bulk paste one name per line), inline rename, and squad paste/removal with
  optional number, position, date of birth and captain marker.
- Fixture generation for all 13 PRD formats: single/double/split league, league with
  play-offs, single/double/two-legged knockout, group + knockout, group + two-legged
  knockout, Swiss, multi-group league, custom manual and festival.
- Pitch-side match console with optimistic scoring, event tagging (goal, own goal,
  assist, yellow, red), offline IndexedDB queue and idempotent replay through
  `POST /api/results`.
- Knockout progression: winners fill the next fixture, byes advance automatically, and
  penalty shoot-outs are supported for drawn ties.
- Entry fees per team, per-team payment links, cash/transfer/Paystack recording, and
  LUNARA fee split shown to the organiser and the payer.
- Organiser audit events for every write.

**Payments (public `/pay/[token]`, `/pay/t/[slug]`)**

- A team opens its own payment link, picks cash, bank transfer or card, and creates a
  pending payment intent.
- Cash and transfer are confirmed by the organiser in the console; card payments are
  verified through Paystack and never touch LUNARA storage.
- Every payment is split into the LUNARA developer fee and the organiser's net amount,
  and `fee_ledger` stays the authoritative paid total. Confirmation is idempotent.

**Public pages (`/t/[slug]`, `/t/[slug]/m/[matchNo]`)**

- Derived league table, knockout bracket, fixtures/results, top scorers and next match.
- Match page with scoreboard, event timeline and fan score prediction.
- Predictions lock at kickoff; exact score = 3 points, correct outcome = 1; leaderboard
  is computed from completed results.
- Share links (copy + WhatsApp), Open Graph metadata, and share copy that includes the
  LUNARA payment link for the team.
- Privacy: player profiles are private by default; minors are shown by initials unless a
  guardian opt-in is recorded. Nothing about a minor is exposed by default.

## Architecture

- `src/lib/schema.ts` — Postgres schema (orgs, users, tournaments, teams, players,
  registrations, fixtures, match events, fee entries, audit events, consent records,
  predictions, payments, payment links, OTP codes).
- `src/lib/db.ts` — one database surface (`q` / `one` / `tx`) backed by an embedded PGlite
  instance locally or a pooled `pg` connection when `DATABASE_URL` is set.
- `src/lib/config.ts` — validated environment access and production guards.
- `src/lib/auth.ts` — signed session cookie, `requireOrganizer`, session versioning.
- `src/lib/otp.ts` — hashed phone codes, resend cooldown, attempt limits, Termii SMS.
- `src/lib/results.ts` — transactional result recording, event replacement, knockout
  recomputation, idempotency.
- `src/lib/standings.ts` — derived standings, form, scorers, prediction scoring,
  winner resolution. No counters are stored.
- `src/lib/format/` — format definitions and fixture generators for all 13 formats.
- `src/lib/payments.ts` — payment intents, LUNARA fee split, Paystack verify/webhook.
- `src/lib/actions.ts` — organiser server actions (authorisation checked server-side).
- `src/app/api/health/route.ts` — database and service readiness.
- `src/app/api/results/route.ts` — idempotent result endpoint used by the console queue.
- `src/app/api/payments/*` — intent creation, callback verification and webhook.

### Deploying with Postgres

1. Provision a Postgres database and set `DATABASE_URL` (and `DATABASE_SSL=true` when the
   provider requires TLS). The schema is applied automatically on first connection.
2. Set `SESSION_SECRET` to at least 32 random characters, `APP_URL` to the public origin,
   `TERMII_API_KEY`/`TERMII_SENDER_ID` for real SMS, and Paystack keys for cards.
   `AUTH_MODE=otp` is the default. `AUTH_MODE=phone` temporarily skips OTP and lets a
   phone number sign in directly; use it only for a short pilot and switch back to `otp`
   as soon as possible.
3. Leave `DEV_SHOW_OTP` unset; it is ignored when `NODE_ENV=production`.
4. Run `npm run build && npm start`. Verify `GET /api/health` returns `ok: true`.
5. Add RLS policies keyed on the session user and organisation before exposing the
   database publicly. Server actions currently enforce access in application code.

## Notes and limits

- Payments are record-only for cash and transfer. LUNARA is a ledger; it never holds
  funds. Card data is handled by Paystack and is never stored.
- Organiser settlement is net of the LUNARA platform fee (default 5% per tournament).
- Coaches do not have accounts in P0.
- Group-stage and two-legged formats are exposed in the console and the public bracket.
- Public visibility currently keys off `players.public_visible`; `consent_records` is
  modelled for the guardian opt-in workflow but the consent UI is not built yet.
- There is no seeded data. Every account, organisation, team and result is created by a
  real user through the console.
