import type {
  AnswerGrade,
  MemoryBadge,
  MemoryItem,
  MemoryPageResponse,
  Stage,
  VerdictsResponse,
} from '@fyp/shared';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { CARD_INFO } from './cardInfo.js';
import { CardHead } from './MetricCard.js';
import { Modal } from './Modal.js';
import { Icon, type IconName } from './ui/Icon.js';
import { InstrumentSpark } from './ui/index.js';

/**
 * Memory page building blocks. One badge set is used everywhere on the page
 * (chips, pop-up, table), so an icon always means the same thing.
 */

export const BADGE: Record<MemoryBadge, { icon: IconName; label: string; short: string; cls: string }> = {
  due: { icon: 'clock', label: 'Due today', short: 'Due', cls: 'st-act' },
  missed: { icon: 'x', label: 'Missed twice', short: 'Missed', cls: 'st-act' },
  soon: { icon: 'calendar', label: 'Due soon', short: 'Soon', cls: 'st-watch' },
  strong: { icon: 'check', label: 'Strong', short: 'Strong', cls: 'st-good' },
};

export const GRADE: Record<AnswerGrade, { icon: IconName; label: string; cls: string }> = {
  wrong: { icon: 'x', label: 'wrong', cls: 'st-act' },
  slow: { icon: 'hourglass', label: 'right but slow', cls: 'st-watch' },
  normal: { icon: 'check', label: 'right', cls: 'st-new' },
  fast: { icon: 'bolt', label: 'right and fast', cls: 'st-good' },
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
      <Icon name={b.icon} size={13} strokeWidth={2.2} />
      {!iconOnly && <span> {text}</span>}
      {iconOnly && item.badge === 'soon' && item.dueAt && <span> {weekday(item.dueAt)}</span>}
    </span>
  );
}

/** One-row key for the chips; the full meaning of each badge is in the card's "?". */
export function BadgeLegend() {
  return (
    <p className="mem-legend" aria-label="Badge key">
      {(Object.keys(BADGE) as MemoryBadge[]).map((k) => (
        <span key={k} className={`mem-badge ${BADGE[k].cls}`} title={BADGE[k].label}>
          <Icon name={BADGE[k].icon} size={12} strokeWidth={2.2} /> {BADGE[k].short}
        </span>
      ))}
    </p>
  );
}

const barColour = (g: MemoryItem['group']) => (g === 'now' ? 'var(--no)' : g === 'soon' ? 'var(--warn)' : 'var(--ok)');

/** The heavier status mark used inside an item tile. */
function StatusMark({ item }: { item: MemoryItem }) {
  const b = BADGE[item.badge];
  return (
    <span className={`mem-mark ${b.cls}`} aria-hidden="true" title={badgeText(item)}>
      <Icon name={b.icon} size={14} strokeWidth={2.3} />
    </span>
  );
}

/** One item: script, reading, status mark, memory bar, and right-out-of-total. Tap for the pop-up. */
export function ItemChip({ item, onOpen }: { item: MemoryItem; onOpen: (id: string) => void }) {
  return (
    <button
      type="button"
      className="mem-chip"
      onClick={() => onOpen(item.conceptId)}
      aria-label={`${nameOf(item)}: ${badgeText(item)}, memory ${item.recall}%, ${item.correct} of ${item.attempts} right. Show details`}
    >
      <span className="mem-chip-top">
        <span className="mem-jp">{nameOf(item)}</span>
      </span>
      <span className="mem-sub">
        {item.display ? <span className="mem-reading">{item.label}</span> : <span className="mem-reading" />}
        <StatusMark item={item} />
      </span>
      <span className="mem-bar" aria-hidden="true">
        <span style={{ width: `${item.recall}%`, background: barColour(item.group) }} />
      </span>
      <span className="mem-chip-stats">
        <b>{item.recall}%</b>
        <span>
          {item.correct}/{item.attempts}
        </span>
      </span>
    </button>
  );
}

