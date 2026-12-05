# Development Log

## 2026-11-18 — Week 1: scaffold + engine core

**Closes:** FR-20–23 (retention), FR-30–32 (mastery), FR-40–43 (stage + strategies), engine portions of Objectives 2–4. NFR-08 (engine unit coverage ≥ 80%), NFR-09 (seeded reproducibility).

### Done
- **Repo scaffold (SPEC §3.3):** npm workspaces (`shared`, `server`), TypeScript project references, strict `tsconfig`, Vitest config with a per-file coverage gate on `src/engine`. Placeholder dirs for `client/`, `simulation/`, and the Week 2 server layers.
- **Shared schemas (`shared/src`):** Zod schemas + types for the eight §4 collections (`domain.ts`), the engine-facing `LearnerSnapshot` / `MemoryState` / `SkillState` / `PlannedItem` and config constants (`engine.ts`), and the authored-content schema (`content.ts`).
- **Engine core (`server/src/engine`), pure functions, `now` passed in:**
  - `grading.ts` — §5.1 answer → SM-2 quality (0–5).
  - `scheduler.ts` — §5.2 SM-2 interval/ease update; `newMemory`.
  - `retention.ts` — §5.3 half-life retention, 14-day projection (FR-23), display bands.
  - `mastery.ts` — §5.4 BKT update, status thresholds, prerequisite availability.
  - `stage.ts` — §5.5 learning-stage state machine (first-match-wins).
  - `strategies/adaptive.ts` + `pools.ts` — §5.6 pools, stage proportions, quota rounding, fill-forward, exposure filter, concept cap, seeded shuffle, reasons.
  - `strategies/static.ts` — §5.7 fixed-sequence baseline on the same interface.
  - `rng.ts` — mulberry32 PRNG + seeded Fisher–Yates (no dependency).
- **Content (§10):** authored slice — `hiragana-vowels.json` (5 vowel kana, both directions) and `n5-numbers.json` (5 numbers, both directions), validated by the content schema.
- **Tests (Vitest):** 65 tests across 10 files — worked examples for SM-2 and BKT, grading boundaries, retention (incl. the 0.5-at-interval property), stage rules, both strategies, RNG determinism, content validation, and the §11 property tests (retention ∈ [0,1], mastery ∈ [0,1], session ≤ N).

### Results
- `npm test`: 65 passing.
- Engine coverage: 99.73% statements / 93.93% branches (NFR-08 floor is 80%).
- `tsc -b`: clean.

### Decisions (approved before coding)
- SM-2 implemented exactly as §5.2 pseudocode; `Math.round` for interval and quota rounding.
- BKT returns the post-transition `pL`; status classified from it.
- `stage(snapshot, now, n)`; Adaptive Review fires when `dueCount ≥ 0.4·n`.
- Pool quotas: `round(N·share)` per pool, then adjust the largest-share pool so quotas sum to N before fill-forward.
- Reproducibility via in-engine mulberry32; no runtime deps beyond `zod`.
- `LearnerSnapshot` carries `recentlyShownQuestionIds` (last 2 sessions) and optional `lastShownByConcept`; times as epoch-ms numbers inside the engine.
- Week 1 ships a content slice (10 concepts); full 46+50 bank deferred to Week 2 with the seed script.

### Next (Week 2)
Mongoose models + repositories, auth, practice API, and the seed script that loads `content/*.json` and authors the full hiragana + N5 bank.

## 2026-11-18 — Week 2: persistence, auth, practice API, seed

**Closes:** FR-01/FR-02 (accounts + roles, via Clerk — see deviation), FR-03 (profile), FR-10/FR-12/FR-13 (attempt/session/exposure records), FR-21/FR-30 (SM-2 + BKT persisted on each answer), FR-40–43 (practice API builds sessions). NFR-04 (input validation, secrets in env), NFR-05 (per-learner isolation + role gate).

### Done
- **Shared schemas extended (`shared/src`):** added `User`, `PracticeSession` (+ plan/summary), `QuestionExposure` to `domain.ts`; new `api.ts` with the §9 request/response contracts (`CreateSession*`, `SubmitAnswer*`, `FinishSession*`, `PublicQuestion`, `MeResponse`, `UpdateProfile*`, `ApiError`). `PublicQuestion` deliberately omits `answer`/`explanation` so the plan never leaks answers to the client.
- **Config (`server/src/config.ts`):** Zod-validated env; fails fast on bad config; `requireClerk()` guards the keys only where live auth runs (so tests/simulation can import server code without Clerk). `.env.example` documents every var.
- **Mongoose models (`server/src/db/models`):** all eight §4 collections, hand-written, with the §4 unique indexes (`(userId, conceptId)`, `(userId, skillId)`, `(userId, questionId)`, unique `email`/`clerkUserId`). Model reuse guard for repeated test connections.
- **Repositories (`server/src/repositories`):** thin per-collection data access — the only non-seed code touching Mongoose. `buildSnapshot(userId)` projects stored records into the pure `LearnerSnapshot` (Date → epoch-ms), recomputing skill status from stored `pMastery` so the snapshot is internally consistent. Engine still touches no I/O (NFR-08 preserved).
- **Services (`server/src/services/practice.service.ts`):** the §3.4 one-answer flow — grade (§5.1) → SM-2 (§5.2) → BKT (§5.4) → persist Attempt + Memory + Coverage. `createSession` runs stage + strategy and records exposures; `finishSession` writes the summary. Ownership checks raise `ForbiddenError` (NFR-05).
- **Middleware (`server/src/middleware`):** `requireAuth` (injectable Clerk resolver → JIT user provisioning), `requireRole` (NFR-05), `validateBody` (Zod), and the single §9 error envelope `{ error: { code, message } }`.
- **App + entrypoint (`server/src/app.ts`, `index.ts`):** Express app factory (resolver injectable for tests), CORS for the client origin, `/api/v1` routes behind auth; production wires `clerkMiddleware()` and connects to Atlas. Backend is stateless (all state in Atlas) so Render free-tier sleep/restart loses nothing.
- **Seed (`server/src/db/seed.ts`):** reads every `content/*.json`, validates with the Zod `ContentFile` schema, fills defaults, upserts skills + questions. Idempotent.
- **Tests (Vitest):** +21 tests — a Zod↔Mongoose parity suite (field sets must agree; asserts the Clerk deviation), config validation, and an in-memory-MongoDB integration suite covering JIT provisioning, `/me` read/update, the full session→answer→finish flow, answer-leak protection, session-size cap, and cross-learner isolation (403).

