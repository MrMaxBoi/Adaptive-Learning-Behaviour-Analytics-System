import type { CSSProperties } from 'react';
import type { TopicOption } from '@fyp/shared';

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

/** The face plus its mastery ring. Presentational: the badge/link is the button. */
export function TopicMedal({ topic, size = 'md' }: { topic: TopicOption; size?: 'md' | 'lg' }) {
  const unopened = !topic.uncovered;
  const percent = Math.max(0, Math.min(100, topic.masteryPercent ?? 0));
  const style: CSSProperties | undefined = unopened
    ? undefined
    : { background: `conic-gradient(${RING[topic.status]} ${percent}%, var(--border) 0)` };
  return (
    <span className={`topic-medal ${size === 'lg' ? 'lg' : ''} ${unopened ? 'is-new' : ''}`} style={style} aria-hidden="true">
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
