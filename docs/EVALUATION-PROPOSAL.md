# Evaluation proposal

**System:** AI-Driven Adaptive Learning Behaviour Analytics System (TP080141)
**Status:** draft for approval — nothing has been evaluated yet
**Date:** 11 December 2026
**Prepared for:** Chan Hao Hean

---

## 1. What this proposes

An evidence-based evaluation of the **implemented** system, judged against three things at once:

1. the **IR** — its six objectives (IR §1.4), scope and exclusions (§1.5), and the 30-respondent survey (Ch. 3);
2. the **SPEC v0.3** — 30 functional requirements, 10 non-functional requirements, the evaluation design (§8), the testing strategy (§11) and the traceability table (§12);
3. the **current repository** — what is actually built, tested and deployable today.

It produces two things: a **go/no-go gate for the deployment you are about to do**, and a **report chapter** that can defend the system in a viva.

The order matters. The deployment gate runs first because it is the only part with an irreversible consequence; the rest can follow.

---

## 2. The documents, and which one wins

| Source | What it is authoritative for | Known tension |
|---|---|---|
| `docs/TP080141ChanHaoHean_IR.pdf` | Aim, six objectives, scope, survey findings | Written **before** implementation; knows none of the SPEC v0.3 additions |
| `docs/SPEC.md` (v0.3) | Requirements, engine, API, evaluation design, testing | `README.md` calls it the source of truth; it has outgrown the IR |
| Proposal deck (10 slides) | Original objectives and architecture sketch | Same six objectives, less detail |
| `docs/FR-50-metrics.md` | Where the seven dashboard metrics live | Written after the dashboard redesign |
| `docs/results/` | Simulation outputs and headline numbers | Generated 30 Nov; must be checked against current code |
| `docs/DEVLOG.md` | Build history and decisions | Narrative, not evidence |

**Rule for the evaluation:** SPEC wins on requirements; IR wins on aims and scope; every conflict is recorded rather than smoothed over. The main one is already visible — the IR abstract promises "questionnaire-based data collection and **system usability testing** … with higher education students", while SPEC §8.4 makes the IR survey the user-perception evidence and the usability test *optional*. That gap is the weakest part of the current evidence base and the proposal addresses it in Strand E.

A second, subtler point: the SPEC has **grown** since the IR — focus sessions (FR-44), topic lessons (FR-45), mixed-session locking (FR-46), five question formats, resumed sessions, the four-pillar educator review. The evaluation will separate *IR objective coverage* from *post-IR scope additions* so growth reads as deliberate, not as drift.

---

## 3. Evaluation scope

**In scope**

- the learner experience end to end: sign-in, practice (all question formats), resume, lessons, the four pillar pages, CSV;
- the educator experience: class review, segment/period filters, learner drill-down, class CSV, role gating;
- the API, the engine, the content bank and the simulation harness;
- the deployment configuration and the production environment;
- the claims made in SPEC, README and `docs/results/`.

**Out of scope**

- a professional penetration test or a certified accessibility audit;
- load testing beyond the NFR-01/NFR-02 thresholds;
- training or fine-tuning an LLM;
- a real classroom trial or a longitudinal study;
- commercial-scale multi-tenancy.

Stating these is part of the evaluation, not an excuse: the report will say what was **not** verified and why.

---

## 4. The six strands

Each strand has a question, a method, an evidence standard and an exit condition. A finding is only recorded as `claim → evidence → severity → recommendation`; anything I cannot verify is recorded as **not verified**, with the reason.

### A. Requirements traceability

**Question:** is every one of the 30 FRs and 10 NFRs actually met, and where is the proof?

**Method:** build a matrix with one row per requirement: status (`Met / Partial / Not met / Not applicable`), evidence (test name, `file:line`, probe output, screenshot), and a note. Cross-check against SPEC §12 and `FR-50-metrics.md`. Where the SPEC claims something the code does not do, the matrix records the claim and the reality side by side.

**Exit condition:** no Must FR unaccounted for; every Partial has a stated reason; every "Met" points at evidence a marker could open.

### B. Functional and data integrity

**Question:** does the core loop work for both roles, and do the five stores stay consistent?

**Method:**

