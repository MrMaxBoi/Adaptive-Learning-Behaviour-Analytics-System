import type {
  LearnerSnapshot,
  MemoryState,
  Question,
  SkillState,
  SkillStatus,
} from '@fyp/shared';
import { Types } from 'mongoose';
import { masteryStatus } from '../engine/index.js';
import {
  AttemptModel,
  CoachNoteModel,
  CoverageModel,
  ExposureModel,
  MemoryModel,
  QuestionModel,
  SessionModel,
  SkillModel,
  UserModel,
} from '../db/models/index.js';

/**
 * Data-access layer: the only code (besides seed) that touches Mongoose.
 * Services call these, never the models directly, and the engine never touches
 * the DB at all (NFR-08). The key method is `buildSnapshot`, which projects the
 * stored §4 records into the pure `LearnerSnapshot` the engine consumes (§5).
 */

export const users = {
  findByClerkId: (clerkUserId: string) => UserModel.findOne({ clerkUserId }).lean(),
  findById: (id: string) => UserModel.findById(id).lean(),
  create: (doc: Record<string, unknown>) => UserModel.create(doc),
  updateProfile: (id: string, patch: Record<string, unknown>) =>
    UserModel.findByIdAndUpdate(id, patch, { new: true }).lean(),
  /** Learners (not educators) sharing a class code (FR-54). */
  learnersInClass: (classCode: string) =>
    UserModel.find({ classCode, role: 'learner' }, { _id: 1 }).lean(),
  /** Idempotent: record that the learner finished or skipped a topic intro. */
  markUncovered: (id: string, skillId: string) =>
    UserModel.findByIdAndUpdate(
      id,
      { $addToSet: { uncoveredSkillIds: skillId } },
      { new: true },
    ).lean(),
};

export const skills = {
  all: () => SkillModel.find().lean(),
  byId: (id: string) => SkillModel.findById(id).lean(),
};

export const questions = {
  all: () => QuestionModel.find().lean(),
  byId: (id: string) => QuestionModel.findById(id).lean(),
  byIds: (ids: string[]) => QuestionModel.find({ _id: { $in: ids } }).lean(),
  /** Question id -> type, for the modality diagnosis (small, cached by Mongo). */
  typeMap: async (): Promise<Map<string, string>> => {
    const rows = await QuestionModel.find({}, { type: 1 }).lean();
    return new Map(rows.map((q) => [String(q._id), String(q.type)]));
  },
};

