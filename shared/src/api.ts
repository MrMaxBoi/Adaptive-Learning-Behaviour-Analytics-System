import { z } from 'zod';
import { QuestionType, Role, SelectionReason, SkillIntro, SkillStatus, Stage, StrategyName } from './domain.js';

/**
 * API request/response contracts, derived from SPEC.md §9. Shared so the
 * client and server validate identical shapes. The uniform error envelope is
 * `{ error: { code, message } }` (§9).
 */

export const ApiError = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});
export type ApiError = z.infer<typeof ApiError>;

/** GET /me and profile update (FR-03). */
export const MeResponse = z.object({
  _id: z.string(),
  email: z.string().email(),
  displayName: z.string(),
  role: Role,
  classCode: z.string().nullable(),
  dailyGoal: z.number().int().positive().nullable(),
  /** When the first-run intro was finished or skipped. Null = show it now. */
  onboardedAt: z.string().nullable(),
  /** When the Terms/Privacy were accepted, and the version accepted. */
  termsAcceptedAt: z.string().nullable(),
  termsVersion: z.string().nullable(),
});
export type MeResponse = z.infer<typeof MeResponse>;

export const UpdateProfileRequest = z.object({
  displayName: z.string().min(1).max(80).optional(),
  dailyGoal: z.number().int().positive().max(500).optional(),
  /** Join a class (FR-54). Empty string or null leaves the class. */
  classCode: z
    .string()
    .trim()
    .max(24)
    .regex(/^[A-Za-z0-9-]*$/, 'letters, digits and dashes only')
    .nullable()
    .optional(),
});
export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequest>;

/**
 * POST /me/onboarding. Completes the first-run flow in one call: it records
 * the chosen name and daily goal, then marks the intro as seen. Both fields
 * are optional because skipping completes the intro without changing them.
 */
export const OnboardingRequest = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  dailyGoal: z.number().int().positive().max(500).optional(),
  /** True only when the learner ticked the terms box; the server stamps date + version. */
  acceptTerms: z.boolean().optional(),
});
export type OnboardingRequest = z.infer<typeof OnboardingRequest>;

/** POST /practice/sessions (FR-40..43). */
export const CreateSessionRequest = z.object({
  strategy: StrategyName.optional(), // defaults to 'adaptive'
  /** Topic focus: restrict the session to one skill. Omit for a full session. */
  focusSkillId: z.string().min(1).max(64).optional(),
  /**
   * Redo the questions a finished session got wrong. Set instead of a strategy:
   * the server replays that session's misses, in their original order, and
   * refuses a redo of a redo.
   */
  redoOf: z.string().min(1).max(64).optional(),
});
export type CreateSessionRequest = z.infer<typeof CreateSessionRequest>;

/** A question as delivered to the client: no answer/explanation leaked up front. */
export const PublicQuestion = z.object({
  _id: z.string(),
  skillId: z.string(),
  conceptId: z.string(),
  type: QuestionType,
  prompt: z.string(),
  options: z.array(z.string()).max(12),
  say: z.string().nullable().optional(),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  reason: SelectionReason,
  /** Why the engine picked it and what the answer will change (defined below). */
  context: z.lazy(() => QuestionContext).optional(),
});
export type PublicQuestion = z.infer<typeof PublicQuestion>;

export const CreateSessionResponse = z.object({
  sessionId: z.string(),
  strategy: StrategyName,
  /** The focused skill, or null for a full session. */
  focusSkillId: z.string().nullable(),
  questions: z.array(PublicQuestion),
});
export type CreateSessionResponse = z.infer<typeof CreateSessionResponse>;

/**
 * An unfinished session the learner can pick up again. The server is the
 * source of truth: a reload, a second device or a closed tab all find the same
 * plan, because the session (and every answer already given) is persisted.
 */
export const ActiveSession = z.object({
  sessionId: z.string(),
  strategy: StrategyName,
  /** The focused skill, or null for a mixed session. */
  focusSkillId: z.string().nullable(),
  /** Display name for the focused skill; null for a mixed session. */
  focusName: z.string().nullable(),
  /** The full plan, in order. `index` is the first question without an answer. */
  questions: z.array(PublicQuestion),
  index: z.number().int().nonnegative(),
  answered: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  startedAt: z.string(),
});
export type ActiveSession = z.infer<typeof ActiveSession>;

export const ActiveSessionResponse = z.object({
  /** null when nothing is in progress (or the session is older than 24 hours). */
  session: ActiveSession.nullable(),
});
export type ActiveSessionResponse = z.infer<typeof ActiveSessionResponse>;

/** POST /practice/sessions/:id/abandon */
export const AbandonSessionResponse = z.object({ abandoned: z.boolean() });
export type AbandonSessionResponse = z.infer<typeof AbandonSessionResponse>;

/** GET /practice/topics: the units a learner can choose to focus on. */
export const TopicOption = z.object({
  skillId: z.string(),
  name: z.string(),
  topic: z.string(),
  level: z.number().int(),
  status: SkillStatus,
  /** Mastery estimate as a whole percent, or null if never practised. */
  masteryPercent: z.number().int().min(0).max(100).nullable(),
  questionCount: z.number().int().nonnegative(),
  /** Concepts in this skill currently due for review. */
  dueCount: z.number().int().nonnegative(),
  /** True when prerequisites aren't mastered yet; still selectable. */
  recommendedLater: z.boolean(),
  /** The learner has finished this topic's intro, or practised it. */
  uncovered: z.boolean(),
  hasIntro: z.boolean(),
});
export type TopicOption = z.infer<typeof TopicOption>;

