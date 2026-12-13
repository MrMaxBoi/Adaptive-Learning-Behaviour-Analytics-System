import type { DashboardSummaryResponse, ItemDetail, TopicOption, VerdictsResponse } from '@fyp/shared';
import { RETENTION_FADING } from '@fyp/shared';
import { retention } from '../engine/index.js';
import { attempts as attemptsRepo, users as usersRepo } from '../repositories/index.js';
import { getItems, getSummary } from './dashboard.service.js';
import { listTopics } from './practice.service.js';
import { dayKeyIn, daysBetweenKeys } from './time.js';

/**
 * Pillar verdicts (dashboard + pillar pages). Each pillar gets a status word
 * from fixed thresholds, a headline written for the learner, what it means,
 * one comparison and one action. All rules live here so the wording and the
 * thresholds can be checked in one place, and every rule is restated in plain
 * language for the ⓘ (NFR-07: no probabilities or model terms).
 */

const DAY_MS = 86_400_000;

/** Thresholds behind the status words. */
export const VERDICT_RULES = {
  memoryActAtRiskShare: 0.3,
  memoryActOverdue: 5,
  topicActMinAnswers: 30,
  accuracyMinAnswers: 5,
  accuracyActBelow: 50,
  accuracyWatchBelow: 70,
  habitsActDaysOff: 2,
  habitsWatchActiveDays: 3,
} as const;

export interface VerdictInput {
  items: ItemDetail[];
  topics: TopicOption[];
  /** All answers, oldest first. */
  attempts: Array<{ correct: boolean; answeredAt: Date }>;
  highlights: DashboardSummaryResponse['highlights'];
  overallAccuracy: number;
  goal: number | null;
  doneToday: number;
  /** Reviews due today plus overdue. */
  due: number;
  now: Date;
  /** The learner's IANA zone, so "days since practice" follows their day. */
  timeZone?: string;
}

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);
const isAre = (n: number) => (n === 1 ? 'is' : 'are');
const list = (xs: string[], max = 3) =>
  xs.length <= max ? xs.join(', ') : `${xs.slice(0, max).join(', ')} and ${xs.length - max} more`;

/** Pure: all four verdicts from already-loaded data. */
export function buildVerdicts(i: VerdictInput): VerdictsResponse {
  return {
    memory: memoryVerdict(i),
    topics: topicsVerdict(i),
    accuracy: accuracyVerdict(i),
    habits: habitsVerdict(i),
  };
}

/* ------------------------------ memory ------------------------------ */

