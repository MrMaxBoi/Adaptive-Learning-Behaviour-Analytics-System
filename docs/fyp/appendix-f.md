## Appendix F – Sample Code Implementation

This appendix provides the complete source code for the three functions that drive the adaptive learning loop: the session builder, the per-answer update and the class aggregation. The abridged listings and their explanations appear in Section 4.6.9 of Chapter 4. Each file is reproduced in full below as it appears in the project source tree.

The implementation is written in TypeScript for Node.js and is organised into an engine layer, which contains pure functions for scheduling and grading, and a service layer, which handles persistence and authorisation. No figures or tables are included in this appendix.

### F.1 Adaptive session builder

Source file: `server/src/engine/strategies/adaptive.ts`

Builds a session plan from the learner's current memory and mastery state. It detects the learner's stage, allocates question-pool quotas, filters recently seen questions, caps repetition per concept and returns a seeded, reproducible order.

````ts
import {
  DEFAULT_SESSION_SIZE,
  type LearnerSnapshot,
  type PlannedItem,
  type Question,
  type SelectionStrategy,
} from '@fyp/shared';
import { seededShuffle } from '../rng.js';
import { determineStage } from '../stage.js';
import {
  buildPools,
  FILL_ORDER,
  POOL_SHARES,
  REASON_BY_POOL,
  type PoolName,
} from './pools.js';

const MAX_PER_CONCEPT = 3; // §5.6 rule 4

/**
 * Compute per-pool quotas from shares (§5.6 step 1) with the decision-#7
 * leftover policy: round(N * share) per pool, then if the total != N adjust
 * the largest-share pool so the quotas sum to N before fill-forward.
 */
export function poolQuotas(
  shares: Record<PoolName, number>,
  n: number,
): Record<PoolName, number> {
  const quotas: Record<PoolName, number> = {
    review: Math.round(n * shares.review),
    weak: Math.round(n * shares.weak),
    new: Math.round(n * shares.new),
    reinforcement: Math.round(n * shares.reinforcement),
  };
  const total =
    quotas.review + quotas.weak + quotas.new + quotas.reinforcement;
  const diff = n - total;
  if (diff !== 0) {
    // Adjust the pool with the largest share (ties: FILL_ORDER precedence).
    let target: PoolName = 'review';
    let best = -Infinity;
    for (const p of FILL_ORDER) {
      if (shares[p] > best) {
        best = shares[p];
        target = p;
      }
    }
    quotas[target] = Math.max(0, quotas[target] + diff);
  }
  return quotas;
}

/**
 * §5.6 Adaptive strategy. Pure.
 * Steps: stage -> pools -> quotas -> take per pool (with exposure filter and
 * per-concept cap) -> fill short pools forward -> seeded shuffle -> reasons.
 */
export function buildAdaptiveSession(
  snapshot: LearnerSnapshot,
  bank: Question[],
  now: Date,
  n: number = DEFAULT_SESSION_SIZE,
  seed = 1,
): PlannedItem[] {
  const nowMs = now.getTime();
  const stage = determineStage(snapshot, nowMs, n);
  const shares = POOL_SHARES[stage];
  const pools = buildPools(snapshot, bank, nowMs, stage);
  const quotas = poolQuotas(shares, n);

  const recent = new Set(snapshot.recentlyShownQuestionIds);
  const chosenIds = new Set<string>();
  const conceptCount = new Map<string, number>();
  const selected: Array<{ q: Question; pool: PoolName }> = [];

  const canTake = (q: Question): boolean => {
    if (chosenIds.has(q._id)) return false;
    if ((conceptCount.get(q.conceptId) ?? 0) >= MAX_PER_CONCEPT) return false;
    return true;
  };

  // Phase A: take up to each pool's quota, honouring the exposure filter
  // (§5.6 rule 3) and the per-concept cap (rule 4).
  const takeFromPool = (
    pool: PoolName,
    limit: number,
    allowRecent: boolean,
  ): number => {
    let taken = 0;
    for (const q of pools[pool]) {
      if (taken >= limit) break;
      if (!canTake(q)) continue;
      if (!allowRecent && recent.has(q._id)) continue;
      selected.push({ q, pool });
      chosenIds.add(q._id);
      conceptCount.set(q.conceptId, (conceptCount.get(q.conceptId) ?? 0) + 1);
      taken++;
    }
    return taken;
  };

  const shortfall: Record<PoolName, number> = {
    review: 0,
    weak: 0,
    new: 0,
    reinforcement: 0,
  };
  for (const pool of FILL_ORDER) {
    const got = takeFromPool(pool, quotas[pool], false);
    shortfall[pool] = quotas[pool] - got;
  }

  // Phase B: fill remaining slots forward (§5.6 step 2) in FILL_ORDER, still
  // excluding recently-shown questions.
  let remaining = n - selected.length;
  if (remaining > 0) {
    for (const pool of FILL_ORDER) {
      if (remaining <= 0) break;
      remaining -= takeFromPool(pool, remaining, false);
    }
  }

  // Phase C: last resort — relax the exposure filter (rule 3: "unless no
  // alternative exists") to reach N.
  remaining = n - selected.length;
  if (remaining > 0) {
    for (const pool of FILL_ORDER) {
      if (remaining <= 0) break;
      remaining -= takeFromPool(pool, remaining, true);
    }
  }
  void shortfall;

  // §5.6 step 5: shuffle so order doesn't reveal the pool. Shuffle keeps each
  // item's reason (step 6).
  const items: PlannedItem[] = selected.map(({ q, pool }) => ({
    questionId: q._id,
    reason: REASON_BY_POOL[pool],
  }));
  return seededShuffle(items, seed);
}

export const adaptiveStrategy: SelectionStrategy = {
  name: 'adaptive',
  buildSession: buildAdaptiveSession,
};
````

### F.2 Per-answer state update

Source file: `server/src/services/practice.service.ts`

Handles answer submission for a practice session. It verifies ownership, grades the answer by question format, updates the memory schedule and skill mastery, and records the attempt with the reason it was scheduled.

````ts
import type {
  AbandonSessionResponse,
  ActiveSession,
  ActiveSessionResponse,
  CreateSessionResponse,
  FinishSessionResponse,
  PlannedItem,
  Question,
  IntroResponse,
  IntroSeenResponse,
  SkillIntro,
  StrategyName,
  SubmitAnswerResponse,
  TopicsResponse,
} from '@fyp/shared';
import { DEFAULT_BKT, gradingFor, isClose, matchesTyped } from '@fyp/shared';
import {
  adaptiveStrategy,
  availableSkillIds,
  buildScopedSession,
  dueConceptIds,
  scopeToSkills,
  uncoveredSkillSet,
  determineStage,
  gradeAnswer,
  masteryStatus,
  newMemory,
  staticStrategy,
  updateMastery,
  updateMemory,
} from '../engine/index.js';
import type { Env } from '../config.js';
import {
  attempts as attemptsRepo,
  buildSnapshot,
  coverage as coverageRepo,
  exposures as exposuresRepo,
  memories as memoriesRepo,
  questions as questionsRepo,
  questionToPublic,
  sessions as sessionsRepo,
  skills as skillsRepo,
  users as usersRepo,
} from '../repositories/index.js';
import { bankLabels, buildMemoryPage, gradeOf } from './memory.service.js';
import { chooseFormats } from './formats.js';
import { buildContexts, buildEngineSummary } from './practice-context.js';

/**
 * Application service for the practice flow (§3.4). It loads state through the
 * repositories, calls the pure engine, and persists results. The engine does
 * no I/O; this layer owns every Date <-> number and DB round-trip.
 */

export class NotFoundError extends Error {
  code = 'not_found';
}
export class ForbiddenError extends Error {
  code = 'forbidden';
}
/** The request is valid but not allowed in the learner's current state. */
export class ConflictError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/** A session left open longer than this is not offered for resume. */
const ACTIVE_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * POST /practice/sessions (FR-40..43). Build and persist a planned session.
 * `seed` defaults to the current time so plans vary; pass a fixed seed for
 * reproducible tests (NFR-09).
 */
