# FYP Final Document — Roadmap

Built from four top-graded APU3F2408SE final documents (Hu Yong Jun, Chin Yong Hao, Jeff Wong Ye, Hew Wen Kang), the IR (`TP080141ChanHaoHean_IR.pdf`), `docs/SPEC.md`, and the current app.

> **Superseded for structure and format by `docs/fyp/FORMAT-ALIGNMENT.md`**, which follows the official SEM 2 guideline (2023). In particular: the sample code ("challenging functions") goes in **4.6 Execution**, and **4.7 is the chapter summary**.

## 1. What the four exemplars have in common

All four use the same APU skeleton. Chapters 1–3 are the IR carried forward; Chapters 4–6 are new.

| | Hu | Chin | Jeff | Hew |
|---|---|---|---|---|
| Total pages | 230 | 486 | 351 | 426 |
| Chapter 4 pages | ~97 (76–172) | ~245 (82–326) | ~192 (101–292) | ~217 (122–338) |
| Testers in UAT | ~8 (by role) | 3 | 3 | ~6 |
| Figures | 64 | 324 | 228 | 170 |

### Chapter 4: Design and Implementation (identical order in all four)

| Section | Content | Format used |
|---|---|---|
| 4.1 Introduction | One page: what the chapter covers | Prose |
| 4.2.1 Use Case Diagram | All actors and use cases | One UML diagram |
| 4.2.2 Use Case Specification | One table per use case | Description · Actor · Pre-condition · Post-condition · Standard Process · Alternative Flow · Exception Flow (E1, E2…) |
| 4.2.3 Class Diagram | Classes per role/domain | UML |
| 4.2.4 Activity Diagrams | **One per use case** | UML, swimlanes User / System |
| 4.2.5 Sequence Diagrams | **One per use case** | UML |
| 4.3 Database Design | ERD + schema table per entity | Field · Type · Constraint · Description |
| 4.4 Interface Design | **One wireframe per page** | Low-fidelity, one figure per page |
| 4.5 Test Case Preparation | Unit test tables per page (Actual/Result blank) + UAT form | `TCNO · Action/Input · Expected · Actual · Result` |
| 4.6 Execution / User Manual | **One real screenshot per page** with 2–5 lines explaining it | Screenshot + prose |
| 4.7 Challenging Functions | 3 functions, code snippet + walkthrough | Code figure + prose |
| 4.8 Summary | Half a page | Prose |

UAT form (all four use the same one): tester name, role/job, date, start/end time; five criteria — **Meeting objectives, User-friendly, Overall performance, Security, Free from errors** — on Excellent (5) / Very Good (4) / Fair (2–3) / Poor (1–0); tester feedback; developer response.

### Chapter 5: Result and Discussion
5.1 Unit testing (the 4.5 tables re-printed with Actual + Pass/Fail filled in) · 5.2 UAT (one filled form per tester) · 5.3 Summary.

### Chapter 6: Conclusion
6.1 Critical Evaluation · 6.2 Limitation · 6.3 Recommendation. Hew's 6.1 is the strongest model: **comparison with similar systems · achievement of objectives · contribution · strengths**.

### Appendices
A PPF · B Ethics form · C Log sheets · D **Poster** · E Gantt chart · F Sample code · G Respondent demographic profile.

## 2. Where your project differs from the exemplars

These are advantages, and the document should show them rather than hide them in the template:

1. **Objective 1.4.6 is an experimental evaluation.** None of the four exemplars compare against a baseline. You have a paired simulation (100 learners × adaptive vs static, d = 3.64, sensitivity sweep). That needs its own section in Chapter 5; the template has no slot for it.
2. **You have an algorithm, not just CRUD.** SM-2, retention estimate, BKT mastery, stage detection, the session builder, the static baseline. Exemplars only describe algorithms in 4.7. Yours need a design section in 4.2.
3. **You have 354 automated tests.** Exemplars' "unit testing" is manual click-through tables. Keep the tables (markers expect them) and add the automated suite as extra evidence.
4. **It is deployed** (Railway, single host). Exemplars mostly ran on localhost.

