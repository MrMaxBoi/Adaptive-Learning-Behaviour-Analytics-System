import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { TopicOption } from '@fyp/shared';
import { InfoButton } from '../../components/MetricCard.js';
import { GROUP_LABEL, MasteryOverTime, STATUS_LABEL } from '../../components/metrics.js';
import { TopicBadge, TopicLegend } from '../../components/topics.js';
import { PHONE, useMediaQuery } from '../../hooks/useMediaQuery.js';
import { useSummary, useTopics, useVerdicts } from './queries.js';

const GROUPS = ['hiragana', 'katakana', 'vocabulary'];

/**
 * Topics pillar as a badge wall: one summary number, the next thing to do, and
 * three collapsible groups of topic faces. Every explanation lives behind the
 * "?" and the old course-map paragraph is gone.
 */
export function TopicsPage() {
  const navigate = useNavigate();
  const phone = useMediaQuery(PHONE);
  const verdicts = useVerdicts();
  const summary = useSummary();
  const topics = useTopics();
  const [openGroup, setOpenGroup] = useState<string | null | undefined>(undefined);

  if (verdicts.isLoading || topics.isLoading) return <p className="muted">Loading…</p>;
  if (!verdicts.data || !topics.data) return <p className="error">Could not load your topics.</p>;

  const list = topics.data.topics;
  const verdict = verdicts.data.topics;
  const focusId = verdict.action.to.match(/[?&]focus=([^&]+)/)?.[1];
  const next =
    list.find((t) => t.skillId === focusId) ?? list.find((t) => t.uncovered && t.dueCount > 0) ?? list.find((t) => !t.uncovered);
  const activeGroup = openGroup === undefined ? next?.topic ?? 'hiragana' : openGroup;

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
    <div className="dash pillar topics-page">
      <Link to="/" className="back-link">
        ← Dashboard
      </Link>
      <header className="dash-head dash-head-row">
        <h1>Topics</h1>
        <InfoButton
          title="Topics"
          info={{
            shows: 'How far you are through the course.',
            read: (
              <>
                <p>Each badge is one of your topics.</p>
                <TopicLegend entries={legend} />
              </>
            ),
            todo: 'Tap a badge to open it, or press Practise.',
          }}
        />
      </header>

      <section className="topics-summary" aria-label="Course progress">
        <p className="topics-count">
          <b>{verdict.mastered}</b> of {verdict.total} mastered
        </p>
      </section>

      <section className="upnext">
        <div className="upnext-label">UP NEXT{next && next.dueCount > 0 ? ` · ${next.dueCount} DUE` : ''}</div>
        <button className="primary" onClick={() => navigate(verdict.action.to)}>
          {verdict.action.label}
        </button>
      </section>

      <section className="topic-groups">
        {GROUPS.map((group) => {
          const items = list.filter((t) => t.topic === group);
          if (!items.length) return null;
          const mastered = items.filter((t) => t.status === 'mastered').length;
          const due = items.reduce((n, t) => n + t.dueCount, 0);
          const open = activeGroup === group;
          return (
            <div className="topic-group" key={group}>
              <button
                type="button"
                className="topic-group-head"
                aria-expanded={open}
                aria-controls={`topic-group-${group}`}
                onClick={() => setOpenGroup(open ? null : group)}
              >
                <span className="topic-group-face" aria-hidden="true">
                  {group === 'hiragana' ? 'あ' : group === 'katakana' ? 'ア' : '📚'}
                </span>
                <span className="topic-group-name">{GROUP_LABEL[group] ?? group}</span>
                {due > 0 && <span className="topic-group-due">{due} due</span>}
                <span className="topic-group-count">
                  {mastered}/{items.length}
                </span>
                <span className="topic-group-chev" aria-hidden="true">
                  {open ? '▾' : '▸'}
                </span>
              </button>
              {open && (
                <div className="topic-badges" id={`topic-group-${group}`}>
                  {items.map((t) => (
                    <TopicBadge key={t.skillId} topic={t} onOpen={(x) => navigate(`/progress/topics/${x.skillId}`)} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {summary.data && (
        <details className="details-drawer">
          <summary>Progress over time</summary>
          <MasteryOverTime data={summary.data.masteryOverTime} height={phone ? 180 : 240} />
        </details>
      )}
    </div>
  );
}