export const TopicsResponse = z.object({
  topics: z.array(TopicOption),
  /** "All topics" draws only from uncovered topics; 0 means it is locked. */
  uncoveredCount: z.number().int().nonnegative(),
});
export type TopicsResponse = z.infer<typeof TopicsResponse>;

/** GET /practice/topics/:skillId/intro */
export const IntroResponse = z.object({
  skillId: z.string(),
  name: z.string(),
  intro: SkillIntro.nullable(),
});
export type IntroResponse = z.infer<typeof IntroResponse>;

/** POST /practice/topics/:skillId/intro-seen */
export const IntroSeenResponse = z.object({ uncoveredCount: z.number().int().nonnegative() });
export type IntroSeenResponse = z.infer<typeof IntroSeenResponse>;

/** POST /practice/sessions/:id/answers (FR-10..30). */
export const SubmitAnswerRequest = z.object({
  questionId: z.string(),
  selectedOption: z.string(),
  responseTimeMs: z.number().nonnegative(),
});
export type SubmitAnswerRequest = z.infer<typeof SubmitAnswerRequest>;

export const SubmitAnswerResponse = z.object({
  correct: z.boolean(),
  correctAnswer: z.string(),
  explanation: z.string(),
  /** Type it: wrong, but one letter away from the answer. */
  close: z.boolean().optional(),
  /** What the scheduler just did with this item (the "Adapted" line). */
  adapted: z
    .lazy(() =>
      z.object({
        /** Gap before this answer in days; null the first time the item is seen. */
        gapBefore: z.number().nonnegative().nullable(),
        gapAfter: z.number().nonnegative(),
        grade: AnswerGrade,
        dueAt: z.string(),
      }),
    )
    .optional(),
});
export type SubmitAnswerResponse = z.infer<typeof SubmitAnswerResponse>;

/** POST /practice/sessions/:id/finish (FR-12). */
export const FinishSessionResponse = z.object({
  /** The plan behind the session; `redo` is a second look at an earlier session's misses. */
  strategy: StrategyName,
  answered: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  avgResponseMs: z.number().nonnegative(),
  /** What the engine did this session, for the summary. */
  engine: z
    .object({
      /** Items that came back because they were due. */
      cameBack: z.number().int().nonnegative(),
      /** Items whose gap grew, biggest change first (up to 3). */
      grew: z.array(z.object({ name: z.string(), before: z.number(), after: z.number() })),
      grewCount: z.number().int().nonnegative(),
      /** Items missed on their last answer: back tomorrow. */
      reset: z.array(z.string()),
      newItems: z.number().int().nonnegative(),
      weakTopic: z.object({ name: z.string(), count: z.number().int().positive() }).nullable(),
    })
    .optional(),
});
export type FinishSessionResponse = z.infer<typeof FinishSessionResponse>;

/* ------------------------------------------------------------------ *
 * Dashboard contracts (SPEC.md §7, FR-50..52).
 *
 * Every metric carries a chart-ready `data` payload AND a plain-language
 * `sentence` (FR-51, NFR-07): learner-facing text never exposes raw
 * probabilities, ease factors, or stage names. The server's insight service
 * produces the sentences; the client only renders them.
 * ------------------------------------------------------------------ */

/** A single point on a time series (ISO date + value). */
export const SeriesPoint = z.object({
  date: z.string(), // YYYY-MM-DD
  value: z.number(),
});
export type SeriesPoint = z.infer<typeof SeriesPoint>;

/** Topic-mastery bar: one per skill, coloured by status (FR-50). */
export const MasteryBar = z.object({
  skillId: z.string(),
  skillName: z.string(),
  status: SkillStatus,
  /** 0..100 for the bar height; derived from pMastery server-side. */
  percent: z.number().min(0).max(100),
});
export type MasteryBar = z.infer<typeof MasteryBar>;

/** Weak concept row, lowest retention first (FR-50). */
export const WeakConcept = z.object({
  conceptId: z.string(),
  /** The topic the concept belongs to, so the UI can start a focused session. */
  skillId: z.string().nullable(),
  label: z.string(),
  band: z.enum(['strong', 'fading', 'at_risk']),
});
export type WeakConcept = z.infer<typeof WeakConcept>;

/** A dashboard metric: a chart payload plus its plain-language sentence. */
export const Metric = <T extends z.ZodTypeAny>(data: T) =>
  z.object({ sentence: z.string(), data });

/** GET /dashboard/summary — the 7 proposal metrics (FR-50, FR-51). */
export const DashboardSummaryResponse = z.object({
  overallAccuracy: Metric(
    z.object({ percent: z.number().min(0).max(100), trend: z.array(SeriesPoint) }),
  ),
  topicMastery: Metric(z.array(MasteryBar)),
  retentionTrend: Metric(z.array(SeriesPoint)),
  weakConcepts: Metric(z.array(WeakConcept)),
  responseTime: Metric(z.array(SeriesPoint)),
  revisionProgress: Metric(
    z.object({
      dueToday: z.number().int().nonnegative(),
      doneToday: z.number().int().nonnegative(),
      overdue: z.number().int().nonnegative(),
    }),
  ),
  learningHistory: Metric(
    z.array(
      z.object({
        sessionId: z.string(),
        startedAt: z.string(),
        strategy: StrategyName,
        /** The focused topic, or null for a mixed ("All topics") session. */
        focusSkillId: z.string().nullable(),
        answered: z.number().int().nonnegative(),
        accuracy: z.number().min(0).max(100),
      }),
    ),
  ),
  /**
   * Mastery over time per topic: the last mastery value (0-100) on each day
   * the topic was practised, over the last 28 days. Topics are ordered by
   * most recently practised. Built from each topic's stored mastery history.
   */
  masteryOverTime: Metric(
    z.array(
      z.object({
        skillId: z.string(),
        skillName: z.string(),
        points: z.array(SeriesPoint),
      }),
    ),
  ),
  /** Headline numbers with comparisons, for the "Today" tier. */
  highlights: z.object({
    streakDays: z.number().int().nonnegative(),
    questionsThisWeek: z.number().int().nonnegative(),
    questionsLastWeek: z.number().int().nonnegative(),
    /** Whole percent, or null when there were no answers that week. */
    accuracyThisWeek: z.number().min(0).max(100).nullable(),
    accuracyLastWeek: z.number().min(0).max(100).nullable(),
    /** Questions answered per day for the last 56 days (oldest first, zeros included). */
    activity: z.array(SeriesPoint),
  }),
});
export type DashboardSummaryResponse = z.infer<typeof DashboardSummaryResponse>;

