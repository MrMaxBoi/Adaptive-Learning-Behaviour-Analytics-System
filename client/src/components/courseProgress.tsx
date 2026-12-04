import type { DashboardSummaryResponse, TopicOption } from '@fyp/shared';
import { CardHead } from './MetricCard.js';

/**
 * Learner-facing course progress: one step line, scaled to the group the
 * learner is in (Hiragana 10, Katakana 10, N5 7), not to all 27 topics. A step
 * appears when a topic crosses the 95% mastery line. It deliberately refuses
 * to draw a trend from less than a week of data — three points are noise.
 */

type Series = DashboardSummaryResponse['masteryOverTime'];
type Group = 'hiragana' | 'katakana' | 'vocabulary';

const GROUPS: Group[] = ['hiragana', 'katakana', 'vocabulary'];
const GROUP_LABEL: Record<Group, string> = {
  hiragana: 'Hiragana',
  katakana: 'Katakana',
  vocabulary: 'N5 vocabulary',
};
const DAY = 86_400_000;
const MASTERED = 95;

const groupOf = (skillId: string): Group =>
  skillId.startsWith('hira-') ? 'hiragana' : skillId.startsWith('kata-') ? 'katakana' : 'vocabulary';

/** The last recorded value on or before `date`, or null before the first one. */
function valueAt(points: Array<{ date: string; value: number }>, date: string): number | null {
  let value: number | null = null;
  for (const p of points) if (p.date <= date) value = p.value;
  return value;
}

function countAt(series: Series['data'], ids: Set<string>, date: string): number {
  let n = 0;
  for (const t of series) {
    if (!ids.has(t.skillId)) continue;
    const v = valueAt(t.points, date);
    if (v !== null && v >= MASTERED) n += 1;
  }
  return n;
}

/** Monday of the ISO week, as YYYY-MM-DD. */
function weekKey(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

const shortDate = (iso: string): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
};

export function CourseProgress({ series, topics }: { series: Series; topics: TopicOption[] }) {
  const total = topics.length;
  const mastered = topics.filter((t) => t.status === 'mastered').length;
  const group = GROUPS.find((g) => topics.some((t) => groupOf(t.skillId) === g && t.status !== 'mastered')) ?? null;
  const groupTopics = group ? topics.filter((t) => groupOf(t.skillId) === group) : [];
  const groupSize = groupTopics.length;
  const groupMastered = groupTopics.filter((t) => t.status === 'mastered').length;

  const dates = [...new Set(series.data.flatMap((t) => t.points.map((p) => p.date)))].sort();
  const allIds = new Set(topics.map((t) => t.skillId));
  const dailyOverall = dates.map((date) => ({ date, count: countAt(series.data, allIds, date) }));

  const lastDate = dates.at(-1);
  const firstDate = dates[0];
  const spanDays = firstDate && lastDate ? (Date.parse(lastDate) - Date.parse(firstDate)) / DAY : 0;
  const cutoff = lastDate ? new Date(Date.parse(lastDate) - 7 * DAY).toISOString().slice(0, 10) : null;
  const before = cutoff
    ? dailyOverall.filter((d) => d.date <= cutoff).at(-1)?.count ?? dailyOverall[0]?.count ?? 0
    : 0;
  const delta = Math.max(0, mastered - before);

  const groupIds = new Set(groupTopics.map((t) => t.skillId));
  const weekly = new Map<string, number>();
  for (const date of dates) weekly.set(weekKey(date), countAt(series.data, groupIds, date));
  const points = [...weekly.entries()].map(([date, count]) => ({ date, count })).slice(-6);
  const showChart = Boolean(group) && spanDays >= 7 && points.length >= 2;

  return (
    <section className="metric course-card">
      <CardHead
        title="Course progress"
        info={{
          shows: 'How many topics you have mastered, and when each one got there.',
          read: (
            <>
              A topic counts as mastered at <strong>95%</strong>. The line steps up when one crosses that line, and can
              step down if it fades. It is scaled to the group you are in now, not to all {total} topics.
            </>
          ),
          todo: 'Keep going; the next step is the next topic.',
        }}
      />
      <div className="course-copy">
        <p className="course-number">
          <b>{mastered}</b>
          <span>of {total} mastered</span>
        </p>
        <p className={`course-delta ${delta === 0 ? 'is-flat' : ''}`}>
          {delta > 0 ? `+${delta} this week` : 'No new topics this week'}
        </p>
        {group && (
          <p className="course-caption">
            <b>{GROUP_LABEL[group]}</b> · {groupMastered} of {groupSize}
            {groupMastered < groupSize ? ` · ${groupSize - groupMastered} to go` : ' · complete'}
          </p>
        )}
      </div>
      {showChart && group ? (
        <CourseChart points={points} max={groupSize} label={GROUP_LABEL[group]} />
      ) : (
        <p className="course-early">
          {group ? 'The line starts after a week of practice.' : 'Every topic is mastered.'}
        </p>
      )}
    </section>
  );
}

function CourseChart({
  points,
  max,
  label,
}: {
  points: Array<{ date: string; count: number }>;
  max: number;
  label: string;
}) {
  const W = 340;
  const H = 112;
  const L = 6;
  const R = 26;
  const T = 10;
  const B = 20;
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, points.length - 1);
  const y = (v: number) => H - B - (v / Math.max(1, max)) * (H - T - B);
  const path = points
    .map((p, i) => (i === 0 ? `M${x(i)} ${y(p.count)}` : `H${x(i)} V${y(p.count)}`))
    .join(' ');
  const last = points.at(-1)!;
  const first = points[0]!;

  return (
    <div className="course-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: ${last.count} of ${max} topics mastered`}>
        <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke="var(--border)" />
        <line x1={L} y1={y(max)} x2={W - R} y2={y(max)} stroke="var(--border)" strokeDasharray="4 4" />
        <text x={W - R + 4} y={y(max) + 3} fontSize="9" fill="var(--muted)">
          {max}
        </text>
        <path d={path} fill="none" stroke="var(--primary)" strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx={x(points.length - 1)} cy={y(last.count)} r="4" fill="var(--primary)" />
        <text
          x={x(points.length - 1)}
          y={y(last.count) - 8}
          fontSize="10"
          fontWeight="800"
          fill="var(--primary)"
          textAnchor="middle"
        >
          {last.count}
        </text>
        <text x={L} y={H - 4} fontSize="9" fill="var(--muted)">
          {shortDate(first.date)}
        </text>
        <text x={W - R} y={H - 4} fontSize="9" fill="var(--muted)" textAnchor="end">
          This week
        </text>
      </svg>
    </div>
  );
}
