import { describe, expect, it } from 'vitest';
import { buildHighlights } from '../src/services/dashboard.service.js';

/** Dashboard "Today" tier: streak, week-over-week comparison, activity calendar. */

const now = new Date(2026, 11, 1, 15, 0, 0); // local time, 1 Dec 2026 15:00
const daysAgo = (n: number, hour = 10) => {
  const d = new Date(now);
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d;
};
const a = (n: number, correct = true) => ({ correct, answeredAt: daysAgo(n) });

describe('buildHighlights', () => {
  it('returns zeros and nulls for a new learner', () => {
    const h = buildHighlights([], now);
    expect(h.streakDays).toBe(0);
    expect(h.questionsThisWeek).toBe(0);
    expect(h.accuracyThisWeek).toBeNull();
    expect(h.accuracyLastWeek).toBeNull();
    expect(h.activity).toHaveLength(56);
    expect(h.activity.every((p) => p.value === 0)).toBe(true);
  });

  it('counts consecutive days ending today', () => {
    const h = buildHighlights([a(0), a(1), a(2), a(4)], now);
    expect(h.streakDays).toBe(3);
  });

  it('keeps the streak alive when today has no answers yet', () => {
    const h = buildHighlights([a(1), a(2)], now);
    expect(h.streakDays).toBe(2);
  });

  it('breaks the streak after a missed day', () => {
    const h = buildHighlights([a(2), a(3)], now);
    expect(h.streakDays).toBe(0);
  });

  it('compares this week with last week', () => {
    const h = buildHighlights(
      [a(0, true), a(1, true), a(3, false), a(6, true), a(7, false), a(13, true)],
      now,
    );
    expect(h.questionsThisWeek).toBe(4);
    expect(h.accuracyThisWeek).toBe(75);
    expect(h.questionsLastWeek).toBe(2);
    expect(h.accuracyLastWeek).toBe(50);
  });

  it('puts the activity calendar oldest first, ending today', () => {
    const h = buildHighlights([a(0), a(0), a(55)], now);
    expect(h.activity[55]!.value).toBe(2);
    expect(h.activity[0]!.value).toBe(1);
  });

  it("uses the learner's time zone for the day boundary", () => {
    // 04:00 UTC on 1 Dec is noon in +08; the answer at 23:30 UTC on 30 Nov is
    // 07:30 on 1 Dec there, but still 30 Nov in UTC.
    const at = new Date('2026-11-30T23:30:00Z');
    const noon = new Date('2026-12-01T04:00:00Z');

    const kl = buildHighlights([{ correct: true, answeredAt: at }], noon, 'Asia/Kuala_Lumpur');
    expect(kl.activity.at(-1)!.date).toBe('2026-12-01');
    expect(kl.activity.at(-1)!.value).toBe(1);
    expect(kl.streakDays).toBe(1);

    const utc = buildHighlights([{ correct: true, answeredAt: at }], noon, 'UTC');
    expect(utc.activity.at(-1)!.date).toBe('2026-12-01');
    expect(utc.activity.at(-1)!.value).toBe(0);
    expect(utc.activity.at(-2)!.value).toBe(1);
  });
});
