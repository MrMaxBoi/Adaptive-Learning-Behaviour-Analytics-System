import type { Verdict } from '@fyp/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { renderBold } from './MetricCard.js';
import { DetailsDrawer, VerdictCard } from './verdict.js';

/**
 * Shared frame for every pillar page, top to bottom:
 *  1. Verdict: status, headline, what it means, one comparison, one action.
 *  2. Main: one or two simple visuals that back the verdict.
 *  3. Details (collapsed): the full charts and tables.
 *  4. How we work this out (collapsed): plain-language method (NFR-07).
 * Pages without a verdict (the topic page) show a lead line and an intro.
 */
export function PillarLayout({
  title,
  titleExtra,
  verdict,
  verdictVisual,
  explain,
  lead,
  action,
  how,
  details,
  showComparison = true,
  verdictLayout = 'stack',
  back = { to: '/', label: 'Dashboard' },
  children,
}: {
  title: string;
  /** A small badge beside the title (the Habits streak, for example). */
  titleExtra?: ReactNode;
  verdict?: Verdict;
  verdictVisual?: ReactNode;
  /** What this pillar measures; shown in the verdict's ⓘ (or as the intro). */
  explain: ReactNode;
  lead?: string;
  action?: ReactNode;
  /** Omit it when the page already has an interactive walkthrough. */
  how?: ReactNode;
  details?: ReactNode;
  showComparison?: boolean;
  /** `split` sets the verdict's visual beside the text on wide screens. */
  verdictLayout?: 'stack' | 'split';
  back?: { to: string; label: string };
  children?: ReactNode;
}) {
  return (
    <div className="dash pillar">
      <Link to={back.to} className="back-link">
        ← {back.label}
      </Link>
      <header className="dash-head">
        <div className="title-line">
          <h1>{title}</h1>
          {titleExtra}
        </div>
        {!verdict && lead && <p className="pillar-lead">{renderBold(lead)}</p>}
      </header>

      {verdict ? (
        <VerdictCard
          verdict={verdict}
          explain={explain}
          showComparison={showComparison}
          layout={verdictLayout}
        >
          {verdictVisual}
        </VerdictCard>
      ) : (
        <section className="metric pillar-intro">
          <div className="pillar-explain">
            <h3>What this means</h3>
            <div className="pillar-explain-body">{explain}</div>
          </div>
          {action && <div className="pillar-action">{action}</div>}
        </section>
      )}

      {children && <section className="pillar-grid">{children}</section>}

      {details && <DetailsDrawer>{details}</DetailsDrawer>}

      {how && (
        <details className="details-drawer pillar-how">
          <summary>How we work this out</summary>
          <div className="pillar-how-body">{how}</div>
        </details>
      )}
    </div>
  );
}
