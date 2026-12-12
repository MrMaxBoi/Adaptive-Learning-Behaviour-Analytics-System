# 4.2.1 Architecture, 4.2.4 Class Diagram, 4.3 Database Design

Diagram sources are in `design/` (`architecture.puml`, `class-diagram.puml`, `erd.puml`). Rendered images go to `diagrams/design/` (gitignored); regenerate with `bash docs/fyp/render-diagrams.sh`.

Everything below is taken from the code: `server/src/app.ts` (middleware), `server/src/routes/*.ts`, `server/src/services/*.ts`, `server/src/engine/`, and `server/src/db/models/index.ts` (schemas and indexes).

---

## 4.2.1 System Architecture

The system is a three-tier web application deployed as **one service**.

| Tier | Technology | Responsibility |
|---|---|---|
| Presentation | React 18 single-page application built with Vite; React Router 6, TanStack Query 5, Recharts, Clerk React SDK | Renders every page, holds no business rules, and sends each API call with the Clerk session token as a Bearer header. |
| Application | Node.js 22 and Express 4 in one Docker container on Railway | Serves the built client and the JSON API from the same origin. Requests pass through security middleware, then a router, a service and the adaptive engine. |
| Data | MongoDB Atlas (database `fyp`, 9 collections) through Mongoose 8 | Stores users, content, sessions, attempts and the learner model. |

**External services**

- **Clerk** handles sign-up, sign-in and session tokens in the browser. The server verifies each token and, when the token has no email or name, reads the profile from Clerk's Backend API.
- **OpenRouter** is called by the server only, and only by the AI insight service. When it is unavailable, a deterministic template is used.

**Request path**

1. `helmet` sets security headers (CSP, HSTS, `nosniff`, frame and referrer policies).
2. CORS allows only the configured client origins.
3. In production, a rate limit allows 120 requests per minute per address on `/api/v1`, and 10 on `/api/v1/dashboard/insight` because it can call the LLM.
4. `clerkMiddleware` verifies the token. `requireAuth` finds the user, or creates one with role `learner` on first sign-in. `requireRole('educator')` guards the educator routes and the class export.
5. A router (`me`, `practice`, `dashboard`, `educator`, `export`) validates the body with Zod and calls a service.
6. Services read and write through repositories (Mongoose models). The adaptive engine is a set of pure functions (grading, SM-2 scheduler, retention, BKT mastery, stage detection, selection strategies, format choice) with no database access, which is why the same engine also runs the offline simulation.

**Administration and deployment**

- The System Administrator runs command-line scripts (`seed`, `seed:demo`, `make-educator`, `simulate`, `figures`) from a terminal, locally or through `railway run`, directly against Atlas.
- A push to the GitHub repository triggers a Docker build on Railway; `/api/v1/health` is the health check (200 with `db: "up"`, 503 when the database is unreachable).

---

## 4.2.4 Class Diagram

The diagram shows the domain classes, their attributes, and the operations the system performs on them.

- **Learner and Educator** are specialisations of an abstract **User**. They are stored in one `users` collection, distinguished by `role`.
- **Embedded classes** (`BktParams`, `PlanItem`, `SessionSummary`, `MasteryPoint`, `CoachPick`) are stored inside their parent document, so they are drawn as compositions.
- **Memory** is keyed by `conceptId`, not by question. Several questions (the multiple-choice, listen, look-alike, build and type forms of one kana) share a concept, so a learner has one memory record per concept.

**Where each operation is implemented**

| Class | Operation | Code |
|---|---|---|
| User | `signIn()` (first sign-in creates the record) | `middleware/auth.ts` `requireAuth` |
| User | `updateProfile()` | `routes/me.routes.ts` `PATCH /me` |
| User | `exportAttempts()` | `services/export.service.ts` `exportMyAttempts` |
| Learner | `completeOnboarding()` | `routes/me.routes.ts` `POST /me/onboarding` |
| Learner | `markIntroSeen()` | `services/practice.service.ts` `markIntroSeen` |
| Learner | `startSession()` | `services/practice.service.ts` `createSession` |
| Learner | `viewDashboard()` | `services/verdict.service.ts` `getVerdicts` |
| Educator | `getClassOverview()`, `getClassLearner()` | `services/educator.service.ts` |
| Educator | `exportClassAttempts()` | `services/export.service.ts` |
| Skill | `getIntro()` | `services/practice.service.ts` `getIntro` |
| Question | `check()` | `submitAnswer` (`matchesTyped` for typed answers) |
| Question | `toPublic()` | `questionToPublic` (hides the answer) |
| Session | `submitAnswer()`, `finish()`, `abandon()` | `services/practice.service.ts` |
| Memory | `update()` (SM-2) | `engine/scheduler.ts` `updateMemory` |
| Memory | `retention()`, `project()` | `engine/retention.ts` `retention`, `projectRetention` |
| KnowledgeCoverage | `update()` (BKT), `classify()` | `engine/mastery.ts` `updateMastery`, `masteryStatus` |
| QuestionExposure | `recordShown()` | `repositories` `exposures.recordShown` |
| CoachNote | `build()` | `services/coach.service.ts` `buildCoachNote` |

