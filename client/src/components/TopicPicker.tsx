import type { TopicOption } from '@fyp/shared';

/**
 * Topic focus picker. The learner can choose one unit to focus on; the engine
 * still picks which questions within it. "All topics" (null) is the default
 * and recommended smart session. Locked units stay selectable but are marked
 * "Recommended later" so the learner is nudged, not blocked.
 */
const GROUP_LABEL: Record<string, string> = {
  hiragana: 'Hiragana',
  katakana: 'Katakana',
  vocabulary: 'N5 vocabulary',
};

const STATUS_LABEL: Record<TopicOption['status'], string> = {
  not_started: 'Not started',
  weak: 'Needs work',
  developing: 'Developing',
  mastered: 'Mastered',
};

export function TopicPicker({
  topics,
  uncoveredCount,
  selected,
  onSelect,
}: {
  topics: TopicOption[];
  uncoveredCount: number;
  selected: string | null;
  onSelect: (skillId: string | null) => void;
}) {
  const allLocked = uncoveredCount === 0;
  const groups = new Map<string, TopicOption[]>();
  for (const t of topics) {
    const list = groups.get(t.topic) ?? [];
    list.push(t);
    groups.set(t.topic, list);
  }

  return (
    <div className="topic-picker" role="radiogroup" aria-label="Choose what to practise">
      <button
        type="button"
        role="radio"
        aria-checked={selected === null}
        aria-disabled={allLocked}
        disabled={allLocked}
        className={`topic-all ${selected === null ? 'selected' : ''} ${allLocked ? 'locked' : ''}`}
        onClick={() => onSelect(null)}
      >
        <span className="topic-all-title">
          All topics
          <span className="topic-all-count">
            {allLocked ? '🔒 Locked' : `Covers ${uncoveredCount} of ${topics.length}`}
          </span>
        </span>
        <span className="muted">
          {allLocked
            ? 'Open your first topic lesson below to unlock the mixed session.'
            : 'Mixes review, weak spots and new material from the topics you have uncovered. Open more lessons to widen it.'}
        </span>
      </button>

      {[...groups.entries()].map(([topic, list]) => (
        <div key={topic} className="topic-group">
          <h4 className="topic-group-title">{GROUP_LABEL[topic] ?? topic}</h4>
          <div className="topic-grid">
            {list.map((t) => (
              <button
                type="button"
                role="radio"
                aria-checked={selected === t.skillId}
                key={t.skillId}
                className={`topic-chip status-${t.status} ${selected === t.skillId ? 'selected' : ''}`}
                onClick={() => onSelect(t.skillId)}
              >
                <span className="topic-name">{t.name}</span>
                <span className="topic-meta">
                  {t.uncovered ? (
                    <span className={`topic-status status-${t.status}`}>{STATUS_LABEL[t.status]}</span>
                  ) : (
                    <span className="topic-new">✨ New lesson</span>
                  )}
                  {t.dueCount > 0 && <span className="topic-due">{t.dueCount} due</span>}
                </span>
                <span className="topic-bar" aria-hidden="true">
                  <span style={{ width: `${t.masteryPercent ?? 0}%` }} />
                </span>
                {t.recommendedLater && (
                  <span className="topic-later">Recommended later</span>
                )}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
