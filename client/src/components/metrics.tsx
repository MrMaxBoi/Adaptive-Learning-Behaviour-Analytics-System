import type {
  DashboardSummaryResponse,
  ItemDetail,
  NextUpResponse,
  ProjectionResponse,
  TopicOption,
} from '@fyp/shared';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { CardHead, MetricCard } from './MetricCard.js';
import { CARD_INFO } from './cardInfo.js';

/**
 * Metric cards shared by the dashboard and the pillar pages. Each card takes
 * its server-written sentence plus data; charts only draw once there are at
 * least two days to compare, and show dots while the series is short so a
 * line never suggests data that isn't there.
 */

export const STATUS_LABEL: Record<TopicOption['status'], string> = {
  not_started: 'Not started',
  weak: 'Needs work',
  developing: 'Developing',
  mastered: 'Mastered',
};
export const GROUP_LABEL: Record<string, string> = {
  hiragana: 'Hiragana',
  katakana: 'Katakana',
  vocabulary: 'N5 vocabulary',
};
export const LINE_COLORS = ['var(--primary)', 'var(--accent)', 'var(--warn)', 'var(--ok)', 'var(--no)'];
/** Okabe-Ito colours: colour-blind safe and readable on light and dark. */
const LINE_COLOURS = ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00'];
const MAX_LINES = LINE_COLOURS.length;

const BAND_LABEL = { strong: 'Strong', fading: 'Fading', at_risk: 'At risk' } as const;

export function shortDate(iso: string): string {
  const [, m, d] = iso.split('-');
  return m && d ? `${Number(d)}/${Number(m)}` : iso;
}

/** Dots on short series so 2-3 points read as points, not a trend. */
const dotsFor = (n: number) => (n <= 10 ? { r: 3 } : false);