### Results
- `npm test` (full, incl. integration): **86 passing** (was 65). Engine coverage unchanged at 99.73% / 93.93% (NFR-08).
- `tsc -b`: clean.

### Tech-stack decisions (approved this session)
- **DB:** MongoDB Atlas (free M0) + Mongoose.
- **Validation:** Zod is the single source of truth; Mongoose hand-written; a parity test prevents drift (not auto-generated).
- **Auth:** Clerk (Google login).
- **Hosting:** backend on Render (free), frontend on Vercel (free). Backend kept stateless for Render's sleep/restart.

### Deviation from the spec (approved)
- **Auth:** SPEC §9 / NFR-04 specify local email+password with bcrypt + JWT and `/auth/register` + `/auth/login`. This build delegates identity to **Clerk** (Google login) instead. Consequences: `users.passwordHash` is removed in favour of `clerkUserId`; the `/auth/*` routes are not implemented (Clerk hosts sign-in); `requireAuth` verifies the Clerk session and provisions the local `User` on first login. NFR-04's *input validation / secrets-in-env* and NFR-05's *per-learner isolation + educator role gate* are still honoured server-side. Recorded in `docs/SOURCES.md`.

### Deferred
- **Full content bank (decision #12):** the seed loads whatever is in `content/*.json`; the authored bank is still the Week 1 slice (10 concepts). Authoring the full 46 hiragana + ~50 N5 words is the one outstanding Week 2 content item and its own focused pass.

### Next (Week 3)
Client: login (Clerk React), practice screen, learner dashboard with plain-language text; insight service.

---

## 2026-11-18 — Proposal cross-check + SPEC alignment to Clerk

### Why
Checked whether the Clerk auth decision conflicts with the documents actually submitted to the university, then aligned the internal spec to match the build.

### Proposal cross-check (docs reviewed)
Extracted and searched all three submitted documents for any auth/security mechanism:
- **CHH_PPF.docx** (Project Proposal Form) — only says learners "register and log in **securely**" and admins "manage user accounts". No mechanism named.
- **TP080141ChanHaoHean_IR.pdf** (144 pp Initial Report) — auth mentioned only generically (Express handles "authentication processes"; Zustand holds "authentication information"; "register and manage profile"). No bcrypt, JWT, email/password, or named login method.
- **AI-Driven…System.pdf** — no auth/security content at all.

**Finding:** the bcrypt + JWT + email/password detail existed **only** in the internal `SPEC.md`, never in anything submitted. Clerk therefore conflicts with nothing the university received; it only diverged from the self-written spec. DB choice (MongoDB) in the IR is unchanged (kept via Atlas).

### SPEC.md changes (v0.1 → v0.2)
- Document status line bumped to v0.2 with a revision note.
- **FR-01** — now "register and log in securely via Clerk (Google OAuth; email/password also available)".
- **NFR-04** — rewritten: auth delegated to Clerk, server verifies session tokens, no passwords stored; input-validation / secrets-in-env clauses retained; original bcrypt+JWT plan noted as revised.
- **§4.1 users** — `passwordHash (bcrypt)` → `clerkUserId` (+ email noted as from Clerk).
- **§9 API** — removed `POST /auth/register` and `/auth/login`; preamble now describes Clerk session verification + JIT provisioning via `requireAuth`; `/me` mapped to FR-01, FR-03.

### Supervisor heads-up
Drafted a one-line note for the supervisor at `docs/supervisor-note-auth.md` so the deviation is pre-agreed, not a viva surprise.

### Still deferred
- Full content bank (decision #12) — unchanged, the one outstanding content item.

### Next (Week 3)
Client scaffold (React + Clerk), practice screen, learner analytics dashboard. Hold the install/build until host memory frees.

---

## 2026-11-18 (later) — Week 3 part 1: dashboard API + client source (build deferred)

### Context / constraint
Host memory was **critically low** (~1.7–1.9 GB free) for the whole session. A Vite scaffold (`npm create vite` + install + dev server) is exactly the heavy step the runtime warns against under that pressure, so I split Week 3: write every source and config file now (no install, no build — safe), and defer the one heavy step (client `npm install` + `tsc`/Vite build + full/integration test run) until memory frees. Nothing here required an install.

### Server — dashboard read model (FR-50..52)
- **`server/src/services/insight.service.ts`** — pure plain-language generators (§7.2). One place enforces NFR-07 (no model terms: "probability", "ease factor", stage names). 10 generators: accuracy, mastery, retention trend, weak concept, response time, revision, history, projection, per-item reason, next-up heading.
- **`server/src/services/dashboard.service.ts`** — assembles the 7 proposal metrics + "next up" from stored records via the repositories; reuses the engine's pure `retention` / `masteryStatus` / `retentionBand`; pairs each metric with an insight sentence. Read-only, single-pass aggregation (NFR-02); userId comes from the verified token only (NFR-05).
- **`server/src/routes/dashboard.routes.ts`** — `GET /dashboard/summary`, `GET /dashboard/next-up`; mounted under `/api/v1` in `app.ts`.
- **`shared/src/api.ts`** — added `DashboardSummaryResponse`, `NextUpResponse`, and the metric/series/bar/weak-concept contracts (shared with the client).

### Client — Vite + React + TS + Clerk + Recharts (source only)
- Config: `client/package.json` (added to root workspaces + tsconfig refs), `tsconfig.json` (DOM + react-jsx), `vite.config.ts` (dev proxy /api → :4000), `index.html`, `.env.example`, `vite-env.d.ts`.
- `src/api/client.ts` — typed fetch over the `@fyp/shared` contracts, Clerk token on every request, unwraps the `{ error }` envelope; `src/api/hooks.ts` binds it to Clerk's `getToken`.
- `src/main.tsx` — Clerk + React Query + Router providers; `src/App.tsx` — `<SignedIn>/<SignedOut>` route gate.
- Pages: `SignInPage` (hosted Clerk sign-in; no password ever touches the client), `PracticePage` (start → answer with client-side response-time timing FR-11 → immediate feedback → finish), `DashboardPage` (7 MetricCards + next-up, Recharts line/bar).
- `components/AppShell.tsx`, `components/MetricCard.tsx` (renders **bold** from sentences), `store/practice.ts` (Zustand session state + render-time stamp), `styles.css`.
- Removed the now-redundant `client/src/**/.gitkeep` placeholders.

### Verification (light steps only)
- `npx vitest run test/insight.test.ts`: **8 passing** — the NFR-07 banned-vocabulary assertion covers every sentence the service can emit, plus wording-behaviour checks.
- `tsc -b shared server`: **clean** (after fixing a missing `SkillStatus` import and loosening two helper param types for Mongoose `lean()` shapes).
- **NOT run under this memory pressure:** the full server suite (86 prior tests), the mongodb-memory-server integration suite, and any client install/build/typecheck. These are the deferred heavy steps.

### Still pending for Week 3
- Client `npm install` + `tsc -b` (full, incl. client) + `vite build` once memory frees — to confirm the client compiles and bundles.
- A dashboard integration test (summary/next-up against in-memory Mongo), to run with the rest of the integration suite.
- Clerk + Atlas env setup to run end-to-end locally.
- Full content bank (decision #12) — still the one outstanding content item.

---

## 2026-11-18 (later still) — Full content bank (decision #12 closed)

Authored the complete §10 content bank (hand-written JSON — no install/build, safe under the ongoing critical-memory state). This closes the one content item deferred since Week 1.

### What was authored
- **Hiragana — all 46 basic characters across 10 skills** (one skill per gojūon row):
  `hira-vowels` (5), `hira-k` `hira-s` `hira-t` `hira-n` `hira-h` `hira-m` (5 each), `hira-y` (3: ya/yu/yo), `hira-r` (5), `hira-w` (3: wa/wo/n). Each row-skill has `hira-vowels` as prerequisite (vowels has none). Both directions per character (kana→romaji, romaji→kana); distractors drawn from the same row.
- **N5 vocabulary — 50 words across 5 topic skills:** `n5-numbers` (10: 1–10), `n5-greetings` (10), `n5-family` (10), `n5-food` (10), `n5-time` (10). Each vocab skill lists the hiragana rows its words use as prerequisites (FR-32). Both directions per word (meaning↔word); distractors from the same topic.

### Totals (verified)
15 skills · 192 questions · 96 concepts = **46 hiragana + 50 vocabulary** — matches §10 exactly.

### Tests
Extended `server/test/content.test.ts`: the per-file list now covers all 15 files, plus a new **bank-wide integrity** block — unique skill ids, unique question ids, every prerequisite resolves to a declared skill (FR-32), every answer ∈ its options, exactly 4 distinct options per question, and the §10 counts (46 hiragana concepts, ≥50 vocab concepts).
- `vitest content.test.ts`: **51 passing**.

### Note
The seed script (`server/src/db/seed.ts`) already auto-discovers every `content/*.json`, so no seed change was needed — it will load all 15 files on the next `npm run seed`.

### Still pending (unchanged)
Client `npm install` + full build + the full/integration test run, once host memory frees. Those remain the Week 3 closeout.

## 2026-11-30 — Week 4: evaluation harness + auth fix (Objective 6)

**Closes:** FR-60/61 and SPEC §8 (the simulation evaluation). Also commits the JIT-provisioning auth fix from the end-to-end bring-up.

### Simulation harness (`server/src/simulation/`)
Builds the §8 experiment as a pure, in-process harness that calls the engine directly — no DB, no HTTP — so it is fast and fully deterministic (NFR-09).
- `learner.ts` — the synthetic learner (hidden true learn rate, per-concept true forgetting half-life that grows with spaced review, slip/guess noise, log-normal response times). Its parameters are **not** the engine's BKT/SM-2 values — that separation is what avoids circularity (§8.1).
- `runner.ts` — runs one learner through one strategy for 30 sessions + the 7-day delayed post-test, mirroring the practice service's SM-2 + BKT updates in memory. Returns the five §8.2 metrics.
- `stats.ts` — mean, SD, paired t-test (two-tailed p via regularized incomplete beta), Cohen's d, Wilcoxon signed-rank fallback. All from scratch, unit-tested against reference values.
- `report.ts` — runs all learners under both strategies (paired), aggregates, writes `summary`/`per-learner`/`recall-curve` CSVs + a text table.
- `cli.ts` — `npm run simulate --workspace server` (add `-- --sensitivity` for the §8.3 sweep). Writes to `docs/results/`.
- `simulation.test.ts` — 14 tests: reproducibility (same seed → identical output), metric-range invariants, paired-design shape, and the statistics against hand/reference values.

### Headline result (100 learners, normal forgetters, N=10)
Post-test recall **adaptive 0.138 vs static 0.0002** (paired t, p≈9e-55, Cohen's d=3.26). Only adaptive durably masters skills (0.33 vs 0). Adaptive wins post-test recall in **every** §8.3 sensitivity condition (session sizes 5/20, fast/slow forgetters). Static has higher coverage and lower "wasted repetition" — both expected trade-offs of focusing, documented in `docs/results/README.md`.

Absolute recall is low by design (aggressive forgetting over 30 days), which understates rather than inflates adaptive's advantage — the conservative direction.

### Auth fix (JIT provisioning)
`server/src/middleware/auth.ts`: the Clerk resolver now fetches the authoritative email/name from the Clerk Backend API (session claims as a fast path) and provisions a schema-valid user even when claims are empty — fixing the `email/displayName required` crash seen on first Google sign-in.

### Verification
- `vitest simulation.test.ts`: 14 passing.
- `tsc -b shared server`: clean.
- Full simulation + sensitivity sweep run; outputs in `docs/results/`.

## 2026-11-30 — Week 4 (cont.): UI, topic focus, lessons, reinforcement fix, AI insight

**Closes:** FR-44, FR-45, FR-46 (new in SPEC v0.3), FR-55 (§6). Fixes the §5.6 reinforcement ordering.

### UI redesign + practice fixes (committed `fa2a703`)
- Design tokens, dark mode, card depth, progress bar, themed charts.
- Bug: the practice screen never recorded which option was picked, so a wrong answer was never highlighted. Now correct = green, wrong pick = red, others dimmed.

### Topic focus (FR-44, committed `fa2a703`)
- `POST /practice/sessions {focusSkillId}` scopes the session to one skill; the strategy still picks within it. `GET /practice/topics` feeds the picker. Sessions store `focusSkillId`.

### Topic lessons and the uncovered-topics rule (FR-45, FR-46)
- 15 lessons, 101 cards, stored as `intro` in each `content/*.json`. Content test: each lesson teaches exactly the items its exercises test.
- Lesson UI: one card per item, Next/Back, arrows or swipe, always-visible Skip, last card starts practice. Tap-to-hear via the browser's Japanese voice (hidden if the device has none).
- "All topics" draws only from uncovered topics (lesson seen/skipped, or already practised) and returns `409 no_topics_uncovered` until one exists. Generalised scoping in `engine/strategies/focus.ts` (SPEC §5.8).

### Fix: reinforcement ordering (§5.6)
- `buildSnapshot` keyed last-shown times by question id, but the engine looks them up by concept id, so reinforcement silently fell back to bank order. The repository now maps exposures to concepts (latest time per concept). The simulation never passed last-shown times at all; it now tracks them too.
- Regression test in `adaptive.test.ts`. Simulation re-run: post-test recall adaptive 0.136 vs static 0.0002 (d 3.26 → 3.64); skills mastered 0.33 → 0.22. `docs/results/` regenerated; README has a revision note.

### AI insight service (FR-55, §6)
- `services/ai-insight.service.ts`: structured summary only (no identity fields), OpenRouter with configurable model, 5 s timeout, per-day in-process cache, template fallback for no key / error / timeout / unsafe output. Output guard rejects NFR-07 model terms and links. New learners skip the API call.
- `GET /dashboard/insight`, separate from `/summary` so the dashboard never waits on the LLM. Client shows a "Your coach" card (labelled AI-generated) or "Today's tip" for the template.
- 11 tests, all with an injected fake fetch (no network).

### Verification
- `tsc -b` (shared, server, client): clean.
- Targeted suites green: content 53, focus 11, adaptive 11, ai-insight 11, insight 8, simulation 14, static, stage, parity, config.
- Not yet run (host memory critical): API integration suite (now includes the 409 lock, lesson endpoints and uncovered counts) and `vite build`.

## 2026-12-01 — Dashboard rebuild, responsive layout, projection, profile

**Closes:** FR-53 (retention projection), FR-03 (profile screen). Prepares FR-54 (learners can now join a class by code).

### Done
- **Three-tier dashboard.** Today (start action, daily-goal ring, streak and this week vs last week, AI coach), Progress (topic journey, retention projection, accuracy with weekly change, memory strength), Details (weak items, review list, 8-week activity calendar, revision, response time, sessions with a focused/mixed split).
- **Every number has a comparison or a target.** Topic journey steps, weak items and projection chips open a focused practice session (`/practice?focus=<skillId>`).
- **`GET /dashboard/projection` (FR-53):** the 5 weakest concepts, recall now and at +1/3/7/14 days, and the day each drops below 50%. Reuses the engine's `retention`.
- **`highlights` in `/dashboard/summary`:** streak, questions and accuracy this week vs last week, 56-day activity. Pure `buildHighlights`, local-time days.
- **History items carry `focusSkillId`; weak concepts and projection items carry `skillId`.**
- **Profile page:** display name, daily goal (presets or custom), class code (upper-cased, empty leaves the class). Role is not editable.
- **Responsive layout for all pages:** fluid spacing and type (`clamp`), a 12-column grid with per-breakpoint spans (phone < 640, tablet 640–1023, desktop ≥ 1024, wide ≥ 1440), phone bottom tab bar with safe-area insets, 44 px touch targets, collapsible detail cards on phones, shorter charts and no legends on phones, two-column answers for phones in landscape, no hover lift on touch devices.

### Verified
- `tsc -b` clean (shared, server, client). `highlights` (6 new), `ai-insight`, `insight` suites pass. `styles.css` parses (esbuild).

### Not verified yet
- Integration suite and `vite build` (host memory critically low). No visual check at device sizes yet.

### Deferred
- Mastery over time per topic (needs per-session coverage snapshots).
- Demo-data seed.

## 2026-12-01 (cont.): verification, educator view, demo data

**Closes:** FR-54 (educator dashboard), FR-02 (role assignment), NFR-05 for educator routes. Verifies the previous three batches.

### Done
- **Verification of the last three commits:** integration suite extended with the dashboard summary, next-up, projection and insight routes (checked against the shared Zod contracts), class-code join/leave, and a brand-new learner's empty dashboard. Full server suite and `vite build` pass.
- **Educator view (§7.3):** `GET /educator/classes/:code/overview` returns class totals only: learner count, active this week, weekly class accuracy (Monday-start weeks, last 8 weeks), the 5 skills the most learners are weak at (ties to the lower class average), and learners per stage (stage of each learner's latest session; no session = not started). A plain-language class sentence follows NFR-07.
- **Access control:** the route needs the educator role, and the educator can only read the class in their own `classCode`. `PATCH /me` now refuses a class-code change from an educator, otherwise an educator could point their account at any class.
- **Admin script:** `npm run make-educator --workspace server -- <email> <CLASSCODE>` (or `--learner` to demote). The account must have signed in once.
- **Demo data:** `npm run seed:demo --workspace server -- [--class DEMO] [--learners 8] [--days 21] [--seed 42] [--learner email]`. Synthetic learners from the §8.1 model practise day by day through the real practice service with a back-dated clock, so stored records are what the app would write. Each new topic starts with its lesson, which teaches each item with the learner's learn rate (demo only; the §8 simulation is unchanged). Re-running replaces only `demo_` accounts. Atlas seeded: 8 learners, 122 sessions, 1,220 answers.
- **Client:** Class tab for educators (top bar and phone tab bar), Educator page (at a glance, weekly accuracy chart, hardest topics, stages), read-only class code on an educator's profile.

### Verified
- Server: 20 files, 203 tests pass (8 new educator tests: 3 unit, 5 integration including the demo generator, NFR-05 role and class checks, no learner ids or emails in the response). `tsc -b` and `vite build` pass.

### Not verified yet
- Visual check of the Educator page at device sizes.

## 2026-12-01 (cont.): CSV export

**Closes:** FR-56 (attempts export; evaluation CSVs were already produced by `npm run simulate`).

### Done
- `GET /export/attempts.csv`: the caller's own attempts, with real session ids and `learner` = `me`.
- `GET /export/classes/:code/attempts.csv`: educator role and own class only (same check as the overview). Learners become `learner-N`, sessions `sN` per learner, labels reshuffled on every download. No ids, emails or names.
- CSV writing follows RFC 4180 quoting and defuses spreadsheet formulas (`= + - @` prefixes get an apostrophe).
- Client: "Download my answers (CSV)" on Profile, "Download class answers (CSV)" on the Class page. The learner-facing class-code hint now says teachers can download answers with names removed, since "never your individual answers" was no longer true.

### Verified
- Server: 22 files, 220 tests pass (7 unit tests for quoting, formula defusing and labelling; 4 integration tests: own-data only, learner 403, anonymised class file with no ids or emails, other-class 403). `tsc -b` and `vite build` pass.

### Known limit
- Pseudonymous rows in a small class can still be re-identified by someone who knows when each learner practised. Acceptable for an FYP class; mention it under PDPA/NFR-06 in the report.

## 2026-12-03: Baseline hidden, questions-to-mastery fix, class CSV dates only, mastery over time

### Done
- **"Standard set" hidden from learners.** The static baseline button on Practice only shows when `VITE_SHOW_BASELINE=true` (research use), and is relabelled "Baseline set (research)". The API still accepts `strategy: 'static'` for the evaluation. Past static sessions show as "Baseline set" in history.
- **Questions to mastery (Objective 6).** A learner with no mastered skill now has no value instead of 0. The paired test uses a new metric, "Mastered 1+ skill" (share of learners); questions to mastery is descriptive over masterers only: adaptive 276.3 questions per skill (19/100 learners), static n/a (0/100). Old 52.5 was 276.3 averaged with 81 zeros. Results, `mastery-*.csv`, tables and figures regenerated; no other number changed.
- **Class CSV: dates only.** `answered_at` in the educator export is the UTC date with no time, which closes the timestamp re-identification gap noted on 2026-12-01. The learner's own export keeps full timestamps.
- **Mastery over time (dashboard).** `masteryOverTime` in the summary: per topic, the last mastery value of each day over 28 days, built from each coverage record's stored `history`, so no new snapshots were needed. The card shows up to 6 lines (4 by default, most recently practised first) with toggle chips and colour-blind-safe colours.

### Verified
- `tsc -b` passes; `vite build` passes.
- Unit: mastery-over-time (5 new), highlights, ai-insight, insight, export, figures, simulation (63 tests).
- Integration: api + educator suites, 27 tests, including the summary schema with the new field.
- Not seen in a browser yet.

## 2026-12-03 (cont.): Dashboard split into pillar pages

### Why
User feedback: the dashboard was "all statistics", cluttered, and the numbers didn't mean anything. Every card had equal weight and no explanation.

### Done
- **Dashboard slimmed to two questions:** what to do today (Up next, daily goal, this week, coach) and how am I doing (4 pillar tiles). Each tile has one sentence, one small visual and "See more".
- **4 pillar pages** under `/progress/*`, all on one layout (`PillarLayout`): headline, "What this means", one action button, the numbers, and a collapsed "How we work this out" in plain language (NFR-07).
  - **Memory:** forecast, revision counts, memory strength, what to review next, and a table of every seen item (memory %, band, last seen, next review, right/total) with At risk / Fading / Strong filters.
  - **Topics:** topic journey (tiles now open the topic page) and mastery over time.
  - **Accuracy & speed:** accuracy trend, response time, accuracy by topic, hardest items.
  - **Habits:** this week, 8-week calendar, full session history.
- **Topic page** `/progress/topics/:skillId`: status, mastery, answers right, items seen, the topic's mastery line, every item it teaches, plus "Practise" and "Replay the lesson" (`/practice?focus=<id>&lesson=1`).
- **New route `GET /dashboard/items`** with a pure `buildItems` (recall via the engine's `retention`, so it matches the scheduler).
- **Chart fixes:** memory strength no longer draws days before the learner's first answer, and only counts items already reviewed by each day; response time is one point per day (no repeated dates on the axis); short series show dots and use straight lines; mastery over time only draws once a topic has two days.
- **Coach prompt** now tells the model not to restate numbers the page already shows, and to name a topic or item in its next step.
- The Dashboard tab stays highlighted on pillar pages.

### Verified
- `tsc -b`, `vite build` pass.
- Unit: items (3 new), highlights, mastery-over-time, ai-insight, insight (33 tests). Integration: api + educator (28 tests, 1 new for `/dashboard/items`).
- Not seen in a browser yet.

## 2026-12-03 (cont.): Verdict-first dashboard and pillars

### Why
User feedback on the pillar pages: still "just numbers"; the learner has to work out what they mean, and nothing is compared with anything (including traditional study).

### Done
- **Verdicts** (`server/src/services/verdict.service.ts`, `GET /dashboard/verdicts`): one per pillar with a status word (Good / Watch / Act / New) from fixed thresholds in `VERDICT_RULES`, a headline, what it means, one comparison, one action, and the rule in plain words for the ⓘ. `buildVerdicts` is pure.
  - Memory: Act at 30%+ items at risk or 5+ overdue; Watch on any. Comparison: **studied once** estimate, i.e. the same retention rule with a single study on the day each item was first seen (1-day gap, no reviews), vs items actually held now. Labelled as an estimate in the UI.
  - Topics: Act when an opened topic is still weak after 30 answers; Watch when any is weak. Comparison: pace (topics mastered per day so far, applied to the rest of the current group).
  - Accuracy: topics with 5+ answers; Act under 50% right, Watch under 70%. Comparison: first week vs now (after 7 days), else this week vs last.
  - Habits: Act after 2+ days off with reviews waiting; Watch if yesterday was skipped or fewer than 3 of the last 7 days. Comparison: daily goal.
- **Items** gain `firstSeenAt` and `fadesInDays`.
- **UI system** (`components/verdict.tsx`): `VerdictCard`, `StatusPill`, `HealthBar` (one block per item), `ForgettingTimeline` (slipping now / within a week / safe), `TopicStrip`, `DetailsDrawer`. `PillarLayout` is now verdict → main visuals → details (collapsed) → how (collapsed).
- **Dashboard:** Today card (how many things need you, their headlines, one button following the most urgent verdict, goal progress) + coach + 4 verdict tiles (status, headline, mini visual, comparison).
- **Pillar pages rebuilt:** Memory (health bar, timeline, new this week; forecast, revision, strength line and item table in details), Topics (strip, journey; mastery over time in details), Accuracy (by topic, hardest items; trend and response time in details), Habits (7-day strip, this week, calendar; sessions in details).
- **Coach** receives Act/Watch verdicts as `needsAttention` and is told to explain the most important one.
- "Kept this week vs last week" from the proposal became "New this week vs last week": past memory state isn't stored, so a fair last-week "kept" count isn't available.

### Verified
- `tsc -b`, `vite build` pass. Unit: verdicts (8 new, incl. NFR-07 wording check), items, ai-insight (22). Integration: api + educator (29, 1 new for `/dashboard/verdicts`).
- Not seen in a browser yet.

## 2026-12-04: Memory page rebuilt (items first, then how the engine decides)

### Why
User review of the verdict-first Memory page: the top card ("coming back on time works") read as a vague claim, even to the author, and the page never showed how the engine actually works. The user wanted the weak items named, one consistent badge set, a per-item pop-up, and no separate "How we work this out" section when every card already has an ⓘ.

### Done
- **`GET /dashboard/memory`** (`server/src/services/memory.service.ts`, pure `buildMemoryPage`):
  - Each item's answers are **replayed through `updateMemory`** from a fresh state, giving the grade, the gap and ease after every answer, and how the review sat against its due date (`first`, `early`, `on_time` within 1 day, `slightly_late` 1-2 days, `late` 2+ days). The integration test checks the replayed last gap equals the stored one.
  - **Groups and badges:** Needs you now (✖ missed in 2 of the last 3 tries, or ⏰ due today/overdue), Coming up (📅 due within 7 days), Holding strong (✓). One plain "why" sentence per item.
  - **On-time vs late check:** right answers on on-time vs late reviews, plus the mean memory estimate just before them. Status: `too_early` until 5 reviews in each group, `working` if on-time beats late by 10+ points, else `unclear`.
  - **Session mix:** stage (via `buildSnapshot` + `determineStage`), `POOL_SHARES`, due-now items and weak topics.
  - `INITIAL_EASE` and `MIN_EASE` are exported from the scheduler so the page shows the engine's real constants.
- **Memory page** (`client/src/pages/progress/MemoryPage.tsx`, `client/src/components/memory.tsx`):
  1. **Your items:** chips with the item in Japanese script, its reading, the badge, a memory bar and right/total; the Needs you now group carries the Review button.
  2. **Item pop-up** on tap: memory now, next review, right x of y, usual speed, the answer history as dots with the gap the app chose between them, why it's there, Practise the topic, and a link to the engine card.
  3. **How the app decides what you see:** the five rules in order (grade, next gap = last gap × ease, memory = ½^(days since ÷ gap), session mix, on-time vs late check), each worked through with one of the learner's own items.
  4. **Details (collapsed):** sortable/filterable table of every item (memory, gap, next, right, ease), the forecast chart, and "Estimate vs what happened".
  - Removed from this page: health bar, forgetting timeline, new this week, memory strength line, revision card, "studied once" box, and the "How we work this out" section (its content is in the ⓘ buttons and the engine card).

### Known point for the report
By the formula an item is at a 50% estimate on its due date, so on-time reviews are "expected" to be about half right. If real on-time results are much higher, the estimate is cautious. The Details card shows both numbers side by side; the report should say so rather than hide it.

### Verified
- `tsc -b`, `vite build` pass. Unit: memory-page (7 new: replay gaps/ease/timing for the き example, timing thresholds, grouping and order, on-time vs late status, session mix, NFR-07 wording, Japanese text extraction), scheduler, items. Integration: api (21, 1 new for `/dashboard/memory`).
- Not seen in a browser yet.

## 2026-12-04: Memory page v4 (flat page, app vs fixed course, item graph)

**Why:** user review. The subtitle and "Show details" made the page vague, and the forecast chart ("+1 day: e 4, hi 14") said little. The page needed a visible comparison with a traditional course.

**Done:**
- Title row: subtitle removed; "⚙️ How it works" sits right of the title and opens the engine walkthrough (the tile is gone). Step 3 now holds "Estimate vs what happened".
- "Show details" removed. The page is: Your items, This app vs a fixed course, Every item. The old projection chart is no longer on this page.
- New `race` in `GET /dashboard/memory` (`server/src/services/race.ts`, pure): the learner's current items run 30 days forward twice, at the learner's own questions per day (clamped 5 to 30). App: items due that day, about-to-fade first, within the budget. Fixed course: the §5.7 order (skill level, then question id) from the learner's attempt-count position. Same `updateMemory` and `retention` on both sides; a review is right when the estimate is at least 50%.
- Card shows the two lines only. ⚖️ opens a 5-step pop-up: same start, two plans (calendar strips for one item), a day slider with kana tiles fading per side, effort (reviews and items kept per 10 reviews), and the evaluation result (13.6% vs 0.02% post-test recall, 100/100 learners better with adaptive; coverage 29% vs 100%).
- Item pop-up: memory-over-time graph from the item's own history (solid past with a jump at each review, dashed to the due date, faint "with no reviews" line).
- One button shape on every card: "?" replaces ⓘ, ⚖️ on the comparison, "⚙️ How it works" by the title.

**Known point for the report:** the race uses the app's own estimate, which the app plans with, so the app line sits near 100% by construction. The walkthrough says this and points to the simulation (learners whose memory does not follow the formula) as the real test. On the 6 local learners checked, the app kept 14 to 40 items by day 30 vs 1 to 13 on the fixed course, using 1.7 to 3.6 times as many reviews.

**Verified:** `race.test.ts` (5) and `memory-page.test.ts` (7) pass; API integration tests (21) pass; client `tsc -b` and `vite build` pass.

## 2026-12-04: Memory page tidy-up (table, page length, race rule, badges)

- **Every item table:** columns are now Item, Status, Memory, Right (Gap, Next and Ease removed; the item pop-up still has gap and next review). Opens on All, weakest first. Sorts: Weakest, Most missed, By topic (with a topic row heading); "Due first" removed because with equal gaps it gives the same order as Weakest. Empty filters are hidden.
- **Your items:** empty Coming up / Holding strong groups are hidden; both fold to one row of chips with "+N more". The badge key is one row with short labels; "Bar = memory now" lives in the card's "?".
- **Race rule:** a missed item counts as remembered again only after its next right answer (`appOn` / `courseOn`), on both sides. The app line now ramps up over the first days instead of jumping on day 1 (local learner: 6, 6, 14 instead of 6, 14). New test in `race.test.ts`.
- **✖ badge:** drawn with U+FE0E so iOS shows it in the badge colour, not as a grey emoji.

Kept for the planned recommendations page: gap trend, ease as Hard / OK / Easy, next-review calendar.

**Verified:** `race.test.ts` (6) pass; client `tsc -b` and `vite build` pass.

## 2026-12-04: Practice Phase B: the engine visible during practice

**Why:** supervisor feedback asked to show the system working. The engine already stored a reason per question, but practice never showed it.

**Done:**
- Each session question carries `context` (`server/src/services/practice-context.ts`, pure): a kind (missed, due, weak topic, new, refresher) from the stored reason plus the item badge, the Memory page's item read model, the gap a right (normal speed) or wrong answer would set, the weak topic's mastery and how many questions it gets, and new-item numbering.
- Answers return `adapted` (gap before and after, grade); finish returns `engine` (came back when due, gaps that grew, back tomorrow, weak topic, new items), both from the scheduler's own replay.
- Practice screen: a "⚙️ reason" chip top right (pulses only when the reason changes; one-time "Why this one?" hint). Before answering it opens the item pop-up in question mode: Japanese only (no reading or topic name, so it cannot give the answer away), Because → So the app first, ✓ If right and ✖ If wrong tiles, a short graph. The response timer pauses while it is open, so reading it never makes an answer "slow". After answering, an "⚙️ Adapted" line says what the scheduler did and opens the item's full card. The session summary gains "What the app did".

**Verified:** `practice-context.test.ts` (5), memory and race tests (18 total) and API integration tests (21) pass; client `tsc -b` and `vite build` pass.

## 2026-12-04: Practice Phase C: new question formats

**Why:** every item had only 2 multiple-choice questions, so practice felt repetitive and all 192 questions were difficulty 1.

**Done:**
- `QuestionType` is now `mcq | listen | lookalike | build`, with an optional `say` (text read aloud). Options are 2 to 12 (build uses them as tiles).
- `server/src/db/derive.ts` derives the new formats from the authored questions at seed time: listen for all 96 items (difficulty 2), look-alikes for 37 kana with a hand-made table of confusable kana (difficulty 3), build-the-word for 48 words (difficulty 2; に and ご are one kana). Bank: 192 → 373 questions. The authored `content/*.json` files are unchanged.
- **Simulation unchanged:** it reads the content files, so its bank stays the original 192 multiple-choice questions (tested). The Memory page's fixed-course comparison also stays on the original multiple-choice course. Re-run the simulation on the final bank later.
- Format chooser (`server/src/services/formats.ts`, adaptive sessions only): the strategy still picks the item and the reason; this then picks the item's format by how well it is known (repetitions 0 → difficulty 1, 1–2 → up to 2, 3+ → up to 3), avoiding formats shown in the last two sessions.
- Grading: `gradingFor(type, answer)` gives slower formats more time (listen +1.5 s fast / +3 s slow, look-alikes +1 / +2 s, build +1.2 / +2.5 s per tile).
- Client: one renderer per format (`questionTypes.tsx`). Listen uses the device's Japanese voice (Web Speech API) with a replay button; build has tap-to-place tiles, Clear and Check.
- Fix: the question-mode pop-up header could show the answer on reverse questions ("Which kana is read "ki"?" showed き). It now shows only text already on screen.

**Known limit:** for listen, the text to speak is sent to the browser, so a learner inspecting the page could read it. Acceptable for a practice app.

**Verified:** all 28 server test files (244 tests) pass, incl. new `formats.test.ts`; client `tsc -b` and `vite build` pass; local DB re-seeded (373 questions).

## 2026-12-04: Practice Phase D: Type it

- New format `type` (difficulty 3): type the romaji for a kana (き → ki) or a word's reading (みず → mizu); 96 questions derived at seed time from the authored readings. Bank 373 → 469. Simulation still on the original 192.
- `shared/src/romaji.ts`: answer and input are brought to one spelling before comparing, so Hepburn/Kunrei (shi/si, tsu/tu, fu/hu, ji/zi …), n/nn, m before b/p, macrons and spaces/capitals don't matter. を also accepts "o" (server-only `accept`). A one-letter slip is still wrong, but the response says `close` and the feedback reads "So close: you typed …".
- Time limits: +1 s plus 0.4 s per letter (fast), +2.5 s plus 1 s per letter (slow).
- Client: input with autocorrect and auto-capitals off, Enter checks, scrolls into view above the phone keyboard; 20 px text so iOS doesn't zoom.

**Verified:** `formats.test.ts` (10) and all other server files pass (integration files run one at a time under low memory); client `tsc -b` and `vite build` pass; local DB re-seeded (469 questions).

## 2026-12-04: Stage 2 content: katakana and two more N5 sets

**Why:** the supervisor asked for more question packages, assuming N5 vocabulary was missing. It already existed (5 topics, 50 words), so the real gap was katakana, and the answer to "more N5" is two more sets rather than a repeat of the ones present.

**Done:**
- **Katakana:** 10 skills mirroring the hiragana rows (46 characters, 92 authored questions). Prerequisites: `kata-vowels` on `hira-vowels`, the rest on `kata-vowels`, so the script unlocks without requiring every hiragana row to be mastered.
- **N5 verbs and N5 adjectives:** 10 words each (20 items, 40 authored questions), prerequisites the same nine hiragana rows as the existing N5 sets.
- **All five formats come for free:** the generator is now script-aware. It detects kana items by concept (`kana-` / `kata-`), matches both Unicode kana ranges, and keeps a separate katakana look-alike table (シ/ツ/ソ/ン, ク/ケ/ワ, ア/マ/ヤ, ユ/ヨ/コ, …), so a question never mixes the two scripts. Katakana gets listen, look-alike and type; the new words get listen, build and type.
- **Bank:** 469 → 799 questions, 96 → 162 items, 15 → 27 topics. Authored files: 324 (was 192). Derived: 475.
- **Simulation frozen:** `SIM_BANK_FILES` in `server/src/simulation/bank.ts` names the original 15 content files, and `loadContentFiles` takes an optional file list. The simulation and the Memory page's fixed-course comparison stay on 192 questions, so the reported figures remain reproducible.
- **UI labels:** `GROUP_LABEL` in `metrics.tsx` and `TopicPicker.tsx`, the Topics page copy, and the verdict group name know about katakana.

**Verified:** `content.test.ts` (89) and `formats.test.ts` (11) pass; server and client `tsc -b` pass; local DB re-seeded as 27 skills and 799 questions; spot check shows `kata-k` with 10 mcq + 5 listen + 5 look-alike + 5 type, and `n5-verbs` with 20 mcq + 10 listen + 10 build + 10 type.

## 2026-12-04: Topics as a badge wall; the topic page starts with Practise

**Why:** review of the Topics pillar. The verdict card stacked a label, a pill, a headline, a meaning sentence, a 27-segment strip and a pace box; under it, a paragraph introduced 27 identical tiles. Opening a topic showed a lead, a "What this means" card, a three-number status card and an empty mastery chart before any item. Too much reading to reach Practise.

**Done:**
- **Topics page:** one summary line (`5 of 27 mastered` + a 27-segment strip), one "Up next" card, and three collapsible groups (Hiragana, Katakana, N5 vocabulary) with mastered/total and due counts.
- **Each topic is a badge:** a face plus a mastery ring. Kana rows use their first kana (あ, か, カ…); word sets use one emoji (👨‍👩‍👧 family, 🍚 food, 🕒 time, 🔢 numbers, 👋 greetings, 🏃 verbs, ✨ adjectives). Ring colour is status, a dashed edge means not opened, a red dot means something is due. Short labels sit under each badge.
- **Topic page:** hero (face, name, one status chip, `2 of 10 seen · 2 due`), a full-width Practise button and a ▶ lesson icon, then item tiles (ちち + father + a memory bar). Tapping a seen tile opens the same item card as the Memory page. The "What this means" card, the three-number status card and the empty mastery card are gone.
- **Explanations:** the existing `?` explainer now carries the mastery rules; the global mastery chart moved into a collapsed "Progress over time" drawer on Topics.
- **API:** `/dashboard/items` now returns `display` (the Japanese form) via `bankLabels`, so every item tile can show ちち + "father", including items not practised yet.

**Verified:** server and client `tsc -b`; `items.test.ts` (3), `verdicts.test.ts` (8) and `api.integration.test.ts` (21) pass. Not run: the full suite and `vite build` (host memory low).

## 2026-12-04: Topics feedback: one Practise button, no dotted strip, "?" becomes a legend

**Why:** phone review. The header strip read as a dotted line and said nothing the count didn't (it was also all grey: segments were classed `mastered`, while the CSS expected `status-mastered`). The topic page had two buttons — Practise and a ▶ replay — and both landed on the practice picker. The "?" sheets were the same three generic paragraphs everywhere.

**Done:**
- Removed the 27-segment strip and the pace sentence under the Up next button.
- **One Practise button.** The ▶ is gone; the topic page links to `/practice?focus=<id>&start=1`. The practice page auto-starts that topic — its lesson if it is new, a session if it is open — behind a "Getting your session ready…" card, so the picker no longer flashes or asks twice.
- **Topics "?":** four badges from the learner's own wall (Mastered, Needs work / Developing, Not opened, N due) replace the prose.
- **Topic "?":** the topic's own items as mini memory rings with readings, a `3 strong · 2 fading` count, and the topic's face in the modal title. The `?` ring is tinted by the topic's status.
- The hero's `n of m seen` line is hidden when everything is seen and nothing is due; otherwise it stays (`2 of 10 seen · 2 due`).
- No server change. The API still needs a restart from the previous entry for `/dashboard/items` to return `display`; until then the item tiles show the English label and the topic name.

**Verified:** client `tsc -b` passes. Not run: full suite and `vite build` (host memory low).

## 2026-12-04: The learner mastery chart is gone; Course progress takes its place

**Why:** the "Progress over time" chart on Topics was misleading on a phone: the sentence named Hiragana K row, which the chart did not plot (it draws the first four topics while the chip row lists all seven), it claimed "the last four weeks" from four days of data, and a flat 100% line dominated. More fundamentally, per-topic mastery answers a research question, not a learner's.

**Done:**
- Removed the "Progress over time" drawer and the per-topic chart from Topics. The page keeps `5 of 27` and the badge wall.
- Added `CourseProgress` to the Dashboard, above the pillar tiles: `5 of 27`, `+N this week`, and a step line of topics mastered in the current group with a dashed "complete" line (Hiragana 10 → Katakana 10 → N5 7).
- The step line shows at most six weeks, has no per-topic colours or legend, and is hidden under seven days of data; the card then reads "The line starts after a week of practice." The dev account (four days) sits in that state.
- Derived client-side from the existing `masteryOverTime` snapshots: carry each topic's last value forward, count values at 95% or more per day, then take the last day of each week. No server change.

**Verified:** client `tsc -b` passes. Not run: full suite and `vite build` (host memory low).

## 2026-12-04: Practice home rebuilt; skip no longer records a lesson

**Why:** the Practice tab repeated the Topics map as a second topic grid, and the lesson treated "Skip to exercises" as completion, so a skipped topic's unseen items leaked into "All topics" smart sessions.

**Done:**
- **Practice home:** one Continue card (the recommended topic, its face, status and due count, one Practise button) and one All topics card (the mixed session). Both have a visible Start and a small Details disclosure underneath — Continue answers "why this one?", All topics shows the session mix bar, percentages and the topic faces. No topic grid, no old paragraph.
- **All topics mix** comes from `GET /dashboard/memory` (`session.size`, `shares`), fetched only when the panel opens. Same planner, same numbers as the Memory walkthrough.
- **Any `?focus=` link now starts that topic directly**; `?lesson=1` still replays. The Practice tab with no focus shows the two cards.
- **Skip is navigation, not completion.** `IntroLesson` now has `onSkip`; only the last card's "Start practising" calls `markIntroSeen`. Skipping starts the exercises and records nothing about the lesson.
- **New-content gate:** `LearnerSnapshot.taughtSkillIds` (optional) is set for "All topics" from the finished-intro list only. The `new` pool and the fill-forward top-up both skip untaught skills. A topic opened only by an answer can still be reviewed, but its unseen items cannot enter a mixed session. A focused topic is the learner's explicit choice, so it is not gated.
- Docs updated: "uncovered" now means intro finished or practised, not skipped.

**Known data caveat:** topics skipped before this change are still in `uncoveredSkillIds` and look taught. The rule applies to new skips; a clean test account (or clearing those ids) shows it best.

**Verified:** server and client `tsc -b`; `focus.test.ts` (12), `adaptive.test.ts` (11), `practice-context.test.ts` (5) and `api.integration.test.ts` (21) pass. Not run: full suite and `vite build` (host memory low).

## 2026-12-05: Resume a session where it stopped; discard or leave from the session itself

**Why:** quitting a mixed session midway and coming back showed the ordinary Practice page (Continue on a freshly recommended topic), and pressing it started a different, topic-only session. The session was stored server-side, but nothing looked it up, and the in-memory store vanished on reload. The lesson also had no exit, so the only way out was to finish or skip.

**Done:**
- **One session at a time, server-side.** `GET /practice/sessions/active` returns the stored plan with `index` at the first unanswered question, plus `answered`/`correct`. It is the source of truth across reloads, tabs and devices. Sessions older than 24 hours are not offered (the plan's mastery snapshot is stale).
- **Resume card first.** Practice shows a "Session in progress" card above Continue and All topics: the topic face (or the mixed-session stack), `4 of 10 answered · 6 left`, a progress bar, **Resume session** and **Discard**. Both start cards are disabled while it exists, with a note explaining why.
- **Starting a new session replaces the old one** server-side (`abandonInProgress`), as a second-tab/double-tap safety net; the client normally blocks it.
- **Discard is the cancel action**, inside the resume card, not beside each Start (those are disabled). It confirms first: answers are already saved, unanswered questions are not asked.
- **X on the question screen** leaves the session in place, and Practice then shows the resume card. **X on the lesson** exits without recording a lesson or starting anything.
- **No new engine work.** A resumed session replays the stored plan and the contexts are rebuilt from current memory; answers already given are never asked again.

**Verified:** server and client `tsc -b`; `api.integration.test.ts` 26/26 including 5 new resume/discard/ownership tests. Not run: full suite and `vite build` (host memory low).
