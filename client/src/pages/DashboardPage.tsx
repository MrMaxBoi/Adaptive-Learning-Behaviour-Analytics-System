import type { DashboardSummaryResponse, InsightResponse, TopicOption } from '@fyp/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApi } from '../api/hooks.js';
import { renderBold } from '../components/MetricCard.js';
import { ActivityGrid, Delta, WeekCard } from '../components/metrics.js';
import { useItems, useMe, useProjection, useSummary, useTopics } from './progress/queries.js';

/**
 * Learner dashboard (§7.1, FR-50..53). Answers two questions only: what should
 * I do today, and how am I doing? The Today row and the coach come first,
 * then one tile per pillar (Memory, Topics, Accuracy & speed, Habits). Each
 * tile carries one sentence and one small visual, and opens a pillar page
 * that explains the numbers in depth.
 */
export function DashboardPage() {
  const api = useApi();
  const summary = useSummary();
  const topics = useTopics();
  const me = useMe();
  const projection = useProjection();
  const items = useItems();
  // Loaded separately so the metrics never wait on the AI (§6, NFR-02).
  const insight = useQuery({
    queryKey: ['insight'],
    queryFn: () => api.getInsight(),
    staleTime: 10 * 60_000,
    retry: false,
  });

  if (summary.isLoading) return <DashboardSkeleton />;
  if (summary.isError || !summary.data) return <p className="error">Could not load your dashboard.</p>;

  const d = summary.data;
  const list = topics.data?.topics ?? [];
  const bands = { at_risk: 0, fading: 0, strong: 0 };
  for (const i of items.data?.items ?? []) if (i.band) bands[i.band] += 1;
  const { dueToday, overdue } = d.revisionProgress.data;
  const due = dueToday + overdue;
  const lastRt = d.responseTime.data.at(-1);

  return (
    <div className="dash">
      <header className="dash-head">
        <h1>
          {greeting()}
          {me.data ? `, ${me.data.displayName.split(' ')[0]}` : ''}
        </h1>
        <p className="muted">{todayLine(d)}</p>
      </header>

      {/* ---------------- Today ---------------- */}
      <section className="tier tier-today" aria-label="Today">
        <StartCard summary={d} topics={topics.data?.topics} uncovered={topics.data?.uncoveredCount ?? 0} />
        <GoalRing done={d.revisionProgress.data.doneToday} goal={me.data?.dailyGoal ?? null} />
        <WeekCard h={d.highlights} />
        <InsightCard state={insight} />
      </section>

      {/* ---------------- Pillars ---------------- */}
      <h2 className="tier-title">Your progress</h2>
      <section className="tier tier-pillars" aria-label="Progress">
        <PillarTile
          to="/progress/memory"
          icon="🧠"
          title="Memory"
          sentence={projection.data?.sentence ?? d.revisionProgress.sentence}
        >
          <div className="tile-stats">
            <TileStat n={due} label="due now" warn={due > 0} />
            <TileStat n={bands.fading} label="fading" />
            <TileStat n={bands.at_risk} label="at risk" warn={bands.at_risk > 0} />
          </div>
        </PillarTile>

        <PillarTile
          to="/progress/topics"
          icon="🗺️"
          title="Topics"
          sentence={`You've opened **${list.filter((t) => t.uncovered).length} of ${list.length || 15}** topics and mastered **${list.filter((t) => t.status === 'mastered').length}**.`}
        >
          <TopicStrip topics={list} />
        </PillarTile>

        <PillarTile to="/progress/accuracy" icon="🎯" title="Accuracy & speed" sentence={d.overallAccuracy.sentence}>
          <div className="tile-stats">
            <div className="stat">
              <span className="n">{d.overallAccuracy.data.percent}%</span>
              <span className="l">right overall</span>
              <Delta now={d.highlights.accuracyThisWeek} before={d.highlights.accuracyLastWeek} unit=" pts" />
            </div>
            <div className="stat">
              <span className="n">{lastRt ? `${(lastRt.value / 1000).toFixed(1)}s` : '–'}</span>
              <span className="l">typical answer</span>
            </div>
          </div>
        </PillarTile>

        <PillarTile
          to="/progress/habits"
          icon="📅"
          title="Habits"
          sentence={
            d.highlights.streakDays > 0
              ? `You're on a **${d.highlights.streakDays}-day** streak.`
              : 'Practise today to start a streak.'
          }
        >
          <ActivityGrid cells={d.highlights.activity.slice(-14)} className="calendar calendar-strip" />
          <p className="muted tile-foot">Last 14 days</p>
        </PillarTile>
      </section>
    </div>
  );
}

/* ============================== helpers ============================== */

function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return 'Up late';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function todayLine(d: DashboardSummaryResponse): string {
  const { dueToday, overdue } = d.revisionProgress.data;
  const due = dueToday + overdue;
  if (due > 0) return `${due} ${due === 1 ? 'item is' : 'items are'} ready for review today.`;
  if (d.highlights.streakDays > 0) return `You're on a ${d.highlights.streakDays}-day streak. Keep it going.`;
  return 'A few minutes of practice today keeps it fresh.';
}

