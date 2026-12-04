import type {
  DashboardSummaryResponse,
  ItemDetail,
  ItemsResponse,
  NextUpResponse,
  NextUpItem,
  MasteryBar,
  ProjectionResponse,
  SeriesPoint,
  SkillStatus,
  WeakConcept,
} from '@fyp/shared';
import { DEFAULT_SESSION_SIZE, RETENTION_FADING } from '@fyp/shared';
import { masteryStatus, retention, retentionBand } from '../engine/index.js';
import {
  attempts as attemptsRepo,
  coverage as coverageRepo,
  memories as memoriesRepo,
  questions as questionsRepo,
  sessions as sessionsRepo,
  skills as skillsRepo,
} from '../repositories/index.js';
import {
  accuracySentence,
  masteryOverTimeSentence,
  historySentence,
  masterySentence,
  nextUpSentence,
  projectionSentence,
  reasonText,
  responseTimeSentence,
  retentionTrendSentence,
  revisionSentence,
  weakConceptSentence,
} from './insight.service.js';
import { bankLabels } from './memory.service.js';

/**
 * Dashboard read model (SPEC.md §7, FR-50..52). Reads stored records through
 * the repositories, computes the 7 proposal metrics + the review list, and
 * pairs each with a plain-language sentence from the insight service. The
 * engine's pure retention/mastery functions are reused for the derived values;
 * nothing here persists anything (NFR-02: single-pass reads, in-memory
 * aggregation).
 */

const DAY_MS = 86_400_000;

/** Map a date to a YYYY-MM-DD key in UTC (stable across the series). */
function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Build a representative human label per concept from its questions. */
async function conceptLabels(): Promise<Map<string, string>> {
  return (await conceptInfo()).labels;
}

/** Concept -> label and concept -> owning skill, from one read of the bank. */
async function conceptInfo(): Promise<{ labels: Map<string, string>; skills: Map<string, string> }> {
  const qs = await questionsRepo.all();
  const labels = new Map<string, string>();
  const skills = new Map<string, string>();
  for (const q of qs) {
    if (!skills.has(q.conceptId)) skills.set(q.conceptId, q.skillId);
    if (!labels.has(q.conceptId)) {
      // Prefer the answer as the concept's "thing" (e.g. "a", "one"); fall
      // back to the prompt. Keeps labels learner-safe and short.
      labels.set(q.conceptId, q.answer || q.prompt);
    }
  }
  return { labels, skills };
}

