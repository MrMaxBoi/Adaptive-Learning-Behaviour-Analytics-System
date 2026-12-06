import type { TodayPlan } from '@fyp/shared';
import { DEFAULT_SESSION_SIZE } from '@fyp/shared';
import { users as usersRepo } from '../repositories/index.js';
import { getSummary } from './dashboard.service.js';
import { listTopics } from './practice.service.js';

/**
 * GET /dashboard/today. The Home hero needs one decision, not a verdict list:
 * what is due, what it will cost in minutes, and which new topic follows.
 * Everything here is derived from the same reads the dashboard already uses.
 */

/** A review is not just response time: reading the prompt and feedback adds. */
const REVIEW_FLOOR_MS = 7_000;
const FEEDBACK_MS = 2_000;
/** One lesson step is a slice of the topic, not its whole bank. */
const LESSON_SLICE = 5;
const LESSON_MS_PER_QUESTION = 20_000;

export async function getTodayPlan(
  userId: string,
  now = new Date(),
  timeZone?: string,
): Promise<TodayPlan> {
  const [summary, topicsResponse, user] = await Promise.all([
    getSummary(userId, now, timeZone),
    listTopics(userId, now),
    usersRepo.findById(userId),
  ]);
  const topics = topicsResponse.topics;
  const dailyGoal = (user as { dailyGoal?: number | null } | null)?.dailyGoal ?? null;

  const dueToday = summary.revisionProgress.data.dueToday;
  const overdue = summary.revisionProgress.data.overdue;
  const due = dueToday + overdue;
  const doneToday = summary.revisionProgress.data.doneToday;
  const streakDays = summary.highlights.streakDays;

  const reviewTopic =
    [...topics]
      .filter((t) => t.dueCount > 0)
      .sort((a, b) => b.dueCount - a.dueCount || a.name.localeCompare(b.name))[0] ?? null;

  const nextTopic =
    topics
      .filter((t) => !t.uncovered && t.hasIntro && !t.recommendedLater)
      .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))[0] ?? null;

  const lessonQuestions = nextTopic ? Math.min(nextTopic.questionCount, LESSON_SLICE) : 0;
  const lesson = nextTopic
    ? {
        skillId: nextTopic.skillId,
        name: nextTopic.name,
        questions: lessonQuestions,
        minutes: Math.max(2, Math.ceil((lessonQuestions * LESSON_MS_PER_QUESTION) / 60_000)),
      }
    : null;

  const medianMs = summary.responseTime.data.at(-1)?.value ?? 4_000;
  const perReview = Math.max(medianMs, REVIEW_FLOOR_MS) + FEEDBACK_MS;
  // A practice session takes at most DEFAULT_SESSION_SIZE questions. The hero
  // shows the true backlog (`due`) but the button and minutes must describe
  // what this session will actually do.
  const plannedReviews = Math.min(due, DEFAULT_SESSION_SIZE);
  const estimateMinutes = plannedReviews
    ? Math.max(2, Math.ceil((plannedReviews * perReview) / 60_000))
    : 0;

  const state: TodayPlan['state'] =
    due > 0 ? 'reviews' : lesson ? 'lesson' : doneToday > 0 ? 'done' : 'rest';

  return {
    state,
    due,
    plannedReviews,
    overdue,
    doneToday,
    dailyGoal,
    estimateMinutes,
    streakDays,
    reviewTopic: reviewTopic
      ? { skillId: reviewTopic.skillId, name: reviewTopic.name, due: reviewTopic.dueCount }
      : null,
    lesson,
  };
}
