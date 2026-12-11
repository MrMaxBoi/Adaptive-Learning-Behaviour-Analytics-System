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
