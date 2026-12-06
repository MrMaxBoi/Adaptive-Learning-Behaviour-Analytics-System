import type { HabitCalendarResponse, HabitDayDetailResponse } from '@fyp/shared';
import { useMemo, useRef, useState } from 'react';
import { useHabitDay } from '../pages/progress/queries.js';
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

export function HabitDaySheet({ date, onClose }: { date: string; onClose: () => void }) {
  const day = useHabitDay(date);
  return (
    <Modal onClose={onClose} labelledBy="habit-day-title" className="habit-sheet">
      <header className="habit-sheet-head">
        <p className="habit-sheet-eyebrow">Day detail</p>
        <h2 id="habit-day-title">{dayLabel(date)}</h2>
      </header>
      {day.isLoading ? (
        <p className="muted">Loading…</p>
      ) : day.isError || !day.data ? (
        <p className="error">Could not load this day.</p>
      ) : (
        <DayBody d={day.data} />
      )}
    </Modal>
  );
}

function DayBody({ d }: { d: HabitDayDetailResponse }) {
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
              <span className="habit-s-time">
                {clock(s.startedAt)} · {minutes(s.activeMs)}
              </span>
              <span className="habit-s-what">
                {s.mode === 'focused' ? (s.focusSkillName ?? 'One topic') : 'Mixed'}
              </span>
              <span className="habit-s-n">
                {s.answered} Q · {s.accuracy}%
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="habit-day-sec">
        <h3>Topics</h3>
        <ul className="habit-topics">
          {d.topics.map((t) => (
            <li key={t.skillId}>
              <span className="habit-t-name">{t.skillName}</span>
              <span className="habit-t-bar" aria-hidden>
                <i style={{ width: `${t.accuracy}%` }} className={t.accuracy < 60 ? 'weak' : ''} />
              </span>
              <span className="habit-t-n">
                {t.questions} Q · {t.accuracy}%
              </span>
            </li>
          ))}
        </ul>
      </section>

      {d.mistakes.length > 0 && (
        <section className="habit-day-sec">
          <h3>Missed</h3>
          <div className="habit-miss">
            {d.mistakes.slice(0, 12).map((m) => (
              <span key={m.conceptId} className="habit-miss-chip" title={m.skillName}>
                {m.display ?? m.label}
              </span>
            ))}
            {d.mistakes.length > 12 && (
              <span className="muted habit-miss-more">+{d.mistakes.length - 12} more</span>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
