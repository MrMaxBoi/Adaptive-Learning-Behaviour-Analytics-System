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

/** Typed answers that also count as right, by kana (を is often typed "o"). */
const ALSO_ACCEPT: Record<string, string[]> = { を: ['o'] };

/** Groups of hiragana that learners commonly confuse. */
export const LOOKALIKES: string[][] = [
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
const isKanaConcept = (q: SeedQuestion) => q.conceptId.startsWith('kana-');

/** Kana that look like `k`, most similar group first, excluding `k`. */
export function lookalikesOf(k: string): string[] {
  const out: string[] = [];
  for (const g of LOOKALIKES) if (g.includes(k)) for (const o of g) if (o !== k && !out.includes(o)) out.push(o);
  return out;
}

export function deriveQuestions(authored: SeedQuestion[]): SeedQuestion[] {
  const out: SeedQuestion[] = [];
  const allKana = new Set(authored.filter((q) => isKanaConcept(q) && [...q.answer].length === 1 && /[\u3040-\u309f]/.test(q.answer)).map((q) => q.answer));
  // The authored reverse question per concept: its options and answer are Japanese.
  const reverse = authored.filter((q) => /[\u3040-\u309f]/.test(q.answer));
  const meaningOf = new Map(authored.filter((q) => !isKanaConcept(q) && !/[\u3040-\u309f]/.test(q.answer)).map((q) => [q.conceptId, q.answer]));

  for (const base of reverse) {
    const id = base._id.replace(/-[a-z]$/, '');
    const kana = isKanaConcept(base);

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