export async function getSummary(userId: string, now = new Date()): Promise<DashboardSummaryResponse> {
  const nowMs = now.getTime();
  const [attemptDocs, covDocs, memDocs, skillDocs, sessionDocs, info] = await Promise.all([
    attemptsRepo.listForUser(userId),
    coverageRepo.forUser(userId),
    memoriesRepo.forUser(userId),
    skillsRepo.all(),
    sessionsRepo.listForUser(userId, 50),
    conceptInfo(),
  ]);
  const { labels, skills: conceptSkill } = info;

  // ---- Overall accuracy (number + 14-day line) -------------------------
  const totalCorrect = attemptDocs.filter((a) => a.correct).length;
  const accuracyPercent = attemptDocs.length ? (totalCorrect / attemptDocs.length) * 100 : 0;
  const accTrend = dailyAccuracy(attemptDocs, nowMs, 14);
  const accDirection = seriesDirection(accTrend);

  // ---- Topic mastery (bar per skill, coloured by status) ---------------
  const covBySkill = new Map(covDocs.map((c) => [c.skillId, c]));
  const statusCounts: Record<SkillStatus, number> = {
    not_started: 0,
    weak: 0,
    developing: 0,
    mastered: 0,
  };
  const masteryBars: MasteryBar[] = skillDocs.map((s) => {
    const cov = covBySkill.get(s._id);
    const attempts = cov?.attempts ?? 0;
    const status: SkillStatus =
      cov && attempts > 0 ? masteryStatus(cov.pMastery, attempts) : 'not_started';
    statusCounts[status] += 1;
    return {
      skillId: s._id,
      skillName: s.name,
      status,
      percent: cov ? Math.round(cov.pMastery * 100) : 0,
    };
  });

  // ---- Retention trend (mean retention per day) ------------------------
  const retTrend = retentionByDay(memDocs, nowMs, 14, attemptDocs[0]?.answeredAt.getTime() ?? null);
  const retDirection = seriesDirection(retTrend);

  // ---- Weak concepts (lowest retention first) --------------------------
  const scored = memDocs
    .map((m) => ({
      conceptId: m.conceptId,
      r: retention(m.intervalDays, m.lastReviewedAt ? m.lastReviewedAt.getTime() : null, nowMs),
    }))
    .filter((x) => x.r > 0)
    .sort((a, b) => a.r - b.r);
  const weakConcepts: WeakConcept[] = scored
    .filter((x) => x.r < 0.8)
    .slice(0, 10)
    .map((x) => ({
      conceptId: x.conceptId,
      skillId: conceptSkill.get(x.conceptId) ?? null,
      label: labels.get(x.conceptId) ?? x.conceptId,
      band: retentionBand(x.r),
    }));
  const weakest = weakConcepts[0] ?? null;

  // ---- Response time (median per session) ------------------------------
  const rtSeries = medianResponsePerSession(sessionDocs, attemptDocs);
  const rtDirection = responseDirection(rtSeries);

  // ---- Revision progress (due today / done today / overdue) ------------
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayStartMs = todayStart.getTime();
  const todayEndMs = todayStartMs + DAY_MS;
  let dueToday = 0;
  let overdue = 0;
  for (const m of memDocs) {
    if (!m.dueAt) continue;
    const due = m.dueAt.getTime();
    if (due < todayStartMs) overdue += 1;
    else if (due < todayEndMs) dueToday += 1;
  }
  const doneToday = attemptDocs.filter((a) => a.answeredAt.getTime() >= todayStartMs).length;

  // ---- Learning history (finished sessions) ----------------------------
  const finished = sessionDocs.filter((s) => s.endedAt);
  const history = finished.map((s) => {
    const answered = s.summary?.answered ?? 0;
    const correct = s.summary?.correct ?? 0;
    return {
      sessionId: String(s._id),
      startedAt: s.startedAt.toISOString(),
      strategy: s.strategy,
      focusSkillId: (s as { focusSkillId?: string | null }).focusSkillId ?? null,
      answered,
      accuracy: answered ? Math.round((correct / answered) * 100) : 0,
    };
  });

  const highlights = buildHighlights(attemptDocs, now);
  const masteryLines = buildMasteryOverTime(
    covDocs as Array<{ skillId: string; history?: Array<{ at: Date; pMastery: number }> }>,
    new Map(skillDocs.map((s) => [s._id, s.name])),
    now,
  );

  return {
    highlights,
    masteryOverTime: {
      sentence: masteryOverTimeSentence(masteryLines),
      data: masteryLines,
    },
    overallAccuracy: {
      sentence: accuracySentence(accuracyPercent, accDirection),
      data: { percent: Math.round(accuracyPercent), trend: accTrend },
    },
    topicMastery: {
      sentence: masterySentence(statusCounts),
      data: masteryBars,
    },
    retentionTrend: {
      sentence: retentionTrendSentence(retDirection, retTrend.length > 1),
      data: retTrend,
    },
    weakConcepts: {
      sentence: weakConceptSentence(weakest ? weakest.label : null),
      data: weakConcepts,
    },
    responseTime: {
      sentence: responseTimeSentence(rtDirection, rtSeries.length > 1),
      data: rtSeries,
    },
    revisionProgress: {
      sentence: revisionSentence(dueToday, doneToday, overdue),
      data: { dueToday, doneToday, overdue },
    },
    learningHistory: {
      sentence: historySentence(finished.length),
      data: history,
    },
  };
}