export async function createSession(
  userId: string,
  strategy: StrategyName,
  env: Env,
  now: Date = new Date(),
  seed: number = now.getTime() & 0xffffffff,
  focusSkillId: string | null = null,
  redoOf: string | null = null,
): Promise<CreateSessionResponse> {
  // A redo is not planned: it replays the misses of a finished session.
  if (redoOf) return createRedoSession(userId, redoOf, now);

  const [snapshot, bankDocs, user] = await Promise.all([
    buildSnapshot(userId),
    questionsRepo.all(),
    usersRepo.findById(userId),
  ]);
  const bank = bankDocs as unknown as Question[];

  if (focusSkillId && !bank.some((q) => q.skillId === focusSkillId)) {
    throw new NotFoundError('topic not found');
  }

  const strat = strategy === 'static' ? staticStrategy : adaptiveStrategy;

  // Focus mode: one chosen skill (prerequisites waived). "All topics" mode:
  // only skills the learner has uncovered via their intro (or practised).
  let scopeIds: Set<string>;
  let unlock: Set<string>;
  if (focusSkillId) {
    scopeIds = new Set([focusSkillId]);
    unlock = scopeIds;
  } else {
    scopeIds = uncoveredSkillSet(snapshot, user?.uncoveredSkillIds ?? []);
    unlock = new Set();
    if (scopeIds.size === 0) {
      throw new ConflictError(
        'no_topics_uncovered',
        'Open a topic lesson first. "All topics" mixes the topics you have uncovered.',
      );
    }
  }
  // "All topics" only introduces items from a lesson the learner finished. A
  // focused topic is an explicit choice, so it is not gated.
  if (!focusSkillId) snapshot.taughtSkillIds = user?.uncoveredSkillIds ?? [];
  const strategyPlan = buildScopedSession(
    strat, snapshot, bank, now, env.SESSION_SIZE, seed, scopeIds, unlock,
  );
  // Adaptive sessions also pick each item's format by how well it is known
  // (formats.ts). The baseline keeps its fixed question order.
  const plan =
    strategy === 'static'
      ? strategyPlan
      : chooseFormats(
          strategyPlan,
          bank,
          new Map(snapshot.memories.map((m) => [m.conceptId, m])),
          new Set(snapshot.recentlyShownQuestionIds),
          seed,
        );

  // Stage is recorded on the session (§4.4), computed on the same scoped
  // snapshot the strategy saw (cheap, pure).
  const stage = determineStage(
    scopeToSkills(snapshot, bank, scopeIds, unlock).snapshot,
    now.getTime(),
    env.SESSION_SIZE,
  );

  // A learner can only be in one session at a time. Starting a new one
  // replaces any unfinished session (a second tab, a double tap); the client
  // normally asks the learner to resume or discard first. A replaced session
  // that was never answered holds no data, so it is deleted rather than kept
  // as an abandoned ghost row; one with answers is abandoned and kept.
  await closeOpenSessions(userId, now);

  const session = await sessionsRepo.create({
    userId,
    strategy,
    focusSkillId,
    stage,
    plan,
    startedAt: now,
    endedAt: null,
    abandonedAt: null,
    summary: { answered: 0, correct: 0, avgResponseMs: 0 },
  });

  // Record exposure for every planned question (FR-13).
  await Promise.all(
    plan.map((p) => exposuresRepo.recordShown(userId, p.questionId, now)),
  );

  return buildSessionResponse(
    userId,
    String(session._id),
    strategy,
    focusSkillId,
    plan,
    bank,
    now,
  );
}

/** Map a stored plan to the public questions the client renders, with their why-chip context. */
async function buildSessionResponse(
  userId: string,
  sessionId: string,
  strategy: StrategyName,
  focusSkillId: string | null,
  plan: PlannedItem[],
  bank: Question[],
  now: Date,
): Promise<CreateSessionResponse> {
  const byId = new Map(bank.map((q) => [q._id, q]));
  const planned = plan
    .map((p) => ({ p, q: byId.get(p.questionId) }))
    .filter((x): x is { p: PlannedItem; q: Question } => x.q !== undefined);
  const contexts = await loadContexts(
    userId,
    bank,
    planned.map(({ p, q }) => ({ ...p, conceptId: q.conceptId, skillId: q.skillId })),
    now,
  );
  const questions = planned.map(({ p, q }, k) => ({
    ...questionToPublic(q, p.reason),
    context: contexts[k],
  }));
  return {
    sessionId,
    strategy,
    focusSkillId,
    questions: questions as CreateSessionResponse['questions'],
  };
}

/**
 * A second look at the questions a finished session got wrong (the summary's
 * "Redo the N you missed"). It replays exactly those question ids, in the order
 * they were answered -- no new planning and no new items -- and the scheduler
 * treats each answer like any other review. One level only: a redo of a redo is
 * refused, because a third pass at the same items in one sitting is cramming,
 * not practice.
 */
async function createRedoSession(
  userId: string,
  sourceId: string,
  now: Date,
): Promise<CreateSessionResponse> {
  const source = await sessionsRepo.byId(sourceId);
  if (!source) throw new NotFoundError('session not found');
  if (String(source.userId) !== userId) throw new ForbiddenError('not your session');
  if (source.abandonedAt) {
    throw new ConflictError('session_abandoned', 'That session was discarded. Nothing to redo.');
  }
  if (!source.endedAt) {
    throw new ConflictError('session_not_finished', 'Finish the session before redoing its misses.');
  }
  if (source.strategy === 'redo') {
    throw new ConflictError('already_redone', 'A redo cannot be redone. Practise again instead.');
  }

  const all = await attemptsRepo.listForUser(userId);
  const plan = redoPlan(all.filter((a) => String(a.sessionId) === sourceId));
  if (plan.length === 0) {
    throw new ConflictError('nothing_to_redo', 'Nothing was missed in that session.');
  }

  await closeOpenSessions(userId, now);
  const session = await sessionsRepo.create({
    userId,
    strategy: 'redo',
    focusSkillId: source.focusSkillId ?? null,
    stage: source.stage,
    plan,
    startedAt: now,
    endedAt: null,
    abandonedAt: null,
    summary: { answered: 0, correct: 0, avgResponseMs: 0 },
  });

  const bank = (await questionsRepo.all()) as unknown as Question[];
  return buildSessionResponse(
    userId,
    String(session._id),
    'redo',
    source.focusSkillId ?? null,
    plan,
    bank,
    now,
  );
}

/**
 * The questions a redo should ask: each missed concept once, in the order it was
 * first answered. A concept answered right later in the same session is not a
 * miss, so the last answer per concept decides.
 */
export function redoPlan(
  attempts: Array<{ conceptId: string; questionId: string; correct: boolean; answeredAt: Date }>,
): PlannedItem[] {
  const last = new Map<string, (typeof attempts)[number]>();
  const ordered = [...attempts].sort((a, b) => a.answeredAt.getTime() - b.answeredAt.getTime());
  for (const a of ordered) last.set(a.conceptId, a);
  return [...last.values()]
    .filter((a) => !a.correct)
    .map((a) => ({ questionId: a.questionId, reason: 'redo' }));
}

/**
 * GET /practice/sessions/active. The session the learner left midway, with
 * every answer already given intact and `index` at the first unanswered
 * question. The plan is stored server-side, so a reload or another device
 * resumes the same session rather than starting a different one.
 *
 * Sessions older than a day are not offered: the plan was built from a
 * mastery snapshot that is now stale, so a fresh plan is the better answer.
 */
export async function getActiveSession(
  userId: string,
  now: Date = new Date(),
): Promise<ActiveSessionResponse> {
  const session = await sessionsRepo.findActive(
    userId,
    new Date(now.getTime() - ACTIVE_SESSION_TTL_MS),
  );
  if (!session) return { session: null };

  const [bankDocs, skillDocs, attemptDocs] = await Promise.all([
    questionsRepo.all(),
    skillsRepo.all(),
    attemptsRepo.listForUser(userId),
  ]);
  const bank = bankDocs as unknown as Question[];
  const byId = new Map(bank.map((q) => [q._id, q]));
  const plan = session.plan ?? [];
  const planned = plan
    .map((p) => ({ p, q: byId.get(p.questionId) }))
    .filter((x): x is { p: (typeof plan)[number]; q: Question } => x.q !== undefined);

  // A session nobody answered holds no progress to resume. Treat it as absent:
  // quitting or closing the tab before the first answer must not leave a
  // "session in progress" card. The empty row is pruned when the next starts.
  // An answer given twice before the client prevented it counts once, because
  // the first attempt is the one that matches the session's progress.
  const forSession = attemptDocs.filter((a) => String(a.sessionId) === String(session._id));
  const firstByQuestion = new Map<string, (typeof forSession)[number]>();
  for (const a of forSession) {
    if (!firstByQuestion.has(a.questionId)) firstByQuestion.set(a.questionId, a);
  }
  const answered = planned.filter(({ q }) => firstByQuestion.has(q._id)).length;
  if (answered === 0) return { session: null };

  const contexts = await loadContexts(
    userId,
    bank,
    planned.map(({ p, q }) => ({
      questionId: p.questionId,
      reason: p.reason as PlannedItem['reason'],
      conceptId: q.conceptId,
      skillId: q.skillId,
    })),
    now,
  );
  const questions = planned.map(({ p, q }, k) => ({
    ...questionToPublic(q, p.reason),
    context: contexts[k],
  }));

  const correct = planned.filter(
    ({ q }) => firstByQuestion.get(q._id)?.correct === true,
  ).length;
  const firstUnanswered = planned.findIndex(({ q }) => !firstByQuestion.has(q._id));
  const focusName = session.focusSkillId
    ? (skillDocs.find((s) => s._id === session.focusSkillId)?.name ?? null)
    : null;

  const active: ActiveSession = {
    sessionId: String(session._id),
    strategy: session.strategy as StrategyName,
    focusSkillId: session.focusSkillId ?? null,
    focusName,
    questions: questions as ActiveSession['questions'],
    index: firstUnanswered === -1 ? planned.length : firstUnanswered,
    answered,
    correct,
    startedAt: new Date(session.startedAt).toISOString(),
  };
  return { session: active };
}

