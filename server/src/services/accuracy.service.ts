import type {
  AccuracyDiagnosisResponse,
  ConfusionPair,
  DiagnosisItem,
} from '@fyp/shared';
import {
  attempts as attemptsRepo,
  questions as questionsRepo,
  skills as skillsRepo,
} from '../repositories/index.js';
import { bankLabels } from './memory.service.js';

/**
 * Accuracy & speed is a diagnosis, not a report: it names the causes that ate
 * the learner's answers in a recent window, and the topics that are slow but
 * still right. The builder is pure so the classification is testable without a
 * database; the service below only loads the three collections it needs.
 *
 * Causes are mutually exclusive per wrong answer, in this order:
 *  - confusion  the chosen answer belongs to a different item (ね read as れ)
 *  - careless   wrong after less than CARELESS_MS, before reading
 *  - forgotten  the item had a correct answer earlier, so it decayed
 *  - unlearned  wrong on an item that was never right
 * "Slow" is separate and relative to the learner's own correct pace: an item
 * is slow when it is right at least 70% of the time but its median is at least
 * 1.6x (and 2s above) the median of all their correct answers.
 */
const DAY_MS = 86_400_000;
export const DIAGNOSIS_WINDOW_DAYS = 7;
const MIN_RECENT_ANSWERS = 10;
const CARELESS_MS = 1500;
const SLOW_FACTOR = 1.6;
const MIN_SLOW_MS = 2000;
const MIN_SLOW_ANSWERS = 2;
const MIN_SLOW_ACCURACY = 70;
const MAX_PAIRS = 3;
const MAX_ITEMS = 3;
const MAX_SLOW_TOPICS = 3;

export interface DiagnosisAttempt {
  conceptId: string;
  skillId: string;
  selected: string;
  correct: boolean;
  responseTimeMs: number;
  answeredAt: Date;
}

export interface DiagnosisBankEntry {
  label: string;
  display: string | null;
  skillId: string;
}

export interface DiagnosisInput {
  /** Every answer, oldest first (the service asks the repo for that order). */
  attempts: DiagnosisAttempt[];
  bank: Map<string, DiagnosisBankEntry>;
  /** Normalised accepted answer -> concept, for look-alike matching. */
  answerIndex: Map<string, string>;
  skillNames: Map<string, string>;
  now: Date;
}

/** Lower-case, wide-form and trimmed, so " Ne " and "ne" are the same answer. */
export function normalizeAnswer(value: string): string {
  return value.normalize('NFKC').trim().toLowerCase();
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[mid]!
    : Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}

function percent(correct: number, answers: number): number | null {
  return answers ? Math.round((correct / answers) * 100) : null;
}

function itemOf(
  conceptId: string,
  bank: Map<string, DiagnosisBankEntry>,
  skillNames: Map<string, string>,
): DiagnosisItem | null {
  const b = bank.get(conceptId);
  if (!b) return null;
  return {
    conceptId,
    label: b.label,
    display: b.display,
    skillId: b.skillId,
    skillName: skillNames.get(b.skillId) ?? b.skillId,
  };
}

function stats(attempts: DiagnosisAttempt[]) {
  const correct = attempts.filter((a) => a.correct).length;
  return {
    answers: attempts.length,
    correct,
    accuracy: percent(correct, attempts.length),
    medianMs: median(attempts.map((a) => a.responseTimeMs)),
  };
}

