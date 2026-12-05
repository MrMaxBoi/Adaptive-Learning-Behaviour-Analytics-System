import type {
  AccuracyDiagnosisResponse,
  ConfusionPair,
  DailyAccuracy,
  ItemFinding,
  SessionContext,
} from '@fyp/shared';
import {
  attempts as attemptsRepo,
  questions as questionsRepo,
  sessions as sessionsRepo,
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
 *
 * Every cause carries the items behind it, not just a count, so the page can
 * open any number down to the answers that produced it.
 */
const DAY_MS = 86_400_000;
export const DIAGNOSIS_WINDOW_DAYS = 7;
const DAILY_DAYS = 14;
const MIN_RECENT_ANSWERS = 10;
const CARELESS_MS = 1500;
const SLOW_FACTOR = 1.6;
const MIN_SLOW_MS = 2000;
const MIN_SLOW_ANSWERS = 2;
const MIN_SLOW_ACCURACY = 70;

/** The same thresholds the verdicts use for "watch" and "act". */
export const ACCURACY_BANDS = { onTrackAt: 70, watchAt: 50 } as const;

export interface DiagnosisAttempt {
  conceptId: string;
  /** The session the answer came from, for "which lesson was this?". */
  sessionId: string;
  skillId: string;
  selected: string;
  correct: boolean;
  responseTimeMs: number;
  /** SM-2 quality: 5 = fast, 4 = normal, 3 = slow, 1 = wrong. */
  quality: number;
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
  /** Session id -> its focus skill (null = an "All topics" session). */
  sessions: Map<string, { focusSkillId: string | null }>;
  now: Date;
}

interface ConceptStat {
  attempts: number;
  correct: number;
  times: number[];
  correctTimes: number[];
  lastAt: number;
  lastSessionId: string | null;
  lastCorrectAt: number | null;
}

interface WrongBucket {
  count: number;
  times: number[];
  lastAt: number;
  lastSessionId: string;
  /** The last correct answer before the first miss in this bucket. */
  lastCorrectAt: number | null;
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

function localDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function itemOf(
  conceptId: string,
  bank: Map<string, DiagnosisBankEntry>,
  skillNames: Map<string, string>,
) {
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

function statMap(attempts: DiagnosisAttempt[]): Map<string, ConceptStat> {
  const map = new Map<string, ConceptStat>();
  for (const a of attempts) {
    const at = a.answeredAt.getTime();
    const row =
      map.get(a.conceptId) ??
      ({
        attempts: 0,
        correct: 0,
        times: [],
        correctTimes: [],
        lastAt: 0,
        lastSessionId: null,
        lastCorrectAt: null,
      } satisfies ConceptStat);
    row.attempts += 1;
    row.times.push(a.responseTimeMs);
    row.lastAt = Math.max(row.lastAt, at);
    row.lastSessionId = a.sessionId;
    if (a.correct) {
      row.correct += 1;
      row.correctTimes.push(a.responseTimeMs);
      row.lastCorrectAt = Math.max(row.lastCorrectAt ?? 0, at);
    }
    map.set(a.conceptId, row);
  }
  return map;
}

function statsOf(attempts: DiagnosisAttempt[]) {
  const correct = attempts.filter((a) => a.correct).length;
  return {
    answers: attempts.length,
    correct,
    accuracy: percent(correct, attempts.length),
    medianMs: median(attempts.map((a) => a.responseTimeMs)),
  };
}

export function buildAccuracyDiagnosis(input: DiagnosisInput): AccuracyDiagnosisResponse {
  const { attempts, bank, answerIndex, skillNames, sessions, now } = input;
  const since = now.getTime() - DIAGNOSIS_WINDOW_DAYS * DAY_MS;
  const previousSince = since - DIAGNOSIS_WINDOW_DAYS * DAY_MS;

  const recent = attempts.filter((a) => a.answeredAt.getTime() >= since);
  const previous = attempts.filter(
    (a) => a.answeredAt.getTime() >= previousSince && a.answeredAt.getTime() < since,
  );
  const recentStats = statsOf(recent);
  const previousStats = statsOf(previous);
  const windowStats = statMap(recent);
  const previousWindowStats = statMap(previous);
  /** Previous-window misses per cause, so the page can show movement. */
  const prevCounts = { confusion: 0, careless: 0, forgotten: 0, unlearned: 0 };

  const pairMap = new Map<
    string,
    {
      expected: string;
      chosen: string;
      count: number;
      times: number[];
      lastAt: number;
      lastSessionId: string;
    }
  >();
  const buckets = {
    forgotten: new Map<string, WrongBucket>(),
    careless: new Map<string, WrongBucket>(),
    unlearned: new Map<string, WrongBucket>(),
  };
  const lastRightAt = new Map<string, number>();
  /** Concepts with a correct answer strictly before the attempt being read. */
  const wasRight = new Set<string>();

  for (const a of attempts) {
    const at = a.answeredAt.getTime();
    const inRecent = at >= since;
    const inPrevious = at >= previousSince && at < since;
    if ((inRecent || inPrevious) && !a.correct) {
      const chosen = answerIndex.get(normalizeAnswer(a.selected));
      const cause: keyof typeof prevCounts =
        chosen && chosen !== a.conceptId
          ? 'confusion'
          : a.responseTimeMs <= CARELESS_MS
            ? 'careless'
            : wasRight.has(a.conceptId)
              ? 'forgotten'
              : 'unlearned';

      if (inPrevious) {
        prevCounts[cause] += 1;
      } else if (cause === 'confusion') {
        if (chosen && chosen !== a.conceptId) {
          const key = `${a.conceptId}>${chosen}`;
          const row =
            pairMap.get(key) ?? {
              expected: a.conceptId,
              chosen,
              count: 0,
              times: [],
              lastAt: 0,
              lastSessionId: a.sessionId,
            };
          row.count += 1;
          row.times.push(a.responseTimeMs);
          row.lastAt = Math.max(row.lastAt, at);
          row.lastSessionId = a.sessionId;
          pairMap.set(key, row);
        }
      } else if (cause === 'careless') {
        addWrong(buckets.careless, a.conceptId, a.responseTimeMs, at, null, a.sessionId);
      } else if (cause === 'forgotten') {
        addWrong(
          buckets.forgotten,
          a.conceptId,
          a.responseTimeMs,
          at,
          lastRightAt.get(a.conceptId) ?? null,
          a.sessionId,
        );
      } else {
        addWrong(buckets.unlearned, a.conceptId, a.responseTimeMs, at, null, a.sessionId);
      }
    }
    if (a.correct) {
      wasRight.add(a.conceptId);
      lastRightAt.set(a.conceptId, at);
    }
  }

  /** The session an answer came from: mixed, or the focused topic's name. */
  const contextOf = (sessionId: string | null): SessionContext | null => {
    if (!sessionId) return null;
    const s = sessions.get(sessionId);
    if (!s) return null;
    return s.focusSkillId
      ? { mode: 'focused', skillName: skillNames.get(s.focusSkillId) ?? s.focusSkillId }
      : { mode: 'mixed', skillName: null };
  };

  const finding = (
    conceptId: string,
    count: number,
    times: number[],
    lastAt: number,
    lastCorrectAt: number | null,
    lastSessionId: string | null,
  ): ItemFinding | null => {
    const id = itemOf(conceptId, bank, skillNames);
    if (!id) return null;
    const w = windowStats.get(conceptId);
    return {
      ...id,
      count,
      attempts: w?.attempts ?? 0,
      correct: w?.correct ?? 0,
      accuracy: w ? percent(w.correct, w.attempts) : null,
      medianMs: median(times),
      lastAt: new Date(lastAt).toISOString(),
      lastSession: contextOf(lastSessionId),
      lastCorrectAt: lastCorrectAt === null ? null : new Date(lastCorrectAt).toISOString(),
    };
  };

  const bucketFindings = (bucket: Map<string, WrongBucket>): ItemFinding[] =>
    [...bucket.entries()]
      .map(([conceptId, row]) =>
        finding(conceptId, row.count, row.times, row.lastAt, row.lastCorrectAt, row.lastSessionId),
      )
      .filter((x): x is ItemFinding => x !== null)
      .sort((a, b) => b.count - a.count || Date.parse(b.lastAt) - Date.parse(a.lastAt));

  const pairs: ConfusionPair[] = [...pairMap.values()]
    .map((p) => {
      const expected = itemOf(p.expected, bank, skillNames);
      const chosen = itemOf(p.chosen, bank, skillNames);
      return expected && chosen
        ? {
            expected,
            chosen,
            count: p.count,
            lastAt: new Date(p.lastAt).toISOString(),
            medianMs: median(p.times),
            lastSession: contextOf(p.lastSessionId),
          }
        : null;
    })
    .filter((p): p is ConfusionPair => p !== null)
    .sort((a, b) => b.count - a.count || Date.parse(b.lastAt) - Date.parse(a.lastAt));

  // Slow, relative to this learner's own correct pace.
  const correctPace = median(recent.filter((a) => a.correct).map((a) => a.responseTimeMs));
  const slowThreshold = Math.max(MIN_SLOW_MS, (correctPace ?? 0) * SLOW_FACTOR);
  const slowItems: ItemFinding[] = [];
  for (const [conceptId, row] of windowStats) {
    if (row.correctTimes.length < MIN_SLOW_ANSWERS) continue;
    const accuracy = percent(row.correct, row.attempts) ?? 0;
    const pace = median(row.correctTimes);
    if (pace === null || pace < slowThreshold || accuracy < MIN_SLOW_ACCURACY) continue;
    const f = finding(
      conceptId,
      1,
      row.correctTimes,
      row.lastAt,
      row.lastCorrectAt,
      row.lastSessionId,
    );
    if (f) slowItems.push(f);
  }
  slowItems.sort((a, b) => (b.medianMs ?? 0) - (a.medianMs ?? 0));

  // The previous window's slow items, on its own pace, for the row's movement.
  const prevCorrectPace = median(
    previous.filter((a) => a.correct).map((a) => a.responseTimeMs),
  );
  const prevSlowThreshold = Math.max(MIN_SLOW_MS, (prevCorrectPace ?? 0) * SLOW_FACTOR);
  let previousSlow = 0;
  for (const row of previousWindowStats.values()) {
    if (row.correctTimes.length < MIN_SLOW_ANSWERS) continue;
    const accuracy = percent(row.correct, row.attempts) ?? 0;
    const pace = median(row.correctTimes);
    if (pace !== null && pace >= prevSlowThreshold && accuracy >= MIN_SLOW_ACCURACY) {
      previousSlow += 1;
    }
  }

  // The hero line: the last 14 local days that had answers.
  const dailyStart = new Date(now);
  dailyStart.setHours(0, 0, 0, 0);
  dailyStart.setDate(dailyStart.getDate() - (DAILY_DAYS - 1));
  const byDay = new Map<string, { answered: number; correct: number }>();
  for (const a of attempts) {
    if (a.answeredAt.getTime() < dailyStart.getTime()) continue;
    const key = localDayKey(a.answeredAt);
    const row = byDay.get(key) ?? { answered: 0, correct: 0 };
    row.answered += 1;
    if (a.correct) row.correct += 1;
    byDay.set(key, row);
  }
  const daily: DailyAccuracy[] = [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({
      date,
      answered: v.answered,
      correct: v.correct,
      accuracy: percent(v.correct, v.answered) ?? 0,
    }));

  const allCorrect = attempts.filter((a) => a.correct).length;
  // Quality 5 is the per-format "fast" grade the answer was stored with, so
  // this never has to guess a single threshold for typing vs multiple choice.
  const quickCorrect = recent.filter((a) => a.correct && a.quality === 5).length;
  const quickShare = recentStats.correct
    ? Math.round((quickCorrect / recentStats.correct) * 100)
    : null;

  const status =
    attempts.length === 0 ? 'new' : recent.length < MIN_RECENT_ANSWERS ? 'too_early' : 'ready';
  // The band only means something once the window has a sample behind it.
  const band =
    status !== 'ready' || recentStats.accuracy === null
      ? null
      : recentStats.accuracy >= ACCURACY_BANDS.onTrackAt
        ? 'on_track'
        : recentStats.accuracy >= ACCURACY_BANDS.watchAt
          ? 'watch'
          : 'needs_work';

  return {
    windowDays: DIAGNOSIS_WINDOW_DAYS,
    status,
    band,
    rules: { onTrackAt: ACCURACY_BANDS.onTrackAt, watchAt: ACCURACY_BANDS.watchAt },
    recent: { ...recentStats, quickShare },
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
    allTime: {
      answers: attempts.length,
      correct: allCorrect,
      accuracy: percent(allCorrect, attempts.length),
    },
    daily,
    misses: recent.filter((a) => !a.correct).length,
    causes: {
      confusion: {
        count: pairs.reduce((n, p) => n + p.count, 0),
        previousCount: prevCounts.confusion,
        pairs,
      },
      forgotten: {
        count: sumCounts(buckets.forgotten),
        previousCount: prevCounts.forgotten,
        items: bucketFindings(buckets.forgotten),
      },
      careless: {
        count: sumCounts(buckets.careless),
        previousCount: prevCounts.careless,
        items: bucketFindings(buckets.careless),
      },
      unlearned: {
        count: sumCounts(buckets.unlearned),
        previousCount: prevCounts.unlearned,
        items: bucketFindings(buckets.unlearned),
      },
    },
    slow: { count: slowItems.length, previousCount: previousSlow, items: slowItems },
  };
}

function addWrong(
  bucket: Map<string, WrongBucket>,
  conceptId: string,
  ms: number,
  at: number,
  lastCorrectAt: number | null,
  sessionId: string,
): void {
  const row =
    bucket.get(conceptId) ??
    ({ count: 0, times: [], lastAt: 0, lastSessionId: sessionId, lastCorrectAt } satisfies WrongBucket);
  row.count += 1;
  row.times.push(ms);
  row.lastAt = Math.max(row.lastAt, at);
  row.lastSessionId = sessionId;
  if (lastCorrectAt !== null) row.lastCorrectAt = lastCorrectAt;
  bucket.set(conceptId, row);
}

function sumCounts(bucket: Map<string, WrongBucket>): number {
  let n = 0;
  for (const row of bucket.values()) n += row.count;
  return n;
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
  const attempts = attemptDocs.map((a) => ({ ...a, sessionId: String(a.sessionId) }));
  // One query for the sessions behind the answers, so the page can say whether
  // a miss came from an "All topics" session or a focused topic.
  const sessionIds = [...new Set(attempts.map((a) => a.sessionId))];
  const sessionDocs = sessionIds.length ? await sessionsRepo.byIds(sessionIds) : [];
  const sessions = new Map(
    sessionDocs.map((s) => [
      String(s._id),
      { focusSkillId: s.focusSkillId ? String(s.focusSkillId) : null },
    ]),
  );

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
    attempts,
    bank,
    answerIndex,
    skillNames: new Map(skillDocs.map((s) => [s._id, s.name])),
    sessions,
    now,
  });
}
