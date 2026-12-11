import type { HabitCalendarResponse, HabitDayDetailResponse } from '@fyp/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useHabitDay, useMemory } from '../pages/progress/queries.js';
import { ItemSheetBody } from './memory.js';
import { Icon } from './ui/Icon.js';
import { Modal } from './Modal.js';

/**
 * The Habits calendar. One month at a time, weekday-aligned, coloured by how
 * much was answered that day. Tapping a day opens the same day's sessions,
 * topics and misses in a sheet, so every square can be explained.
 *
 * The day keys come from the API and are already in the learner's time zone;
 * this file never constructs a local midnight, so it cannot drift from the
 * streak.
 */

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

/** Volume buckets are absolute, not relative to the busiest day in the grid:
 *  a 10-answer day looks the same in every month, and one answer is still
 *  visible. */
export function volumeLevel(questions: number): 0 | 1 | 2 | 3 | 4 {
  if (questions <= 0) return 0;
  if (questions < 6) return 1;
  if (questions < 15) return 2;
  if (questions < 30) return 3;
  return 4;
}

function monthOf(key: string): string {
  return key.slice(0, 7);
}

function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1 + delta, 1)).toISOString().slice(0, 7);
}

function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, 1)).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function dayLabel(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function minutes(ms: number): string {
  const m = Math.round(ms / 60_000);
  return m < 1 ? '<1 min' : `${m} min`;
}

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function MonthCalendar({
  data,
  selected,
  onOpenDay,
}: {
  data: HabitCalendarResponse;
  selected: string | null;
  onOpenDay: (date: string) => void;
}) {
  const today = data.to;
  const windowFirstMonth = monthOf(data.from);
  const activityMonth = monthOf(data.firstActivity ?? data.from);
  const firstMonth = activityMonth > windowFirstMonth ? activityMonth : windowFirstMonth;
  const thisMonth = monthOf(today);
  const [month, setMonth] = useState(thisMonth);

  const canPrev = month > firstMonth;
  const canNext = month < thisMonth;

  const byDate = useMemo(() => new Map(data.days.map((d) => [d.date, d])), [data.days]);

  const cells = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    const first = new Date(Date.UTC(y!, m! - 1, 1));
    const total = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
    const lead = (first.getUTCDay() + 6) % 7; // Monday first
    const out: Array<string | null> = Array(lead).fill(null);
    for (let d = 1; d <= total; d++) {
      out.push(`${month}-${String(d).padStart(2, '0')}`);
    }
    while (out.length % 7 !== 0) out.push(null);
    return out;
  }, [month]);

  const monthDays = data.days.filter((d) => d.date.startsWith(month));
  const practised = monthDays.filter((d) => d.questions > 0).length;
  const questions = monthDays.reduce((sum, d) => sum + d.questions, 0);
  const correct = monthDays.reduce((sum, d) => sum + d.correct, 0);
  const accuracy = questions ? Math.round((correct / questions) * 100) : null;

  const touch = useRef<{ x: number; y: number } | null>(null);
  const go = (delta: number) => {
    if (delta < 0 && canPrev) setMonth(shiftMonth(month, -1));
    if (delta > 0 && canNext) setMonth(shiftMonth(month, 1));
  };

  return (
    <div className="habit-cal">
      <div className="habit-cal-head">
        <button
          type="button"
          className="habit-nav"
          onClick={() => go(-1)}
          disabled={!canPrev}
          aria-label="Previous month"
        >
          ‹
        </button>
        <b className="habit-cal-title">{monthLabel(month)}</b>
        <button
          type="button"
          className="habit-nav"
          onClick={() => go(1)}
          disabled={!canNext}
          aria-label="Next month"
        >
          ›
        </button>
        <span className="habit-cal-legend" aria-hidden>
          Less
          {[1, 2, 3, 4].map((l) => (
            <i key={l} className={`habit-swatch l${l}`} />
          ))}
          More
        </span>
      </div>

      <div className="habit-week" aria-hidden>
        {WEEKDAYS.map((d, i) => (
          <span key={`${d}-${i}`}>{d}</span>
        ))}
      </div>

      <div
        className="habit-grid"
        onTouchStart={(e) => {
          const t = e.touches[0];
          if (t) touch.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const start = touch.current;
          touch.current = null;
          const t = e.changedTouches[0];
          if (!start || !t) return;
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (Math.abs(dx) > 45 && Math.abs(dy) < 40) go(dx < 0 ? 1 : -1);
        }}
      >
        {cells.map((date, i) => {
          if (!date) return <span key={`blank-${i}`} className="habit-cell blank" aria-hidden />;
          const day = byDate.get(date);
          const level = volumeLevel(day?.questions ?? 0);
          const isToday = date === today;
          const isFuture = date > today;
          const isSelected = date === selected;
          const label = `${dayLabel(date)}: ${
            day?.questions ? `${day.questions} questions` : 'no practice'
          }`;
          return (
            <button
              key={date}
              type="button"
              className={`habit-cell l${level}${isToday ? ' is-today' : ''}${
                isSelected ? ' is-selected' : ''
              }`}
              onClick={() => onOpenDay(date)}
              disabled={isFuture}
              aria-label={label}
              aria-haspopup="dialog"
            >
              <span className="habit-day-n">{Number(date.slice(8))}</span>
            </button>
          );
        })}
      </div>

      <p className="habit-cal-sum">
        {questions > 0 ? (
          <>
            <b>{questions}</b> questions · <b>{practised}</b> {practised === 1 ? 'day' : 'days'} ·{' '}
            <b>{accuracy}%</b> right
          </>
        ) : (
          'No practice this month.'
        )}
      </p>
    </div>
  );
}

