/**
 * Extra question formats, derived from the authored content at seed time
 * (Phase C). The authored files keep the original multiple-choice questions;
 * the simulation reads those files directly, so its bank (192 questions) is
 * unchanged by this module.
 *
 * Per concept, from its authored "reverse" question (romaji -> kana, or
 * meaning -> word):
 *  - listen    (kana + words, difficulty 2): hear it, pick it.
 *  - lookalike (kana, difficulty 3): the options are kana that look alike.
 *  - build     (words, difficulty 2): tap the kana tiles in order.
 *  - type      (kana + words, difficulty 3): type the romaji reading.
 *
 * Stage 2: both kana scripts. The look-alike groups are kept per script, so a
 * katakana question never offers a hiragana distractor (and vice versa).
 */

export interface SeedQuestion {
  _id: string;
  skillId: string;
  conceptId: string;
  type: 'mcq' | 'listen' | 'lookalike' | 'build' | 'type';
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
  difficulty: 1 | 2 | 3;
  say?: string | null;
  accept?: string[];
}

/** Typed answers that also count as right (を and ヲ are often typed "o"). */
const ALSO_ACCEPT: Record<string, string[]> = { を: ['o'], ヲ: ['o'] };

/** Hiragana that learners commonly confuse. */
export const HIRAGANA_LOOKALIKES: string[][] = [
  ['ぬ', 'め', 'ね', 'れ', 'わ'],
  ['さ', 'ち', 'き'],
  ['は', 'ほ', 'ま', 'け'],
  ['る', 'ろ'],
  ['い', 'り', 'こ'],
  ['あ', 'お', 'め'],
  ['し', 'つ', 'く', 'へ'],
  ['に', 'こ', 'た'],
  ['う', 'ら', 'つ'],
  ['ん', 'そ', 'り'],
  ['ゆ', 'よ', 'み'],
  ['な', 'た', 'は'],
  ['す', 'む', 'お'],
  ['て', 'そ'],
  ['と', 'ど', 'え'],
  ['ひ', 'ふ', 'ち'],
  ['も', 'し', 'む'],
  ['の', 'め', 'あ'],
];

/**
 * Katakana that learners commonly confuse. シ/ツ/ソ/ン are the classic set:
 * the difference is the direction the short strokes point.
 */
export const KATAKANA_LOOKALIKES: string[][] = [
  ['シ', 'ツ', 'ソ', 'ン'],
  ['ツ', 'シ', 'ソ', 'ン'],
  ['ソ', 'シ', 'ツ', 'ノ'],
  ['ン', 'ソ', 'シ', 'ツ'],
  ['ア', 'マ', 'ヤ', 'オ'],
  ['イ', 'リ', 'レ', 'ル'],
  ['ウ', 'ワ', 'フ', 'ラ'],
  ['エ', 'ユ', 'コ', 'ロ'],
  ['オ', 'ア', 'メ', 'ヤ'],
  ['カ', 'ケ', 'ク', 'ワ'],
  ['キ', 'サ', 'チ', 'ヤ'],
  ['ク', 'ケ', 'カ', 'ハ'],
  ['ケ', 'カ', 'ク', 'ヒ'],
  ['コ', 'ユ', 'ロ', 'エ'],
  ['サ', 'セ', 'チ', 'キ'],
  ['ス', 'ヌ', 'マ', 'ム'],
  ['セ', 'サ', 'ヒ', 'ヤ'],
  ['タ', 'ナ', 'テ', 'ト'],
  ['チ', 'テ', 'サ', 'キ'],
  ['テ', 'チ', 'ト', 'ナ'],
  ['ト', 'ナ', 'タ', 'テ'],
  ['ナ', 'タ', 'メ', 'ヌ'],
  ['ニ', 'コ', 'ユ', 'ロ'],
  ['ヌ', 'ス', 'メ', 'ノ'],
  ['ネ', 'ホ', 'メ', 'ヌ'],
  ['ノ', 'ン', 'ヌ', 'ソ'],
  ['ハ', 'ヘ', 'ホ', 'ヒ'],
  ['ヒ', 'ホ', 'ヘ', 'ハ'],
  ['フ', 'ウ', 'ワ', 'ラ'],
  ['ヘ', 'ハ', 'ホ', 'ヒ'],
  ['ホ', 'ハ', 'ヘ', 'ヒ'],
  ['マ', 'ア', 'ム', 'メ'],
  ['ミ', 'シ', 'ソ', 'ツ'],
  ['ム', 'マ', 'ス', 'ヌ'],
  ['メ', 'ヌ', 'ネ', 'ア'],
  ['モ', 'ヨ', 'ユ', 'コ'],
  ['ヤ', 'ア', 'マ', 'ユ'],
  ['ユ', 'ヨ', 'コ', 'エ'],
  ['ヨ', 'モ', 'ユ', 'コ'],
  ['ラ', 'ウ', 'ワ', 'フ'],
  ['リ', 'イ', 'レ', 'ル'],
  ['ル', 'レ', 'リ', 'ラ'],
  ['レ', 'リ', 'ル', 'イ'],
  ['ロ', 'コ', 'ユ', 'エ'],
  ['ワ', 'ウ', 'フ', 'ラ'],
  ['ヲ', 'ヨ', 'ユ', 'コ'],
];

