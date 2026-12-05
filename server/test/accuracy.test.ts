import { describe, expect, it } from 'vitest';
import {
  buildAccuracyDiagnosis,
  type DiagnosisAttempt,
  type DiagnosisBankEntry,
  type DiagnosisInput,
} from '../src/services/accuracy.service.js';

/** Accuracy & speed diagnosis: windows, cause buckets, and slow-but-right. */

const DAY = 86_400_000;
const now = new Date('2026-12-05T12:00:00Z');
const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * DAY);

const bank = new Map<string, DiagnosisBankEntry>([
  ['ne', { label: 'ne', display: 'ね', skillId: 'hira-n' }],
  ['re', { label: 're', display: 'れ', skillId: 'hira-r' }],
  ['mizu', { label: 'water', display: 'みず', skillId: 'n5-food' }],
]);
const answerIndex = new Map<string, string>([
  ['ne', 'ne'],
  ['ね', 'ne'],
  ['re', 're'],
  ['れ', 're'],
  ['みず', 'mizu'],
  ['water', 'mizu'],
]);
const skillNames = new Map([
  ['hira-n', 'Hiragana N row'],
  ['hira-r', 'Hiragana R row'],
  ['n5-food', 'N5 food'],
]);

const sessions = new Map([
  ['s-mixed', { focusSkillId: null }],
  ['s-hira', { focusSkillId: 'hira-n' }],
  ['s-food', { focusSkillId: 'n5-food' }],
]);

function attempt(
  conceptId: string,
  selected: string,
  correct: boolean,
  responseTimeMs: number,
  daysAgo: number,
  sessionId = 's-mixed',
  quality = correct ? 5 : 1,
): DiagnosisAttempt {
  return {
    conceptId,
    sessionId,
    skillId: bank.get(conceptId)?.skillId ?? 'unknown',
    selected,
    correct,
    responseTimeMs,
    quality,
    answeredAt: at(daysAgo),
  };
}

function run(attempts: DiagnosisAttempt[], over: Partial<DiagnosisInput> = {}) {
  return buildAccuracyDiagnosis({
    attempts,
    bank,
    answerIndex,
    skillNames,
    sessions,
    now,
    ...over,
  });
}