/** POST /practice/sessions/:id/abandon. Ends an unfinished session; idempotent. */
export async function abandonSession(
  userId: string,
  sessionId: string,
  now: Date = new Date(),
): Promise<AbandonSessionResponse> {
  const session = await sessionsRepo.byId(sessionId);
  if (!session) throw new NotFoundError('session not found');
  if (String(session.userId) !== userId) throw new ForbiddenError('not your session');
  if (session.endedAt) {
    throw new ConflictError('session_finished', 'This session is already finished.');
  }
  // Discarding a session that holds no answers deletes it outright; one with
  // at least one answer keeps its row (the answers are mastery data).
  const withAttempts = await sessionsRepo.idsWithAttempts([session._id]);
  if (withAttempts.has(String(session._id))) {
    if (!session.abandonedAt) await sessionsRepo.abandon(sessionId, now);
  } else {
    await sessionsRepo.delete(sessionId);
  }
  return { abandoned: true };
}

/**
 * End every open session for this learner, pruning the empty ones: a session
 * with no answers is deleted, a session with answers is abandoned and kept.
 */
async function closeOpenSessions(userId: string, now: Date): Promise<void> {
  const open = await sessionsRepo.openForUser(userId);
  if (open.length === 0) return;
  const withAttempts = await sessionsRepo.idsWithAttempts(open.map((s) => s._id));
  await Promise.all(
    open.map((s) =>
      withAttempts.has(String(s._id))
        ? sessionsRepo.abandon(String(s._id), now)
        : sessionsRepo.delete(String(s._id)),
    ),
  );
}

/** Reason-chip data for each planned question: the Memory page's read model, cut to these concepts. */
async function loadContexts(
  userId: string,
  bank: Question[],
  plan: Array<PlannedItem & { conceptId: string; skillId: string }>,
  now: Date,
) {
  const ids = new Set(plan.map((p) => p.conceptId));
  const [memDocs, attemptDocs, covDocs, skillDocs] = await Promise.all([
    memoriesRepo.forUser(userId),
    attemptsRepo.listForUser(userId),
    coverageRepo.forUser(userId),
    skillsRepo.all(),
  ]);
  const memories = memDocs.filter((m) => ids.has(m.conceptId));
  const page = buildMemoryPage({
    bank: bankLabels(bank),
    skillNames: new Map(skillDocs.map((s) => [s._id, s.name])),
    memories,
    attempts: attemptDocs.filter((a) => ids.has(a.conceptId)),
    stage: 'core_practice',
    weakTopics: [],
    now,
  });
  return buildContexts({
    plan,
    items: new Map(page.items.map((i) => [i.conceptId, i])),
    memories: new Map(memories.map((m) => [m.conceptId, m])),
    mastery: new Map(covDocs.filter((c) => c.attempts > 0).map((c) => [c.skillId, c.pMastery])),
    now,
  });
}

/**
 * GET /practice/topics. The units a learner can focus on, with their current
 * mastery and how many concepts are due, so the picker can show progress.
 * Locked skills (prerequisites not mastered) are still listed and selectable,
 * flagged `recommendedLater` so the UI can nudge without blocking.
 */
export async function listTopics(
  userId: string,
  now: Date = new Date(),
): Promise<TopicsResponse> {
  const [snapshot, skillDocs, bankDocs, user] = await Promise.all([
    buildSnapshot(userId),
    skillsRepo.all(),
    questionsRepo.all(),
    usersRepo.findById(userId),
  ]);
  const bank = bankDocs as unknown as Question[];
  const available = availableSkillIds(snapshot);
  const uncovered = uncoveredSkillSet(snapshot, user?.uncoveredSkillIds ?? []);
  const due = new Set(dueConceptIds(snapshot, now.getTime()));
  const stateById = new Map(snapshot.skills.map((s) => [s.skillId, s]));

  const topics = skillDocs
    .map((s) => {
      const qs = bank.filter((q) => q.skillId === s._id);
      const concepts = new Set(qs.map((q) => q.conceptId));
      const state = stateById.get(s._id);
      return {
        skillId: s._id,
        name: s.name,
        topic: s.topic,
        level: s.level,
        status: state?.status ?? 'not_started',
        masteryPercent:
          state && state.attempts > 0 && state.pMastery !== null
            ? Math.round(state.pMastery * 100)
            : null,
        questionCount: qs.length,
        dueCount: [...concepts].filter((c) => due.has(c)).length,
        recommendedLater: !available.has(s._id),
        uncovered: uncovered.has(s._id),
        hasIntro: Boolean(s.intro),
        prereqCount: (s.prerequisites ?? []).length,
      };
    })
    .sort(
      (a, b) =>
        a.level - b.level || a.prereqCount - b.prereqCount || a.name.localeCompare(b.name),
    )
    .map(({ prereqCount: _p, ...t }) => t);

  return { topics, uncoveredCount: topics.filter((t) => t.uncovered).length };
}

/** GET /practice/topics/:skillId/intro. Read-only lesson content. */
export async function getIntro(skillId: string): Promise<IntroResponse> {
  const skill = await skillsRepo.byId(skillId);
  if (!skill) throw new NotFoundError('topic not found');
  return {
    skillId: skill._id,
    name: skill.name,
    intro: (skill.intro as SkillIntro | null | undefined) ?? null,
  };
}

/**
 * POST /practice/topics/:skillId/intro-seen. Marks the topic uncovered for
 * this learner after they finish the intro. Skipping does not call this.
 * Idempotent.
 */
export async function markIntroSeen(
  userId: string,
  skillId: string,
): Promise<IntroSeenResponse> {
  const skill = await skillsRepo.byId(skillId);
  if (!skill) throw new NotFoundError('topic not found');
  const [user, snapshot] = await Promise.all([
    usersRepo.markUncovered(userId, skillId),
    buildSnapshot(userId),
  ]);
  return {
    uncoveredCount: uncoveredSkillSet(snapshot, user?.uncoveredSkillIds ?? []).size,
  };
}

/**
 * POST /practice/sessions/:id/answers (FR-10..30). The one-answer flow of
 * §3.4: validate, grade, write an Attempt, update Memory (SM-2) and skill
 * mastery (BKT), persist both, return correctness + explanation.
 */
export async function submitAnswer(
  userId: string,
  sessionId: string,
  questionId: string,
  selectedOption: string,
  responseTimeMs: number,
  env: Env,
  now: Date = new Date(),
): Promise<SubmitAnswerResponse> {
  const [q, session] = await Promise.all([
    questionsRepo.byId(questionId),
    sessionsRepo.byId(sessionId),
  ]);
  if (!session) throw new NotFoundError('session not found');
  if (String(session.userId) !== userId) throw new ForbiddenError('not your session');
  if (session.abandonedAt) {
    throw new ConflictError(
      'session_abandoned',
      'This session was discarded. Start a new one from Practice.',
    );
  }
  if (!q) throw new NotFoundError('question not found');

  // Type it: fair spelling variants count (romaji.ts); everything else is an exact pick.
  const correct = q.type === 'type' ? matchesTyped(selectedOption, q.answer, q.accept ?? []) : selectedOption === q.answer;
  // Each format gets its own time limits (§5.1), so slower formats aren't graded "slow".
  const grading = gradingFor(q.type, q.answer, { fastMs: env.GRADING_FAST_MS, slowMs: env.GRADING_SLOW_MS });
  const quality = gradeAnswer(correct, responseTimeMs, grading);

  // --- Memory (SM-2, §5.2) ---
  const existing = await memoriesRepo.byConcept(userId, q.conceptId);
  const prior = existing
    ? {
        conceptId: q.conceptId,
        repetitions: existing.repetitions,
        easeFactor: existing.easeFactor,
        intervalDays: existing.intervalDays,
        lastReviewedAt: existing.lastReviewedAt ? existing.lastReviewedAt.getTime() : null,
        dueAt: existing.dueAt ? existing.dueAt.getTime() : null,
        totalReviews: existing.totalReviews,
        totalCorrect: existing.totalCorrect,
      }
    : newMemory(q.conceptId);
  const nextMemory = updateMemory(prior, quality, correct, now.getTime());
  await memoriesRepo.upsert(userId, q.conceptId, nextMemory);

  // --- Mastery (BKT, §5.4) ---
  const skill = await skillsRepo.byId(q.skillId);
  const bkt = skill?.bkt ?? DEFAULT_BKT;
  const cov = await coverageRepo.bySkill(userId, q.skillId);
  const priorPL = cov ? cov.pMastery : bkt.pInit;
  const nextPL = updateMastery(priorPL, correct, bkt);
  const attemptsN = (cov?.attempts ?? 0) + 1;
  const correctN = (cov?.correct ?? 0) + (correct ? 1 : 0);
  const status = masteryStatus(nextPL, attemptsN);
  const history = [...(cov?.history ?? []), { at: now, pMastery: nextPL }].slice(-100);
  await coverageRepo.upsert(userId, q.skillId, {
    pMastery: nextPL,
    status,
    attempts: attemptsN,
    correct: correctN,
    firstSeenAt: cov?.firstSeenAt ?? now,
    masteredAt:
      status === 'mastered' && !cov?.masteredAt ? now : (cov?.masteredAt ?? null),
    history,
  });

  // --- Attempt (FR-10): reason comes from this session's stored plan ---
  const planItem = (session.plan ?? []).find((p) => p.questionId === questionId);
  await attemptsRepo.create({
    userId,
    sessionId,
    questionId,
    skillId: q.skillId,
    conceptId: q.conceptId,
    selected: selectedOption,
    correct,
    responseTimeMs,
    quality,
    reason: planItem?.reason ?? 'new_content',
    answeredAt: now,
  });

  return {
    correct,
    correctAnswer: q.answer,
    explanation: q.explanation,
    ...(q.type === 'type' && !correct ? { close: isClose(selectedOption, q.answer) } : {}),
    adapted: {
      gapBefore: existing && existing.lastReviewedAt ? existing.intervalDays : null,
      gapAfter: nextMemory.intervalDays,
      grade: gradeOf(quality),
      dueAt: new Date(nextMemory.dueAt!).toISOString(),
    },
  };
}