/** Day -> session (or topic) -> item, all inside one modal. */
type DayView =
  | { kind: 'day' }
  | { kind: 'session'; sessionId: string }
  | { kind: 'topic'; skillId: string }
  | { kind: 'item'; conceptId: string };

const bandClass = (band: 'on_track' | 'watch' | 'needs_work') =>
  band === 'on_track' ? 'ok' : band === 'watch' ? 'warn' : 'no';

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

export function HabitDaySheet({ date, onClose }: { date: string; onClose: () => void }) {
  const day = useHabitDay(date);
  /**
   * One modal, a stack of views. A second Modal for the item would double the
   * backdrop and both would close on Escape; this keeps one scroll container
   * and one close button at every level.
   */
  const [stack, setStack] = useState<DayView[]>([{ kind: 'day' }]);
  const view = stack[stack.length - 1]!;
  const memory = useMemory(view.kind === 'item');
  const d = day.data;
  const sheetRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  // A new level: start at the top and move focus so the change is announced.
  useEffect(() => {
    sheetRef.current?.closest<HTMLElement>('.modal')?.scrollTo({ top: 0 });
    if (stack.length > 1) titleRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stack.length]);

  const push = (next: DayView) => setStack((s) => [...s, next]);
  const back = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));

  const session =
    view.kind === 'session' ? d?.sessions.find((s) => s.sessionId === view.sessionId) : undefined;
  const topic = view.kind === 'topic' ? d?.topics.find((t) => t.skillId === view.skillId) : undefined;
  const item =
    view.kind === 'item'
      ? (memory.data?.items.find((i) => i.conceptId === view.conceptId) ?? null)
      : null;

  const parent = stack.length > 1 ? stack[stack.length - 2]! : null;
  const backLabel =
    parent?.kind === 'day' ? 'Day' : parent?.kind === 'session' ? 'Session' : 'Topic';

  const title =
    view.kind === 'day'
      ? dayLabel(date)
      : view.kind === 'session'
        ? session
          ? session.mode === 'focused'
            ? (session.focusSkillName ?? 'One topic')
            : 'Mixed session'
          : 'Session'
        : view.kind === 'topic'
          ? (topic?.skillName ?? 'Topic')
          : item
            ? (item.display ?? item.label)
            : 'Item';

  const eyebrow =
    view.kind === 'day'
      ? 'Day detail'
      : view.kind === 'session'
        ? `Session · ${session ? clock(session.startedAt) : ''}`
        : view.kind === 'topic'
          ? 'Topic · this day'
          : 'Item';

  return (
    <Modal onClose={onClose} labelledBy="habit-sheet-title" className="habit-sheet">
      <div className="habit-sheet-body" ref={sheetRef}>
        {parent && (
          <button type="button" className="day-back" onClick={back}>
            <span aria-hidden="true">←</span> {backLabel}
          </button>
        )}
        {view.kind === 'item' ? (
          <h2 id="habit-sheet-title" ref={titleRef} tabIndex={-1} className="sr-only">
            {title}
          </h2>
        ) : (
          <header className="habit-sheet-head">
            <p className="habit-sheet-eyebrow">{eyebrow}</p>
            <h2 id="habit-sheet-title" ref={titleRef} tabIndex={-1}>
              {title}
            </h2>
          </header>
        )}

        {day.isLoading ? (
          <p className="muted">Loading…</p>
        ) : day.isError || !d ? (
          <p className="error">Could not load this day.</p>
        ) : view.kind === 'day' ? (
          <DayBody
            d={d}
            onOpenSession={(sessionId) => push({ kind: 'session', sessionId })}
            onOpenTopic={(skillId) => push({ kind: 'topic', skillId })}
            onOpenItem={(conceptId) => push({ kind: 'item', conceptId })}
          />
        ) : view.kind === 'session' ? (
          session ? (
            <SessionBody
              d={d}
              session={session}
              onOpenItem={(conceptId) => push({ kind: 'item', conceptId })}
            />
          ) : (
            <p className="muted">That session is not in this day.</p>
          )
        ) : view.kind === 'topic' ? (
          topic ? (
            <TopicBody
              d={d}
              topic={topic}
              onOpenItem={(conceptId) => push({ kind: 'item', conceptId })}
            />
          ) : (
            <p className="muted">That topic is not in this day.</p>
          )
        ) : memory.isLoading ? (
          <p className="muted">Loading the item…</p>
        ) : item ? (
          <ItemSheetBody item={item} actions={false} />
        ) : (
          <p className="muted">This item is no longer in your deck.</p>
        )}
      </div>
    </Modal>
  );
}

