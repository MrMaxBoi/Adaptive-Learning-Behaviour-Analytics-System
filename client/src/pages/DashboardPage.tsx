import type { DashboardSummaryResponse, InsightResponse, TopicOption, Verdict, VerdictsResponse } from '@fyp/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApi } from '../api/hooks.js';
import { CourseProgress } from '../components/courseProgress.js';
import { CardHead, renderBold } from '../components/MetricCard.js';
import { ActivityGrid } from '../components/metrics.js';
import { HealthBar, StatusPill, TopicStrip } from '../components/verdict.js';
import { useMe, useSummary, useTopics, useVerdicts } from './progress/queries.js';

/**
 * Learner dashboard (§7.1, FR-50..53), verdict-first:
 *  1. Today: how many things need you, what they are, one Start button.
 *  2. Coach: reads the same verdicts and explains the most important one.
 *  3. Four pillar tiles: status word, headline, one small visual, one comparison.
 * Every tile opens its pillar page, where the details live.
 */
export function DashboardPage() {
  const api = useApi();
  const summary = useSummary();
  const verdicts = useVerdicts();
  const topics = useTopics();
  const me = useMe();
  // Loaded separately so the page never waits on the AI (§6, NFR-02).
  const insight = useQuery({
    queryKey: ['insight'],
    queryFn: () => api.getInsight(),
    staleTime: 10 * 60_000,
    retry: false,
  });

  if (summary.isLoading || verdicts.isLoading) return <DashboardSkeleton />;
  if (!summary.data || !verdicts.data) return <p className="error">Could not load your dashboard.</p>;

  const d = summary.data;
  const v = verdicts.data;
  const list = topics.data?.topics ?? [];

  return (
    <div className="dash">
      <header className="dash-head">
        <h1>
          {greeting()}
          {me.data ? `, ${me.data.displayName.split(' ')[0]}` : ''}
        </h1>
      </header>

      <section className="tier tier-today" aria-label="Today">
        <TodayCard summary={d} verdicts={v} topics={list} uncovered={topics.data?.uncoveredCount ?? 0} goal={me.data?.dailyGoal ?? null} />
        <InsightCard state={insight} />
      </section>

      <h2 className="tier-title">Your progress</h2>
      <section className="tier tier-pillars" aria-label="Progress">
        {topics.data && <CourseProgress series={d.masteryOverTime} topics={topics.data.topics} />}
        <PillarTile to="/progress/memory" icon="🧠" title="Memory" verdict={v.memory} compare={memoryCompare(v.memory)}>
          <HealthBar health={v.memory.health} />
        </PillarTile>
        <PillarTile
          to="/progress/topics"
          icon="🗺️"
          title="Topics"
          verdict={v.topics}
          compare={v.topics.paceWeeks !== null ? `Pace: rest of ${v.topics.paceGroup === 'hiragana' ? 'hiragana' : 'this group'} in ~${v.topics.paceWeeks} wk` : null}
        >
          <TopicStrip topics={list} />
        </PillarTile>
        <PillarTile
          to="/progress/accuracy"
          icon="🎯"
          title="Accuracy & speed"
          verdict={v.accuracy}
          compare={
            v.accuracy.firstWeek !== null
              ? `${v.accuracy.overall}% now vs ${v.accuracy.firstWeek}% in week 1`
              : d.highlights.accuracyThisWeek !== null && d.highlights.accuracyLastWeek !== null
                ? `${d.highlights.accuracyThisWeek}% this week vs ${d.highlights.accuracyLastWeek}% last week`
                : null
          }
        >
          <p className="tile-big">{v.accuracy.overall}%<span className="muted"> right overall</span></p>
        </PillarTile>
        <PillarTile
          to="/progress/habits"
          icon="📅"
          title="Habits"
          verdict={v.habits}
          compare={v.habits.goal ? `${v.habits.doneToday} of ${v.habits.goal} questions today` : null}
        >
          <ActivityGrid cells={d.highlights.activity.slice(-7)} className="calendar calendar-strip" />
        </PillarTile>
      </section>
    </div>
  );
}

/* ============================== helpers ============================== */

function memoryCompare(m: VerdictsResponse['memory']): string | null {
  if (m.studiedOnce === null || m.seen < 3) return null;
  return `Studied once: ${m.studiedOnce} of ${m.seen} · with reviews: ${m.kept}`;
}

function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return 'Up late';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function DashboardSkeleton() {
  return (
    <div className="dash" aria-busy="true" aria-label="Loading your dashboard">
      <div className="tier tier-today">
        {[0, 1].map((i) => (
          <div key={i} className="metric skeleton-card" />
        ))}
      </div>
    </div>
  );
}

