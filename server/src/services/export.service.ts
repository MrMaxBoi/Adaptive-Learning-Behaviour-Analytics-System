import { randomInt } from 'node:crypto';
import {
  attempts as attemptsRepo,
  sessions as sessionsRepo,
  users as usersRepo,
} from '../repositories/index.js';
import { ForbiddenError } from './practice.service.js';

/**
 * CSV export of attempts (SPEC.md FR-56).
 *
 * - A learner downloads their own attempts, with real session ids.
 * - An educator downloads their own class. Learners appear only as
 *   `learner-N` labels and sessions as `sN` numbers per learner. Labels are
 *   dealt in a fresh random order on every export, so a label cannot be tied
 *   back to an account by sorting ids, and it is not stable between exports.
 *   `answered_at` is the UTC date only, with no time of day.
 *   No user id, email, name or Clerk id is written (NFR-05, NFR-06).
 */

export interface ExportAttempt {
  userId: unknown;
  sessionId: unknown;
  questionId: string;
  skillId: string;
  conceptId: string;
  selected: string;
  correct: boolean;
  responseTimeMs: number;
  quality: number;
  reason: string;
  answeredAt: Date;
}

export interface ExportSession {
  _id: unknown;
  strategy: string;
  focusSkillId?: string | null;
  stage: string;
}

export const CSV_COLUMNS = [
  'answered_at',
  'learner',
  'session',
  'strategy',
  'focus_skill_id',
  'stage',
  'skill_id',
  'concept_id',
  'question_id',
  'selected',
  'correct',
  'response_time_ms',
  'quality',
  'reason',
] as const;

/**
 * One CSV cell (RFC 4180). Values a spreadsheet would run as a formula
 * (starting with = + - @, tab or carriage return) get a leading apostrophe,
 * so opening the file in Excel or Sheets cannot execute anything.
 */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let s = value instanceof Date ? value.toISOString() : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** Fisher-Yates with an injectable integer source (tests pass a fixed one). */
export function shuffled<T>(items: T[], rand: (max: number) => number = randomInt): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/**
 * Pure: attempts + sessions -> CSV text. With `anonymise`, learners and
 * sessions are replaced by labels; `learnerOrder` decides who gets which.
 */
export function buildAttemptsCsv(
  attempts: ExportAttempt[],
  sessions: ExportSession[],
  opts: { anonymise: boolean; learnerOrder?: string[] },
): string {
  const sessionById = new Map(sessions.map((s) => [String(s._id), s]));

  const learnerLabel = new Map<string, string>();
  (opts.learnerOrder ?? []).forEach((id, i) => learnerLabel.set(id, `learner-${i + 1}`));
  const sessionLabel = new Map<string, string>();
  const sessionsPerLearner = new Map<string, number>();

  const rows: unknown[][] = [[...CSV_COLUMNS]];
  for (const a of attempts) {
    const uid = String(a.userId);
    const sid = String(a.sessionId);
    const s = sessionById.get(sid);
    let learner = 'me';
    let session = sid;
    if (opts.anonymise) {
      if (!learnerLabel.has(uid)) learnerLabel.set(uid, `learner-${learnerLabel.size + 1}`);
      learner = learnerLabel.get(uid)!;
      if (!sessionLabel.has(sid)) {
        const n = (sessionsPerLearner.get(uid) ?? 0) + 1;
        sessionsPerLearner.set(uid, n);
        sessionLabel.set(sid, `s${n}`);
      }
      session = sessionLabel.get(sid)!;
    }
    rows.push([
      // Class files get the date only: clock times could tell a teacher who
      // practised when, and so who each label is.
      opts.anonymise ? a.answeredAt.toISOString().slice(0, 10) : a.answeredAt,
      learner,
      session,
      s?.strategy ?? '',
      s?.focusSkillId ?? '',
      s?.stage ?? '',
      a.skillId,
      a.conceptId,
      a.questionId,
      a.selected,
      a.correct,
      a.responseTimeMs,
      a.quality,
      a.reason,
    ]);
  }
  return toCsv(rows);
}

async function loadCsv(userIds: string[], anonymise: boolean): Promise<string> {
  const attempts = userIds.length ? await attemptsRepo.forUsersExport(userIds) : [];
  const sessionIds = [...new Set(attempts.map((a) => String(a.sessionId)))];
  const sessions = sessionIds.length ? await sessionsRepo.byIdsForExport(sessionIds) : [];
  return buildAttemptsCsv(attempts as ExportAttempt[], sessions as ExportSession[], {
    anonymise,
    learnerOrder: anonymise ? shuffled(userIds) : undefined,
  });
}

/** GET /export/attempts.csv: the caller's own attempts. */
export function exportMyAttempts(userId: string): Promise<string> {
  return loadCsv([userId], false);
}

/**
 * GET /export/classes/:code/attempts.csv. `educatorClassCode` is the caller's
 * own class code; an educator can only export their own class.
 */
export async function exportClassAttempts(
  classCode: string,
  educatorClassCode: string | null,
): Promise<{ code: string; csv: string }> {
  const code = classCode.trim().toUpperCase();
  if (!educatorClassCode || educatorClassCode.toUpperCase() !== code) {
    throw new ForbiddenError('not your class');
  }
  const learners = await usersRepo.learnersInClass(code);
  return { code, csv: await loadCsv(learners.map((u) => String(u._id)), true) };
}