export const sessions = {
  create: (doc: Record<string, unknown>) => SessionModel.create(doc),
  byId: (id: string) => SessionModel.findById(id).lean(),
  /** Focus mode for a set of sessions (read models that need the context). */
  byIds: (ids: unknown[]) =>
    SessionModel.find({ _id: { $in: ids } }, { focusSkillId: 1 }).lean(),
  listForUser: (userId: string, limit = 50) =>
    SessionModel.find({ userId }).sort({ startedAt: -1 }).limit(limit).lean(),
  /** Every session for the learner, oldest first (calendar and day detail). */
  allForUser: (userId: string) =>
    SessionModel.find({ userId }).sort({ startedAt: 1 }).lean(),
  /** Sessions started in the window, for length, volume and abandonment. */
  inWindow: (userIds: string[], since: Date) =>
    SessionModel.find(
      { userId: { $in: userIds }, startedAt: { $gte: since } },
      {
        userId: 1, stage: 1, startedAt: 1, endedAt: 1, abandonedAt: 1, summary: 1, _id: 0,
      },
    ).lean(),
  /** The stage each learner held just before the window opened (stage flow). */
  lastBefore: async (userIds: string[], before: Date): Promise<Array<{ _id: unknown; stage: string }>> => {
    if (userIds.length === 0) return [];
    return SessionModel.aggregate<{ _id: unknown; stage: string }>([
      {
        $match: {
          userId: { $in: userIds.map((id) => new Types.ObjectId(id)) },
          startedAt: { $lt: before },
        },
      },
      { $sort: { startedAt: -1 } },
      { $group: { _id: '$userId', stage: { $first: '$stage' } } },
    ]);
  },
  /** The stage of each learner's most recent session. */
  latestStages: (userIds: string[]) =>
    SessionModel.aggregate<{ _id: unknown; stage: string }>([
      { $match: { userId: { $in: userIds.map((id) => new Types.ObjectId(id)) } } },
      { $sort: { startedAt: -1 } },
      { $group: { _id: '$userId', stage: { $first: '$stage' } } },
    ]),
  /** Strategy, focus and stage for a set of sessions (CSV export, FR-56). */
  byIdsForExport: (ids: unknown[]) =>
    SessionModel.find({ _id: { $in: ids } }, { strategy: 1, focusSkillId: 1, stage: 1 }).lean(),
  finish: (id: string, summary: unknown, endedAt: Date) =>
    SessionModel.findByIdAndUpdate(id, { summary, endedAt }, { new: true }).lean(),
  /** The most recent unfinished session still worth resuming, if any. */
  findActive: (userId: string, since: Date) =>
    SessionModel.findOne({
      userId,
      endedAt: null,
      abandonedAt: null,
      startedAt: { $gte: since },
    })
      .sort({ startedAt: -1 })
      .lean(),
  /** End every session still open for this learner (a new session replaces them). */
  abandonInProgress: (userId: string, at: Date) =>
    SessionModel.updateMany(
      { userId, endedAt: null, abandonedAt: null },
      { abandonedAt: at },
    ),
  abandon: (id: string, at: Date) =>
    SessionModel.findByIdAndUpdate(id, { abandonedAt: at }, { new: true }).lean(),
  /** Every session still open (not finished, not abandoned) for this learner. */
  openForUser: (userId: string) =>
    SessionModel.find({ userId, endedAt: null, abandonedAt: null }, { _id: 1 }).lean(),
  /** Delete one session row outright (used to prune a session that holds no answers). */
  delete: (id: string) => SessionModel.findByIdAndDelete(id).lean(),
  /**
   * Of the given session ids, the ones that have at least one answer recorded
   * against them. A session not in this set carries no data worth keeping.
   */
  idsWithAttempts: async (ids: unknown[]): Promise<Set<string>> => {
    if (ids.length === 0) return new Set();
    const rows = await AttemptModel.aggregate<{ _id: unknown }>([
      { $match: { sessionId: { $in: ids } } },
      { $group: { _id: '$sessionId' } },
    ]);
    return new Set(rows.map((r) => String(r._id)));
  },
};

export const attempts = {
  create: (doc: Record<string, unknown>) => AttemptModel.create(doc),
  countForUser: (userId: string) => AttemptModel.countDocuments({ userId }),
  listForUser: (userId: string) => AttemptModel.find({ userId }).sort({ answeredAt: 1 }).lean(),
  /**
   * The class view's window. Wide enough for every layer of the review: the
   * topic, modality, speed and reason analyses all come from this one read.
   */
  forUsersSince: (userIds: string[], since: Date) =>
    AttemptModel.find(
      { userId: { $in: userIds }, answeredAt: { $gte: since } },
      {
        userId: 1, correct: 1, answeredAt: 1, skillId: 1, questionId: 1,
        responseTimeMs: 1, reason: 1, _id: 0,
      },
    ).lean(),
  /** The most recent answer per learner, across all time (lapse detection). */
  lastForUsers: async (userIds: string[]): Promise<Array<{ _id: unknown; last: Date }>> => {
    if (userIds.length === 0) return [];
    return AttemptModel.aggregate<{ _id: unknown; last: Date }>([
      { $match: { userId: { $in: userIds.map((id) => new Types.ObjectId(id)) } } },
      { $group: { _id: '$userId', last: { $max: '$answeredAt' } } },
    ]);
  },
  /** Every attempt by a set of learners, oldest first (CSV export, FR-56). */
  forUsersExport: (userIds: string[]) =>
    AttemptModel.find(
      { userId: { $in: userIds } },
      {
        userId: 1, sessionId: 1, questionId: 1, skillId: 1, conceptId: 1, selected: 1,
        correct: 1, responseTimeMs: 1, quality: 1, reason: 1, answeredAt: 1, _id: 0,
      },
    )
      .sort({ answeredAt: 1 })
      .lean(),
};