And these are gaps a marker will notice, because every exemplar has them:

| Gap | Why it matters | Fix |
|---|---|---|
| No **Administrator** actor | All four exemplars have an admin role | State it in 1.5 scope: educators are provisioned by script; admin UI excluded. Put it in 6.2 Limitations. Do not build it now. |
| IR lists **Educational Technology Researchers** as secondary users (IR 1.6.3/1.6.4) | No researcher role exists in the app | Re-scope: researcher needs are met by CSV export (FR-56) and the simulation tool (FR-60). Say so in 1.5 and 1.6.4. |
| IR abstract promises **usability testing with students** | Not done yet | UAT in 5.2 (see Phase 4). |
| No **poster** | Appendix D in all four | Make one (A3/A2, one page). |
| IR Chapter 4 is "Conclusion" | Final doc's Chapter 4 is Design | Move IR Ch 4 content into Ch 6 and rewrite. |
| SPEC grew past the IR (focus sessions, lessons, five question formats, resume, four-pillar educator page) | Marker compares final doc to IR | Add a short "Changes since the IR" subsection in 1.5 or 4.1 listing each addition and why. |

## 3. Your Chapter 4, mapped to the app

### 4.2 Design — proposed subsections

- **4.2.1 System Architecture** *(new, not in exemplars)* — browser → Railway (Express serving SPA + `/api/v1`) → MongoDB Atlas; Clerk for auth; OpenRouter for the optional AI insight with template fallback.
- **4.2.2 Use Case Diagram**
- **4.2.3 Use Case Specifications**
- **4.2.4 Class Diagram** — from the Mongoose models and services
- **4.2.5 Activity Diagrams** — one per use case
- **4.2.6 Sequence Diagrams** — one per use case
- **4.2.7 Adaptive Engine Design** *(new)* — from SPEC §5: memory update (SM-2), retention probability and projection, BKT mastery and skill states, learner stage (IR Table 7), session builder pools and reasons, static baseline, scoped sessions. Use flowcharts and the IR's Tables 7–8.

### Actors and use cases (from SPEC FRs and the routes in `client/src/App.tsx`)

Actors: **Learner**, **Educator**, external **Clerk**, external **AI service (OpenRouter)**.

| # | Use case | Actor | FR |
|---|---|---|---|
| UC1 | Register / sign in | Learner, Educator | FR-01 |
| UC2 | Accept terms and privacy notice | Learner | — |
| UC3 | Complete first-run welcome | Learner | — |
| UC4 | Start adaptive practice session | Learner | FR-40, 41, 42 |
| UC5 | Start topic-focused session | Learner | FR-44, 46 |
| UC6 | View / skip / replay topic lesson | Learner | FR-45 |
| UC7 | Answer question and receive feedback | Learner | FR-10, 11, 13 — «include» update memory (FR-21), update mastery (FR-30) |
| UC8 | Resume an unfinished session | Learner | — |
| UC9 | View home dashboard (four pillars + review-next) | Learner | FR-50, 51, 52 |
| UC10 | View Memory (retention + projection) | Learner | FR-22, 23, 53 |
| UC11 | View Topics and topic detail | Learner | FR-31, 32 |
| UC12 | View Accuracy | Learner | FR-50 |
| UC13 | View Habits / consistency | Learner | FR-50 |
| UC14 | View AI learning insight | Learner | FR-55 |
| UC15 | Manage profile | Learner | FR-03 |
| UC16 | View class overview (period, segment, four pillars) | Educator | FR-54 |
| UC17 | View individual learner drill-down | Educator | FR-54 |
| UC18 | Export CSV | Educator (researcher) | FR-56 |
| UC19 | Sign out | Both | FR-01 |

19 use cases → 19 specs, 19 activity diagrams, 19 sequence diagrams. That is the exemplars' density (Jeff 28, Chin 25). Check the list against the app before drawing; merge or split as the real flows require.