/**
 * GET /dashboard/today — the one real daily plan behind the Home hero.
 * `state` is the whole machine: reviews first, then a lesson, then done/rest.
 */
export const TodayPlan = z.object({
  state: z.enum(['reviews', 'lesson', 'done', 'rest']),
  due: z.number().int().nonnegative(),
  /** How many of `due` this session will actually take (the session cap). */
  plannedReviews: z.number().int().nonnegative(),
  overdue: z.number().int().nonnegative(),
  doneToday: z.number().int().nonnegative(),
  /** The learner's saved daily target, or null when none is set (FR-03). */
  dailyGoal: z.number().int().positive().nullable(),
  /** Whole minutes for the review stage; 0 when nothing is due. */
  estimateMinutes: z.number().int().nonnegative(),
  streakDays: z.number().int().nonnegative(),
  reviewTopic: z
    .object({
      skillId: z.string(),
      name: z.string(),
      due: z.number().int().nonnegative(),
    })
    .nullable(),
  lesson: z
    .object({
      skillId: z.string(),
      name: z.string(),
      questions: z.number().int().nonnegative(),
      minutes: z.number().int().nonnegative(),
    })
    .nullable(),
});
export type TodayPlan = z.infer<typeof TodayPlan>;

/** One step of the coach's strand. `kind` decides which route opens. */
export const CoachPick = z.object({
  kind: z.enum(['review', 'lesson', 'drill']),
  skillId: z.string(),
  label: z.string(),
  meta: z.string(),
  why: z.string(),
  minutes: z.number().int().nonnegative(),
});
export type CoachPick = z.infer<typeof CoachPick>;

/**
 * GET /dashboard/coach — a persisted note, not a per-reload generation.
 * `remainingRegenerations` is what the button is allowed to spend today.
 */
export const CoachNoteResponse = z.object({
  dayKey: z.string(),
  headline: z.string(),
  evidence: z.string(),
  picks: z.array(CoachPick),
  generatedAt: z.string(),
  source: z.enum(['ai', 'rules']),
  remainingRegenerations: z.number().int().nonnegative(),
});
export type CoachNoteResponse = z.infer<typeof CoachNoteResponse>;

/** GET /dashboard/next-up — "what to review next" with reasons (FR-52). */
export const NextUpItem = z.object({
  conceptId: z.string(),
  label: z.string(),
  reason: SelectionReason,
  /** Plain-language reason shown to the learner (NFR-07). */
  reasonText: z.string(),
});
export type NextUpItem = z.infer<typeof NextUpItem>;

export const NextUpResponse = z.object({
  sentence: z.string(),
  items: z.array(NextUpItem),
});
export type NextUpResponse = z.infer<typeof NextUpResponse>;

/** GET /dashboard/insight (§6): 2-3 sentences of guidance. */
export const InsightResponse = z.object({
  sentences: z.array(z.string()).min(1).max(3),
  /** 'ai' = written by the LLM; 'template' = deterministic fallback. */
  source: z.enum(['ai', 'template']),
  generatedAt: z.string(),
});
export type InsightResponse = z.infer<typeof InsightResponse>;

/** GET /dashboard/projection (FR-53): forward recall for the weakest concepts. */
export const ProjectionResponse = z.object({
  sentence: z.string(),
  /** Day offsets the series are sampled at, e.g. [0, 1, 3, 7, 14]. */
  days: z.array(z.number().int().nonnegative()),
  concepts: z.array(
    z.object({
      conceptId: z.string(),
      skillId: z.string().nullable(),
      label: z.string(),
      /** Whole-percent recall estimate at each entry of `days`. */
      points: z.array(z.number().min(0).max(100)),
      /** Days until recall drops below the forgotten line, or null if beyond the window. */
      forgetInDays: z.number().int().nonnegative().nullable(),
    }),
  ),
});
export type ProjectionResponse = z.infer<typeof ProjectionResponse>;

/**
 * GET /dashboard/items: one row per concept in the bank, for the Memory and
 * Accuracy pillar pages and the per-topic page. Unseen concepts are included
 * (with `seen: false`) so a topic page can list every item it teaches.
 */
export const ItemDetail = z.object({
  conceptId: z.string(),
  label: z.string(),
  /** The item in Japanese script (e.g. "き", "ちち"), when the bank has it. */
  display: z.string().nullable().optional(),
  skillId: z.string(),
  skillName: z.string(),
  seen: z.boolean(),
  /** Predicted recall right now, 0..100, or null if never reviewed. */
  recall: z.number().min(0).max(100).nullable(),
  band: z.enum(['strong', 'fading', 'at_risk']).nullable(),
  lastSeenAt: z.string().nullable(),
  /** First answer on this item, or null if never answered. */
  firstSeenAt: z.string().nullable(),
  /** Whole days until recall drops below 50% (0 = already), or null if beyond 14 days / never reviewed. */
  fadesInDays: z.number().int().nonnegative().nullable(),
  /** Whole days until the next review; negative means overdue. */
  dueInDays: z.number().int().nullable(),
  attempts: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  accuracy: z.number().min(0).max(100).nullable(),
  medianResponseMs: z.number().nonnegative().nullable(),
});
export type ItemDetail = z.infer<typeof ItemDetail>;

