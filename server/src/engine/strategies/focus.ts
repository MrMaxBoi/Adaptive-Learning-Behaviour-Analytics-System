import type {
  LearnerSnapshot,
  PlannedItem,
  Question,
  SelectionStrategy,
} from '@fyp/shared';
import { seededShuffle } from '../rng.js';

/**
 * Topic focus (learner-chosen unit). The learner picks ONE skill; the chosen
 * strategy still decides which questions and in what mix, but only inside that
 * skill. This is a usability layer on top of §5.6, not a replacement for it:
 *
 * 1. Scope: the bank is cut to the skill's questions and the snapshot's
 *    memories to the skill's concepts, so review/weak/new/reinforcement pools
 *    only ever contain focus-skill items.
 * 2. Prerequisite override: the learner chose this skill explicitly, so its
 *    prerequisites are dropped in the scoped snapshot (otherwise a locked skill
 *    would produce an empty "new" pool).
 * 3. Top-up: if the strategy returns fewer than N (e.g. the skill is mastered
 *    and nothing is due), fill with the skill's remaining questions, least
 *    recently shown first, as `reinforcement`.
 *
 * Pure: no I/O, `now` passed in.
 */
export function scopeToSkill(
  snapshot: LearnerSnapshot,
  bank: Question[],
  skillId: string,
): { snapshot: LearnerSnapshot; bank: Question[] } {
  const scopedBank = bank.filter((q) => q.skillId === skillId);
  const concepts = new Set(scopedBank.map((q) => q.conceptId));
  const scopedIds = new Set(scopedBank.map((q) => q._id));

  return {
    bank: scopedBank,
    snapshot: {
      ...snapshot,
      memories: snapshot.memories.filter((m) => concepts.has(m.conceptId)),
      skills: snapshot.skills.map((s) =>
        s.skillId === skillId ? { ...s, prerequisites: [] } : s,
      ),
      recentlyShownQuestionIds: snapshot.recentlyShownQuestionIds.filter((id) =>
        scopedIds.has(id),
      ),
    },
  };
}

export function buildFocusedSession(
  strategy: SelectionStrategy,
  snapshot: LearnerSnapshot,
  bank: Question[],
  now: Date,
  n: number,
  seed: number,
  skillId: string,
): PlannedItem[] {
  const scoped = scopeToSkill(snapshot, bank, skillId);
  if (scoped.bank.length === 0) return [];

  const plan = strategy.buildSession(scoped.snapshot, scoped.bank, now, n, seed);
  if (plan.length >= Math.min(n, scoped.bank.length)) return plan;

  // Top-up: least recently shown first; never-shown (0) come first.
  const chosen = new Set(plan.map((p) => p.questionId));
  const lastShown = snapshot.lastShownByConcept ?? {};
  const rest = scoped.bank
    .filter((q) => !chosen.has(q._id))
    .sort((a, b) => {
      const la = lastShown[a.conceptId] ?? lastShown[a._id] ?? 0;
      const lb = lastShown[b.conceptId] ?? lastShown[b._id] ?? 0;
      if (la !== lb) return la - lb;
      return a._id < b._id ? -1 : a._id > b._id ? 1 : 0;
    });

  const topUp: PlannedItem[] = rest
    .slice(0, n - plan.length)
    .map((q) => ({ questionId: q._id, reason: 'reinforcement' }));

  return seededShuffle([...plan, ...topUp], seed);
}