### 4.3 Database Design
MongoDB has no foreign keys, so draw the ERD as collections with references (`userId`, `skillId`, `questionId`, `sessionId`) and say that in one sentence. One schema table per collection, plus a short index table (the `classCode` index added in the gate counts). Source: SPEC §4 and `server/src` models.

### 4.4 Interface Design and 4.6 Execution — page list (same list for both)

Sign in · Sign up · Terms · Privacy · Welcome · Accept terms · Home · Practice (start, lesson, question for each of the five formats, feedback, session summary) · Memory · Topics · Topic detail · Accuracy · Habits · Profile · Educator class overview · Educator learner drill-down · 404.

Wireframes: low-fidelity (Figma, Excalidraw or Balsamiq), not screenshots. Screenshots for 4.6: from the deployed Railway URL with reseeded demo data, so nothing reads "0 active this week".

### 4.5 Test Case Preparation
- **4.5.1 Introduction**
- **4.5.2 Unit Testing** — one table per page above, in the exemplar format. Prefix IDs per page (`SI1`, `PR1`, `ED1`…). Include validation, empty states, wrong role (learner opening `/educator`), unauthenticated access.
- **4.5.3 Automated Test Suite** *(new)* — what the 32 Vitest files cover, grouped by engine / services / routes / integration.
- **4.5.4 UAT Preparation** — one five-criteria form for learners, with an extra educator-tasks section. Optionally add SUS (10 items) so 1.4.6 has a standard usability score.

### 4.7 Challenging Functions — pick three, optionally four
1. **Adaptive session builder** — stage → pool proportions → selection with reasons (FR-40–42).
2. **Post-answer model update** — SM-2 + retention + BKT in one transaction (FR-21, 22, 30).
3. **Educator class aggregation** — one-window aggregation, prior-window deltas, segments, term-stable pseudonyms resolved inside the caller's class.
4. *(optional)* **Simulation harness** — paired seeds, simulated forgetting, delayed post-test (FR-60).

Each: what it does, why it is hard, code figure, line-by-line walkthrough, one result.

## 4. Your Chapter 5 and Chapter 6

### Chapter 5: Result and Discussion
- **5.1 Unit Testing** — 4.5.2 tables with Actual + Result filled in; then the automated run (354 passed, command, duration).
- **5.2 User Acceptance Testing** — one filled form per tester, plus a summary table of the scores. **Decided: 5 learners, no lecturers.** Each learner also does two educator tasks on a test educator account over the demo class ("find the weakest topic in the class", "open one learner's detail"), reported as students acting as an educator, not as lecturer evidence. Five sits at the top of SPEC §8.4's 3–5 and within the exemplars' 3–8. The missing lecturer evaluation goes in 6.2 and 6.3.
- **5.3 Adaptive vs Static Evaluation** *(new; answers Objective 1.4.6)* — design, metrics, results tables and figures from `docs/results/`, effect size and test, sensitivity sweep, **threats to validity** (simulated learners, static baseline definition, model assumptions).
- **5.4 Non-functional Results** *(new)* — NFR measurements, security controls, deployment (from `docs/evaluation/deployment-readiness.md`).
- **5.5 Summary**

### Chapter 6: Conclusion (follow Hew's 6.1)
- **6.1 Critical Evaluation**
  - 6.1.1 Comparison with similar systems — reuse IR Table 4 (Duolingo, Anki, Bunpo, Quizlet) with a "final system" column.
  - 6.1.2 Achievement of objectives — table of 1.4.1–1.4.6 with status and evidence (section and figure numbers).
  - 6.1.3 Contribution
  - 6.1.4 Strengths
- **6.2 Limitations** — simulated learners rather than a long field study; small UAT sample; single content domain; no admin role; educator provisioning by script; free-tier database with no automatic backup; deletion is a manual procedure; dependency advisories accepted.
- **6.3 Recommendations** — longitudinal study with real learners, admin and class management, deletion endpoint, more content domains, learned parameters instead of fixed SM-2/BKT constants.