/** POST /practice/sessions/:id/finish (FR-12). Compute and store the summary. */
export async function finishSession(
  userId: string,
  sessionId: string,
  now: Date = new Date(),
): Promise<FinishSessionResponse> {
  const session = await sessionsRepo.byId(sessionId);
  if (!session) throw new NotFoundError('session not found');
  if (String(session.userId) !== userId) throw new ForbiddenError('not your session');
  if (session.abandonedAt) {
    throw new ConflictError(
      'session_abandoned',
      'This session was discarded. Start a new one from Practice.',
    );
  }

  const all = await attemptsRepo.listForUser(userId);
  const forSession = all.filter((a) => String(a.sessionId) === sessionId);
  const answered = forSession.length;
  const correct = forSession.filter((a) => a.correct).length;
  const avgResponseMs =
    answered === 0
      ? 0
      : Math.round(
          forSession.reduce((s, a) => s + a.responseTimeMs, 0) / answered,
        );

  const summary = { answered, correct, avgResponseMs };
  await sessionsRepo.finish(sessionId, summary, now);
  const [qs, skillDocs] = await Promise.all([questionsRepo.all(), skillsRepo.all()]);
  const names = new Map([...bankLabels(qs)].map(([id, b]) => [id, b.display ?? b.label]));
  const engine = buildEngineSummary(sessionId, all, names, new Map(skillDocs.map((s) => [s._id, s.name])));
  return { ...summary, strategy: session.strategy as StrategyName, engine };
}
````

### F.3 Class aggregation

Source file: `server/src/services/educator.service.ts`

Aggregates learner data for the educator view. It authorises the educator's class, reads the class learners in batches and returns class-level and learner-level statistics under pseudonyms.

````ts
import { createHash } from 'node:crypto';
import type {
  ClassBand,
  ClassConsistencyBlock,
  ClassDayPoint,
  ClassLearnerDetailResponse,
  ClassLearnerRow,
  ClassLearnerTopic,
  ClassMemoryBlock,
  ClassMissedItem,
  ClassSegmentOption,
  ClassStage,
  ClassTopicRow,
  ClassWeekPoint,
  EducatorOverviewResponse,
  SeriesPoint,
  SkillStatus,
} from '@fyp/shared';
import { Stage } from '@fyp/shared';
import {
  attempts as attemptsRepo,
  coverage as coverageRepo,
  memories as memoriesRepo,
  questions as questionsRepo,
  sessions as sessionsRepo,
  skills as skillsRepo,
  users as usersRepo,
} from '../repositories/index.js';
import { retention, retentionBand } from '../engine/retention.js';
import { ACCURACY_BANDS } from './accuracy.service.js';
import { ForbiddenError, NotFoundError } from './practice.service.js';

/**
 * Educator class review (SPEC.md §7.3, FR-54). Aggregates only: no learner id,
 * name or email leaves this module (NFR-05). The one new freedom is a
 * term-stable pseudonym, derived one-way from the id, so a teacher can see that
 * *someone* is stuck without learning who.
 *
 * The review is organised in four layers -- dose, learning, diagnosis, scope --
 * because the page's job is a decision that costs a week, not a tap.
 */

const DAY_MS = 86_400_000;
const WEEKS = 8;
const SMALL_SAMPLE = 5;
const STAGE_ORDER: ClassStage[] = [...Stage.options, 'not_started'];

const STAGE_LABEL: Record<ClassStage, string> = {
  cold_start: 'Getting started',
  foundation_building: 'Building foundations',
  core_practice: 'Core practice',
  adaptive_review: 'Mostly reviewing',
  advanced_expansion: 'Expanding',
  not_started: 'Not started',
};

/** The windows the page offers. One week is too noisy at class scale. */
export const PERIOD_OPTIONS = [1, 4, 12] as const;

export function clampPeriod(value: unknown): number {
  const n = Number(value);
  return (PERIOD_OPTIONS as readonly number[]).includes(n) ? n : 4;
}

/** Monday 00:00 UTC of the week containing `d`, as YYYY-MM-DD. */
export function weekStartKey(d: Date): string {
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
  return start.toISOString().slice(0, 10);
}

function pct(n: number, of: number): number {
  return of === 0 ? 0 : Math.round((n / of) * 100);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** The class Memory pillar: item counts in the Memory page's three bands. */
function memoryBlockOf(
  states: ClassMemoryStateRow[],
  learnerIds: Set<string>,
  nowMs: number,
): ClassMemoryBlock {
  let strong = 0;
  let fading = 0;
  let atRisk = 0;
  let due = 0;
  const withItems = new Set<string>();
  for (const s of states) {
    const id = String(s.userId);
    if (!learnerIds.has(id) || !s.lastReviewedAt) continue;
    const band = retentionBand(retention(s.intervalDays, s.lastReviewedAt.getTime(), nowMs));
    if (band === 'strong') strong++;
    else if (band === 'fading') fading++;
    else atRisk++;
    if (s.dueAt && s.dueAt.getTime() <= nowMs) due++;
    withItems.add(id);
  }
  return { items: strong + fading + atRisk, strong, fading, atRisk, due, learnersWithItems: withItems.size };
}

/** The class Consistency pillar: distinct answer days in the last seven. */
function consistencyBlockOf(
  attempts: ClassAttemptRow[],
  selected: LearnerCore[],
  sessions: ClassSessionRow[],
  nowMs: number,
): ClassConsistencyBlock {
  const since = nowMs - 7 * DAY_MS;
  const recent = attempts.filter((a) => a.answeredAt.getTime() >= since);
  const byUser = groupBy(recent, (a) => String(a.userId));
  const activeDays = selected.map(
    (c) => new Set((byUser.get(c.id) ?? []).map((a) => dayKey(a.answeredAt))).size,
  );
  const days: ClassDayPoint[] = [];
  for (let i = 6; i >= 0; i--) {
    const key = dayKey(new Date(nowMs - i * DAY_MS));
    days.push({
      date: key,
      learners: new Set(recent.filter((a) => dayKey(a.answeredAt) === key).map((a) => String(a.userId))).size,
    });
  }
  return {
    active7: activeDays.filter((n) => n > 0).length,
    medianActiveDays7: median(activeDays),
    sessionsPerLearner: selected.length ? round1(sessions.length / selected.length) : null,
    days,
  };
}

function bandOf(accuracy: number): ClassBand {
  return accuracy >= ACCURACY_BANDS.onTrackAt
    ? 'on_track'
    : accuracy >= ACCURACY_BANDS.watchAt
      ? 'watch'
      : 'needs_work';
}

/** Term-stable, one-way, and useless without the database id. */
function pseudonymOf(classCode: string, userId: string): string {
  const h = createHash('sha256').update(`${classCode}:${userId}`).digest('hex');
  return `learner-${h.slice(0, 4)}`;
}

function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of xs) {
    const k = key(x);
    const list = out.get(k) ?? [];
    list.push(x);
    out.set(k, list);
  }
  return out;
}