/** "Your items": a 3-column tile wall, capped at 8 + "more". The full index is a separate action. */
export function ItemGroups({
  items,
  onOpen,
  onAll,
}: {
  items: MemoryItem[];
  onOpen: (id: string) => void;
  onAll: () => void;
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const groups = [
    { key: 'now', title: 'Needs you now', cls: 'mem-sec-now' },
    { key: 'soon', title: 'Coming up', cls: 'mem-sec-soon' },
    { key: 'strong', title: 'Holding strong', cls: 'mem-sec-strong' },
  ] as const;
  // 3 columns × 3 rows: 8 items and one "+N more" tile.
  const LIMIT = 8;
  return (
    <section className="metric span-all mem-items mem-board">
      <div className="mem-board-head">
        <CardHead title={`Your ${items.length} ${items.length === 1 ? 'item' : 'items'}`} info={CARD_INFO['Your items']} />
        <button type="button" className="mem-all" onClick={onAll}>
          All {items.length} →
        </button>
      </div>
      <BadgeLegend />
      {groups.map((g) => {
        const list = items.filter((i) => i.group === g.key);
        if (!list.length && g.key !== 'now') return null;
        const shown = open[g.key] ? list : list.slice(0, Math.min(list.length, LIMIT));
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
                  <button
                    type="button"
                    className="mem-chip mem-more"
                    onClick={() => setOpen((o) => ({ ...o, [g.key]: true }))}
                  >
                    <b>+{list.length - shown.length}</b>
                    <span>more</span>
                  </button>
                )}
              </div>
            ) : (
              <p className="muted mem-none">Nothing needs you right now.</p>
            )}
            {g.key === 'now' && list.length > 0 && (
              <button type="button" className="mem-review" onClick={() => navigate('/practice?start=1')}>
                Review all {list.length} →
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** The Memory page's hero: kept / seen, with the three health bands. */
export function MemoryHealth({
  verdict,
  trend,
}: {
  verdict: VerdictsResponse['memory'];
  trend?: { values: number[]; sentence: string };
}) {
  const h = verdict.health;
  const total = h.strong + h.fading + h.atRisk;
  return (
    <div className="mem-health">
      <div className="mem-health-top">
        <div>
          <span className="mem-health-kicker">Still holding</span>
          <p className="mem-health-num">
            <b>{verdict.kept}</b>
            <span>of {verdict.seen}</span>
          </p>
        </div>
        <p className="mem-health-side">
          {verdict.learnedThisWeek} learned this week
        </p>
      </div>
      <div
        className="mem-health-bar"
        role="img"
        aria-label={`${h.strong} strong, ${h.fading} fading, ${h.atRisk} at risk`}
      >
        {total === 0 ? (
          <i className="mem-health-empty" />
        ) : (
          <>
            <i className="ok" style={{ flex: h.strong || 0.0001 }} />
            <i className="warn" style={{ flex: h.fading || 0.0001 }} />
            <i className="risk" style={{ flex: h.atRisk || 0.0001 }} />
          </>
        )}
      </div>
      <p className="mem-health-legend">
        <span>
          <i className="ok" /> {h.strong} strong
        </span>
        <span>
          <i className="warn" /> {h.fading} fading
        </span>
        <span>
          <i className="risk" /> {h.atRisk} at risk
        </span>
      </p>
      {trend && trend.values.length > 1 && (
        <div className="mem-health-trend">
          <span className="mem-health-kicker">Retention over time</span>
          <InstrumentSpark values={trend.values} />
          {trend.sentence && <p className="mem-health-trend-note">{trend.sentence}</p>}
        </div>
      )}
    </div>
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
              <Icon name={GRADE[s.grade].icon} size={14} strokeWidth={2.2} />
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

export interface MemoryFork {
  /** The next gap if the other outcome had happened. */
  otherDays: number;
  /** "If missed" or "If right". */
  otherLabel: string;
}

/**
 * One item's memory estimate over time, drawn from its own history with the
 * same formula as step 3: solid up to today (each review jumps it back to
 * 100%), dashed from today to its due date and a little beyond, and a faint
 * line for "if you had never reviewed it after the first answer".
 *
 * `fork` adds the path that did not happen (the ghost from the practice
 * feedback). It starts where the real future starts, so the only difference
 * the learner sees is the gap.
 */
export function ItemMemoryGraph({ item, compact = false, fork }: { item: MemoryItem; compact?: boolean; fork?: MemoryFork }) {
  const h = item.history;
  if (!h.length) return null;
  const DAY = 86_400_000;
  const now = Date.now();
  const t0 = new Date(h[0]!.at).getTime();
  const due = item.dueAt ? new Date(item.dueAt).getTime() : null;
  const lastT = Math.max(now, due ?? now);
  const otherT = fork ? now + Math.max(fork.otherDays, 1) * DAY : 0;
  const end = Math.max(lastT + Math.max(2 * DAY, (lastT - t0) * 0.2), t0 + 3 * DAY, otherT + 2 * DAY);
  // L is a side margin inside the drawing, so lines and labels never touch the pop-up's edge.
  const W = 436, H = compact ? 64 : 96, L = 22, T = 20;
  /** Keep a centred label of about `half` px either side inside the plot. */
  const clampX = (v: number, half: number) => Math.min(Math.max(v, L + half), L + W - half);
  const x = (t: number) => L + ((t - t0) / (end - t0)) * W;
  const y = (r: number) => T + (1 - r) * H;
  const r = (since: number, gap: number) => Math.pow(2, -since / DAY / Math.max(gap, 0.5));
  const dt = (end - t0) / 160;
  const seg = (from: number, to: number, gap: number, start: number) => {
    const pts: string[] = [];
    for (let t = from; t < to; t += dt) pts.push(`${x(t).toFixed(1)},${y(r(t - start, gap)).toFixed(1)}`);
    pts.push(`${x(to).toFixed(1)},${y(r(to - start, gap)).toFixed(1)}`);
    return pts;
  };
  /** A branch that starts at a known recall now, then decays with its own gap. */
  const segFrom = (from: number, to: number, gap: number, startRecall: number) => {
    const pts: string[] = [];
    const step = Math.max((to - from) / 60, DAY / 4);
    const at = (t: number) => startRecall * Math.pow(2, -(t - from) / DAY / Math.max(gap, 0.5));
    for (let t = from; t < to; t += step) pts.push(`${x(t).toFixed(1)},${y(at(t)).toFixed(1)}`);
    pts.push(`${x(to).toFixed(1)},${y(at(to)).toFixed(1)}`);
    return pts;
  };
  const past: string[] = [];
  h.forEach((s, k) => {
    const from = new Date(s.at).getTime();
    const to = Math.min(k + 1 < h.length ? new Date(h[k + 1]!.at).getTime() : now, now);
    if (to >= from) past.push(...seg(from, to, s.gapAfterDays, from));
  });
  const last = h[h.length - 1]!;
  const lastAt = new Date(last.at).getTime();
  const future = seg(now, end, last.gapAfterDays, lastAt);
  const never = seg(t0, end, h[0]!.gapAfterDays, t0);
  const nowR = r(now - lastAt, last.gapAfterDays);
  // The ghost only needs to show the fall; stop it once it is flat.
  const forkStop = fork ? Math.min(end, now + Math.max(fork.otherDays * 3, 2) * DAY) : now;
  const forkCurve = fork ? segFrom(now, forkStop, fork.otherDays, nowR) : [];
  const forkCross = fork ? now + Math.max(fork.otherDays, 1) * DAY : null;
  const shortDay = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const name = nameOf(item);
  return (
    <figure className="mem-graph">
      <svg viewBox={`0 0 ${W + 2 * L} ${T + H + 22}`} role="img" aria-label={`Memory estimate${compact ? '' : ` for ${name}`}: ${item.recall}% now${item.dueAt ? `, due ${shortDay(due!)}` : ''}`}>
        <line x1={L} x2={L + W} y1={y(0.5)} y2={y(0.5)} className="mg-half" />
        <text x={L} y={y(0.5) - 4} textAnchor="start" className="mg-half-label">50%: due</text>
        <polyline points={never.join(' ')} className="mg-never" />
        <polyline points={past.join(' ')} className="mg-past" />
        <polyline points={future.join(' ')} className="mg-future" />
        {forkCurve.length > 1 && <polyline points={forkCurve.join(' ')} className="mg-fork" />}
        {fork && forkCross !== null && forkCross <= forkStop && (
          <>
            <circle cx={x(forkCross)} cy={y(0.5)} r={3.5} className="mg-fork-dot" />
            <text x={clampX(x(forkCross), 28)} y={y(0.5) - 8} textAnchor="middle" className="mg-fork-label">
              {fork.otherLabel}
            </text>
          </>
        )}
        {h.map((s, k) => (
          <circle key={k} cx={x(new Date(s.at).getTime())} cy={y(1)} r={3.5} className={s.correct ? 'mg-rev' : 'mg-rev mg-rev-wrong'} />
        ))}
        <circle cx={x(now)} cy={y(nowR)} r={5} className="mg-now" />
        <text x={clampX(x(now), 30)} y={Math.max(y(nowR) - 9, 12)} textAnchor="middle" className="mg-now-label">
          Now {item.recall}%
        </text>
        {due !== null && due > now && due <= end && (
          <>
            <circle cx={x(due)} cy={y(0.5)} r={4.5} className="mg-due" />
            <text x={clampX(x(due), 28)} y={y(0.5) + 16} textAnchor="middle" className="mg-due-label">due {shortDay(due)}</text>
          </>
        )}
        <text x={L} y={T + H + 18} className="mg-axis">{shortDay(t0)}</text>
        <text x={L + W} y={T + H + 18} textAnchor="end" className="mg-axis">{shortDay(end)}</text>
      </svg>
      {!compact && (
        <>
          <figcaption className="mg-legend">
            <span><i className="mg-key mg-key-past" /> your reviews</span>
            <span><i className="mg-key mg-key-future" /> from today</span>
            <span><i className="mg-key mg-key-never" /> with no reviews</span>
          </figcaption>
          <p className="mg-caption">
            {graphCaption(item)}
            {due !== null && due > now && <> It reaches 50% around {shortDay(due)}, when it's due.</>}
            {fork && (
              <>
                {' '}
                {fork.otherLabel === 'If missed'
                  ? 'A miss would have brought it back tomorrow — the grey dashed line.'
                  : `A right answer would have waited ${days(fork.otherDays)} — the grey dashed line.`}
              </>
            )}
          </p>
        </>
      )}
    </figure>
  );
}

/** Caption that matches what last happened to the gap: grew, reset after a miss, or stayed. */
export function graphCaption(item: MemoryItem): string {
  const h = item.history;
  const name = nameOf(item);
  const last = h[h.length - 1];
  if (!last) return '';
  if (!last.correct) return `You missed ${name} last time, so the app brings it back after ${days(last.gapAfterDays)}.`;
  if (h.length === 1) return `You've answered ${name} once. Each right answer from now on makes it fade more slowly.`;
  const prev = h[h.length - 2]!.gapAfterDays;
  if (last.gapAfterDays > prev)
    return `Each right answer makes ${name} fade more slowly: the app now waits ${days(last.gapAfterDays)}, up from ${days(prev)}.`;
  return `The app waits ${days(last.gapAfterDays)} before asking again.`;
}

/** The memory bar with the dashed 50% "due" line, as used in "Because" boxes. */
export function DueBar({ recall, colour }: { recall: number; colour: string }) {
  return (
    <span className="why-bar" aria-hidden="true">
      <i style={{ width: `${recall}%`, background: colour }} />
      <b />
    </span>
  );
}

/** One "Because → So the app" pair. Both sides: a picture or big value, then a caption of a few words. */
export function WhyPair({ because, so, label }: { because: ReactNode; so: ReactNode; label: string }) {
  return (
    <div className="why" role="group" aria-label={label}>
      <div className="why-box" aria-hidden="true">
        <span className="why-cap">Because</span>
        {because}
      </div>
      <span className="why-arrow" aria-hidden="true">→</span>
      <div className="why-box" aria-hidden="true">
        <span className="why-cap">So the app</span>
        {so}
      </div>
    </div>
  );
}

/**
 * Why an item sits in its group, as a picture instead of a sentence. Each
 * badge always uses the same "because" picture (answer dots, the memory bar,
 * or a streak) and the same "so the app" value (a gap, a day, or growing gaps).
 * The sentence stays as the screen-reader label.
 */
export function WhyBlock({ item }: { item: MemoryItem }) {
  const h = item.history;
  const last = h[h.length - 1];
  const since = last ? Math.max(0, Math.floor((Date.now() - new Date(last.at).getTime()) / 86_400_000)) : 0;
  let streak = 0;
  for (let k = h.length - 1; k >= 0 && h[k]!.correct; k--) streak += 1;
  const dots = (steps: typeof h) => (
    <span className="why-dots">
      {steps.map((s, k) => (
        <span key={k} className={`mem-dot ${GRADE[s.grade].cls}`}>
          <Icon name={GRADE[s.grade].icon} size={14} strokeWidth={2.2} />
        </span>
      ))}
    </span>
  );
  const big = (v: ReactNode, cap: string) => (
    <>
      <span className="why-big">{v}</span>
      <span className="why-sm">{cap}</span>
    </>
  );

  if (item.badge === 'missed') {
    const tries = h.slice(-3);
    return (
      <WhyPair
        label={item.why}
        because={<>{dots(tries)}<span className="why-sm">your last {tries.length} tries</span></>}
        so={big(
          <span className="why-inline">
            <Icon name="refresh" size={16} /> {days(item.gapDays)}
          </span>,
          'keeps it close',
        )}
      />
    );
  }
  if (item.badge === 'due') {
    const overdue = item.dueInDays !== null && item.dueInDays < 0 ? -item.dueInDays : 0;
    return (
      <WhyPair
        label={item.why}
        because={<><DueBar recall={item.recall} colour="var(--no)" /><span className="why-sm">{item.recall}% · seen {since === 0 ? 'today' : `${days(since)} ago`}</span></>}
        so={big(
          <span className="why-inline">
            <Icon name="clock" size={16} /> Today
          </span>,
          overdue ? `overdue ${days(overdue)}` : 'before it fades',
        )}
      />
    );
  }
  if (item.badge === 'soon') {
    const inDays = Math.max(1, item.dueInDays ?? 1);
    return (
      <WhyPair
        label={item.why}
        because={<><DueBar recall={item.recall} colour="var(--warn)" /><span className="why-sm">{item.recall}% · fading slowly</span></>}
        so={big(
          <span className="why-inline">
            <Icon name="calendar" size={16} /> {item.dueAt ? weekday(item.dueAt) : '—'}
          </span>,
          `in ${days(inDays)}`,
        )}
      />
    );
  }
  // Strong: the right-in-a-row streak, and the gaps it has earned (last 3 distinct).
  const gaps: number[] = [];
  for (const s of h.slice(h.length - streak)) if (gaps[gaps.length - 1] !== s.gapAfterDays) gaps.push(s.gapAfterDays);
  const shownGaps = gaps.slice(-3);
  return (
    <WhyPair
      label={item.why}
      because={<>{dots(h.slice(-Math.min(Math.max(streak, 1), 3)))}<span className="why-sm">{streak > 1 ? `${streak} right in a row` : 'right last time'}</span></>}
      so={
        <>
          <span className="why-gaps">
            {shownGaps.map((g, k) => (
              <Fragment key={k}>
                {k > 0 && <span className="why-gap-arrow">→</span>}
                <span className="why-gap">{k === shownGaps.length - 1 ? `${g} d` : g}</span>
              </Fragment>
            ))}
          </span>
          <span className="why-sm">{shownGaps.length > 1 ? 'waits longer each time' : `waits ${days(item.gapDays)}`}</span>
        </>
      }
    />
  );
}

/** The latest answer, shown on the item card opened from practice. */
export interface AnswerOutcome {
  actualDays: number;
  otherDays: number;
  otherLabel: string;
  correct: boolean;
}

/** Pop-up for one item: its numbers, history, why it's in its group, and what to do. */
export function ItemSheet({ item, onClose, onExplain, actions = true, outcome }: ItemSheetProps) {
  return (
    <Modal onClose={onClose} labelledBy="mem-sheet-title" className="mem-sheet">
      <ItemSheetBody item={item} onExplain={onExplain} actions={actions} outcome={outcome} />
    </Modal>
  );
}

export interface ItemSheetProps {
  item: MemoryItem;
  onClose: () => void;
  onExplain?: () => void;
  actions?: boolean;
  outcome?: AnswerOutcome;
}

/**
 * The card without its modal, so the Habits day sheet can drill down into an
 * item inside its own sheet instead of stacking a second dialog (two dialogs
 * would double the backdrop and both would close on Escape).
 */
export function ItemSheetBody({
  item,
  onExplain,
  actions = true,
  outcome,
}: Omit<ItemSheetProps, 'onClose'>) {
  const navigate = useNavigate();
  const next =
    item.dueInDays === null ? '—' : item.dueInDays < 0 ? `Overdue ${days(-item.dueInDays)}` : item.dueInDays === 0 ? 'Today' : day(item.dueAt!);
  return (
    <>
      <div className="mem-sheet-head">
        <span id="mem-sheet-title" className="mem-sheet-jp">{nameOf(item)}</span>
        {item.display && <span className="mem-sheet-reading">{item.label}</span>}
        <div className="muted mem-sheet-topic">{item.skillName}</div>
      </div>
      <Badge item={item} />
      {outcome && (
        <div className="adapted-panel mem-outcome">
          <div className={`adapted-card ${outcome.correct ? 'is-ok' : 'is-risk'}`}>
            <span className="adapted-lab">This answer</span>
            <b>{outcome.actualDays <= 1 ? 'Tomorrow' : `In ${days(outcome.actualDays)}`}</b>
          </div>
          <div className="adapted-card ghost">
            <span className="adapted-lab">{outcome.otherLabel}</span>
            <b>{outcome.otherDays <= 1 ? 'Tomorrow' : `In ${days(outcome.otherDays)}`}</b>
          </div>
        </div>
      )}
      <WhyBlock item={item} />
      <div className="mem-stats">
        <div>
          <span className="mem-stat-label">
            <span className="mem-stat-icon"><Icon name="gauge" size={14} /></span>Memory now
          </span>
          <b>{item.recall}%</b>
          <small>estimate</small>
        </div>
        <div>
          <span className="mem-stat-label">
            <span className="mem-stat-icon"><Icon name="calendar" size={14} /></span>Next review
          </span>
          <b>{next}</b>
          <small>every {days(item.gapDays)}</small>
        </div>
        <div>
          <span className="mem-stat-label">
            <span className="mem-stat-icon"><Icon name="check" size={14} /></span>Right
          </span>
          <b>{item.correct} of {item.attempts}</b>
          <small>all your answers</small>
        </div>
        <div>
          <span className="mem-stat-label">
            <span className="mem-stat-icon"><Icon name="stack" size={14} /></span>Answers
          </span>
          <b>{item.attempts}</b>
          <small>{item.attempts === 0 ? 'no answers yet' : 'timed'}</small>
        </div>
      </div>
      <SpeedBlock item={item} />
      <h4 className="mem-sheet-h">Memory over time</h4>
      <ItemMemoryGraph
        item={item}
        fork={outcome ? { otherDays: outcome.otherDays, otherLabel: outcome.otherLabel } : undefined}
      />
      <h4 className="mem-sheet-h">History</h4>
      <HistorySteps item={item} />
      {actions && <div className="mem-sheet-actions">
        <button className="primary" onClick={() => navigate(`/practice?focus=${item.skillId}`)}>
          Practise {item.skillName} →
        </button>
        {onExplain && (
          <button className="link-btn" onClick={onExplain}>
            How is this worked out?
          </button>
        )}
      </div>}
    </>
  );
}

/**
 * The item's reaction times, per answer: the usual, the extremes, and a strip
 * where height is time and colour is the grade. The history already carries
 * every response time; before this it was only a tooltip on a dot.
 */
function SpeedBlock({ item }: { item: MemoryItem }) {
  const steps = item.history;
  const times = steps.map((s) => s.responseTimeMs);
  const hasTimes = times.length > 0;
  const fastest = hasTimes ? Math.min(...times) : null;
  const slowest = hasTimes ? Math.max(...times) : null;
  const max = Math.max(1, slowest ?? 1);
  const colour: Record<AnswerGrade, string> = {
    fast: 'var(--ok)',
    normal: 'var(--primary)',
    slow: 'var(--warn)',
    wrong: 'var(--no)',
  };
  const counts: Record<AnswerGrade, number> = { fast: 0, normal: 0, slow: 0, wrong: 0 };
  for (const s of steps) counts[s.grade] += 1;
  return (
    <section className="mem-speed-card">
      <div className="mem-speed-head">
        <span className="mem-stat-label">
          <span className="mem-stat-icon"><Icon name="stopwatch" size={14} /></span>Speed
        </span>
        {steps.length > 0 && (
          <span className="mem-speed-count">
            {steps.length} {steps.length === 1 ? 'answer' : 'answers'}
          </span>
        )}
      </div>
      {!hasTimes ? (
        <p className="mem-speed-empty">No timed answers yet. Speed appears after your first answer.</p>
      ) : (
        <>
          <div className="mem-speed-row">
            <span className="mem-speed-stat">
              Usual
              <b>{secs(item.medianResponseMs ?? times[times.length - 1]!)}</b>
            </span>
            {times.length > 1 && (
              <span className="mem-speed-stat">
                Fastest<b>{secs(fastest!)}</b>
              </span>
            )}
            {times.length > 1 && (
              <span className="mem-speed-stat">
                Slowest<b>{secs(slowest!)}</b>
              </span>
            )}
          </div>
          {times.length > 1 && (
            <div className="mem-speed-strip" aria-hidden="true">
              {steps.slice(-12).map((s, k) => (
                <span
                  key={`${s.at}-${k}`}
                  className="mem-speed-bar"
                  title={`${GRADE[s.grade].label} · ${secs(s.responseTimeMs)}`}
                  style={{
                    height: `${Math.max(10, Math.round((s.responseTimeMs / max) * 100))}%`,
                    background: colour[s.grade],
                  }}
                />
              ))}
            </div>
          )}
          <p className="muted mem-speed-note">
            {counts.fast} fast · {counts.normal} right · {counts.slow} slow · {counts.wrong} wrong
          </p>
        </>
      )}
    </section>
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

/** One screen of a step-by-step pop-up. `short` names the step on the neighbouring buttons. */
export interface Step {
  title: string;
  short: string;
  body: ReactNode;
}
type EngineStep = Step;

/** The engine's five rules as steps, each worked through with one of your items. */
function buildSteps(data: MemoryPageResponse): EngineStep[] {
  const ex = data.items.find((i) => i.conceptId === data.exampleId) ?? null;
  const last = ex?.history[ex.history.length - 1];
  const { rules, session, timing } = data;
  const sinceDays = last ? (Date.now() - new Date(last.at).getTime()) / 86_400_000 : 0;
  const mix = SHARE_ROWS.filter((r) => session.shares[r.key] > 0);
  return [
    {
      title: 'It grades every answer',
      short: 'Grading',
      body: (
        <>
          <p>Each answer gets a grade from whether you were right and how quickly you answered.</p>
          <p className="engine-badges">
            <span className="mem-badge st-act">
              <Icon name="x" size={12} strokeWidth={2.2} /> wrong
            </span>
            <span className="mem-badge st-watch">
              <Icon name="hourglass" size={12} strokeWidth={2.2} /> right, over {rules.slowMs / 1000} s
            </span>
            <span className="mem-badge st-new">
              <Icon name="check" size={12} strokeWidth={2.2} /> right
            </span>
            <span className="mem-badge st-good">
              <Icon name="bolt" size={12} strokeWidth={2.2} /> right, under {rules.fastMs / 1000} s
            </span>
          </p>
          {ex && last && (
            <p className="engine-ex">
              <b>{nameOf(ex)}</b> on {day(last.at)}: {last.correct ? 'right' : 'wrong'} in {secs(last.responseTimeMs)} →{' '}
              <b>
                <Icon name={GRADE[last.grade].icon} size={12} strokeWidth={2.2} /> {GRADE[last.grade].label}
              </b>
            </p>
          )}
        </>
      ),
    },
    {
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
              {ex.dueAt && <> On {day(ex.dueAt)} a full gap has passed, the estimate reaches 50%, and it becomes due.</>}
            </p>
          )}
          <p className="muted">This is the only step that's an estimate. Here's how it compares with your real answers:</p>
          <EstimateTable timing={timing} />
        </>
      ),
    },
    {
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
      title: 'It checks whether coming back on time works',
      short: 'The check',
      body: (
        <>
          <p>Step 3 says the longer you wait past the due date, the more you forget. Your own reviews show whether that's true for you:</p>
          <div className="engine-check">
            <div>
              <span><Icon name="clock" size={13} /> Came back when due <small>(within a day)</small></span>
              <TenDots correct={timing.onTime.correct} total={timing.onTime.reviews} colour="var(--ok)" />
              <b>{timing.onTime.reviews ? `${timing.onTime.correct} of ${timing.onTime.reviews} right` : 'none yet'}</b>
            </div>
            <div>
              <span><Icon name="hourglass" size={13} /> Came back 2+ days late</span>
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

/** "How it works": sits on the right of the page title and opens the engine walkthrough. */
export function HowItWorksButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="pill-btn pill-btn-label" aria-haspopup="dialog" onClick={onClick}>
      <Icon name="question" size={14} /> How it works
    </button>
  );
}

/**
 * Pop-up that walks through a list of steps: swipe, the arrow keys, the dots
 * or the buttons. Touches that start on a slider (or anything marked
 * `.no-swipe`) are left to that control.
 */
export function StepModal({ steps, start = 0, onClose, className = '' }: { steps: Step[]; start?: number; onClose: () => void; className?: string }) {
  const [i, setI] = useState(Math.min(Math.max(start, 0), steps.length - 1));
  const touchX = useRef<number | null>(null);
  const go = useCallback((d: number) => setI((k) => Math.min(Math.max(k + d, 0), steps.length - 1)), [steps.length]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input')) return;
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);
  const step = steps[i]!;
  const titleId = `step-title-${className || 'engine'}`;
  return (
    <Modal onClose={onClose} labelledBy={titleId} className={`engine-modal ${className}`}>
      <div
        className="engine-stepper"
        onTouchStart={(e) => {
          const fromControl = (e.target as HTMLElement).closest('input, .no-swipe');
          touchX.current = fromControl ? null : e.touches[0]!.clientX;
        }}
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
          <span className="engine-step-icon" aria-hidden="true">
            {String(i + 1).padStart(2, '0')}
          </span>
          <h3 id={titleId}>{step.title}</h3>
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

/** The engine walkthrough ("How it works"). */
export function EngineStepper({ data, start, onClose }: { data: MemoryPageResponse; start: number; onClose: () => void }) {
  const steps = useMemo(() => buildSteps(data), [data]);
  return <StepModal steps={steps} start={start} onClose={onClose} />;
}

type Filter = 'all' | MemoryItem['group'];
type Sort = 'weakest' | 'missed' | 'topic';

const SORTS: Array<[Sort, string]> = [
  ['weakest', 'Weakest'],
  ['missed', 'Most missed'],
  ['topic', 'By topic'],
];
const SORT_HINT: Record<Sort, string> = {
  weakest: 'Lowest memory estimate first',
  missed: 'Most wrong answers first',
  topic: 'Grouped by topic, weakest first within each',
};
const ROW_LIMIT = 10;

/** Every item in one table: Item, Status, Memory, Right. Starts on All, weakest first. */
export function MemoryTable({
  items,
  onOpen,
  headless = false,
}: {
  items: MemoryItem[];
  onOpen: (id: string) => void;
  /** Used inside the "All items" sheet, which supplies its own title. */
  headless?: boolean;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [sortBy, setSortBy] = useState<Sort>('weakest');
  const [showAll, setShowAll] = useState(false);
  const rows = useMemo(() => {
    const list = items.filter((i) => filter === 'all' || i.group === filter);
    return [...list].sort((a, b) => {
      if (sortBy === 'topic') return a.skillName.localeCompare(b.skillName) || a.recall - b.recall;
      if (sortBy === 'missed') return b.attempts - b.correct - (a.attempts - a.correct) || a.recall - b.recall;
      return a.recall - b.recall;
    });
  }, [items, filter, sortBy]);
  const shown = showAll ? rows : rows.slice(0, ROW_LIMIT);
  const count = (f: Filter) => items.filter((i) => f === 'all' || i.group === f).length;
  const FILTERS: Array<[Filter, string]> = (
    [['all', 'All'], ['now', 'Needs you now'], ['soon', 'Coming up'], ['strong', 'Holding strong']] as Array<[Filter, string]>
  ).filter(([f]) => f === 'all' || count(f) > 0);
  return (
    <section className="metric span-all">
      {!headless && <CardHead title="Every item" info={CARD_INFO['Every item']} />}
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
              <tr><th>Item</th><th>Status</th><th>Memory</th><th>Right</th></tr>
            </thead>
            <tbody>
              {shown.map((i, k) => (
                <Fragment key={i.conceptId}>
                  {sortBy === 'topic' && (k === 0 || shown[k - 1]!.skillName !== i.skillName) && (
                    <tr className="mem-table-topic"><td colSpan={4}>{i.skillName}</td></tr>
                  )}
                  <tr onClick={() => onOpen(i.conceptId)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(i.conceptId)}>
                    <td><b>{nameOf(i)}</b> {i.display && <span className="muted">{i.label}</span>}</td>
                    <td><Badge item={i} /></td>
                    <td>{i.recall}%</td>
                    <td>{i.correct}/{i.attempts}</td>
                  </tr>
                </Fragment>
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

/** Step 3: how close the memory estimate was to what actually happened. */
function EstimateTable({ timing }: { timing: Timing }) {
  const row = (label: string, g: Timing['onTime']) =>
    g.reviews ? (
      <tr>
        <td>{label}</td>
        <td>{g.expected}%</td>
        <td>{pct(g)}%</td>
        <td>{g.reviews}</td>
      </tr>
    ) : null;
  if (!timing.onTime.reviews && !timing.late.reviews)
    return <p className="engine-ex">This fills in once items come back for review.</p>;
  return (
    <div className="mem-table-wrap">
      <table className="mem-table">
        <thead><tr><th>Reviews</th><th>App estimated</th><th>You got</th><th>Count</th></tr></thead>
        <tbody>
          {row('Came back when due', timing.onTime)}
          {row('2+ days late', timing.late)}
        </tbody>
      </table>
      <p className="muted engine-note">If "You got" is higher, the estimate is cautious: you remember more than it assumes.</p>
    </div>
  );
}