function memoryVerdict(i: VerdictInput): VerdictsResponse['memory'] {
  const nowMs = i.now.getTime();
  const reviewed = i.items.filter((x) => x.recall !== null);
  const strong = reviewed.filter((x) => x.band === 'strong').length;
  const fading = reviewed.filter((x) => x.band === 'fading').length;
  const atRisk = reviewed.filter((x) => x.band === 'at_risk').length;
  const kept = strong + fading;
  const overdue = reviewed.filter((x) => x.dueInDays !== null && x.dueInDays < 0).length;

  // "Studied once, textbook-style": the same memory model, with each item
  // studied once on the day it was first seen and never reviewed. The first
  // review gap after one study is 1 day, so this is the engine's own rule.
  const studiedOnce = reviewed.length
    ? reviewed.filter(
        (x) => x.firstSeenAt && retention(1, new Date(x.firstSeenAt).getTime(), nowMs) >= RETENTION_FADING,
      ).length
    : null;

  const t = (x: ItemDetail) => ({ conceptId: x.conceptId, label: x.label, skillId: x.skillId, days: x.fadesInDays });
  const now = reviewed.filter((x) => x.fadesInDays === 0).map(t);
  const week = reviewed
    .filter((x) => x.fadesInDays !== null && x.fadesInDays >= 1 && x.fadesInDays <= 7)
    .sort((a, b) => a.fadesInDays! - b.fadesInDays!)
    .map(t);
  const safe = reviewed.filter((x) => x.fadesInDays === null || x.fadesInDays > 7).map(t);

  const weekAgo = nowMs - 7 * DAY_MS;
  const twoWeeksAgo = nowMs - 14 * DAY_MS;
  const firstSeen = i.items.filter((x) => x.firstSeenAt).map((x) => new Date(x.firstSeenAt!).getTime());
  const learnedThisWeek = firstSeen.filter((ms) => ms >= weekAgo).length;
  const learnedLastWeek = firstSeen.filter((ms) => ms >= twoWeeksAgo && ms < weekAgo).length;

  const rule =
    `Act when ${Math.round(VERDICT_RULES.memoryActAtRiskShare * 100)}% or more of your items are at risk, ` +
    `or ${VERDICT_RULES.memoryActOverdue} or more reviews are overdue. ` +
    'Watch when any item is at risk or overdue. Otherwise Good.';
  const base = {
    health: { strong, fading, atRisk },
    kept,
    seen: reviewed.length,
    studiedOnce,
    timeline: { now, week, safe },
    learnedThisWeek,
    learnedLastWeek,
    rule,
  };

  if (!reviewed.length) {
    return {
      ...base,
      status: 'new',
      headline: 'Nothing to remember yet',
      meaning: 'Finish your first lesson and practice round, and the items you learn will show up here.',
      comparison: null,
      action: { label: 'Start your first lesson →', to: '/practice' },
    };
  }

  const status =
    atRisk / reviewed.length >= VERDICT_RULES.memoryActAtRiskShare || overdue >= VERDICT_RULES.memoryActOverdue
      ? 'act'
      : atRisk > 0 || overdue > 0
        ? 'watch'
        : 'good';

  let meaning: string;
  if (now.length)
    meaning = `${now.length} ${isAre(now.length)} slipping now (${list(now.map((x) => x.label))}). Review ${now.length === 1 ? 'it' : 'them'} today and ${now.length === 1 ? 'it' : 'they'}'ll stay with you for longer.`;
  else if (week.length)
    meaning = `Nothing is slipping yet. ${week.length} ${plural(week.length, 'item')} will start to fade within a week.`;
  else meaning = 'Everything you have learned is safe for at least a week.';

  const comparison =
    studiedOnce !== null && reviewed.length >= 3
      ? `Studied once, textbook-style, you'd remember about ${studiedOnce} of these ${reviewed.length} today. With spaced reviews you remember ${kept}.`
      : null;

  return {
    ...base,
    status,
    headline: `You're holding ${kept} of your ${reviewed.length} ${plural(reviewed.length, 'item')}`,
    meaning,
    comparison,
    action: now.length
      ? { label: `Review the ${now.length} slipping ${plural(now.length, 'item')} →`, to: '/practice?start=1' }
      : { label: 'Practise to stay ahead →', to: '/practice' },
  };
}

/* ------------------------------ topics ------------------------------ */

function topicsVerdict(i: VerdictInput): VerdictsResponse['topics'] {
  const opened = i.topics.filter((t) => t.uncovered);
  const mastered = i.topics.filter((t) => t.status === 'mastered').length;
  const answersBySkill = new Map<string, number>();
  for (const x of i.items) answersBySkill.set(x.skillId, (answersBySkill.get(x.skillId) ?? 0) + x.attempts);

  const weak = opened
    .filter((t) => t.status === 'weak')
    .sort((a, b) => (a.masteryPercent ?? 0) - (b.masteryPercent ?? 0));
  const stuck = weak.find((t) => (answersBySkill.get(t.skillId) ?? 0) >= VERDICT_RULES.topicActMinAnswers);
  const next = i.topics.find((t) => !t.uncovered && t.hasIntro && !t.recommendedLater) ?? i.topics.find((t) => !t.uncovered);

  // Pace: in the first group that isn't finished, mastered topics per day so far.
  let paceWeeks: number | null = null;
  let paceGroup: string | null = null;
  const groups = [...new Set(i.topics.map((t) => t.topic))];
  const group = groups.find((g) => i.topics.some((t) => t.topic === g && t.status !== 'mastered'));
  const first = i.attempts[0]?.answeredAt.getTime();
  if (group && first !== undefined) {
    const inGroup = i.topics.filter((t) => t.topic === group);
    const m = inGroup.filter((t) => t.status === 'mastered').length;
    const days = Math.max(1, (i.now.getTime() - first) / DAY_MS);
    if (m > 0) {
      const remainingDays = (inGroup.length - m) / (m / days);
      paceWeeks = Math.max(0.5, Math.round((remainingDays / 7) * 2) / 2);
      paceGroup = group;
    }
  }

  const rule =
    `Act when a topic you've opened still needs work after ${VERDICT_RULES.topicActMinAnswers} answers. ` +
    'Watch when any opened topic needs work. Otherwise Good.';
  const base = { opened: opened.length, mastered, total: i.topics.length, paceWeeks, paceGroup, rule };
  const groupName = (g: string) =>
    g === 'hiragana' ? 'hiragana' : g === 'katakana' ? 'katakana' : g === 'vocabulary' ? 'N5 vocabulary' : g;

  if (!opened.length) {
    return {
      ...base,
      status: 'new',
      headline: 'No topics opened yet',
      meaning: `There are ${i.topics.length} topics. Each starts with a one-minute lesson.`,
      comparison: null,
      action: next ? { label: `Learn ${next.name} →`, to: `/practice?focus=${next.skillId}` } : { label: 'Start →', to: '/practice' },
    };
  }

  const status = stuck ? 'act' : weak.length ? 'watch' : 'good';
  const focus = stuck ?? weak[0];
  return {
    ...base,
    status,
    headline: `${mastered} of ${opened.length} opened ${plural(opened.length, 'topic')} mastered`,
    meaning: focus
      ? stuck
        ? `${focus.name} isn't sticking yet, even after plenty of practice. Replaying its lesson can help.`
        : `${focus.name} needs the most work right now.`
      : next
        ? `Everything you've opened is going well. Ready for ${next.name}.`
        : 'Every topic is going well.',
    comparison: paceWeeks !== null && paceGroup
      ? `At your current pace you'll master the rest of ${groupName(paceGroup)} in about ${paceWeeks} ${plural(paceWeeks, 'week')}.`
      : null,
    action: focus
      ? { label: `Practise ${focus.name} →`, to: `/practice?focus=${focus.skillId}` }
      : next
        ? { label: `Learn ${next.name} →`, to: `/practice?focus=${next.skillId}` }
        : { label: 'Keep practising →', to: '/practice' },
  };
}