/** Signed change with an arrow, or null when there's nothing to compare. */
export function Delta({ now, before, unit = '' }: { now: number | null; before: number | null; unit?: string }) {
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

export function ago(iso: string | null, now = Date.now()): string {
  if (!iso) return 'Never';
  const days = Math.floor((now - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}

export function dueText(d: number | null): string {
  if (d === null) return '–';
  if (d < 0) return `Overdue ${-d}d`;
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  return `In ${d} days`;
}

/* ------------------------------ topics ------------------------------ */

export function TopicJourney({
  topics,
  linkTo = (t) => `/progress/topics/${t.skillId}`,
  hint = 'Tap a topic to see its details.',
}: {
  topics: TopicOption[];
  linkTo?: (t: TopicOption) => string;
  hint?: string;
}) {
  const navigate = useNavigate();
  const groups = new Map<string, TopicOption[]>();
  for (const t of topics) groups.set(t.topic, [...(groups.get(t.topic) ?? []), t]);
  const mastered = topics.filter((t) => t.status === 'mastered').length;
  const uncovered = topics.filter((t) => t.uncovered).length;

  return (
    <MetricCard
      title="Topic journey"
      sentence={`You've opened **${uncovered} of ${topics.length}** topics and mastered **${mastered}**. ${hint}`}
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
                  onClick={() => navigate(linkTo(t))}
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

export function MasteryOverTime({
  data,
  height,
  only,
}: {
  data: DashboardSummaryResponse['masteryOverTime'];
  height: number;
  /** Show a single topic (topic page) with no picker. */
  only?: string;
}) {
  const topics = only ? data.data.filter((t) => t.skillId === only) : data.data;
  const [picked, setPicked] = useState<string[] | null>(null);
  const shown = picked ?? topics.slice(0, 4).map((t) => t.skillId);
  const enough = topics.some((t) => shown.includes(t.skillId) && t.points.length > 1);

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
  const sentence = only
    ? enough
      ? 'How sure we are that you know this topic, on each day you practised it.'
      : 'Practise this topic on another day to start its line.'
    : data.sentence;

  return (
    <MetricCard title="Mastery over time" sentence={sentence} className="mastery-time-card">
      {enough ? (
        <ResponsiveContainer width="100%" height={height}>
          <LineChart data={rows} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} />
            <YAxis domain={[0, 100]} ticks={[0, 50, 100]} unit="%" />
            <Tooltip labelFormatter={(l) => shortDate(String(l))} />
            {topics
              .filter((t) => shown.includes(t.skillId))
              .map((t) => (
                <Line
                  key={t.skillId}
                  type="linear"
                  dataKey={t.skillId}
                  name={t.skillName}
                  stroke={colourOf(t.skillId)}
                  strokeWidth={2}
                  dot={dotsFor(rows.length)}
                  connectNulls
                />
              ))}
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <p className="empty-hint">
          {topics.length ? 'Lines appear once a topic has been practised on two different days.' : 'Practise a topic to start its line.'}
        </p>
      )}
      {!only && topics.length > 0 && (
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
    </MetricCard>
  );
}

/* ------------------------------ memory ------------------------------ */

export function Projection({ data, height, phone }: { data: ProjectionResponse; height: number; phone: boolean }) {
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
              <ReferenceLine
                y={50}
                strokeDasharray="4 4"
                stroke="var(--no)"
                label={phone ? undefined : { value: 'likely forgotten', position: 'insideBottomRight', fill: 'var(--muted)', fontSize: 11 }}
              />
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

export function RetentionTrend({ data, height }: { data: DashboardSummaryResponse['retentionTrend']; height: number }) {
  return (
    <MetricCard title="Memory strength" sentence={data.sentence} className="retention-card">
      {data.data.length > 1 ? (
        <ResponsiveContainer width="100%" height={height}>
          <LineChart data={data.data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} />
            <YAxis domain={[0, 100]} ticks={[0, 50, 100]} unit="%" />
            <Tooltip labelFormatter={(l) => shortDate(String(l))} />
            <ReferenceLine y={50} strokeDasharray="4 4" stroke="var(--no)" />
            <Line type="linear" dataKey="value" name="Average memory %" stroke="var(--accent)" strokeWidth={2} dot={dotsFor(data.data.length)} />
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <p className="empty-hint">This fills in as you review over a few days.</p>
      )}
    </MetricCard>
  );
}

export function RevisionProgress({ data }: { data: DashboardSummaryResponse['revisionProgress'] }) {
  const { dueToday, doneToday, overdue } = data.data;
  return (
    <MetricCard title="Revision" sentence={data.sentence} className="revision-card">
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

export function NextUp({ data }: { data: NextUpResponse }) {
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

/**
 * Per-item table: memory strength, last seen, next review, accuracy. On
 * phones each row wraps into a two-line card (CSS).
 */
export function ItemTable({
  items,
  showTopic = true,
  filters = true,
  empty = 'Nothing here yet.',
}: {
  items: ItemDetail[];
  showTopic?: boolean;
  filters?: boolean;
  empty?: string;
}) {
  const [band, setBand] = useState<'all' | 'at_risk' | 'fading' | 'strong'>('all');
  const shown = band === 'all' ? items : items.filter((i) => i.band === band);
  const count = (b: string) => items.filter((i) => i.band === b).length;
  return (
    <div className="item-table">
      {filters && (
        <div className="chip-row" role="group" aria-label="Filter items">
          {(['all', 'at_risk', 'fading', 'strong'] as const).map((b) => (
            <button key={b} type="button" className={band === b ? 'chip selected' : 'chip'} aria-pressed={band === b} onClick={() => setBand(b)}>
              {b === 'all' ? `All (${items.length})` : `${BAND_LABEL[b]} (${count(b)})`}
            </button>
          ))}
        </div>
      )}
      {shown.length === 0 ? (
        <p className="empty-hint">{empty}</p>
      ) : (
        <ul className={`item-rows ${showTopic ? '' : 'no-topic'}`}>
          <li className="item-row item-head" aria-hidden>
            <span className="i-label">Item</span>
            {showTopic && <span className="i-topic">Topic</span>}
            <span className="i-mem">Memory</span>
            <span className="i-last">Last seen</span>
            <span className="i-due">Next review</span>
            <span className="i-acc">Right</span>
          </li>
          {shown.map((i) => (
            <li key={i.conceptId} className={`item-row ${i.seen ? '' : 'unseen'}`}>
              <span className="i-label">{i.label}</span>
              {showTopic && <span className="i-topic muted">{i.skillName}</span>}
              <span className="i-mem">
                {i.recall === null ? (
                  <span className="muted">Not seen yet</span>
                ) : (
                  <>
                    <span className={`mem-bar band-${i.band}`} aria-hidden>
                      <span style={{ width: `${i.recall}%` }} />
                    </span>
                    <span className={`mem-label band-text-${i.band}`}>
                      {i.recall}% · {BAND_LABEL[i.band!]}
                    </span>
                  </>
                )}
              </span>
              <span className="i-last muted">{i.seen ? ago(i.lastSeenAt) : '–'}</span>
              <span className={`i-due ${i.dueInDays !== null && i.dueInDays < 0 ? 'n-warn' : ''}`}>{dueText(i.dueInDays)}</span>
              <span className="i-acc">{i.attempts ? `${i.correct}/${i.attempts}` : '–'}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* --------------------------- accuracy & speed --------------------------- */

export function OverallAccuracy({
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
            <YAxis domain={[0, 100]} ticks={[0, 50, 100]} unit="%" />
            <Tooltip labelFormatter={(l) => shortDate(String(l))} />
            <Line type="linear" dataKey="value" name="Right %" stroke="var(--primary)" strokeWidth={2} dot={dotsFor(data.data.trend.length)} />
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <p className="empty-hint">Practise on two different days to see your trend.</p>
      )}
    </MetricCard>
  );
}

export function ResponseTime({ data, height }: { data: DashboardSummaryResponse['responseTime']; height: number }) {
  const series = data.data.map((p) => ({ ...p, seconds: Math.round(p.value / 100) / 10 }));
  return (
    <MetricCard title="Response time" sentence={data.sentence} className="speed-card">
      {series.length > 1 ? (
        <ResponsiveContainer width="100%" height={height}>
          <LineChart data={series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} />
            <YAxis unit="s" allowDecimals={false} />
            <Tooltip labelFormatter={(l) => shortDate(String(l))} />
            <Line type="linear" dataKey="seconds" name="Seconds per answer (typical)" stroke="var(--ok)" strokeWidth={2} dot={dotsFor(series.length)} />
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <p className="empty-hint">Shows once you've practised on two different days.</p>
      )}
    </MetricCard>
  );
}

/** Right % per topic, from per-item rows (seen topics only). */
export function AccuracyByTopic({ items }: { items: ItemDetail[] }) {
  const navigate = useNavigate();
  const by = new Map<string, { id: string; name: string; n: number; c: number }>();
  for (const i of items) {
    if (!i.attempts) continue;
    const t = by.get(i.skillId) ?? { id: i.skillId, name: i.skillName, n: 0, c: 0 };
    t.n += i.attempts;
    t.c += i.correct;
    by.set(i.skillId, t);
  }
  const rows = [...by.values()].map((t) => ({ ...t, pct: Math.round((t.c / t.n) * 100) })).sort((a, b) => a.pct - b.pct);
  const lowest = rows[0];
  return (
    <MetricCard
      title="Accuracy by topic"
      sentence={lowest ? `**${lowest.name}** is where you get the most wrong (${lowest.pct}% right).` : 'Answer a few questions to compare your topics.'}
      className="acc-topic-card"
    >
      {rows.length > 0 && (
        <ul className="hbar-list">
          {rows.map((t) => (
            <li key={t.id}>
              <button className="hbar-btn" onClick={() => navigate(`/progress/topics/${t.id}`)}>
                <span className="hbar-head">
                  <span>{t.name}</span>
                  <span className="muted">
                    {t.pct}% · {t.c}/{t.n}
                  </span>
                </span>
                <span className="progress-bar" aria-hidden>
                  <span className={t.pct < 60 ? 'weak-fill' : ''} style={{ width: `${t.pct}%` }} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </MetricCard>
  );
}

/** Items answered at least twice, most often wrong first. */
export function HardestItems({ items, limit = 8 }: { items: ItemDetail[]; limit?: number }) {
  const rows = items
    .filter((i) => i.attempts >= 2 && i.accuracy !== null && i.accuracy < 100)
    .sort((a, b) => a.accuracy! - b.accuracy! || b.attempts - a.attempts)
    .slice(0, limit);
  return (
    <MetricCard
      title="Your hardest items"
      sentence={rows.length ? `You miss **${rows[0]!.label}** most often.` : 'No item has tripped you up more than once. Nice.'}
      className="hardest-card"
    >
      {rows.length > 0 && <ItemTable items={rows} filters={false} />}
    </MetricCard>
  );
}

/* ------------------------------ habits ------------------------------ */

export function WeekCard({ h }: { h: DashboardSummaryResponse['highlights'] }) {
  return (
    <section className="metric week-card">
      <CardHead title="This week" info={CARD_INFO['This week']} />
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

/** Activity calendar: columns are weeks, rows are days. `days` trims to the most recent N. */
export function Activity({ h, days }: { h: DashboardSummaryResponse['highlights']; days?: number }) {
  const cells = days ? h.activity.slice(-days) : h.activity;
  const max = Math.max(1, ...cells.map((p) => p.value));
  const level = (v: number) => (v === 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4)));
  const activeDays = cells.filter((p) => p.value > 0).length;
  return (
    <MetricCard title="Activity" sentence={`You practised on **${activeDays}** of the last ${cells.length} days.`} className="activity-card">
      <ActivityGrid cells={cells} level={level} />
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

export function ActivityGrid({
  cells,
  level,
  className = 'calendar',
}: {
  cells: Array<{ date: string; value: number }>;
  level?: (v: number) => number;
  className?: string;
}) {
  const max = Math.max(1, ...cells.map((p) => p.value));
  const lv = level ?? ((v: number) => (v === 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4))));
  const active = cells.filter((p) => p.value > 0).length;
  return (
    <div className={className} role="img" aria-label={`Practised on ${active} of the last ${cells.length} days`}>
      {cells.map((p) => (
        <span key={p.date} className={`cal-cell l${lv(p.value)}`} title={`${p.date}: ${p.value} questions`} />
      ))}
    </div>
  );
}

export function LearningHistory({
  data,
  topics,
  limit = 8,
}: {
  data: DashboardSummaryResponse['learningHistory'];
  topics: TopicOption[] | undefined;
  limit?: number;
}) {
  const name = new Map((topics ?? []).map((t) => [t.skillId, t.name]));
  const focused = data.data.filter((s) => s.focusSkillId).length;
  const mixed = data.data.length - focused;
  return (
    <MetricCard title="Sessions" sentence={data.sentence} className="sessions-card">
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
            {data.data.slice(0, limit).map((s) => (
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
