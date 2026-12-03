import { PillarLayout } from '../../components/PillarLayout.js';
import { ItemTable, Projection, RetentionTrend, RevisionProgress } from '../../components/metrics.js';
import { CardHead, MetricCard } from '../../components/MetricCard.js';
import { ForgettingTimeline, HealthBar } from '../../components/verdict.js';
import { PHONE, useMediaQuery } from '../../hooks/useMediaQuery.js';
import { useItems, useProjection, useSummary, useVerdicts } from './queries.js';

/**
 * Memory pillar. Verdict: how many items you're holding, vs studying once.
 * Main: the forgetting timeline and new items this week. Details: forecast
 * chart, revision counts, memory strength line, every item.
 */
export function MemoryPage() {
  const phone = useMediaQuery(PHONE);
  const verdicts = useVerdicts();
  const summary = useSummary();
  const projection = useProjection();
  const items = useItems();

  if (verdicts.isLoading) return <p className="muted">Loading…</p>;
  if (!verdicts.data) return <p className="error">Could not load your memory page.</p>;
  const v = verdicts.data.memory;
  const seen = (items.data?.items ?? []).filter((i) => i.recall !== null).sort((a, b) => a.recall! - b.recall!);
  const diff = v.learnedThisWeek - v.learnedLastWeek;

  return (
    <PillarLayout
      title="Memory"
      verdict={v}
      verdictVisual={<HealthBar health={v.health} />}
      explain={
        <>
          <p>
            Everything you learn starts to fade. <strong>Holding</strong> an item means you'd still more likely than not
            remember it today (Strong or Fading).
          </p>
          <p>
            The "studied once" figure applies the same memory rule as if you'd studied each item a single time on the day
            you first met it, the way you might read a textbook page once. It's an estimate, not a test result.
          </p>
        </>
      }
      how={
        <>
          <p>
            Each item has a <strong>review gap</strong>: how long it should stay with you. A correct answer makes the gap
            longer (1 day, then about 6 days, then longer each time). A wrong answer starts it again at 1 day.
          </p>
          <p>
            Memory strength halves each time one gap passes without a review. At <strong>80%</strong> or more an item is
            Strong, from 50% it is Fading, and below <strong>50%</strong> it is At risk and likely forgotten. Items come
            back in your sessions once their review is due, weakest first.
          </p>
          <p>
            "Studied once" uses a 1-day gap from the first time you saw each item and no reviews after that, which is
            what the same rule gives for a single study session.
          </p>
        </>
      }
      details={
        <>
          {projection.data && <Projection data={projection.data} height={phone ? 200 : 260} phone={phone} />}
          {summary.data && <RevisionProgress data={summary.data.revisionProgress} />}
          {summary.data && <RetentionTrend data={summary.data.retentionTrend} height={phone ? 160 : 200} />}
          <MetricCard
            title="Every item you've seen"
            sentence={seen.length ? `Weakest first. **${seen.length}** items so far.` : 'Items appear here after your first session.'}
            className="span-all"
          >
            {seen.length > 0 && <ItemTable items={seen} />}
          </MetricCard>
        </>
      }
    >
      {v.seen > 0 && (
        <section className="metric timeline-card span-all">
          <CardHead
            title="Forgetting timeline"
            info={
              <p>
                When each item is likely to drop below 50% (likely forgotten) if you don't review it. Review the top row
                first; the middle row can wait a few days.
              </p>
            }
          />
          <ForgettingTimeline timeline={v.timeline} />
        </section>
      )}
      <section className="metric">
        <CardHead
          title="New this week"
          info={<p>Items you met for the first time in the last 7 days, compared with the 7 days before.</p>}
        />
        <p className="big-row">
          <span className="big-number">{v.learnedThisWeek}</span>
          <span className="muted">new {v.learnedThisWeek === 1 ? 'item' : 'items'}</span>
        </p>
        {(v.learnedThisWeek > 0 || v.learnedLastWeek > 0) && (
          <span className={`delta ${diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat'}`}>
            {diff === 0 ? 'Same as last week' : `${diff > 0 ? '▲' : '▼'} ${Math.abs(diff)} vs last week`}
          </span>
        )}
      </section>
    </PillarLayout>
  );
}