export const ItemsResponse = z.object({ items: z.array(ItemDetail) });
export type ItemsResponse = z.infer<typeof ItemsResponse>;

/**
 * GET /dashboard/memory: the Memory page. Every seen item grouped by what
 * it needs, its full answer history replayed through the scheduler, a worked
 * example of the engine's rules, the next session's mix, and the on-time vs
 * late check measured from the learner's own reviews.
 */
export const AnswerGrade = z.enum(['wrong', 'slow', 'normal', 'fast']);
export type AnswerGrade = z.infer<typeof AnswerGrade>;

/** How a review sat against its due date: first sight, before, on time (<= 1 day after), a bit late (1-2 days), late (2+ days). */
export const ReviewTiming = z.enum(['first', 'early', 'on_time', 'slightly_late', 'late']);
export type ReviewTiming = z.infer<typeof ReviewTiming>;

export const MemoryBadge = z.enum(['due', 'missed', 'soon', 'strong']);
export type MemoryBadge = z.infer<typeof MemoryBadge>;

export const MemoryHistoryStep = z.object({
  at: z.string(),
  correct: z.boolean(),
  grade: AnswerGrade,
  responseTimeMs: z.number().nonnegative(),
  timing: ReviewTiming,
  /** Gap the scheduler set after this answer, in days. */
  gapAfterDays: z.number().nonnegative(),
  /** Ease after this answer. */
  ease: z.number(),
});
export type MemoryHistoryStep = z.infer<typeof MemoryHistoryStep>;

export const MemoryItem = z.object({
  conceptId: z.string(),
  label: z.string(),
  /** The item in Japanese script (e.g. "き", "ちち"), when the bank has it. */
  display: z.string().nullable(),
  skillId: z.string(),
  skillName: z.string(),
  group: z.enum(['now', 'soon', 'strong']),
  badge: MemoryBadge,
  /** Memory estimate right now, whole percent. */
  recall: z.number().min(0).max(100),
  gapDays: z.number().nonnegative(),
  ease: z.number(),
  dueAt: z.string().nullable(),
  /** Whole days until due (0 = today, negative = overdue). */
  dueInDays: z.number().int().nullable(),
  attempts: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  medianResponseMs: z.number().nonnegative().nullable(),
  /** Plain sentence: why the item is in its group. */
  why: z.string(),
  history: z.array(MemoryHistoryStep),
});
export type MemoryItem = z.infer<typeof MemoryItem>;

const TimingGroup = z.object({
  reviews: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  /** Mean memory estimate at the moment of those reviews, whole percent, or null. */
  expected: z.number().min(0).max(100).nullable(),
});

/**
 * "This app vs a fixed course": the learner's current items run forward for
 * `days` days under the app's schedule and under the static baseline order,
 * with the same memory estimate for both. Index d of every array is day d
 * (0 = today), sampled at the start of the day before that day's reviews.
 */
export const MemoryRace = z.object({
  days: z.number().int().positive(),
  /** Questions a day both copies answer (the learner's own average). */
  perDay: z.number().int().positive(),
  /** Questions in the fixed course before it loops round. */
  courseLength: z.number().int().positive(),
  items: z.array(
    z.object({
      conceptId: z.string(),
      name: z.string(),
      /** Memory estimate (%) per day. */
      app: z.array(z.number()),
      course: z.array(z.number()),
      /** Counted as remembered that day: estimate 50%+ and not waiting to be answered right after a miss. */
      appOn: z.array(z.boolean()),
      courseOn: z.array(z.boolean()),
      /** Days on which the item came back. */
      appReviews: z.array(z.number().int()),
      courseReviews: z.array(z.number().int()),
    }),
  ),
  app: z.object({ remembered: z.array(z.number().int()), reviews: z.number().int().nonnegative() }),
  course: z.object({ remembered: z.array(z.number().int()), reviews: z.number().int().nonnegative() }),
});
export type MemoryRace = z.infer<typeof MemoryRace>;

export const MemoryPageResponse = z.object({
  items: z.array(MemoryItem),
  /** Null when there is nothing to compare yet. */
  race: MemoryRace.nullable(),
  /** The item the engine walkthrough uses as its worked example, or null. */
  exampleId: z.string().nullable(),
  session: z.object({
    stage: Stage,
    shares: z.object({ review: z.number(), weak: z.number(), new: z.number(), reinforcement: z.number() }),
    size: z.number().int().positive(),
    dueNow: z.array(z.string()),
    weakTopics: z.array(z.string()),
  }),
  timing: z.object({
    status: z.enum(['working', 'unclear', 'too_early']),
    onTime: TimingGroup,
    late: TimingGroup,
    /** Reviews needed in each group before a comparison is shown. */
    minReviews: z.number().int().positive(),
  }),
  rules: z.object({ fastMs: z.number(), slowMs: z.number(), initialEase: z.number(), minEase: z.number() }),
});
export type MemoryPageResponse = z.infer<typeof MemoryPageResponse>;