- end-to-end runs per role: first sign-in, practice a session, finish, abandon and resume, read a lesson, open each pillar, export CSV;
- cross-store invariants: every answer belongs to a session owned by the same user; `coverage.attempts` matches attempt counts; `memories.lastReviewedAt` matches the latest answer; due counts match `dueAt`;
- edge cases: double-submit the same answer, two tabs, an account with no attempts, an account with no goal, a class with one learner, a session older than 24 hours, a day rollover in a non-UTC timezone;
- the educator path: segment × period combinations, a learner with no data, a pseudonym from another class.

**Exit condition:** every invariant either holds or has a written exception; defects listed by severity.

### C. Security and privacy

**Question:** can anyone read data they should not, and is anything sensitive exposed?

**Method:**

- an authorisation matrix: anonymous / learner / educator × every route, expecting 401 / 403 / 200;
- IDOR probes: another learner's session id, another class's code, a pseudonym resolved across classes, a forged role in a request body;
- PII scan of every JSON response and both CSVs (ids, emails, names, Clerk ids);
- client bundle scan for secrets;
- CORS preflight and response headers; `npm audit`; Clerk production-configuration review;
- a PDPA checklist: what is collected, consent text, retention, deletion, export, third-party processors (Clerk, Atlas, OpenRouter).

**Decision rule:** any cross-user or cross-class data leak, or any secret in the client, is an automatic **no-go**. Everything else is severity-ranked.

### D. Performance and reliability

**Question:** do the two performance NFRs hold, and what happens when a dependency fails?

**Method:**

- seed a synthetic learner with 5,000 attempts and a 2,000-question bank; measure p50/p95 for session generation and each dashboard endpoint (NFR-01 < 500 ms, NFR-02 < 1 s);
- measure the educator overview at class scale, since it aggregates attempts, coverage, memories and sessions in one request;
- remove the OpenRouter key and confirm every learner page still works (NFR-03);
- simulate a database timeout and an expired Clerk token;
- record cold-start behaviour on the chosen host.

**Exit condition:** a table of measured latency against threshold, and the fallback path demonstrated, not asserted.

### E. Usability, accessibility and human perception

**Question:** can a first-time learner complete the core tasks, and does the built system satisfy the demand the IR survey found?

This is the strand the current evidence base is missing. The IR surveyed 30 students *before* the system existed; that is requirements evidence, not evaluation of the artefact.

**Method (preferred, 5 participants):**

