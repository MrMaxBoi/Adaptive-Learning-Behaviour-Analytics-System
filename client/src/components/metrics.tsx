import type { DashboardSummaryResponse, TopicOption } from '@fyp/shared';
import { MetricCard } from './MetricCard.js';

/**
 * The small shared vocabulary still used by the pillar pages: status and group
 * labels, and the session history on Habits. The old dashboard chart cards
 * were removed with the dashboard itself.
 */

export const STATUS_LABEL: Record<TopicOption['status'], string> = {
  not_started: 'Not started',
  weak: 'Needs work',
  developing: 'Developing',
  mastered: 'Mastered',
};

export const GROUP_LABEL: Record<string, string> = {
  hiragana: 'Hiragana',
  katakana: 'Katakana',
  vocabulary: 'N5 vocabulary',
};

export function LearningHistory({
  data,
  topics,
  limit = 8,
}: {
  data: DashboardSummaryResponse['learningHistory'];
  topics: TopicOption[] | undefined;
  limit?: number;
}) {
  const name = new Map((topics ?? []).map((t) => [t.skillId, t.name]));
  const focused = data.data.filter((s) => s.focusSkillId).length;
  const mixed = data.data.length - focused;
  return (
    <MetricCard title="Sessions" sentence={data.sentence} className="sessions-card">
      {data.data.length > 0 && (
        <>
          <div className="mix-bar" role="img" aria-label={`${focused} focused, ${mixed} mixed sessions`}>
            <span className="mix-focused" style={{ flex: focused || 0.0001 }} />
            <span className="mix-mixed" style={{ flex: mixed || 0.0001 }} />
          </div>
          <p className="mix-legend muted">
            <span className="chip-dot mix-focused" /> {focused} on one topic
            <span className="chip-dot mix-mixed" /> {mixed} mixed
          </p>
          <ul className="history-list">
            {data.data.slice(0, limit).map((s) => (
              <li key={s.sessionId}>
                <span className="h-date">
                  {new Date(s.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </span>
                <span className="h-what">
                  {s.focusSkillId
                    ? name.get(s.focusSkillId) ?? s.focusSkillId
                    : s.strategy === 'static'
                      ? 'Baseline set'
                      : s.strategy === 'redo'
                        ? 'Redo'
                        : 'Mixed'}
                </span>
                <span className="h-n">{s.answered} Q</span>
                <span className="h-acc">{s.accuracy}%</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </MetricCard>
  );
}
