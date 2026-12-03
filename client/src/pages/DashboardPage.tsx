import type {
  DashboardSummaryResponse,
  InsightResponse,
  NextUpResponse,
  ProjectionResponse,
  TopicOption,
} from '@fyp/shared';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApi } from '../api/hooks.js';
import { MetricCard, renderBold } from '../components/MetricCard.js';
import { PHONE, useMediaQuery } from '../hooks/useMediaQuery.js';

/**
 * Learner dashboard (§7.1, FR-50..53), in three tiers:
 *  1. Today: coach, one "start" action, daily goal, streak and this week.
 *  2. Progress: topic journey, where memory is heading, accuracy, retention.
 *  3. Details: the remaining proposal metrics, collapsed on phones.
 * Every number carries a comparison or a target, and topics link straight
 * into a focused practice session. The server computes all values and wording.
 */
export function DashboardPage() {
  const api = useApi();
  const phone = useMediaQuery(PHONE);
  const summary = useQuery({ queryKey: ['summary'], queryFn: () => api.getSummary() });
  const nextUp = useQuery({ queryKey: ['next-up'], queryFn: () => api.getNextUp() });
  const topics = useQuery({ queryKey: ['topics'], queryFn: () => api.getTopics() });
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });
  const projection = useQuery({ queryKey: ['projection'], queryFn: () => api.getProjection() });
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
  const chartH = phone ? 140 : 180;

  return (
    <div className="dash">
      <header className="dash-head">
        <h1>{greeting()}{me.data ? `, ${me.data.displayName.split(' ')[0]}` : ''}</h1>
        <p className="muted">{todayLine(d)}</p>
      </header>

      {/* ---------------- Tier 1: Today ---------------- */}
      <section className="tier tier-today" aria-label="Today">
        <StartCard summary={d} topics={topics.data?.topics} uncovered={topics.data?.uncoveredCount ?? 0} />
        <GoalRing done={d.revisionProgress.data.doneToday} goal={me.data?.dailyGoal ?? null} />
        <WeekCard h={d.highlights} />
        <InsightCard state={insight} />
      </section>

      {/* ---------------- Tier 2: Progress ---------------- */}
      <h2 className="tier-title">Your progress</h2>
      <section className="tier tier-progress" aria-label="Progress">
        {topics.data && <TopicJourney topics={topics.data.topics} />}
        {projection.data && <Projection data={projection.data} height={chartH + 40} phone={phone} />}
        <OverallAccuracy data={d.overallAccuracy} h={d.highlights} height={chartH} />
        <RetentionTrend data={d.retentionTrend} height={chartH} />
        <MasteryOverTime data={d.masteryOverTime} height={chartH + 20} />
      </section>

      {/* ---------------- Tier 3: Details ---------------- */}
      <h2 className="tier-title">Details</h2>
      <section className="tier tier-details" aria-label="Details">
        <Collapsible title="Weak items" phone={phone}>
          <WeakConcepts data={d.weakConcepts} />
        </Collapsible>
        {nextUp.data && (
          <Collapsible title="What to review next" phone={phone}>
            <NextUp data={nextUp.data} />
          </Collapsible>
        )}
        <Collapsible title="Activity" phone={phone}>
          <Activity h={d.highlights} />
        </Collapsible>
        <Collapsible title="Revision" phone={phone}>
          <RevisionProgress data={d.revisionProgress} />
        </Collapsible>
        <Collapsible title="Response time" phone={phone}>
          <ResponseTime data={d.responseTime} height={chartH - 20} />
        </Collapsible>
        <Collapsible title="Sessions" phone={phone}>
          <LearningHistory data={d.learningHistory} topics={topics.data?.topics} />
        </Collapsible>
      </section>
    </div>
  );
}

/* ============================== helpers ============================== */