- six tasks: sign in; complete a review session; open a lesson; find what is weak; read the Memory page; export the CSV;
- think-aloud, task success, time on task, one error-recovery task;
- SUS (10 items) plus four open questions mapped to the IR themes: personalisation, weak-topic awareness, retention visibility, dashboard usefulness;
- a heuristic review (Nielsen's ten) alongside, so the findings are not purely sample-dependent.

**Method (fallback, no participants):** heuristic review plus a keyboard/screen-reader quick pass and a 361 px mobile pass, with the absence of user testing stated as a limitation.

**Accessibility quick pass:** keyboard reachability and focus order, labels on every control, contrast on the status colours, `prefers-reduced-motion`, no colour-only meaning.

**Ethics:** anonymous, consent-first, no account data collected; check whether the IR's fast-track approval covers a post-implementation study or needs a short amendment. If it needs one, that is a finding for the plan, not something to work around.

### F. Algorithmic evaluation audit and claims check

**Question:** are the simulation results reproducible, correctly analysed, and fairly framed?

**Method:**

- re-run the primary configuration and the §8.3 sensitivity sweep with the fixed seed; diff against `docs/results/`;
- recompute the paired t-test, Cohen's d and Wilcoxon from `per-learner-*.csv` independently of the project's own `stats.ts`;
- inspect the simulator for circularity — confirm the true parameters are not the engine's BKT/SM-2 parameters;
- audit the static baseline for strawman risk: SPEC §5.7 defines fixed-order, no-review study; the report must say that this is a *conventional* baseline, not a strong one, and discuss external validity;
- check NFR-09 (same seed, identical output) by running twice.

**Exit condition:** every headline number either matches a reproducible run or is corrected; the baseline's limits are stated in the report.

---

## 5. Deployment readiness gate (runs first)

This is a separate, time-critical pass, because a bug found after the URL is public costs more than a day of evaluation. It is a checklist with three severities: **Blocker**, **Ship with a note**, **Post-launch**.

| Area | What is checked |
|---|---|
| Build | clean install, `tsc -b`, tests, production client build |
| Config | production Clerk keys, Atlas IP allowlist, exact `CLIENT_ORIGIN`, `VITE_API_BASE`, no dev seeds |
| Transport | CORS correctness, `Content-Disposition` exposed so the CSV keeps its filename, security headers, rate limiting |
| Data | indexes for the queries actually used, no demo learners in production, backup and restore path, rollback plan |
| Privacy | privacy page accuracy, retention policy, a deletion route (currently none exists), processor list |
| Access | educator promotion path (today a CLI script), admin story, audit trail |
| Operation | health check, structured logs, error visibility, cold-start expectation on a free tier |
| Smoke | post-deploy: both roles, practice, dashboard, educator, CSV |

From reading the code, the items I expect to fail — to be **verified**, not assumed — are: no security headers or rate limiting, hand-rolled CORS with three headers and no `Content-Disposition` exposure, no deletion endpoint, no admin UI, no audit log, single-field indexes only, and no deploy configuration in the repository. The gate will confirm or clear each.

---

## 6. Decision rules

The evaluation ends in a verdict, not a list of observations:

- **No-go:** cross-user or cross-class data leak, secret exposure, core loop broken under production config, data loss on deploy.
- **Fix before demo:** missing rate limiting, no deletion path, CSV filename, cold-start surprises, misleading copy.
- **Report as a limitation:** the single-tenant class model, the eight-learner demo cohort, the absence of a real classroom trial, the breadth-versus-retention trade-off in the simulation.

This is what stops the report from becoming "here are some things I noticed".

---

## 7. Deliverables

1. `docs/evaluation/REPORT.md` — executive summary, method, findings by strand, FR/NFR verdicts, limitations, recommendations, appendix.
2. `docs/evaluation/traceability.md` — the 30 + 10 matrix with evidence pointers.
3. `docs/evaluation/deployment-readiness.md` — the gate, severity-ranked, with a go/no-go line.
4. `docs/evaluation/evidence/` — command outputs, probe results, screenshots, CSV diffs.
5. A one-page supervisor summary.
6. Optional: an HTML matrix artifact for the dashboard, if it helps the viva.

---

## 8. Sequence and effort

| Phase | Work | Effort |
|---|---|---|
| 0 | Deployment gate (Strand C light + §5) | 3–4 h |
| 1 | A + B — traceability and functional/data integrity | 8–10 h |
| 2 | C + D — security/privacy and performance/reliability | 8–10 h |
| 3 | E — usability (5 participants) or heuristic fallback | 6–8 h / 2–3 h |
| 4 | F — simulation audit and claims check | 3–4 h |
| 5 | Report, matrix, evidence pack | 8–12 h |

**Total:** roughly 36–48 hours with participants, 30–35 without — three to four working days. Phase 0 is independent and can start immediately; Phase 4 is deterministic and can run in parallel with Phase 3.

---

## 9. Limitations of this evaluation

- It is an internal, evidence-based audit, not a certified security or accessibility assessment.
- Some production checks need credentials or dashboard access; those will be marked **not verified in production** rather than guessed.
- A five-participant usability sample is convenience sampling. It can find problems; it cannot estimate population usability. The report will say so.
- The simulation measures the engine against a defined baseline, not learning in a real classroom.
- Time before deployment may force Phase 3 into the heuristic fallback; that changes the strength of the claim, not the honesty of it.

---

## 10. What I need to start

Assumptions, to be corrected if wrong:

- **Deployment target:** Vercel (client) + Render (API) + MongoDB Atlas M0, per the two `.env.example` files.
- **Audience:** the final report and the supervisor, so formal tone and citations back to IR/SPEC.
- **Participants:** not yet arranged; Strand E defaults to the heuristic fallback unless five are available.
- **Deadline:** unknown; the sequence above assumes the evaluation can follow the deploy.

If any of those is wrong, only the order changes — the strands do not.