export interface ClassAttemptRow {
  userId: unknown;
  correct: boolean;
  answeredAt: Date;
  skillId?: string;
  questionId?: string;
  responseTimeMs?: number;
  reason?: string;
}

export interface ClassCoverageRow {
  userId: unknown;
  skillId: string;
  pMastery: number;
  status: SkillStatus;
  attempts: number;
  history?: Array<{ at: Date; pMastery: number }>;
  firstSeenAt?: Date | null;
  masteredAt?: Date | null;
}

export interface ClassSessionRow {
  userId: unknown;
  stage: string;
  startedAt: Date;
  endedAt?: Date | null;
  abandonedAt?: Date | null;
  summary?: { answered?: number; correct?: number; avgResponseMs?: number };
}

/** The two fields the retention estimate needs, per reviewed item. */
export interface ClassMemoryStateRow {
  userId: unknown;
  intervalDays: number;
  lastReviewedAt: Date | null;
  dueAt: Date | null;
}

export interface ClassInputs {
  classCode: string;
  learnerIds: string[];
  attempts: ClassAttemptRow[];
  coverage: ClassCoverageRow[];
  latestStages: Array<{ _id: unknown; stage: string }>;
  skillNames: Map<string, string>;
  now: Date;
}

export interface ClassReviewExtras {
  segment?: string;
  periodWeeks?: number;
  questionType?: Map<string, string>;
  sessions?: ClassSessionRow[];
  /** Stage each learner held before the window opened (stage flow). */
  stageBefore?: Map<string, string>;
  /** Most recent answer per learner, in epoch ms, across all time. */
  lastActive?: Map<string, number>;
  /** Items due now, per learner. */
  dueByUser?: Map<string, number>;
  /** Reviewed items for the cohort, for the Memory pillar's bands. */
  memoryStates?: ClassMemoryStateRow[];
  /** Size of the course map, for the Topics card's denominator. */
  skillTotal?: number;
}

export type ClassReviewInputs = ClassInputs & ClassReviewExtras;

interface LearnerCore {
  id: string;
  pseudonym: string;
  answers: number;
  correct: number;
  accuracy: number | null;
  gainPts: number | null;
  mastered: number;
  weeks: number[];
  stage: ClassStage;
  sessions: number;
  abandoned: number;
  due: number;
  newShare: number | null;
  lastActiveDays: number | null;
  flag: ClassLearnerRow['flag'];
  weakAt: Set<string>;
}

/**
 * Mastery movement inside the window. A skill that first appears in the window
 * is measured from its first point, not from zero, so a new skill cannot look
 * like a large gain on its first exposure.
 */
function masteryOf(
  coverage: ClassCoverageRow[],
  periodStart: number,
  nowMs: number,
): { gainPts: number | null; mastered: number; weeks: number[] } {
  const deltas: number[] = [];
  const weeks: number[] = [];
  let mastered = 0;

  for (const c of coverage) {
    const hist = [...(c.history ?? [])].sort((a, b) => a.at.getTime() - b.at.getTime());
    const inWindow = hist.filter((h) => {
      const t = h.at.getTime();
      return t > periodStart && t <= nowMs;
    });
    if (inWindow.length > 0) {
      const before = [...hist].reverse().find((h) => h.at.getTime() <= periodStart);
      const baseline = before ?? inWindow[0]!;
      const end = inWindow[inWindow.length - 1]!;
      deltas.push(end.pMastery - baseline.pMastery);
    }
    const masteredAt = c.masteredAt?.getTime();
    if (masteredAt !== undefined && masteredAt > periodStart && masteredAt <= nowMs) {
      mastered++;
      const first = c.firstSeenAt?.getTime();
      if (first !== undefined) weeks.push((masteredAt - first) / (7 * DAY_MS));
    }
  }

  return {
    gainPts: deltas.length ? round1((deltas.reduce((a, b) => a + b, 0) / deltas.length) * 100) : null,
    mastered,
    weeks,
  };
}

function flagOf(l: {
  lastActiveDays: number | null;
  answers: number;
  accuracy: number | null;
  newShare: number | null;
}): ClassLearnerRow['flag'] {
  if (l.lastActiveDays === null || l.lastActiveDays > 14) return 'lapsed';
  if (l.answers >= 10 && l.newShare === 0) return 'stalled';
  if (l.answers >= 5 && l.accuracy !== null && l.accuracy < ACCURACY_BANDS.watchAt) return 'needs_work';
  if (l.answers >= 10 && (l.accuracy ?? 0) >= 90 && (l.newShare ?? 100) < 10) return 'coasting';
  if (l.answers < 10) return 'new';
  return 'on_track';
}

function matchesSegment(l: LearnerCore, key: string): boolean {
  if (key === 'all') return true;
  if (key === 'activity:active') return l.lastActiveDays !== null && l.lastActiveDays <= 7;
  if (key === 'activity:lapsed') return l.lastActiveDays === null || l.lastActiveDays > 14;
  if (key === 'band:needs_work') return l.answers >= 5 && l.accuracy !== null && l.accuracy < ACCURACY_BANDS.watchAt;
  if (key === 'band:watch')
    return (
      l.answers >= 5 &&
      l.accuracy !== null &&
      l.accuracy >= ACCURACY_BANDS.watchAt &&
      l.accuracy < ACCURACY_BANDS.onTrackAt
    );
  if (key === 'band:on_track') return l.answers >= 5 && l.accuracy !== null && l.accuracy >= ACCURACY_BANDS.onTrackAt;
  if (key.startsWith('stage:')) return l.stage === key.slice('stage:'.length);
  if (key.startsWith('topic:')) return l.weakAt.has(key.slice('topic:'.length));
  return true;
}

interface TopicAgg {
  answers: number;
  wrong: number;
  users: Set<string>;
}

function aggregateTopics(rows: ClassAttemptRow[]): Map<string, TopicAgg> {
  const out = new Map<string, TopicAgg>();
  for (const a of rows) {
    const key = a.skillId ?? 'unknown';
    const t = out.get(key) ?? { answers: 0, wrong: 0, users: new Set<string>() };
    t.answers++;
    if (!a.correct) t.wrong++;
    t.users.add(String(a.userId));
    out.set(key, t);
  }
  return out;
}

