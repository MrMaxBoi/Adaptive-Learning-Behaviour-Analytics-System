import {
  DEFAULT_BKT,
  type BktParams,
  type LearnerSnapshot,
  type MemoryState,
  type Question,
  type SkillState,
  type SkillStatus,
  type StrategyName,
} from '@fyp/shared';
import {
  adaptiveStrategy,
  gradeAnswer,
  masteryStatus,
  newMemory,
  staticStrategy,
  updateMastery,
  updateMemory,
} from '../engine/index.js';
import {
  answerQuestion,
  applyLearning,
  drawLearnerTruth,
  freshConcept,
  learnerRng,
  trueRecall,
} from './learner.js';
import type {
  ConceptTruth,
  LearnerResult,
  LearnerTruth,
  SimBank,
  SimConfig,
} from './types.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const RT_SLOW_MS = 12000;
const RT_FAST_MS = 4000;
const GRADING = { fastMs: RT_FAST_MS, slowMs: RT_SLOW_MS };
/** A concept counts as "already known strongly" when true recall is high. */
const STRONG_RECALL = 0.9;
/** A concept passes the delayed post-test when true recall clears this. */
const POST_TEST_PASS = 0.5;

/**
 * In-memory mirror of the engine state the practice service persists: one
 * MemoryState per concept (SM-2) and one BKT mastery entry per skill. The
 * runner feeds this into the pure engine exactly as the service does, with no
 * DB round-trip (§8.1).
 */
interface EngineState {
  memories: Map<string, MemoryState>;
  coverage: Map<string, { pMastery: number; status: SkillStatus; attempts: number }>;
  recentlyShown: string[]; // last 2 sessions' question ids (§5.6 rule 3)
  /** per-concept last-shown epoch ms (reinforcement ordering, §5.6). */
  lastShownByConcept: Record<string, number>;
  totalAttempts: number;
  seenConcepts: Set<string>;
  /** questions answered on a concept while it was already strongly known. */
  wastedQuestions: number;
  totalQuestions: number;
}

function initEngineState(): EngineState {
  return {
    memories: new Map(),
    coverage: new Map(),
    recentlyShown: [],
    lastShownByConcept: {},
    totalAttempts: 0,
    seenConcepts: new Set(),
    wastedQuestions: 0,
    totalQuestions: 0,
  };
}

/** Build the engine's LearnerSnapshot from the in-memory state. */
function buildSnapshot(
  state: EngineState,
  bank: SimBank,
): LearnerSnapshot {
  const skills: SkillState[] = bank.skills.map((s) => {
    const cov = state.coverage.get(s._id);
    return {
      skillId: s._id,
      level: s.level,
      prerequisites: s.prerequisites,
      bkt: s.bkt,
      pMastery: cov ? cov.pMastery : null,
      status: cov ? cov.status : 'not_started',
      attempts: cov ? cov.attempts : 0,
    };
  });
  return {
    userId: 'sim',
    totalAttempts: state.totalAttempts,
    memories: [...state.memories.values()],
    skills,
    recentlyShownQuestionIds: state.recentlyShown,
    lastShownByConcept: { ...state.lastShownByConcept },
  };
}

/** Apply the engine's SM-2 + BKT updates for one answered question. */
function applyEngineUpdate(
  state: EngineState,
  q: Question,
  bkt: BktParams,
  correct: boolean,
  responseTimeMs: number,
  nowMs: number,
): void {
  const quality = gradeAnswer(correct, responseTimeMs, GRADING);

  const prior = state.memories.get(q.conceptId) ?? newMemory(q.conceptId);
  state.memories.set(q.conceptId, updateMemory(prior, quality, correct, nowMs));

  const cov = state.coverage.get(q.skillId);
  const priorPL = cov ? cov.pMastery : bkt.pInit;
  const nextPL = updateMastery(priorPL, correct, bkt);
  const attempts = (cov?.attempts ?? 0) + 1;
  state.coverage.set(q.skillId, {
    pMastery: nextPL,
    status: masteryStatus(nextPL, attempts),
    attempts,
  });

  state.totalAttempts += 1;
}

/**
 * Run one learner through one strategy for `sessions` days plus the delayed
 * post-test, returning the §8.2 metrics.
 */
