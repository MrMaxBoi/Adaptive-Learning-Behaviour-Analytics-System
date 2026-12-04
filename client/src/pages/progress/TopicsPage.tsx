import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { InfoButton } from '../../components/MetricCard.js';
import { GROUP_LABEL, MasteryOverTime } from '../../components/metrics.js';
import { TopicBadge } from '../../components/topics.js';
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
            shows: 'How far you are through the course, and what to pick up next.',
            read: (
              <>
                Each badge is one topic. The ring is <strong>mastery</strong>: full means mastered, a dashed edge means
                not opened yet. A red dot means something in it is due.
              </>
            ),
            todo: 'Tap a badge to open its topic, or press the button to practise what is due.',
          }}
        />
      </header>

      <section className="topics-summary" aria-label="Course progress">
        <p className="topics-count">
          <b>{verdict.mastered}</b> of {verdict.total} mastered
        </p>
        <div className="topics-strip" role="img" aria-label={`${verdict.mastered} of ${verdict.total} topics mastered`}>
          {list.map((t) => (
            <i key={t.skillId} className={`${t.status} ${t.uncovered ? '' : 'unopened'}`} title={t.name} />
          ))}
        </div>
      </section>

      <section className="upnext">
        <div className="upnext-label">UP NEXT{next && next.dueCount > 0 ? ` · ${next.dueCount} DUE` : ''}</div>
        <button className="primary" onClick={() => navigate(verdict.action.to)}>
          {verdict.action.label}
        </button>
        {verdict.comparison && <p className="upnext-note">{verdict.comparison}</p>}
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