function DashboardSkeleton() {
  return (
    <div className="dash" aria-busy="true" aria-label="Loading your dashboard">
      <div className="tier tier-today">
        {[0, 1, 2].map((i) => (
          <div key={i} className="metric skeleton-card" />
        ))}
      </div>
    </div>
  );
}

/** A whole-card link to a pillar page: one sentence, one small visual. */
function PillarTile({
  to,
  icon,
  title,
  sentence,
  children,
}: {
  to: string;
  icon: string;
  title: string;
  sentence: string;
  children: ReactNode;
}) {
  return (
    <Link to={to} className="metric pillar-tile">
      <h3>
        <span aria-hidden>{icon}</span> {title}
      </h3>
      <p className="sentence">{renderBold(sentence)}</p>
      <div className="tile-visual">{children}</div>
      <span className="tile-more">See more →</span>
    </Link>
  );
}

function TileStat({ n, label, warn = false }: { n: number; label: string; warn?: boolean }) {
  return (
    <div className="stat">
      <span className={`n ${warn ? 'n-warn' : ''}`}>{n}</span>
      <span className="l">{label}</span>
    </div>
  );
}

/** One segment per topic, coloured by status; dashed when not opened. */
function TopicStrip({ topics }: { topics: TopicOption[] }) {
  return (
    <div className="topic-strip" role="img" aria-label={`${topics.filter((t) => t.status === 'mastered').length} of ${topics.length} topics mastered`}>
      {topics.map((t) => (
        <span key={t.skillId} className={`seg status-${t.status} ${t.uncovered ? '' : 'unopened'}`} title={t.name} />
      ))}
    </div>
  );
}

/* ============================== Today ============================== */

function StartCard({
  summary,
  topics,
  uncovered,
}: {
  summary: DashboardSummaryResponse;
  topics: TopicOption[] | undefined;
  uncovered: number;
}) {
  const navigate = useNavigate();
  const { dueToday, overdue } = summary.revisionProgress.data;
  const due = dueToday + overdue;
  const nextLesson = topics?.find((t) => !t.uncovered && t.hasIntro);

  let title: string;
  let detail: string;
  let to: string;
  if (uncovered === 0) {
    title = 'Start your first lesson';
    detail = nextLesson ? `${nextLesson.name}: a one-minute intro, then practice.` : 'A one-minute intro, then practice.';
    to = nextLesson ? `/practice?focus=${nextLesson.skillId}` : '/practice';
  } else if (due > 0) {
    title = "Start today's session";
    detail = `${due} ${due === 1 ? 'review' : 'reviews'} due, mixed across your ${uncovered} ${uncovered === 1 ? 'topic' : 'topics'}.`;
    to = '/practice';
  } else if (nextLesson) {
    title = 'Learn something new';
    detail = `Nothing due right now. Next lesson: ${nextLesson.name}.`;
    to = `/practice?focus=${nextLesson.skillId}`;
  } else {
    title = 'Keep it sharp';
    detail = 'Nothing due. A quick mixed session keeps everything fresh.';
    to = '/practice';
  }

  return (
    <section className="metric start-card">
      <h3>Up next</h3>
      <p className="start-title">{title}</p>
      <p className="muted start-detail">{detail}</p>
      <button className="primary start-btn" onClick={() => navigate(to)}>
        {title} →
      </button>
    </section>
  );
}

function GoalRing({ done, goal }: { done: number; goal: number | null }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const pct = goal ? Math.min(1, done / goal) : 0;
  return (
    <section className="metric goal-card">
      <h3>Daily goal</h3>
      <div className="goal-body">
        <svg
          viewBox="0 0 100 100"
          className="goal-ring"
          role="img"
          aria-label={goal ? `${done} of ${goal} questions today` : `${done} questions today`}
        >
          <circle cx="50" cy="50" r={r} className="ring-bg" />
          <circle
            cx="50"
            cy="50"
            r={r}
            className={`ring-fg ${pct >= 1 ? 'ring-done' : ''}`}
            strokeDasharray={c}
            strokeDashoffset={c * (1 - pct)}
          />
          <text x="50" y="47" className="ring-n">
            {done}
          </text>
          <text x="50" y="64" className="ring-l">
            {goal ? `of ${goal}` : 'today'}
          </text>
        </svg>
        <p className="goal-text">
          {goal === null ? (
            <>
              <Link to="/profile">Set a daily goal</Link> to track it here.
            </>
          ) : pct >= 1 ? (
            'Goal reached. Nice work.'
          ) : (
            `${goal - done} more to hit today's goal.`
          )}
        </p>
      </div>
    </section>
  );
}

function InsightCard({ state }: { state: { isLoading: boolean; data?: InsightResponse } }) {
  // If the insight request fails entirely, show nothing: the tiles carry their own sentences.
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
