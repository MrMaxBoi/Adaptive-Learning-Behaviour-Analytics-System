import { mulberry32 } from '../engine/index.js';
import type { ConceptTruth, LearnerTruth, SimConfig } from './types.js';

/**
 * Synthetic learner model (SPEC.md §8.1). A learner has a hidden true
 * knowledge state per concept; learning follows a per-learner learn rate,
 * forgetting a per-learner, per-concept true half-life that grows with
 * successful spaced reviews, and answers carry slip/guess noise. None of these
 * are the engine's BKT/SM-2 parameters — that separation is what avoids
 * circularity (§8.1).
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Box-Muller standard normal from a uniform PRNG. */
function stdNormal(rng: () => number): number {
  const u1 = Math.max(rng(), 1e-12);
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Sample from a triangular-ish range via uniform; clamped. */
function uniform(rng: () => number, lo: number, hi: number): number {
  return lo + (hi - lo) * rng();
}

/**
 * Draw one learner's hidden truth. `profile` biases the forgetting population
 * for the §8.3 sensitivity check (fast vs. slow forgetters).
 */
export function drawLearnerTruth(
  rng: () => number,
  profile: SimConfig['forgetterProfile'],
): LearnerTruth {
  // Forgetter profile shifts the base half-life distribution.
  const halfLifeRange: Record<SimConfig['forgetterProfile'], [number, number]> = {
    fast: [0.5, 1.5],
    normal: [1.0, 3.0],
    slow: [2.5, 5.0],
  };
  const [hlLo, hlHi] = halfLifeRange[profile];

  return {
    learnRate: uniform(rng, 0.45, 0.85),
    baseHalfLifeDays: uniform(rng, hlLo, hlHi),
    halfLifeGrowth: uniform(rng, 1.6, 2.4),
    slip: uniform(rng, 0.05, 0.15),
    guess: uniform(rng, 0.2, 0.3),
    rtMeanLog: Math.log(uniform(rng, 3500, 9000)),
    rtSdLog: uniform(rng, 0.3, 0.6),
  };
}

/** Fresh hidden state for a concept the learner has never acquired. */
export function freshConcept(truth: LearnerTruth): ConceptTruth {
  return { known: false, halfLifeDays: truth.baseHalfLifeDays, lastReviewedAtMs: null };
}

/**
 * True probability the learner recalls a concept at `nowMs` (§8.1 forgetting,
 * half-life form matching §5.3 but driven by the learner's TRUE half-life):
 *   p = 2 ^ (-t / h)   if ever acquired, else 0.
 */
export function trueRecall(concept: ConceptTruth, nowMs: number): number {
  if (!concept.known || concept.lastReviewedAtMs === null) return 0;
  const t = (nowMs - concept.lastReviewedAtMs) / DAY_MS;
  if (t <= 0) return 1;
  return Math.pow(2, -t / Math.max(concept.halfLifeDays, 0.25));
}

/**
 * Simulate answering one question on `conceptId` at `nowMs`. Returns whether
 * the learner answered correctly and the sampled response time (ms). Applies
 * slip/guess noise against the current true recall probability.
 */
export function answerQuestion(
  concept: ConceptTruth,
  truth: LearnerTruth,
  nowMs: number,
  rng: () => number,
): { correct: boolean; responseTimeMs: number } {
  const recall = trueRecall(concept, nowMs);
  const knows = rng() < recall;
  const correct = knows ? rng() >= truth.slip : rng() < truth.guess;

  // Response time: faster when the learner truly knows; log-normal noise.
  const base = Math.exp(truth.rtMeanLog + truth.rtSdLog * stdNormal(rng));
  const factor = knows ? 0.7 : 1.3;
  const responseTimeMs = Math.max(400, Math.round(base * factor));
  return { correct, responseTimeMs };
}

/**
 * Apply learning after an exposure (§8.1). Acquisition happens on a correct,
 * deliberate answer with probability `learnRate`. A successful spaced review
 * (already known and reviewed after a gap) grows the true half-life.
 */
export function applyLearning(
  concept: ConceptTruth,
  truth: LearnerTruth,
  correct: boolean,
  nowMs: number,
  rng: () => number,
): ConceptTruth {
  const wasKnown = concept.known && concept.lastReviewedAtMs !== null;
  let known = concept.known;
  let halfLifeDays = concept.halfLifeDays;

  if (correct) {
    if (!known) {
      // First acquisition is probabilistic (learn rate). On acquisition the
      // concept consolidates to its base half-life (the forgetting curve is
      // re-anchored at `nowMs` below).
      if (rng() < truth.learnRate) {
        known = true;
        halfLifeDays = truth.baseHalfLifeDays;
      }
    } else {
      // Successful review consolidates further. A spaced review (reviewed after
      // a real gap) grows the half-life more than a same-day repeat — the
      // spacing effect: distributed practice beats massed practice.
      const gapDays =
        concept.lastReviewedAtMs === null
          ? 0
          : (nowMs - concept.lastReviewedAtMs) / DAY_MS;
      const growth = gapDays >= 0.5 ? truth.halfLifeGrowth : 1.1;
      halfLifeDays = halfLifeDays * growth;
    }
  }

  // The forgetting curve is re-anchored at `nowMs` whenever the concept is
  // known and this exposure reinforced it (a correct answer). A wrong answer
  // does not re-anchor, so the concept keeps decaying from its last success —
  // and a lapse on an unknown concept leaves it unlearned.
  const reinforced = known && correct;
  const lastReviewedAtMs = reinforced ? nowMs : concept.lastReviewedAtMs;
  void wasKnown;
  return { known, halfLifeDays, lastReviewedAtMs };
}

/** Deterministic per-learner PRNG derived from the master seed. */
export function learnerRng(masterSeed: number, learnerId: number): () => number {
  // Mix the two so consecutive learners don't share correlated streams.
  return mulberry32((masterSeed ^ (learnerId * 0x9e3779b1)) >>> 0);
}
