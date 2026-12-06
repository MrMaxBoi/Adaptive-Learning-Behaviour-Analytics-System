import { useNavigate } from 'react-router-dom';
import type { TopicOption, VerdictsResponse } from '@fyp/shared';
import { PillarLayout } from '../../components/PillarLayout.js';
import { PillarSkeleton } from '../../components/ui/Skeletons.js';
import { GROUP_LABEL, STATUS_LABEL } from '../../components/metrics.js';
import { TopicBadge, TopicLegend } from '../../components/topics.js';
import { useTopics, useVerdicts } from './queries.js';

const GROUPS = ['hiragana', 'katakana', 'vocabulary'];

/**
 * Topics pillar: the course map as one badge wall.
 *  - Verdict and a 27-cell progress grid at the top.
 *  - Three groups, always visible, each with its own mastery count.
 *  - A badge opens the shared topic detail.
 */
export function TopicsPage() {
  const navigate = useNavigate();
  const verdicts = useVerdicts();
  const topics = useTopics();

  if (verdicts.isLoading || topics.isLoading) return <PillarSkeleton />;
  if (!verdicts.data || !topics.data) return <p className="error">Could not load your topics.</p>;

  const list = topics.data.topics;
  const verdict = verdicts.data.topics;

  // Four real badges from this learner's wall, used as the "?" legend.
  const legend: Array<{ topic: TopicOption; caption: string }> = [];
  const mastered =
    list.find((t) => t.status === 'mastered' && t.dueCount === 0) ?? list.find((t) => t.status === 'mastered');
  if (mastered) legend.push({ topic: mastered, caption: 'Mastered' });
  const weak = list.find((t) => t.status === 'weak') ?? list.find((t) => t.status === 'developing');
  if (weak && !legend.some((e) => e.topic.skillId === weak.skillId)) {
    legend.push({ topic: weak, caption: STATUS_LABEL[weak.status] });
  }
  const fresh = list.find((t) => !t.uncovered);
  if (fresh && !legend.some((e) => e.topic.skillId === fresh.skillId)) {
    legend.push({ topic: fresh, caption: 'Not opened' });
  }
  const due = list.find((t) => t.uncovered && t.dueCount > 0 && !legend.some((e) => e.topic.skillId === t.skillId));
  if (due) legend.push({ topic: due, caption: `${due.dueCount} due` });

  return (
    <PillarLayout
      title="Topics"
      verdict={verdict}
      verdictVisual={<TopicsProgress verdict={verdict} />}
      explain={
        <>
          <p>
            Each badge is one topic. The ring shows how well it is sticking; a dot means it has
            reviews due.
          </p>
          <TopicLegend entries={legend} />
        </>
      }
      how={
        <>
          <p>
            Topics are grouped by script and level. <strong>Mastered</strong> means the topic's
            answers and reviews are holding; <strong>opened</strong> means you have started it;
            the rest are still ahead.
          </p>
          <p>
            A due dot means one or more items in that topic are ready for review today. Tap any
            badge to open its number, history and Practise button.
          </p>
        </>
      }
    >
      <section className="topic-groups span-all" aria-label="All topics">
        {GROUPS.map((group) => {
          const items = list.filter((t) => t.topic === group);
          if (!items.length) return null;
          const masteredCount = items.filter((t) => t.status === 'mastered').length;
          const dueCount = items.reduce((n, t) => n + t.dueCount, 0);
          return (
            <div className="topic-group" key={group}>
              <div className="topic-group-head">
                <span className="topic-group-face" aria-hidden="true">
                  {group === 'hiragana' ? 'あ' : group === 'katakana' ? 'ア' : '語'}
                </span>
                <span className="topic-group-name">{GROUP_LABEL[group] ?? group}</span>
                {dueCount > 0 && <span className="topic-group-due">{dueCount} due</span>}
                <span className="topic-group-count">
                  {masteredCount}/{items.length}
                </span>
              </div>
              <div className="topic-badges" id={`topic-group-${group}`}>
                {items.map((t) => (
                  <TopicBadge
                    key={t.skillId}
                    topic={t}
                    onOpen={(x) => navigate(`/progress/topics/${x.skillId}`)}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </section>
    </PillarLayout>
  );
}

/** The course map in one glance: mastered / total, plus one cell per topic. */
function TopicsProgress({ verdict }: { verdict: VerdictsResponse['topics'] }) {
  const { mastered, opened, total } = verdict;
  return (
    <div className="topics-hero">
      <div className="topics-hero-num">
        <b>{mastered}</b>
        <span>of {total} mastered</span>
      </div>
      <div className="topics-hero-meta">
        <span>{opened} opened</span>
        <span>{Math.max(0, total - opened)} ahead</span>
      </div>
      <div
        className="topics-hero-grid"
        role="img"
        aria-label={`${mastered} mastered, ${Math.max(0, opened - mastered)} opened, ${Math.max(
          0,
          total - opened,
        )} not opened`}
      >
        {Array.from({ length: total }, (_, i) => (
          <i key={i} className={i < mastered ? 'm' : i < opened ? 'o' : ''} />
        ))}
      </div>
    </div>
  );
}