export async function getNextUp(userId: string, now = new Date()): Promise<NextUpResponse> {
  const nowMs = now.getTime();
  const [memDocs, covDocs, skillDocs, labels] = await Promise.all([
    memoriesRepo.forUser(userId),
    coverageRepo.forUser(userId),
    skillsRepo.all(),
    conceptLabels(),
  ]);

  const items: NextUpItem[] = [];

  // Due reviews first, lowest retention first (matches the adaptive pool order).
  const due = memDocs
    .filter((m) => m.dueAt && m.dueAt.getTime() <= nowMs)
    .map((m) => ({
      conceptId: m.conceptId,
      r: retention(m.intervalDays, m.lastReviewedAt ? m.lastReviewedAt.getTime() : null, nowMs),
    }))
    .sort((a, b) => a.r - b.r)
    .slice(0, DEFAULT_SESSION_SIZE);
  for (const d of due) {
    const label = labels.get(d.conceptId) ?? d.conceptId;
    items.push({ conceptId: d.conceptId, label, reason: 'due_review', reasonText: reasonText('due_review', label) });
  }

  // Then weak skills, naming the skill as the "concept" label.
  if (items.length < DEFAULT_SESSION_SIZE) {
    const skillName = new Map(skillDocs.map((s) => [s._id, s.name]));
    const weak = covDocs
      .filter((c) => c.attempts > 0 && masteryStatus(c.pMastery, c.attempts) === 'weak')
      .sort((a, b) => a.pMastery - b.pMastery);
    for (const w of weak) {
      if (items.length >= DEFAULT_SESSION_SIZE) break;
      const label = skillName.get(w.skillId) ?? w.skillId;
      items.push({ conceptId: w.skillId, label, reason: 'weak_skill', reasonText: reasonText('weak_skill', label) });
    }
  }

  return { sentence: nextUpSentence(items.length), items };
}

/** Day offsets the projection is sampled at (FR-53). */
const PROJECTION_DAYS = [0, 1, 3, 7, 14];
const PROJECTION_HORIZON = 14;

/**
 * FR-53 retention projection: for the learner's weakest concepts, recall now
 * and 1/3/7/14 days ahead if they don't review, plus the day it crosses the
 * "forgotten" line (RETENTION_FADING). Reuses the engine's pure
 * `retention`, so the chart matches what the scheduler believes.
 */
export async function getProjection(
  userId: string,
  now = new Date(),
  limit = 5,
): Promise<ProjectionResponse> {
  const nowMs = now.getTime();
  const [memDocs, { labels, skills: conceptSkill }] = await Promise.all([
    memoriesRepo.forUser(userId),
    conceptInfo(),
  ]);
  const weakest = memDocs
    .filter((m) => m.lastReviewedAt)
    .map((m) => ({
      m,
      r: retention(m.intervalDays, m.lastReviewedAt!.getTime(), nowMs),
    }))
    .sort((a, b) => a.r - b.r)
    .slice(0, limit);

  const concepts = weakest.map(({ m }) => {
    const last = m.lastReviewedAt!.getTime();
    const at = (d: number) => retention(m.intervalDays, last, nowMs + d * DAY_MS);
    let forgetInDays: number | null = null;
    for (let d = 0; d <= PROJECTION_HORIZON; d++) {
      if (at(d) < RETENTION_FADING) {
        forgetInDays = d;
        break;
      }
    }
    return {
      conceptId: m.conceptId,
      skillId: conceptSkill.get(m.conceptId) ?? null,
      label: labels.get(m.conceptId) ?? m.conceptId,
      points: PROJECTION_DAYS.map((d) => Math.round(at(d) * 100)),
      forgetInDays,
    };
  });

  // Headline: the soonest item that isn't already forgotten today.
  const soonest = concepts
    .filter((c) => c.forgetInDays !== null && c.forgetInDays > 0)
    .sort((a, b) => a.forgetInDays! - b.forgetInDays!)[0];
  const alreadyFading = concepts.filter((c) => c.forgetInDays === 0).length;
  let sentence: string;
  if (!concepts.length) sentence = 'Practise a few questions and this will show what you might forget next.';
  else if (soonest) sentence = projectionSentence(soonest.label, soonest.forgetInDays!);
  else if (alreadyFading)
    sentence = `${alreadyFading} of these ${alreadyFading === 1 ? 'is' : 'are'} already slipping. A quick review brings ${alreadyFading === 1 ? 'it' : 'them'} back.`;
  else sentence = 'Your weakest items should stay with you for at least two weeks.';

  return { sentence, days: PROJECTION_DAYS, concepts };
}