export function runLearner(
  learnerId: number,
  strategyName: StrategyName,
  bank: SimBank,
  config: SimConfig,
): LearnerResult {
  const rng = learnerRng(config.seed, learnerId);
  const truth: LearnerTruth = drawLearnerTruth(rng, config.forgetterProfile);
  const strategy = strategyName === 'static' ? staticStrategy : adaptiveStrategy;

  const state = initEngineState();
  const hidden = new Map<string, ConceptTruth>(); // conceptId -> true memory
  const getHidden = (conceptId: string): ConceptTruth => {
    let c = hidden.get(conceptId);
    if (!c) {
      c = freshConcept(truth);
      hidden.set(conceptId, c);
    }
    return c;
  };
  const bktFor = (skillId: string): BktParams =>
    bank.skills.find((s) => s._id === skillId)?.bkt ?? DEFAULT_BKT;
  const qById = new Map(bank.questions.map((q) => [q._id, q]));

  const startMs = Date.UTC(2026, 0, 1);
  const recallByDay: number[] = [];

  for (let day = 0; day < config.sessions; day++) {
    const nowMs = startMs + day * DAY_MS;
    const now = new Date(nowMs);
    const snapshot = buildSnapshot(state, bank);

    // Per-session seed keeps shuffles reproducible yet varied across days.
    const sessionSeed = (config.seed ^ (learnerId << 8) ^ (day + 1)) >>> 0;
    const plan = strategy.buildSession(
      snapshot,
      bank.questions,
      now,
      config.sessionSize,
      sessionSeed,
    );

    const shownThisSession: string[] = [];
    for (let i = 0; i < plan.length; i++) {
      const q = qById.get(plan[i]!.questionId);
      if (!q) continue;
      const concept = getHidden(q.conceptId);

      // Count wasted repetition: answered while already strongly known (§8.2).
      const preRecall = trueRecall(concept, nowMs);
      state.totalQuestions += 1;
      if (preRecall >= STRONG_RECALL) state.wastedQuestions += 1;

      const { correct, responseTimeMs } = answerQuestion(concept, truth, nowMs, rng);
      applyEngineUpdate(state, q, bktFor(q.skillId), correct, responseTimeMs, nowMs);

      // Learning happens slightly after the answer within the same session.
      hidden.set(q.conceptId, applyLearning(concept, truth, correct, nowMs, rng));

      state.seenConcepts.add(q.conceptId);
      state.lastShownByConcept[q.conceptId] = nowMs;
      shownThisSession.push(q._id);
    }

    // Keep the exposure window to the last 2 sessions (§5.6 rule 3).
    state.recentlyShown = [...shownThisSession, ...state.recentlyShown].slice(
      0,
      2 * config.sessionSize,
    );

    // Sample true recall across the whole bank at end of this day (for charts).
    recallByDay.push(meanTrueRecall(hidden, bank, nowMs + DAY_MS));
  }

  // --- Delayed post-test (§8.1): 7 simulated days later, no learning ---
  const postTestMs =
    startMs + (config.sessions - 1) * DAY_MS + config.postTestDelayDays * DAY_MS;

  // Post-test recall is the learner's TRUE recall probability per concept at
  // the delayed post-test (no guess noise). A concept counts as recalled when
  // that probability clears the pass threshold — the same measure as the daily
  // recall curve, so the two are consistent (§8.2).
  let recalled = 0;
  const conceptRecalledBySkill = new Map<string, { known: number; total: number }>();
  for (const conceptId of bank.conceptIds) {
    const concept = getHidden(conceptId);
    const r = trueRecall(concept, postTestMs);
    const passed = r >= POST_TEST_PASS;
    if (passed) recalled += 1;
    const skillId = conceptToSkill(bank, conceptId);
    const agg = conceptRecalledBySkill.get(skillId) ?? { known: 0, total: 0 };
    agg.total += 1;
    if (passed) agg.known += 1;
    conceptRecalledBySkill.set(skillId, agg);
  }
  const postTestRecall = recalled / bank.conceptIds.length;

  // True mastery of a skill: every one of its concepts still recalled at the
  // delayed post-test.
  let skillsMastered = 0;
  for (const { known, total } of conceptRecalledBySkill.values()) {
    if (total > 0 && known === total) skillsMastered += 1;
  }

  const totalAnswered = state.totalQuestions;
  const questionsToMastery = skillsMastered > 0 ? totalAnswered / skillsMastered : null;
  const wastedRepetition = totalAnswered > 0 ? state.wastedQuestions / totalAnswered : 0;
  const coverage = state.seenConcepts.size / bank.conceptIds.length;

  return {
    learnerId,
    strategy: strategyName,
    postTestRecall,
    skillsMastered,
    masteredAny: skillsMastered > 0 ? 1 : 0,
    questionsToMastery,
    wastedRepetition,
    coverage,
    recallByDay,
  };
}

function meanTrueRecall(
  hidden: Map<string, ConceptTruth>,
  bank: SimBank,
  nowMs: number,
): number {
  let sum = 0;
  for (const conceptId of bank.conceptIds) {
    const c = hidden.get(conceptId);
    sum += c ? trueRecall(c, nowMs) : 0;
  }
  return sum / bank.conceptIds.length;
}

function conceptToSkill(bank: SimBank, conceptId: string): string {
  const q = bank.questions.find((x) => x.conceptId === conceptId);
  return q ? q.skillId : 'unknown';
}
