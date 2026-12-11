import type { FinishSessionResponse, MemoryItem, PlannedItem, QuestionContext, QuestionKind } from '@fyp/shared';
import { newMemory, updateMemory } from '../engine/index.js';
import { replay } from './memory.service.js';

/**
 * Practice read model: why the engine picked each question (the reason chip)
 * and what it did over the session (the summary). Pure: callers load the
 * learner's memory items (the Memory page's read model) and pass them in.
 */

/** Grade used for the "if right" gap: a right answer at normal speed (§5.1). */
const RIGHT_QUALITY = 4;
const WRONG_QUALITY = 1;

type Mem = { intervalDays: number; easeFactor: number; repetitions?: number; lastReviewedAt?: Date | null; dueAt?: Date | null };

export function kindOf(reason: PlannedItem['reason'], item: MemoryItem | null): QuestionKind {
  if (reason === 'redo') return 'redo';
  if (!item) return 'new';
  if (reason === 'weak_skill') return 'weak_topic';
  if (item.badge === 'missed') return 'missed';
  if (reason === 'due_review') return 'due';
  return 'refresh';
}

export interface ContextInput {
  plan: Array<PlannedItem & { conceptId: string; skillId: string }>;
  /** Memory items for concepts the learner has seen, by conceptId. */
  items: Map<string, MemoryItem>;
  /** Stored memory records, by conceptId (for the if-right / if-wrong gaps). */
  memories: Map<string, Mem>;
  /** Topic mastery (0..1) by skillId, for skills the learner has practised. */
  mastery: Map<string, number>;
  now: Date;
}

/** One context per planned question, in plan order. */
export function buildContexts(input: ContextInput): QuestionContext[] {
  const { plan, items, memories, mastery, now } = input;
  const t = now.getTime();
  const newIds = [...new Set(plan.filter((p) => !items.has(p.conceptId)).map((p) => p.conceptId))];
  const weakBySkill = new Map<string, number>();
  for (const p of plan) if (p.reason === 'weak_skill') weakBySkill.set(p.skillId, (weakBySkill.get(p.skillId) ?? 0) + 1);

  return plan.map((p) => {
    const item = items.get(p.conceptId) ?? null;
    const m = memories.get(p.conceptId);
    const prior = m
      ? {
          ...newMemory(p.conceptId),
          repetitions: m.repetitions ?? 0,
          easeFactor: m.easeFactor,
          intervalDays: m.intervalDays,
          lastReviewedAt: m.lastReviewedAt ? m.lastReviewedAt.getTime() : null,
          dueAt: m.dueAt ? m.dueAt.getTime() : null,
        }
      : newMemory(p.conceptId);
    const kind = kindOf(p.reason, item);
    const pm = mastery.get(p.skillId);
    return {
      kind,
      item,
      ifRightDays: updateMemory(prior, RIGHT_QUALITY, true, t).intervalDays,
      ifWrongDays: updateMemory(prior, WRONG_QUALITY, false, t).intervalDays,
      topic: kind === 'weak_topic' ? { masteryPercent: pm === undefined ? null : Math.round(pm * 100), extra: weakBySkill.get(p.skillId) ?? 0 } : null,
      newIndex: kind === 'new' ? newIds.indexOf(p.conceptId) + 1 : null,
      newCount: newIds.length,
    };
  });
}

type Attempt = {
  conceptId: string;
  skillId: string;
  sessionId: unknown;
  correct: boolean;
  responseTimeMs: number;
  quality?: number | null;
  reason?: string | null;
  answeredAt: Date;
};

/** What the engine did in one session, from the learner's answers replayed through the scheduler. */
export function buildEngineSummary(
  sessionId: string,
  attempts: Attempt[],
  names: Map<string, string>,
  skillNames: Map<string, string>,
): NonNullable<FinishSessionResponse['engine']> {
  const sorted = [...attempts].sort((a, b) => a.answeredAt.getTime() - b.answeredAt.getTime());
  const inSession = sorted.filter((a) => String(a.sessionId) === sessionId);
  const concepts = [...new Set(inSession.map((a) => a.conceptId))];

  const grew: Array<{ name: string; before: number; after: number }> = [];
  const reset: string[] = [];
  let newItems = 0;
  for (const c of concepts) {
    const all = sorted.filter((a) => a.conceptId === c);
    const { steps } = replay(c, all);
    const idx = all.map((a, k) => (String(a.sessionId) === sessionId ? k : -1)).filter((k) => k >= 0);
    const first = idx[0]!;
    const lastK = idx[idx.length - 1]!;
    const before = first > 0 ? steps[first - 1]!.gapAfterDays : null;
    const after = steps[lastK]!.gapAfterDays;
    const name = names.get(c) ?? c;
    if (before === null) newItems += 1;
    if (!all[lastK]!.correct) reset.push(name);
    else if (before !== null && after > before) grew.push({ name, before, after });
  }
  grew.sort((a, b) => b.after - b.before - (a.after - a.before));

  const cameBack = new Set(inSession.filter((a) => a.reason === 'due_review').map((a) => a.conceptId)).size;
  const weak = new Map<string, number>();
  for (const a of inSession) if (a.reason === 'weak_skill') weak.set(a.skillId, (weak.get(a.skillId) ?? 0) + 1);
  const top = [...weak.entries()].sort((a, b) => b[1] - a[1])[0];

  return {
    cameBack,
    grew: grew.slice(0, 3),
    grewCount: grew.length,
    reset,
    newItems,
    weakTopic: top ? { name: skillNames.get(top[0]) ?? top[0], count: top[1] } : null,
  };
}