export const memories = {
  forUser: (userId: string) => MemoryModel.find({ userId }).lean(),
  byConcept: (userId: string, conceptId: string) =>
    MemoryModel.findOne({ userId, conceptId }).lean(),
  upsert: (userId: string, conceptId: string, state: Partial<MemoryState>) =>
    MemoryModel.findOneAndUpdate(
      { userId, conceptId },
      { $set: toMemoryDoc(userId, conceptId, state) },
      { new: true, upsert: true },
    ).lean(),
  /** Items due now, per learner (the review backlog a class is sitting on). */
  dueCountForUsers: async (userIds: string[], now: Date): Promise<Array<{ _id: unknown; n: number }>> => {
    if (userIds.length === 0) return [];
    return MemoryModel.aggregate<{ _id: unknown; n: number }>([
      {
        $match: {
          userId: { $in: userIds.map((id) => new Types.ObjectId(id)) },
          dueAt: { $lte: now },
        },
      },
      { $group: { _id: '$userId', n: { $sum: 1 } } },
    ]);
  },
  /**
   * Every reviewed item for a cohort, with only the fields the retention
   * estimate needs. The class Memory pillar counts bands from this rather than
   * replaying each learner's answers: same estimate, one query.
   */
  healthForUsers: (userIds: string[]) =>
    MemoryModel.find(
      { userId: { $in: userIds }, lastReviewedAt: { $ne: null } },
      { userId: 1, intervalDays: 1, lastReviewedAt: 1, dueAt: 1, _id: 0 },
    ).lean(),
};

export const coverage = {
  forUser: (userId: string) => CoverageModel.find({ userId }).lean(),
  /**
   * Coverage for a cohort. The history is what makes mastery gain possible:
   * without it the class view can only show a snapshot.
   */
  forUsers: (userIds: string[]) =>
    CoverageModel.find(
      { userId: { $in: userIds } },
      {
        userId: 1, skillId: 1, pMastery: 1, status: 1, attempts: 1,
        history: 1, firstSeenAt: 1, masteredAt: 1, _id: 0,
      },
    ).lean(),
  bySkill: (userId: string, skillId: string) =>
    CoverageModel.findOne({ userId, skillId }).lean(),
  upsert: (userId: string, skillId: string, patch: Record<string, unknown>) =>
    CoverageModel.findOneAndUpdate(
      { userId, skillId },
      { $set: { userId, skillId, ...patch } },
      { new: true, upsert: true },
    ).lean(),
};

export const exposures = {
  forUser: (userId: string) => ExposureModel.find({ userId }).lean(),
  recordShown: (userId: string, questionId: string, at: Date) =>
    ExposureModel.findOneAndUpdate(
      { userId, questionId },
      { $inc: { timesShown: 1 }, $set: { lastShownAt: at } },
      { new: true, upsert: true },
    ).lean(),
};

export const coachNotes = {
  forDay: (userId: string, dayKey: string) =>
    CoachNoteModel.findOne({ userId, dayKey }).lean(),
  upsert: (userId: string, dayKey: string, doc: Record<string, unknown>) =>
    CoachNoteModel.findOneAndUpdate(
      { userId, dayKey },
      { $set: { userId, dayKey, ...doc } },
      { new: true, upsert: true },
    ).lean(),
};

