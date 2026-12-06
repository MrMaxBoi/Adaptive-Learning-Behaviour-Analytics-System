import type { MemoryRace } from '@fyp/shared';
import { useMemo, useState } from 'react';
import { PHONE, useMediaQuery } from '../hooks/useMediaQuery.js';
import { StepModal, type Step } from './memory.js';

/**
 * "This app vs a fixed course" on the Memory page: a two-line chart, and a
 * step-by-step pop-up (⚖️) that plays the comparison out as a race between
 * two copies of the learner. All numbers come from GET /dashboard/memory
 * (`race`), except step 5, which quotes the evaluation.
 */

/**
 * Primary evaluation run (docs/results/README.md, normal forgetters, N=10):
 * 100 simulated learners x 30 days, post-test 7 days later. Update these if
 * the simulation is re-run.
 */
export const EVAL_RESULT = {
  learners: 100,
  days: 30,
  delayDays: 7,
  adaptiveRecall: 0.136,
  staticRecall: 0.0002,
  adaptiveCoverage: 0.287,
  staticCoverage: 1,
} as const;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const pctText = (x: number) => (x < 0.01 ? `${(x * 100).toFixed(2)}%` : `${(x * 100).toFixed(1)}%`);

/** Two lines: items still above 50% on each day, for the app and for the fixed course. */
export function RaceChart({ race }: { race: MemoryRace }) {
  const phone = useMediaQuery(PHONE);
  const n = race.items.length;
  // A narrower drawing on phones, so text and lines come out larger once scaled to the card.
  const W = phone ? 340 : 640, H = phone ? 190 : 200, L = 28, T = 10, R = 6;
  const x = (d: number) => L + (d / race.days) * (W - L - R);
  const y = (v: number) => T + (1 - v / Math.max(n, 1)) * H;
  const line = (vals: number[]) => vals.map((v, d) => `${x(d).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const a = race.app.remembered[race.days]!;
  const c = race.course.remembered[race.days]!;
  const mid = Math.round(n / 2);
  return (
    <>
      <div className="race-legend">
        <span className="race-legend-app"><i /> This app: <b>{a}</b> of {n}</span>
        <span className="race-legend-course"><i /> Fixed course: <b>{c}</b> of {n}</span>
      </div>
      <svg
        className="race-chart"
        viewBox={`0 0 ${W} ${T + H + 24}`}
        role="img"
        aria-label={`Items remembered over ${race.days} days: this app ${a} of ${n}, fixed course ${c} of ${n}`}
      >
        {[0, mid, n].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className={v === 0 ? 'rc-axis' : 'rc-grid'} />
            <text x={L - 7} y={y(v) + 4} textAnchor="end" className="rc-tick">{v}</text>
          </g>
        ))}
        <text x={L} y={T + H + 20} className="rc-tick">Today</text>
        <text x={W - R} y={T + H + 20} textAnchor="end" className="rc-tick">+{race.days} days</text>
        <polyline points={line(race.course.remembered)} className="rc-course" />
        <polyline points={line(race.app.remembered)} className="rc-app" />
        <circle cx={x(race.days)} cy={y(a)} r={5} className="rc-end-app" />
        <circle cx={x(race.days)} cy={y(c)} r={4.5} className="rc-end-course" />
      </svg>
    </>
  );
}

export function RaceCard({ race, onOpen }: { race: MemoryRace; onOpen: () => void }) {
  return (
    <section className="metric span-all race-card">
      <div className="card-head race-head">
        <h3>This app vs a fixed course</h3>
        <button type="button" className="race-how" onClick={onOpen}>
          How this works →
        </button>
      </div>
      <RaceChart race={race} />
      <p className="muted race-foot">
        Estimate · App: {plural(race.app.reviews, 'review')} · Fixed course: {plural(race.course.reviews, 'review')}
      </p>
    </section>
  );
}

type RaceItem = MemoryRace['items'][number];
const on = (vals: boolean[], d: number) => vals[d]!;

/** Kana tiles for one copy on one day: lit when still remembered. */
function Tiles({ items, side, day }: { items: RaceItem[]; side: 'app' | 'course'; day: number }) {
  return (
    <span className="race-tiles">
      {items.map((i) => (
        <span key={i.conceptId} className={on(side === 'app' ? i.appOn : i.courseOn, day) ? 'race-tile on' : 'race-tile'} title={`${i.name}: ${i[side][day]}%`}>
          {i.name}
        </span>
      ))}
    </span>
  );
}

function Lanes({ race, day }: { race: MemoryRace; day: number }) {
  return (
    <div className="race-lanes">
      <div className="race-lane race-lane-app">
        <p className="race-lane-head">🧠 You, with this app</p>
        <Tiles items={race.items} side="app" day={day} />
        <p className="race-count"><b>{race.app.remembered[day]}</b> still remembered</p>
      </div>
      <div className="race-lane race-lane-course">
        <p className="race-lane-head">📚 You, on a fixed course</p>
        <Tiles items={race.items} side="course" day={day} />
        <p className="race-count"><b>{race.course.remembered[day]}</b> still remembered</p>
      </div>
    </div>
  );
}

/** The item that shows the difference best: it fades first on the course while the app keeps it. */
function pickExample(race: MemoryRace): RaceItem {
  let best = race.items[0]!;
  let bestDay = Infinity;
  for (const i of race.items) {
    const d = i.courseOn.findIndex((v, k) => !v && on(i.appOn, k));
    if (d >= 0 && d < bestDay) [best, bestDay] = [i, d];
  }
  return best;
}

/** One sentence for the slider: why an item is lit on one side and not the other. */
function raceLine(race: MemoryRace, day: number): string {
  const diff = race.items.find((i) => on(i.appOn, day) && !on(i.courseOn, day));
  if (!diff) return day === 0 ? 'Day 0: both copies remember the same items.' : `Day ${day}: no difference yet.`;
  let faded = -1;
  for (let k = day; k > 0; k--) if (!diff.courseOn[k] && diff.courseOn[k - 1]) { faded = k; break; }
  const nextCourse = diff.courseReviews.find((d) => d > day);
  const appBack = [...diff.appReviews].reverse().find((d) => d <= day);
  const parts = [
    faded > 0 ? `${diff.name} faded on the fixed course on day ${faded}.` : `${diff.name} has faded on the fixed course.`,
    nextCourse !== undefined ? `The course won't reach it again until day ${nextCourse}.` : `The course doesn't reach it again within ${race.days} days.`,
  ];
  if (appBack !== undefined) parts.push(`The app brought it back on day ${appBack}.`);
  return parts.join(' ');
}

function RaceSlider({ race }: { race: MemoryRace }) {
  const [day, setDay] = useState(Math.round(race.days * 0.66));
  return (
    <div className="race-race">
      <label className="race-slider no-swipe">
        <span className="sr-only">Day</span>
        <input type="range" min={0} max={race.days} value={day} onChange={(e) => setDay(Number(e.target.value))} />
        <span className="race-slider-scale" aria-hidden="true">
          <span>Today</span>
          <b>Day {day}</b>
          <span>Day {race.days}</span>
        </span>
      </label>
      <Lanes race={race} day={day} />
      <p className="engine-ex" aria-live="polite">{raceLine(race, day)}</p>
    </div>
  );
}

/** 31 cells for one item: lit while remembered, a dot on days it came back. */
function Strip({ vals, reviews, label }: { vals: boolean[]; reviews: number[]; label: string }) {
  const back = new Set(reviews);
  return (
    <div className="race-strip-row">
      <span className="race-strip-label">{label}</span>
      <span className="race-strip" role="img" aria-label={`${label}: came back on days ${reviews.join(', ') || 'none'}`}>
        {vals.map((v, d) => (
          <span key={d} className={v ? 'on' : ''}>{back.has(d) ? '●' : ''}</span>
        ))}
      </span>
    </div>
  );
}

function Bars({ rows }: { rows: Array<{ label: string; app: number; course: number; unit: string }> }) {
  return (
    <div className="race-bars">
      {rows.map((r) => {
        const max = Math.max(r.app, r.course, 1);
        return (
          <div key={r.label} className="race-bar-group">
            <p className="race-bar-title">{r.label}</p>
            <div className="race-bar"><span>🧠 App</span><i style={{ width: `${(r.app / max) * 100}%` }} className="app" /><b>{r.app} {r.unit}</b></div>
            <div className="race-bar"><span>📚 Course</span><i style={{ width: `${(r.course / max) * 100}%` }} className="course" /><b>{r.course} {r.unit}</b></div>
          </div>
        );
      })}
    </div>
  );
}

function buildRaceSteps(race: MemoryRace): Step[] {
  const n = race.items.length;
  const ex = pickExample(race);
  const loopDays = Math.max(1, Math.round(race.courseLength / race.perDay));
  const a = race.app.remembered[race.days]!;
  const c = race.course.remembered[race.days]!;
  const per10 = (kept: number, reviews: number) => (reviews ? Math.round((kept / reviews) * 100) / 10 : 0);
  return [
    {
      icon: '🧑‍🤝‍🧑',
      title: 'Two copies of you, same start',
      short: 'Same start',
      body: (
        <>
          <p>
            Both start today with your {plural(n, 'item')} and the same memory of each. Both answer {race.perDay} questions a
            day for {race.days} days, your own usual amount. The only difference is <b>when each item comes back</b>.
          </p>
          <Lanes race={race} day={0} />
          <p className="muted engine-note">Lit tiles are items you'd still likely remember (memory estimate 50% or more). A missed item lights up again once it's answered right.</p>
        </>
      ),
    },
    {
      icon: '🔁',
      title: 'Two ways to bring items back',
      short: 'Two plans',
      body: (
        <>
          <p>
            <b>A fixed course</b> goes through all {race.courseLength} questions in the same order for everyone, so it reaches{' '}
            {ex.name} again only when it loops round, about every {plural(loopDays, 'day')}.
          </p>
          <p>
            <b>This app</b> brings {ex.name} back just before its memory drops to 50%, and waits longer each time you get it right.
          </p>
          <div className="race-strips">
            <p className="muted engine-note">{ex.name} over {race.days} days · ● came back · lit = remembered</p>
            <Strip vals={ex.appOn} reviews={ex.appReviews} label="🧠 App" />
            <Strip vals={ex.courseOn} reviews={ex.courseReviews} label="📚 Course" />
          </div>
        </>
      ),
    },
    {
      icon: '🏁',
      title: 'Drag through the month',
      short: 'The race',
      body: (
        <>
          <p>Move the slider and watch which items fade on each side.</p>
          <RaceSlider race={race} />
        </>
      ),
    },
    {
      icon: '💪',
      title: 'What each one cost',
      short: 'Effort',
      body: (
        <>
          <p>Reviews are the questions each copy spent on your {plural(n, 'item')} over the {race.days} days.</p>
          <Bars
            rows={[
              { label: 'Reviews of your items', app: race.app.reviews, course: race.course.reviews, unit: '' },
              { label: `Still remembered on day ${race.days}`, app: a, course: c, unit: `of ${n}` },
            ]}
          />
          <p className="engine-ex">
            Items kept per 10 reviews: <b>{per10(a, race.app.reviews)}</b> with the app, <b>{per10(c, race.course.reviews)}</b> on the
            fixed course.{' '}
            {race.app.reviews <= race.course.reviews
              ? 'The app kept more with fewer reviews.'
              : 'The app spends more reviews on what you know, so more of it stays.'}
          </p>
          <p className="muted engine-note">
            The fixed course spends its other questions moving through new material, so it covers more. The app covers less
            but keeps it.
          </p>
        </>
      ),
    },
    {
      icon: '🔬',
      title: 'The proof from testing',
      short: 'The proof',
      body: (
        <>
          <p>
            The race above uses the app's own memory estimate. The app plans with that estimate, so it's bound to look good
            there. The real test used {EVAL_RESULT.learners} simulated learners whose memory does <b>not</b> follow the app's
            formula, each studying {EVAL_RESULT.days} days with both plans.
          </p>
          <div className="race-proof">
            <div className="race-proof-app">
              <b>{pctText(EVAL_RESULT.adaptiveRecall)}</b>
              <span>🧠 This app</span>
            </div>
            <div className="race-proof-course">
              <b>{pctText(EVAL_RESULT.staticRecall)}</b>
              <span>📚 Fixed course</span>
            </div>
          </div>
          <p className="engine-ex">
            Share of all the course's items they still remembered {EVAL_RESULT.delayDays} days after the {EVAL_RESULT.days} days
            ended. Every one of the {EVAL_RESULT.learners} learners remembered more with this app.
          </p>
          <p className="muted engine-note">
            The fixed course reached all of the material ({Math.round(EVAL_RESULT.staticCoverage * 100)}% vs{' '}
            {Math.round(EVAL_RESULT.adaptiveCoverage * 100)}%), but almost none of it stayed.
          </p>
        </>
      ),
    },
  ];
}

export function RaceStepper({ race, onClose }: { race: MemoryRace; onClose: () => void }) {
  const steps = useMemo(() => buildRaceSteps(race), [race]);
  return <StepModal steps={steps} onClose={onClose} className="race-modal" />;
}
