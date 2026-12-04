import type { MemoryState, PlannedItem, Question } from '@fyp/shared';

/**
 * Format chooser (Phase C). The strategy picks which item to practise and why
 * (§5.6); this picks which of that item's question formats to show, by how
 * well the learner knows it:
 *  - never seen, or missed last time (repetitions 0): difficulty 1, the plain
 *    multiple-choice formats;
 *  - right once or twice in a row: up to difficulty 2 (listen, build the word);
 *  - right 3+ times in a row: up to difficulty 3 (look-alikes).
 * Highest allowed difficulty first, avoiding questions shown in the last two
 * sessions and repeats inside this session. The reason is kept. Pure; it runs
 * after the strategy, so the engine and the simulation are unchanged.
 */

export function targetDifficulty(m: Pick<MemoryState, 'repetitions'> | undefined): 1 | 2 | 3 {
  if (!m || m.repetitions === 0) return 1;
  if (m.repetitions < 3) return 2;
  return 3;
}

function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return h >>> 0;
}

export function chooseFormats(
  plan: PlannedItem[],
  bank: Question[],
  memories: Map<string, Pick<MemoryState, 'repetitions'>>,
  recent: Set<string>,
  seed: number,
): PlannedItem[] {
  const byId = new Map(bank.map((q) => [q._id, q]));
  const byConcept = new Map<string, Question[]>();
  for (const q of bank) byConcept.set(q.conceptId, [...(byConcept.get(q.conceptId) ?? []), q]);
  const used = new Set(plan.map((p) => p.questionId));

  return plan.map((p) => {
    const q = byId.get(p.questionId);
    if (!q) return p;
    const target = targetDifficulty(memories.get(q.conceptId));
    const options = (byConcept.get(q.conceptId) ?? []).filter(
      (c) => c.difficulty <= target && (c._id === q._id || !used.has(c._id)),
    );
    const fresh = options.filter((c) => !recent.has(c._id) || c._id === q._id);
    const pool = fresh.length ? fresh : options;
    if (!pool.length) return p;
    const top = Math.max(...pool.map((c) => c.difficulty));
    const best = pool.filter((c) => c.difficulty === top).sort((a, b) => (a._id < b._id ? -1 : 1));
    const pick = best[hash(`${seed}:${q.conceptId}`) % best.length]!;
    if (pick._id !== q._id) {
      used.delete(q._id);
      used.add(pick._id);
    }
    return { ...p, questionId: pick._id };
  });
}
