import { useNavigate, useParams } from 'react-router-dom';
import { PillarLayout } from '../../components/PillarLayout.js';
import { ItemTable, MasteryOverTime, STATUS_LABEL } from '../../components/metrics.js';
import { MetricCard } from '../../components/MetricCard.js';
import { PHONE, useMediaQuery } from '../../hooks/useMediaQuery.js';
import { useItems, useSummary, useTopics } from './queries.js';

/** One topic in depth: its status, every item it teaches, and how it's growing. */
export function TopicDetailPage() {
  const { skillId = '' } = useParams();
  const navigate = useNavigate();
  const phone = useMediaQuery(PHONE);
  const topics = useTopics();
  const items = useItems();
  const summary = useSummary();

  if (topics.isLoading) return <p className="muted">Loading…</p>;
  const t = topics.data?.topics.find((x) => x.skillId === skillId);
  if (!t) return <p className="error">That topic doesn't exist.</p>;

  const mine = (items.data?.items ?? []).filter((i) => i.skillId === skillId);
  const seen = mine.filter((i) => i.seen);
  const answers = mine.reduce((s, i) => s + i.attempts, 0);
  const right = mine.reduce((s, i) => s + i.correct, 0);
  const atRisk = mine.filter((i) => i.band === 'at_risk').length;
  const status = t.uncovered ? STATUS_LABEL[t.status] : 'Not opened yet';

  let lead: string;
  if (!t.uncovered) lead = `You haven't opened this topic yet. Its lesson takes about a minute.`;
  else if (t.status === 'mastered') lead = `You've mastered **${t.name}**. Reviews will keep it fresh.`;
  else if (atRisk) lead = `**${atRisk}** ${atRisk === 1 ? 'item is' : 'items are'} at risk of being forgotten in ${t.name}.`;
  else lead = `**${t.name}** is ${status.toLowerCase()}, at ${t.masteryPercent ?? 0}% mastery.`;

  return (
    <PillarLayout
      title={t.name}
      lead={lead}
      back={{ to: '/progress/topics', label: 'Topics' }}
      explain={
        <>
          <p>
            This topic has <strong>{mine.length || t.questionCount}</strong> items to learn. You've seen{' '}
            <strong>{seen.length}</strong> of them so far.
          </p>
          {t.recommendedLater && (
            <p>It's marked "Recommended later" because the topics before it aren't mastered yet. You can still practise it.</p>
          )}
        </>
      }
      action={
        <div className="pillar-buttons">
          <button className="primary" onClick={() => navigate(`/practice?focus=${t.skillId}`)}>
            {t.uncovered ? `Practise ${t.name} →` : `Start the lesson →`}
          </button>
          {t.uncovered && t.hasIntro && (
            <button className="ghost" onClick={() => navigate(`/practice?focus=${t.skillId}&lesson=1`)}>
              Replay the lesson
            </button>
          )}
        </div>
      }
      how={
        <>
          <p>
            Mastery for this topic comes from all your answers in it, with each answer moving it up or down. Memory
            strength for each item comes from when you last reviewed it and how long its review gap is.
          </p>
          <p>"Right" counts every time you answered that item, correct out of total.</p>
        </>
      }
    >
      <MetricCard title="Status" sentence={`${status}${t.dueCount ? ` · ${t.dueCount} due for review` : ''}`} className="topic-status-card">
        <div className="stat-row">
          <div className="stat">
            <span className="n">{t.masteryPercent ?? 0}%</span>
            <span className="l">mastery</span>
          </div>
          <div className="stat">
            <span className="n">{answers ? `${Math.round((right / answers) * 100)}%` : '–'}</span>
            <span className="l">answers right</span>
          </div>
          <div className="stat">
            <span className="n">
              {seen.length}/{mine.length || t.questionCount}
            </span>
            <span className="l">items seen</span>
          </div>
        </div>
        <span className="progress-bar" aria-hidden>
          <span style={{ width: `${t.masteryPercent ?? 0}%` }} />
        </span>
      </MetricCard>
      {summary.data && <MasteryOverTime data={summary.data.masteryOverTime} height={phone ? 160 : 200} only={t.skillId} />}
      <MetricCard title="Items in this topic" sentence="Every character or word this topic teaches." className="span-all">
        <ItemTable items={mine} showTopic={false} empty="Loading items…" />
      </MetricCard>
    </PillarLayout>
  );
}