/** Date <-> epoch-ms mapping at the DB boundary (engine uses numbers). */
function toMemoryDoc(
  userId: string,
  conceptId: string,
  state: Partial<MemoryState>,
): Record<string, unknown> {
  const doc: Record<string, unknown> = { userId, conceptId };
  if (state.repetitions !== undefined) doc.repetitions = state.repetitions;
  if (state.easeFactor !== undefined) doc.easeFactor = state.easeFactor;
  if (state.intervalDays !== undefined) doc.intervalDays = state.intervalDays;
  if (state.totalReviews !== undefined) doc.totalReviews = state.totalReviews;
  if (state.totalCorrect !== undefined) doc.totalCorrect = state.totalCorrect;
  if (state.lastReviewedAt !== undefined)
    doc.lastReviewedAt = state.lastReviewedAt === null ? null : new Date(state.lastReviewedAt);
  if (state.dueAt !== undefined)
    doc.dueAt = state.dueAt === null ? null : new Date(state.dueAt);
  return doc;
}

/**
 * Assemble the pure `LearnerSnapshot` (§5) from stored records. This is the
 * bridge between persistence and the clock-free engine: every Date becomes
 * epoch ms, and skill status is recomputed from the stored pMastery so the
 * snapshot is internally consistent.
 */
export async function buildSnapshot(userId: string): Promise<LearnerSnapshot> {
  const [skillDocs, memDocs, covDocs, totalAttempts, recentSessions, expDocs] =
    await Promise.all([
      skills.all(),
      memories.forUser(userId),
      coverage.forUser(userId),
      attempts.countForUser(userId),
      sessions.listForUser(userId, 2),
      exposures.forUser(userId),
    ]);

  const covBySkill = new Map(covDocs.map((c) => [c.skillId, c]));

  const skillStates: SkillState[] = skillDocs.map((s) => {
    const cov = covBySkill.get(s._id);
    const attemptsN = cov?.attempts ?? 0;
    const pMastery = cov ? cov.pMastery : null;
    const status: SkillStatus =
      cov && attemptsN > 0 ? masteryStatus(cov.pMastery, attemptsN) : 'not_started';
    return {
      skillId: s._id,
      level: s.level,
      prerequisites: s.prerequisites ?? [],
      bkt: s.bkt,
      pMastery,
      status,
      attempts: attemptsN,
    };
  });

  const memoryStates: MemoryState[] = memDocs.map((m) => ({
    conceptId: m.conceptId,
    repetitions: m.repetitions,
    easeFactor: m.easeFactor,
    intervalDays: m.intervalDays,
    lastReviewedAt: m.lastReviewedAt ? m.lastReviewedAt.getTime() : null,
    dueAt: m.dueAt ? m.dueAt.getTime() : null,
    totalReviews: m.totalReviews,
    totalCorrect: m.totalCorrect,
  }));

  const recentlyShownQuestionIds = recentSessions.flatMap((s) =>
    (s.plan ?? []).map((p) => p.questionId),
  );

  // Exposures are stored per question; the engine orders reinforcement by
  // CONCEPT (§5.6), so map each question to its concept and keep the latest
  // time any question of that concept was shown.
  const exposedIds = expDocs.map((e) => e.questionId);
  const conceptOf = new Map(
    exposedIds.length === 0
      ? []
      : (await QuestionModel.find({ _id: { $in: exposedIds } }, { conceptId: 1 }).lean()).map(
          (q) => [String(q._id), q.conceptId] as const,
        ),
  );
  const lastShownByConcept: Record<string, number> = {};
  for (const e of expDocs) {
    const conceptId = conceptOf.get(e.questionId);
    if (!conceptId) continue;
    const t = e.lastShownAt.getTime();
    if (t > (lastShownByConcept[conceptId] ?? 0)) lastShownByConcept[conceptId] = t;
  }

  return {
    userId,
    totalAttempts,
    memories: memoryStates,
    skills: skillStates,
    recentlyShownQuestionIds,
    lastShownByConcept,
  };
}

export function questionToPublic(q: Question, reason: string) {
  return {
    _id: q._id,
    skillId: q.skillId,
    conceptId: q.conceptId,
    type: q.type,
    prompt: q.prompt,
    options: q.options,
    say: q.say ?? null,
    difficulty: q.difficulty,
    reason,
  };
}
