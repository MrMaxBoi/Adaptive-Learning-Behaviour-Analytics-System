import { useNavigate } from 'react-router-dom';
import { PillarLayout } from '../../components/PillarLayout.js';
import { ItemTable, NextUp, Projection, RetentionTrend, RevisionProgress } from '../../components/metrics.js';
import { MetricCard } from '../../components/MetricCard.js';
import { PHONE, useMediaQuery } from '../../hooks/useMediaQuery.js';
import { useItems, useNextUp, useProjection, useSummary } from './queries.js';

/** Memory pillar: what's fading, when it comes back, and every item's strength. */
export function MemoryPage() {
  const navigate = useNavigate();
  const phone = useMediaQuery(PHONE);
  const summary = useSummary();
  const projection = useProjection();
  const items = useItems();
  const nextUp = useNextUp();

  if (summary.isLoading) return <p className="muted">Loading…</p>;
  if (!summary.data) return <p className="error">Could not load your memory page.</p>;
  const d = summary.data;
  const { dueToday, overdue } = d.revisionProgress.data;
  const due = dueToday + overdue;
  const seen = (items.data?.items ?? []).filter((i) => i.recall !== null).sort((a, b) => a.recall! - b.recall!);
  const fading = seen.filter((i) => i.band !== 'strong').length;

  return (
    <PillarLayout
      title="Memory"
      lead={projection.data?.sentence ?? d.revisionProgress.sentence}
      explain={
        <>
          <p>
            Everything you learn starts to fade. <strong>Memory strength</strong> is how likely you are to remember an
            item right now.
          </p>
          <p>
            Reviewing an item just before you'd forget it brings it back to full strength, and it fades more slowly
            after that. That's why the app brings items back on different days.
          </p>
        </>
      }
      action={
        <>
          <p className="muted">
            {due > 0
              ? `${due} ${due === 1 ? 'item is' : 'items are'} due now${fading ? `, and ${fading} ${fading === 1 ? 'is' : 'are'} fading` : ''}.`
              : 'Nothing is due right now.'}
          </p>
          <button className="primary" onClick={() => navigate('/practice')}>
            {due > 0 ? `Review ${due} due ${due === 1 ? 'item' : 'items'} →` : 'Practise anyway →'}
          </button>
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
          <p>The forecast chart applies the same rule to the days ahead, assuming you don't review.</p>
        </>
      }
    >
      {projection.data && <Projection data={projection.data} height={phone ? 200 : 260} phone={phone} />}
      <RevisionProgress data={d.revisionProgress} />
      <RetentionTrend data={d.retentionTrend} height={phone ? 160 : 200} />
      {nextUp.data && <NextUp data={nextUp.data} />}
      <MetricCard
        title="Every item you've seen"
        sentence={seen.length ? `Weakest first. **${seen.length}** items so far.` : 'Items appear here after your first session.'}
        className="span-all"
      >
        {seen.length > 0 && <ItemTable items={seen} />}
      </MetricCard>
    </PillarLayout>
  );
}