const HIRAGANA = /[\u3040-\u309f]/;
const KATAKANA = /[\u30a0-\u30ff]/;
/** Either script. */
const KANA = /[\u3040-\u30ff]/;

/** Stable string hash, so the same content always gives the same order. */
function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return h >>> 0;
}

/** Deterministic shuffle keyed by a string. */
export function shuffleBy<T>(items: T[], key: string): T[] {
  const a = [...items];
  let x = hash(key) || 1;
  for (let i = a.length - 1; i > 0; i--) {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    const j = x % (i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

const quoted = (s: string) => s.match(/"([^"]+)"/)?.[1] ?? null;
/** A kana item (one kana per concept), in either script. */
const isKanaItem = (q: SeedQuestion) => q.conceptId.startsWith('kana-') || q.conceptId.startsWith('kata-');

/** Kana that look like `k` in the same script, most similar group first. */
export function lookalikesOf(k: string): string[] {
  const groups = KATAKANA.test(k) ? KATAKANA_LOOKALIKES : HIRAGANA_LOOKALIKES;
  const out: string[] = [];
  for (const g of groups) if (g.includes(k)) for (const o of g) if (o !== k && !out.includes(o)) out.push(o);
  return out;
}

export function deriveQuestions(authored: SeedQuestion[]): SeedQuestion[] {
  const out: SeedQuestion[] = [];
  const allKana = new Set(
    authored
      .filter((q) => isKanaItem(q) && [...q.answer].length === 1 && KANA.test(q.answer))
      .map((q) => q.answer),
  );
  // The authored reverse question per concept: its options and answer are Japanese.
  const reverse = authored.filter((q) => KANA.test(q.answer));
  const meaningOf = new Map(
    authored.filter((q) => !isKanaItem(q) && !KANA.test(q.answer)).map((q) => [q.conceptId, q.answer]),
  );

  for (const base of reverse) {
    const id = base._id.replace(/-[a-z]$/, '');
    const kana = isKanaItem(base);

    // Type it: the romaji reading. Kana: the quoted reading in the prompt.
    // Words: the romaji in brackets in the explanation, e.g. "みず (mizu) means".
    const romaji = kana ? quoted(base.prompt) : base.explanation.match(/\(([a-z' -]+)\)/)?.[1] ?? null;
    if (romaji) {
      out.push({
        _id: `${id}-t`,
        skillId: base.skillId,
        conceptId: base.conceptId,
        type: 'type',
        prompt: kana ? `Type the romaji for ${base.answer}` : `Type the reading of ${base.answer}`,
        options: [],
        answer: romaji,
        ...(ALSO_ACCEPT[base.answer] ? { accept: ALSO_ACCEPT[base.answer] } : {}),
        explanation: base.explanation,
        difficulty: 3,
      });
    }

    out.push({
      _id: `${id}-l`,
      skillId: base.skillId,
      conceptId: base.conceptId,
      type: 'listen',
      prompt: kana ? 'Which kana do you hear?' : 'Which word do you hear?',
      options: shuffleBy(base.options, `${id}-l`),
      answer: base.answer,
      say: base.answer,
      explanation: base.explanation,
      difficulty: 2,
    });

    if (kana) {
      const reading = quoted(base.prompt);
      const similar = lookalikesOf(base.answer).filter((k) => allKana.has(k));
      if (reading && similar.length >= 2) {
        const fill = base.options.filter((o) => o !== base.answer && !similar.includes(o));
        const distractors = [...similar, ...fill].slice(0, 3);
        out.push({
          _id: `${id}-a`,
          skillId: base.skillId,
          conceptId: base.conceptId,
          type: 'lookalike',
          prompt: `Which kana is read "${reading}"?`,
          options: shuffleBy([base.answer, ...distractors], `${id}-a`),
          answer: base.answer,
          explanation: `"${reading}" is written ${base.answer}. Don't mix it up with ${similar.slice(0, 2).join(' or ')}.`,
          difficulty: 3,
        });
      }
    } else {
      const word = base.answer;
      const meaning = meaningOf.get(base.conceptId) ?? quoted(base.prompt);
      const tiles = [...word];
      if (meaning && tiles.length >= 2) {
        // Distractor tiles: kana from the other words in the same topic.
        const pool = reverse
          .filter((q) => q.skillId === base.skillId && q.conceptId !== base.conceptId)
          .flatMap((q) => [...q.answer])
          .filter((c) => !tiles.includes(c));
        const extra = shuffleBy([...new Set(pool)], `${id}-b`).slice(0, Math.min(3, 12 - tiles.length));
        out.push({
          _id: `${id}-b`,
          skillId: base.skillId,
          conceptId: base.conceptId,
          type: 'build',
          prompt: `Build the word for "${meaning}"`,
          options: shuffleBy([...tiles, ...extra], `${id}-b`),
          answer: word,
          explanation: base.explanation,
          difficulty: 2,
        });
      }
    }
  }
  return out;
}
