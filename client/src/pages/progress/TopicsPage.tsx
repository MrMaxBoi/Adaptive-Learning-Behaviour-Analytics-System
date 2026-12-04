import { PillarLayout } from '../../components/PillarLayout.js';
import { MasteryOverTime, TopicJourney } from '../../components/metrics.js';
import { TopicStrip } from '../../components/verdict.js';
import { PHONE, useMediaQuery } from '../../hooks/useMediaQuery.js';
import { useSummary, useTopics, useVerdicts } from './queries.js';

/** Topics pillar. Verdict: mastered of opened, with your pace. Main: the course map. */
export function TopicsPage() {
  const phone = useMediaQuery(PHONE);
  const verdicts = useVerdicts();
  const summary = useSummary();
  const topics = useTopics();

  if (verdicts.isLoading || topics.isLoading) return <p className="muted">Loading…</p>;
  if (!verdicts.data || !topics.data) return <p className="error">Could not load your topics.</p>;
  const list = topics.data.topics;

  return (
    <PillarLayout
      title="Topics"
      verdict={verdicts.data.topics}
      verdictVisual={<TopicStrip topics={list} />}
      explain={
        <>
          <p>
            The course has {list.length} topics: hiragana and katakana rows first, then N5 vocabulary sets. Each one opens
            with a one-minute lesson, then practice.
          </p>
          <p>
            <strong>Mastery</strong> is how sure the app is that you know a topic as a whole. The pace estimate assumes you
            keep mastering topics at the rate you have so far.
          </p>
        </>
      }
      how={
        <>
          <p>
            After every answer, mastery moves up if you were right and down if you were wrong. It allows for lucky
            guesses (with 4 options, about 1 in 4 guesses is right) and for the odd slip on something you know.
          </p>
          <p>
            Below <strong>50%</strong> a topic Needs work, and from <strong>95%</strong> it is Mastered. In between it
            is Developing. A topic is marked "Recommended later" until the topics it builds on are mastered, but you
            can still open it.
          </p>
          <p>Pace: topics mastered so far divided by days since your first answer, applied to the topics left in the current group.</p>
        </>
      }
      details={summary.data && <MasteryOverTime data={summary.data.masteryOverTime} height={phone ? 180 : 240} />}
    >
      <TopicJourney topics={list} hint="Tap a topic to see every item in it." />
    </PillarLayout>
  );
}
