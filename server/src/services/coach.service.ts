import { createHash } from 'node:crypto';
import {
  DEFAULT_SESSION_SIZE,
  type CoachNoteResponse,
  type CoachPick,
  type TodayPlan,
  type TopicOption,
} from '@fyp/shared';
import {
  attempts as attemptsRepo,
  coachNotes as notesRepo,
  sessions as sessionsRepo,
} from '../repositories/index.js';
import { ConflictError, listTopics } from './practice.service.js';
import { dayKeyIn } from './time.js';
import { getTodayPlan } from './today.service.js';

/**
 * GET /dashboard/coach. The note is persisted per learner per day, so a reload
 * reads it instead of calling the model. A changed fingerprint regenerates it;
 * the button also regenerates, at most twice a day.
 *
 * For now the note is rules-based (`source: 'rules'`). The response shape is
 * already the one an LLM-backed selector would fill: it may only choose among
 * the same candidates, never invent a topic.
 */

export const MAX_REGENERATIONS = 2;

interface CoachInput {
  dayKey: string;
  due: number;
  overdue: number;
  doneToday: number;
  streakDays: number;
  reviewTopic: TodayPlan['reviewTopic'];
  lesson: TodayPlan['lesson'];
  weakest: { skillId: string; name: string; mastery: number | null } | null;
}

interface NoteDoc {
  dayKey: string;
  fingerprint: string;
  headline: string;
  evidence: string;
  picks: CoachPick[];
  generatedAt: Date;
  source: string;
  regenerationsUsed: number;
}

const bucket = (n: number) => (n === 0 ? '0' : n < 6 ? '1-5' : n < 16 ? '6-15' : '16+');
const masteryBucket = (m: number | null) => (m === null ? '-' : m < 40 ? 'low' : m < 70 ? 'mid' : 'high');

/** The state that produced the note. Any material change replaces it. */
export function fingerprintOf(i: {
  dayKey: string;
  due: number;
  overdue: number;
  reviewTopic: TodayPlan['reviewTopic'];
  lesson: TodayPlan['lesson'];
  weakest: CoachInput['weakest'];
  newContentToday: number;
  lastFinishedSessionId: string | null;
}): string {
  const parts = [
    i.dayKey,
    bucket(i.due),
    bucket(i.overdue),
    i.reviewTopic?.skillId ?? '-',
    i.weakest ? `${i.weakest.skillId}:${masteryBucket(i.weakest.mastery)}` : '-',
    i.lesson?.skillId ?? '-',
    bucket(i.newContentToday),
    i.lastFinishedSessionId ?? '-',
  ];
  return createHash('sha1').update(parts.join('|')).digest('hex');
}

/** Pure: the rule-based note. Kept separate so the wording can be tested. */
export function buildCoachNote(i: CoachInput): {
  headline: string;
  evidence: string;
  picks: CoachPick[];
} {
  const picks: CoachPick[] = [];

  if (i.reviewTopic) {
    picks.push({
      kind: 'review',
      skillId: i.reviewTopic.skillId,
      label: `Review ${i.reviewTopic.name}`,
      meta: `${i.reviewTopic.due} due`,
      why: `${i.reviewTopic.due} items in ${i.reviewTopic.name} are due today.`,
      minutes: Math.max(
        2,
        Math.ceil((Math.min(i.reviewTopic.due, DEFAULT_SESSION_SIZE) * 9) / 60),
      ),
    });
  } else if (i.due > 0) {
    picks.push({
      kind: 'review',
      skillId: '',
      label: 'Clear the review queue',
      meta: `${i.due} due`,
      why: `${i.due} reviews are waiting across your opened topics.`,
      minutes: Math.max(2, Math.ceil((Math.min(i.due, DEFAULT_SESSION_SIZE) * 9) / 60)),
    });
  }

  if (i.lesson) {
    picks.push({
      kind: 'lesson',
      skillId: i.lesson.skillId,
      label: `Learn ${i.lesson.name}`,
      meta: `≈ ${i.lesson.minutes} min`,
      why: 'The next unopened topic on your map.',
      minutes: i.lesson.minutes,
    });
  }

  if (
    i.weakest &&
    i.weakest.skillId !== i.reviewTopic?.skillId &&
    i.weakest.skillId !== i.lesson?.skillId
  ) {
    picks.push({
      kind: 'drill',
      skillId: i.weakest.skillId,
      label: `Sharpen ${i.weakest.name}`,
      meta: `${i.weakest.mastery ?? 0}%`,
      why: `${i.weakest.name} is your weakest opened topic right now.`,
      minutes: 3,
    });
  }

  const headline = i.reviewTopic
    ? `Start with ${i.reviewTopic.name}.`
    : i.due > 0
      ? `Clear ${i.due} reviews first.`
      : i.lesson
        ? `Open ${i.lesson.name} next.`
        : i.doneToday > 0
          ? "You're clear for today."
          : 'Rest day.';

  const evidence =
    i.due > 0
      ? `${i.due} due today${
          i.reviewTopic ? ` · ${i.reviewTopic.due} in ${i.reviewTopic.name}` : ' across your opened topics'
        }.`
      : i.lesson
        ? `Reviews are clear. ${i.lesson.questions} questions in ${i.lesson.name}.`
        : i.doneToday > 0
          ? `${i.doneToday} answered today · ${i.streakDays}-day streak.`
          : `Nothing is due right now · ${i.streakDays}-day streak.`;

  return { headline, evidence, picks: picks.slice(0, 3) };
}

