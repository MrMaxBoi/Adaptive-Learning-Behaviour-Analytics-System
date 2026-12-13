import type {
  AccuracyDiagnosisResponse,
  ConfusionPair,
  DailyAccuracy,
  ItemFinding,
  SessionContext,
} from '@fyp/shared';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PillarSkeleton } from '../../components/ui/Skeletons.js';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { InfoSpec } from '../../components/cardInfo.js';
import { InfoButton } from '../../components/MetricCard.js';
import { HabitDaySheet } from '../../components/habits.js';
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
  /** A day on the hero line, opened in the same sheet the Habits calendar uses. */
  const [openDay, setOpenDay] = useState<string | null>(null);
  /** The node's press and selected states; the ring outlives the sheet. */
  const [pressedDay, setPressedDay] = useState<string | null>(null);
  const [chosenDay, setChosenDay] = useState<string | null>(null);
  const [dayHintSeen, setDayHintSeen] = useState(
    () => localStorage.getItem('accDayHintSeen') === '1',
  );
  const openDaySheet = (date: string) => {
    setChosenDay(date);
    setOpenDay(date);
    if (!dayHintSeen) {
      setDayHintSeen(true);
      localStorage.setItem('accDayHintSeen', '1');
    }
  };
  const [walkthrough, setWalkthrough] = useState(false);
  // The full item statistics are only loaded once an item is opened.
  const memory = useMemory(openConcept !== null);
  const sheetItem = openConcept
    ? (memory.data?.items.find((i) => i.conceptId === openConcept) ?? null)
    : null;

  if (diagnosis.isLoading) return <PillarSkeleton />;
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
  // The chart runs 14 practised days; shade the 7 that feed the number.
  const lastDay = d.daily[d.daily.length - 1]?.date;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - (d.windowDays - 1));
  const cutoffKey = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;
  const windowStart = d.daily.find((day) => day.date >= cutoffKey)?.date;

  return (
    <div className="dash pillar acc-page">
      <Link to="/" className="back-link">
        ← Home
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
                  least 5 answers, so a one-answer day cannot flatter it. Quick is the share of
                  correct answers at or under the fast line for that question&apos;s format; wrong
                  answers are not counted.
                </>
              ),
              todo: 'Tap or hover a day to see exactly how many you got right.',
            }}
          />
        </div>

        <div className="acc-hero-number">
          <b>{percent(d.recent.accuracy)}</b>
          <BandChip band={d.band} />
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
                {windowStart && lastDay && windowStart !== lastDay && (
                  <ReferenceArea
                    x1={windowStart}
                    x2={lastDay}
                    fill="var(--primary)"
                    fillOpacity={0.1}
                    stroke="none"
                  />
                )}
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
                  dot={
                    <DayDot
                      onOpen={openDaySheet}
                      onPress={setPressedDay}
                      onRelease={() => setPressedDay(null)}
                      selectedDate={chosenDay}
                      pressedDate={pressedDay}
                      hintDate={dayHintSeen ? null : (lastDay ?? null)}
                    />
                  }
                  // The hover dot is drawn above DayDot's hit circle; let clicks pass through it.
                  activeDot={{ r: 4.5, pointerEvents: 'none' }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
            <p className="acc-chart-note">
              {windowStart && lastDay && (
                <>Shaded: the last {d.windowDays} days, the window behind the number. </>
              )}
              Tap a point for that day&apos;s sessions and misses.
            </p>
          </div>
        ) : (
          <p className="acc-empty-line">
            The line starts after two days of practice. One day is a point, not a trend.
          </p>
        )}

        {d.daily.length > 0 && (
          <details className="acc-days">
            <summary className="acc-days-summary">
              Every day in this line <span aria-hidden="true">▾</span>
            </summary>
            <ul className="acc-list acc-days-list">
              {[...d.daily].reverse().map((day) => (
                <li key={day.date}>
                  <button
                    type="button"
                    className={`acc-list-row${chosenDay === day.date ? ' is-selected' : ''}`}
                    onClick={() => openDaySheet(day.date)}
                    aria-label={`${shortDay(day.date)}: ${day.correct} of ${day.answered} right, ${day.accuracy}%`}
                  >
                    <span className="acc-list-name">
                      <b>{shortDay(day.date)}</b>
                      <small>{day.answered} answered</small>
                    </span>
                    <span className="acc-meta">
                      {day.correct} of {day.answered} right ·{' '}
                      <b
                        className={`acc-day-acc ${bandClass(
                          day.accuracy,
                          d.rules.onTrackAt,
                          d.rules.watchAt,
                        )}`}
                      >
                        {day.accuracy}%
                      </b>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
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
          <span title="Correct answers at or under the fast line for their format. Wrong answers are not counted.">
            Quick <b>{d.recent.quickShare === null ? '—' : `${d.recent.quickShare}%`}</b>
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

      {openDay && <HabitDaySheet date={openDay} onClose={() => setOpenDay(null)} />}
      {sheetItem && (
        <ItemSheet item={sheetItem} onClose={() => setOpenConcept(null)} actions={false} />
      )}
      {walkthrough && (
        <StepModal
          steps={buildSteps(d, (conceptId) => {
            setWalkthrough(false);
            setOpenConcept(conceptId);
          })}
          onClose={() => setWalkthrough(false)}
        />
      )}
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

/**
 * A day's mark on the hero line. The visible dot is 3px, but the transparent
 * one around it is thumb-sized. Press is shown on pointerdown, before the sheet
 * opens on release; the selected ring stays after the sheet closes, so the
 * chart remembers which day was inspected.
 */
function DayDot({
  cx,
  cy,
  payload,
  onOpen,
  onPress,
  onRelease,
  selectedDate,
  pressedDate,
  hintDate,
}: {
  cx?: number;
  cy?: number;
  payload?: DailyAccuracy;
  onOpen: (date: string) => void;
  onPress: (date: string) => void;
  onRelease: () => void;
  selectedDate: string | null;
  pressedDate: string | null;
  hintDate: string | null;
}) {
  if (cx === undefined || cy === undefined || !payload) return <g />;
  const pressed = pressedDate === payload.date;
  const selected = selectedDate === payload.date;
  const hint = hintDate === payload.date;
  return (
    <g>
      {hint && (
        <circle
          className="day-dot-hint"
          cx={cx}
          cy={cy}
          r={9}
          fill="none"
          stroke="var(--primary)"
          strokeWidth={1}
        />
      )}
      {pressed && <circle cx={cx} cy={cy} r={9} fill="var(--primary)" opacity={0.16} />}
      {selected && !pressed && (
        <circle cx={cx} cy={cy} r={7.5} fill="none" stroke="var(--primary)" strokeWidth={1.5} />
      )}
      <circle
        cx={cx}
        cy={cy}
        r={11}
        fill="transparent"
        pointerEvents="all"
        style={{ cursor: 'pointer' }}
        onPointerDown={() => onPress(payload.date)}
        onPointerUp={onRelease}
        onPointerCancel={onRelease}
        onPointerLeave={onRelease}
        onClick={() => onOpen(payload.date)}
      />
      <circle
        className="day-dot-mark"
        cx={cx}
        cy={cy}
        r={pressed ? 5.2 : selected ? 3.6 : 3}
        fill="var(--primary)"
        pointerEvents="none"
      />
    </g>
  );
}

/** The day's band, for the colour of one percentage in the day list. */
function bandClass(accuracy: number, onTrackAt: number, watchAt: number): string {
  return accuracy >= onTrackAt ? 'ok' : accuracy >= watchAt ? 'warn' : 'no';
}

function BandChip({ band }: { band: AccuracyDiagnosisResponse['band'] }) {
  if (!band) return null;
  return (
    <span className={`acc-band ${band === 'on_track' ? 'ok' : band === 'watch' ? 'warn' : 'no'}`}>
      {band === 'on_track' ? 'ON TRACK' : band === 'watch' ? 'WATCH' : 'NEEDS WORK'}
    </span>
  );
}

/** A compact version of the hero line for the walkthrough. */
function MiniAccuracyLine({
  daily,
  onTrack,
}: {
  daily: DailyAccuracy[];
  onTrack: number;
}) {
  if (daily.length < 2) {
    return <p className="acc-step-note">The line starts after two days of practice.</p>;
  }
  const W = 320;
  const H = 78;
  const P = 6;
  const x = (i: number) => P + (i * (W - P * 2)) / (daily.length - 1);
  const y = (v: number) => P + ((100 - v) / 100) * (H - P * 2);
  return (
    <svg
      className="acc-step-line"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Daily accuracy with the on-track line"
    >
      <line
        x1={P}
        y1={y(onTrack)}
        x2={W - P}
        y2={y(onTrack)}
        stroke="var(--warn)"
        strokeDasharray="4 4"
        opacity="0.8"
      />
      <polyline
        points={daily.map((day, k) => `${x(k)},${y(day.accuracy)}`).join(' ')}
        fill="none"
        stroke="var(--primary)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {daily.map((day, k) => (
        <circle key={day.date} cx={x(k)} cy={y(day.accuracy)} r="2.5" fill="var(--primary)" />
      ))}
    </svg>
  );
}

const CAUSE_COLOURS = {
  confusion: 'var(--no)',
  forgotten: 'var(--warn)',
  careless: 'var(--primary)',
  unlearned: 'var(--muted)',
} as const;

/** The four buckets as one bar and a legend, for the "group" step. */
function CauseMix({ d }: { d: AccuracyDiagnosisResponse }) {
  const groups = [
    { key: 'confusion' as const, label: 'look-alike', count: d.causes.confusion.count },
    { key: 'forgotten' as const, label: 'forgotten', count: d.causes.forgotten.count },
    { key: 'careless' as const, label: 'careless', count: d.causes.careless.count },
    { key: 'unlearned' as const, label: 'still learning', count: d.causes.unlearned.count },
  ].filter((g) => g.count > 0);
  if (groups.length === 0) return <p className="acc-step-note">No misses to group.</p>;
  return (
    <>
      <div className="acc-step-mix" aria-hidden="true">
        {groups.map((g) => (
          <span
            key={g.key}
            style={{ flexGrow: g.count, background: CAUSE_COLOURS[g.key] }}
          />
        ))}
      </div>
      <div className="acc-step-legend">
        {groups.map((g) => (
          <span key={g.key}>
            <i style={{ background: CAUSE_COLOURS[g.key] }} />
            {g.count} {g.label}
          </span>
        ))}
      </div>
    </>
  );
}

/** 0-100 with the three bands, and a marker where the learner sits. */
function BandScale({
  accuracy,
  onTrack,
  watchAt,
}: {
  accuracy: number | null;
  onTrack: number;
  watchAt: number;
}) {
  const at = accuracy === null ? 0 : Math.max(0, Math.min(100, accuracy));
  return (
    <div className="acc-step-scale">
      <div className="acc-step-zones">
        <span className="no" style={{ width: `${watchAt}%` }} />
        <span className="warn" style={{ width: `${onTrack - watchAt}%` }} />
        <span className="ok" style={{ flex: 1 }} />
      </div>
      {accuracy !== null && <i className="acc-step-marker" style={{ left: `${at}%` }} />}
      <div className="acc-step-scale-labels" aria-hidden="true">
        <span className="l0">0%</span>
        <span className="lmid" style={{ left: `${watchAt}%` }}>{watchAt}%</span>
        <span className="lmid" style={{ left: `${onTrack}%` }}>{onTrack}%</span>
        <span className="l100">100%</span>
      </div>
    </div>
  );
}

/** The "How it works" walkthrough, built from the page's own visuals. */
function buildSteps(
  d: AccuracyDiagnosisResponse,
  onOpenItem: (conceptId: string) => void,
): Step[] {
  const pair = d.causes.confusion.pairs[0];
  const forgotten = d.causes.forgotten.items[0];
  const bandName =
    d.band === 'on_track'
      ? 'on track'
      : d.band === 'watch'
        ? 'on watch'
        : d.band === 'needs_work'
          ? 'needs work'
          : null;
  const gap = d.recent.accuracy !== null ? Math.abs(d.rules.onTrackAt - d.recent.accuracy) : null;
  const distance =
    gap === null
      ? ''
      : d.recent.accuracy! < d.rules.onTrackAt
        ? `${gap} ${gap === 1 ? 'point' : 'points'} to go`
        : d.recent.accuracy! > d.rules.onTrackAt
          ? `${gap} ${gap === 1 ? 'point' : 'points'} above`
          : 'on the line';
  const delta =
    d.delta.accuracy === null ? '—' : `${d.delta.accuracy > 0 ? '+' : ''}${d.delta.accuracy} pts`;

  return [
    {
      short: 'The window',
      title: 'The window',
      body: (
        <>
          <div className="acc-step-hero">
            <b>{percent(d.recent.accuracy)}</b>
            <BandChip band={d.band} />
            <span className="acc-step-sample">{d.recent.answers} answers</span>
          </div>
          <MiniAccuracyLine daily={d.daily} onTrack={d.rules.onTrackAt} />
          <div className="acc-step-stats">
            <div>
              <span>This window</span>
              <b>
                {d.recent.correct} of {d.recent.answers}
              </b>
            </div>
            <div>
              <span>Before</span>
              <b>{d.previous.answers ? `${d.previous.correct} of ${d.previous.answers}` : '—'}</b>
            </div>
            <div>
              <span>Change</span>
              <b>{delta}</b>
            </div>
          </div>
          <p className="acc-step-note">
            The last {d.windowDays} days, not all time.{' '}
            {d.previous.answers === 0
              ? 'No earlier window to compare yet.'
              : 'The dashed line is the on-track line.'}
          </p>
        </>
      ),
    },
    {
      short: 'One miss',
      title: 'One miss, traced',
      body: pair ? (
        <>
          <div className="acc-step-miss">
            <PairChip pair={pair} onOpen={onOpenItem} />
            <span className="acc-step-sample">
              {shortDate(pair.lastAt)} · {sessionLabel(pair.lastSession) ?? 'in a session'} ·{' '}
              {seconds(pair.medianMs)}
            </span>
          </div>
          <p className="acc-step-note">
            You were asked <b>{pair.expected.label}</b> and chose <b>{pair.chosen.label}</b>. That
            answer belongs to a different item, so this is a look-alike pair — not a gap in
            knowledge.
          </p>
        </>
      ) : forgotten ? (
        <>
          <div className="acc-step-miss">
            <button
              type="button"
              className={faceClass(forgotten.display ?? forgotten.label)}
              onClick={() => onOpenItem(forgotten.conceptId)}
            >
              {forgotten.display ?? forgotten.label}
            </button>
            <span className="acc-step-sample">
              {forgotten.skillName} · {forgotten.count}× · last right{' '}
              {forgotten.lastCorrectAt ? shortDate(forgotten.lastCorrectAt) : '—'}
            </span>
          </div>
          <p className="acc-step-note">
            It had a correct answer before, so it is forgotten rather than still learning.
          </p>
        </>
      ) : (
        <p className="acc-step-note">
          {d.misses > 0
            ? 'The misses here are careless or still being learned; the rows below show the items.'
            : 'No misses in this window, so there is nothing to trace.'}
        </p>
      ),
    },
    {
      short: 'The group',
      title: 'The group',
      body: (
        <>
          <CauseMix d={d} />
          <p className="acc-step-note">
            {d.misses === 0
              ? 'No misses to group.'
              : `All ${d.misses} misses, split by cause. They add up to the total.`}
          </p>
        </>
      ),
    },
    {
      short: 'The band',
      title: 'The band',
      body: (
        <>
          <BandScale
            accuracy={d.recent.accuracy}
            onTrack={d.rules.onTrackAt}
            watchAt={d.rules.watchAt}
          />
          <p className="acc-step-note">
            {bandName === null
              ? `The band turns on at 10 answers; ${d.recent.answers} so far.`
              : `${percent(d.recent.accuracy)} is ${bandName}, ${distance}. ${d.rules.onTrackAt}% is the same line the verdicts use.`}
          </p>
        </>
      ),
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
