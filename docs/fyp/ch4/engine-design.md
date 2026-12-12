# 4.2.7 Adaptive Engine Design

Flowchart sources are in `engine/` (E1-E8). Rendered images go to `diagrams/engine/` (gitignored); regenerate with `bash docs/fyp/render-diagrams.sh`.

The engine is a set of **pure functions** in `server/src/engine/` and `server/src/services/formats.ts`. They read no clock and no database: the caller passes the learner's state and the current time in, and stores what comes out. This is what lets the same code run in the live app and in the offline adaptive-versus-static simulation (Objective 1.4.6), and makes every rule unit-testable.

| Figure | Component | Function | File |
|---|---|---|---|
| E1 | The adaptive loop (overview) | `createSession`, `submitAnswer` | `services/practice.service.ts` |
| E2 | Answer grading | `gradeAnswer`, `gradingFor` | `engine/grading.ts`, `shared/src/engine.ts` |
| E3 | Memory scheduling (SM-2) | `updateMemory` | `engine/scheduler.ts` |
| E4 | Recall estimate, bands, projection | `retention`, `retentionBand`, `getProjection` | `engine/retention.ts`, `services/dashboard.service.ts` |
| E5 | Skill mastery (BKT) | `updateMastery`, `masteryStatus` | `engine/mastery.ts` |
| E6 | Stage detection | `determineStage` | `engine/stage.ts` |
| E7 | Session builder | `buildScopedSession`, `buildAdaptiveSession`, `buildPools` | `engine/strategies/` |
| E8 | Question format choice | `chooseFormats` | `services/formats.ts` |

---

## E1 The adaptive loop

The engine works at two moments.

- **At session start**, it reads the learner snapshot, determines the stage, fills ten slots from four pools, picks a question format for each item, and stores the plan with a reason for every question.
- **On every answer**, it grades the answer, updates the concept's memory with SM-2 and the skill's mastery with BKT, and stores the attempt.

The dashboards only read the stored state: recall is estimated from each memory record when a page asks for it. What is due and what is weak then feeds the next session's pools, which closes the loop.

## E2 Answer grading

SM-2 needs a quality grade from 0 to 5. The system derives it from correctness and response time, so a slow right answer counts as weaker evidence than a fast one.

| Outcome | Quality |
|---|---|
| Wrong | 1 |
| Right, slower than `slowMs` | 3 (slow) |
| Right, between `fastMs` and `slowMs` | 4 (normal) |
| Right, `fastMs` or faster | 5 (fast) |

**Table E.2: Time limits by format** (base 4,000 ms fast, 12,000 ms slow; both configurable through `GRADING_FAST_MS` and `GRADING_SLOW_MS`)

| Format | fastMs | slowMs | Why |
|---|---|---|---|
| Multiple choice | 4,000 | 12,000 | Base |
| Listen | 5,500 | 15,000 | The audio must play first |
| Look-alike | 5,000 | 14,000 | The options need a closer look |
| Type | 5,000 + 400 per letter | 14,500 + 1,000 per letter | Typing time grows with length |
| Build | 4,000 + 1,200 per tile | 12,000 + 2,500 per tile | One tap per tile |

Without per-format limits, building a three-tile word correctly in 13 seconds would be graded slow, although it needs three taps; with them its slow limit is 12,000 + 3 × 2,500 = 19,500 ms, so it is graded normal.

## E3 Memory scheduling (SM-2)

The SuperMemo-2 algorithm (Wozniak, 1990) decides **when** each concept is reviewed next.

- **Wrong** (quality below 3): repetitions reset to 0 and the next review is in 1 day.
- **Right**: the interval becomes 1 day, then 6 days, then the previous interval times the ease factor, and repetitions increase by 1.
- **Ease factor**, after every answer: EF' = EF + (0.1 − (5 − q)(0.08 + (5 − q) × 0.02)), never below 1.3. A fast right answer raises it by 0.1, a normal one leaves it unchanged, a slow one lowers it by 0.14, and a wrong one lowers it by 0.54.

**Worked example** (new concept, EF 2.5):

| Answer | Quality | Repetitions | Interval | Ease factor |
|---|---|---|---|---|
| Right, fast | 5 | 1 | 1 day | 2.60 |
| Right, normal | 4 | 2 | 6 days | 2.60 |
| Right, normal | 4 | 3 | round(6 × 2.6) = 16 days | 2.60 |
| Wrong | 1 | 0 | 1 day | 2.06 |

## E4 Recall estimate, bands and projection

The probability that the learner still remembers a concept is estimated with the half-life form of the forgetting curve (Settles & Meeder, 2016), using the SM-2 interval as the half-life:

recall = 2^(−t / h), where h = max(intervalDays, 0.5) and t = days since the last review.

A concept never reviewed has recall 0. **Example:** interval 6 days, reviewed 3 days ago, recall = 2^(−0.5) = 0.71.

| Band | Recall |
|---|---|
| Strong | 0.80 or more |
| Fading | 0.50 to below 0.80 |
| At risk | below 0.50 |

**Projection (FR-53).** For the five reviewed concepts with the lowest recall now, the system computes recall at 0, 1, 3, 7 and 14 days with no review, and the first day it falls below 0.5 (`forgetInDays`). The Memory page plots these lines against the 50% line.