/* ------------------------------ helpers ------------------------------ */

/**
 * Per-item rows (pure). Recall uses the engine's `retention`, so the numbers
 * match what the scheduler believes; attempt stats come from stored answers.
 */
export function buildItems(
  bank: Array<{ conceptId: string; skillId: string; label: string; display?: string | null }>,
  skillNames: Map<string, string>,
  mems: Array<{ conceptId: string; intervalDays: number; lastReviewedAt?: Date | null; dueAt?: Date | null }>,
  attempts: Array<{ conceptId: string; correct: boolean; responseTimeMs: number; answeredAt: Date }>,
  now: Date,
): ItemDetail[] {
  const nowMs = now.getTime();
  const memBy = new Map(mems.map((m) => [m.conceptId, m]));
  const stats = new Map<string, { n: number; c: number; rts: number[]; last: number; first: number }>();
  for (const a of attempts) {
    const s = stats.get(a.conceptId) ?? { n: 0, c: 0, rts: [], last: 0, first: Infinity };
    s.n += 1;
    if (a.correct) s.c += 1;
    s.rts.push(a.responseTimeMs);
    s.last = Math.max(s.last, a.answeredAt.getTime());
    s.first = Math.min(s.first, a.answeredAt.getTime());
    stats.set(a.conceptId, s);
  }
  return bank.map((b) => {
    const m = memBy.get(b.conceptId);
    const s = stats.get(b.conceptId);
    const last = m?.lastReviewedAt ? m.lastReviewedAt.getTime() : null;
    const r = m && last !== null ? retention(m.intervalDays, last, nowMs) : null;
    const lastSeen = last ?? (s?.last || null);
    let fadesInDays: number | null = null;
    if (m && last !== null) {
      for (let d = 0; d <= 14; d++) {
        if (retention(m.intervalDays, last, nowMs + d * DAY_MS) < RETENTION_FADING) {
          fadesInDays = d;
          break;
        }
      }
    }
    return {
      conceptId: b.conceptId,
      label: b.label,
      display: b.display ?? null,
      skillId: b.skillId,
      skillName: skillNames.get(b.skillId) ?? b.skillId,
      seen: Boolean(s?.n || last),
      recall: r === null ? null : Math.round(r * 100),
      band: r === null ? null : retentionBand(r),
      lastSeenAt: lastSeen ? new Date(lastSeen).toISOString() : null,
      firstSeenAt: s && Number.isFinite(s.first) ? new Date(s.first).toISOString() : null,
      fadesInDays,
      dueInDays: m?.dueAt ? Math.floor((m.dueAt.getTime() - nowMs) / DAY_MS) : null,
      attempts: s?.n ?? 0,
      correct: s?.c ?? 0,
      accuracy: s?.n ? Math.round((s.c / s.n) * 100) : null,
      medianResponseMs: s?.rts.length ? Math.round(median(s.rts)) : null,
    };
  });
}

