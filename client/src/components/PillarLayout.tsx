import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { renderBold } from './MetricCard.js';

/**
 * Shared frame for a pillar page (Memory, Topics, Accuracy & speed, Habits,
 * and the per-topic page). Same order everywhere, so a learner knows where to
 * look: what this means, one thing to do, the numbers, then how it's worked
 * out (collapsed, plain language: NFR-07).
 */
export function PillarLayout({
  title,
  lead,
  explain,
  action,
  how,
  back = { to: '/', label: 'Dashboard' },
  children,
}: {
  title: string;
  /** One-line headline, with **bold** spans. */
  lead?: string;
  /** "What this means": 1-3 short sentences. */
  explain: ReactNode;
  /** The single next step. */
  action?: ReactNode;
  /** "How we work this out": plain-language method. */
  how: ReactNode;
  back?: { to: string; label: string };
  children: ReactNode;
}) {
  return (
    <div className="dash pillar">
      <Link to={back.to} className="back-link">
        ← {back.label}
      </Link>
      <header className="dash-head">
        <h1>{title}</h1>
        {lead && <p className="pillar-lead">{renderBold(lead)}</p>}
      </header>

      <section className="metric pillar-intro">
        <div className="pillar-explain">
          <h3>What this means</h3>
          <div className="pillar-explain-body">{explain}</div>
        </div>
        {action && <div className="pillar-action">{action}</div>}
      </section>

      <section className="pillar-grid">{children}</section>

      <details className="metric pillar-how">
        <summary>How we work this out</summary>
        <div className="pillar-how-body">{how}</div>
      </details>
    </div>
  );
}
