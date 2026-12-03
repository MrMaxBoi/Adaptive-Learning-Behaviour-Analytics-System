import { describe, expect, it } from 'vitest';
import { containsModelTerms } from '../src/services/insight.service.js';
import {
  MIN_TIMING_REVIEWS,
  buildMemoryPage,
  japaneseOf,
  replay,
  timingOf,
  type MemoryInput,
} from '../src/services/memory.service.js';

/** Memory page: replayed history, timing check, grouping, plain wording. */

const DAY = 86_400_000;
const now = new Date('2026-12-03T04:00:00Z');
const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * DAY);
const ans = (conceptId: string, daysAgo: number, correct: boolean, quality = correct ? 5 : 1) => ({
  conceptId,
  correct,
  quality,
  responseTimeMs: 2000,
  answeredAt: at(daysAgo),
});

function input(over: Partial<MemoryInput>): MemoryInput {
  return {
    bank: new Map(),
    skillNames: new Map([['hira-k', 'Hiragana K row']]),
    memories: [],
    attempts: [],
    stage: 'core_practice',
    weakTopics: [],
    now,
    ...over,
  };
}

describe('replay', () => {
  it('gives the scheduler gaps and ease after each answer (the き example)', () => {
    const { steps, state } = replay('kana-ki', [
      ans('kana-ki', 9, false),
      ans('kana-ki', 8, true),
      ans('kana-ki', 7, true),
      ans('kana-ki', 1, true),
    ]);
    expect(steps.map((s) => s.gapAfterDays)).toEqual([1, 1, 6, 13]);
    expect(steps.map((s) => s.ease)).toEqual([1.96, 2.06, 2.16, 2.26]);
    expect(steps.map((s) => s.timing)).toEqual(['first', 'on_time', 'on_time', 'on_time']);
    expect(steps.map((s) => s.grade)).toEqual(['wrong', 'fast', 'fast', 'fast']);
    // Just before an on-time review a full gap has passed: estimate 50%.
    expect(steps[1]!.expected).toBeCloseTo(0.5, 5);
    expect(state.intervalDays).toBe(13);
  });
});

describe('timingOf', () => {
  const due = now.getTime();
  it('labels a review by how far past its due date it came', () => {
    expect(timingOf(due, null)).toBe('first');
    expect(timingOf(due - 1, due)).toBe('early');
    expect(timingOf(due + DAY, due)).toBe('on_time');
    expect(timingOf(due + 1.5 * DAY, due)).toBe('slightly_late');
    expect(timingOf(due + 2 * DAY, due)).toBe('late');
  });
});

describe('buildMemoryPage', () => {
  const bank = new Map(
    ['ka', 'ki', 'ku', 'ke'].map((k) => [k, { label: k, skillId: 'hira-k', display: null }] as const),
  );

  it('groups items by what they need, with one badge each', () => {
    const mem = (conceptId: string, intervalDays: number, lastDaysAgo: number, dueInDays: number) => ({
      conceptId,
      intervalDays,
      easeFactor: 2.5,
      lastReviewedAt: at(lastDaysAgo),
      dueAt: new Date(now.getTime() + dueInDays * DAY),
    });
    const page = buildMemoryPage(
      input({
        bank,
        memories: [mem('ka', 1, 1, 3), mem('ki', 6, 8, -2), mem('ku', 6, 3, 3), mem('ke', 20, 1, 19)],
        attempts: [ans('ka', 3, false), ans('ka', 2, false), ans('ka', 1, true), ans('ke', 1, true), ans('ke', 0.5, true)],
      }),
    );
    const by = Object.fromEntries(page.items.map((i) => [i.conceptId, i]));
    expect(by.ka).toMatchObject({ group: 'now', badge: 'missed' });
    expect(by.ki).toMatchObject({ group: 'now', badge: 'due', dueInDays: -2 });
    expect(by.ku).toMatchObject({ group: 'soon', badge: 'soon' });
    expect(by.ke).toMatchObject({ group: 'strong', badge: 'strong' });
    // Missed first, then due, then coming up, then strong.
    expect(page.items.map((i) => i.conceptId)).toEqual(['ka', 'ki', 'ku', 'ke']);
    expect(page.exampleId).toBe('ke');
    expect(by.ka!.correct).toBe(1);
    expect(by.ka!.attempts).toBe(3);
  });

  it('compares on-time with late reviews only once both groups have enough', () => {
    const concepts = Array.from({ length: 10 }, (_, k) => `c${k}`);
    const b = new Map(concepts.map((c) => [c, { label: c, skillId: 'hira-k' }]));
    const memories = concepts.map((c) => ({ conceptId: c, intervalDays: 1, easeFactor: 2.5, lastReviewedAt: at(1), dueAt: at(0) }));
    // c0..c4: back 1 day later (on time), all right. c5..c9: back 4 days later (late), one right.
    const attempts = concepts.flatMap((c, k) =>
      k < 5 ? [ans(c, 2, true), ans(c, 1, true)] : [ans(c, 5, true), ans(c, 1, k === 5)],
    );
    const page = buildMemoryPage(input({ bank: b, memories, attempts }));
    expect(page.timing.onTime).toMatchObject({ reviews: 5, correct: 5, expected: 50 });
    expect(page.timing.late).toMatchObject({ reviews: 5, correct: 1 });
    expect(page.timing.status).toBe('working');

    const few = buildMemoryPage(input({ bank: b, memories, attempts: attempts.slice(0, 2 * (MIN_TIMING_REVIEWS - 1)) }));
    expect(few.timing.status).toBe('too_early');
  });

  it('reports the next session mix for the current stage', () => {
    const page = buildMemoryPage(input({ stage: 'adaptive_review', weakTopics: ['Hiragana K row'] }));
    expect(page.session.shares.review).toBe(0.6);
    expect(page.session.weakTopics).toEqual(['Hiragana K row']);
    expect(page.items).toEqual([]);
    expect(page.exampleId).toBeNull();
  });

  it('never uses model terms in the why sentences (NFR-07)', () => {
    const memories = ['ka', 'ki', 'ku', 'ke'].map((c, k) => ({
      conceptId: c,
      intervalDays: [1, 6, 6, 20][k]!,
      easeFactor: 2.5,
      lastReviewedAt: at(2),
      dueAt: new Date(now.getTime() + [-1, 0, 3, 18][k]! * DAY),
    }));
    const page = buildMemoryPage(input({ bank, memories, attempts: [ans('ka', 3, false), ans('ka', 2, false)] }));
    expect(page.items).toHaveLength(4);
    for (const i of page.items) expect(containsModelTerms(i.why)).toBe(false);
  });
});

describe('japaneseOf', () => {
  it('pulls the Japanese text out of a prompt', () => {
    expect(japaneseOf('Which romaji matches き?')).toBe('き');
    expect(japaneseOf('What does ちち mean?')).toBe('ちち');
    expect(japaneseOf('ka')).toBeNull();
  });
});
