import { useNavigate } from 'react-router-dom';
import { PillarLayout } from '../../components/PillarLayout.js';
import { AccuracyByTopic, HardestItems, OverallAccuracy, ResponseTime } from '../../components/metrics.js';
import { PHONE, useMediaQuery } from '../../hooks/useMediaQuery.js';
import { useItems, useSummary } from './queries.js';

/** Accuracy & speed pillar: how often you're right, how fast, and where you slip. */
export function AccuracyPage() {
  const navigate = useNavigate();
  const phone = useMediaQuery(PHONE);
  const summary = useSummary();
  const items = useItems();

  if (summary.isLoading) return <p className="muted">Loading…</p>;
  if (!summary.data) return <p className="error">Could not load this page.</p>;
  const d = summary.data;
  const all = items.data?.items ?? [];

  // The topic with the lowest share right, among topics with answers.
  const by = new Map<string, { id: string; name: string; n: number; c: number }>();
  for (const i of all) {
    if (!i.attempts) continue;
    const t = by.get(i.skillId) ?? { id: i.skillId, name: i.skillName, n: 0, c: 0 };
    t.n += i.attempts;
    t.c += i.correct;
    by.set(i.skillId, t);
  }
  const worst = [...by.values()].sort((a, b) => a.c / a.n - b.c / b.n)[0];

  return (
    <PillarLayout
      title="Accuracy & speed"
      lead={d.overallAccuracy.sentence}
      explain={
        <>
          <p>
            <strong>Accuracy</strong> is the share of your answers that were right. <strong>Speed</strong> is how long you
            usually take to answer.
          </p>
          <p>
            Read them together. Right and quick means an item is well learned. Right but slow means you're still working
            it out, and it's worth another look.
          </p>
        </>
      }
      action={
        worst ? (
          <>
            <p className="muted">
              You get the most wrong in <strong>{worst.name}</strong>.
            </p>
            <button className="primary" onClick={() => navigate(`/practice?focus=${worst.id}`)}>
              Practise {worst.name} →
            </button>
          </>
        ) : undefined
      }
      how={
        <>
          <p>Daily accuracy is the share of answers you got right on each day you practised, over the last 2 weeks.</p>
          <p>
            Response time is your <strong>typical</strong> answer time each day: the middle value when all your answer
            times are lined up, so one long pause doesn't drag it up.
          </p>
          <p>
            Speed also feeds your reviews: a quick correct answer makes an item's review gaps grow faster than a slow
            one (4 seconds or less counts as quick, over 12 as slow).
          </p>
        </>
      }
    >
      <OverallAccuracy data={d.overallAccuracy} h={d.highlights} height={phone ? 160 : 200} />
      <ResponseTime data={d.responseTime} height={phone ? 160 : 200} />
      <AccuracyByTopic items={all} />
      <HardestItems items={all} />
    </PillarLayout>
  );
}