/** A whole-card link to a pillar page: status, headline, one visual, one comparison. */
function PillarTile({
  to,
  icon,
  title,
  verdict,
  compare,
  children,
}: {
  to: string;
  icon: string;
  title: string;
  verdict: Verdict;
  compare: string | null;
  children: ReactNode;
}) {
  return (
    <Link to={to} className={`metric pillar-tile st-border-${verdict.status}`}>
      <div className="tile-top">
        <h3>
          <span aria-hidden>{icon}</span> {title}
        </h3>
        <StatusPill status={verdict.status} />
      </div>
      <p className="tile-headline">{verdict.headline}</p>
      <div className="tile-visual">{children}</div>
      {compare && <p className="tile-compare">{compare}</p>}
      <span className="tile-more">See more →</span>
    </Link>
  );
}

/* ============================== Today ============================== */

const ORDER: Record<Verdict['status'], number> = { act: 0, watch: 1, new: 2, good: 3 };

function TodayCard({
  summary,
  verdicts,
  topics,
  uncovered,
  goal,
}: {
  summary: DashboardSummaryResponse;
  verdicts: VerdictsResponse;
  topics: TopicOption[];
  uncovered: number;
  goal: number | null;
}) {
  const navigate = useNavigate();
  const needs = (Object.values(verdicts) as Verdict[])
    .filter((x) => x.status === 'act' || x.status === 'watch')
    .sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  const { dueToday, overdue, doneToday } = summary.revisionProgress.data;
  const due = dueToday + overdue;
  const nextLesson = topics.find((t) => !t.uncovered && t.hasIntro);

  let headline: string;
  if (uncovered === 0) headline = 'Start your first lesson';
  else if (needs.length) headline = `${needs.length} ${needs.length === 1 ? 'thing needs' : 'things need'} you today`;
  else headline = "You're all caught up";

  // The button follows the most urgent verdict; otherwise the usual session.
  let label: string;
  let to: string;
  if (uncovered === 0) {
    label = nextLesson ? `Learn ${nextLesson.name} →` : 'Start →';
    to = nextLesson ? `/practice?focus=${nextLesson.skillId}` : '/practice';
  } else if (needs[0]) {
    label = needs[0].action.label;
    to = needs[0].action.to;
  } else if (due > 0) {
    label = `Review ${due} due ${due === 1 ? 'item' : 'items'} →`;
    to = '/practice';
  } else {
    label = nextLesson ? `Learn ${nextLesson.name} →` : 'Practise to stay sharp →';
    to = nextLesson ? `/practice?focus=${nextLesson.skillId}` : '/practice';
  }

  const pct = goal ? Math.min(1, doneToday / goal) : 0;

  return (
    <section className="metric today-card">
      <CardHead
        title="Today"
        info={
          <p>
            Things that need you come from the four areas below: anything marked <strong>Act</strong> or{' '}
            <strong>Watch</strong>. The button starts with the most urgent one.
          </p>
        }
      />
      <div className="today-body">
        <div className="today-main">
          <p className="start-title">{headline}</p>
          {needs.length > 0 && (
            <ul className="today-needs">
              {needs.map((n) => (
                <li key={n.headline}>
                  <StatusPill status={n.status} /> {n.headline}
                </li>
              ))}
            </ul>
          )}
          <button className="primary start-btn" onClick={() => navigate(to)}>
            {label}
          </button>
        </div>
        <div className="today-goal">
          <div className="goal-mini" aria-label={goal ? `${doneToday} of ${goal} questions today` : `${doneToday} questions today`}>
            <span className="goal-mini-n">{doneToday}</span>
            <span className="muted">{goal ? `of ${goal} today` : 'answered today'}</span>
          </div>
          {goal ? (
            <span className="progress-bar" aria-hidden>
              <span style={{ width: `${pct * 100}%` }} />
            </span>
          ) : (
            <Link to="/profile" className="muted small-link">
              Set a daily goal
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

function InsightCard({ state }: { state: { isLoading: boolean; data?: InsightResponse } }) {
  if (!state.isLoading && !state.data) return null;
  return (
    <section className="metric insight-card" aria-live="polite">
      <div className="insight-head">
        <h3>{state.data?.source === 'ai' ? 'Your coach' : 'Today’s tip'}</h3>
        {state.data?.source === 'ai' && <span className="pill">AI-generated</span>}
      </div>
      {state.isLoading ? (
        <div className="insight-skeleton" aria-label="Loading your tip">
          <span />
          <span />
        </div>
      ) : (
        <div className="insight-body">
          {state.data!.sentences.map((s, i) => (
            <p key={i}>{renderBold(s)}</p>
          ))}
        </div>
      )}
    </section>
  );
}
