import type { ProjectionResponse } from '@fyp/shared';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

/**
 * FR-53 retention projection: the learner's weakest items, and how their
 * recall falls over the next two weeks if they are not reviewed. Values come
 * from GET /dashboard/projection, which uses the engine's own `retention`, so
 * the lines match what the scheduler believes.
 */

/** Theme colours plus a dash pattern each, so lines stay distinct in print and for colour-blind readers. */
const SERIES = [
  { stroke: 'var(--no)', dash: undefined },
  { stroke: 'var(--warn)', dash: '6 3' },
  { stroke: 'var(--primary)', dash: '2 3' },
  { stroke: 'var(--ok)', dash: '8 3 2 3' },
  { stroke: 'var(--muted)', dash: '1 2' },
] as const;

/** Recall below this is "forgotten" (engine RETENTION_FADING = 0.5). */
const FORGOTTEN_LINE = 50;

const dayLabel = (d: number) => (d === 0 ? 'Now' : `${d}d`);

function fate(forgetInDays: number | null, days: number[]): string {
  if (forgetInDays === null) return `holds past ${days[days.length - 1]} days`;
  if (forgetInDays === 0) return 'already slipping';
  return forgetInDays === 1 ? 'slips tomorrow' : `slips in ${forgetInDays} days`;
}

export function ProjectionCard({
  projection,
  onOpen,
}: {
  projection: ProjectionResponse;
  /** Opens the item's own card; omitted for items the Memory page does not list. */
  onOpen?: (conceptId: string) => void;
}) {
  const { days, concepts, sentence } = projection;
  if (!concepts.length) return null;
  // Every line flat at 0% says nothing a chart can show; the list carries it.
  const hasCurve = concepts.some((c) => c.points.some((p) => p > 0));

  const rows = days.map((day, i) => {
    const row: Record<string, number> = { day };
    concepts.forEach((c, k) => {
      row[`c${k}`] = c.points[i]!;
    });
    return row;
  });

  return (
    <section className="metric span-all projection-card" aria-labelledby="projection-title">
      <div className="card-head">
        <h3 id="projection-title">If you stop reviewing</h3>
      </div>
      <p className="projection-sentence">{sentence}</p>
      {hasCurve && (
      <div className="projection-chart" role="img" aria-label={`Recall projection. ${sentence}`}>
        <ResponsiveContainer width="100%" height={190}>
          <LineChart data={rows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="day"
              type="number"
              domain={[0, days[days.length - 1]!]}
              ticks={days}
              tickFormatter={dayLabel}
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted)', fontSize: 10 }}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 50, 100]}
              unit="%"
              tickLine={false}
              axisLine={false}
              width={42}
              tick={{ fill: 'var(--muted)', fontSize: 10 }}
            />
            <ReferenceLine
              y={FORGOTTEN_LINE}
              stroke="var(--no)"
              strokeDasharray="4 4"
              label={{
                value: 'forgotten below 50%',
                position: 'insideBottomRight',
                fill: 'var(--no)',
                fontSize: 9,
              }}
            />
            <Tooltip
              labelFormatter={(d) => (d === 0 ? 'Now' : `In ${d} day${d === 1 ? '' : 's'}`)}
              formatter={(v, key) => {
                const k = Number(String(key).slice(1));
                return [`${v}%`, concepts[k]?.label ?? ''];
              }}
              contentStyle={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
                fontSize: 12,
              }}
            />
            {concepts.map((c, k) => (
              <Line
                key={c.conceptId}
                type="monotone"
                dataKey={`c${k}`}
                stroke={SERIES[k % SERIES.length]!.stroke}
                strokeDasharray={SERIES[k % SERIES.length]!.dash}
                strokeWidth={2}
                dot={{ r: 2.5 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      )}
      <ul className="projection-legend">
        {concepts.map((c, k) => {
          const body = (
            <>
              <svg className="projection-swatch" width="22" height="8" aria-hidden="true">
                <line
                  x1="1"
                  y1="4"
                  x2="21"
                  y2="4"
                  stroke={SERIES[k % SERIES.length]!.stroke}
                  strokeDasharray={SERIES[k % SERIES.length]!.dash}
                  strokeWidth="2"
                />
              </svg>
              <span className="projection-label">{c.label}</span>
              <span className="projection-fate">
                {c.points[0]}% now · {fate(c.forgetInDays, days)}
              </span>
            </>
          );
          return (
            <li key={c.conceptId}>
              {onOpen ? (
                <button type="button" className="projection-item" onClick={() => onOpen(c.conceptId)}>
                  {body}
                </button>
              ) : (
                <span className="projection-item">{body}</span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="muted projection-foot">
        Estimate from each item&apos;s last review and its review gap. One review resets the curve.
      </p>
    </section>
  );
}
