import type { Verdict, VerdictStatus, VerdictsResponse } from '@fyp/shared';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { CardHead } from './MetricCard.js';

/**
 * Verdict-first building blocks. Every pillar opens with a VerdictCard:
 * status word, headline, what it means, one comparison, one action. Simple
 * visuals (segment bars, the forgetting timeline) come next; full charts and
 * tables sit in a DetailsDrawer.
 */

export const STATUS_WORD: Record<VerdictStatus, string> = { good: 'Good', watch: 'Watch', act: 'Act', new: 'New' };

export function StatusPill({ status }: { status: VerdictStatus }) {
  return <span className={`status-pill st-${status}`}>{STATUS_WORD[status]}</span>;
}

export function VerdictCard({
  verdict,
  explain,
  showComparison = true,
  layout = 'stack',
  children,
}: {
  verdict: Verdict;
  /** What the pillar measures, shown with the rule behind the status word. */
  explain?: ReactNode;
  /** Hide the comparison line when the page already says the same thing. */
  showComparison?: boolean;
  /** `split` puts the visual beside the text on wide screens (Habits). */
  layout?: 'stack' | 'split';
  /** A small visual between the meaning and the comparison. */
  children?: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <section
      className={`metric verdict-card st-border-${verdict.status}${
        layout === 'split' ? ' verdict-split' : ''
      }`}
      aria-label="Summary"
    >
      <CardHead
        title="In short"
        info={
          <>
            {explain}
            <p>
              <strong>About the {STATUS_WORD[verdict.status]} label.</strong> {verdict.rule}
            </p>
          </>
        }
      />
      <StatusPill status={verdict.status} />
      <p className="verdict-headline">{verdict.headline}</p>
      <p className="verdict-meaning">{verdict.meaning}</p>
      {children && <div className="verdict-visual">{children}</div>}
      {verdict.comparison && showComparison && <p className="verdict-compare">{verdict.comparison}</p>}
      <button className="primary verdict-action" onClick={() => navigate(verdict.action.to)}>
        {verdict.action.label}
      </button>
    </section>
  );
}

/** One block per item, coloured by memory band (Strong, Fading, At risk). */
export function HealthBar({ health }: { health: VerdictsResponse['memory']['health'] }) {
  const total = health.strong + health.fading + health.atRisk;
  if (!total) return null;
  const blocks = [
    ...Array<string>(health.strong).fill('strong'),
    ...Array<string>(health.fading).fill('fading'),
    ...Array<string>(health.atRisk).fill('at_risk'),
  ];
  return (
    <div>
      <div
        className={`segbar ${total > 40 ? 'dense' : ''}`}
        role="img"
        aria-label={`${health.strong} strong, ${health.fading} fading, ${health.atRisk} at risk`}
      >
        {blocks.map((b, i) => (
          <span key={i} className={`seg seg-${b}`} />
        ))}
      </div>
      <p className="segbar-legend muted">
        <span className="chip-dot seg-strong" /> {health.strong} strong
        <span className="chip-dot seg-fading" /> {health.fading} fading
        <span className="chip-dot seg-at_risk" /> {health.atRisk} at risk
      </p>
    </div>
  );
}

/** Three rows: slipping now, within a week, safe for 2+ weeks. */
export function ForgettingTimeline({ timeline }: { timeline: VerdictsResponse['memory']['timeline'] }) {
  const navigate = useNavigate();
  const rows: Array<{ key: string; tag: string; cls: VerdictStatus; items: typeof timeline.now; review: boolean }> = [
    { key: 'now', tag: 'Slipping now', cls: 'act', items: timeline.now, review: true },
    { key: 'week', tag: 'Within a week', cls: 'watch', items: timeline.week, review: true },
    { key: 'safe', tag: 'Safe for a week+', cls: 'good', items: timeline.safe, review: false },
  ];
  // A focused session on the topic that owns most items in the row.
  const topicOf = (items: typeof timeline.now) => {
    const n = new Map<string, number>();
    for (const i of items) n.set(i.skillId, (n.get(i.skillId) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  return (
    <ul className="timeline">
      {rows.map((r) => (
        <li key={r.key} className={r.items.length ? '' : 'empty'}>
          <span className={`status-pill st-${r.cls}`}>{r.tag}</span>
          <span className="timeline-items">
            {r.items.length
              ? r.items.slice(0, 12).map((i) => (
                  <span key={i.conceptId} className="tl-item" title={i.days ? `Fades in about ${i.days} days` : undefined}>
                    {i.label}
                    {r.key === 'week' && i.days !== null && <span className="muted"> {i.days}d</span>}
                  </span>
                ))
              : <span className="muted">None</span>}
            {r.items.length > 12 && <span className="muted"> +{r.items.length - 12} more</span>}
          </span>
          {r.review && r.items.length > 0 ? (
            <button
              className="link-btn"
              onClick={() => {
                const t = r.key === 'now' ? undefined : topicOf(r.items);
                navigate(t ? `/practice?focus=${t}` : '/practice');
              }}
            >
              Review →
            </button>
          ) : (
            <span />
          )}
        </li>
      ))}
    </ul>
  );
}

/** Collapsed section at the bottom of a pillar page: full charts and tables. */
export function DetailsDrawer({ children, label = 'Show details' }: { children: ReactNode; label?: string }) {
  return (
    <details className="details-drawer">
      <summary>{label}</summary>
      <div className="pillar-grid details-body">{children}</div>
    </details>
  );
}

/** One segment per topic, coloured by status; dashed when not opened. */
export function TopicStrip({ topics }: { topics: import('@fyp/shared').TopicOption[] }) {
  return (
    <div
      className="topic-strip"
      role="img"
      aria-label={`${topics.filter((t) => t.status === 'mastered').length} of ${topics.length} topics mastered`}
    >
      {topics.map((t) => (
        <span key={t.skillId} className={`seg status-${t.status} ${t.uncovered ? '' : 'unopened'}`} title={t.name} />
      ))}
    </div>
  );
}
