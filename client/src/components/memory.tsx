import type { AnswerGrade, MemoryBadge, MemoryItem, MemoryPageResponse, Stage } from '@fyp/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { CARD_INFO } from './cardInfo.js';
import { CardHead } from './MetricCard.js';
import { Modal } from './Modal.js';

/**
 * Memory page building blocks. One badge set is used everywhere on the page
 * (chips, pop-up, table), so an icon always means the same thing.
 */

export const BADGE: Record<MemoryBadge, { icon: string; label: string; cls: string }> = {
  due: { icon: '⏰', label: 'Due today', cls: 'st-act' },
  missed: { icon: '✖', label: 'Missed twice', cls: 'st-act' },
  soon: { icon: '📅', label: 'Due soon', cls: 'st-watch' },
  strong: { icon: '✓', label: 'Strong', cls: 'st-good' },
};

export const GRADE: Record<AnswerGrade, { icon: string; label: string; cls: string }> = {
  wrong: { icon: '✖', label: 'wrong', cls: 'st-act' },
  slow: { icon: '🐢', label: 'right but slow', cls: 'st-watch' },
  normal: { icon: '✓', label: 'right', cls: 'st-new' },
  fast: { icon: '⚡', label: 'right and fast', cls: 'st-good' },
};

const STAGE_NAME: Record<Stage, string> = {
  cold_start: 'Getting started',
  foundation_building: 'Building up',
  core_practice: 'Core practice',
  adaptive_review: 'Catch-up review',
  advanced_expansion: 'Moving ahead',
};

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const weekday = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: 'short' });
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
export const nameOf = (i: Pick<MemoryItem, 'display' | 'label'>) => i.display ?? i.label;

/** Badge text with the day filled in for "Due soon" and "Overdue". */
export function badgeText(i: MemoryItem): string {
  if (i.badge === 'soon' && i.dueAt) return `Due ${weekday(i.dueAt)}`;
  if (i.badge === 'due' && i.dueInDays !== null && i.dueInDays < 0) return `Overdue ${days(-i.dueInDays)}`;
  return BADGE[i.badge].label;
}

export function Badge({ item, iconOnly = false }: { item: MemoryItem; iconOnly?: boolean }) {
  const b = BADGE[item.badge];
  const text = badgeText(item);
  return (
    <span className={`mem-badge ${b.cls}`} title={iconOnly ? text : undefined} aria-label={iconOnly ? text : undefined}>
      <span aria-hidden="true">{b.icon}</span>
      {!iconOnly && <span> {text}</span>}
      {iconOnly && item.badge === 'soon' && item.dueAt && <span> {weekday(item.dueAt)}</span>}
    </span>
  );
}

export function BadgeLegend() {
  return (
    <p className="mem-legend">
      {(Object.keys(BADGE) as MemoryBadge[]).map((k) => (
        <span key={k} className={`mem-badge ${BADGE[k].cls}`}>
          {BADGE[k].icon} {BADGE[k].label}
        </span>
      ))}
      <span className="muted">Bar = memory now</span>
    </p>
  );
}

const barColour = (g: MemoryItem['group']) => (g === 'now' ? 'var(--no)' : g === 'soon' ? 'var(--warn)' : 'var(--ok)');

/** One item: script, reading, badge, memory bar, and right-out-of-total. Tap for the pop-up. */
export function ItemChip({ item, onOpen }: { item: MemoryItem; onOpen: (id: string) => void }) {
  return (
    <button type="button" className="mem-chip" onClick={() => onOpen(item.conceptId)} aria-label={`${nameOf(item)}: ${badgeText(item)}, memory ${item.recall}%, ${item.correct} of ${item.attempts} right. Show details`}>
      <span className="mem-chip-top">
        <span className="mem-jp">{nameOf(item)}</span>
        {item.display && <span className="mem-reading">{item.label}</span>}
        <Badge item={item} iconOnly />
      </span>
      <span className="mem-bar" aria-hidden="true">
        <span style={{ width: `${item.recall}%`, background: barColour(item.group) }} />
      </span>
      <span className="mem-chip-stats">
        {item.recall}% · {item.correct}/{item.attempts} right
      </span>
    </button>
  );
}

