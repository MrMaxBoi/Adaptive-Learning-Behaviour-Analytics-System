import type {
  LearnerSnapshot,
  PlannedItem,
  Question,
  SelectionStrategy,
} from '@fyp/shared';
import { seededShuffle } from '../rng.js';

/**
 * Scoped sessions. Two learner-facing modes sit on top of §5.6 without
 * replacing it; in both, the chosen strategy still decides which questions and
 * in what mix:
 *
 * - Topic focus: the learner picks ONE skill. Its prerequisites are dropped in
 *   the scoped snapshot (they chose it explicitly, so a locked skill must still
 *   produce questions).
 * - Uncovered-only ("All topics"): the session draws only from skills the
 *   learner has been introduced to. Prerequisites are kept, so the engine's
 *   normal level ordering still applies within that set.
 *
 * Scoping cuts the bank, the memories, the skill list and the exposure window
 * to the chosen skills. If the strategy returns fewer than N, the remainder is
 * topped up from the scoped bank, least recently shown first, as
 * `reinforcement`. Pure: no I/O, `now` passed in.
 */
export function scopeToSkills(
  snapshot: LearnerSnapshot,
  bank: Question[],
  skillIds: ReadonlySet<string>,
  unlock: ReadonlySet<string> = new Set(),
): { snapshot: LearnerSnapshot; bank: Question[] } {
  const scopedBank = bank.filter((q) => skillIds.has(q.skillId));
  const concepts = new Set(scopedBank.map((q) => q.conceptId));
  const scopedIds = new Set(scopedBank.map((q) => q._id));

  return {
    bank: scopedBank,
    snapshot: {
      ...snapshot,
      memories: snapshot.memories.filter((m) => concepts.has(m.conceptId)),
      skills: snapshot.skills
        .filter((s) => skillIds.has(s.skillId))
        .map((s) => (unlock.has(s.skillId) ? { ...s, prerequisites: [] } : s)),
      recentlyShownQuestionIds: snapshot.recentlyShownQuestionIds.filter((id) =>
        scopedIds.has(id),
      ),
    },
  };
}

/** Single-skill scope with that skill's prerequisites dropped. */
export function scopeToSkill(
  snapshot: LearnerSnapshot,
  bank: Question[],
  skillId: string,
): { snapshot: LearnerSnapshot; bank: Question[] } {
  const ids = new Set([skillId]);
  return scopeToSkills(snapshot, bank, ids, ids);
}

export function buildScopedSession(
  strategy: SelectionStrategy,
  snapshot: LearnerSnapshot,
  bank: Question[],
  now: Date,
  n: number,
  seed: number,
  skillIds: ReadonlySet<string>,
  unlock: ReadonlySet<string> = new Set(),
): PlannedItem[] {
  const scoped = scopeToSkills(snapshot, bank, skillIds, unlock);
  if (scoped.bank.length === 0) return [];

  const plan = strategy.buildSession(scoped.snapshot, scoped.bank, now, n, seed);
  if (plan.length >= Math.min(n, scoped.bank.length)) return plan;

  // Top-up: least recently shown first; never-shown (0) come first.
  const chosen = new Set(plan.map((p) => p.questionId));
  const lastShown = snapshot.lastShownByConcept ?? {};
  // Keep the same gate as the `new` pool: top-ups may fill from answered items
  // anywhere in scope, but never from an untaught lesson when `taught` is set.
  const taught = snapshot.taughtSkillIds ? new Set(snapshot.taughtSkillIds) : null;
  const learned = new Set(snapshot.memories.map((m) => m.conceptId));
  const rest = scoped.bank
    .filter(
      (q) => !chosen.has(q._id) && (!taught || taught.has(q.skillId) || learned.has(q.conceptId)),
    )
    .sort((a, b) => {
      const la = lastShown[a.conceptId] ?? 0;
      const lb = lastShown[b.conceptId] ?? 0;
      if (la !== lb) return la - lb;
      return a._id < b._id ? -1 : a._id > b._id ? 1 : 0;
    });

  const topUp: PlannedItem[] = rest
    .slice(0, n - plan.length)
    .map((q) => ({ questionId: q._id, reason: 'reinforcement' }));

  return seededShuffle([...plan, ...topUp], seed);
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
  const ids = new Set([skillId]);
  return buildScopedSession(strategy, snapshot, bank, now, n, seed, ids, ids);
}

/**
 * Which skills count as uncovered: intro finished (not merely skipped), OR
 * already practised (so learners from before intros existed keep their
 * progress).
 */
export function uncoveredSkillSet(
  snapshot: LearnerSnapshot,
  introSeen: readonly string[],
): Set<string> {
  const out = new Set(introSeen);
  for (const s of snapshot.skills) if (s.attempts > 0) out.add(s.skillId);
  return out;
}
