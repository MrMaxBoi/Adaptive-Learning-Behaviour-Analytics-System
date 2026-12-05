import type { CSSProperties } from 'react';
import type { ItemDetail, TopicOption } from '@fyp/shared';

/**
 * Topic faces and badges. A kana row shows its first kana (あ, か, カ …); a
 * word set shows one emoji (family, food, time …). The ring around the face is
 * mastery, coloured by status, so a topic is recognisable before it is read.
 */

const KANA_FACE: Record<string, string> = {
  'hira-vowels': 'あ',
  'hira-k': 'か',
  'hira-s': 'さ',
  'hira-t': 'た',
  'hira-n': 'な',
  'hira-h': 'は',
  'hira-m': 'ま',
  'hira-y': 'や',
  'hira-r': 'ら',
  'hira-w': 'わ',
  'kata-vowels': 'ア',
  'kata-k': 'カ',
  'kata-s': 'サ',
  'kata-t': 'タ',
  'kata-n': 'ナ',
  'kata-h': 'ハ',
  'kata-m': 'マ',
  'kata-y': 'ヤ',
  'kata-r': 'ラ',
  'kata-w': 'ワ',
};

const WORD_FACE: Record<string, string> = {
  'n5-numbers': '🔢',
  'n5-greetings': '👋',
  'n5-family': '👨‍👩‍👧',
  'n5-food': '🍚',
  'n5-time': '🕒',
  'n5-verbs': '🏃',
  'n5-adjectives': '✨',
};

export function topicFace(topic: TopicOption): string {
  const known = KANA_FACE[topic.skillId] ?? WORD_FACE[topic.skillId];
  if (known) return known;
  if (topic.topic === 'katakana') return 'ア';
  if (topic.topic === 'hiragana') return 'あ';
  return '📚';
}

/** "Hiragana K row" -> "K row"; "N5 family" -> "family"; the long W row -> "W + N". */
export function shortTopicName(name: string): string {
  return name
    .replace(/^Hiragana /, '')
    .replace(/^Katakana /, '')
    .replace(/^N5 /, '')
    .replace(/^W row and N$/, 'W + N');
}

const RING: Record<TopicOption['status'], string> = {
  mastered: 'var(--ok)',
  developing: 'var(--warn)',
  weak: 'var(--no)',
  not_started: 'var(--border)',
};

/**
 * The one label for "begin this topic", used by the Practice card and the
 * topic detail. A topic that was never opened starts with its lesson, so the
 * label must say so; "Practise" alone promised a question straight away.
 */
export function topicStartLabel(topic: Pick<TopicOption, 'uncovered' | 'hasIntro'>): string {
  return !topic.uncovered && topic.hasIntro ? 'Start the lesson →' : 'Practise →';
}

/** The face plus its mastery ring. Presentational: the badge/link is the button. */
export function TopicMedal({ topic, size = 'md' }: { topic: TopicOption; size?: 'sm' | 'md' | 'lg' }) {
  const unopened = !topic.uncovered;
  const percent = Math.max(0, Math.min(100, topic.masteryPercent ?? 0));
  const style: CSSProperties | undefined = unopened
    ? undefined
    : { background: `conic-gradient(${RING[topic.status]} ${percent}%, var(--border) 0)` };
  return (
    <span
      className={`topic-medal ${size === 'lg' ? 'lg' : size === 'sm' ? 'sm' : ''} ${unopened ? 'is-new' : ''}`}
      style={style}
      aria-hidden="true"
    >
      <span>{topicFace(topic)}</span>
      {topic.uncovered && topic.dueCount > 0 && <i className="med-dot" />}
    </span>
  );
}

/** One tappable topic in a group's badge wall, with its short name underneath. */
export function TopicBadge({ topic, onOpen }: { topic: TopicOption; onOpen: (topic: TopicOption) => void }) {
  const state = topic.uncovered
    ? `${topic.status.replace('_', ' ')}, ${topic.masteryPercent ?? 0}% mastery`
    : 'new lesson';
  return (
    <button
      type="button"
      className="topic-badge"
      onClick={() => onOpen(topic)}
      title={topic.name}
      aria-label={`${topic.name}: ${state}${topic.dueCount ? `, ${topic.dueCount} due` : ''}`}
    >
      <TopicMedal topic={topic} />
      <span className="topic-badge-label">{shortTopicName(topic.name)}</span>
    </button>
  );
}

/**
 * The "How to read it" legend for the Topics page: four badges from the
 * learner's own wall, each captioned by the state it shows. No prose.
 */
export function TopicLegend({ entries }: { entries: Array<{ topic: TopicOption; caption: string }> }) {
  return (
    <div className="info-legend">
      {entries.map(({ topic, caption }) => (
        <div className="info-legend-item" key={`${topic.skillId}-${caption}`}>
          <TopicMedal topic={topic} />
          <span>{caption}</span>
        </div>
      ))}
    </div>
  );
}

const BAND_COLOUR: Record<'strong' | 'fading' | 'at_risk', string> = {
  strong: 'var(--ok)',
  fading: 'var(--warn)',
  at_risk: 'var(--no)',
};

/**
 * The topic page's legend: every item as a small ring (its own memory), with
 * the readings underneath and a one-line count. This is the worked example
 * that replaces "Mastery is ..." on its own.
 */
export function TopicItemLegend({ items }: { items: ItemDetail[] }) {
  const seen = items.filter((i) => i.seen);
  const counts = { strong: 0, fading: 0, at_risk: 0 };
  for (const i of seen) if (i.band) counts[i.band] += 1;
  const unseen = items.length - seen.length;

  return (
    <div>
      <div className="info-item-grid">
        {items.map((i) => {
          const colour = i.band ? BAND_COLOUR[i.band] : 'var(--border)';
          return (
            <div className="info-item" key={i.conceptId}>
              <span className={`item-ring ${i.seen ? '' : 'is-new'}`}>
                {i.seen && (
                  <i style={{ background: `conic-gradient(${colour} ${i.recall ?? 0}%, var(--border) 0)` }} />
                )}
                <span>{i.display ?? i.label}</span>
              </span>
              <b>{i.label}</b>
            </div>
          );
        })}
      </div>
      <p className="info-sum">
        {counts.strong > 0 && <span className="ok">{counts.strong} strong</span>}
        {counts.fading > 0 && <span className="warn">{counts.fading} fading</span>}
        {counts.at_risk > 0 && <span className="no">{counts.at_risk} at risk</span>}
        {unseen > 0 && <span className="muted">{unseen} not seen</span>}
      </p>
    </div>
  );
}