/** Pure aggregation, separated from the reads so it can be unit-tested. */
export function buildClassReview(input: ClassReviewInputs): EducatorOverviewResponse {
  const { classCode, learnerIds, skillNames, now, latestStages } = input;
  const periodWeeks = clampPeriod(input.periodWeeks ?? WEEKS);
  const nowMs = now.getTime();
  const periodMs = periodWeeks * 7 * DAY_MS;
  const periodStart = nowMs - periodMs;
  const compareStart = periodStart - periodMs;

  const sessions = input.sessions ?? [];
  const stageBefore = input.stageBefore ?? new Map<string, string>();
  const lastActive = input.lastActive ?? new Map<string, number>();
  const dueByUser = input.dueByUser ?? new Map<string, number>();
  const questionType = input.questionType ?? new Map<string, string>();

  const current = input.attempts.filter((a) => {
    const t = a.answeredAt.getTime();
    return t >= periodStart && t <= nowMs;
  });
  const prior = input.attempts.filter((a) => {
    const t = a.answeredAt.getTime();
    return t >= compareStart && t < periodStart;
  });

  const currentByUser = groupBy(current, (a) => String(a.userId));
  const priorByUser = groupBy(prior, (a) => String(a.userId));

  const covByUser = groupBy(input.coverage, (c) => String(c.userId));

  const stageOf = new Map<string, ClassStage>();
  for (const s of latestStages) stageOf.set(String(s._id), s.stage as ClassStage);

  const sessionStats = new Map<string, { n: number; abandoned: number; lens: number[] }>();
  for (const s of sessions) {
    const id = String(s.userId);
    const st = sessionStats.get(id) ?? { n: 0, abandoned: 0, lens: [] };
    st.n++;
    if (s.abandonedAt && s.abandonedAt.getTime() >= periodStart) st.abandoned++;
    const answered = s.summary?.answered ?? 0;
    const avg = s.summary?.avgResponseMs ?? 0;
    if (answered > 0 && avg > 0) st.lens.push((answered * avg) / 60_000);
    sessionStats.set(id, st);
  }

  const weakBySkill = new Map<string, number>();
  for (const c of input.coverage) {
    if (c.attempts > 0 && c.status === 'weak') {
      weakBySkill.set(c.skillId, (weakBySkill.get(c.skillId) ?? 0) + 1);
    }
  }

  // ---- Per-learner cores (all learners; the segment filters them later) ----
  const cores: LearnerCore[] = learnerIds.map((id) => {
    const mine = currentByUser.get(id) ?? [];
    const mastery = masteryOf(covByUser.get(id) ?? [], periodStart, nowMs);
    const stat = sessionStats.get(id) ?? { n: 0, abandoned: 0, lens: [] };
    const last = lastActive.get(id) ?? (mine.length ? Math.max(...mine.map((a) => a.answeredAt.getTime())) : null);
    const answers = mine.length;
    const correct = mine.filter((a) => a.correct).length;
    const newCount = mine.filter((a) => a.reason === 'new_content').length;
    const lastActiveDays = last === null ? null : Math.max(0, Math.floor((nowMs - last) / DAY_MS));
    const accuracy = answers ? pct(correct, answers) : null;
    const newShare = answers ? pct(newCount, answers) : null;
    const stage = stageOf.get(id) ?? 'not_started';
    const weakAt = new Set(
      (covByUser.get(id) ?? []).filter((c) => c.attempts > 0 && c.status === 'weak').map((c) => c.skillId),
    );
    const base = { lastActiveDays, answers, accuracy, newShare };
    return {
      id,
      pseudonym: pseudonymOf(classCode, id),
      answers,
      correct,
      accuracy,
      gainPts: mastery.gainPts,
      mastered: mastery.mastered,
      weeks: mastery.weeks,
      stage,
      sessions: stat.n,
      abandoned: stat.abandoned,
      due: dueByUser.get(id) ?? 0,
      newShare,
      lastActiveDays,
      flag: flagOf(base),
      weakAt,
    };
  });

  // ---- Segments: a filter, never a person ----
  const segments: ClassSegmentOption[] = [{ key: 'all', label: 'Everyone', learners: cores.length }];
  const addSegment = (key: string, label: string, n: number) => {
    if (n > 0) segments.push({ key, label, learners: n });
  };
  addSegment(
    'activity:active',
    'Active this week',
    cores.filter((c) => c.lastActiveDays !== null && c.lastActiveDays <= 7).length,
  );
  addSegment(
    'activity:lapsed',
    'Lapsed 14+ days',
    cores.filter((c) => c.lastActiveDays === null || c.lastActiveDays > 14).length,
  );
  addSegment('band:needs_work', 'Needs work (under 50%)', cores.filter((c) => c.answers >= 5 && (c.accuracy ?? 100) < 50).length);
  addSegment(
    'band:watch',
    'Watch (50-69%)',
    cores.filter((c) => c.answers >= 5 && (c.accuracy ?? 0) >= 50 && (c.accuracy ?? 0) < 70).length,
  );
  addSegment('band:on_track', 'On track (70%+)', cores.filter((c) => c.answers >= 5 && (c.accuracy ?? 0) >= 70).length);
  for (const st of STAGE_ORDER) {
    addSegment(`stage:${st}`, STAGE_LABEL[st], cores.filter((c) => c.stage === st).length);
  }
  const topWeak = [...weakBySkill.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  for (const [skillId, n] of topWeak) {
    addSegment(`topic:${skillId}`, `Weak at ${skillNames.get(skillId) ?? skillId}`, n);
  }

  const requested = input.segment ?? 'all';
  const segment = segments.some((s) => s.key === requested) ? requested : 'all';
  const segmentLabel = segments.find((s) => s.key === segment)?.label ?? 'Everyone';

  const selected = cores.filter((c) => matchesSegment(c, segment));
  const selectedIds = new Set(selected.map((c) => c.id));

  const selCurrent = current.filter((a) => selectedIds.has(String(a.userId)));
  const selPrior = prior.filter((a) => selectedIds.has(String(a.userId)));

  // ---- Pillar 2's headline: how much of the map is opened, weak, mastered ----
  const openedSkills = new Set<string>();
  const weakSkillsSelected = new Set<string>();
  const masteredSkills = new Set<string>();
  for (const c of input.coverage) {
    if (!selectedIds.has(String(c.userId)) || c.attempts === 0) continue;
    openedSkills.add(c.skillId);
    if (c.status === 'weak') weakSkillsSelected.add(c.skillId);
    if (c.status === 'mastered') masteredSkills.add(c.skillId);
  }
  const topicSummary = {
    opened: openedSkills.size,
    total: input.skillTotal ?? openedSkills.size,
    weak: weakSkillsSelected.size,
    mastered: masteredSkills.size,
  };

  // ---- Layer 0: dose ----
  const answers = selCurrent.length;
  const answersByUser = groupBy(selCurrent, (a) => String(a.userId));
  const busiest = [...answersByUser.values()].map((rows) => rows.length).sort((a, b) => b - a);
  const top2 = busiest.slice(0, 2).reduce((a, b) => a + b, 0);
  const top2Share = answers > 0 ? Math.round((top2 / answers) * 100) : null;
  const selSessions = sessions.filter((s) => selectedIds.has(String(s.userId)));
  const sessionLens = selSessions
    .map((s) => {
      const answered = s.summary?.answered ?? 0;
      const avg = s.summary?.avgResponseMs ?? 0;
      return answered > 0 && avg > 0 ? (answered * avg) / 60_000 : null;
    })
    .filter((x): x is number => x !== null);

  const dose = {
    learners: selected.length,
    activeLearners: answersByUser.size,
    answers,
    sessions: selSessions.length,
    abandonedSessions: selSessions.filter((s) => s.abandonedAt && s.abandonedAt.getTime() >= periodStart).length,
    top2Share,
    lapsed14: selected.filter((c) => c.lastActiveDays === null || c.lastActiveDays > 14).length,
    medianSessionMinutes: median(sessionLens) === null ? null : round1(median(sessionLens)!),
  };

  // ---- Layer 1: learning ----
  const gains = selected.map((c) => c.gainPts).filter((x): x is number => x !== null);
  const weeks = selected.flatMap((c) => c.weeks);

  let movedUp = 0;
  let stayed = 0;
  let movedDown = 0;
  let neverStarted = 0;
  for (const c of selected) {
    if (c.stage === 'not_started' && c.sessions === 0) {
      neverStarted++;
      continue;
    }
    const before = stageBefore.get(c.id);
    if (!before) continue; // no baseline in the prior window: not a movement
    const from = STAGE_ORDER.indexOf(before as ClassStage);
    const to = STAGE_ORDER.indexOf(c.stage);
    if (from < 0 || to < 0 || from === to || to === STAGE_ORDER.length - 1) {
      stayed++;
    } else if (to > from) {
      movedUp++;
    } else {
      movedDown++;
    }
  }

  const learning = {
    meanGainPts: gains.length ? round1(gains.reduce((a, b) => a + b, 0) / gains.length) : null,
    medianGainPts: median(gains) === null ? null : round1(median(gains)!),
    skillsMastered: selected.reduce((a, c) => a + c.mastered, 0),
    medianWeeksPerSkill: median(weeks) === null ? null : round1(median(weeks)!),
    movedUp,
    stayed,
    movedDown,
    neverStarted,
  };

  // ---- Accuracy, demoted ----
  const correct = selCurrent.filter((a) => a.correct).length;
  const percent = answers ? pct(correct, answers) : null;
  const priorPercent = selPrior.length ? pct(selPrior.filter((a) => a.correct).length, selPrior.length) : null;
  const accuracy = {
    percent,
    deltaPts: percent !== null && priorPercent !== null ? percent - priorPercent : null,
    band: percent === null ? null : bandOf(percent),
  };

  // ---- Pillars: Memory and Consistency ----
  const memory = memoryBlockOf(input.memoryStates ?? [], selectedIds, nowMs);
  const consistency = consistencyBlockOf(input.attempts, selected, selSessions, nowMs);

  // ---- Layer 2: diagnosis ----
  const topicAgg = aggregateTopics(selCurrent);
  const priorTopicAgg = aggregateTopics(selPrior);
  const topics: ClassTopicRow[] = [...topicAgg.entries()]
    .map(([skillId, t]) => {
      const wrongShare = pct(t.wrong, t.answers);
      const p = priorTopicAgg.get(skillId);
      const priorShare = p && p.answers > 0 ? pct(p.wrong, p.answers) : null;
      return {
        skillId,
        skillName: skillNames.get(skillId) ?? skillId,
        answers: t.answers,
        wrong: t.wrong,
        wrongShare,
        learnersAttempted: t.users.size,
        learnersWeak: weakBySkill.get(skillId) ?? 0,
        deltaWrongPts: priorShare === null ? null : wrongShare - priorShare,
      };
    })
    .sort((a, b) => b.wrongShare - a.wrongShare || b.answers - a.answers);

  const modalityAgg = new Map<string, { answers: number; wrong: number }>();
  for (const a of selCurrent) {
    const type = (a.questionId && questionType.get(a.questionId)) || 'other';
    const m = modalityAgg.get(type) ?? { answers: 0, wrong: 0 };
    m.answers++;
    if (!a.correct) m.wrong++;
    modalityAgg.set(type, m);
  }
  const modalities = [...modalityAgg.entries()]
    .map(([type, m]) => ({ type, answers: m.answers, wrongShare: pct(m.wrong, m.answers) }))
    .sort((a, b) => b.answers - a.answers);

  const newAnswers = selCurrent.filter((a) => a.reason === 'new_content').length;
  const stuck = {
    topics: topics.slice(0, 6),
    modalities,
    newItemShare: answers ? pct(newAnswers, answers) : null,
    reviewOnlyLearners: selected.filter((c) => c.answers >= 10 && c.newShare === 0).length,
  };

  // ---- The weekly chart ----
  const firstKey = weekStartKey(new Date(periodStart));
  const lastKey = weekStartKey(now);
  const weekly: ClassWeekPoint[] = [];
  for (
    let t = new Date(`${firstKey}T00:00:00Z`).getTime();
    t <= new Date(`${lastKey}T00:00:00Z`).getTime();
    t += 7 * DAY_MS
  ) {
    const key = new Date(t).toISOString().slice(0, 10);
    const rows = selCurrent.filter((a) => weekStartKey(a.answeredAt) === key);
    weekly.push({
      week: key,
      activeLearners: new Set(rows.map((a) => String(a.userId))).size,
      answers: rows.length,
      accuracy: rows.length ? pct(rows.filter((a) => a.correct).length, rows.length) : null,
    });
  }
  const accuracyTrend: SeriesPoint[] = weekly
    .filter((w): w is ClassWeekPoint & { accuracy: number } => w.accuracy !== null)
    .map((w) => ({ date: w.week, value: w.accuracy }));

  // ---- Weak skills: the old summary, with the honest denominators ----
  const weakAgg = new Map<string, { weak: number; started: number; sum: number }>();
  for (const c of input.coverage) {
    if (!selectedIds.has(String(c.userId)) || c.attempts === 0) continue;
    const s = weakAgg.get(c.skillId) ?? { weak: 0, started: 0, sum: 0 };
    s.started++;
    s.sum += c.pMastery;
    if (c.status === 'weak') s.weak++;
    weakAgg.set(c.skillId, s);
  }
  const weakSkills = [...weakAgg.entries()]
    .filter(([, s]) => s.weak > 0)
    .map(([skillId, s]) => {
      const t = topicAgg.get(skillId);
      const p = priorTopicAgg.get(skillId);
      const wrongShare = t ? pct(t.wrong, t.answers) : 0;
      const priorShare = p && p.answers > 0 ? pct(p.wrong, p.answers) : null;
      return {
        skillId,
        skillName: skillNames.get(skillId) ?? skillId,
        learnersWeak: s.weak,
        learnersStarted: s.started,
        avgMasteryPercent: pct(s.sum, s.started),
        answers: t?.answers ?? 0,
        wrong: t?.wrong ?? 0,
        learnersAttempted: t?.users.size ?? 0,
        deltaWrongPts: priorShare === null ? null : wrongShare - priorShare,
      };
    })
    .sort((a, b) => b.learnersWeak - a.learnersWeak || a.avgMasteryPercent - b.avgMasteryPercent)
    .slice(0, 5);

  // ---- Stage stock (kept for the existing summary) ----
  const stageCounts = new Map<ClassStage, number>(STAGE_ORDER.map((s) => [s, 0]));
  for (const c of selected) stageCounts.set(c.stage, (stageCounts.get(c.stage) ?? 0) + 1);
  const stages = STAGE_ORDER.map((stage) => ({ stage, learners: stageCounts.get(stage) ?? 0 }));

  // ---- Layer 3: the scope's members ----
  const FLAG_RANK: Record<ClassLearnerRow['flag'], number> = {
    lapsed: 0,
    stalled: 1,
    needs_work: 2,
    coasting: 3,
    new: 4,
    on_track: 5,
  };
  const perLearner: ClassLearnerRow[] = [...selected]
    .sort(
      (a, b) =>
        FLAG_RANK[a.flag] - FLAG_RANK[b.flag] ||
        (b.lastActiveDays ?? 9999) - (a.lastActiveDays ?? 9999) ||
        a.pseudonym.localeCompare(b.pseudonym),
    )
    .map((c) => ({
      pseudonym: c.pseudonym,
      lastActiveDays: c.lastActiveDays,
      sessions: c.sessions,
      answers: c.answers,
      accuracy: c.accuracy,
      gainPts: c.gainPts,
      mastered: c.mastered,
      stage: c.stage,
      dueBacklog: c.due,
      newItemShare: c.newShare,
      flag: c.flag,
    }));

  const activeThisWeek = new Set(
    input.attempts
      .filter((a) => selectedIds.has(String(a.userId)) && a.answeredAt.getTime() >= nowMs - 7 * DAY_MS)
      .map((a) => String(a.userId)),
  ).size;

  return {
    classCode,
    learnerCount: selected.length,
    activeThisWeek,
    sentence: reviewSentence(selected.length, activeThisWeek, accuracyTrend, now, weakSkills[0]),
    periodWeeks,
    compareWeeks: periodWeeks,
    segment: { key: segment, label: segmentLabel },
    segments,
    smallSample: selected.length > 0 && selected.length < SMALL_SAMPLE,
    dose,
    memory,
    consistency,
    topics: topicSummary,
    learning,
    accuracy,
    stuck,
    perLearner,
    weekly,
    accuracyTrend,
    weakSkills,
    stages,
  };
}

/** Backwards-compatible entry point for the original overview test. */
export function buildClassOverview(input: ClassInputs): EducatorOverviewResponse {
  return buildClassReview(input);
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

function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/**
 * The review's summary. Unlike `classSentence` it names the week a figure
 * belongs to when that week is not the current one, so a class that stopped
 * practising cannot read as "this week".
 */
export function reviewSentence(
  learners: number,
  active: number,
  trend: SeriesPoint[],
  now: Date,
  hardest?: { skillName: string; learnersWeak: number },
): string {
  if (learners === 0) return 'No learners match this segment.';
  const parts = [`${learners} learner${learners === 1 ? '' : 's'} in this segment, ${active} active this week.`];
  const last = trend.at(-1);
  const prev = trend.at(-2);
  if (last) {
    const current = last.date === weekStartKey(now);
    let s = current
      ? `Accuracy is ${last.value}% this week`
      : `Accuracy was ${last.value}% in the week of ${shortDate(last.date)}`;
    if (prev) {
      const d = last.value - prev.value;
      s += d === 0 ? ', the same as the week before' : `, ${d > 0 ? 'up' : 'down'} ${Math.abs(d)} points from the week before`;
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
 * own class code; an educator can only read their own class. One window of
 * attempts feeds every layer.
 */
export async function getClassOverview(
  classCode: string,
  educatorClassCode: string | null,
  opts: { periodWeeks?: unknown; segment?: unknown; now?: Date } = {},
): Promise<EducatorOverviewResponse> {
  const code = classCode.trim().toUpperCase();
  if (!educatorClassCode || educatorClassCode.toUpperCase() !== code) {
    throw new ForbiddenError('not your class');
  }

  const now = opts.now ?? new Date();
  const periodWeeks = clampPeriod(opts.periodWeeks);
  const segment = typeof opts.segment === 'string' && opts.segment.length <= 80 ? opts.segment : 'all';

  const learners = await usersRepo.learnersInClass(code);
  const learnerIds = learners.map((u) => String(u._id));
  const since = new Date(now.getTime() - 2 * periodWeeks * 7 * DAY_MS);
  const periodStart = new Date(now.getTime() - periodWeeks * 7 * DAY_MS);

  const [
    attemptRows,
    covRows,
    latestStages,
    sessionRows,
    beforeRows,
    lastRows,
    dueRows,
    memoryRows,
    typeMap,
    skillDocs,
  ] = await Promise.all([
      learnerIds.length ? attemptsRepo.forUsersSince(learnerIds, since) : [],
      learnerIds.length ? coverageRepo.forUsers(learnerIds) : [],
      learnerIds.length ? sessionsRepo.latestStages(learnerIds) : [],
      learnerIds.length ? sessionsRepo.inWindow(learnerIds, since) : [],
      learnerIds.length ? sessionsRepo.lastBefore(learnerIds, periodStart) : [],
      learnerIds.length ? attemptsRepo.lastForUsers(learnerIds) : [],
      learnerIds.length ? memoriesRepo.dueCountForUsers(learnerIds, now) : [],
      learnerIds.length ? memoriesRepo.healthForUsers(learnerIds) : [],
      questionsRepo.typeMap(),
      skillsRepo.all(),
    ]);

  return buildClassReview({
    classCode: code,
    learnerIds,
    attempts: attemptRows as unknown as ClassAttemptRow[],
    coverage: covRows as unknown as ClassCoverageRow[],
    latestStages,
    skillNames: new Map(skillDocs.map((s) => [s._id, s.name])),
    now,
    periodWeeks,
    segment,
    questionType: typeMap,
    sessions: sessionRows as unknown as ClassSessionRow[],
    stageBefore: new Map(beforeRows.map((r) => [String(r._id), String(r.stage)])),
    lastActive: new Map(lastRows.map((r) => [String(r._id), new Date(r.last).getTime()])),
    dueByUser: new Map(dueRows.map((r) => [String(r._id), Number(r.n)])),
    memoryStates: memoryRows as unknown as ClassMemoryStateRow[],
    skillTotal: skillDocs.length,
  });
}

/** "Is this learner doing well?" in one plain sentence, no model terms. */
function learnerSentence(i: {
  answers: number;
  activeDays7: number;
  accuracy: number | null;
  gainPts: number | null;
  atRisk: number;
  items: number;
  weakest: { skillName: string; wrongShare: number } | null;
  lastActiveDays: number | null;
}): string {
  if (i.answers === 0 && i.items === 0) return 'No activity in this window yet.';
  const parts: string[] = [];
  if (i.answers === 0) {
    parts.push('No answers in this window');
  } else {
    parts.push(
      i.activeDays7 > 0
        ? `${i.answers} answers over ${i.activeDays7} of the last 7 days`
        : `${i.answers} answers this window, none in the last 7 days`,
    );
    if (i.accuracy !== null) parts[0] += `, ${i.accuracy}% right`;
  }
  let s = parts[0]!;
  if (i.gainPts !== null && i.gainPts !== 0) {
    s += `; mastery ${i.gainPts > 0 ? 'up' : 'down'} ${Math.abs(i.gainPts)} points`;
  }
  if (i.weakest) {
    s += `; ${i.weakest.skillName} is the weak spot at ${i.weakest.wrongShare}% wrong`;
  }
  if (i.atRisk > 0) {
    s += `; ${i.atRisk} of ${i.items} items are at risk`;
  }
  if (i.lastActiveDays !== null && i.lastActiveDays > 14) {
    s = `Last active ${i.lastActiveDays} days ago. ${s}`;
  }
  return `${s}.`;
}

/**
 * One learner's four pillars, resolved from the pseudonym inside the caller's
 * own class. This is the only place the educator sees item-level detail, and it
 * is deliberately per-learner-on-tap rather than preloaded for the class.
 */
export async function getClassLearner(
  classCode: string,
  educatorClassCode: string | null,
  pseudonym: string,
  opts: { periodWeeks?: unknown; now?: Date } = {},
): Promise<ClassLearnerDetailResponse> {
  const code = classCode.trim().toUpperCase();
  if (!educatorClassCode || educatorClassCode.toUpperCase() !== code) {
    throw new ForbiddenError('not your class');
  }

  const now = opts.now ?? new Date();
  const periodWeeks = clampPeriod(opts.periodWeeks);
  const nowMs = now.getTime();
  const periodMs = periodWeeks * 7 * DAY_MS;
  const since = new Date(nowMs - 2 * periodMs);

  const learners = await usersRepo.learnersInClass(code);
  const match = learners.find((u) => pseudonymOf(code, String(u._id)) === pseudonym);
  if (!match) throw new NotFoundError('learner not in this class');
  const userId = String(match._id);

  const [attemptRows, covRows, memoryRows, latestStages, lastRows, sessionRows, skillDocs] =
    await Promise.all([
      attemptsRepo.forUsersSince([userId], since),
      coverageRepo.forUsers([userId]),
      memoriesRepo.healthForUsers([userId]),
      sessionsRepo.latestStages([userId]),
      attemptsRepo.lastForUsers([userId]),
      sessionsRepo.inWindow([userId], since),
      skillsRepo.all(),
    ]);

  const attempts = attemptRows as unknown as ClassAttemptRow[];
  const coverage = covRows as unknown as ClassCoverageRow[];
  const skillNames = new Map(skillDocs.map((s) => [s._id, s.name]));

  const current = attempts.filter((a) => a.answeredAt.getTime() >= nowMs - periodMs);
  const prior = attempts.filter(
    (a) => a.answeredAt.getTime() >= nowMs - 2 * periodMs && a.answeredAt.getTime() < nowMs - periodMs,
  );

  const answers = current.length;
  const correct = current.filter((a) => a.correct).length;
  const percent = answers ? pct(correct, answers) : null;
  const priorPercent = prior.length ? pct(prior.filter((a) => a.correct).length, prior.length) : null;
  const newShare = answers ? pct(current.filter((a) => a.reason === 'new_content').length, answers) : null;

  const lastTs =
    lastRows.length > 0
      ? new Date(lastRows[0]!.last).getTime()
      : current.length
        ? Math.max(...current.map((a) => a.answeredAt.getTime()))
        : null;
  const lastActiveDays = lastTs === null ? null : Math.max(0, Math.floor((nowMs - lastTs) / DAY_MS));

  const activeDays7 = new Set(
    current.filter((a) => a.answeredAt.getTime() >= nowMs - 7 * DAY_MS).map((a) => dayKey(a.answeredAt)),
  ).size;

  const memory = memoryBlockOf(
    memoryRows as unknown as ClassMemoryStateRow[],
    new Set([userId]),
    nowMs,
  );

  const bySkill = groupBy(current, (a) => a.skillId ?? 'unknown');
  const topics: ClassLearnerTopic[] = coverage
    .filter((c) => c.attempts > 0)
    .map((c) => {
      const rows = bySkill.get(c.skillId) ?? [];
      const wrong = rows.filter((a) => !a.correct).length;
      return {
        skillId: c.skillId,
        skillName: skillNames.get(c.skillId) ?? c.skillId,
        status: c.status,
        masteryPercent: Math.round(c.pMastery * 100),
        answers: rows.length,
        wrong,
        accuracy: rows.length ? pct(rows.length - wrong, rows.length) : null,
      };
    })
    .sort(
      (a, b) =>
        Number(b.status === 'weak') - Number(a.status === 'weak') ||
        (a.accuracy ?? 101) - (b.accuracy ?? 101) ||
        b.answers - a.answers,
    );

  // The "specific words": items this learner got wrong in the window, by prompt.
  const wrongByQuestion = new Map<string, { answers: number; wrong: number }>();
  for (const a of current) {
    if (!a.questionId) continue;
    const w = wrongByQuestion.get(a.questionId) ?? { answers: 0, wrong: 0 };
    w.answers++;
    if (!a.correct) w.wrong++;
    wrongByQuestion.set(a.questionId, w);
  }
  const topWrong = [...wrongByQuestion.entries()]
    .filter(([, w]) => w.wrong > 0)
    .sort((a, b) => b[1].wrong - a[1].wrong || b[1].answers - a[1].answers)
    .slice(0, 8);
  const questionDocs = topWrong.length
    ? await questionsRepo.byIds(topWrong.map(([id]) => id))
    : [];
  const byQuestion = new Map(questionDocs.map((q) => [String(q._id), q]));
  const missed: ClassMissedItem[] = topWrong.flatMap(([questionId, w]) => {
    const q = byQuestion.get(questionId);
    if (!q) return [];
    return [
      {
        questionId,
        prompt: String(q.prompt),
        skillId: String(q.skillId),
        skillName: skillNames.get(String(q.skillId)) ?? String(q.skillId),
        answers: w.answers,
        wrong: w.wrong,
      },
    ];
  });

  const medianMs = median(current.map((a) => a.responseTimeMs ?? 0).filter((n) => n > 0));
  const sessions = sessionRows as unknown as ClassSessionRow[];
  const inPeriod = sessions.filter((s) => s.startedAt.getTime() >= nowMs - periodMs);
  const abandoned = inPeriod.filter(
    (s) => s.abandonedAt && s.abandonedAt.getTime() >= nowMs - periodMs,
  ).length;

  const stage = (latestStages[0]?.stage as ClassStage | undefined) ?? 'not_started';
  const flag = flagOf({ lastActiveDays, answers, accuracy: percent, newShare });

  const weakest = topics.find((t) => t.status === 'weak' && t.answers > 0);

  return {
    classCode: code,
    pseudonym,
    periodWeeks,
    stage,
    flag,
    lastActiveDays,
    sentence: learnerSentence({
      answers,
      activeDays7,
      accuracy: percent,
      gainPts: masteryOf(coverage, nowMs - periodMs, nowMs).gainPts,
      atRisk: memory.atRisk,
      items: memory.items,
      weakest: weakest
        ? { skillName: weakest.skillName, wrongShare: pct(weakest.wrong, weakest.answers) }
        : null,
      lastActiveDays,
    }),
    memory,
    accuracy: {
      percent,
      deltaPts: percent !== null && priorPercent !== null ? percent - priorPercent : null,
      medianMs,
    },
    consistency: {
      activeDays7,
      sessions: inPeriod.length,
      abandoned,
    },
    topics,
    missed,
  };
}
````
