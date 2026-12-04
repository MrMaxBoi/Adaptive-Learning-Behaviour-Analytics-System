import type { MemoryRace, MemoryState } from '@fyp/shared';
import { DAY_MS, retention, updateMemory } from '../engine/index.js';

/**
 * "This app vs a fixed course" on the Memory page. Two copies of the learner
 * start from the same memory state for every item they have now, and both
 * answer the same number of questions a day for the next 30 days. Only the
 * review plan differs:
 *  - app: each day, items due that day come back, up to the daily budget,
 *    the ones about to fade first. This is the scheduler's own due date.
 *  - fixed course: the static baseline order (§5.7: skill level, then
 *    question id), continuing from where the learner's attempt count puts
 *    them. An item comes back only when the course reaches one of its
 *    questions.
 * Both sides use the same scheduler update and the same memory estimate, and
 * the same answer rule: a review is right when the estimate is at least 50%,
 * otherwise wrong (the item is relearned with a 1-day gap). A missed item
 * counts as remembered again only after its next right answer, so a miss is
 * not treated as instantly relearned. So the only difference between the
 * lines is when items come back.
 *
 * This is an estimate built on the app's own formula; the simulation in
 * docs/results (learners whose memory does not follow the formula) is the
 * real test, and the walkthrough says so.
 */

export const RACE_DAYS = 30;
export const MIN_PER_DAY = 5;
export const MAX_PER_DAY = 30;
const RIGHT_QUALITY = 4;
const WRONG_QUALITY = 1;

export interface RaceItemInput {
  conceptId: string;
  name: string;
  state: MemoryState;
}

export interface RaceInput {
  items: RaceItemInput[];
  /** conceptId of every question in the fixed-course order. */
  courseOrder: string[];
  /** Questions the learner has answered so far (sets the course position). */
  totalAttempts: number;
  /** Questions a day for both copies. */
  perDay: number;
  now: Date;
  days?: number;
}

/** Average questions per day the learner actually practised, clamped. */
export function questionsPerDay(answeredAt: Date[], fallback: number): number {
  if (!answeredAt.length) return fallback;
  const days = new Set(answeredAt.map((d) => d.toISOString().slice(0, 10))).size;
  return Math.min(MAX_PER_DAY, Math.max(MIN_PER_DAY, Math.round(answeredAt.length / days)));
}

type Side = { states: Map<string, MemoryState>; reviews: number; reviewDays: Map<string, number[]>; relearning: Set<string> };

function review(side: Side, id: string, t: number, day: number) {
  const s = side.states.get(id)!;
  const r = retention(s.intervalDays, s.lastReviewedAt, t);
  const right = r >= 0.5;
  side.states.set(id, updateMemory(s, right ? RIGHT_QUALITY : WRONG_QUALITY, right, t));
  side.reviews += 1;
  side.reviewDays.get(id)!.push(day);
  // A missed item has been shown again, not learned again: it counts once it's answered right.
  if (right) side.relearning.delete(id);
  else side.relearning.add(id);
}

/** Pure: both 30-day runs, sampled at the start of each day before that day's reviews. */
export function buildRace(input: RaceInput): MemoryRace | null {
  const { items, courseOrder, perDay, now } = input;
  const days = input.days ?? RACE_DAYS;
  if (!items.length || !courseOrder.length) return null;
  const nowMs = now.getTime();
  const mk = (): Side => ({
    states: new Map(items.map((i) => [i.conceptId, i.state])),
    reviews: 0,
    reviewDays: new Map(items.map((i) => [i.conceptId, []])),
    relearning: new Set(),
  });
  const app = mk();
  const course = mk();
  const mine = new Set(items.map((i) => i.conceptId));
  const pct = (side: Side, id: string, t: number) => {
    const s = side.states.get(id)!;
    return Math.round(retention(s.intervalDays, s.lastReviewedAt, t) * 100);
  };
  const curves = new Map(
    items.map((i) => [i.conceptId, { app: [] as number[], course: [] as number[], appOn: [] as boolean[], courseOn: [] as boolean[] }]),
  );
  let pos = input.totalAttempts % courseOrder.length;

  for (let d = 0; d <= days; d++) {
    const t = nowMs + d * DAY_MS;
    for (const i of items) {
      const c = curves.get(i.conceptId)!;
      const pa = pct(app, i.conceptId, t);
      const pc = pct(course, i.conceptId, t);
      c.app.push(pa);
      c.course.push(pc);
      c.appOn.push(pa >= 50 && !app.relearning.has(i.conceptId));
      c.courseOn.push(pc >= 50 && !course.relearning.has(i.conceptId));
    }
    if (d === days) break;

    // App: everything due before the end of this day, within the budget. Items about to fade
    // come first (highest memory first), so the budget keeps what you have before winning back
    // what has already faded; those wait for a day with room.
    const due = items
      .map((i) => i.conceptId)
      .filter((id) => {
        const s = app.states.get(id)!;
        return s.dueAt === null || s.dueAt < t + DAY_MS;
      })
      .sort((a, b) => pct(app, b, t) - pct(app, a, t))
      .slice(0, perDay);
    for (const id of due) review(app, id, t, d);

    // Fixed course: the next perDay questions in order; an item is reviewed once a day at most.
    const hit = new Set<string>();
    for (let q = 0; q < perDay; q++) {
      const id = courseOrder[pos]!;
      pos = (pos + 1) % courseOrder.length;
      if (mine.has(id) && !hit.has(id)) hit.add(id);
    }
    for (const id of hit) review(course, id, t, d);
  }

  const remembered = (side: 'appOn' | 'courseOn') =>
    Array.from({ length: days + 1 }, (_, d) => items.filter((i) => curves.get(i.conceptId)![side][d]).length);

  return {
    days,
    perDay,
    courseLength: courseOrder.length,
    items: items.map((i) => ({
      conceptId: i.conceptId,
      name: i.name,
      ...curves.get(i.conceptId)!,
      appReviews: app.reviewDays.get(i.conceptId)!,
      courseReviews: course.reviewDays.get(i.conceptId)!,
    })),
    app: { remembered: remembered('appOn'), reviews: app.reviews },
    course: { remembered: remembered('courseOn'), reviews: course.reviews },
  };
}