/**
 * GET /dashboard/verdicts: one verdict per pillar (Memory, Topics, Accuracy,
 * Habits). Status words come from fixed thresholds (server-side), so the same
 * data always gets the same word. Headlines and sentences are learner-safe
 * (NFR-07); the client only renders them.
 */
export const VerdictStatus = z.enum(['good', 'watch', 'act', 'new']);
export type VerdictStatus = z.infer<typeof VerdictStatus>;

export const Verdict = z.object({
  status: VerdictStatus,
  headline: z.string(),
  meaning: z.string(),
  /** One reference point: vs last week, vs goal, vs studying once, or pace. */
  comparison: z.string().nullable(),
  action: z.object({ label: z.string(), to: z.string() }),
  /** Plain-language rule behind the status word, for the ⓘ. */
  rule: z.string(),
});
export type Verdict = z.infer<typeof Verdict>;

/** One item named in an accuracy finding, with the topic it lives in. */
export const DiagnosisItem = z.object({
  conceptId: z.string(),
  label: z.string(),
  display: z.string().nullable(),
  skillId: z.string(),
  skillName: z.string(),
});
export type DiagnosisItem = z.infer<typeof DiagnosisItem>;

/**
 * Where the answer came from: an "All topics" session or a focused one, named
 * after the topic. Null when the session row is missing.
 */
export const SessionContext = z.object({
  mode: z.enum(['mixed', 'focused']),
  skillName: z.string().nullable(),
});
export type SessionContext = z.infer<typeof SessionContext>;

/**
 * One item inside a finding, so every count on the page can be opened down to
 * the answers behind it. `count` is how many times this finding applies to the
 * item; the rest are the item's stats inside the same window.
 */
export const ItemFinding = DiagnosisItem.extend({
  count: z.number().int().positive(),
  attempts: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  accuracy: z.number().min(0).max(100).nullable(),
  medianMs: z.number().nonnegative().nullable(),
  /** The last answer that produced this finding. */
  lastAt: z.string(),
  /** The session that answer came from, so "which lesson?" is answerable. */
  lastSession: SessionContext.nullable(),
  /** Last correct answer ever, so "forgotten" has a date to point at. */
  lastCorrectAt: z.string().nullable(),
});
export type ItemFinding = z.infer<typeof ItemFinding>;

/** A look-alike pair: `expected` was asked and `chosen` was answered instead. */
export const ConfusionPair = z.object({
  expected: DiagnosisItem,
  chosen: DiagnosisItem,
  count: z.number().int().positive(),
  lastAt: z.string(),
  /** Median time of the wrong answers in this pair. */
  medianMs: z.number().nonnegative().nullable(),
  lastSession: SessionContext.nullable(),
});
export type ConfusionPair = z.infer<typeof ConfusionPair>;

/** One practised day in the hero's line. Only days with answers are sent. */
export const DailyAccuracy = z.object({
  /** Local YYYY-MM-DD. */
  date: z.string(),
  answered: z.number().int().positive(),
  correct: z.number().int().nonnegative(),
  accuracy: z.number().min(0).max(100),
});
export type DailyAccuracy = z.infer<typeof DailyAccuracy>;

/**
 * GET /dashboard/accuracy — the diagnosis behind the Accuracy & speed page:
 * accuracy in a recent window against the one before it, the daily line, and
 * every cause with the items behind it. Counts, not verdicts.
 */
export const AccuracyDiagnosisResponse = z.object({
  windowDays: z.number().int().positive(),
  /** `new` = no answers yet; `too_early` = fewer than 10 in the window. */
  status: z.enum(['new', 'too_early', 'ready']),
  /** The accuracy band for the window; null while the sample is too small. */
  band: z.enum(['on_track', 'watch', 'needs_work']).nullable(),
  /** The band thresholds, so the page never hardcodes them. */
  rules: z.object({ onTrackAt: z.number(), watchAt: z.number() }),
  recent: z.object({
    answers: z.number().int().nonnegative(),
    correct: z.number().int().nonnegative(),
    accuracy: z.number().min(0).max(100).nullable(),
    medianMs: z.number().nonnegative().nullable(),
    /** Share of correct answers at or under the fast line for their format. */
    quickShare: z.number().min(0).max(100).nullable(),
  }),
  previous: z.object({
    answers: z.number().int().nonnegative(),
    correct: z.number().int().nonnegative(),
    accuracy: z.number().min(0).max(100).nullable(),
    medianMs: z.number().nonnegative().nullable(),
  }),
  /** recent - previous; null when either side has no answers. */
  delta: z.object({
    accuracy: z.number().nullable(),
    medianMs: z.number().nullable(),
  }),
  /** Lifetime totals, so the hero can keep all-time as a footnote. */
  allTime: z.object({
    answers: z.number().int().nonnegative(),
    correct: z.number().int().nonnegative(),
    accuracy: z.number().min(0).max(100).nullable(),
  }),
  /** The last 14 practised days, oldest first. */
  daily: z.array(DailyAccuracy),
  /** Answers lost in the window, of any cause. */
  misses: z.number().int().nonnegative(),
  causes: z.object({
    confusion: z.object({
      count: z.number().int().nonnegative(),
      /** The same count in the window before, for the movement beside it. */
      previousCount: z.number().int().nonnegative(),
      pairs: z.array(ConfusionPair),
    }),
    forgotten: z.object({
      count: z.number().int().nonnegative(),
      previousCount: z.number().int().nonnegative(),
      items: z.array(ItemFinding),
    }),
    careless: z.object({
      count: z.number().int().nonnegative(),
      previousCount: z.number().int().nonnegative(),
      items: z.array(ItemFinding),
    }),
    unlearned: z.object({
      count: z.number().int().nonnegative(),
      previousCount: z.number().int().nonnegative(),
      items: z.array(ItemFinding),
    }),
  }),
  slow: z.object({
    count: z.number().int().nonnegative(),
    previousCount: z.number().int().nonnegative(),
    items: z.array(ItemFinding),
  }),
});
export type AccuracyDiagnosisResponse = z.infer<typeof AccuracyDiagnosisResponse>;

