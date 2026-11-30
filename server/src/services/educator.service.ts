import type { ClassStage, EducatorOverviewResponse, SeriesPoint, SkillStatus } from '@fyp/shared';
import { Stage } from '@fyp/shared';
import {
  attempts as attemptsRepo,
  coverage as coverageRepo,
  sessions as sessionsRepo,
  skills as skillsRepo,
  users as usersRepo,
} from '../repositories/index.js';
import { ForbiddenError } from './practice.service.js';

/**
 * Educator class view (SPEC.md §7.3, FR-54). Aggregates only: no per-learner
 * rows leave this module, so an educator sees the class, never one learner's
 * answers (NFR-05). The route checks the role; this service checks the
 * educator owns the class code.
 */

const DAY_MS = 86_400_000;
const WEEKS = 8;
const STAGE_ORDER: ClassStage[] = [...Stage.options, 'not_started'];

/** Monday 00:00 UTC of the week containing `d`, as YYYY-MM-DD. */
export function weekStartKey(d: Date): string {
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
  return start.toISOString().slice(0, 10);
}

export interface ClassInputs {
  classCode: string;
  learnerIds: string[];
  attempts: Array<{ userId: unknown; correct: boolean; answeredAt: Date }>;
  coverage: Array<{ userId: unknown; skillId: string; pMastery: number; status: SkillStatus; attempts: number }>;
  latestStages: Array<{ _id: unknown; stage: string }>;
  skillNames: Map<string, string>;
  now: Date;
}

/** Pure aggregation, separated from the reads so it can be unit-tested. */
export function buildClassOverview(input: ClassInputs): EducatorOverviewResponse {
  const { classCode, learnerIds, attempts, coverage, latestStages, skillNames, now } = input;

  // Weekly accuracy across the class.
  const weeks = new Map<string, { n: number; correct: number }>();
  for (const a of attempts) {
    const k = weekStartKey(a.answeredAt);
    const w = weeks.get(k) ?? { n: 0, correct: 0 };
    w.n++;
    if (a.correct) w.correct++;
    weeks.set(k, w);
  }
  const accuracyTrend: SeriesPoint[] = [...weeks.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, w]) => ({ date, value: Math.round((w.correct / w.n) * 100) }));

  const weekAgo = now.getTime() - 7 * DAY_MS;
  const active = new Set(
    attempts.filter((a) => a.answeredAt.getTime() >= weekAgo).map((a) => String(a.userId)),
  );

  // Skills the most learners are weak at; ties go to the lower class average.
  const bySkill = new Map<string, { weak: number; started: number; sum: number }>();
  for (const c of coverage) {
    if (c.attempts === 0) continue;
    const s = bySkill.get(c.skillId) ?? { weak: 0, started: 0, sum: 0 };
    s.started++;
    s.sum += c.pMastery;
    if (c.status === 'weak') s.weak++;
    bySkill.set(c.skillId, s);
  }
  const weakSkills = [...bySkill.entries()]
    .filter(([, s]) => s.weak > 0)
    .map(([skillId, s]) => ({
      skillId,
      skillName: skillNames.get(skillId) ?? skillId,
      learnersWeak: s.weak,
      learnersStarted: s.started,
      avgMasteryPercent: Math.round((s.sum / s.started) * 100),
    }))
    .sort((a, b) => b.learnersWeak - a.learnersWeak || a.avgMasteryPercent - b.avgMasteryPercent)
    .slice(0, 5);

  // Learners per stage (latest session); learners with no session are not started.
  const stageOf = new Map(latestStages.map((s) => [String(s._id), s.stage as ClassStage]));
  const counts = new Map<ClassStage, number>(STAGE_ORDER.map((s) => [s, 0]));
  for (const id of learnerIds) {
    const st = stageOf.get(id) ?? 'not_started';
    counts.set(st, (counts.get(st) ?? 0) + 1);
  }
  const stages = STAGE_ORDER.map((stage) => ({ stage, learners: counts.get(stage) ?? 0 }));

  return {
    classCode,
    learnerCount: learnerIds.length,
    activeThisWeek: active.size,
    sentence: classSentence(learnerIds.length, active.size, accuracyTrend, weakSkills[0]),
    accuracyTrend,
    weakSkills,
    stages,
  };
}

/** Plain-language summary (NFR-07): counts and topic names, no model terms. */
export function classSentence(
  learners: number,
  active: number,
  trend: SeriesPoint[],
  hardest?: { skillName: string; learnersWeak: number },
): string {
  if (learners === 0) return 'No learners have joined this class yet. Share the class code to get started.';
  const parts = [`${learners} learner${learners === 1 ? '' : 's'} in this class, ${active} active this week.`];
  const last = trend.at(-1);
  const prev = trend.at(-2);
  if (last) {
    let s = `Class accuracy is ${last.value}% this week`;
    if (prev) {
      const d = last.value - prev.value;
      s += d === 0 ? ', the same as last week' : `, ${d > 0 ? 'up' : 'down'} ${Math.abs(d)} points from last week`;
    }
    parts.push(s + '.');
  }
  if (hardest) {
    parts.push(
      `${hardest.skillName} is the topic most learners find hard (${hardest.learnersWeak} of ${learners}).`,
    );
  }
  return parts.join(' ');
}

/**
 * GET /educator/classes/:code/overview. `educatorClassCode` is the caller's
 * own class code; an educator can only read their own class.
 */
export async function getClassOverview(
  classCode: string,
  educatorClassCode: string | null,
  now = new Date(),
): Promise<EducatorOverviewResponse> {
  const code = classCode.trim().toUpperCase();
  if (!educatorClassCode || educatorClassCode.toUpperCase() !== code) {
    throw new ForbiddenError('not your class');
  }
  const learners = await usersRepo.learnersInClass(code);
  const learnerIds = learners.map((u) => String(u._id));
  const since = new Date(now.getTime() - WEEKS * 7 * DAY_MS);
  const [attempts, coverage, latestStages, skillDocs] = await Promise.all([
    learnerIds.length ? attemptsRepo.forUsersSince(learnerIds, since) : [],
    learnerIds.length ? coverageRepo.forUsers(learnerIds) : [],
    learnerIds.length ? sessionsRepo.latestStages(learnerIds) : [],
    skillsRepo.all(),
  ]);
  return buildClassOverview({
    classCode: code,
    learnerIds,
    attempts,
    coverage: coverage as ClassInputs['coverage'],
    latestStages,
    skillNames: new Map(skillDocs.map((s) => [s._id, s.name])),
    now,
  });
}
