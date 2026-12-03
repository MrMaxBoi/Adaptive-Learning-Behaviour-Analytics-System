import type { AnswerGrade, MemoryBadge, MemoryItem, MemoryPageResponse, Stage } from '@fyp/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CardHead } from './MetricCard.js';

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
      <CardHead
        title={`Your ${items.length} ${items.length === 1 ? 'item' : 'items'}`}
        info={
          <>
            <p>Every character and word you've practised, sorted by what it needs from you.</p>
            <p>
              <strong>Needs you now</strong>: due today, overdue, or missed in 2 of your last 3 tries.{' '}
              <strong>Coming up</strong>: due within a week. <strong>Holding strong</strong>: not due for over a week.
            </p>
            <p>
              The bar is the app's <strong>memory estimate</strong>: how likely you are to still know the item right now. It
              is worked out from when you last saw it (see "How the app decides" below). Tap any item to see its full history.
            </p>
          </>
        }
      />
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
export function ItemSheet({ item, onClose }: { item: MemoryItem; onClose: () => void }) {
  const navigate = useNavigate();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const last = item.history[item.history.length - 1];
  const next =
    item.dueInDays === null ? '—' : item.dueInDays < 0 ? `Overdue ${days(-item.dueInDays)}` : item.dueInDays === 0 ? 'Today' : day(item.dueAt!);
  return (
    <div className="mem-sheet-backdrop" onClick={onClose}>
      <div className="mem-sheet" role="dialog" aria-modal="true" aria-labelledby="mem-sheet-title" onClick={(e) => e.stopPropagation()}>
        <div className="mem-sheet-head">
          <div>
            <span id="mem-sheet-title" className="mem-sheet-jp">{nameOf(item)}</span>
            {item.display && <span className="mem-sheet-reading">{item.label}</span>}
            <div className="muted mem-sheet-topic">{item.skillName}</div>
          </div>
          <button ref={closeRef} type="button" className="info-btn open" aria-label="Close" onClick={onClose}>
            ×
          </button>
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
          <button
            className="link-btn"
            onClick={() => {
              onClose();
              document.getElementById('how-engine')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          >
            How is this worked out? ↓
          </button>
        </div>
      </div>
    </div>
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

/** "How the app decides what you see": the engine's five rules, with one of your items worked through. */
export function EngineSteps({ data, onOpen }: { data: MemoryPageResponse; onOpen: (id: string) => void }) {
  const ex = data.items.find((i) => i.conceptId === data.exampleId) ?? null;
  const last = ex?.history[ex.history.length - 1];
  const { rules, session, timing } = data;
  const sinceDays = last ? (Date.now() - new Date(last.at).getTime()) / 86_400_000 : 0;
  const pct = (x: { correct: number; reviews: number }) => (x.reviews ? Math.round((x.correct / x.reviews) * 100) : 0);

  return (
    <section className="metric span-all engine" id="how-engine">
      <CardHead
        title="How the app decides what you see"
        info={
          <p>
            These are the actual rules the app runs after every answer, in order. The examples use your own item
            {ex ? ` ${nameOf(ex)}` : ''} so you can check each step yourself. Only step 3 is an estimate; everything else is
            counted from what you did.
          </p>
        }
      />
      {ex && (
        <p className="engine-lead">
          Example item:{' '}
          <button type="button" className="tl-item" onClick={() => onOpen(ex.conceptId)}>
            {nameOf(ex)} {ex.display && <span className="muted">{ex.label}</span>}
          </button>
        </p>
      )}
      <ol className="engine-steps">
        <li>
          <h4>It grades every answer</h4>
          <p>Each answer gets a grade from whether you were right and how quickly you answered.</p>
          <p className="engine-badges">
            <span className="mem-badge st-act">✖ wrong</span>
            <span className="mem-badge st-watch">🐢 right, over {rules.slowMs / 1000} s</span>
            <span className="mem-badge st-new">✓ right</span>
            <span className="mem-badge st-good">⚡ right, under {rules.fastMs / 1000} s</span>
          </p>
          {ex && last && (
            <p className="engine-ex">
              {nameOf(ex)} on {day(last.at)}: {last.correct ? 'right' : 'wrong'} in {secs(last.responseTimeMs)} →{' '}
              <b>{GRADE[last.grade].icon} {GRADE[last.grade].label}</b>
            </p>
          )}
        </li>
        <li>
          <h4>It picks the next gap</h4>
          <p>
            A wrong answer resets the gap to 1 day. Right answers in a row make it longer: 1 day, then 6 days, then the last
            gap × your <b>ease</b> for that item. Ease starts at {rules.initialEase}. A wrong or slow answer lowers it (never
            below {rules.minEase}); a fast one raises it.
          </p>
          <code className="engine-formula">next gap = last gap × ease</code>
          {ex && <p className="engine-ex">{gapExample(ex)}</p>}
        </li>
        <li>
          <h4>It estimates how much you still remember</h4>
          <p>Memory fades every day you don't see an item. Each time one full gap passes, the estimate halves.</p>
          <code className="engine-formula">memory = ½ ^ (days since last seen ÷ gap)</code>
          {ex && last && (
            <p className="engine-ex">
              {nameOf(ex)}: {sinceDays.toFixed(1)} days into a {days(ex.gapDays)} gap → ½^({sinceDays.toFixed(1)} ÷ {ex.gapDays}) ≈{' '}
              <b>{ex.recall}%</b>.
              {ex.dueAt && <> On {day(ex.dueAt)} a full gap has passed, the estimate reaches 50%, and it becomes ⏰ due.</>}
            </p>
          )}
        </li>
        <li>
          <h4>It builds your next session from that</h4>
          <p>
            You're at <b>{STAGE_NAME[session.stage]}</b>, so your next {session.size} questions come from:
          </p>
          <div className="engine-mix" role="img" aria-label={SHARE_ROWS.map((r) => `${Math.round(session.shares[r.key] * 100)}% ${r.label}`).join(', ')}>
            {SHARE_ROWS.filter((r) => session.shares[r.key] > 0).map((r) => (
              <span key={r.key} style={{ flexGrow: session.shares[r.key], background: r.colour }}>
                {Math.round(session.shares[r.key] * 100)}% {r.label}
              </span>
            ))}
          </div>
          <p className="engine-ex">
            Due now: {session.dueNow.length ? session.dueNow.join(', ') : 'nothing'} (lowest memory first)
            {session.weakTopics.length > 0 && <> · Weak topics: {session.weakTopics.join(', ')}</>}
          </p>
        </li>
        <li>
          <h4>It checks whether coming back on time works</h4>
          <p>
            Step 3 says the longer you wait past the due date, the more you forget. Your own reviews show whether that's
            true for you:
          </p>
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
          <p className={`engine-ex engine-verdict v-${timing.status}`}>
            {timing.status === 'working' &&
              <>Waiting too long cost you answers ({pct(timing.onTime)}% right on time vs {pct(timing.late)}% late), just as step 3 says. That's why the app asks you to come back when items are due.</>}
            {timing.status === 'unclear' &&
              <>No clear difference yet ({pct(timing.onTime)}% vs {pct(timing.late)}%). This can change as you do more reviews.</>}
            {timing.status === 'too_early' &&
              (timing.late.reviews === 0 && timing.onTime.reviews > 0
                ? <>You've never come back late, so there's nothing to compare yet.</>
                : <>Too early to tell: this needs at least {timing.minReviews} reviews in each row.</>)}
          </p>
        </li>
      </ol>
    </section>
  );
}

type Filter = 'all' | MemoryItem['group'];

/** Details: every item in a sortable table. Rows open the pop-up. */
export function MemoryTable({ items, onOpen }: { items: MemoryItem[]; onOpen: (id: string) => void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [sortBy, setSortBy] = useState<'recall' | 'next' | 'right'>('recall');
  const rows = useMemo(() => {
    const list = items.filter((i) => filter === 'all' || i.group === filter);
    const key = (i: MemoryItem) =>
      sortBy === 'recall' ? i.recall : sortBy === 'next' ? (i.dueInDays ?? 999) : i.attempts ? i.correct / i.attempts : 0;
    return [...list].sort((a, b) => key(a) - key(b));
  }, [items, filter, sortBy]);
  const FILTERS: Array<[Filter, string]> = [['all', 'All'], ['now', 'Needs you now'], ['soon', 'Coming up'], ['strong', 'Holding strong']];
  return (
    <section className="metric span-all">
      <CardHead
        title="Every item"
        info={<p>Gap is how long the app waits before asking again. Ease is how fast that gap grows for this item (step 2 above).</p>}
      />
      <div className="chip-row mem-filters" role="group" aria-label="Filter items">
        {FILTERS.map(([f, label]) => (
          <button key={f} type="button" className={filter === f ? 'chip selected' : 'chip'} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {label}
          </button>
        ))}
        <label className="muted mem-sort">
          Sort by{' '}
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}>
            <option value="recall">memory, lowest first</option>
            <option value="next">next review, soonest first</option>
            <option value="right">right answers, lowest first</option>
          </select>
        </label>
      </div>
      <div className="mem-table-wrap">
        <table className="mem-table">
          <thead>
            <tr><th>Item</th><th>Status</th><th>Memory</th><th>Gap</th><th>Next</th><th>Right</th><th>Ease</th></tr>
          </thead>
          <tbody>
            {rows.map((i) => (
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
    </section>
  );
}

/** Details: how close the memory estimate was to what actually happened. */
export function EstimateCheck({ timing }: { timing: MemoryPageResponse['timing'] }) {
  const row = (label: string, g: MemoryPageResponse['timing']['onTime']) =>
    g.reviews ? (
      <tr>
        <td>{label}</td>
        <td>{g.expected}%</td>
        <td>{Math.round((g.correct / g.reviews) * 100)}%</td>
        <td>{g.reviews}</td>
      </tr>
    ) : null;
  return (
    <section className="metric">
      <CardHead
        title="Estimate vs what happened"
        info={
          <p>
            The memory estimate (step 3) just before each review, compared with how often you actually got those reviews
            right. If "you got" is higher than "app estimated", the estimate is cautious: you remember more than it assumes.
          </p>
        }
      />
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