## E5 Skill mastery (BKT)

Bayesian Knowledge Tracing (Corbett & Anderson, 1994) estimates the probability P(L) that the learner **knows a skill**, from the sequence of right and wrong answers. Each skill has four parameters; the defaults are pInit 0.2, pTransit 0.15, pSlip 0.1 and pGuess 0.25.

1. **Condition on the answer.**
   - Right: P(L | right) = P(L)(1 − pSlip) / [P(L)(1 − pSlip) + (1 − P(L)) pGuess]
   - Wrong: P(L | wrong) = P(L) pSlip / [P(L) pSlip + (1 − P(L))(1 − pGuess)]
2. **Apply learning.** P(L)' = posterior + (1 − posterior) × pTransit.

**Worked example** (first answer on a skill, P(L) = 0.20):

| Answer | Posterior | P(L)' | Status |
|---|---|---|---|
| Right | 0.18 / 0.38 = 0.474 | 0.474 + 0.526 × 0.15 = 0.553 | developing |
| Wrong | 0.02 / 0.62 = 0.032 | 0.032 + 0.968 × 0.15 = 0.177 | weak |

**Table E.3: Mastery status**

| Status | Rule |
|---|---|
| Not started | no attempts |
| Weak | P(L) below 0.50 |
| Developing | 0.50 to below 0.95 |
| Mastered | 0.95 or more |

A skill is **available** when it has no prerequisites or all of them are mastered. Availability gates the "new" pool in mixed sessions; a topic-focused session waives it because the learner chose the topic explicitly.

## E6 Stage detection

At each session start the learner is placed in one of five stages. The rules run in order and the first match wins.

| Order | Stage | Rule |
|---|---|---|
| 1 | Cold Start | fewer than 10 attempts in total |
| 2 | Adaptive Review | due concepts at least 40% of the session size (4 of 10) |
| 3 | Core Practice | at least one available skill is weak |
| 4 | Advanced Expansion | every available skill is mastered (and there is at least one) |
| 5 | Foundation Building | otherwise |

Review comes before weakness on purpose: when many items are due, forgetting is the larger risk, so the session spends its slots on reviews first.

## E7 Session builder

**Table E.1: Pool shares by stage, and the resulting quotas for a 10-question session**

| Stage | Review | Weak | New | Reinforcement |
|---|---|---|---|---|
| Cold Start | 0% (0) | 0% (0) | 100% (10) | 0% (0) |
| Foundation Building | 20% (2) | 10% (1) | 40% (4) | 30% (3) |
| Core Practice | 20% (2) | 50% (5) | 10% (1) | 20% (2) |
| Adaptive Review | 60% (6) | 20% (2) | 0% (0) | 20% (2) |
| Advanced Expansion | 30% (3) | 0% (0) | 50% (5) | 20% (2) |

**Pools** (each an ordered list):

| Pool | Contains | Ordered by | Reason stored |
|---|---|---|---|
| Review | questions of concepts due now | lowest recall first | `due_review` |
| Weak | questions of weak skills | lowest P(L) first | `weak_skill` |
| New | unseen concepts of available skills whose lesson was finished | skill level | `new_content` |
| Reinforcement | questions of developing skills | least recently shown first | `reinforcement` |

**Selection.** Quotas are round(n × share), with the largest-share pool adjusted so they sum to n. The builder then takes from the pools in the order review, weak, reinforcement, new, under three rules: no duplicate questions, at most 3 questions per concept, and nothing shown in the last 2 sessions. If a pool runs short, the remaining slots are filled from the other pools in the same order; only if the session is still short are recently shown questions allowed back in. The plan is shuffled with a seeded random generator so the order does not reveal which pool an item came from, and each item keeps its reason, which the practice screen shows as the "why" chip.

**Scope.** A mixed session is limited to the topics the learner has uncovered; a topic-focused session is limited to one topic with its prerequisites waived. If the scoped plan is still shorter than ten (a small topic early on), it is topped up with the least recently shown items in scope, tagged `reinforcement`.

## E8 Question format choice

The builder decides **which concept** to practise and why; the format chooser then decides **how** to ask it, by how well the concept is known.

| SM-2 repetitions | Highest difficulty allowed | Formats |
|---|---|---|
| none, or 0 | 1 | multiple choice |
| 1-2 | 2 | listen, build |
| 3 or more | 3 | look-alike, type |

Among the concept's formats at or below that difficulty, the chooser prefers ones not shown in the last two sessions and not already in this session, takes the highest difficulty left, and breaks ties with a seeded hash so the choice is repeatable. The reason is kept. Because this runs after the strategy, the offline simulation, which uses the strategy alone, is unaffected.

---

## References

- Corbett, A. T., & Anderson, J. R. (1994). Knowledge tracing: Modeling the acquisition of procedural knowledge. *User Modeling and User-Adapted Interaction, 4*(4), 253-278.
- Settles, B., & Meeder, B. (2016). A trainable spaced repetition model for language learning. In *Proceedings of the 54th Annual Meeting of the ACL* (pp. 1848-1858).
- Wozniak, P. A. (1990). *Optimization of learning* (Master's thesis). University of Technology in Poznan.
