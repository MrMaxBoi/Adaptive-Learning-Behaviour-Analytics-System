import { PillarLayout } from '../../components/PillarLayout.js';
import { AccuracyByTopic, HardestItems, OverallAccuracy, ResponseTime } from '../../components/metrics.js';
import { PHONE, useMediaQuery } from '../../hooks/useMediaQuery.js';
import { useItems, useSummary, useVerdicts } from './queries.js';

/** Accuracy & speed pillar. Verdict: the weakest topic. Main: right % per topic and hardest items. */
export function AccuracyPage() {
  const phone = useMediaQuery(PHONE);
  const verdicts = useVerdicts();
  const summary = useSummary();
  const items = useItems();

  if (verdicts.isLoading) return <p className="muted">Loading…</p>;
  if (!verdicts.data) return <p className="error">Could not load this page.</p>;
  const all = items.data?.items ?? [];
  const d = summary.data;

  return (
    <PillarLayout
      title="Accuracy & speed"
      verdict={verdicts.data.accuracy}
      explain={
        <>
          <p>
            <strong>Accuracy</strong> is the share of your answers that were right. <strong>Speed</strong> is how long you
            usually take to answer.
          </p>
          <p>
            Read them together. Right and quick means an item is well learned. Right but slow means you're still working it
            out. A dip right after starting a new topic is normal.
          </p>
        </>
      }
      how={
        <>
          <p>Daily accuracy is the share of answers you got right on each day you practised, over the last 2 weeks.</p>
          <p>
            Response time is your <strong>typical</strong> answer time each day: the middle value when all your answer
            times are lined up, so one long pause doesn't drag it up.
          </p>
          <p>
            Speed also feeds your reviews: a quick correct answer makes an item's review gaps grow faster than a slow one
            (4 seconds or less counts as quick, over 12 as slow).
          </p>
        </>
      }
      details={
        d && (
          <>
            <OverallAccuracy data={d.overallAccuracy} h={d.highlights} height={phone ? 160 : 200} />
            <ResponseTime data={d.responseTime} height={phone ? 160 : 200} />
          </>
        )
      }
    >
      <AccuracyByTopic items={all} />
      <HardestItems items={all} />
    </PillarLayout>
  );
}