/** GET /dashboard/items: every concept in the bank with the learner's stats. */
export async function getItems(userId: string, now = new Date()): Promise<ItemsResponse> {
  const [qs, skillDocs, memDocs, attemptDocs] = await Promise.all([
    questionsRepo.all(),
    skillsRepo.all(),
    memoriesRepo.forUser(userId),
    attemptsRepo.listForUser(userId),
  ]);
  const order = new Map(skillDocs.map((s, i) => [s._id, i]));
  // `bankLabels` gives both the short label and the Japanese display for every
  // concept, so the topic page can show ちち + "father" rather than one of them.
  const bank = [...bankLabels(qs).entries()].map(([conceptId, b]) => ({
    conceptId,
    skillId: b.skillId,
    label: b.label,
    display: b.display,
  }));
  const rows = bank.sort(
    (a, b) => (order.get(a.skillId) ?? 99) - (order.get(b.skillId) ?? 99),
  );
  return {
    items: buildItems(rows, new Map(skillDocs.map((s) => [s._id, s.name])), memDocs, attemptDocs, now),
  };
}

/** Local-time YYYY-MM-DD, so streaks and the calendar follow the learner's day. */
function localDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Headline numbers for the "Today" tier: day streak, this week vs last week
 * (questions and accuracy), and a 56-day activity calendar. A streak still
 * counts if today has no answers yet but yesterday does.
 */
export function buildHighlights(
  attempts: Array<{ correct: boolean; answeredAt: Date }>,
  now: Date,
): DashboardSummaryResponse['highlights'] {
  const perDay = new Map<string, number>();
  for (const a of attempts) {
    const k = localDayKey(a.answeredAt);
    perDay.set(k, (perDay.get(k) ?? 0) + 1);
  }

  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const dayAt = (offset: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() - offset);
    return d;
  };

  let streakDays = 0;
  let offset = perDay.has(localDayKey(today)) ? 0 : 1;
  while (perDay.has(localDayKey(dayAt(offset)))) {
    streakDays += 1;
    offset += 1;
  }

  const weekStart = dayAt(6).getTime();
  const lastWeekStart = dayAt(13).getTime();
  let tw = 0, twc = 0, lw = 0, lwc = 0;
  for (const a of attempts) {
    const t = a.answeredAt.getTime();
    if (t >= weekStart) {
      tw += 1;
      if (a.correct) twc += 1;
    } else if (t >= lastWeekStart) {
      lw += 1;
      if (a.correct) lwc += 1;
    }
  }

  const activity: SeriesPoint[] = [];
  for (let d = 55; d >= 0; d--) {
    const k = localDayKey(dayAt(d));
    activity.push({ date: k, value: perDay.get(k) ?? 0 });
  }

  return {
    streakDays,
    questionsThisWeek: tw,
    questionsLastWeek: lw,
    accuracyThisWeek: tw ? Math.round((twc / tw) * 100) : null,
    accuracyLastWeek: lw ? Math.round((lwc / lw) * 100) : null,
    activity,
  };
}


function dailyAccuracy(
  attempts: Array<{ correct: boolean; answeredAt: Date }>,
  nowMs: number,
  days: number,
): SeriesPoint[] {
  const start = nowMs - (days - 1) * DAY_MS;
  const buckets = new Map<string, { c: number; n: number }>();
  for (const a of attempts) {
    const t = a.answeredAt.getTime();
    if (t < start) continue;
    const k = dayKey(a.answeredAt);
    const b = buckets.get(k) ?? { c: 0, n: 0 };
    b.n += 1;
    if (a.correct) b.c += 1;
    buckets.set(k, b);
  }
  return [...buckets.entries()]
    .sort((x, y) => x[0].localeCompare(y[0]))
    .map(([date, b]) => ({ date, value: Math.round((b.c / b.n) * 100) }));
}