/* ------------------------------ accuracy ------------------------------ */

function accuracyVerdict(i: VerdictInput): VerdictsResponse['accuracy'] {
  const by = new Map<string, { skillId: string; name: string; n: number; c: number }>();
  for (const x of i.items) {
    if (!x.attempts) continue;
    const t = by.get(x.skillId) ?? { skillId: x.skillId, name: x.skillName, n: 0, c: 0 };
    t.n += x.attempts;
    t.c += x.correct;
    by.set(x.skillId, t);
  }
  const ranked = [...by.values()]
    .filter((t) => t.n >= VERDICT_RULES.accuracyMinAnswers)
    .map((t) => ({ skillId: t.skillId, name: t.name, percent: Math.round((t.c / t.n) * 100) }))
    .sort((a, b) => a.percent - b.percent);
  const worst = ranked[0] ?? null;

  let firstWeek: number | null = null;
  const first = i.attempts[0]?.answeredAt.getTime();
  if (first !== undefined && i.now.getTime() - first >= 7 * DAY_MS) {
    const early = i.attempts.filter((a) => a.answeredAt.getTime() < first + 7 * DAY_MS);
    firstWeek = Math.round((early.filter((a) => a.correct).length / early.length) * 100);
  }

  const rule =
    `Looks at topics with at least ${VERDICT_RULES.accuracyMinAnswers} answers. ` +
    `Act when one is under ${VERDICT_RULES.accuracyActBelow}% right, Watch when one is under ${VERDICT_RULES.accuracyWatchBelow}%. Otherwise Good.`;
  const base = { overall: Math.round(i.overallAccuracy), firstWeek, worst, rule };

  if (!i.attempts.length) {
    return {
      ...base,
      status: 'new',
      headline: 'No answers yet',
      meaning: 'Your accuracy and speed show up after your first practice round.',
      comparison: null,
      action: { label: 'Start practising →', to: '/practice' },
    };
  }

  const h = i.highlights;
  const comparison =
    firstWeek !== null
      ? `${base.overall}% right now, vs ${firstWeek}% in your first week.`
      : h.accuracyThisWeek !== null && h.accuracyLastWeek !== null
        ? `${h.accuracyThisWeek}% right this week, vs ${h.accuracyLastWeek}% last week.`
        : null;

  if (worst && worst.percent < VERDICT_RULES.accuracyWatchBelow) {
    const act = worst.percent < VERDICT_RULES.accuracyActBelow;
    return {
      ...base,
      status: act ? 'act' : 'watch',
      headline: `${worst.name} is dragging you down (${worst.percent}% right)`,
      meaning: act
        ? 'Most of your mistakes come from this topic. A focused round on it is the quickest win.'
        : 'This topic is behind the rest. A little extra practice will even it out.',
      comparison,
      action: { label: `Practise ${worst.name} →`, to: `/practice?focus=${worst.skillId}` },
    };
  }
  return {
    ...base,
    status: 'good',
    headline: `You're getting ${base.overall}% right`,
    meaning: ranked.length
      ? `Every topic you've practised is above ${VERDICT_RULES.accuracyWatchBelow}% right.`
      : 'Keep going: topics are compared once each has a few answers.',
    comparison,
    action: { label: 'Keep practising →', to: '/practice' },
  };
}