/**
 * GET /dashboard/habits/calendar — one row per day, in the learner's time
 * zone, so a month grid and the streak agree on where a day starts.
 */
export const HabitDay = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  questions: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  sessions: z.number().int().nonnegative(),
});
export type HabitDay = z.infer<typeof HabitDay>;

export const HabitCalendarResponse = z.object({
  /** Oldest day in the returned window. */
  from: z.string(),
  /** Today, in the learner's time zone. */
  to: z.string(),
  /** First day with any answer, so the UI never offers empty pre-history. */
  firstActivity: z.string().nullable(),
  days: z.array(HabitDay),
});
export type HabitCalendarResponse = z.infer<typeof HabitCalendarResponse>;

const HabitSession = z.object({
  sessionId: z.string(),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
  mode: z.enum(['focused', 'mixed']),
  focusSkillId: z.string().nullable(),
  focusSkillName: z.string().nullable(),
  answered: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  accuracy: z.number().min(0).max(100),
  /** The Accuracy page's bands, so a session is coloured the same way here. */
  band: z.enum(['on_track', 'watch', 'needs_work']),
  /** Sum of the answers' response times, so idle time never counts as study. */
  activeMs: z.number().int().nonnegative(),
});

const HabitTopic = z.object({
  skillId: z.string(),
  skillName: z.string(),
  questions: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  accuracy: z.number().min(0).max(100),
  band: z.enum(['on_track', 'watch', 'needs_work']),
});

const HabitMistake = z.object({
  conceptId: z.string(),
  label: z.string(),
  display: z.string().nullable(),
  skillName: z.string(),
  /** How many times it was missed that day. */
  count: z.number().int().positive(),
});

/**
 * One answered question in a day, oldest first. The day sheet groups this by
 * session and by topic, so a session can be read question by question without
 * a second request. `answer` is only ever sent for a question already answered.
 */
export const HabitAttempt = z.object({
  questionId: z.string(),
  sessionId: z.string(),
  skillId: z.string(),
  conceptId: z.string(),
  /** The item's face (Japanese) or, when it has none, its reading. */
  label: z.string(),
  display: z.string().nullable(),
  prompt: z.string(),
  type: QuestionType,
  selected: z.string(),
  answer: z.string(),
  correct: z.boolean(),
  responseTimeMs: z.number().nonnegative(),
  answeredAt: z.string(),
});
export type HabitAttempt = z.infer<typeof HabitAttempt>;

/** GET /dashboard/habits/day/:date — what actually happened on one day. */
export const HabitDayDetailResponse = z.object({
  date: z.string(),
  questions: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  accuracy: z.number().min(0).max(100).nullable(),
  activeMs: z.number().int().nonnegative(),
  /** Answers the planner marked `new_content`, and everything else. */
  newQuestions: z.number().int().nonnegative(),
  reviewQuestions: z.number().int().nonnegative(),
  sessions: z.array(HabitSession),
  topics: z.array(HabitTopic),
  mistakes: z.array(HabitMistake),
  /** Every answer that day, for the session and topic drill-downs. */
  attempts: z.array(HabitAttempt),
});
export type HabitDayDetailResponse = z.infer<typeof HabitDayDetailResponse>;

const TimelineItem = z.object({ conceptId: z.string(), label: z.string(), skillId: z.string(), days: z.number().int().nullable() });

export const VerdictsResponse = z.object({
  memory: Verdict.extend({
    health: z.object({
      strong: z.number().int().nonnegative(),
      fading: z.number().int().nonnegative(),
      atRisk: z.number().int().nonnegative(),
    }),
    kept: z.number().int().nonnegative(),
    seen: z.number().int().nonnegative(),
    /** Estimate: items still remembered if each had been studied once with no reviews. */
    studiedOnce: z.number().int().nonnegative().nullable(),
    timeline: z.object({
      now: z.array(TimelineItem),
      week: z.array(TimelineItem),
      safe: z.array(TimelineItem),
    }),
    learnedThisWeek: z.number().int().nonnegative(),
    learnedLastWeek: z.number().int().nonnegative(),
  }),
  topics: Verdict.extend({
    opened: z.number().int().nonnegative(),
    mastered: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
    /** Estimated weeks to master the rest of the current group, or null. */
    paceWeeks: z.number().nonnegative().nullable(),
    paceGroup: z.string().nullable(),
  }),
  accuracy: Verdict.extend({
    overall: z.number().min(0).max(100),
    firstWeek: z.number().min(0).max(100).nullable(),
    worst: z.object({ skillId: z.string(), name: z.string(), percent: z.number() }).nullable(),
  }),
  habits: Verdict.extend({
    activeDays7: z.number().int().nonnegative(),
    daysSinceLast: z.number().int().nonnegative().nullable(),
    goal: z.number().int().nonnegative().nullable(),
    doneToday: z.number().int().nonnegative(),
  }),
});
export type VerdictsResponse = z.infer<typeof VerdictsResponse>;

/** GET /educator/classes/:code/overview (FR-54, §7.3). Aggregates only. */
export const ClassStage = z.enum([...Stage.options, 'not_started']);
export type ClassStage = z.infer<typeof ClassStage>;

/** The Accuracy page's bands, so a class figure colours the same way. */
export const ClassBand = z.enum(['on_track', 'watch', 'needs_work']);
export type ClassBand = z.infer<typeof ClassBand>;

