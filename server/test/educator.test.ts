import { describe, expect, it } from 'vitest';
import {
  buildClassOverview,
  buildClassReview,
  classSentence,
  weekStartKey,
} from '../src/services/educator.service.js';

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

describe('class review layers (FR-54)', () => {
  const at = (iso: string) => new Date(iso);
  const attempt = (userId: string, correct: boolean, iso: string, skillId = 'k', reason = 'due') => ({
    userId, correct, answeredAt: at(iso), skillId, questionId: `${skillId}-q`, reason,
  });

  const review = (segment?: string) =>
    buildClassReview({
      classCode: 'C1',
      learnerIds: ['u1', 'u2', 'u3', 'u4', 'u5'],
      attempts: [
        attempt('u1', true, '2026-11-10T10:00:00Z'),
        attempt('u1', true, '2026-11-10T10:01:00Z'),
        attempt('u1', true, '2026-11-10T10:02:00Z'),
        attempt('u1', true, '2026-11-10T10:03:00Z', 'k', 'new_content'),
        attempt('u2', true, '2026-11-11T10:00:00Z'),
        attempt('u2', false, '2026-11-11T10:01:00Z'),
        attempt('u3', false, '2026-11-12T10:00:00Z', 'v'),
        attempt('u4', true, '2026-11-13T10:00:00Z', 'v'),
        attempt('u5', true, '2026-11-14T10:00:00Z', 'v'),
        // prior period: K row was 50% wrong, so its delta can be checked
        attempt('u1', true, '2026-10-20T10:00:00Z'),
        attempt('u1', false, '2026-10-20T10:01:00Z'),
      ],
      coverage: [
        {
          userId: 'u1',
          skillId: 'k',
          pMastery: 0.5,
          status: 'developing',
          attempts: 6,
          history: [
            { at: at('2026-10-01T00:00:00Z'), pMastery: 0.2 },
            { at: at('2026-11-10T00:00:00Z'), pMastery: 0.5 },
          ],
          firstSeenAt: at('2026-10-01T00:00:00Z'),
          masteredAt: null,
        },
        {
          userId: 'u1',
          skillId: 'v',
          pMastery: 0.9,
          status: 'mastered',
          attempts: 5,
          history: [],
          firstSeenAt: at('2026-10-21T00:00:00Z'),
          masteredAt: at('2026-11-18T00:00:00Z'),
        },
      ],
      latestStages: [
        { _id: 'u1', stage: 'core_practice' },
        { _id: 'u2', stage: 'foundation_building' },
        { _id: 'u3', stage: 'not_started' },
        { _id: 'u4', stage: 'not_started' },
        { _id: 'u5', stage: 'not_started' },
      ],
      skillNames: new Map([
        ['k', 'K row'],
        ['v', 'Vowels'],
      ]),
      now,
      periodWeeks: 4,
      segment,
      questionType: new Map([
        ['k-q', 'mcq'],
        ['v-q', 'build'],
      ]),
    });

  it('reads dose, gain and diagnosis from the same window', () => {
    const o = review();
    expect(o.dose.answers).toBe(9);
    // u1 answered 4 and u2 answered 2 of the 9.
    expect(o.dose.top2Share).toBe(67);
    // u1's K row moved 0.2 -> 0.5 inside the window.
    expect(o.learning.meanGainPts).toBe(30);
    expect(o.learning.skillsMastered).toBe(1);
    expect(o.learning.medianWeeksPerSkill).toBe(4);
    expect(o.accuracy.percent).toBe(78);

    const k = o.stuck.topics.find((t) => t.skillId === 'k')!;
    expect(k.wrongShare).toBe(17);
    expect(k.deltaWrongPts).toBe(17 - 50);
    expect(k.learnersAttempted).toBe(2);

    const build = o.stuck.modalities.find((m) => m.type === 'build')!;
    expect(build.wrongShare).toBe(33);
    expect(o.stuck.newItemShare).toBe(11); // 1 of 9
  });

  it('never emits an id or an email, only a stable pseudonym', () => {
    const o = review();
    const raw = JSON.stringify(o);
    expect(raw).not.toContain('"u1"');
    expect(raw).not.toContain('@');
    for (const row of o.perLearner) expect(row.pseudonym).toMatch(/^learner-[0-9a-f]{4}$/);
    const again = review().perLearner.map((r) => r.pseudonym);
    expect(again).toEqual(o.perLearner.map((r) => r.pseudonym));
  });

  it('filters by segment without losing the rail', () => {
    const o = review('stage:core_practice');
    expect(o.learnerCount).toBe(1);
    expect(o.segment.key).toBe('stage:core_practice');
    expect(o.segments.find((s) => s.key === 'all')!.learners).toBe(5);
    expect(o.segments.find((s) => s.key === 'stage:core_practice')!.learners).toBe(1);
  });

  it('flags a small sample and an unknown segment falls back to everyone', () => {
    expect(review().smallSample).toBe(false);
    expect(review('not-a-segment').segment.key).toBe('all');
  });
});
