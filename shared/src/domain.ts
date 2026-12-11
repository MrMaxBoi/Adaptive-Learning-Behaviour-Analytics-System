import { z } from 'zod';

/**
 * Domain schemas, derived strictly from SPEC.md §4 (the eight collections).
 * These are the canonical shapes shared by client and server. The engine
 * consumes a projection of these (see snapshot.ts).
 */

export const Role = z.enum(['learner', 'educator']);
export type Role = z.infer<typeof Role>;

export const SkillStatus = z.enum([
  'not_started',
  'weak',
  'developing',
  'mastered',
]);
export type SkillStatus = z.infer<typeof SkillStatus>;

export const SelectionReason = z.enum([
  'due_review',
  'weak_skill',
  'new_content',
  'reinforcement',
  /** A second look at a question the same session got wrong. */
  'redo',
]);
export type SelectionReason = z.infer<typeof SelectionReason>;

/**
 * `redo` replays the questions a finished session got wrong. It is a strategy
 * so the plan, the resume card and the history all keep one vocabulary; the
 * engine never plans with it.
 */
export const StrategyName = z.enum(['adaptive', 'static', 'redo']);
export type StrategyName = z.infer<typeof StrategyName>;

/**
 * §4.1 `users`.
 *
 * DEVIATION FROM SPEC §9 / NFR-04: identity is delegated to Clerk (Google
 * login) rather than email/password + bcrypt. The spec's `passwordHash` field
 * is therefore absent and replaced by `clerkUserId` (the external subject id).
 * NFR-05 (a learner reads only their own data; educator role gating) still
 * holds and is enforced server-side from the verified Clerk subject + role.
 */
export const User = z.object({
  _id: z.string(),
  clerkUserId: z.string(),
  email: z.string().email(),
  displayName: z.string(),
  role: Role,
  classCode: z.string().nullable(),
  dailyGoal: z.number().int().positive().nullable(),
  /** When the first-run intro was finished or skipped; null = never seen. */
  onboardedAt: z.coerce.date().nullable(),
  /** When the learner accepted the Terms and Privacy Policy, and which version. */
  termsAcceptedAt: z.coerce.date().nullable(),
  termsVersion: z.string().nullable(),
  /** Skills whose intro the learner has finished or skipped ("uncovered"). */
  uncoveredSkillIds: z.array(z.string()).default([]),
  createdAt: z.coerce.date(),
});
export type User = z.infer<typeof User>;

export const Stage = z.enum([
  'cold_start',
  'foundation_building',
  'core_practice',
  'adaptive_review',
  'advanced_expansion',
]);
export type Stage = z.infer<typeof Stage>;

/** §5.4 per-skill BKT parameters. */
export const BktParams = z.object({
  pInit: z.number().min(0).max(1),
  pTransit: z.number().min(0).max(1),
  pSlip: z.number().min(0).max(1),
  pGuess: z.number().min(0).max(1),
});
export type BktParams = z.infer<typeof BktParams>;

/**
 * A short teaching intro shown before a topic's exercises. One card is one
 * slide: the thing to learn (`display`), how it reads, an optional meaning, a
 * one-line memory tip, and the text the browser speaks (defaults to display).
 */
export const IntroCard = z.object({
  display: z.string().min(1),
  reading: z.string().min(1),
  meaning: z.string().optional(),
  tip: z.string().min(1).max(200),
  say: z.string().optional(),
});
export type IntroCard = z.infer<typeof IntroCard>;

export const SkillIntro = z.object({
  summary: z.string().min(1).max(240),
  cards: z.array(IntroCard).min(1).max(10),
});
export type SkillIntro = z.infer<typeof SkillIntro>;

/** §4.2 `skills`. */
export const Skill = z.object({
  _id: z.string(),
  name: z.string(),
  topic: z.string(),
  level: z.number().int(),
  prerequisites: z.array(z.string()),
  bkt: BktParams,
  intro: SkillIntro.nullable().optional(),
});
export type Skill = z.infer<typeof Skill>;

