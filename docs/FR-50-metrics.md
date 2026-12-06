# FR-50 traceability — the seven learner metrics

SPEC §2.1 requires the learner dashboard to show seven metrics. The redesigned
app uses Home as a **hub**: four readout cards summarise the pillars, Today and
the coach cover the next action, and each card opens the full metric page.
This file records where each metric actually lives so the model is deliberate,
not assumed.

| # | Metric (SPEC §7.1) | Home summary | Full view | API | Server tests |
|---|---|---|---|---|---|
| 1 | Overall accuracy | Card 03 `Accuracy`, value + `%` | `/progress/accuracy` hero | `GET /dashboard/accuracy`, `GET /dashboard/summary` | `accuracy.test.ts`, `api.integration.test.ts` |
| 2 | Topic mastery | Card 02 `Topics`, opened/mastered | `/progress/topics`, topic detail | `GET /dashboard/summary` (`topicMastery`), `GET /topics` | `mastery.test.ts`, `mastery-over-time.test.ts` |
| 3 | Retention trend | Card 01 `Memory` health snapshot | `/progress/memory` — **health bar + retention sparkline + plain-language sentence**; per-item graphs in the item sheet | `GET /dashboard/summary` (`retentionTrend`), `GET /dashboard/memory` | `retention.test.ts`, `memory-page.test.ts` |
| 4 | Weak concepts | Card 01 qualifier `N slipping` | `/progress/memory` — Needs you now / Coming up / Holding strong; `/progress/accuracy` misses | `GET /dashboard/summary` (`weakConcepts`), `GET /dashboard/memory` | `memory-page.test.ts`, `accuracy.test.ts` |
| 5 | Response time | Card 03 qualifier `2.8s typical` | `/progress/accuracy` speed section | `GET /dashboard/accuracy`, `GET /dashboard/summary` (`responseTime`) | `accuracy.test.ts`, `formats.test.ts` |
| 6 | Revision progress | `Today` — due / planned / done | Home Today + `/dashboard/today` | `GET /dashboard/today`, `GET /dashboard/summary` (`revisionProgress`) | `api.integration.test.ts` (today plan) |
| 7 | Learning history | Card 04 `Consistency` links to Habits | `/progress/habits` — month calendar + session history | `GET /dashboard/habits/calendar`, `GET /dashboard/summary` (`learningHistory`) | `api.integration.test.ts`, `highlights.test.ts` |

## Decision

The hub model is the intended dashboard: Home answers “what now?” and the four
cards are the index to the evidence. All seven metrics are one tap from Home.
The retention trend was the only metric without a page-level visual after the
dashboard redesign; the Memory health card now carries a sparkline and the
server-written sentence, so it is no longer implicit.

If a later review requires all seven on one screen rather than one tap away,
the next step is a compact “All metrics” strip on Home; no new data is needed,
because `/dashboard/summary` already returns every series.
