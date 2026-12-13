import { gradingFor, isClose, matchesTyped, type Question } from '@fyp/shared';
import { describe, expect, it } from 'vitest';
import { deriveQuestions, lookalikesOf, type SeedQuestion } from '../src/db/derive.js';
import { loadContentFiles } from '../src/db/seed.js';
import { chooseFormats, targetDifficulty } from '../src/services/formats.js';
import { loadSimBank } from '../src/simulation/bank.js';
import { join } from 'node:path';

/** Phase C: extra formats derived at seed time, picked by how well an item is known. */

const CONTENT = join(import.meta.dirname, '..', '..', 'content');

describe('deriveQuestions', async () => {
  const { questions } = await loadContentFiles(CONTENT);
  const authored = questions as unknown as SeedQuestion[];
  const derived = deriveQuestions(authored);
  const byType = (t: string) => derived.filter((q) => q.type === t);

  it('adds listen for every item, look-alikes for kana, build for words', () => {
    expect(authored).toHaveLength(324);
    expect(byType('listen')).toHaveLength(162);
    // Every word except the one-kana ones (に "two", ご "five"): nothing to build.
    expect(byType('build')).toHaveLength(68);
    // 37 hiragana + 46 katakana, every kana except those with no look-alike group.
    expect(byType('lookalike')).toHaveLength(83);
    expect(byType('type')).toHaveLength(162);
    expect(new Set(derived.map((q) => q._id)).size).toBe(derived.length);
  });

  it('keeps every answer among its options (build: the tiles spell it)', () => {
    for (const q of derived) {
      if (q.type === 'type') {
        expect(q.options).toEqual([]);
        expect(q.answer).toMatch(/^[a-z]+$/);
      } else if (q.type === 'build') {
        const tiles = [...q.options];
        for (const c of q.answer) {
          const k = tiles.indexOf(c);
          expect(k, `${q._id} ${c}`).toBeGreaterThanOrEqual(0);
          tiles.splice(k, 1);
        }
        expect(q.options.length).toBeLessThanOrEqual(12);
      } else {
        expect(q.options).toContain(q.answer);
        expect(q.options).toHaveLength(4);
      }
    }
  });

  it('uses look-alike kana as the options', () => {
    const nu = derived.find((q) => q._id === 'q-kana-nu-a')!;
    expect(nu.prompt).toBe('Which kana is read "nu"?');
    expect(nu.options.filter((o) => lookalikesOf('ぬ').includes(o)).length).toBeGreaterThanOrEqual(2);
  });

  it('derives katakana formats from the same shapes, never mixing scripts', () => {
    expect(derived.find((q) => q._id === 'q-kata-shi-a')!.type).toBe('lookalike');
    expect(derived.find((q) => q._id === 'q-kata-shi-t')!.answer).toBe('shi');
    expect(derived.find((q) => q._id === 'q-kata-shi-l')!.say).toBe('シ');
    const lookalike = derived.filter((q) => q.type === 'lookalike');
    expect(lookalike.some((q) => /[\u30a0-\u30ff]/.test(q.answer) && !/[\u30a0-\u30ff]/.test(q.options.join('')))).toBe(false);
  });

  it('leaves the simulation bank on the original 192 questions', async () => {
    const bank = await loadSimBank(CONTENT);
    expect(bank.questions).toHaveLength(192);
    expect(bank.questions.every((q) => q.type === 'mcq')).toBe(true);
  });
});

describe('targetDifficulty and chooseFormats', () => {
  const q = (id: string, difficulty: 1 | 2 | 3, type: Question['type'] = 'mcq') =>
    ({ _id: id, conceptId: 'kana-ki', skillId: 'hira-k', type, difficulty, prompt: '', options: [], answer: 'き', explanation: '' }) as Question;
  const bank = [q('q-ki-r', 1), q('q-ki-k', 1), q('q-ki-l', 2, 'listen'), q('q-ki-a', 3, 'lookalike')];
  const plan = [{ questionId: 'q-ki-r', reason: 'due_review' as const }];
  const pick = (repetitions: number | null, recent: string[] = []) =>
    chooseFormats(plan, bank, new Map(repetitions === null ? [] : [['kana-ki', { repetitions }]]), new Set(recent), 7)[0]!;

  it('moves to harder formats as an item is known better', () => {
    expect(targetDifficulty(undefined)).toBe(1);
    expect(pick(null).questionId).toMatch(/q-ki-[rk]/);
    expect(pick(0).questionId).toMatch(/q-ki-[rk]/);
    expect(pick(2).questionId).toBe('q-ki-l');
    expect(pick(4).questionId).toBe('q-ki-a');
    expect(pick(4).reason).toBe('due_review');
  });

  it('avoids a format shown in the last two sessions', () => {
    expect(pick(4, ['q-ki-a']).questionId).toBe('q-ki-l');
  });
});

describe('gradingFor', () => {
  it('gives slower formats more time', () => {
    expect(gradingFor('mcq', 'ka')).toEqual({ fastMs: 4000, slowMs: 12000 });
    expect(gradingFor('listen', 'か').fastMs).toBe(5500);
    expect(gradingFor('build', 'たまご')).toEqual({ fastMs: 7600, slowMs: 19500 });
  });
});

describe('Type it matching', () => {
  it('accepts fair spelling variants', () => {
    expect(matchesTyped(' Shi ', 'shi')).toBe(true);
    expect(matchesTyped('si', 'shi')).toBe(true);
    expect(matchesTyped('tu', 'tsu')).toBe(true);
    expect(matchesTyped('hu', 'fu')).toBe(true);
    expect(matchesTyped('kyū', 'kyuu')).toBe(true);
    expect(matchesTyped('kombanwa', 'konbanwa')).toBe(true);
    expect(matchesTyped("kon'nichiwa", 'konnichiwa')).toBe(true);
    expect(matchesTyped('gyunyu', 'gyuunyuu')).toBe(false);
    expect(matchesTyped('o', 'wo', ['o'])).toBe(true);
    expect(matchesTyped('', 'a')).toBe(false);
    expect(matchesTyped('ka', 'ki')).toBe(false);
  });

  it('flags a one-letter slip as close, not right', () => {
    expect(isClose('mzu', 'mizu')).toBe(true);
    expect(isClose('mizu', 'mizu')).toBe(false);
    expect(isClose('ka', 'ki')).toBe(false); // too short to call close
    expect(isClose('sakna', 'sakana')).toBe(true);
    // Three letters on screen, even though "chi" canonicalises to "ti" (two).
    expect(isClose('ch', 'chi')).toBe(true);
    expect(isClose('t', 'to')).toBe(false);
  });

  it('gives typing more time per letter', () => {
    expect(gradingFor('type', 'mizu')).toEqual({ fastMs: 6600, slowMs: 18500 });
  });
});