/** "Your items": grouped chips. The to-do list is the "Needs you now" group. */
export function ItemGroups({ items, onOpen }: { items: MemoryItem[]; onOpen: (id: string) => void }) {
  const navigate = useNavigate();
  const [showAll, setShowAll] = useState(false);
  const groups = [
    { key: 'now', title: 'Needs you now', cls: 'mem-sec-now' },
    { key: 'soon', title: 'Coming up', cls: 'mem-sec-soon' },
    { key: 'strong', title: 'Holding strong', cls: 'mem-sec-strong' },
  ] as const;
  const LIMIT = 8;
  return (
    <section className="metric span-all mem-items">
      <CardHead title={`Your ${items.length} ${items.length === 1 ? 'item' : 'items'}`} info={CARD_INFO['Your items']} />
      <BadgeLegend />
      {groups.map((g) => {
        const list = items.filter((i) => i.group === g.key);
        const shown = showAll || g.key === 'now' ? list : list.slice(0, LIMIT);
        return (
          <div key={g.key} className={`mem-sec ${g.cls}`}>
            <h4>
              {g.title} <span className="muted">· {list.length}</span>
            </h4>
            {list.length ? (
              <div className="mem-chips">
                {shown.map((i) => (
                  <ItemChip key={i.conceptId} item={i} onOpen={onOpen} />
                ))}
                {shown.length < list.length && (
                  <button type="button" className="mem-chip mem-more" onClick={() => setShowAll(true)}>
                    +{list.length - shown.length} more
                  </button>
                )}
              </div>
            ) : (
              <p className="muted mem-none">{g.key === 'now' ? 'Nothing needs you right now.' : 'None yet.'}</p>
            )}
            {g.key === 'now' && list.length > 0 && (
              <button className="primary" onClick={() => navigate('/practice')}>
                Review {list.length === 1 ? 'this item' : `these ${list.length}`} →
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** Answer history as dots, with the gap the app chose written between them. */
export function HistorySteps({ item, max = 8 }: { item: MemoryItem; max?: number }) {
  const steps = item.history.slice(-max);
  const hidden = item.history.length - steps.length;
  return (
    <div className="mem-hist-wrap">
      {hidden > 0 && <p className="muted mem-hist-note">Your last {steps.length} answers ({hidden} earlier not shown)</p>}
      <ol className="mem-hist" aria-label="Answer history">
        {steps.map((s, k) => (
          <li key={s.at + k} className="mem-hist-step">
            <span className={`mem-dot ${GRADE[s.grade].cls}`} title={`${GRADE[s.grade].label}, ${secs(s.responseTimeMs)}`}>
              {GRADE[s.grade].icon}
            </span>
            <span className="mem-hist-date">{day(s.at)}</span>
            <span className="mem-hist-gap" aria-label={`then waited ${days(s.gapAfterDays)}`}>
              {days(s.gapAfterDays)} →
            </span>
          </li>
        ))}
        {item.dueAt && (
          <li className="mem-hist-step">
            <span className="mem-dot mem-dot-next">?</span>
            <span className="mem-hist-date">{day(item.dueAt)}</span>
          </li>
        )}
      </ol>
    </div>
  );
}

/** Pop-up for one item: its numbers, history, why it's in its group, and what to do. */
export function ItemSheet({ item, onClose, onExplain }: { item: MemoryItem; onClose: () => void; onExplain: () => void }) {
  const navigate = useNavigate();
  const last = item.history[item.history.length - 1];
  const next =
    item.dueInDays === null ? '—' : item.dueInDays < 0 ? `Overdue ${days(-item.dueInDays)}` : item.dueInDays === 0 ? 'Today' : day(item.dueAt!);
  return (
    <Modal onClose={onClose} labelledBy="mem-sheet-title" className="mem-sheet">
      <div className="mem-sheet-head">
        <span id="mem-sheet-title" className="mem-sheet-jp">{nameOf(item)}</span>
        {item.display && <span className="mem-sheet-reading">{item.label}</span>}
        <div className="muted mem-sheet-topic">{item.skillName}</div>
      </div>
      <Badge item={item} />
      <div className="mem-stats">
        <div><span>Memory now</span><b>{item.recall}%</b><small>estimate</small></div>
        <div><span>Next review</span><b>{next}</b><small>every {days(item.gapDays)}</small></div>
        <div><span>Right</span><b>{item.correct} of {item.attempts}</b><small>all your answers</small></div>
        <div><span>Usual speed</span><b>{item.medianResponseMs === null ? '—' : secs(item.medianResponseMs)}</b><small>{last ? GRADE[last.grade].label + ' last time' : ''}</small></div>
      </div>
      <h4 className="mem-sheet-h">History</h4>
      <HistorySteps item={item} />
      <p className="mem-why"><strong>Why it's here:</strong> {item.why}</p>
      <div className="mem-sheet-actions">
        <button className="primary" onClick={() => navigate(`/practice?focus=${item.skillId}`)}>
          Practise {item.skillName} →
        </button>
        <button className="link-btn" onClick={onExplain}>
          How is this worked out?
        </button>
      </div>
    </Modal>
  );
}

/** Worked example for step 2: which gap rule fired on the item's last answer. */
function gapExample(item: MemoryItem): string {
  const h = item.history;
  const last = h[h.length - 1];
  if (!last) return '';
  const n = nameOf(item);
  if (!last.correct) return `${n} was wrong last time, so the gap went back to 1 day.`;
  let streak = 0;
  for (let k = h.length - 1; k >= 0 && h[k]!.correct; k--) streak += 1;
  if (streak === 1) return `${n}: first right answer in a row → 1 day.`;
  if (streak === 2) return `${n}: second right answer in a row → 6 days.`;
  const prev = h[h.length - 2]!;
  return `${n}: right ${streak} times in a row, ease ${prev.ease.toFixed(2)} → ${days(prev.gapAfterDays)} × ${prev.ease.toFixed(2)} ≈ ${days(last.gapAfterDays)}.`;
}

const SHARE_ROWS = [
  { key: 'review', label: 'due reviews', colour: 'var(--no)' },
  { key: 'weak', label: 'weak topics', colour: 'var(--warn)' },
  { key: 'new', label: 'new items', colour: 'var(--primary)' },
  { key: 'reinforcement', label: 'refreshers', colour: 'var(--ok)' },
] as const;

/** Ten dots, filled in proportion to a rate, so "x of n" reads at a glance. */
function TenDots({ correct, total, colour }: { correct: number; total: number; colour: string }) {
  const filled = total ? Math.round((correct / total) * 10) : 0;
  return (
    <span className="ten-dots" aria-hidden="true">
      {Array.from({ length: 10 }, (_, k) => (
        <span key={k} style={{ background: k < filled ? colour : 'var(--border)' }} />
      ))}
    </span>
  );
}

type Timing = MemoryPageResponse['timing'];
const pct = (x: { correct: number; reviews: number }) => (x.reviews ? Math.round((x.correct / x.reviews) * 100) : 0);
const reviewsToGo = (t: Timing) => Math.max(0, t.minReviews - t.onTime.reviews) + Math.max(0, t.minReviews - t.late.reviews);

function timingLine(t: Timing): string {
  if (t.status === 'working')
    return `Waiting too long cost you answers (${pct(t.onTime)}% right on time vs ${pct(t.late)}% late), just as step 3 says. That's why the app asks you to come back when items are due.`;
  if (t.status === 'unclear') return `No clear difference yet (${pct(t.onTime)}% vs ${pct(t.late)}%). This can change as you do more reviews.`;
  if (t.late.reviews === 0 && t.onTime.reviews > 0) return "You've never come back late, so there's nothing to compare yet.";
  return `Too early to tell: this needs at least ${t.minReviews} reviews in each row (${reviewsToGo(t)} more to go).`;
}

/** Short live line for the tile: the result of step 5. */
function tileLine(t: Timing): { cls: string; text: string } {
  if (t.status === 'working') return { cls: 'st-good', text: 'Coming back on time is working for you' };
  if (t.status === 'unclear') return { cls: 'st-watch', text: 'No clear difference between on time and late yet' };
  if (t.late.reviews === 0 && t.onTime.reviews > 0) return { cls: 'st-new', text: "You've always come back on time" };
  return { cls: 'st-new', text: `Too early to tell: ${reviewsToGo(t)} more reviews needed` };
}

interface EngineStep {
  icon: string;
  title: string;
  short: string;
  body: ReactNode;
}

/** The engine's five rules as steps, each worked through with one of your items. */
function buildSteps(data: MemoryPageResponse): EngineStep[] {
  const ex = data.items.find((i) => i.conceptId === data.exampleId) ?? null;
  const last = ex?.history[ex.history.length - 1];
  const { rules, session, timing } = data;
  const sinceDays = last ? (Date.now() - new Date(last.at).getTime()) / 86_400_000 : 0;
  const mix = SHARE_ROWS.filter((r) => session.shares[r.key] > 0);
  return [
    {
      icon: '🎯',
      title: 'It grades every answer',
      short: 'Grading',
      body: (
        <>
          <p>Each answer gets a grade from whether you were right and how quickly you answered.</p>
          <p className="engine-badges">
            <span className="mem-badge st-act">✖ wrong</span>
            <span className="mem-badge st-watch">🐢 right, over {rules.slowMs / 1000} s</span>
            <span className="mem-badge st-new">✓ right</span>
            <span className="mem-badge st-good">⚡ right, under {rules.fastMs / 1000} s</span>
          </p>
          {ex && last && (
            <p className="engine-ex">
              <b>{nameOf(ex)}</b> on {day(last.at)}: {last.correct ? 'right' : 'wrong'} in {secs(last.responseTimeMs)} →{' '}
              <b>{GRADE[last.grade].icon} {GRADE[last.grade].label}</b>
            </p>
          )}
        </>
      ),
    },
    {
      icon: '📏',
      title: 'It picks the next gap',
      short: 'Next gap',
      body: (
        <>
          <p>
            A wrong answer resets the gap to 1 day. Right answers in a row make it longer: 1 day, then 6 days, then the last
            gap × your <b>ease</b> for that item.
          </p>
          <p>
            Ease starts at {rules.initialEase}. A wrong or slow answer lowers it (never below {rules.minEase}); a fast one
            raises it.
          </p>
          <code className="engine-formula">next gap = last gap × ease</code>
          {ex && <p className="engine-ex">{gapExample(ex)}</p>}
        </>
      ),
    },
    {
      icon: '📉',
      title: 'It estimates how much you still remember',
      short: 'Memory estimate',
      body: (
        <>
          <p>Memory fades every day you don't see an item. Each time one full gap passes, the estimate halves.</p>
          <code className="engine-formula">memory = ½ ^ (days since last seen ÷ gap)</code>
          {ex && last && (
            <p className="engine-ex">
              <b>{nameOf(ex)}</b>: {sinceDays.toFixed(1)} days into a {days(ex.gapDays)} gap → ½^({sinceDays.toFixed(1)} ÷{' '}
              {ex.gapDays}) ≈ <b>{ex.recall}%</b>.
              {ex.dueAt && <> On {day(ex.dueAt)} a full gap has passed, the estimate reaches 50%, and it becomes ⏰ due.</>}
            </p>
          )}
          <p className="muted">This is the only step that's an estimate. Step 5 checks it against your real answers.</p>
        </>
      ),
    },
    {
      icon: '🧩',
      title: 'It builds your next session from that',
      short: 'Session mix',
      body: (
        <>
          <p>
            You're at <b>{STAGE_NAME[session.stage]}</b>, so your next {session.size} questions come from:
          </p>
          <div className="engine-mix" role="img" aria-label={mix.map((r) => `${Math.round(session.shares[r.key] * 100)}% ${r.label}`).join(', ')}>
            {mix.map((r) => (
              <span key={r.key} style={{ flexGrow: session.shares[r.key], background: r.colour }}>
                {Math.round(session.shares[r.key] * 100)}%
              </span>
            ))}
          </div>
          <ul className="engine-mix-legend">
            {mix.map((r) => (
              <li key={r.key}>
                <span className="chip-dot" style={{ background: r.colour }} /> {Math.round(session.shares[r.key] * 100)}% {r.label}
              </li>
            ))}
          </ul>
          <p className="engine-ex">
            Due now: {session.dueNow.length ? session.dueNow.join(', ') : 'nothing'} (lowest memory first)
            {session.weakTopics.length > 0 && <> · Weak topics: {session.weakTopics.join(', ')}</>}
          </p>
        </>
      ),
    },
    {
      icon: '🔍',
      title: 'It checks whether coming back on time works',
      short: 'The check',
      body: (
        <>
          <p>Step 3 says the longer you wait past the due date, the more you forget. Your own reviews show whether that's true for you:</p>
          <div className="engine-check">
            <div>
              <span>⏰ Came back when due <small>(within a day)</small></span>
              <TenDots correct={timing.onTime.correct} total={timing.onTime.reviews} colour="var(--ok)" />
              <b>{timing.onTime.reviews ? `${timing.onTime.correct} of ${timing.onTime.reviews} right` : 'none yet'}</b>
            </div>
            <div>
              <span>🐢 Came back 2+ days late</span>
              <TenDots correct={timing.late.correct} total={timing.late.reviews} colour="var(--warn)" />
              <b>{timing.late.reviews ? `${timing.late.correct} of ${timing.late.reviews} right` : 'none yet'}</b>
            </div>
          </div>
          <p className={`engine-ex engine-verdict v-${timing.status}`}>{timingLine(timing)}</p>
        </>
      ),
    },
  ];
}

/** Compact tile on the page; opens the step-by-step pop-up. */
export function EngineTile({ data, onOpen }: { data: MemoryPageResponse; onOpen: (step: number) => void }) {
  const ex = data.items.find((i) => i.conceptId === data.exampleId) ?? null;
  const line = tileLine(data.timing);
  return (
    <section className="metric span-all engine-tile">
      <CardHead title="How the app decides what you see" info={CARD_INFO['How the app decides what you see']} />
      <div className="engine-tile-body">
        <span className="engine-tile-icon" aria-hidden="true">⚙️</span>
        <div>
          <p className="engine-tile-sub">
            5 steps{ex && <>, explained with your own item <b>{nameOf(ex)}</b></>}
          </p>
          <p className="engine-tile-live">
            <span className={`mem-badge ${line.cls}`}>Step 5</span> {line.text}
          </p>
        </div>
      </div>
      <button className="primary" onClick={() => onOpen(0)}>
        See how it works →
      </button>
    </section>
  );
}

/** Pop-up that walks through the five steps: swipe, the arrow keys, the dots or the buttons. */
export function EngineStepper({ data, start, onClose }: { data: MemoryPageResponse; start: number; onClose: () => void }) {
  const steps = useMemo(() => buildSteps(data), [data]);
  const [i, setI] = useState(Math.min(Math.max(start, 0), steps.length - 1));
  const touchX = useRef<number | null>(null);
  const go = useCallback((d: number) => setI((k) => Math.min(Math.max(k + d, 0), steps.length - 1)), [steps.length]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);
  const step = steps[i]!;
  return (
    <Modal onClose={onClose} labelledBy="engine-step-title" className="engine-modal">
      <div
        className="engine-stepper"
        onTouchStart={(e) => (touchX.current = e.touches[0]!.clientX)}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = e.changedTouches[0]!.clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        }}
      >
        <p className="muted engine-count" aria-live="polite">
          Step {i + 1} of {steps.length}
        </p>
        <div className="engine-progress" aria-hidden="true">
          {steps.map((_, k) => (
            <span key={k} className={k <= i ? 'on' : ''} />
          ))}
        </div>
        <div key={i} className="engine-step-body">
          <span className="engine-step-icon" aria-hidden="true">{step.icon}</span>
          <h3 id="engine-step-title">{step.title}</h3>
          {step.body}
        </div>
        <div className="engine-nav">
          <button type="button" className="ghost" disabled={i === 0} onClick={() => go(-1)}>
            ← {i > 0 ? steps[i - 1]!.short : 'Back'}
          </button>
          <span className="engine-dots">
            {steps.map((s, k) => (
              <button
                key={k}
                type="button"
                aria-current={k === i ? 'step' : undefined}
                aria-label={`Step ${k + 1}: ${s.title}`}
                className={k === i ? 'on' : ''}
                onClick={() => setI(k)}
              />
            ))}
          </span>
          {i < steps.length - 1 ? (
            <button type="button" className="primary" onClick={() => go(1)}>
              {steps[i + 1]!.short} →
            </button>
          ) : (
            <button type="button" className="primary" onClick={onClose}>
              Done
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

type Filter = 'all' | MemoryItem['group'];
type Sort = 'weakest' | 'due' | 'missed';

const SORTS: Array<[Sort, string]> = [
  ['weakest', 'Weakest'],
  ['due', 'Due first'],
  ['missed', 'Most missed'],
];
const SORT_HINT: Record<Sort, string> = {
  weakest: 'Lowest memory estimate first',
  due: 'Items you need to review soonest first',
  missed: 'Most wrong answers first',
};
const ROW_LIMIT = 10;

/** Details: every item in a table. Starts on "Needs you now", 10 rows, with filter and sort chips. */
export function MemoryTable({ items, onOpen }: { items: MemoryItem[]; onOpen: (id: string) => void }) {
  const hasNow = items.some((i) => i.group === 'now');
  const [filter, setFilter] = useState<Filter>(hasNow ? 'now' : 'all');
  const [sortBy, setSortBy] = useState<Sort>('weakest');
  const [showAll, setShowAll] = useState(false);
  const rows = useMemo(() => {
    const list = items.filter((i) => filter === 'all' || i.group === filter);
    const key = (i: MemoryItem): [number, number] =>
      sortBy === 'weakest'
        ? [i.recall, 0]
        : sortBy === 'due'
          ? [i.dueInDays ?? 999, i.recall]
          : [-(i.attempts - i.correct), i.recall];
    return [...list].sort((a, b) => {
      const [a1, a2] = key(a);
      const [b1, b2] = key(b);
      return a1 - b1 || a2 - b2;
    });
  }, [items, filter, sortBy]);
  const shown = showAll ? rows : rows.slice(0, ROW_LIMIT);
  const count = (f: Filter) => items.filter((i) => f === 'all' || i.group === f).length;
  const FILTERS: Array<[Filter, string]> = [['now', 'Needs you now'], ['soon', 'Coming up'], ['strong', 'Holding strong'], ['all', 'All']];
  return (
    <section className="metric span-all">
      <CardHead title="Every item" info={CARD_INFO['Every item']} />
      <div className="chip-row mem-filters" role="group" aria-label="Show">
        {FILTERS.map(([f, label]) => (
          <button
            key={f}
            type="button"
            className={filter === f ? 'chip selected' : 'chip'}
            aria-pressed={filter === f}
            onClick={() => {
              setFilter(f);
              setShowAll(false);
            }}
          >
            {label} <span className="muted">{count(f)}</span>
          </button>
        ))}
      </div>
      <div className="chip-row mem-filters" role="group" aria-label="Sort">
        <span className="muted mem-sort-label">Sort:</span>
        {SORTS.map(([s, label]) => (
          <button key={s} type="button" className={sortBy === s ? 'chip selected' : 'chip'} aria-pressed={sortBy === s} title={SORT_HINT[s]} onClick={() => setSortBy(s)}>
            {label}
          </button>
        ))}
      </div>
      <p className="muted mem-sort-hint">{SORT_HINT[sortBy]}.</p>
      {rows.length === 0 ? (
        <p className="muted">Nothing in this group.</p>
      ) : (
        <div className="mem-table-wrap">
          <table className="mem-table">
            <thead>
              <tr><th>Item</th><th>Status</th><th>Memory</th><th>Gap</th><th>Next</th><th>Right</th><th>Ease</th></tr>
            </thead>
            <tbody>
              {shown.map((i) => (
                <tr key={i.conceptId} onClick={() => onOpen(i.conceptId)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(i.conceptId)}>
                  <td><b>{nameOf(i)}</b> {i.display && <span className="muted">{i.label}</span>}</td>
                  <td><Badge item={i} /></td>
                  <td>{i.recall}%</td>
                  <td>{days(i.gapDays)}</td>
                  <td>{i.dueInDays === null ? '—' : i.dueInDays <= 0 ? 'today' : day(i.dueAt!)}</td>
                  <td>{i.correct}/{i.attempts}</td>
                  <td>{i.ease.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > ROW_LIMIT && (
        <button type="button" className="link-btn mem-show-all" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
    </section>
  );
}

/** Details: how close the memory estimate was to what actually happened. */
export function EstimateCheck({ timing }: { timing: Timing }) {
  const row = (label: string, g: Timing['onTime']) =>
    g.reviews ? (
      <tr>
        <td>{label}</td>
        <td>{g.expected}%</td>
        <td>{pct(g)}%</td>
        <td>{g.reviews}</td>
      </tr>
    ) : null;
  return (
    <section className="metric">
      <CardHead title="Estimate vs what happened" info={CARD_INFO['Estimate vs what happened']} />
      {timing.onTime.reviews || timing.late.reviews ? (
        <table className="mem-table">
          <thead><tr><th>Reviews</th><th>App estimated</th><th>You got</th><th>Count</th></tr></thead>
          <tbody>
            {row('Came back when due', timing.onTime)}
            {row('2+ days late', timing.late)}
          </tbody>
        </table>
      ) : (
        <p className="muted">This fills in once items come back for review.</p>
      )}
    </section>
  );
}
