import type { BktParams, Question, StrategyName } from '@fyp/shared';

/**
 * Simulation harness types (SPEC.md §8). The harness runs the pure engine
 * against synthetic learners whose hidden "true" state is drawn from
 * distributions that are NOT the engine's BKT/SM-2 parameters (§8.1,
 * "avoiding circularity"), so the engine must estimate a state it cannot see.
 */

/** A content skill as loaded from the bank (engine-facing projection). */
export interface SimSkill {
  _id: string;
  level: number;
  prerequisites: string[];
  bkt: BktParams;
}

/** The static bank the simulation runs against. */
export interface SimBank {
  skills: SimSkill[];
  questions: Question[];
  /** All distinct concept ids in the bank. */
  conceptIds: string[];
}

/**
 * The hidden ground truth of one simulated learner (§8.1). None of these are
 * the engine's parameters: the engine never sees them.
 */
export interface LearnerTruth {
  /** Probability a concept is acquired on a correct, deliberate exposure. */
  learnRate: number;
  /** Baseline forgetting half-life (days) at first acquisition. */
  baseHalfLifeDays: number;
  /** Multiplier the true half-life grows by per successful spaced review. */
  halfLifeGrowth: number;
  /** Probability of answering wrong while truly knowing (slip). */
  slip: number;
  /** Probability of answering right while not knowing (guess). */
  guess: number;
  /** Log-normal response-time parameters (ms). */
  rtMeanLog: number;
  rtSdLog: number;
}

/** Per-concept hidden memory of a simulated learner. */
export interface ConceptTruth {
  /** True strength in [0,1]: probability of recall right now. Decays over time. */
  known: boolean;
  /** Current true half-life (days); grows with successful spaced reviews. */
  halfLifeDays: number;
  /** Simulated epoch ms of the last correct, learning-eligible review. */
  lastReviewedAtMs: number | null;
}

/** Metrics for one learner under one strategy (§8.2). */
export interface LearnerResult {
  learnerId: number;
  strategy: StrategyName;
  /** Primary: fraction of concepts recalled on the delayed post-test. */
  postTestRecall: number;
  /** Number of skills reaching true mastery (all concepts known at post-test). */
  skillsMastered: number;
  /** 1 if the learner durably mastered at least one skill, else 0. */
  masteredAny: number;
  /**
   * Questions answered per mastered skill, or null when nothing was mastered.
   * Null (not 0) so a learner who never masters cannot read as instant mastery;
   * it is reported only over learners who reached mastery.
   */
  questionsToMastery: number | null;
  /** Fraction of questions spent on concepts already known strongly. */
  wastedRepetition: number;
  /** Fraction of the bank's concepts seen at least once. */
  coverage: number;
  /** Recall sampled at the end of each session day (for the chart). */
  recallByDay: number[];
}

/** Configuration for one simulation run (§8.1, §8.3). */
export interface SimConfig {
  learners: number;
  sessions: number;
  sessionSize: number;
  /** Simulated days between last session and the post-test (§8.1). */
  postTestDelayDays: number;
  /** Bias the forgetter population: 'normal' | 'fast' | 'slow' (§8.3). */
  forgetterProfile: 'normal' | 'fast' | 'slow';
  /** Master seed; each learner derives a per-learner seed from it. */
  seed: number;
}

export const DEFAULT_SIM_CONFIG: SimConfig = {
  learners: 100,
  sessions: 30,
  sessionSize: 10,
  postTestDelayDays: 7,
  forgetterProfile: 'normal',
  seed: 20260101,
};
