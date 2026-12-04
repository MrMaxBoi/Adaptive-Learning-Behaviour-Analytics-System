import type {
  AnswerGrade,
  LearnerSnapshot,
  MemoryHistoryStep,
  MemoryItem,
  MemoryPageResponse,
  MemoryState,
  ReviewTiming,
  Stage,
} from '@fyp/shared';
import { DEFAULT_GRADING, DEFAULT_SESSION_SIZE } from '@fyp/shared';
import {
  DAY_MS,
  INITIAL_EASE,
  MIN_EASE,
  POOL_SHARES,
  determineStage,
  gradeAnswer,
  masteryStatus,
  newMemory,
  retention,
  updateMemory,
} from '../engine/index.js';
import {
  attempts as attemptsRepo,
  buildSnapshot,
  coverage as coverageRepo,
  memories as memoriesRepo,
  questions as questionsRepo,
  skills as skillsRepo,
} from '../repositories/index.js';
import { buildRace, questionsPerDay } from './race.js';

/**
 * Memory page read model. Everything comes from stored answers and the
 * engine's own pure functions, so the page explains exactly what the
 * scheduler did:
 *  - each item's history is its answers replayed through `updateMemory`,
 *    which gives the gap and ease after every answer, and whether each
 *    review came before, on, or after its due date;
 *  - the on-time vs late check counts right answers on those reviews.
 * Nothing here is a prediction except the memory estimate, which is labelled.
 */

/** Reviews needed in both groups before the on-time vs late comparison is shown. */
export const MIN_TIMING_REVIEWS = 5;
/** On-time must beat late by at least this many points to count as "working". */
export const TIMING_MARGIN = 10;
/** Items due within this many days are "Coming up"; later ones are "Holding strong". */
export const SOON_DAYS = 7;

type Attempt = { conceptId: string; correct: boolean; responseTimeMs: number; quality?: number | null; answeredAt: Date };
type Mem = { conceptId: string; intervalDays: number; easeFactor: number; lastReviewedAt?: Date | null; dueAt?: Date | null };

export function gradeOf(quality: number): AnswerGrade {
  if (quality < 3) return 'wrong';
  if (quality === 3) return 'slow';
  if (quality === 4) return 'normal';
  return 'fast';
}

/** Where a review sat against the due date the scheduler had set. */
export function timingOf(answeredMs: number, dueMs: number | null): ReviewTiming {
  if (dueMs === null) return 'first';
  const late = answeredMs - dueMs;
  if (late < 0) return 'early';
  if (late <= DAY_MS) return 'on_time';
  if (late < 2 * DAY_MS) return 'slightly_late';
  return 'late';
}

/**
 * Replay one item's answers (oldest first) through the scheduler. Returns
 * each step plus the memory estimate the engine held just before it.
 */
export function replay(conceptId: string, attempts: Attempt[]): {
  steps: Array<MemoryHistoryStep & { expected: number | null }>;
  state: MemoryState;
} {
  let state = newMemory(conceptId);
  const steps: Array<MemoryHistoryStep & { expected: number | null }> = [];
  for (const a of attempts) {
    const t = a.answeredAt.getTime();
    const quality = a.quality ?? gradeAnswer(a.correct, a.responseTimeMs);
    const timing = timingOf(t, state.dueAt);
    const expected = state.lastReviewedAt === null ? null : retention(state.intervalDays, state.lastReviewedAt, t);
    state = updateMemory(state, quality, a.correct, t);
    steps.push({
      at: a.answeredAt.toISOString(),
      correct: a.correct,
      grade: gradeOf(quality),
      responseTimeMs: a.responseTimeMs,
      timing,
      gapAfterDays: state.intervalDays,
      ease: Math.round(state.easeFactor * 100) / 100,
      expected,
    });
  }
  return { steps, state };
}

