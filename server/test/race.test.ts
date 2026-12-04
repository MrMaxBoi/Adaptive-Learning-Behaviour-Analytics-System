import { describe, expect, it } from 'vitest';
import { newMemory, updateMemory } from '../src/engine/index.js';
import { buildRace, questionsPerDay } from '../src/services/race.js';

/** "This app vs a fixed course": same start, same formula, only the review plan differs. */

const DAY = 86_400_000;
const now = new Date('2026-12-04T04:00:00Z');

/** An item answered right once, `daysAgo` days ago (gap 1 day). */
function learned(conceptId: string, daysAgo: number) {
  return { conceptId, name: conceptId, state: updateMemory(newMemory(conceptId), 4, true, now.getTime() - daysAgo * DAY) };
}

describe('buildRace', () => {
  // 4 items in a 200-question course at 10 a day: the course loops every 20 days.
  const items = ['a', 'b', 'c', 'd'].map((c) => learned(c, 0));
  const courseOrder = Array.from({ length: 200 }, (_, k) => (k % 50 === 0 ? items[k / 50]!.conceptId : `other-${k}`));
  const race = buildRace({ items, courseOrder, totalAttempts: 0, perDay: 10, now })!;

  it('starts both copies from the same memory', () => {
    expect(race.items.map((i) => i.app[0])).toEqual(race.items.map((i) => i.course[0]));
    expect(race.app.remembered[0]).toBe(race.course.remembered[0]);
    expect(race.app.remembered).toHaveLength(31);
  });

  it('keeps the app above 50% by bringing items back when due', () => {
    expect(Math.min(...race.app.remembered.slice(1))).toBe(4);
    // Gaps grow: 1 day, then 6, then longer.
    const a = race.items.find((i) => i.conceptId === 'a')!;
    expect(a.appReviews.slice(0, 3)).toEqual([1, 7, 22]);
  });

  it('lets the fixed course reach an item only when its order comes round', () => {
    // 'a' is question 0: the course meets it on day 0 and again only when it loops round on day 20.
    const a = race.items.find((i) => i.conceptId === 'a')!;
    expect(a.courseReviews).toEqual([0, 20]);
    expect(race.items.find((i) => i.conceptId === 'c')!.courseReviews).toEqual([10]);
    expect(race.course.remembered[30]).toBe(0);
    expect(race.courseLength).toBe(200);
  });

  it('is null with nothing to compare', () => {
    expect(buildRace({ items: [], courseOrder, totalAttempts: 0, perDay: 10, now })).toBeNull();
  });

  it('counts a missed item again only after its next right answer', () => {
    // Learned 5 days ago with a 1-day gap: overdue, so the day-0 review is a miss.
    const r = buildRace({ items: [learned('a', 5)], courseOrder, totalAttempts: 100, perDay: 10, now })!;
    const a = r.items[0]!;
    expect(a.appReviews.slice(0, 2)).toEqual([0, 1]);
    // Day 1: the estimate is back at 50% but it hasn't been answered right yet.
    expect(a.app[1]).toBe(50);
    expect(a.appOn.slice(0, 3)).toEqual([false, false, true]);
    expect(r.app.remembered.slice(0, 3)).toEqual([0, 0, 1]);
  });
});

describe('questionsPerDay', () => {
  it('averages over days practised, clamped to 5..30', () => {
    const d = (day: number) => new Date(now.getTime() - day * DAY);
    expect(questionsPerDay([], 10)).toBe(10);
    expect(questionsPerDay([d(0), d(0), d(1)], 10)).toBe(5);
    expect(questionsPerDay(Array.from({ length: 24 }, () => d(0)).concat(Array.from({ length: 12 }, () => d(1))), 10)).toBe(18);
  });
});