const STATUS_LABEL: Record<TopicOption['status'], string> = {
  not_started: 'Not started',
  weak: 'Needs work',
  developing: 'Developing',
  mastered: 'Mastered',
};
const GROUP_LABEL: Record<string, string> = { hiragana: 'Hiragana', vocabulary: 'N5 vocabulary' };
const LINE_COLORS = ['var(--primary)', 'var(--accent)', 'var(--warn)', 'var(--ok)', 'var(--no)'];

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

/** Signed change with an arrow, or null when there's nothing to compare. */
function Delta({ now, before, unit = '' }: { now: number | null; before: number | null; unit?: string }) {
  if (now === null || before === null) return null;
  const diff = Math.round(now - before);
  if (diff === 0) return <span className="delta flat">no change vs last week</span>;
  const up = diff > 0;
  return (
    <span className={`delta ${up ? 'up' : 'down'}`}>
      {up ? '▲' : '▼'} {Math.abs(diff)}
      {unit} vs last week
    </span>
  );
}

/** On phones a <details> collapsed by default; elsewhere an always-open card. */
function Collapsible({ title, phone, children }: { title: string; phone: boolean; children: ReactNode }) {
  if (!phone) return <>{children}</>;
  return (
    <details className="metric collapsible">
      <summary>{title}</summary>
      <div className="collapsible-body">{children}</div>
    </details>
  );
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

/* ============================== Tier 1 ============================== */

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
        <svg viewBox="0 0 100 100" className="goal-ring" role="img" aria-label={goal ? `${done} of ${goal} questions today` : `${done} questions today`}>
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

function WeekCard({ h }: { h: DashboardSummaryResponse['highlights'] }) {
  return (
    <section className="metric week-card">
      <h3>This week</h3>
      <div className="week-stats">
        <div className="stat">
          <span className="n">
            {h.streakDays}
            <span className="unit">{h.streakDays === 1 ? ' day' : ' days'}</span>
          </span>
          <span className="l">streak</span>
        </div>
        <div className="stat">
          <span className="n">{h.questionsThisWeek}</span>
          <span className="l">questions</span>
          <Delta now={h.questionsThisWeek} before={h.questionsLastWeek} />
        </div>
        <div className="stat">
          <span className="n">{h.accuracyThisWeek === null ? '–' : `${h.accuracyThisWeek}%`}</span>
          <span className="l">accuracy</span>
          <Delta now={h.accuracyThisWeek} before={h.accuracyLastWeek} unit=" pts" />
        </div>
      </div>
    </section>
  );
}

function InsightCard({ state }: { state: { isLoading: boolean; data?: InsightResponse } }) {
  // If the insight request fails entirely, show nothing: the cards carry their own sentences.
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

/* ============================== Tier 2 ============================== */

function TopicJourney({ topics }: { topics: TopicOption[] }) {
  const navigate = useNavigate();
  const groups = new Map<string, TopicOption[]>();
  for (const t of topics) groups.set(t.topic, [...(groups.get(t.topic) ?? []), t]);
  const mastered = topics.filter((t) => t.status === 'mastered').length;
  const uncovered = topics.filter((t) => t.uncovered).length;

  return (
    <MetricCard
      title="Topic journey"
      sentence={`You've opened **${uncovered} of ${topics.length}** topics and mastered **${mastered}**. Tap a topic to practise it.`}
      className="journey-card"
    >
      {[...groups.entries()].map(([group, list]) => (
        <div key={group} className="journey-group">
          <h4 className="topic-group-title">{GROUP_LABEL[group] ?? group}</h4>
          <ol className="journey">
            {list.map((t) => (
              <li key={t.skillId}>
                <button
                  className={`journey-step status-${t.status} ${t.uncovered ? '' : 'unopened'}`}
                  onClick={() => navigate(`/practice?focus=${t.skillId}`)}
                  title={`${t.name}: ${t.uncovered ? STATUS_LABEL[t.status] : 'New lesson'}`}
                >
                  <span className="journey-dot" aria-hidden>
                    {t.status === 'mastered' ? '✓' : t.uncovered ? '' : '✨'}
                  </span>
                  <span className="journey-name">{t.name}</span>
                  <span className="journey-meta">
                    {t.uncovered ? STATUS_LABEL[t.status] : 'New lesson'}
                    {t.dueCount > 0 && ` · ${t.dueCount} due`}
                  </span>
                  <span className="topic-bar" aria-hidden>
                    <span style={{ width: `${t.masteryPercent ?? 0}%` }} />
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </MetricCard>
  );
}

function Projection({ data, height, phone }: { data: ProjectionResponse; height: number; phone: boolean }) {
  const navigate = useNavigate();
  const rows = data.days.map((day, i) => {
    const row: Record<string, number | string> = { day: day === 0 ? 'Now' : `+${day}d` };
    data.concepts.forEach((c, k) => (row[`c${k}`] = c.points[i]!));
    return row;
  });
  return (
    <MetricCard title="Where your memory is heading" sentence={data.sentence} className="projection-card">
      {data.concepts.length > 0 && (
        <>
          <ResponsiveContainer width="100%" height={height}>
            <LineChart data={rows} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="day" />
              <YAxis domain={[0, 100]} ticks={[0, 50, 100]} unit="%" />
              <Tooltip />
              <ReferenceLine y={50} strokeDasharray="4 4" stroke="var(--no)" label={phone ? undefined : { value: 'likely forgotten', position: 'insideBottomRight', fill: 'var(--muted)', fontSize: 11 }} />
              {data.concepts.map((c, k) => (
                <Line
                  key={c.conceptId}
                  type="monotone"
                  dataKey={`c${k}`}
                  name={c.label}
                  stroke={LINE_COLORS[k % LINE_COLORS.length]}
                  strokeWidth={2}
                  dot={!phone}
                  isAnimationActive={false}
                />
              ))}
              {!phone && <Legend wrapperStyle={{ fontSize: 12 }} />}
            </LineChart>
          </ResponsiveContainer>
          <div className="chip-row">
            {data.concepts.map((c, k) => (
              <button
                key={c.conceptId}
                className="chip"
                disabled={!c.skillId}
                onClick={() => c.skillId && navigate(`/practice?focus=${c.skillId}`)}
              >
                <span className="chip-dot" style={{ background: LINE_COLORS[k % LINE_COLORS.length] }} />
                {c.label}
                {c.forgetInDays !== null && <span className="muted"> · {c.forgetInDays === 0 ? 'now' : `${c.forgetInDays}d`}</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </MetricCard>
  );
}

function OverallAccuracy({
  data,
  h,
  height,
}: {
  data: DashboardSummaryResponse['overallAccuracy'];
  h: DashboardSummaryResponse['highlights'];
  height: number;
}) {
  return (
    <MetricCard title="Accuracy" sentence={data.sentence} className="accuracy-card">
      <div className="big-row">
        <span className="big-number">{data.data.percent}%</span>
        <Delta now={h.accuracyThisWeek} before={h.accuracyLastWeek} unit=" pts" />
      </div>
      {data.data.trend.length > 1 ? (
        <ResponsiveContainer width="100%" height={height}>
          <LineChart data={data.data.trend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} />
            <YAxis domain={[0, 100]} ticks={[0, 50, 100]} />
            <Tooltip />
            <Line type="monotone" dataKey="value" name="Accuracy %" stroke="var(--primary)" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <p className="empty-hint">Practise on two different days to see your trend.</p>
      )}
    </MetricCard>
  );
}

function RetentionTrend({ data, height }: { data: DashboardSummaryResponse['retentionTrend']; height: number }) {
  return (
    <MetricCard title="Memory strength" sentence={data.sentence} className="retention-card">
      {data.data.length > 1 ? (
        <ResponsiveContainer width="100%" height={height}>
          <LineChart data={data.data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} />
            <YAxis domain={[0, 100]} ticks={[0, 50, 100]} />
            <Tooltip />
            <Line type="monotone" dataKey="value" name="Memory %" stroke="var(--accent)" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <p className="empty-hint">This fills in as you review over a few days.</p>
      )}
    </MetricCard>
  );
}

/** Okabe-Ito colours: colour-blind safe and readable on light and dark. */
const LINE_COLOURS = ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00'];
const MAX_LINES = LINE_COLOURS.length;

function MasteryOverTime({ data, height }: { data: DashboardSummaryResponse['masteryOverTime']; height: number }) {
  const topics = data.data;
  // Most recently practised topics first; show up to 4 by default.
  const [picked, setPicked] = useState<string[] | null>(null);
  const shown = picked ?? topics.slice(0, 4).map((t) => t.skillId);

  const rows = useMemo(() => {
    const byDate = new Map<string, Record<string, number | string>>();
    for (const t of topics) {
      if (!shown.includes(t.skillId)) continue;
      for (const p of t.points) {
        const row = byDate.get(p.date) ?? { date: p.date };
        row[t.skillId] = p.value;
        byDate.set(p.date, row);
      }
    }
    return [...byDate.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }, [topics, shown]);

  const toggle = (id: string) => {
    const next = shown.includes(id) ? shown.filter((x) => x !== id) : [...shown, id].slice(-MAX_LINES);
    setPicked(next);
  };
  const colourOf = (id: string) => LINE_COLOURS[Math.max(0, shown.indexOf(id)) % MAX_LINES];

  return (
    <MetricCard title="Mastery over time" sentence={data.sentence} className="mastery-time-card">
      {rows.length > 1 ? (
        <ResponsiveContainer width="100%" height={height}>
          <LineChart data={rows} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} />
            <YAxis domain={[0, 100]} ticks={[0, 50, 100]} />
            <Tooltip />
            {topics
              .filter((t) => shown.includes(t.skillId))
              .map((t) => (
                <Line
                  key={t.skillId}
                  type="monotone"
                  dataKey={t.skillId}
                  name={t.skillName}
                  stroke={colourOf(t.skillId)}
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  connectNulls
                />
              ))}
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <p className="empty-hint">
          {topics.length ? 'Practise on another day to see your topics grow.' : 'Practise a topic to start its line.'}
        </p>
      )}
      {topics.length > 0 && (
        <div className="chip-row" role="group" aria-label="Topics to show">
          {topics.map((t) => {
            const on = shown.includes(t.skillId);
            return (
              <button
                key={t.skillId}
                type="button"
                className={on ? 'chip selected' : 'chip'}
                aria-pressed={on}
                onClick={() => toggle(t.skillId)}
              >
                {on && <span className="chip-dot" style={{ background: colourOf(t.skillId) }} />}
                {t.skillName}
              </button>
            );
          })}
        </div>
      )}
      {topics.length > MAX_LINES && <p className="field-hint">Up to {MAX_LINES} topics at a time.</p>}
    </MetricCard>
  );
}

/* ============================== Tier 3 ============================== */

function WeakConcepts({ data }: { data: DashboardSummaryResponse['weakConcepts'] }) {
  const navigate = useNavigate();
  return (
    <MetricCard title="Weak items" sentence={data.sentence}>
      {data.data.length > 0 ? (
        <ul className="concept-list">
          {data.data.map((w) => (
            <li key={w.conceptId}>
              <button
                className={`concept-btn band-${w.band}`}
                disabled={!w.skillId}
                onClick={() => w.skillId && navigate(`/practice?focus=${w.skillId}`)}
              >
                <span>{w.label}</span>
                <span className="concept-go" aria-hidden>
                  Practise →
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-hint">Nothing slipping right now.</p>
      )}
    </MetricCard>
  );
}

function NextUp({ data }: { data: NextUpResponse }) {
  return (
    <MetricCard title="What to review next" sentence={data.sentence}>
      <ul className="nextup-list">
        {data.items.map((it) => (
          <li key={`${it.reason}-${it.conceptId}`}>
            <strong>{it.label}</strong>
            <span className="muted"> · {it.reasonText.replace(/\*\*/g, '')}</span>
          </li>
        ))}
      </ul>
    </MetricCard>
  );
}

/** 8-week activity calendar: columns are weeks, rows are days. */
function Activity({ h }: { h: DashboardSummaryResponse['highlights'] }) {
  const max = Math.max(1, ...h.activity.map((p) => p.value));
  const level = (v: number) => (v === 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4)));
  const activeDays = h.activity.filter((p) => p.value > 0).length;
  return (
    <MetricCard
      title="Activity"
      sentence={`You practised on **${activeDays}** of the last ${h.activity.length} days.`}
    >
      <div className="calendar" role="img" aria-label={`Practised on ${activeDays} of the last ${h.activity.length} days`}>
        {h.activity.map((p) => (
          <span key={p.date} className={`cal-cell l${level(p.value)}`} title={`${p.date}: ${p.value} questions`} />
        ))}
      </div>
      <div className="cal-legend muted">
        Less
        {[0, 1, 2, 3, 4].map((l) => (
          <span key={l} className={`cal-cell l${l}`} />
        ))}
        More
      </div>
    </MetricCard>
  );
}

function RevisionProgress({ data }: { data: DashboardSummaryResponse['revisionProgress'] }) {
  const { dueToday, doneToday, overdue } = data.data;
  return (
    <MetricCard title="Revision" sentence={data.sentence}>
      <div className="stat-row">
        <div className="stat">
          <span className="n">{doneToday}</span>
          <span className="l">done today</span>
        </div>
        <div className="stat">
          <span className="n">{dueToday}</span>
          <span className="l">due today</span>
        </div>
        <div className="stat">
          <span className={`n ${overdue > 0 ? 'n-warn' : ''}`}>{overdue}</span>
          <span className="l">overdue</span>
        </div>
      </div>
    </MetricCard>
  );
}

function ResponseTime({ data, height }: { data: DashboardSummaryResponse['responseTime']; height: number }) {
  const series = data.data.map((p) => ({ ...p, seconds: Math.round(p.value / 100) / 10 }));
  return (
    <MetricCard title="Response time" sentence={data.sentence}>
      {series.length > 1 ? (
        <ResponsiveContainer width="100%" height={height}>
          <LineChart data={series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} />
            <YAxis unit="s" />
            <Tooltip />
            <Line type="monotone" dataKey="seconds" name="Seconds per answer" stroke="var(--ok)" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <p className="empty-hint">Shows after your second session.</p>
      )}
    </MetricCard>
  );
}

function LearningHistory({
  data,
  topics,
}: {
  data: DashboardSummaryResponse['learningHistory'];
  topics: TopicOption[] | undefined;
}) {
  const name = new Map((topics ?? []).map((t) => [t.skillId, t.name]));
  const focused = data.data.filter((s) => s.focusSkillId).length;
  const mixed = data.data.length - focused;
  return (
    <MetricCard title="Sessions" sentence={data.sentence}>
      {data.data.length > 0 && (
        <>
          <div className="mix-bar" role="img" aria-label={`${focused} focused, ${mixed} mixed sessions`}>
            <span className="mix-focused" style={{ flex: focused || 0.0001 }} />
            <span className="mix-mixed" style={{ flex: mixed || 0.0001 }} />
          </div>
          <p className="mix-legend muted">
            <span className="chip-dot mix-focused" /> {focused} on one topic
            <span className="chip-dot mix-mixed" /> {mixed} mixed
          </p>
          <ul className="history-list">
            {data.data.slice(0, 8).map((s) => (
              <li key={s.sessionId}>
                <span className="h-date">{new Date(s.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                <span className="h-what">
                  {s.focusSkillId ? name.get(s.focusSkillId) ?? s.focusSkillId : s.strategy === 'static' ? 'Baseline set' : 'Mixed'}
                </span>
                <span className="h-n">{s.answered} Q</span>
                <span className="h-acc">{s.accuracy}%</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </MetricCard>
  );
}

function shortDate(iso: string): string {
  const [, m, d] = iso.split('-');
  return m && d ? `${Number(d)}/${Number(m)}` : iso;
}