function toResponse(note: NoteDoc): CoachNoteResponse {
  return {
    dayKey: note.dayKey,
    headline: note.headline,
    evidence: note.evidence,
    picks: note.picks,
    generatedAt: note.generatedAt.toISOString(),
    source: note.source === 'ai' ? 'ai' : 'rules',
    remainingRegenerations: Math.max(0, MAX_REGENERATIONS - note.regenerationsUsed),
  };
}

function weakestOpened(topics: TopicOption[]): CoachInput['weakest'] {
  const open = topics.filter((t) => t.uncovered && t.masteryPercent !== null);
  const w = open.sort((a, b) => (a.masteryPercent ?? 100) - (b.masteryPercent ?? 100))[0];
  return w ? { skillId: w.skillId, name: w.name, mastery: w.masteryPercent } : null;
}

export async function getCoachNote(
  userId: string,
  now = new Date(),
  timeZone?: string,
  force = false,
): Promise<CoachNoteResponse> {
  const [plan, topicsResponse, attemptDocs, sessionDocs] = await Promise.all([
    getTodayPlan(userId, now, timeZone),
    listTopics(userId, now),
    attemptsRepo.listForUser(userId),
    sessionsRepo.listForUser(userId, 20),
  ]);

  const dayKey = dayKeyIn(now, timeZone);
  const weakest = weakestOpened(topicsResponse.topics);
  const newContentToday = attemptDocs.filter(
    (a) => a.reason === 'new_content' && dayKeyIn(a.answeredAt, timeZone) === dayKey,
  ).length;
  const lastFinished = sessionDocs.find((s) => s.endedAt && (s.summary?.answered ?? 0) > 0);

  const fingerprint = fingerprintOf({
    dayKey,
    due: plan.due,
    overdue: plan.overdue,
    reviewTopic: plan.reviewTopic,
    lesson: plan.lesson,
    weakest,
    newContentToday,
    lastFinishedSessionId: lastFinished ? String(lastFinished._id) : null,
  });

  const existing = (await notesRepo.forDay(userId, dayKey)) as unknown as NoteDoc | null;
  if (!force && existing && existing.fingerprint === fingerprint) {
    return toResponse(existing);
  }
  if (force && existing && existing.regenerationsUsed >= MAX_REGENERATIONS) {
    throw new ConflictError('regeneration_limit', 'No regenerations left today.');
  }

  const note = buildCoachNote({
    dayKey,
    due: plan.due,
    overdue: plan.overdue,
    doneToday: plan.doneToday,
    streakDays: plan.streakDays,
    reviewTopic: plan.reviewTopic,
    lesson: plan.lesson,
    weakest,
  });

  const used = (existing?.regenerationsUsed ?? 0) + (force ? 1 : 0);
  const saved = (await notesRepo.upsert(userId, dayKey, {
    fingerprint,
    ...note,
    generatedAt: now,
    source: 'rules',
    regenerationsUsed: used,
  })) as unknown as NoteDoc;

  return toResponse(saved);
}