---

## 4.3 Database Design

MongoDB is a document database, so the ERD shows **collections** as entities and **references** (stored ids) as relationships. MongoDB does not enforce foreign keys; the services keep references valid. Embedded arrays and objects are listed inside their collection.

Key: **PK** primary key (`_id`), **UK** unique, **FK** reference to another collection, **IX** indexed.

### Relationships

| From | To | Cardinality | Through |
|---|---|---|---|
| users | sessions, attempts, memories, knowledgecoverage, questionexposures, coachnotes | 1 to 0..* | `userId` |
| sessions | attempts | 1 to 0..* | `sessionId` |
| skills | questions | 1 to 1..* | `skillId` |
| skills | knowledgecoverage | 1 to 0..* | `skillId` |
| questions | attempts, questionexposures | 1 to 0..* | `questionId` |
| questions | memories | many to many, by concept | shared `conceptId` |
| skills | skills | many to many | `prerequisites[]` |
| users | skills | many to many | `uncoveredSkillIds[]` |
| sessions | questions | many to many | `plan[].questionId` |

### Table 4.x: users

| Field | Type | Constraint | Description |
|---|---|---|---|
| _id | ObjectId | PK | Generated id |
| clerkUserId | String | required, UK, IX | Clerk subject id |
| email | String | required, UK, lower-case | Account email |
| displayName | String | required | Name shown in the app |
| role | String | required; `learner` or `educator` | Access level |
| classCode | String | IX; default null | Class the user belongs to or, for an educator, reads |
| dailyGoal | Number | default null | Answers per day the learner aims for |
| onboardedAt | Date | default null | When the first-run intro was completed |
| termsAcceptedAt | Date | default null | When the Terms and Privacy Policy were accepted |
| termsVersion | String | default null | Version of the legal pages accepted |
| uncoveredSkillIds | String[] | FK skills; default [] | Topics whose lesson the learner finished |
| createdAt | Date | default now | Account creation time |

### Table 4.x: skills

| Field | Type | Constraint | Description |
|---|---|---|---|
| _id | String | PK | Skill id, e.g. `hira-k` |
| name | String | required | Display name |
| topic | String | required | Topic group |
| level | Number | required | Curriculum level, used for ordering |
| prerequisites | String[] | FK skills; default [] | Skills that should be mastered first |
| bkt.pInit | Number | required | BKT prior probability of knowing the skill |
| bkt.pTransit | Number | required | BKT probability of learning on each attempt |
| bkt.pSlip | Number | required | BKT probability of a wrong answer when known |
| bkt.pGuess | Number | required | BKT probability of a right answer when not known |
| intro | Object | default null | Lesson content shown before the first exercises |

### Table 4.x: questions

| Field | Type | Constraint | Description |
|---|---|---|---|
| _id | String | PK | Question id, e.g. `q-kana-ka-t` (suffix = format) |
| skillId | String | required, FK skills, IX | Skill the question tests |
| conceptId | String | required, IX | Concept (one kana or word) shared by its question forms |
| type | String | required; `mcq`, `listen`, `lookalike`, `build`, `type` | Question format |
| prompt | String | required | Question text |
| options | String[] | default [] | Choices; empty for typed questions |
| answer | String | required | Correct answer |
| accept | String[] | optional | Other accepted spellings for typed answers |
| say | String | default null | Text spoken for listening questions |
| explanation | String | required | Feedback shown after answering |
| difficulty | Number | required; 1, 2 or 3 | Used to match format to how well the item is known |

### Table 4.x: sessions