## 5. Chapters 1–3: what changes from the IR

| Section | Change |
|---|---|
| Abstract | Rewrite in past tense with results: the simulation numbers and the UAT outcome |
| 1.5 Scope | Add: changes since the IR; admin excluded; researcher needs met via export + simulation |
| 1.6.4 Functionalities | Align with what was built; remove or mark what was not |
| 1.7 Overview | Rename to "Overview of the Report"; describe Chapters 4–6 |
| 1.8 Project Plan | Updated Gantt showing actual dates for the implementation semester |
| 2.3 Technical Research | Confirm React/Vite, TypeScript, Clerk, Railway and OpenRouter are justified; add any that are missing |
| 3.1 Methodology | Add evidence that Kanban was followed: board screenshots, `docs/DEVLOG.md` |
| IR Chapter 4 | Removed; its content moves into Chapter 6 |

## 6. Roadmap

Ordered by dependency. Assumes about four weeks; tell me the deadline and I'll put dates on it.

### Phase 1 — Freeze and prepare (days 1–2)
- [ ] Freeze features. Only bug fixes from here.
- [ ] Reseed demo data relative to today; confirm the deployed app reads well on every page.
- [ ] Confirm the final use case list (section 3) against the app.
- [ ] Check the ethics approval (IR Appendix B) covers a post-implementation UAT; file an amendment if not. **This gates Phase 4, so start it now.**
- [ ] Recruit testers: 5 learners, 2 educators.

### Phase 2 — Design artefacts (days 3–10, the largest block)
- [ ] Architecture diagram.
- [ ] Use case diagram + 19 specifications.
- [ ] Class diagram.
- [ ] 19 activity diagrams.
- [ ] 19 sequence diagrams.
- [ ] Engine design section (SPEC §5 → prose + flowcharts).
- [ ] ERD + schema tables + index table.
- [ ] Low-fidelity wireframes for every page.

Tip: draw activity and sequence diagrams in PlantUML or Mermaid from the actual route and service code, so they match the implementation.

### Phase 3 — Test preparation and execution (days 8–14, overlaps Phase 2)
- [ ] Unit test tables per page (4.5.2).
- [ ] Execute every row on the deployed app; fill Actual and Result (5.1).
- [ ] Run the automated suite; capture the result (4.5.3, 5.1).
- [ ] Screenshots of every page with explanations (4.6).
- [ ] Three challenging functions with code figures (4.7).

### Phase 4 — UAT (days 12–18; needs ethics cleared)
- [ ] Run sessions on the deployed URL; fill one form per tester.
- [ ] Add SUS if you use it.
- [ ] Write the developer response to each tester's feedback.
- [ ] Fix only small issues they find; record each fix.

### Phase 5 — Evaluation write-up (days 14–20, can run in parallel)
- [ ] 5.3 from `docs/results/` with figures and threats to validity.
- [ ] 5.4 non-functional results from the gate report.

### Phase 6 — Chapters 1–3 revision and Chapter 6 (days 18–24)
- [ ] Apply section 5 edits.
- [ ] Write Chapter 6 with the objectives evidence table.
- [ ] Rewrite the abstract last.

### Phase 7 — Appendices and finishing (days 24–28)
- [ ] Poster, final Gantt, log sheets for this semester, sample code appendix, demographic profile.
- [ ] Regenerate the table of contents, list of figures and list of tables.
- [ ] Check every figure and table is referenced in the text.
- [ ] References in one style; add the sources used in Chapters 4–6 (SM-2, BKT, SUS, Cohen's d).
- [ ] Full read-through against the six objectives; supervisor review.

## 7. Target size
Chapter 4 at 120–160 pages and a total of 300–380 pages sits in the exemplars' range. Size comes from one diagram, wireframe, screenshot and test table per use case or page, not from longer prose.