function DayBody({
  d,
  onOpenSession,
  onOpenTopic,
  onOpenItem,
}: {
  d: HabitDayDetailResponse;
  onOpenSession: (sessionId: string) => void;
  onOpenTopic: (skillId: string) => void;
  onOpenItem: (conceptId: string) => void;
}) {
  if (d.questions === 0) {
    return (
      <p className="habit-empty">
        No answers on this day. The calendar square is empty for the same reason.
      </p>
    );
  }
  return (
    <div className="habit-day">
      <div className="habit-day-stats">
        <div>
          <b>{d.questions}</b>
          <span>questions</span>
        </div>
        <div>
          <b>{d.accuracy}%</b>
          <span>right</span>
        </div>
        <div>
          <b>{minutes(d.activeMs)}</b>
          <span>active</span>
        </div>
        <div>
          <b>{d.newQuestions}</b>
          <span>
            new · {d.reviewQuestions} {d.reviewQuestions === 1 ? 'review' : 'reviews'}
          </span>
        </div>
      </div>

      <section className="habit-day-sec">
        <h3>Sessions</h3>
        <ul className="habit-sessions">
          {d.sessions.map((s) => (
            <li key={s.sessionId}>
              <button
                type="button"
                className="habit-session"
                onClick={() => onOpenSession(s.sessionId)}
                aria-label={`Open ${s.mode === 'focused' ? (s.focusSkillName ?? 'one topic') : 'mixed'} session: ${s.answered} asked, ${s.accuracy}% right`}
              >
                <span className="habit-session-head">
                  <span className="habit-session-what">
                    {s.mode === 'focused' ? (s.focusSkillName ?? 'One topic') : 'Mixed session'}
                  </span>
                  <Icon name="arrow" size={13} />
                </span>
                <span className="habit-s-cells">
                  <span className="habit-s-cell">
                    <b>{clock(s.startedAt)}</b>
                    <span>start</span>
                  </span>
                  <span className="habit-s-cell">
                    <b>{minutes(s.activeMs)}</b>
                    <span>active</span>
                  </span>
                  <span className="habit-s-cell">
                    <b>{s.answered}</b>
                    <span>asked</span>
                  </span>
                  <span className={`habit-s-cell is-${bandClass(s.band)}`}>
                    <b>{s.accuracy}%</b>
                    <span>right</span>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="habit-day-sec">
        <h3>Topics</h3>
        <ul className="habit-topics">
          {d.topics.map((t) => (
            <li key={t.skillId}>
              <button
                type="button"
                className="habit-topic"
                onClick={() => onOpenTopic(t.skillId)}
                aria-label={`Open ${t.skillName}: ${t.questions} asked, ${t.accuracy}% right`}
              >
                <span className="habit-topic-main">
                  <span className="habit-t-name">{t.skillName}</span>
                  <span className="habit-t-bar" aria-hidden="true">
                    <i
                      style={{ width: `${t.accuracy}%` }}
                      className={t.band === 'needs_work' ? 'weak' : t.band === 'watch' ? 'watch' : ''}
                    />
                  </span>
                </span>
                <span className="habit-t-q">{t.questions} Q</span>
                <span className={`habit-t-pct is-${bandClass(t.band)}`}>{t.accuracy}%</span>
                <Icon name="arrow" size={13} />
              </button>
            </li>
          ))}
        </ul>
      </section>

      {d.mistakes.length > 0 && (
        <section className="habit-day-sec">
          <h3>Missed</h3>
          <ul className="habit-miss-list">
            {d.mistakes.map((m) => (
              <li key={m.conceptId}>
                <button
                  type="button"
                  className="habit-miss-row"
                  onClick={() => onOpenItem(m.conceptId)}
                  aria-label={`Open ${m.display ?? m.label}: missed ${m.count} ${m.count === 1 ? 'time' : 'times'}`}
                >
                  <span className="habit-miss-word">{m.display ?? m.label}</span>
                  <span className="habit-miss-meta">{m.skillName}</span>
                  <span className="habit-miss-count">{m.count}×</span>
                  <Icon name="arrow" size={13} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** One session, question by question, in the order they were answered. */
function SessionBody({
  d,
  session,
  onOpenItem,
}: {
  d: HabitDayDetailResponse;
  session: HabitDayDetailResponse['sessions'][number];
  onOpenItem: (conceptId: string) => void;
}) {
  const rows = d.attempts.filter((a) => a.sessionId === session.sessionId);
  return (
    <div className="habit-day">
      <div className="habit-s-cells">
        <span className="habit-s-cell">
          <b>{clock(session.startedAt)}</b>
          <span>start</span>
        </span>
        <span className="habit-s-cell">
          <b>{minutes(session.activeMs)}</b>
          <span>active</span>
        </span>
        <span className="habit-s-cell">
          <b>{session.answered}</b>
          <span>asked</span>
        </span>
        <span className={`habit-s-cell is-${bandClass(session.band)}`}>
          <b>{session.accuracy}%</b>
          <span>right</span>
        </span>
      </div>
      <section className="habit-day-sec">
        <h3>
          {rows.length} {rows.length === 1 ? 'question' : 'questions'} · in order
        </h3>
        <QuestionList rows={rows} onOpenItem={onOpenItem} />
      </section>
    </div>
  );
}

/** One topic's questions for the day, with the way to the full topic page. */
function TopicBody({
  d,
  topic,
  onOpenItem,
}: {
  d: HabitDayDetailResponse;
  topic: HabitDayDetailResponse['topics'][number];
  onOpenItem: (conceptId: string) => void;
}) {
  const rows = d.attempts.filter((a) => a.skillId === topic.skillId);
  return (
    <div className="habit-day">
      <div className="habit-s-cells">
        <span className="habit-s-cell">
          <b>{topic.questions}</b>
          <span>asked</span>
        </span>
        <span className="habit-s-cell">
          <b>{topic.correct}</b>
          <span>right</span>
        </span>
        <span className={`habit-s-cell is-${bandClass(topic.band)}`}>
          <b>{topic.accuracy}%</b>
          <span>accuracy</span>
        </span>
        <span className="habit-s-cell">
          <b>{topic.questions - topic.correct}</b>
          <span>missed</span>
        </span>
      </div>
      <section className="habit-day-sec">
        <h3>Questions · in order</h3>
        <QuestionList rows={rows} onOpenItem={onOpenItem} />
      </section>
      <Link className="habit-topic-link" to={`/progress/topics/${topic.skillId}`}>
        Open the topic →
      </Link>
    </div>
  );
}

function QuestionList({
  rows,
  onOpenItem,
}: {
  rows: HabitDayDetailResponse['attempts'];
  onOpenItem: (conceptId: string) => void;
}) {
  return (
    <ol className="habit-q-list">
      {rows.map((a, i) => (
        <li key={`${a.questionId}-${i}`}>
          <button
            type="button"
            className="habit-q"
            onClick={() => onOpenItem(a.conceptId)}
            aria-label={`Question ${i + 1}: ${a.display ?? a.label}, ${a.correct ? 'right' : 'wrong'}${a.correct ? '' : `, you chose ${a.selected}, answer ${a.answer}`}`}
          >
            <span className={`habit-q-mark ${a.correct ? 'ok' : 'no'}`} aria-hidden="true">
              <Icon name={a.correct ? 'check' : 'x'} size={11} strokeWidth={2.6} />
            </span>
            <span className="habit-q-body">
              <b>{a.display ?? a.label}</b>
              <small>{a.prompt}</small>
              {!a.correct && (
                <em>
                  you chose {a.selected} · answer {a.answer}
                </em>
              )}
            </span>
            <span className="habit-q-time">{seconds(a.responseTimeMs)}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