/** §4.3 `questions`. */
/**
 * Question formats. All of them end in one answer string that is right or
 * wrong, plus a response time, so the engine treats them the same (§5.1).
 *  - mcq: pick one of 4 (kana -> romaji, romaji -> kana, word <-> meaning)
 *  - listen: hear `say` (device speech), pick one of 4
 *  - lookalike: pick one of 4 kana that look alike
 *  - build: tap the kana tiles in `options` in order to spell `answer`
 *  - type: type the romaji (no options); see romaji.ts for what counts
 */
export const QuestionType = z.enum(['mcq', 'listen', 'lookalike', 'build', 'type']);
export type QuestionType = z.infer<typeof QuestionType>;

export const Question = z.object({
  _id: z.string(),
  skillId: z.string(),
  conceptId: z.string(),
  type: QuestionType,
  prompt: z.string(),
  /** 4 choices, the tiles for `build`, or none for `type`. */
  options: z.array(z.string()).max(12),
  /** Japanese text the device reads aloud (listen). */
  say: z.string().nullable().optional(),
  /** Other typed answers that count as right (type). Server only. */
  accept: z.array(z.string()).optional(),
  answer: z.string(),
  explanation: z.string(),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});
export type Question = z.infer<typeof Question>;

/** §4.6 `memories` (Table 8). */
export const Memory = z.object({
  userId: z.string(),
  conceptId: z.string(),
  repetitions: z.number().int().nonnegative(),
  easeFactor: z.number(),
  intervalDays: z.number().nonnegative(),
  lastReviewedAt: z.coerce.date().nullable(),
  dueAt: z.coerce.date().nullable(),
  totalReviews: z.number().int().nonnegative(),
  totalCorrect: z.number().int().nonnegative(),
});
export type Memory = z.infer<typeof Memory>;

/** §4.7 `knowledgecoverage`. */
export const KnowledgeCoverage = z.object({
  userId: z.string(),
  skillId: z.string(),
  pMastery: z.number().min(0).max(1),
  status: SkillStatus,
  attempts: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  firstSeenAt: z.coerce.date().nullable(),
  masteredAt: z.coerce.date().nullable(),
  history: z.array(
    z.object({ at: z.coerce.date(), pMastery: z.number().min(0).max(1) }),
  ),
});
export type KnowledgeCoverage = z.infer<typeof KnowledgeCoverage>;

/** §4.5 `attempts` (subset used by the engine for grading). */
export const Attempt = z.object({
  userId: z.string(),
  sessionId: z.string(),
  questionId: z.string(),
  skillId: z.string(),
  conceptId: z.string(),
  selected: z.string(),
  correct: z.boolean(),
  responseTimeMs: z.number().nonnegative(),
  quality: z.number().int().min(0).max(5),
  reason: SelectionReason,
  answeredAt: z.coerce.date(),
});
export type Attempt = z.infer<typeof Attempt>;

/** §4.4 `sessions`. */
export const SessionPlanItem = z.object({
  questionId: z.string(),
  reason: SelectionReason,
});
export type SessionPlanItem = z.infer<typeof SessionPlanItem>;

export const SessionSummary = z.object({
  answered: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  avgResponseMs: z.number().nonnegative(),
});
export type SessionSummary = z.infer<typeof SessionSummary>;

export const PracticeSession = z.object({
  _id: z.string(),
  userId: z.string(),
  strategy: StrategyName,
  /** Topic focus (learner-chosen skill); null for a full session. */
  focusSkillId: z.string().nullable().default(null),
  stage: Stage,
  plan: z.array(SessionPlanItem),
  startedAt: z.coerce.date(),
  endedAt: z.coerce.date().nullable(),
  /** Set when an unfinished session was discarded (kept for analytics). */
  abandonedAt: z.coerce.date().nullable().default(null),
  summary: SessionSummary,
});
export type PracticeSession = z.infer<typeof PracticeSession>;

/** §4.8 `questionexposures`. */
export const QuestionExposure = z.object({
  userId: z.string(),
  questionId: z.string(),
  timesShown: z.number().int().nonnegative(),
  lastShownAt: z.coerce.date(),
});
export type QuestionExposure = z.infer<typeof QuestionExposure>;
