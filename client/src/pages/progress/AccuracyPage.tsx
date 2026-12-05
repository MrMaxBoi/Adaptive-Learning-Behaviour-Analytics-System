import type {
  AccuracyDiagnosisResponse,
  ConfusionPair,
  DailyAccuracy,
  ItemFinding,
  SessionContext,
} from '@fyp/shared';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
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
import type { InfoSpec } from '../../components/cardInfo.js';
import { InfoButton } from '../../components/MetricCard.js';
import {
  HowItWorksButton,
  ItemSheet,
  StepModal,
  type Step,
} from '../../components/memory.js';
import { useAccuracy, useMemory } from './queries.js';

/**
 * Accuracy & speed: the main visual first, then the causes as audit trails.
 * Every number can be opened down to the items behind it; tapping an item
 * opens the same statistics sheet the Memory page uses. There is deliberately
 * no Practise button here -- the page explains, Practice acts.
 */
type CauseKey = 'confusion' | 'forgotten' | 'careless' | 'unlearned' | 'slow';

const seconds = (ms: number | null) =>
  ms === null ? '—' : `${(ms / 1000).toFixed(1)}s`;

const percent = (n: number | null) => (n === null ? '—' : `${n}%`);

function shortDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${d.toLocaleString('en', { month: 'short' })}`;
}

function shortDay(key: string): string {
  const [, m, d] = key.split('-');
  return `${Number(d)}/${Number(m)}`;
}

/** "in Mixed session" / "in N5 family", the answer's origin. */
function sessionLabel(ctx: SessionContext | null): string | null {
  if (!ctx) return null;
  return ctx.mode === 'mixed' ? 'in Mixed session' : `in ${ctx.skillName ?? 'a focused session'}`;
}

/** Join only the parts that exist, so no meta line has a dangling separator. */
function metaLine(parts: Array<string | null>): string {
  return parts.filter((p): p is string => Boolean(p)).join(' · ');
}

/**
 * A face is a circle for one kana and a capsule for a word. Fixed circles made
 * よう and きゅう wrap outside their own medal.
 */
function faceClass(text: string): string {
  return `acc-face${Array.from(text).length > 1 ? ' is-word' : ''}`;
}

export function AccuracyPage() {
  const diagnosis = useAccuracy();
  const [open, setOpen] = useState<CauseKey | null>(null);
  const [openConcept, setOpenConcept] = useState<string | null>(null);
  const [walkthrough, setWalkthrough] = useState(false);
  // The full item statistics are only loaded once an item is opened.
  const memory = useMemory(openConcept !== null);
  const sheetItem = openConcept
    ? (memory.data?.items.find((i) => i.conceptId === openConcept) ?? null)
    : null;

  if (diagnosis.isLoading) return <p className="muted">Loading…</p>;
  if (!diagnosis.data) return <p className="error">Could not load this page.</p>;
  const d = diagnosis.data;
  const ready = d.status === 'ready';
  const toggle = (key: CauseKey) => setOpen((cur) => (cur === key ? null : key));
  const pace = d.recent.medianMs;
  const onTrack = d.rules.onTrackAt;
  const distance =
    d.band !== null && d.recent.accuracy !== null
      ? d.recent.accuracy < onTrack
        ? `${onTrack - d.recent.accuracy} pt${onTrack - d.recent.accuracy === 1 ? '' : 's'} to on track`
        : d.recent.accuracy > onTrack
          ? `${d.recent.accuracy - onTrack} pt${d.recent.accuracy - onTrack === 1 ? '' : 's'} above the line`
          : 'on the line'
      : null;
  const comparison =
    d.delta.accuracy !== null
      ? `vs the ${d.windowDays} days before`
      : d.previous.answers === 0
        ? 'no earlier window to compare'
        : null;
  const sub =
    d.status === 'too_early'
      ? `${d.recent.answers} answers so far · the breakdown starts at 10`
      : [distance, comparison].filter(Boolean).join(' · ');
  // A one-answer day is not evidence of consistency; require five answers.
  const countedDays = d.daily.filter((day) => day.answered >= 5);
  const daysAbove = countedDays.filter((day) => day.accuracy >= onTrack).length;

  return (
    <div className="dash pillar acc-page">
      <Link to="/" className="back-link">
        ← Dashboard
      </Link>
      <header className="dash-head dash-head-row">
        <h1>Accuracy &amp; speed</h1>
        <HowItWorksButton onClick={() => setWalkthrough(true)} />
      </header>

      <section className="acc-hero-card" aria-label="Accuracy over time">
        <div className="acc-hero-head">
          <span className="acc-eyebrow">
            ACCURACY · LAST {d.windowDays} DAYS · {d.recent.answers}{' '}
            {d.recent.answers === 1 ? 'ANSWER' : 'ANSWERS'}
          </span>
          <InfoButton
            title="How accuracy is measured"
            info={{
              shows: `Your accuracy in the last ${d.windowDays} days, against the ${d.windowDays} before.`,
              read: (
                <>
                  The big number is that window. The line is daily accuracy over the last 14
                  practised days; each point is that day&apos;s right ÷ answers. The chip uses the
                  app&apos;s own line: {d.rules.onTrackAt}% or more is on track, {d.rules.watchAt}-
                  {d.rules.onTrackAt - 1}% is watch, below {d.rules.watchAt}% needs work. All-time is
                  the footnote, for context. A day counts toward the consistency line only with at
                  least 5 answers, so a one-answer day cannot flatter it.
                </>
              ),
              todo: 'Tap or hover a day to see exactly how many you got right.',
            }}
          />
        </div>

        <div className="acc-hero-number">
          <b>{percent(d.recent.accuracy)}</b>
          {d.band && (
            <span
              className={`acc-band ${
                d.band === 'on_track' ? 'ok' : d.band === 'watch' ? 'warn' : 'no'
              }`}
            >
              {d.band === 'on_track' ? 'ON TRACK' : d.band === 'watch' ? 'WATCH' : 'NEEDS WORK'}
            </span>
          )}
          {d.status === 'too_early' && <span className="acc-early-chip">early</span>}
          {d.delta.accuracy !== null && (
            <span className={`acc-delta ${d.delta.accuracy >= 0 ? 'up' : 'down'}`}>
              {d.delta.accuracy === 0 ? '→' : d.delta.accuracy > 0 ? '↑' : '↓'}{' '}
              {Math.abs(d.delta.accuracy)} pts
            </span>
          )}
        </div>
        {sub && <p className="acc-hero-sub">{sub}</p>}

        {d.daily.length > 1 ? (
          <div className="acc-chart">
            <ResponsiveContainer width="100%" height={150}>
              <LineChart data={d.daily} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={shortDay}
                  minTickGap={28}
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
                  y={onTrack}
                  stroke="var(--warn)"
                  strokeDasharray="4 4"
                  label={{
                    value: `on track ${onTrack}%`,
                    position: 'insideTopRight',
                    fill: 'var(--warn)',
                    fontSize: 9,
                  }}
                />
                <Tooltip content={<DayTooltip />} cursor={{ stroke: 'var(--border)' }} />
                <Line
                  type="linear"
                  dataKey="accuracy"
                  stroke="var(--primary)"
                  strokeWidth={2.4}
                  dot={{ r: 2.5 }}
                  activeDot={{ r: 4.5 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="acc-empty-line">
            The line starts after two days of practice. One day is a point, not a trend.
          </p>
        )}

        <div className="acc-hero-stats">
          <span>
            Median <b>{seconds(d.recent.medianMs)}</b>
            {d.delta.medianMs !== null &&
              d.recent.medianMs !== null &&
              d.previous.medianMs !== null && (
                <em className={d.delta.medianMs <= 0 ? 'up' : 'down'}>
                  {d.delta.medianMs === 0 ? '→' : d.delta.medianMs < 0 ? '↓' : '↑'}{' '}
                  {Math.abs(d.delta.medianMs / 1000).toFixed(1)}s
                </em>
              )}
          </span>
          {countedDays.length > 0 && (
            <span title="Only days with at least 5 answers count">
              <b>
                {daysAbove} of {countedDays.length}
              </b>{' '}
              days above the line
            </span>
          )}
          <span>
            All-time <b>{percent(d.allTime.accuracy)}</b> · {d.allTime.answers} answers
          </span>
        </div>
      </section>

      <section className="acc-card" aria-label="What is costing you">
        <div className="acc-card-head">
          <span className="acc-eyebrow">WHAT&apos;S COSTING YOU</span>
          <span className="acc-window">
            LAST {d.windowDays} DAYS · {d.misses} {d.misses === 1 ? 'MISS' : 'MISSES'}
          </span>
        </div>

        {!ready && (
          <p className="acc-early">
            {d.status === 'new'
              ? 'Answer a few questions and the causes appear here.'
              : `${d.recent.answers} answers in this window so far. The breakdown appears after 10, so one bad round cannot define you.`}
          </p>
        )}

        {ready && d.misses === 0 && (
          <p className="acc-early">
            Nothing was wrong in this window. The one thing left to watch is speed.
          </p>
        )}

        {ready && (
          <div className="acc-rows">
            {d.causes.confusion.count > 0 && (
              <RowShell
                count={d.causes.confusion.count}
                previousCount={d.causes.confusion.previousCount}
                showDelta={d.previous.answers > 0}
                unit="MISSES"
                title="Look-alike pairs"
                sub="Not a gap in knowledge: your wrong answer is a specific other item, again and again."
                info={{
                  shows: 'Misses where the answer you chose belongs to another item.',
                  read: (
                    <>
                      Every accepted answer in the bank is matched against what you chose. A match
                      means the two items were confused, not that you had never seen the answer.
                    </>
                  ),
                  todo: 'Tap either face to open that item’s statistics.',
                }}
              >
                <div className="acc-evidence">
                  {d.causes.confusion.pairs.slice(0, 2).map((p) => (
                    <PairChip
                      key={`${p.expected.conceptId}>${p.chosen.conceptId}`}
                      pair={p}
                      onOpen={setOpenConcept}
                    />
                  ))}
                </div>
                {d.causes.confusion.pairs.length > 2 && (
                  <More
                    open={open === 'confusion'}
                    count={d.causes.confusion.pairs.length}
                    label="pairs"
                    onClick={() => toggle('confusion')}
                  />
                )}
                {open === 'confusion' && (
                  <ul className="acc-list">
                    {d.causes.confusion.pairs.map((p) => (
                      <li
                        key={`${p.expected.conceptId}>${p.chosen.conceptId}`}
                        className="acc-list-item"
                      >
                        <PairChip pair={p} onOpen={setOpenConcept} />
                        <span className="acc-meta">
                          {metaLine([
                            `last ${shortDate(p.lastAt)}`,
                            sessionLabel(p.lastSession),
                            seconds(p.medianMs),
                          ])}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </RowShell>
            )}

            {d.causes.forgotten.count > 0 && (
              <RowShell
                count={d.causes.forgotten.count}
                previousCount={d.causes.forgotten.previousCount}
                showDelta={d.previous.answers > 0}
                unit="MISSES"
                title="Forgotten"
                sub="You had these right before. They decayed rather than never landing."
                info={{
                  shows: 'Items you answered wrongly that had a correct answer earlier.',
                  read: 'A correct answer exists before the miss, so this is decay or interference, not a first lesson.',
                  todo: 'Tap an item to see when it was last right and how its memory moved.',
                }}
              >
                <Evidence items={d.causes.forgotten.items} onOpen={setOpenConcept} />
                {d.causes.forgotten.items.length > 2 && (
                  <More
                    open={open === 'forgotten'}
                    count={d.causes.forgotten.items.length}
                    label="items"
                    onClick={() => toggle('forgotten')}
                  />
                )}
                {open === 'forgotten' && (
                  <FindingList
                    items={d.causes.forgotten.items}
                    onOpen={setOpenConcept}
                    meta={(i) =>
                      metaLine([
                        `${i.count}×`,
                        sessionLabel(i.lastSession),
                        i.lastCorrectAt ? `last right ${shortDate(i.lastCorrectAt)}` : 'never right',
                      ])
                    }
                  />
                )}
              </RowShell>
            )}

            {d.slow.count > 0 && (
              <RowShell
                count={d.slow.count}
                previousCount={d.slow.previousCount}
                showDelta={d.previous.answers > 0}
                unit={d.slow.count === 1 ? 'ITEM' : 'ITEMS'}
                title="Slow, not wrong"
                sub="Mostly right, but slower than your own pace. The cost is time, not a gap in knowledge."
                info={{
                  shows: 'Items you get right but answer more slowly than usual.',
                  read: (
                    <>
                      An item qualifies when it is right at least 70% of the time but its median is
                      at least 1.6× your usual correct pace, and at least 2 seconds.
                    </>
                  ),
                  todo: 'Tap an item for its fastest, slowest and usual time.',
                }}
              >
                <Evidence items={d.slow.items} onOpen={setOpenConcept} />
                {d.slow.items.length > 2 && (
                  <More
                    open={open === 'slow'}
                    count={d.slow.items.length}
                    label="items"
                    onClick={() => toggle('slow')}
                  />
                )}
                {open === 'slow' && (
                  <FindingList
                    items={d.slow.items}
                    onOpen={setOpenConcept}
                    meta={(i) => {
                      const factor = pace && i.medianMs ? i.medianMs / pace : null;
                      return metaLine([
                        seconds(i.medianMs),
                        factor ? `${factor.toFixed(1)}× usual` : null,
                        `${percent(i.accuracy)} right`,
                        sessionLabel(i.lastSession),
                      ]);
                    }}
                  />
                )}
              </RowShell>
            )}

            {d.causes.careless.count > 0 && (
              <RowShell
                count={d.causes.careless.count}
                previousCount={d.causes.careless.previousCount}
                showDelta={d.previous.answers > 0}
                unit="MISSES"
                title="Careless"
                sub="Wrong before you had read it. Slowing down on the answer screen is the whole fix."
                info={{
                  shows: 'Wrong answers given in under 1.5 seconds.',
                  read: 'They are classified here before forgotten or still-learning, because the speed is the better explanation of the miss.',
                  todo: 'Tap an item to see whether the speed was a one-off or a habit.',
                }}
              >
                <Evidence items={d.causes.careless.items} onOpen={setOpenConcept} />
                {d.causes.careless.items.length > 2 && (
                  <More
                    open={open === 'careless'}
                    count={d.causes.careless.items.length}
                    label="items"
                    onClick={() => toggle('careless')}
                  />
                )}
                {open === 'careless' && (
                  <FindingList
                    items={d.causes.careless.items}
                    onOpen={setOpenConcept}
                    meta={(i) =>
                      metaLine([
                        `${i.count}×`,
                        sessionLabel(i.lastSession),
                        seconds(i.medianMs),
                        `last ${shortDate(i.lastAt)}`,
                      ])
                    }
                  />
                )}
              </RowShell>
            )}

            {d.causes.unlearned.count > 0 && (
              <RowShell
                count={d.causes.unlearned.count}
                previousCount={d.causes.unlearned.previousCount}
                showDelta={d.previous.answers > 0}
                unit="MISSES"
                title="Still learning"
                sub="New items that have never been right yet. These aren't a problem; they're the material."
                info={{
                  shows: 'Wrong answers on items that have never been answered correctly.',
                  read: 'No earlier correct answer exists, so this is still-forming knowledge rather than something you lost.',
                  todo: 'Tap an item to see how many times you have met it.',
                }}
              >
                <Evidence items={d.causes.unlearned.items} onOpen={setOpenConcept} />
                {d.causes.unlearned.items.length > 2 && (
                  <More
                    open={open === 'unlearned'}
                    count={d.causes.unlearned.items.length}
                    label="items"
                    onClick={() => toggle('unlearned')}
                  />
                )}
                {open === 'unlearned' && (
                  <FindingList
                    items={d.causes.unlearned.items}
                    onOpen={setOpenConcept}
                    meta={(i) =>
                      metaLine([
                        `${i.count}×`,
                        sessionLabel(i.lastSession),
                        `${i.correct}/${i.attempts} right`,
                        `last ${shortDate(i.lastAt)}`,
                      ])
                    }
                  />
                )}
              </RowShell>
            )}
          </div>
        )}
      </section>

      {sheetItem && (
        <ItemSheet item={sheetItem} onClose={() => setOpenConcept(null)} actions={false} />
      )}
      {walkthrough && <StepModal steps={buildSteps(d)} onClose={() => setWalkthrough(false)} />}
    </div>
  );
}

/** The hero's line: a day's accuracy, with right / total on hover or tap. */
function DayTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: DailyAccuracy }>;
}) {
  const day = payload?.[0]?.payload;
  if (!active || !day) return null;
  return (
    <div className="acc-tip">
      <b>{shortDay(day.date)}</b>
      <span>
        {day.correct} of {day.answered} right · {day.accuracy}%
      </span>
    </div>
  );
}

/** The "How it works" walkthrough: the window, one real miss, the groups, the band. */
function buildSteps(d: AccuracyDiagnosisResponse): Step[] {
  const pair = d.causes.confusion.pairs[0];
  const forgotten = d.causes.forgotten.items[0];
  const band =
    d.band === 'on_track'
      ? 'On track'
      : d.band === 'watch'
        ? 'Watch'
        : d.band === 'needs_work'
          ? 'Needs work'
          : null;

  const windowText =
    d.status === 'new'
      ? 'No answers yet, so there is nothing to measure.'
      : d.previous.answers > 0
        ? `${d.recent.correct} of ${d.recent.answers} right. The ${d.windowDays} days before had ${d.previous.correct} of ${d.previous.answers} (${percent(d.previous.accuracy)}).`
        : `${d.recent.correct} of ${d.recent.answers} right. There is no earlier window yet, so there is no change to compare.`;

  const miss = pair ? (
    <>
      On {shortDate(pair.lastAt)}
      {pair.lastSession ? `, ${sessionLabel(pair.lastSession)}` : ''}, you were asked{' '}
      <b>{pair.expected.display ?? pair.expected.label}</b> and chose{' '}
      <b>{pair.chosen.display ?? pair.chosen.label}</b>. That second answer belongs to a different
      item in the bank, so this is a <b>look-alike pair</b> -- the knowledge is there, the two items
      were mixed up. The wrong answers took {seconds(pair.medianMs)}.
    </>
  ) : forgotten ? (
    <>
      You missed <b>{forgotten.display ?? forgotten.label}</b> {forgotten.count}× in this window. It
      had a correct answer before, so it is <b>forgotten</b>, not still-learning.
    </>
  ) : d.misses > 0 ? (
    <>The misses here are careless or still being learned; open their rows to see the items.</>
  ) : (
    <>There were no misses in this window, so there is nothing to trace.</>
  );

  const groups = [
    d.causes.confusion.count > 0 ? `${d.causes.confusion.count} look-alike` : null,
    d.causes.forgotten.count > 0 ? `${d.causes.forgotten.count} forgotten` : null,
    d.causes.careless.count > 0 ? `${d.causes.careless.count} careless` : null,
    d.causes.unlearned.count > 0 ? `${d.causes.unlearned.count} still learning` : null,
  ].filter((x): x is string => x !== null);

  const bandText =
    band === null
      ? `With ${d.recent.answers} answers in the window the band stays off. It turns on at 10, so one round cannot define you.`
      : `${percent(d.recent.accuracy)} puts you in ${band}. The dashed line is ${d.rules.onTrackAt}%: ${
          d.recent.accuracy !== null && d.recent.accuracy < d.rules.onTrackAt
            ? `${d.rules.onTrackAt - d.recent.accuracy} ${
                d.rules.onTrackAt - d.recent.accuracy === 1 ? 'point' : 'points'
              } to go.`
            : d.recent.accuracy !== null && d.recent.accuracy > d.rules.onTrackAt
              ? `${d.recent.accuracy - d.rules.onTrackAt} ${
                  d.recent.accuracy - d.rules.onTrackAt === 1 ? 'point' : 'points'
                } above it.`
              : 'you are on it.'
        } It is the same line the verdicts use.`;

  return [
    {
      icon: '🗓️',
      short: 'The window',
      title: 'The window',
      body: (
        <p>
          Accuracy here is the last {d.windowDays} days, not all time. {windowText}
        </p>
      ),
    },
    {
      icon: '🔍',
      short: 'One miss',
      title: 'One miss, traced',
      body: <p>{miss}</p>,
    },
    {
      icon: '🧩',
      short: 'The group',
      title: 'The group',
      body: (
        <p>
          {d.misses === 0
            ? 'No misses to group.'
            : `Of ${d.misses} ${d.misses === 1 ? 'miss' : 'misses'}: ${
                groups.length ? groups.join(', ') : 'none traceable to an item'
              }. They add up to the misses in the window.`}
        </p>
      ),
    },
    {
      icon: '📏',
      short: 'The band',
      title: 'The band',
      body: <p>{bandText}</p>,
    },
  ];
}

function RowShell({
  count,
  unit,
  title,
  sub,
  info,
  previousCount,
  showDelta,
  children,
}: {
  count: number;
  unit: string;
  title: string;
  sub: string;
  info: ReactNode | InfoSpec;
  /** The same count in the window before, when there is one. */
  previousCount?: number;
  showDelta?: boolean;
  children?: ReactNode;
}) {
  const diff = previousCount === undefined ? null : count - previousCount;
  return (
    <div className="acc-row">
      <div className="acc-count">
        {count}
        <small>{unit}</small>
        {showDelta && diff !== null && (
          <em
            className={`acc-move ${diff > 0 ? 'bad' : diff < 0 ? 'good' : 'same'}`}
            title="compared with the window before"
          >
            {diff > 0 ? `↑${diff}` : diff < 0 ? `↓${Math.abs(diff)}` : '→0'}
          </em>
        )}
      </div>
      <div className="acc-body">
        <div className="acc-row-top">
          <b>{title}</b>
          <InfoButton title={title} info={info} />
        </div>
        <p>{sub}</p>
        {children}
      </div>
    </div>
  );
}

/** A pair: both faces are buttons, so each opens its own item statistics. */
function PairChip({
  pair,
  onOpen,
}: {
  pair: ConfusionPair;
  onOpen: (conceptId: string) => void;
}) {
  const expected = pair.expected.display ?? pair.expected.label;
  const chosen = pair.chosen.display ?? pair.chosen.label;
  return (
    <span className="acc-pair">
      <button
        type="button"
        className={faceClass(expected)}
        title={`${pair.expected.label} · ${pair.expected.skillName}`}
        onClick={() => onOpen(pair.expected.conceptId)}
      >
        {expected}
      </button>
      <span className="acc-x" aria-label="read as">
        →
      </span>
      <button
        type="button"
        className={`${faceClass(chosen)} wrong`}
        title={`${pair.chosen.label} · ${pair.chosen.skillName}`}
        onClick={() => onOpen(pair.chosen.conceptId)}
      >
        {chosen}
      </button>
      <span className="acc-mult">×{pair.count}</span>
    </span>
  );
}

function Evidence({
  items,
  onOpen,
}: {
  items: ItemFinding[];
  onOpen: (conceptId: string) => void;
}) {
  return (
    <div className="acc-evidence">
      {items.slice(0, 2).map((i) => (
        <button
          type="button"
          className="acc-chip"
          key={i.conceptId}
          onClick={() => onOpen(i.conceptId)}
          title={i.skillName}
        >
          <b>{i.display ?? i.label}</b>
          {i.display && i.display !== i.label ? ` · ${i.label}` : ''}
        </button>
      ))}
    </div>
  );
}

function More({
  open,
  count,
  label,
  onClick,
}: {
  open: boolean;
  count: number;
  label: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="acc-more" aria-expanded={open} onClick={onClick}>
      {open ? 'Show less' : `Show all ${count} ${label} →`}
    </button>
  );
}

function FindingList({
  items,
  onOpen,
  meta,
}: {
  items: ItemFinding[];
  onOpen: (conceptId: string) => void;
  meta: (item: ItemFinding) => string;
}) {
  return (
    <ul className="acc-list">
      {items.map((i) => {
        const face = i.display ?? i.label;
        return (
          <li key={i.conceptId}>
            <button
              type="button"
              className="acc-list-row"
              onClick={() => onOpen(i.conceptId)}
              title={`Open ${i.label}`}
            >
              <span className="acc-list-name">
                <span className={faceClass(face)}>{face}</span>
                <b>{i.label}</b>
                <small>{i.skillName}</small>
              </span>
              <span className="acc-meta">{meta(i)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