function retentionByDay(
  mems: Array<{ intervalDays: number; lastReviewedAt?: Date | null }>,
  nowMs: number,
  days: number,
  firstActiveMs: number | null = null,
): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  if (firstActiveMs === null) return out;
  const firstDay = dayKey(new Date(firstActiveMs));
  for (let d = days - 1; d >= 0; d--) {
    const atMs = nowMs - d * DAY_MS;
    // No points before the learner started.
    if (dayKey(new Date(atMs)) < firstDay) continue;
    // Only items already reviewed by that day count towards it.
    const vals = mems
      .filter((m) => m.lastReviewedAt && m.lastReviewedAt.getTime() <= atMs)
      .map((m) => retention(m.intervalDays, m.lastReviewedAt!.getTime(), atMs))
      .filter((r) => r > 0);
    if (!vals.length) continue;
    const mean = vals.reduce((s, r) => s + r, 0) / vals.length;
    out.push({ date: dayKey(new Date(atMs)), value: Math.round(mean * 100) });
  }
  return out;
}

/**
 * Median response time per day (one point per day, so the chart's axis never
 * repeats a date when there were several sessions in one day).
 */
function medianResponsePerSession(
  sessions: Array<{ _id: unknown; startedAt: Date }>,
  attempts: Array<{ sessionId: unknown; responseTimeMs: number }>,
): SeriesPoint[] {
  const day = new Map(sessions.map((s) => [String(s._id), dayKey(s.startedAt)]));
  const byDay = new Map<string, number[]>();
  for (const a of attempts) {
    const k = day.get(String(a.sessionId));
    if (!k) continue;
    const arr = byDay.get(k) ?? [];
    arr.push(a.responseTimeMs);
    byDay.set(k, arr);
  }
  return [...byDay.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, arr]) => ({ date, value: Math.round(median(arr)) }));
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/**
 * Mastery over time (pure): for each topic, the last stored mastery value on
 * each UTC day within the window, as a percentage. Topics with no history in
 * the window are left out; the rest are ordered by most recent practice.
 */
export function buildMasteryOverTime(
  coverage: Array<{ skillId: string; history?: Array<{ at: Date; pMastery: number }> }>,
  skillNames: Map<string, string>,
  now: Date,
  days = 28,
): Array<{ skillId: string; skillName: string; points: SeriesPoint[] }> {
  const from = now.getTime() - days * DAY_MS;
  const lines: Array<{ skillId: string; skillName: string; points: SeriesPoint[]; last: number }> = [];
  for (const c of coverage) {
    const byDay = new Map<string, number>();
    let last = 0;
    for (const h of [...(c.history ?? [])].sort((a, b) => a.at.getTime() - b.at.getTime())) {
      const t = h.at.getTime();
      if (t < from || t > now.getTime()) continue;
      byDay.set(dayKey(h.at), Math.round(h.pMastery * 100));
      last = Math.max(last, t);
    }
    if (!byDay.size) continue;
    lines.push({
      skillId: c.skillId,
      skillName: skillNames.get(c.skillId) ?? c.skillId,
      points: [...byDay.entries()].map(([date, value]) => ({ date, value })),
      last,
    });
  }
  return lines
    .sort((a, b) => b.last - a.last)
    .map(({ skillId, skillName, points }) => ({ skillId, skillName, points }));
}

/** Up/down/flat from the first vs. last point of a percentage series. */
export function seriesDirection(series: SeriesPoint[]): 'up' | 'down' | 'flat' {
  if (series.length < 2) return 'flat';
  const diff = series[series.length - 1]!.value - series[0]!.value;
  if (diff > 2) return 'up';
  if (diff < -2) return 'down';
  return 'flat';
}

/** Faster/slower/flat from a response-time series (lower = faster). */
export function responseDirection(series: SeriesPoint[]): 'faster' | 'slower' | 'flat' {
  if (series.length < 2) return 'flat';
  const diff = series[series.length - 1]!.value - series[0]!.value;
  if (diff < -50) return 'faster';
  if (diff > 50) return 'slower';
  return 'flat';
}