const JP = /[\u3040-\u30ff\u4e00-\u9faf]/;
/** First run of Japanese script in a string (kana or kanji), or null. */
export function japaneseOf(s: string): string | null {
  return s.match(/[\u3040-\u30ff\u4e00-\u9faf\u30fc]+/)?.[0] ?? null;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** Plain sentence for why an item sits in its group (NFR-07). */
export function whySentence(i: Pick<MemoryItem, 'badge' | 'gapDays' | 'dueInDays' | 'recall'>, missed: number, streak: number): string {
  const gap = plural(i.gapDays, 'day');
  switch (i.badge) {
    case 'missed':
      return `You missed this ${missed} of your last 3 tries, so the app keeps bringing it back after ${gap}.`;
    case 'due':
      return i.dueInDays !== null && i.dueInDays < 0
        ? `It was due ${plural(-i.dueInDays, 'day')} ago, so the memory estimate has dropped to ${i.recall}%.`
        : `A full gap (${gap}) has passed since you last saw it, so the memory estimate is down to about ${i.recall}%.`;
    case 'soon':
      return `Due in ${plural(Math.max(1, i.dueInDays ?? 1), 'day')}. The memory estimate is ${i.recall}% and dropping slowly.`;
    case 'strong':
      return streak > 1
        ? `Right ${streak} times in a row, so the app now waits ${gap} before asking again.`
        : `The app waits ${gap} before asking again.`;
  }
}

export interface MemoryInput {
  bank: Map<string, { label: string; skillId: string; display?: string | null }>;
  skillNames: Map<string, string>;
  memories: Mem[];
  attempts: Attempt[];
  stage: Stage;
  weakTopics: string[];
  now: Date;
}

/** Pure builder behind GET /dashboard/memory (everything except the race). */
export function buildMemoryPage(input: MemoryInput): Omit<MemoryPageResponse, 'race'> {
  const { bank, skillNames, now } = input;
  const nowMs = now.getTime();
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const byConcept = new Map<string, Attempt[]>();
  for (const a of [...input.attempts].sort((x, y) => x.answeredAt.getTime() - y.answeredAt.getTime())) {
    const list = byConcept.get(a.conceptId) ?? [];
    list.push(a);
    byConcept.set(a.conceptId, list);
  }

  const onTime = { reviews: 0, correct: 0, exp: 0 };
  const late = { reviews: 0, correct: 0, exp: 0 };
  const items: MemoryItem[] = [];

  for (const m of input.memories) {
    if (!m.lastReviewedAt) continue;
    const info = bank.get(m.conceptId);
    if (!info) continue;
    const answers = byConcept.get(m.conceptId) ?? [];
    const { steps } = replay(m.conceptId, answers);

    for (const s of steps) {
      const g = s.timing === 'on_time' ? onTime : s.timing === 'late' ? late : null;
      if (!g) continue;
      g.reviews += 1;
      if (s.correct) g.correct += 1;
      g.exp += s.expected ?? 0;
    }

    // Current state comes from the stored record (what the scheduler uses).
    const recall = Math.round(retention(m.intervalDays, m.lastReviewedAt.getTime(), nowMs) * 100);
    const dueMs = m.dueAt ? m.dueAt.getTime() : null;
    const dueInDays = dueMs === null ? null : Math.round((new Date(dueMs).setHours(0, 0, 0, 0) - startOfToday.getTime()) / DAY_MS);
    const last3 = answers.slice(-3);
    const missed = last3.filter((a) => !a.correct).length;
    let streak = 0;
    for (let k = answers.length - 1; k >= 0 && answers[k]!.correct; k--) streak += 1;

    let badge: MemoryItem['badge'];
    let group: MemoryItem['group'];
    if (missed >= 2) [badge, group] = ['missed', 'now'];
    else if (dueMs !== null && dueMs <= endOfToday.getTime()) [badge, group] = ['due', 'now'];
    else if (dueInDays !== null && dueInDays <= SOON_DAYS) [badge, group] = ['soon', 'soon'];
    else [badge, group] = ['strong', 'strong'];

    const base = { badge, gapDays: m.intervalDays, dueInDays, recall };
    const correct = answers.filter((a) => a.correct).length;
    items.push({
      conceptId: m.conceptId,
      label: info.label,
      display: info.display ?? null,
      skillId: info.skillId,
      skillName: skillNames.get(info.skillId) ?? info.skillId,
      group,
      badge,
      recall,
      gapDays: m.intervalDays,
      ease: Math.round(m.easeFactor * 100) / 100,
      dueAt: dueMs === null ? null : new Date(dueMs).toISOString(),
      dueInDays,
      attempts: answers.length,
      correct,
      medianResponseMs: answers.length ? Math.round(median(answers.map((a) => a.responseTimeMs))) : null,
      why: whySentence(base, missed, streak),
      history: steps.map(({ expected: _e, ...s }) => s),
    });
  }

  const order: Record<MemoryItem['group'], number> = { now: 0, soon: 1, strong: 2 };
  items.sort((a, b) => {
    if (a.group !== b.group) return order[a.group] - order[b.group];
    if (a.group === 'now') return (a.badge === 'missed' ? 0 : 1) - (b.badge === 'missed' ? 0 : 1) || a.recall - b.recall;
    if (a.group === 'soon') return (a.dueInDays ?? 0) - (b.dueInDays ?? 0) || a.recall - b.recall;
    return b.recall - a.recall;
  });

  // Worked example: the strong item with the longest history, else the one with the most answers.
  const pick = (xs: MemoryItem[]) => [...xs].sort((a, b) => b.history.length - a.history.length || b.gapDays - a.gapDays)[0];
  const example = pick(items.filter((i) => i.group === 'strong' && i.history.length >= 2)) ?? pick(items);

  const group = (g: typeof onTime) => ({
    reviews: g.reviews,
    correct: g.correct,
    expected: g.reviews ? Math.round((g.exp / g.reviews) * 100) : null,
  });
  const enough = onTime.reviews >= MIN_TIMING_REVIEWS && late.reviews >= MIN_TIMING_REVIEWS;
  const gain = enough ? (onTime.correct / onTime.reviews - late.correct / late.reviews) * 100 : 0;

  return {
    items,
    exampleId: example?.conceptId ?? null,
    session: {
      stage: input.stage,
      shares: POOL_SHARES[input.stage],
      size: DEFAULT_SESSION_SIZE,
      dueNow: items.filter((i) => i.badge === 'due' || (i.dueInDays !== null && i.dueInDays <= 0)).map((i) => i.display ?? i.label).slice(0, 6),
      weakTopics: input.weakTopics,
    },
    timing: {
      status: !enough ? 'too_early' : gain >= TIMING_MARGIN ? 'working' : 'unclear',
      onTime: group(onTime),
      late: group(late),
      minReviews: MIN_TIMING_REVIEWS,
    },
    rules: { fastMs: DEFAULT_GRADING.fastMs, slowMs: DEFAULT_GRADING.slowMs, initialEase: INITIAL_EASE, minEase: MIN_EASE },
  };
}

/** Label (romaji/English) and display (Japanese) for every concept, from its questions. */
export function bankLabels(
  qs: Array<{ conceptId: string; skillId: string; answer: string; prompt: string }>,
): Map<string, { label: string; skillId: string; display: string | null }> {
  const bank = new Map<string, { label: string; skillId: string; display: string | null }>();
  for (const q of qs) {
    const b = bank.get(q.conceptId) ?? { label: q.answer || q.prompt, skillId: q.skillId, display: null };
    // Prefer a romaji/English answer as the label and Japanese text as the display.
    if (!JP.test(q.answer) && JP.test(bank.get(q.conceptId)?.label ?? '')) b.label = q.answer;
    b.display ??= japaneseOf(q.answer) ?? japaneseOf(q.prompt);
    bank.set(q.conceptId, b);
  }
  return bank;
}

/** GET /dashboard/memory */
export async function getMemoryPage(userId: string, now = new Date()): Promise<MemoryPageResponse> {
  const [qs, skillDocs, memDocs, attemptDocs, covDocs, snapshot] = await Promise.all([
    questionsRepo.all(),
    skillsRepo.all(),
    memoriesRepo.forUser(userId),
    attemptsRepo.listForUser(userId),
    coverageRepo.forUser(userId),
    buildSnapshot(userId),
  ]);
  const bank = bankLabels(qs);
  const skillNames = new Map(skillDocs.map((s) => [s._id, s.name]));
  const weakTopics = covDocs
    .filter((c) => c.attempts > 0 && masteryStatus(c.pMastery, c.attempts) === 'weak')
    .sort((a, b) => a.pMastery - b.pMastery)
    .map((c) => skillNames.get(c.skillId) ?? c.skillId)
    .slice(0, 3);
  const page = buildMemoryPage({
    bank,
    skillNames,
    memories: memDocs,
    attempts: attemptDocs,
    stage: determineStage(snapshot as LearnerSnapshot, now.getTime()),
    weakTopics,
    now,
  });

  // The fixed course is the static baseline's order: skill level, then question id (§5.7),
  // over the original multiple-choice course (the extra formats are the app's own).
  const level = new Map(skillDocs.map((s) => [s._id, s.level ?? 0]));
  const courseOrder = qs
    .filter((q) => q.type === 'mcq')
    .sort((a, b) => (level.get(a.skillId) ?? 0) - (level.get(b.skillId) ?? 0) || (a._id < b._id ? -1 : a._id > b._id ? 1 : 0))
    .map((q) => q.conceptId);
  const memById = new Map(memDocs.map((m) => [m.conceptId, m]));
  const race = buildRace({
    items: page.items.map((i) => {
      const m = memById.get(i.conceptId)!;
      const state: MemoryState = {
        conceptId: i.conceptId,
        repetitions: m.repetitions ?? 0,
        easeFactor: m.easeFactor,
        intervalDays: m.intervalDays,
        lastReviewedAt: m.lastReviewedAt ? m.lastReviewedAt.getTime() : null,
        dueAt: m.dueAt ? m.dueAt.getTime() : null,
        totalReviews: i.attempts,
        totalCorrect: i.correct,
      };
      return { conceptId: i.conceptId, name: i.display ?? i.label, state };
    }),
    courseOrder,
    totalAttempts: attemptDocs.length,
    perDay: questionsPerDay(attemptDocs.map((a) => a.answeredAt), DEFAULT_SESSION_SIZE),
    now,
  });
  return { ...page, race };
}
