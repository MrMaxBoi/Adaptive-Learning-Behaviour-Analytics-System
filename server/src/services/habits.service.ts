import type { HabitCalendarResponse, HabitDayDetailResponse } from '@fyp/shared';
import {
  attempts as attemptsRepo,
  questions as questionsRepo,
  sessions as sessionsRepo,
  skills as skillsRepo,
} from '../repositories/index.js';
import { bankLabels } from './memory.service.js';
import { ACCURACY_BANDS } from './accuracy.service.js';
import { dayKeyIn, shiftDayKey } from './time.js';

/** The Accuracy page's three bands, so a day colours a session the same way. */
const bandOf = (accuracy: number): 'on_track' | 'watch' | 'needs_work' =>
  accuracy >= ACCURACY_BANDS.onTrackAt
    ? 'on_track'
    : accuracy >= ACCURACY_BANDS.watchAt
      ? 'watch'
      : 'needs_work';

/**
 * Habits read models. Everything is bucketed by the learner's calendar day
 * (the `timeZone` argument), so the calendar, the streak and "today" always
 * agree on when a day starts. Reads are in-memory aggregations over the
 * stored attempts; nothing is persisted here.
 */

/** A year plus a month of slack, so swiping back never hits a blank month. */
const CALENDAR_DAYS = 400;

export async function getHabitCalendar(
  userId: string,
  now = new Date(),
  timeZone?: string,
): Promise<HabitCalendarResponse> {
  const attempts = await attemptsRepo.listForUser(userId);
  const perDay = new Map<string, { q: number; c: number; sessions: Set<string> }>();
  for (const a of attempts) {
    const key = dayKeyIn(a.answeredAt, timeZone);
    const row = perDay.get(key) ?? { q: 0, c: 0, sessions: new Set<string>() };
    row.q += 1;
    if (a.correct) row.c += 1;
    row.sessions.add(String(a.sessionId));
    perDay.set(key, row);
  }

  const to = dayKeyIn(now, timeZone);
  const from = shiftDayKey(to, -(CALENDAR_DAYS - 1));
  const days = [];
  for (let i = CALENDAR_DAYS - 1; i >= 0; i--) {
    const date = shiftDayKey(to, -i);
    const row = perDay.get(date);
    days.push({
      date,
      questions: row?.q ?? 0,
      correct: row?.c ?? 0,
      sessions: row?.sessions.size ?? 0,
    });
  }

  return {
    from,
    to,
    firstActivity: attempts.length ? dayKeyIn(attempts[0]!.answeredAt, timeZone) : null,
    days,
  };
}

export async function getHabitDay(
  userId: string,
  date: string,
  timeZone?: string,
): Promise<HabitDayDetailResponse> {
  const [attempts, sessionDocs, qs, skillDocs] = await Promise.all([
    attemptsRepo.listForUser(userId),
    sessionsRepo.allForUser(userId),
    questionsRepo.all(),
    skillsRepo.all(),
  ]);

  const dayAttempts = attempts.filter((a) => dayKeyIn(a.answeredAt, timeZone) === date);
  const bank = bankLabels(qs);
  const skillNames = new Map(skillDocs.map((s) => [s._id, s.name]));
  const sessionById = new Map(sessionDocs.map((s) => [String(s._id), s]));

  const correct = dayAttempts.filter((a) => a.correct).length;
  const activeMs = dayAttempts.reduce((sum, a) => sum + a.responseTimeMs, 0);

  // ---- Sessions that actually hold answers (an abandoned empty one is noise).
  const bySession = new Map<string, typeof dayAttempts>();
  for (const a of dayAttempts) {
    const id = String(a.sessionId);
    const list = bySession.get(id) ?? [];
    list.push(a);
    bySession.set(id, list);
  }
  const sessions = [...bySession.entries()]
    .map(([sessionId, rows]) => {
      const doc = sessionById.get(sessionId);
      const right = rows.filter((a) => a.correct).length;
      const focusSkillId = doc?.focusSkillId ?? null;
      const accuracy = Math.round((right / rows.length) * 100);
      return {
        sessionId,
        startedAt: (doc?.startedAt ?? rows[0]!.answeredAt).toISOString(),
        endedAt: doc?.endedAt ? doc.endedAt.toISOString() : null,
        mode: (focusSkillId ? 'focused' : 'mixed') as 'focused' | 'mixed',
        focusSkillId,
        focusSkillName: focusSkillId ? (skillNames.get(focusSkillId) ?? focusSkillId) : null,
        answered: rows.length,
        correct: right,
        accuracy,
        band: bandOf(accuracy),
        activeMs: rows.reduce((sum, a) => sum + a.responseTimeMs, 0),
      };
    })
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));

  // ---- Topics touched, most answers first.
  const bySkill = new Map<string, { q: number; c: number }>();
  for (const a of dayAttempts) {
    const row = bySkill.get(a.skillId) ?? { q: 0, c: 0 };
    row.q += 1;
    if (a.correct) row.c += 1;
    bySkill.set(a.skillId, row);
  }
  const topics = [...bySkill.entries()]
    .map(([skillId, row]) => {
      const accuracy = Math.round((row.c / row.q) * 100);
      return {
        skillId,
        skillName: skillNames.get(skillId) ?? skillId,
        questions: row.q,
        correct: row.c,
        accuracy,
        band: bandOf(accuracy),
      };
    })
    .sort((a, b) => b.questions - a.questions);

  // ---- What was missed, one row per concept, most frequent first.
  const missed = new Map<string, { n: number; conceptId: string; skillId: string }>();
  for (const a of dayAttempts) {
    if (a.correct) continue;
    const row = missed.get(a.conceptId) ?? { n: 0, conceptId: a.conceptId, skillId: a.skillId };
    row.n += 1;
    missed.set(a.conceptId, row);
  }
  const mistakes = [...missed.values()]
    .sort((a, b) => b.n - a.n)
    .map((m) => {
      const b = bank.get(m.conceptId);
      return {
        conceptId: m.conceptId,
        label: b?.label ?? m.conceptId,
        display: b?.display ?? null,
        skillName: skillNames.get(m.skillId) ?? m.skillId,
        count: m.n,
      };
    });

  // Each answer, so the sheet can replay a session or a topic without another
  // request. Only answers already given are sent, so the correct option is not
  // a leak.
  const qById = new Map(qs.map((q) => [String(q._id), q]));
  const answers: HabitDayDetailResponse['attempts'] = dayAttempts.map((a) => {
    const q = qById.get(a.questionId);
    const b = bank.get(a.conceptId);
    return {
      questionId: a.questionId,
      sessionId: String(a.sessionId),
      skillId: a.skillId,
      conceptId: a.conceptId,
      label: b?.label ?? a.conceptId,
      display: b?.display ?? null,
      prompt: q?.prompt ?? '',
      type: (q?.type ?? 'multiple_choice') as HabitDayDetailResponse['attempts'][number]['type'],
      selected: a.selected,
      answer: q?.answer ?? '',
      correct: a.correct,
      responseTimeMs: a.responseTimeMs,
      answeredAt: a.answeredAt.toISOString(),
    };
  });

  return {
    date,
    questions: dayAttempts.length,
    correct,
    accuracy: dayAttempts.length ? Math.round((correct / dayAttempts.length) * 100) : null,
    activeMs,
    newQuestions: dayAttempts.filter((a) => a.reason === 'new_content').length,
    reviewQuestions: dayAttempts.filter((a) => a.reason !== 'new_content').length,
    sessions,
    topics,
    mistakes,
    attempts: answers,
  };
}