describe('accuracy diagnosis', () => {
  it('splits the recent window from the one before it', () => {
    const d = run([
      attempt('ne', 'ne', true, 2000, 9),
      attempt('ne', 're', false, 3000, 8),
      attempt('ne', 'ne', true, 2000, 3),
      attempt('ne', 'ne', true, 2000, 2),
      attempt('ne', 're', false, 3000, 1),
    ]);
    expect(d.recent.answers).toBe(3);
    expect(d.recent.correct).toBe(2);
    expect(d.recent.accuracy).toBe(67);
    expect(d.previous.answers).toBe(2);
    expect(d.previous.accuracy).toBe(50);
    expect(d.delta.accuracy).toBe(17);
    expect(d.misses).toBe(1);
  });

  it('traces a wrong answer back to the item it belongs to', () => {
    const d = run([
      attempt('ne', 'ne', true, 2000, 3),
      attempt('ne', 'れ', false, 4000, 2),
      attempt('ne', 're', false, 4000, 1),
    ]);
    expect(d.causes.confusion.count).toBe(2);
    expect(d.causes.confusion.pairs[0]).toMatchObject({
      count: 2,
      expected: { conceptId: 'ne', display: 'ね' },
      chosen: { conceptId: 're', display: 'れ' },
    });
    expect(d.causes.confusion.pairs[0]?.medianMs).toBe(4000);
    expect(d.causes.confusion.pairs[0]?.lastAt).toBe(at(1).toISOString());
    expect(d.causes.careless.count).toBe(0);
    expect(d.causes.forgotten.count).toBe(0);
  });

  it('separates forgotten from still-learning by earlier answers', () => {
    const d = run([
      attempt('ne', 'ne', true, 2500, 10),
      attempt('ne', 'ne', false, 5000, 1),
      attempt('mizu', 'みず', false, 5000, 1),
    ]);
    expect(d.causes.forgotten.count).toBe(1);
    expect(d.causes.forgotten.items[0]).toMatchObject({
      conceptId: 'ne',
      count: 1,
      lastCorrectAt: at(10).toISOString(),
    });
    expect(d.causes.unlearned.count).toBe(1);
    expect(d.causes.unlearned.items[0]?.conceptId).toBe('mizu');
  });

  it('counts a wrong answer under 1.5s as careless before anything else', () => {
    const d = run([attempt('ne', '???', false, 900, 1)]);
    expect(d.causes.careless.count).toBe(1);
    expect(d.causes.careless.items[0]).toMatchObject({ conceptId: 'ne', count: 1, medianMs: 900 });
    expect(d.causes.unlearned.count).toBe(0);
  });

  it('marks a slow but accurate item, relative to the learner', () => {
    const attempts: DiagnosisAttempt[] = [];
    for (let i = 0; i < 10; i += 1) attempts.push(attempt('ne', 'ne', true, 2000, 2));
    attempts.push(attempt('mizu', 'みず', true, 6000, 2));
    attempts.push(attempt('mizu', 'みず', true, 6400, 1));
    const d = run(attempts);
    expect(d.slow.count).toBe(1);
    expect(d.slow.items[0]).toMatchObject({
      conceptId: 'mizu',
      skillName: 'N5 food',
      count: 1,
      accuracy: 100,
    });
    expect(d.slow.items[0]!.medianMs).toBeGreaterThanOrEqual(6000);
  });

  it('sends the daily line and all-time totals for the hero', () => {
    const d = run([
      attempt('ne', 'ne', true, 2000, 3),
      attempt('ne', 're', false, 3000, 3),
      attempt('ne', 'ne', true, 2000, 1),
      attempt('ne', 'ne', true, 2000, 0),
    ]);
    expect(d.allTime).toMatchObject({ answers: 4, correct: 3, accuracy: 75 });
    expect(d.daily).toHaveLength(3);
    expect(d.daily[0]).toMatchObject({ answered: 2, correct: 1, accuracy: 50 });
    expect(d.daily[2]).toMatchObject({ answered: 1, correct: 1, accuracy: 100 });
    // Oldest first, so the chart reads left to right.
    expect(d.daily.map((x) => x.date)).toEqual([...d.daily.map((x) => x.date)].sort());
  });

  it('keeps a small sample out of the headline', () => {
    const d = run([
      attempt('ne', 'ne', true, 2000, 2),
      attempt('ne', 're', false, 3000, 1),
    ]);
    expect(d.status).toBe('too_early');
    expect(d.recent.answers).toBe(2);
  });

  it('names the session a miss came from', () => {
    const focused = run([
      attempt('ne', 'ne', true, 2000, 3),
      attempt('ne', 'れ', false, 4000, 1, 's-hira'),
    ]);
    expect(focused.causes.confusion.pairs[0]?.lastSession).toEqual({
      mode: 'focused',
      skillName: 'Hiragana N row',
    });

    const mixed = run([attempt('ne', 'れ', false, 4000, 1)]);
    expect(mixed.causes.confusion.pairs[0]?.lastSession).toEqual({
      mode: 'mixed',
      skillName: null,
    });
  });

  it('counts quick correct answers for the speed share', () => {
    const attempts = [
      ...Array.from({ length: 6 }, () => attempt('ne', 'ne', true, 2000, 2, 's-mixed', 5)),
      ...Array.from({ length: 4 }, () => attempt('ne', 'ne', true, 5000, 2, 's-mixed', 4)),
    ];
    const d = run(attempts);
    expect(d.recent.correct).toBe(10);
    expect(d.recent.quickShare).toBe(60);
  });

  it('counts the previous window for the movement beside each cause', () => {
    const d = run([
      attempt('ne', 'れ', false, 4000, 9),
      attempt('ne', 'れ', false, 4000, 8),
      attempt('ne', 'ne', true, 2000, 2),
      attempt('ne', 'れ', false, 4000, 1),
    ]);
    expect(d.previous.answers).toBe(2);
    expect(d.causes.confusion.count).toBe(1);
    expect(d.causes.confusion.previousCount).toBe(2);
  });

  it('bands a ready window and stays null while the sample is small', () => {
    const many = (correct: number) =>
      Array.from({ length: 12 }, (_, k) => attempt('ne', 'ne', k < correct, 2000, 2));

    expect(run(many(10)).band).toBe('on_track');
    expect(run(many(8)).band).toBe('watch');
    expect(run(many(5)).band).toBe('needs_work');
    expect(run([attempt('ne', 'ne', true, 2000, 2)]).band).toBeNull();
    expect(run(many(10)).rules).toEqual({ onTrackAt: 70, watchAt: 50 });
  });

  it('is "new" with no answers at all', () => {
    const d = run([]);
    expect(d.status).toBe('new');
    expect(d.recent.accuracy).toBeNull();
    expect(d.recent.quickShare).toBeNull();
    expect(d.previous.accuracy).toBeNull();
    expect(d.delta.accuracy).toBeNull();
    expect(d.allTime).toMatchObject({ answers: 0, correct: 0, accuracy: null });
    expect(d.daily).toEqual([]);
  });
});
