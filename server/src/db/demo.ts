import type { Question } from '@fyp/shared';
import type { Env } from '../config.js';
import { questions as questionsRepo } from '../repositories/index.js';
import {
  createSession,
  finishSession,
  listTopics,
  markIntroSeen,
  submitAnswer,
} from '../services/practice.service.js';
import {
  answerQuestion,
  applyLearning,
  drawLearnerTruth,
  freshConcept,
  learnerRng,
} from '../simulation/learner.js';
import type { ConceptTruth } from '../simulation/types.js';
import {
  AttemptModel,
  CoverageModel,
  ExposureModel,
  MemoryModel,
  SessionModel,
  UserModel,
} from './models/index.js';

/**
 * Demo data (for the educator view and for showing a populated dashboard).
 * Synthetic learners from the §8.1 learner model practise day by day through
 * the REAL practice service with a back-dated clock, so every stored record
 * (sessions, attempts, memories, coverage) is exactly what the app would have
 * written. Only accounts whose Clerk id starts with `demo_` are ever deleted.
 */

const DAY_MS = 86_400_000;
const PROFILES = ['normal', 'fast', 'slow'] as const;

export interface DemoOptions {
  env: Env;
  classCode: string;
  learners: number;
  days: number;
  seed: number;
  now?: Date;
  /** Existing accounts to give the same kind of history (e.g. your own, for the dashboard). */
  extraUserIds?: string[];
}

export interface DemoResult {
  learnerIds: string[];
  sessions: number;
  answers: number;
}

/** Remove a previous run's demo learners in this class and everything they own. */
async function clearDemoClass(classCode: string): Promise<void> {
  const old = await UserModel.find({ classCode, clerkUserId: /^demo_/ }, { _id: 1 }).lean();
  const ids = old.map((u) => u._id);
  if (!ids.length) return;
  const byUser = { userId: { $in: ids } };
  await Promise.all([
    SessionModel.deleteMany(byUser),
    AttemptModel.deleteMany(byUser),
    MemoryModel.deleteMany(byUser),
    CoverageModel.deleteMany(byUser),
    ExposureModel.deleteMany(byUser),
  ]);
  await UserModel.deleteMany({ _id: { $in: ids }, clerkUserId: /^demo_/ });
}

/**
 * The answer a synthetic learner gives. Typed questions (`type: 'type'`) have
 * no options, so a wrong typed answer is a plausible misspelling rather than
 * another option.
 */
function demoAnswer(q: Question, correct: boolean, rng: () => number): string {
  if (correct) return q.answer;
  const wrong = q.options.filter((o) => o !== q.answer);
  if (wrong.length) return wrong[Math.floor(rng() * wrong.length)]!;
  return q.answer.length > 1 ? q.answer.slice(0, -1) : `${q.answer}x`;
}

/** Play `days` of practice for one account. */
async function playHistory(
  userId: string,
  learnerNo: number,
  bank: Map<string, Question>,
  opts: DemoOptions,
  now: Date,
): Promise<{ sessions: number; answers: number }> {
  const rng = learnerRng(opts.seed, learnerNo);
  const truth = drawLearnerTruth(rng, PROFILES[learnerNo % PROFILES.length]!);
  const concepts = new Map<string, ConceptTruth>();
  const order = (await listTopics(userId, now)).topics.map((t) => t.skillId);
  const uncovered: string[] = [];
  const practiceChance = 0.45 + 0.5 * rng();
  let sessions = 0;
  let answers = 0;

  for (let d = opts.days - 1; d >= 0; d--) {
    if (d !== opts.days - 1 && rng() > practiceChance) continue;
    // Evening practice, always in the past relative to `now`.
    let t = now.getTime() - d * DAY_MS - Math.round((10 + rng() * 180) * 60_000);

    let focus: string | null = null;
    const next = order.find((s) => !uncovered.includes(s));
    if (next && (uncovered.length === 0 || rng() < 0.35)) {
      await markIntroSeen(userId, next);
      uncovered.push(next);
      focus = next;
      // The lesson teaches: each item it shows is learned with the learner's
      // own learn rate (demo only; the §8 simulation has no lessons).
      for (const q of bank.values()) {
        if (q.skillId !== next || concepts.has(q.conceptId)) continue;
        const learned = rng() < truth.learnRate;
        concepts.set(
          q.conceptId,
          learned
            ? { known: true, halfLifeDays: truth.baseHalfLifeDays, lastReviewedAtMs: t }
            : freshConcept(truth),
        );
      }
    }

    const session = await createSession(userId, 'adaptive', opts.env, new Date(t), (opts.seed + learnerNo * 997 + d) >>> 0, focus);
    for (const pq of session.questions) {
      const q = bank.get(pq._id)!;
      const c = concepts.get(q.conceptId) ?? freshConcept(truth);
      const { correct, responseTimeMs } = answerQuestion(c, truth, t, rng);
      const selected = demoAnswer(q, correct, rng);
      await submitAnswer(userId, session.sessionId, q._id, selected, responseTimeMs, opts.env, new Date(t));
      concepts.set(q.conceptId, applyLearning(c, truth, correct, t, rng));
      t += responseTimeMs + 1500;
      answers++;
    }
    await finishSession(userId, session.sessionId, new Date(t));
    sessions++;
  }
  return { sessions, answers };
}

export async function generateDemoClass(opts: DemoOptions): Promise<DemoResult> {
  const now = opts.now ?? new Date();
  const classCode = opts.classCode.toUpperCase();
  await clearDemoClass(classCode);

  const bank = new Map(
    ((await questionsRepo.all()) as unknown as Question[]).map((q) => [q._id, q]),
  );
  if (!bank.size) throw new Error('the question bank is empty; run the seed first');

  const created = await UserModel.insertMany(
    Array.from({ length: opts.learners }, (_, i) => ({
      clerkUserId: `demo_${classCode}_${i + 1}`,
      email: `demo${i + 1}.${classCode.toLowerCase()}@demo.invalid`,
      displayName: `Demo learner ${i + 1}`,
      role: 'learner',
      classCode,
      dailyGoal: 20,
      createdAt: new Date(now.getTime() - opts.days * DAY_MS),
    })),
  );
  const learnerIds = created.map((u) => String(u._id));
  const accounts = [...learnerIds, ...(opts.extraUserIds ?? [])];

  // Learners are independent, so play them concurrently (fewer round-trip waits on Atlas).
  const results = await Promise.all(
    accounts.map((id, i) => playHistory(id, i + 1, bank, opts, now)),
  );
  return {
    learnerIds,
    sessions: results.reduce((s, r) => s + r.sessions, 0),
    answers: results.reduce((s, r) => s + r.answers, 0),
  };
}