/** One option in the scope selector. A segment is a filter, never a person. */
export const ClassSegmentOption = z.object({
  key: z.string(),
  label: z.string(),
  learners: z.number().int().nonnegative(),
});
export type ClassSegmentOption = z.infer<typeof ClassSegmentOption>;

/** One week of the participation chart. A week with no answers is a gap. */
export const ClassWeekPoint = z.object({
  week: z.string(),
  activeLearners: z.number().int().nonnegative(),
  answers: z.number().int().nonnegative(),
  accuracy: z.number().min(0).max(100).nullable(),
});
export type ClassWeekPoint = z.infer<typeof ClassWeekPoint>;

/** The one-word state the class table shows for a learner. */
export const ClassFlag = z.enum(['lapsed', 'stalled', 'needs_work', 'coasting', 'new', 'on_track']);
export type ClassFlag = z.infer<typeof ClassFlag>;

/** One anonymised learner. `pseudonym` is term-stable and cannot be reversed. */
export const ClassLearnerRow = z.object({
  pseudonym: z.string(),
  lastActiveDays: z.number().int().nonnegative().nullable(),
  sessions: z.number().int().nonnegative(),
  answers: z.number().int().nonnegative(),
  accuracy: z.number().min(0).max(100).nullable(),
  gainPts: z.number().nullable(),
  mastered: z.number().int().nonnegative(),
  stage: ClassStage,
  dueBacklog: z.number().int().nonnegative(),
  newItemShare: z.number().min(0).max(100).nullable(),
  flag: ClassFlag,
});
export type ClassLearnerRow = z.infer<typeof ClassLearnerRow>;

export const ClassTopicRow = z.object({
  skillId: z.string(),
  skillName: z.string(),
  answers: z.number().int().nonnegative(),
  wrong: z.number().int().nonnegative(),
  wrongShare: z.number().min(0).max(100),
  learnersAttempted: z.number().int().nonnegative(),
  learnersWeak: z.number().int().nonnegative(),
  /** Change in wrong-share against the prior period; positive = worse. */
  deltaWrongPts: z.number().nullable(),
});
export type ClassTopicRow = z.infer<typeof ClassTopicRow>;

export const ClassModalityRow = z.object({
  type: z.string(),
  answers: z.number().int().nonnegative(),
  wrongShare: z.number().min(0).max(100),
});
export type ClassModalityRow = z.infer<typeof ClassModalityRow>;

/**
 * The class's Memory pillar: item counts in the same three bands the Memory
 * page uses. Items, not answers -- an item is what can be forgotten.
 */
export const ClassMemoryBlock = z.object({
  items: z.number().int().nonnegative(),
  strong: z.number().int().nonnegative(),
  fading: z.number().int().nonnegative(),
  atRisk: z.number().int().nonnegative(),
  due: z.number().int().nonnegative(),
  learnersWithItems: z.number().int().nonnegative(),
});
export type ClassMemoryBlock = z.infer<typeof ClassMemoryBlock>;

/** One day of the class's seven-day strip: how many learners answered. */
export const ClassDayPoint = z.object({
  date: z.string(),
  learners: z.number().int().nonnegative(),
});
export type ClassDayPoint = z.infer<typeof ClassDayPoint>;

/** The class Topics pillar: how much of the course is opened, and how much is weak. */
export const ClassTopicSummary = z.object({
  opened: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  weak: z.number().int().nonnegative(),
  mastered: z.number().int().nonnegative(),
});
export type ClassTopicSummary = z.infer<typeof ClassTopicSummary>;

/**
 * The Consistency pillar. `medianActiveDays7` is the median learner's distinct
 * answer days in the last seven, so one daily learner cannot carry the class.
 */
export const ClassConsistencyBlock = z.object({
  active7: z.number().int().nonnegative(),
  medianActiveDays7: z.number().nullable(),
  sessionsPerLearner: z.number().nullable(),
  days: z.array(ClassDayPoint),
});
export type ClassConsistencyBlock = z.infer<typeof ClassConsistencyBlock>;