export function buildAccuracyDiagnosis(input: DiagnosisInput): AccuracyDiagnosisResponse {
  const { attempts, bank, answerIndex, skillNames, now } = input;
  const since = now.getTime() - DIAGNOSIS_WINDOW_DAYS * DAY_MS;
  const previousSince = since - DIAGNOSIS_WINDOW_DAYS * DAY_MS;

  const recent = attempts.filter((a) => a.answeredAt.getTime() >= since);
  const previous = attempts.filter(
    (a) => a.answeredAt.getTime() >= previousSince && a.answeredAt.getTime() < since,
  );
  const recentStats = stats(recent);
  const previousStats = stats(previous);

  const pairs = new Map<string, { expected: string; chosen: string; count: number }>();
  const forgotten = new Map<string, number>();
  let confusion = 0;
  let careless = 0;
  let unlearned = 0;
  /** Concepts with a correct answer strictly before the attempt being read. */
  const wasRight = new Set<string>();

  for (const a of attempts) {
    if (a.answeredAt.getTime() >= since && !a.correct) {
      const chosen = answerIndex.get(normalizeAnswer(a.selected));
      if (chosen && chosen !== a.conceptId) {
        confusion += 1;
        const key = `${a.conceptId}>${chosen}`;
        const row = pairs.get(key) ?? { expected: a.conceptId, chosen, count: 0 };
        row.count += 1;
        pairs.set(key, row);
      } else if (a.responseTimeMs <= CARELESS_MS) {
        careless += 1;
      } else if (wasRight.has(a.conceptId)) {
        forgotten.set(a.conceptId, (forgotten.get(a.conceptId) ?? 0) + 1);
      } else {
        unlearned += 1;
      }
    }
    if (a.correct) wasRight.add(a.conceptId);
  }

  const pairList: ConfusionPair[] = [...pairs.values()]
    .sort((a, b) => b.count - a.count)
    .map((p) => {
      const expected = itemOf(p.expected, bank, skillNames);
      const chosen = itemOf(p.chosen, bank, skillNames);
      return expected && chosen ? { expected, chosen, count: p.count } : null;
    })
    .filter((p): p is ConfusionPair => p !== null)
    .slice(0, MAX_PAIRS);

  const forgottenItems = [...forgotten.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([conceptId]) => itemOf(conceptId, bank, skillNames))
    .filter((x): x is DiagnosisItem => x !== null)
    .slice(0, MAX_ITEMS);

  // Slow, relative to this learner's own correct pace.
  const correctPace = median(recent.filter((a) => a.correct).map((a) => a.responseTimeMs));
  const byConcept = new Map<
    string,
    { answers: number; correct: number; times: number[] }
  >();
  for (const a of recent) {
    const row = byConcept.get(a.conceptId) ?? { answers: 0, correct: 0, times: [] };
    row.answers += 1;
    if (a.correct) {
      row.correct += 1;
      row.times.push(a.responseTimeMs);
    }
    byConcept.set(a.conceptId, row);
  }

  const slowBySkill = new Map<
    string,
    { times: number[]; answers: number; correct: number; items: number }
  >();
  const slowThreshold = Math.max(MIN_SLOW_MS, (correctPace ?? 0) * SLOW_FACTOR);
  for (const [conceptId, row] of byConcept) {
    if (row.times.length < MIN_SLOW_ANSWERS) continue;
    const accuracy = percent(row.correct, row.answers) ?? 0;
    const pace = median(row.times);
    if (pace === null || pace < slowThreshold || accuracy < MIN_SLOW_ACCURACY) continue;
    const b = bank.get(conceptId);
    if (!b) continue;
    const topic = slowBySkill.get(b.skillId) ?? { times: [], answers: 0, correct: 0, items: 0 };
    topic.times.push(...row.times);
    topic.answers += row.answers;
    topic.correct += row.correct;
    topic.items += 1;
    slowBySkill.set(b.skillId, topic);
  }

  const slowTopics = [...slowBySkill.entries()]
    .map(([skillId, row]) => ({
      skillId,
      name: skillNames.get(skillId) ?? skillId,
      count: row.items,
      medianMs: median(row.times) ?? 0,
      accuracy: percent(row.correct, row.answers) ?? 0,
    }))
    .sort((a, b) => b.count - a.count || b.medianMs - a.medianMs)
    .slice(0, MAX_SLOW_TOPICS);

  const slowCount = slowBySkill.size;

  return {
    windowDays: DIAGNOSIS_WINDOW_DAYS,
    status:
      attempts.length === 0 ? 'new' : recent.length < MIN_RECENT_ANSWERS ? 'too_early' : 'ready',
    recent: recentStats,
    previous: previousStats,
    delta: {
      accuracy:
        recentStats.accuracy !== null && previousStats.accuracy !== null
          ? recentStats.accuracy - previousStats.accuracy
          : null,
      medianMs:
        recentStats.medianMs !== null && previousStats.medianMs !== null
          ? recentStats.medianMs - previousStats.medianMs
          : null,
    },
    misses: recent.filter((a) => !a.correct).length,
    causes: {
      confusion: { count: confusion, pairs: pairList },
      forgotten: {
        count: [...forgotten.values()].reduce((n, x) => n + x, 0),
        items: forgottenItems,
      },
      careless: { count: careless },
      unlearned: { count: unlearned },
    },
    slow: { count: slowCount, topics: slowTopics },
  };
}

/** GET /dashboard/accuracy */
export async function getAccuracyDiagnosis(
  userId: string,
  now: Date = new Date(),
): Promise<AccuracyDiagnosisResponse> {
  const [qs, skillDocs, attemptDocs] = await Promise.all([
    questionsRepo.all(),
    skillsRepo.all(),
    attemptsRepo.listForUser(userId),
  ]);

  const bank = new Map<string, DiagnosisBankEntry>();
  for (const [conceptId, b] of bankLabels(qs)) {
    bank.set(conceptId, { label: b.label, display: b.display, skillId: b.skillId });
  }
  // Every accepted answer in the bank, so a wrong option can be traced to the
  // item it belongs to: the heart of the look-alike diagnosis.
  const answerIndex = new Map<string, string>();
  for (const q of qs) {
    const key = normalizeAnswer(q.answer);
    if (key && !answerIndex.has(key)) answerIndex.set(key, q.conceptId);
  }

  return buildAccuracyDiagnosis({
    attempts: attemptDocs,
    bank,
    answerIndex,
    skillNames: new Map(skillDocs.map((s) => [s._id, s.name])),
    now,
  });
}
