import { describe, expect, it } from 'vitest';
import { buildItems } from '../src/services/dashboard.service.js';

/** Per-item rows behind the Memory, Accuracy and topic pages. */

const DAY = 86_400_000;
const now = new Date('2026-12-03T12:00:00Z');
const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * DAY);
const bank = [
  { conceptId: 'a', skillId: 'hira-vowels', label: 'a', display: 'あ' },
  { conceptId: 'i', skillId: 'hira-vowels', label: 'i' },
  { conceptId: 'ka', skillId: 'hira-k', label: 'ka', display: 'か' },
];
const names = new Map([
  ['hira-vowels', 'Hiragana vowels'],
  ['hira-k', 'Hiragana K row'],
]);

describe('buildItems', () => {
  it('lists every bank item, unseen ones with no recall', () => {
    const rows = buildItems(bank, names, [], [], now);
    expect(rows.map((r) => r.conceptId)).toEqual(['a', 'i', 'ka']);
    for (const r of rows) {
      expect(r.seen).toBe(false);
      expect(r.recall).toBeNull();
      expect(r.band).toBeNull();
      expect(r.accuracy).toBeNull();
    }
    expect(rows[2]!.skillName).toBe('Hiragana K row');
    // The Japanese form travels with the row; a bank entry without one stays null.
    expect(rows[0]!.display).toBe('あ');
    expect(rows[1]!.display).toBeNull();
  });

  it('computes recall, band and due days from memory state', () => {
    const [a, i] = buildItems(
      bank,
      names,
      [
        // Reviewed today with a 1-day gap: full strength, due tomorrow.
        { conceptId: 'a', intervalDays: 1, lastReviewedAt: now, dueAt: new Date(now.getTime() + DAY) },
        // One gap past: recall halves (50%, fading), overdue by 2 days.
        { conceptId: 'i', intervalDays: 2, lastReviewedAt: at(2), dueAt: at(2) },
      ],
      [],
      now,
    );
    expect(a!.recall).toBe(100);
    expect(a!.band).toBe('strong');
    expect(a!.dueInDays).toBe(1);
    expect(i!.recall).toBe(50);
    expect(i!.band).toBe('fading');
    expect(i!.dueInDays).toBe(-2);
  });

  it('counts answers, accuracy and median response time per item', () => {
    const [a] = buildItems(
      bank,
      names,
      [],
      [
        { conceptId: 'a', correct: true, responseTimeMs: 2000, answeredAt: at(1) },
        { conceptId: 'a', correct: false, responseTimeMs: 9000, answeredAt: at(1) },
        { conceptId: 'a', correct: true, responseTimeMs: 3000, answeredAt: at(0) },
      ],
      now,
    );
    expect(a!.seen).toBe(true);
    expect(a!.attempts).toBe(3);
    expect(a!.correct).toBe(2);
    expect(a!.accuracy).toBe(67);
    expect(a!.medianResponseMs).toBe(3000);
    expect(a!.lastSeenAt).toBe(at(0).toISOString());
  });
});
