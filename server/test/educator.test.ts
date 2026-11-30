import { describe, expect, it } from 'vitest';
import { buildClassOverview, classSentence, weekStartKey } from '../src/services/educator.service.js';

const now = new Date('2026-12-02T12:00:00Z'); // a Wednesday

describe('educator aggregation (FR-54)', () => {
  it('keys weeks from Monday', () => {
    expect(weekStartKey(new Date('2026-12-02T12:00:00Z'))).toBe('2026-11-30');
    expect(weekStartKey(new Date('2026-11-30T00:00:00Z'))).toBe('2026-11-30');
    expect(weekStartKey(new Date('2026-11-29T23:59:00Z'))).toBe('2026-11-23');
  });

  it('aggregates accuracy, weak skills and stages', () => {
    const o = buildClassOverview({
      classCode: 'C1',
      learnerIds: ['a', 'b', 'c'],
      attempts: [
        { userId: 'a', correct: true, answeredAt: new Date('2026-11-24T10:00:00Z') },
        { userId: 'a', correct: false, answeredAt: new Date('2026-11-24T10:01:00Z') },
        { userId: 'b', correct: true, answeredAt: new Date('2026-12-01T10:00:00Z') },
      ],
      coverage: [
        { userId: 'a', skillId: 'k', pMastery: 0.2, status: 'weak', attempts: 5 },
        { userId: 'b', skillId: 'k', pMastery: 0.3, status: 'weak', attempts: 5 },
        { userId: 'a', skillId: 'v', pMastery: 0.1, status: 'weak', attempts: 5 },
        { userId: 'b', skillId: 'v', pMastery: 0.99, status: 'mastered', attempts: 9 },
        { userId: 'c', skillId: 's', pMastery: 0.1, status: 'not_started', attempts: 0 },
      ],
      latestStages: [
        { _id: 'a', stage: 'core_practice' },
        { _id: 'b', stage: 'core_practice' },
      ],
      skillNames: new Map([['k', 'K row'], ['v', 'Vowels']]),
      now,
    });
    expect(o.accuracyTrend).toEqual([
      { date: '2026-11-23', value: 50 },
      { date: '2026-11-30', value: 100 },
    ]);
    expect(o.activeThisWeek).toBe(1);
    // K row: 2 weak learners beats Vowels: 1; unstarted skills never count.
    expect(o.weakSkills.map((s) => [s.skillId, s.learnersWeak])).toEqual([['k', 2], ['v', 1]]);
    expect(o.weakSkills[0]!.avgMasteryPercent).toBe(25);
    const stage = (s: string) => o.stages.find((x) => x.stage === s)!.learners;
    expect(stage('core_practice')).toBe(2);
    expect(stage('not_started')).toBe(1);
    expect(o.sentence).toContain('up 50 points');
    expect(o.sentence).toContain('K row is the topic most learners find hard (2 of 3)');
  });

  it('handles an empty class', () => {
    expect(classSentence(0, 0, [])).toMatch(/No learners/);
    expect(classSentence(1, 1, [{ date: 'x', value: 70 }])).toBe(
      '1 learner in this class, 1 active this week. Class accuracy is 70% this week.',
    );
  });
});