| Field | Type | Constraint | Description |
|---|---|---|---|
| _id | ObjectId | PK | Generated id |
| userId | ObjectId | required, FK users, IX | Learner |
| strategy | String | required; `adaptive`, `static`, `redo` | How the session was planned |
| focusSkillId | String | FK skills; default null | Topic the session is limited to |
| stage | String | required | Learner stage when planned (`cold_start` to `advanced_expansion`) |
| plan[].questionId | String | required, FK questions | Planned question, in order |
| plan[].reason | String | required | `due_review`, `weak_skill`, `new_content`, `reinforcement` or `redo` |
| startedAt | Date | required | Start time |
| endedAt | Date | default null | Set when finished |
| abandonedAt | Date | default null | Set when discarded with answers |
| summary.answered | Number | default 0 | Questions answered |
| summary.correct | Number | default 0 | Correct answers |
| summary.avgResponseMs | Number | default 0 | Mean response time |

### Table 4.x: attempts

| Field | Type | Constraint | Description |
|---|---|---|---|
| _id | ObjectId | PK | Generated id |
| userId | ObjectId | required, FK users, IX | Learner |
| sessionId | ObjectId | required, FK sessions, IX | Session the answer belongs to |
| questionId | String | required, FK questions | Question answered |
| skillId | String | required, IX | Copied from the question for fast aggregation |
| conceptId | String | required, IX | Copied from the question for fast aggregation |
| selected | String | required | Answer given |
| correct | Boolean | required | Whether it was right |
| responseTimeMs | Number | required | Time from display to answer |
| quality | Number | required; 0-5 | SM-2 grade from correctness and speed |
| reason | String | required | Why the question was selected |
| answeredAt | Date | required | Time of the answer |

### Table 4.x: memories

| Field | Type | Constraint | Description |
|---|---|---|---|
| _id | ObjectId | PK | Generated id |
| userId | ObjectId | required, FK users; UK with conceptId | Learner |
| conceptId | String | required; UK with userId | Concept remembered |
| repetitions | Number | default 0 | Consecutive successful reviews (SM-2) |
| easeFactor | Number | default 2.5 | SM-2 ease factor |
| intervalDays | Number | default 0 | Current review gap; also the recall half-life |
| lastReviewedAt | Date | default null | Last review |
| dueAt | Date | default null | Next review due |
| totalReviews | Number | default 0 | All reviews |
| totalCorrect | Number | default 0 | Correct reviews |

### Table 4.x: knowledgecoverage

| Field | Type | Constraint | Description |
|---|---|---|---|
| _id | ObjectId | PK | Generated id |
| userId | ObjectId | required, FK users; UK with skillId | Learner |
| skillId | String | required, FK skills; UK with userId | Skill |
| pMastery | Number | required | BKT probability the skill is known |
| status | String | required; `not_started`, `weak`, `developing`, `mastered` | Classification of pMastery |
| attempts | Number | default 0 | Answers on this skill |
| correct | Number | default 0 | Correct answers on this skill |
| firstSeenAt | Date | default null | First answer on the skill |
| masteredAt | Date | default null | When it first became mastered |
| history[] | { at: Date, pMastery: Number } | last 100 kept | Mastery over time |

### Table 4.x: questionexposures

| Field | Type | Constraint | Description |
|---|---|---|---|
| _id | ObjectId | PK | Generated id |
| userId | ObjectId | required, FK users; UK with questionId | Learner |
| questionId | String | required, FK questions; UK with userId | Question |
| timesShown | Number | default 0 | Times planned into a session |
| lastShownAt | Date | required | Last time planned; used to avoid repeats |

### Table 4.x: coachnotes

| Field | Type | Constraint | Description |
|---|---|---|---|
| _id | ObjectId | PK | Generated id |
| userId | ObjectId | required, FK users, IX; UK with dayKey | Learner |
| dayKey | String | required; UK with userId | Day the note is for, in the learner's time zone |
| fingerprint | String | required | Learner state that produced the note; a change rebuilds it |
| headline | String | required | Note heading |
| evidence | String | required | Why the coach suggests it |
| picks[] | { kind, skillId, label, meta, why, minutes } | | Suggested activities (`review`, `lesson`, `drill`) |
| generatedAt | Date | required | Creation time |
| source | String | `rules` or `ai`; default `rules` | Currently always `rules` |
| regenerationsUsed | Number | default 0 | Manual rebuilds used today (limit 2) |
