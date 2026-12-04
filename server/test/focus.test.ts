import { describe, expect, it } from 'vitest';
import {
  adaptiveStrategy,
  buildFocusedSession,
  buildScopedSession,
  scopeToSkill,
  staticStrategy,
  uncoveredSkillSet,
} from '../src/engine/index.js';
import { DAY, memory, question, skill, snapshot } from './helpers.js';

/** Topic focus: the learner picks a skill, the strategy picks within it. */

function bankOf(skillId: string, concepts: number, prefix: string) {
  return Array.from({ length: concepts }, (_, i) =>
    question(skillId, `${prefix}-c${i}`, { _id: `${prefix}-q${i}` }),
  );
}

const now = new Date(10 * DAY);
const bank = [...bankOf('vowels', 5, 'v'), ...bankOf('krow', 12, 'k')];
const skills = [
  skill('vowels', { level: 1 }),
  skill('krow', { level: 1, prerequisites: ['vowels'] }),
];

describe('scopeToSkill', () => {
  it('cuts the bank and memories to the focus skill', () => {
    const snap = snapshot({
      skills,
      memories: [memory('v-c0'), memory('k-c1')],
      recentlyShownQuestionIds: ['v-q0', 'k-q1'],
    });
    const scoped = scopeToSkill(snap, bank, 'krow');
    expect(scoped.bank.every((q) => q.skillId === 'krow')).toBe(true);
    expect(scoped.snapshot.memories.map((m) => m.conceptId)).toEqual(['k-c1']);
    expect(scoped.snapshot.recentlyShownQuestionIds).toEqual(['k-q1']);
  });

  it('drops the focus skill prerequisites so a locked skill is reachable', () => {
    const scoped = scopeToSkill(snapshot({ skills }), bank, 'krow');
    const k = scoped.snapshot.skills.find((s) => s.skillId === 'krow')!;
    expect(k.prerequisites).toEqual([]);
  });
});

describe('buildFocusedSession', () => {
  it('adaptive: only returns questions from the focus skill, even when locked', () => {
    const plan = buildFocusedSession(
      adaptiveStrategy, snapshot({ skills }), bank, now, 10, 7, 'krow',
    );
    expect(plan).toHaveLength(10);
    expect(plan.every((p) => p.questionId.startsWith('k-'))).toBe(true);
  });

  it('static: only returns questions from the focus skill', () => {
    const plan = buildFocusedSession(
      staticStrategy, snapshot({ skills }), bank, now, 10, 7, 'krow',
    );
    expect(plan.every((p) => p.questionId.startsWith('k-'))).toBe(true);
  });

  it('"All topics" only introduces items from a lesson that was finished', () => {
    const scope = new Set(['vowels', 'krow']);
    const closed = buildScopedSession(
      adaptiveStrategy, snapshot({ skills, taughtSkillIds: [] }), bank, now, 10, 7, scope,
    );
    expect(closed).toHaveLength(0);

    const open = buildScopedSession(
      adaptiveStrategy, snapshot({ skills, taughtSkillIds: ['vowels'] }), bank, now, 10, 7, scope,
    );
    expect(open.length).toBeGreaterThan(0);
    expect(open.every((p) => p.questionId.startsWith('v-'))).toBe(true);
  });

  it('tops up to N when the strategy runs short (all seen, nothing due)', () => {
    // Every k concept seen, not due, skill mastered -> pools are nearly empty.
    const mems = Array.from({ length: 12 }, (_, i) =>
      memory(`k-c${i}`, { dueAt: 100 * DAY }),
    );
    const snap = snapshot({
      totalAttempts: 50,
      memories: mems,
      skills: [
        skill('vowels', { status: 'mastered', pMastery: 0.99, attempts: 10 }),
        skill('krow', { status: 'mastered', pMastery: 0.99, attempts: 30, prerequisites: ['vowels'] }),
      ],
    });
    const plan = buildFocusedSession(adaptiveStrategy, snap, bank, now, 10, 3, 'krow');
    expect(plan).toHaveLength(10);
    expect(new Set(plan.map((p) => p.questionId)).size).toBe(10);
    expect(plan.every((p) => p.questionId.startsWith('k-'))).toBe(true);
  });

  it('never exceeds the skill size', () => {
    const plan = buildFocusedSession(
      adaptiveStrategy, snapshot({ skills }), bank, now, 10, 1, 'vowels',
    );
    expect(plan.length).toBeLessThanOrEqual(5);
    expect(plan.every((p) => p.questionId.startsWith('v-'))).toBe(true);
  });

  it('returns empty for an unknown skill', () => {
    expect(
      buildFocusedSession(adaptiveStrategy, snapshot({ skills }), bank, now, 10, 1, 'nope'),
    ).toEqual([]);
  });

  it('"All topics" draws only from uncovered skills', () => {
    const plan = buildScopedSession(
      adaptiveStrategy, snapshot({ skills }), bank, now, 10, 5, new Set(['vowels']),
    );
    expect(plan.length).toBe(5);
    expect(plan.every((p) => p.questionId.startsWith('v-'))).toBe(true);
  });

  it('"All topics" keeps prerequisites: an uncovered but locked skill is only a top-up', () => {
    // Both uncovered; vowels not mastered, so krow is locked for "new" and only
    // fills the leftover slots via top-up.
    const plan = buildScopedSession(
      adaptiveStrategy, snapshot({ skills }), bank, now, 10, 5, new Set(['vowels', 'krow']),
    );
    expect(plan).toHaveLength(10);
    const vowels = plan.filter((p) => p.questionId.startsWith('v-'));
    expect(vowels).toHaveLength(5);
    const kTopUps = plan.filter((p) => p.questionId.startsWith('k-'));
    expect(kTopUps.every((p) => p.reason === 'reinforcement')).toBe(true);
  });

  it('uncovered = intro seen OR already practised', () => {
    const snap = snapshot({
      skills: [skill('vowels', { attempts: 3 }), skill('krow'), skill('srow')],
    });
    expect([...uncoveredSkillSet(snap, ['srow'])].sort()).toEqual(['srow', 'vowels']);
    expect(uncoveredSkillSet(snapshot({ skills }), []).size).toBe(0);
  });

  it('is deterministic for a fixed seed (NFR-09)', () => {
    const a = buildFocusedSession(adaptiveStrategy, snapshot({ skills }), bank, now, 10, 42, 'krow');
    const b = buildFocusedSession(adaptiveStrategy, snapshot({ skills }), bank, now, 10, 42, 'krow');
    expect(b).toEqual(a);
  });
});
