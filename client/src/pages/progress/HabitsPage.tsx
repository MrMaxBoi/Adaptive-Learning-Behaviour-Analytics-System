import { Link, useNavigate } from 'react-router-dom';
import { PillarLayout } from '../../components/PillarLayout.js';
import { Activity, LearningHistory, WeekCard } from '../../components/metrics.js';
import { useMe, useSummary, useTopics } from './queries.js';

/** Habits pillar: streak, calendar, daily goal and every past session. */
export function HabitsPage() {
  const navigate = useNavigate();
  const summary = useSummary();
  const topics = useTopics();
  const me = useMe();

  if (summary.isLoading) return <p className="muted">Loading…</p>;
  if (!summary.data) return <p className="error">Could not load this page.</p>;
  const d = summary.data;
  const h = d.highlights;
  const goal = me.data?.dailyGoal ?? null;
  const done = d.revisionProgress.data.doneToday;
  const active14 = h.activity.slice(-14).filter((p) => p.value > 0).length;

  const lead =
    h.streakDays > 1
      ? `You're on a **${h.streakDays}-day** streak, and practised on **${active14}** of the last 14 days.`
      : `You practised on **${active14}** of the last 14 days.`;

  return (
    <PillarLayout
      title="Habits"
      lead={lead}
      explain={
        <>
          <p>
            Short, regular practice beats long, rare sessions. Reviews only work if you come back around the day an item
            is due, so a few minutes most days does more than an hour once a week.
          </p>
          <p>
            {goal
              ? `Your daily goal is ${goal} questions. You've done ${done} today.`
              : 'A daily goal gives you a target to aim for each day.'}{' '}
            {!goal && <Link to="/profile">Set one on your profile.</Link>}
          </p>
        </>
      }
      action={
        <button className="primary" onClick={() => navigate('/practice')}>
          {done > 0 ? 'Do another session →' : "Start today's session →"}
        </button>
      }
      how={
        <>
          <p>
            A <strong>streak</strong> counts days in a row with at least one answer, using your own time zone. Today
            still counts towards it if you practised yesterday and haven't yet today.
          </p>
          <p>
            "On one topic" sessions are the ones you started from a single topic. "Mixed" sessions draw from every
            topic you've opened.
          </p>
        </>
      }
    >
      <WeekCard h={h} />
      <Activity h={h} />
      <LearningHistory data={d.learningHistory} topics={topics.data?.topics} limit={30} />
    </PillarLayout>
  );
}
