import { PillarLayout } from '../../components/PillarLayout.js';
import { Activity, ActivityGrid, LearningHistory, WeekCard } from '../../components/metrics.js';
import { useSummary, useTopics, useVerdicts } from './queries.js';

/** Habits pillar. Verdict: practice days this week, vs your goal. Main: this week + calendar. */
export function HabitsPage() {
  const verdicts = useVerdicts();
  const summary = useSummary();
  const topics = useTopics();

  if (verdicts.isLoading || summary.isLoading) return <p className="muted">Loading…</p>;
  if (!verdicts.data || !summary.data) return <p className="error">Could not load this page.</p>;
  const h = summary.data.highlights;

  return (
    <PillarLayout
      title="Habits"
      verdict={verdicts.data.habits}
      verdictVisual={
        <>
          <ActivityGrid cells={h.activity.slice(-7)} className="calendar calendar-strip" />
          <p className="muted tile-foot">Last 7 days</p>
        </>
      }
      explain={
        <p>
          Short, regular practice beats long, rare sessions. Reviews only work if you come back around the day an item is
          due, so a few minutes most days does more than an hour once a week.
        </p>
      }
      how={
        <>
          <p>
            A <strong>streak</strong> counts days in a row with at least one answer, using your own time zone. Today still
            counts towards it if you practised yesterday and haven't yet today.
          </p>
          <p>"Each day off lets about N items fade" counts items that will drop below 50% by tomorrow if you don't review.</p>
          <p>
            "On one topic" sessions are the ones you started from a single topic. "Mixed" sessions draw from every topic
            you've opened.
          </p>
        </>
      }
      details={<LearningHistory data={summary.data.learningHistory} topics={topics.data?.topics} limit={30} />}
    >
      <WeekCard h={h} />
      <Activity h={h} />
    </PillarLayout>
  );
}
