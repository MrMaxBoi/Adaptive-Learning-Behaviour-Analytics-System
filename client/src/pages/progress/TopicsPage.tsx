import { useNavigate } from 'react-router-dom';
import { PillarLayout } from '../../components/PillarLayout.js';
import { MasteryOverTime, TopicJourney } from '../../components/metrics.js';
import { PHONE, useMediaQuery } from '../../hooks/useMediaQuery.js';
import { useSummary, useTopics } from './queries.js';

/** Topics pillar: the course map, and how each topic is growing. */
export function TopicsPage() {
  const navigate = useNavigate();
  const phone = useMediaQuery(PHONE);
  const summary = useSummary();
  const topics = useTopics();

  if (topics.isLoading || summary.isLoading) return <p className="muted">Loading…</p>;
  if (!topics.data || !summary.data) return <p className="error">Could not load your topics.</p>;
  const list = topics.data.topics;
  const opened = list.filter((t) => t.uncovered);
  const mastered = list.filter((t) => t.status === 'mastered').length;
  const weakest = opened
    .filter((t) => t.status !== 'mastered')
    .sort((a, b) => (a.masteryPercent ?? 0) - (b.masteryPercent ?? 0))[0];
  const nextLesson = list.find((t) => !t.uncovered && t.hasIntro && !t.recommendedLater);

  return (
    <PillarLayout
      title="Topics"
      lead={`You've opened **${opened.length} of ${list.length}** topics and mastered **${mastered}**.`}
      explain={
        <>
          <p>
            The course has {list.length} topics: hiragana rows first, then N5 vocabulary sets. Each one opens with a
            one-minute lesson, then practice.
          </p>
          <p>
            <strong>Mastery</strong> is how sure the app is that you know a topic as a whole. It grows as you answer its
            questions correctly, especially on different days.
          </p>
        </>
      }
      action={
        weakest ? (
          <>
            <p className="muted">
              <strong>{weakest.name}</strong> needs the most work right now.
            </p>
            <button className="primary" onClick={() => navigate(`/practice?focus=${weakest.skillId}`)}>
              Practise {weakest.name} →
            </button>
          </>
        ) : nextLesson ? (
          <>
            <p className="muted">Everything you've opened is mastered. Time for the next topic.</p>
            <button className="primary" onClick={() => navigate(`/practice?focus=${nextLesson.skillId}`)}>
              Learn {nextLesson.name} →
            </button>
          </>
        ) : undefined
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
        </>
      }
    >
      <TopicJourney topics={list} hint="Tap a topic to see every item in it." />
      <MasteryOverTime data={summary.data.masteryOverTime} height={phone ? 180 : 240} />
    </PillarLayout>
  );
}
