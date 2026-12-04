import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { InfoButton } from '../../components/MetricCard.js';
import { STATUS_LABEL } from '../../components/metrics.js';
import { ItemSheet } from '../../components/memory.js';
import { TopicItemLegend, TopicMedal } from '../../components/topics.js';
import { useItems, useMemory, useTopics } from './queries.js';

/**
 * One topic, practice-first: the face, the name, one status chip, what you've
 * seen, then the Practise button. Every item is a tile; tapping a seen one
 * opens the same item card as the Memory page.
 */
export function TopicDetailPage() {
  const { skillId = '' } = useParams();
  const navigate = useNavigate();
  const topics = useTopics();
  const items = useItems();
  const memory = useMemory();
  const [openId, setOpenId] = useState<string | null>(null);

  if (topics.isLoading) return <p className="muted">Loading…</p>;
  const t = topics.data?.topics.find((x) => x.skillId === skillId);
  if (!t) return <p className="error">That topic doesn't exist.</p>;

  const mine = (items.data?.items ?? []).filter((i) => i.skillId === skillId);
  const total = mine.length || t.questionCount;
  const seen = mine.filter((i) => i.seen).length;
  const selected = openId ? memory.data?.items.find((i) => i.conceptId === openId) ?? null : null;
  const state = t.uncovered ? STATUS_LABEL[t.status] : 'New';
  const seenLine = items.isLoading
    ? ''
    : seen < total || t.dueCount > 0
      ? `${seen} of ${total} seen${t.dueCount > 0 ? ` · ${t.dueCount} due` : ''}`
      : '';

  return (
    <div className="dash pillar topic-page">
      <Link to="/progress/topics" className="back-link">
        ← Topics
      </Link>

      <section className="topic-hero">
        <TopicMedal topic={t} size="lg" />
        <div className="topic-hero-main">
          <h1>{t.name}</h1>
          <div className="topic-hero-chips">
            <span className={`topic-chip status-${t.status}`}>{state}</span>
            {t.masteryPercent !== null && <span className="topic-chip">{t.masteryPercent}%</span>}
          </div>
          {seenLine && <p className="topic-hero-line">{seenLine}</p>}
        </div>
        <InfoButton
          className={`topic-info status-${t.status}`}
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
      </section>

      <div className="topic-actions">
        <button className="primary" onClick={() => navigate(`/practice?focus=${t.skillId}&start=1`)}>
          {t.uncovered ? 'Practise →' : 'Start the lesson →'}
        </button>
      </div>

      <section className="topic-items">
        <div className="ihead">
          <h2>Items</h2>
          <span>{total}</span>
        </div>
        {items.isLoading ? (
          <p className="muted">Loading…</p>
        ) : items.isError ? (
          <p className="error">Could not load the items in this topic.</p>
        ) : (
          <div className="item-tiles">
            {mine.map((i) => {
              const memo = i.seen ? memory.data?.items.find((x) => x.conceptId === i.conceptId) : undefined;
              const body = (
                <>
                  <b>{i.display ?? i.label}</b>
                  <small>{i.display && i.display !== i.label ? i.label : i.skillName}</small>
                  <span className={`bar ${i.band ?? ''}`} aria-hidden="true">
                    <i style={{ width: `${i.recall ?? 0}%` }} />
                  </span>
                </>
              );
              return memo ? (
                <button
                  key={i.conceptId}
                  type="button"
                  className="item-tile"
                  onClick={() => setOpenId(i.conceptId)}
                  aria-label={`${i.label}: ${i.recall ?? 0}% memory`}
                >
                  {body}
                </button>
              ) : (
                <div key={i.conceptId} className={`item-tile ${i.seen ? '' : 'is-new'}`}>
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
