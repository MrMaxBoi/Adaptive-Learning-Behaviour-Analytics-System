# 4.2.1 Use Case List

Checked against the running code: client routes in `client/src/App.tsx`, API routes in `server/src/routes/*.ts`, and the command-line scripts in `server/package.json`.

Diagram source: `use-case-diagram.puml`. Rendered image: `diagrams/use-case/use-case-diagram.png` (gitignored; regenerate with `bash docs/fyp/render-diagrams.sh`).

## Actors

| Actor | Type | Description |
|---|---|---|
| Registered User | Primary (generalised) | Any signed-in account. Learner and Educator inherit its use cases. |
| Learner | Primary | Practises, and views their own progress analytics. |
| Educator | Primary | Reads analytics for the one class assigned to them. Read-only: cannot change learners, content or roles. |
| System Administrator | Primary, off-interface | The developer or operator. Performs administration through command-line scripts and documented procedures; there is no administration page. |
| Clerk | External system | Handles registration, sign-in, sessions and sign-out. |
| AI Service (OpenRouter) | External system | Writes the learner's AI insight. When it is unavailable, the system uses a template instead. |

## Use cases

| ID | Use case | Actor | Evidence in code | FR |
|---|---|---|---|---|
| UC01 | Register Account | Registered User, Clerk | `/sign-up`, Clerk `SignUp` | FR-01 |
| UC02 | Sign In | Registered User, Clerk | `/sign-in`, Clerk `SignIn` | FR-01 |
| UC03 | Complete First-Run Onboarding (includes Accept Terms and Privacy Policy) | Learner | `/welcome`, `/accept-terms`, `POST /me/onboarding` | — |
| UC04 | Start Adaptive Practice Session (includes Build Session Plan) | Learner | `POST /practice/sessions` | FR-40, 41, 42 |
| UC05 | Start Topic-Focused Session (includes Build Session Plan) | Learner | `POST /practice/sessions` with `focusSkillId`; `GET /practice/topics` | FR-44, 46 |
| UC06 | View Topic Lesson (extends UC05 on first visit) | Learner | `GET /practice/topics/:skillId/intro`, `POST …/intro-seen` | FR-45 |
| UC07 | Answer Question (includes Update Memory and Mastery) | Learner | `POST /practice/sessions/:id/answers` | FR-10, 11, 13, 21, 30 |
| UC08 | Finish Session and View Summary | Learner | `POST /practice/sessions/:id/finish` | FR-12 |
| UC09 | Redo Missed Questions (extends UC08 when the session had misses) | Learner | `POST /practice/sessions` with the redo field | — |
| UC10 | Resume or Discard Unfinished Session | Learner | `GET /practice/sessions/active`, `POST …/abandon` | — |
| UC11 | View Home Dashboard (includes Generate AI Learning Insight) | Learner, AI Service | `/`; `GET /me`, `/dashboard/verdicts`, `/summary`, `/today`, `/coach`, `/accuracy`, `/insight`, `/practice/topics` | FR-50, 51, 52, 55 |
| UC12 | View Memory and Retention | Learner | `/progress/memory`; `GET /dashboard/memory`, `/verdicts`, `/summary`, `/projection` | FR-22, 23, 53 |
| UC13 | View Topics and Topic Detail | Learner | `/progress/topics`, `/progress/topics/:skillId` | FR-31, 32 |
| UC14 | View Accuracy | Learner | `/progress/accuracy`; `GET /dashboard/accuracy` | FR-50 |
| UC15 | View Learning Habits | Learner | `/progress/habits`; `GET /dashboard/habits/calendar`, `/habits/day/:date` | FR-50 |
| UC16 | Manage Profile | Registered User | `/profile`; `PATCH /me` | FR-03 |
| UC17 | Export Own Answers (CSV) | Registered User | `GET /export/attempts.csv` | FR-56 |
| UC18 | Sign Out | Registered User, Clerk | Clerk `UserButton` | FR-01 |
| UC19 | View Class Overview | Educator | `/educator`; `GET /educator/classes/:code/overview` | FR-54 |
| UC20 | View Learner Detail (extends UC19 when a row is selected) | Educator | `GET /educator/classes/:code/learners/:pseudonym` | FR-54 |
| UC21 | Export Class Answers (CSV) | Educator | `GET /export/classes/:code/attempts.csv` | FR-56 |
| UC22 | Seed Question Bank and Topics | System Administrator | `npm run seed` | — |
| UC23 | Assign Educator Role and Class | System Administrator | `npm run make-educator -- <email> <CLASS>` | FR-02 |
| UC24 | Generate Demo Class | System Administrator | `npm run seed:demo` | — |
| UC25 | Run Adaptive vs Static Simulation | System Administrator | `npm run simulate`, `npm run figures` | FR-43, 60, 61 |
| UC26 | Back Up, Restore or Delete Learner Data | System Administrator | `docs/DEPLOYMENT.md` procedures | — |

Total: 26 use cases plus 4 included use cases. Specifications, activity diagrams and sequence diagrams are needed for UC01–UC21. For UC22–UC26, one short specification table each is enough, marked "performed through the command line".

## Wording for the report

> The Educator is not an administrator. The Educator's access is read-only and limited to one class. Administrative functions (provisioning educators, seeding content, generating demonstration data, running the evaluation simulation, and backup, restore and deletion) are performed by a System Administrator through command-line scripts. A graphical administration interface was excluded from scope and is listed under Limitations and Recommendations.

## Decisions taken in this list

- **Register and Sign In are separate**, following the exemplar documents, even though Clerk handles both.
- **The static baseline session is not a learner use case.** It is hidden behind `VITE_SHOW_BASELINE` so real learners' data is not mixed with baseline sessions. It appears in UC25 instead.
- **The AI Service attaches to the AI insight only.** Only `ai-insight.service.ts` calls OpenRouter. The coach note and the verdict cards are deterministic.
- **FR-53 (retention projection) is on the Memory page.** The "If you stop reviewing" card plots the five weakest items' recall at now, 1, 3, 7 and 14 days from `GET /dashboard/projection`, against the 50% forgotten line.
- **Skipping a lesson records nothing.** Only finishing a lesson calls `intro-seen`; a skipped topic becomes uncovered once it has been practised (UC06).
