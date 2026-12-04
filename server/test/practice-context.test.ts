import type { MemoryItem } from '@fyp/shared';
import { describe, expect, it } from 'vitest';
import { buildContexts, buildEngineSummary, kindOf } from '../src/services/practice-context.js';

/** Practice reason chip and session summary: what the engine did, from stored state. */

const DAY = 86_400_000;
const now = new Date('2026-12-04T04:00:00Z');
const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * DAY);

const item = (conceptId: string, badge: MemoryItem['badge']) => ({ conceptId, badge }) as MemoryItem;

describe('kindOf', () => {
  it('maps the engine reason and the item badge to one chip', () => {
    expect(kindOf('due_review', null)).toBe('new');
    expect(kindOf('new_content', null)).toBe('new');
    expect(kindOf('due_review', item('a', 'due'))).toBe('due');
    expect(kindOf('due_review', item('a', 'missed'))).toBe('missed');
    expect(kindOf('weak_skill', item('a', 'soon'))).toBe('weak_topic');
    expect(kindOf('reinforcement', item('a', 'strong'))).toBe('refresh');
  });
});

describe('buildContexts', () => {
  const plan = [
    { questionId: 'q1', reason: 'due_review' as const, conceptId: 'ki', skillId: 'k' },
    { questionId: 'q2', reason: 'weak_skill' as const, conceptId: 'ka', skillId: 'k' },
    { questionId: 'q3', reason: 'weak_skill' as const, conceptId: 'ku', skillId: 'k' },
    { questionId: 'q4', reason: 'new_content' as const, conceptId: 'sa', skillId: 's' },
  ];
  const memories = new Map([
    // Right twice in a row (repetitions 2, gap 6): a right answer now gives 6 x 2.5 = 15 days.
    ['ki', { intervalDays: 6, easeFactor: 2.5, repetitions: 2, lastReviewedAt: at(6), dueAt: at(0) }],
    ['ka', { intervalDays: 1, easeFactor: 2.5, repetitions: 1, lastReviewedAt: at(1), dueAt: at(0) }],
    ['ku', { intervalDays: 1, easeFactor: 2.5, repetitions: 1, lastReviewedAt: at(1), dueAt: at(0) }],
  ]);
  const ctx = buildContexts({
    plan,
    items: new Map([['ki', item('ki', 'due')], ['ka', item('ka', 'soon')], ['ku', item('ku', 'soon')]]),
    memories,
    mastery: new Map([['k', 0.354]]),
    now,
  });

  it('gives the gap a right and a wrong answer would set', () => {
    expect(ctx[0]).toMatchObject({ kind: 'due', ifRightDays: 15, ifWrongDays: 1 });
  });

  it('reports the weak topic with how many questions the session gives it', () => {
    expect(ctx[1]).toMatchObject({ kind: 'weak_topic', topic: { masteryPercent: 35, extra: 2 } });
  });

  it('numbers the new items in the session', () => {
    expect(ctx[3]).toMatchObject({ kind: 'new', item: null, ifRightDays: 1, newIndex: 1, newCount: 1 });
  });
});

describe('buildEngineSummary', () => {
  const a = (conceptId: string, daysAgo: number, correct: boolean, sessionId: string, reason = 'due_review') => ({
    conceptId,
    skillId: 'k',
    sessionId,
    correct,
    responseTimeMs: 5000,
    quality: correct ? 4 : 1,
    reason,
    answeredAt: at(daysAgo),
  });
  const attempts = [
    a('ki', 8, true, 's0'),
    a('ki', 7, true, 's0'),
    a('ki', 0, true, 's1'), // 6 -> 15 days
    a('ka', 2, true, 's0'),
    a('ka', 0, false, 's1'), // missed: back tomorrow
    a('sa', 0, true, 's1', 'new_content'),
    a('ku', 0, true, 's1', 'weak_skill'),
  ];
  const s = buildEngineSummary('s1', attempts, new Map([['ki', 'き'], ['ka', 'か']]), new Map([['k', 'K row']]));

  it('counts what came back, what grew and what reset', () => {
    expect(s.cameBack).toBe(2);
    expect(s.grew).toEqual([{ name: 'き', before: 6, after: 15 }]);
    expect(s.reset).toEqual(['か']);
    expect(s.newItems).toBe(2);
    expect(s.weakTopic).toEqual({ name: 'K row', count: 1 });
  });
});