/* ------------------------------ habits ------------------------------ */

function habitsVerdict(i: VerdictInput): VerdictsResponse['habits'] {
  const activeDays7 = i.highlights.activity.slice(-7).filter((p) => p.value > 0).length;
  const last = i.attempts.at(-1)?.answeredAt;
  const daysSinceLast = last
    ? daysBetweenKeys(dayKeyIn(i.now, i.timeZone), dayKeyIn(last, i.timeZone))
    : null;
  const fadeTomorrow = i.items.filter((x) => x.fadesInDays === 1).length;

  const rule =
    `Act after ${VERDICT_RULES.habitsActDaysOff} or more days without practice while reviews are waiting. ` +
    `Watch if you skipped yesterday, or practised on fewer than ${VERDICT_RULES.habitsWatchActiveDays} of the last 7 days. Otherwise Good.`;
  const base = { activeDays7, daysSinceLast, goal: i.goal, doneToday: i.doneToday, rule };

  const comparison = i.goal
    ? `${i.doneToday} of your ${i.goal}-question goal today.`
    : 'Set a daily goal on your profile to have something to aim for.';
  const action = {
    label: i.doneToday > 0 ? 'Do another session →' : "Start today's session →",
    to: '/practice',
  };

  if (daysSinceLast === null) {
    return {
      ...base,
      status: 'new',
      headline: 'No practice yet',
      meaning: 'A few minutes most days works better than a long session once a week.',
      comparison: null,
      action: { label: 'Start your first session →', to: '/practice' },
    };
  }

  if (daysSinceLast >= VERDICT_RULES.habitsActDaysOff && i.due > 0) {
    return {
      ...base,
      status: 'act',
      headline: `${daysSinceLast} days without practice`,
      meaning:
        `${i.due} ${plural(i.due, 'review is', 'reviews are')} waiting.` +
        (fadeTomorrow ? ` Each day off lets about ${fadeTomorrow} more ${plural(fadeTomorrow, 'item')} fade.` : ''),
      comparison,
      action,
    };
  }

  const watch = daysSinceLast >= 2 || activeDays7 < VERDICT_RULES.habitsWatchActiveDays;
  return {
    ...base,
    status: watch ? 'watch' : 'good',
    headline: `You practised on ${activeDays7} of the last 7 days`,
    meaning:
      daysSinceLast === 0
        ? 'You practised today. Short, regular sessions keep your reviews on time.'
        : `Your last session was ${daysSinceLast === 1 ? 'yesterday' : `${daysSinceLast} days ago`}. A short session today keeps your streak alive.`,
    comparison,
    action,
  };
}

/* ------------------------------ loader ------------------------------ */

/** GET /dashboard/verdicts. Reuses the summary, items and topics read models. */
export async function getVerdicts(
  userId: string,
  now = new Date(),
  timeZone?: string,
): Promise<VerdictsResponse> {
  const [summary, items, topics, attemptDocs, user] = await Promise.all([
    getSummary(userId, now, timeZone),
    getItems(userId, now),
    listTopics(userId, now),
    attemptsRepo.listForUser(userId),
    usersRepo.findById(userId),
  ]);
  const { dueToday, overdue, doneToday } = summary.revisionProgress.data;
  return buildVerdicts({
    items: items.items,
    topics: topics.topics,
    attempts: attemptDocs,
    highlights: summary.highlights,
    overallAccuracy: summary.overallAccuracy.data.percent,
    goal: (user as { dailyGoal?: number | null } | null)?.dailyGoal ?? null,
    doneToday,
    due: dueToday + overdue,
    now,
    timeZone,
  });
}
