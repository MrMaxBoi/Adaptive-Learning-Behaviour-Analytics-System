import { useState } from 'react';
import { PillarLayout } from '../../components/PillarLayout.js';
import { HabitDaySheet, MonthCalendar } from '../../components/habits.js';
import { LearningHistory } from '../../components/metrics.js';
import { Icon } from '../../components/ui/Icon.js';
import { PillarSkeleton } from '../../components/ui/Skeletons.js';
import { useHabitCalendar, useSummary, useTopics, useVerdicts } from './queries.js';

/**
 * Habits pillar. One card does the work: the streak in the header, then a real
 * month calendar of the days you practised. Tapping a day opens what happened
 * in it. The old week/activity cards are gone — they repeated the same numbers
 * in a smaller, less useful form.
 */
export function HabitsPage() {
  const verdicts = useVerdicts();
  const summary = useSummary();
  const calendar = useHabitCalendar();
  const topics = useTopics();
  const [selected, setSelected] = useState<string | null>(null);

  if (verdicts.isLoading || summary.isLoading || calendar.isLoading) {
    return <PillarSkeleton />;
  }
  if (!verdicts.data || !summary.data || !calendar.data) {
    return <p className="error">Could not load this page.</p>;
  }

  const h = summary.data.highlights;
  const doneToday = summary.data.revisionProgress.data.doneToday;

  return (
    <>
      <PillarLayout
        title="Habits"
        titleExtra={<StreakPill days={h.streakDays} practisedToday={doneToday > 0} />}
        verdict={verdicts.data.habits}
        verdictVisual={
          <MonthCalendar data={calendar.data} selected={selected} onOpenDay={setSelected} />
        }
        showComparison={false}
        verdictLayout="split"
        explain={
          <p>
            This page is about showing up. Short, regular practice beats long, rare sessions: reviews only work if
            you come back around the day an item is due, so a few minutes most days does more than an hour once a
            week. The calendar counts what you answered, not how long you sat there.
          </p>
        }
        how={
          <>
            <p>
              A <strong>streak</strong> counts days in a row with at least one answer, in your own time zone. Today
              still counts towards it if you practised yesterday and haven't yet today.
            </p>
            <p>
              Each calendar square is one day, and darker means more answers: 1-5, 6-14, 15-29, then 30 or more. The
              buckets are fixed, so a square means the same thing in every month. Weeks start on Monday.
            </p>
            <p>
              The line under the calendar adds up the month you're looking at. Tap any day to see its sessions, the
              topics you touched and the items you missed. Arrows change the month; on a phone you can also swipe.
            </p>
            <p>
              "On one topic" sessions are the ones you started from a single topic. "Mixed" sessions draw from every
              topic you've opened.
            </p>
          </>
        }
        details={<LearningHistory data={summary.data.learningHistory} topics={topics.data?.topics} limit={30} />}
      />
      {selected && <HabitDaySheet date={selected} onClose={() => setSelected(null)} />}
    </>
  );
}

/** The one sub-motivation on the page, beside the title rather than in a card. */
function StreakPill({ days, practisedToday }: { days: number; practisedToday: boolean }) {
  if (days === 0) {
    return <span className="habit-streak is-empty">No streak yet</span>;
  }
  return (
    <span
      className="habit-streak"
      title={
        practisedToday
          ? `You practised today — the streak is safe.`
          : 'Practise today to keep the streak alive.'
      }
    >
      <Icon name="flame" size={13} />
      {days}-day streak
    </span>
  );
}