export const EducatorOverviewResponse = z.object({
  classCode: z.string(),
  /** Learners in the selected segment (the whole class for `all`). */
  learnerCount: z.number().int().nonnegative(),
  /** Learners with at least one answer in the last 7 days. */
  activeThisWeek: z.number().int().nonnegative(),
  sentence: z.string(),
  /** The window the figures cover, and what they are compared against. */
  periodWeeks: z.number().int().positive(),
  compareWeeks: z.number().int().positive(),
  segment: z.object({ key: z.string(), label: z.string() }),
  segments: z.array(ClassSegmentOption),
  /** More than one learner but fewer than five: read as description, not comparison. */
  smallSample: z.boolean(),

  /** Layer 0 -- dose. Answers are a denominator, never a headline. */
  dose: z.object({
    learners: z.number().int().nonnegative(),
    activeLearners: z.number().int().nonnegative(),
    answers: z.number().int().nonnegative(),
    sessions: z.number().int().nonnegative(),
    abandonedSessions: z.number().int().nonnegative(),
    /** Share of answers from the two busiest learners; null with no answers. */
    top2Share: z.number().min(0).max(100).nullable(),
    lapsed14: z.number().int().nonnegative(),
    medianSessionMinutes: z.number().nonnegative().nullable(),
  }),

  /** Pillar 1 -- what the class can still recall. */
  memory: ClassMemoryBlock,

  /** Pillar 4 -- whether the habit is holding, learner by learner. */
  consistency: ClassConsistencyBlock,

  /** Pillar 2 -- the course map at class level. */
  topics: ClassTopicSummary,

  /** Layer 1 -- learning. The outcomes, not the setpoint. */
  learning: z.object({
    meanGainPts: z.number().nullable(),
    medianGainPts: z.number().nullable(),
    skillsMastered: z.number().int().nonnegative(),
    medianWeeksPerSkill: z.number().nonnegative().nullable(),
    movedUp: z.number().int().nonnegative(),
    stayed: z.number().int().nonnegative(),
    movedDown: z.number().int().nonnegative(),
    neverStarted: z.number().int().nonnegative(),
  }),

  /** Accuracy, demoted: the adaptive engine targets a band by design. */
  accuracy: z.object({
    percent: z.number().min(0).max(100).nullable(),
    deltaPts: z.number().nullable(),
    band: ClassBand.nullable(),
  }),

  /** Layer 2 -- diagnosis. */
  stuck: z.object({
    topics: z.array(ClassTopicRow),
    modalities: z.array(ClassModalityRow),
    newItemShare: z.number().min(0).max(100).nullable(),
    reviewOnlyLearners: z.number().int().nonnegative(),
  }),

  /** Layer 3 -- the scope selector's members, oldest activity first. */
  perLearner: z.array(ClassLearnerRow),

  /** Participation and accuracy per week, for the chart. */
  weekly: z.array(ClassWeekPoint),

  // ---- Kept for the existing summary and the day-one page ----
  /** Class accuracy per week (week-start date, whole percent); empty weeks omitted. */
  accuracyTrend: z.array(SeriesPoint),
  /** Up to 5 skills the most learners are weak at. */
  weakSkills: z.array(
    z.object({
      skillId: z.string(),
      skillName: z.string(),
      learnersWeak: z.number().int().nonnegative(),
      learnersStarted: z.number().int().nonnegative(),
      avgMasteryPercent: z.number().min(0).max(100),
      answers: z.number().int().nonnegative(),
      wrong: z.number().int().nonnegative(),
      learnersAttempted: z.number().int().nonnegative(),
      deltaWrongPts: z.number().nullable(),
    }),
  ),
  /** Learners per stage, from the stage of each learner's latest session. */
  stages: z.array(z.object({ stage: ClassStage, learners: z.number().int().nonnegative() })),
});
export type EducatorOverviewResponse = z.infer<typeof EducatorOverviewResponse>;

/** One topic in a single learner's drill-down. */
export const ClassLearnerTopic = z.object({
  skillId: z.string(),
  skillName: z.string(),
  status: SkillStatus,
  masteryPercent: z.number().min(0).max(100),
  answers: z.number().int().nonnegative(),
  wrong: z.number().int().nonnegative(),
  accuracy: z.number().min(0).max(100).nullable(),
});
export type ClassLearnerTopic = z.infer<typeof ClassLearnerTopic>;

/** A question this learner got wrong, with its prompt -- the "specific word". */
export const ClassMissedItem = z.object({
  questionId: z.string(),
  prompt: z.string(),
  skillId: z.string(),
  skillName: z.string(),
  answers: z.number().int().nonnegative(),
  wrong: z.number().int().nonnegative(),
});
export type ClassMissedItem = z.infer<typeof ClassMissedItem>;

/**
 * GET /educator/classes/:code/learners/:pseudonym. One learner's four pillars,
 * resolved from the pseudonym inside the caller's own class. Item-level detail
 * is visible to the educator; the account is never named.
 */
export const ClassLearnerDetailResponse = z.object({
  classCode: z.string(),
  pseudonym: z.string(),
  periodWeeks: z.number().int().positive(),
  stage: ClassStage,
  flag: ClassFlag,
  lastActiveDays: z.number().int().nonnegative().nullable(),
  /** "Is this learner doing well?", in one plain sentence. */
  sentence: z.string(),
  memory: ClassMemoryBlock,
  accuracy: z.object({
    percent: z.number().min(0).max(100).nullable(),
    deltaPts: z.number().nullable(),
    medianMs: z.number().nonnegative().nullable(),
  }),
  consistency: z.object({
    activeDays7: z.number().int().nonnegative(),
    sessions: z.number().int().nonnegative(),
    abandoned: z.number().int().nonnegative(),
  }),
  topics: z.array(ClassLearnerTopic),
  /** The items this learner missed most in the window, by prompt. */
  missed: z.array(ClassMissedItem),
});
export type ClassLearnerDetailResponse = z.infer<typeof ClassLearnerDetailResponse>;

/**
 * Practice: why the engine put a question in the session, shown by the reason
 * chip. `kind` picks the "Because -> So the app" picture; `item` is the same
 * read model as the Memory page (null for an item never seen before).
 */
export const QuestionKind = z.enum(['missed', 'due', 'weak_topic', 'new', 'refresh', 'redo']);
export type QuestionKind = z.infer<typeof QuestionKind>;

export const QuestionContext = z.object({
  kind: QuestionKind,
  item: MemoryItem.nullable(),
  /** Gap (days) the scheduler would set on a right answer (normal speed) and on a wrong one. */
  ifRightDays: z.number().nonnegative(),
  ifWrongDays: z.number().nonnegative(),
  /** Weak topic: its mastery and how many questions this session gives it. */
  topic: z.object({ masteryPercent: z.number().int().min(0).max(100).nullable(), extra: z.number().int().nonnegative() }).nullable(),
  /** New items: position among this session's new items (1-based) and how many there are. */
  newIndex: z.number().int().positive().nullable(),
  newCount: z.number().int().nonnegative(),
});
export type QuestionContext = z.infer<typeof QuestionContext>;
