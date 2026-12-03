import { describe, expect, it } from 'vitest';
import { buildMasteryOverTime } from '../src/services/dashboard.service.js';
import { masteryOverTimeSentence } from '../src/services/insight.service.js';

/** Dashboard "Mastery over time" card: per-topic daily mastery lines. */

const now = new Date(2026, 11, 1, 15, 0, 0);
const daysAgo = (n: number, hour = 12) => {
  const d = new Date(now);
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d;
};
const names = new Map([
  ['hira-vowels', 'Hiragana vowels'],
  ['hira-k', 'Hiragana K row'],
]);

describe('buildMasteryOverTime', () => {
  it('returns no lines for a new learner', () => {
    expect(buildMasteryOverTime([], names, now)).toEqual([]);
    expect(buildMasteryOverTime([{ skillId: 'hira-k', history: [] }], names, now)).toEqual([]);
  });

  it('keeps the last value of each day as a percentage', () => {
    const [line] = buildMasteryOverTime(
      [
        {
          skillId: 'hira-vowels',
          history: [
            { at: daysAgo(2, 9), pMastery: 0.2 },
            { at: daysAgo(2, 11), pMastery: 0.35 },
            { at: daysAgo(1), pMastery: 0.614 },
          ],
        },
      ],
      names,
      now,
    );
    expect(line!.skillName).toBe('Hiragana vowels');
    expect(line!.points.map((p) => p.value)).toEqual([35, 61]);
  });

  it('drops points outside the 28-day window and orders by most recent practice', () => {
    const lines = buildMasteryOverTime(
      [
        { skillId: 'hira-vowels', history: [{ at: daysAgo(40), pMastery: 0.9 }, { at: daysAgo(5), pMastery: 0.5 }] },
        { skillId: 'hira-k', history: [{ at: daysAgo(1), pMastery: 0.3 }] },
        { skillId: 'old', history: [{ at: daysAgo(60), pMastery: 0.8 }] },
      ],
      names,
      now,
    );
    expect(lines.map((l) => l.skillId)).toEqual(['hira-k', 'hira-vowels']);
    expect(lines[1]!.points).toHaveLength(1);
  });
});

describe('masteryOverTimeSentence', () => {
  it('names the topic that grew the most', () => {
    const s = masteryOverTimeSentence([
      { skillName: 'Hiragana vowels', points: [{ value: 20 }, { value: 70 }] },
      { skillName: 'Hiragana K row', points: [{ value: 10 }, { value: 30 }] },
    ]);
    expect(s).toContain('Hiragana vowels');
    expect(s).toContain('50 points');
  });

  it('falls back when there is nothing to compare', () => {
    expect(masteryOverTimeSentence([])).toMatch(/Practise/);
    expect(masteryOverTimeSentence([{ skillName: 'X', points: [{ value: 40 }] }])).toMatch(/another day/);
  });
});
