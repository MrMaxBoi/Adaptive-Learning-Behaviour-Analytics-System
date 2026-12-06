import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { InfoButton } from '../../components/MetricCard.js';
import { STATUS_LABEL } from '../../components/metrics.js';
import { ItemSheet } from '../../components/memory.js';
import { TopicItemLegend, TopicMedal, topicStartLabel } from '../../components/topics.js';
import { DetailSkeleton, TilesSkeleton } from '../../components/ui/Skeletons.js';
import { useActiveSession, useItems, useMemory, useTopics } from './queries.js';

/**
 * One topic, practice-first: the face, the name, one status chip, what you've
 * seen, then the Practise button. Every item is a tile; tapping a seen one
 * opens the same item card as the Memory page.
 */
export function TopicDetailPage() {
  const { skillId = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const topics = useTopics();
  /**
   * The mix preview opens this page from Practice; the map opens it from
   * Topics. Return the learner where they came from, and fall back to the map
   * for a deep link, a pasted URL or a fresh tab (no router state to read).
   */
  const fromPractice = (location.state as { from?: string } | null)?.from === 'practice';
  const back = fromPractice
    ? { to: '/practice', label: 'Practice' }
    : { to: '/progress/topics', label: 'Topics' };
  const items = useItems();
  const memory = useMemory();
  const active = useActiveSession();
  const openSession = active.data?.session ?? null;
  const [openId, setOpenId] = useState<string | null>(null);

  if (topics.isLoading) return <DetailSkeleton />;
  const t = topics.data?.topics.find((x) => x.skillId === skillId);
  if (!t) return <p className="error">That topic doesn't exist.</p>;

  const mine = (items.data?.items ?? []).filter((i) => i.skillId === skillId);
  const total = mine.length || t.questionCount;
  const seen = mine.filter((i) => i.seen).length;
  const isDue = (i: (typeof mine)[number]) => i.seen && i.dueInDays !== null && i.dueInDays <= 0;
  const dueItems = mine.filter(isDue).length;
  const selected = openId ? memory.data?.items.find((i) => i.conceptId === openId) ?? null : null;
  const state = t.uncovered ? STATUS_LABEL[t.status] : 'New lesson';
  // Always say where this topic stands for review: how much is seen, and
  // whether anything is due. This window is reached from the map and from the
  // mixed-session preview, so "what do I need here?" must be answerable.
  const seenLine = items.isLoading
    ? ''
    : seen < total
      ? `${seen} of ${total} seen${dueItems > 0 ? ` · ${dueItems} due` : ''}`
      : dueItems > 0
        ? `All ${total} seen · ${dueItems} due for review`
        : t.uncovered
          ? `All ${total} seen · nothing due`
          : '';

  return (
    <div className="dash pillar topic-page">
      <Link to={back.to} className="back-link">
        ← {back.label}
      </Link>

      <header className="topic-head">
        <div className="topic-head-main">
          <TopicMedal topic={t} size="lg" />
          <div className="topic-head-copy">
            <span className="practice-eyebrow">Topic</span>
            <h1>{t.name}</h1>
            <p className="topic-meta">
              <span className={`topic-status ${t.uncovered ? `status-${t.status}` : 'is-new'}`}>
                <i aria-hidden="true" /> {state}
              </span>
              {t.masteryPercent !== null && (
                <span>
                  <b>{t.masteryPercent}%</b> remembered
                </span>
              )}
              {seenLine && <span>{seenLine}</span>}
            </p>
          </div>
        </div>
        <InfoButton
          icon={<TopicMedal topic={t} size="sm" />}
          title={t.name}
          info={{
            shows: `Your mastery of ${t.name}, item by item.`,
            read: (
              <>
                <p>
                  Each mini ring below is one item&apos;s memory; the big ring is the topic as a whole. Under 50% needs
                  work, from 95% is mastered.
                  {t.recommendedLater &&
                    ' Recommended later means earlier topics aren’t mastered yet. You can still practise it.'}
                </p>
                {mine.length > 0 && <TopicItemLegend items={mine} />}
              </>
            ),
            todo: 'Press Practise. The app chooses the items and the order.',
          }}
        />
      </header>

      <div className="topic-action">
        <button
          className="primary topic-cta"
          onClick={() => navigate(openSession ? '/practice' : `/practice?focus=${t.skillId}&start=1`)}
        >
          {openSession ? 'Resume your session →' : topicStartLabel(t)}
        </button>
      </div>
      {openSession && (
        <p className="topic-session-note">
          You have a session in progress{openSession.focusName ? ` in ${openSession.focusName}` : ''}. Resuming keeps
          your place; starting this topic would replace it.
        </p>
      )}

      <section className="topic-items">
        <header className="topic-items-head">
          <h2>Items</h2>
          <span>
            {total} {total === 1 ? 'item' : 'items'}
          </span>
        </header>
        {items.isLoading ? (
          <TilesSkeleton />
        ) : items.isError ? (
          <p className="error">Could not load the items in this topic.</p>
        ) : (
          <div className="item-tiles">
            {mine.map((i) => {
              const memo = i.seen ? memory.data?.items.find((x) => x.conceptId === i.conceptId) : undefined;
              const due = isDue(i);
              const body = (
                <>
                  <span className="item-tile-top">
                    <b>{i.display ?? i.label}</b>
                    {due && <i className="item-due-dot" aria-hidden="true" />}
                  </span>
                  <small>{i.display && i.display !== i.label ? i.label : i.skillName}</small>
                  <span className={`bar ${i.band ?? ''}`} aria-hidden="true">
                    <i style={{ width: `${i.recall ?? 0}%` }} />
                  </span>
                  <span className="item-tile-stats">
                    <b>{i.seen ? `${i.recall ?? 0}%` : 'New'}</b>
                    {i.seen && <em>recall</em>}
                  </span>
                </>
              );
              return memo ? (
                <button
                  key={i.conceptId}
                  type="button"
                  className={`item-tile ${due ? 'is-due' : ''}`}
                  onClick={() => setOpenId(i.conceptId)}
                  aria-label={`${i.label}: ${i.recall ?? 0}% memory${due ? ', due for review' : ''}`}
                >
                  {body}
                </button>
              ) : (
                <div key={i.conceptId} className={`item-tile ${i.seen ? '' : 'is-new'} ${due ? 'is-due' : ''}`}>
                  {body}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {selected && <ItemSheet item={selected} onClose={() => setOpenId(null)} />}
    </div>
  );
}
