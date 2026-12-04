import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_BKT, type Question } from '@fyp/shared';
import { loadContentFiles } from '../db/seed.js';
import type { SimBank, SimSkill } from './types.js';

/**
 * Load the authored content bank from disk into the engine-facing shapes the
 * simulation needs — no DB, no network (§8.1: the simulator calls the engine
 * directly). Reuses the seed's `loadContentFiles` so the bank is exactly what
 * the app runs against.
 */

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * The frozen evaluation bank: the 15 content files that made up the original
 * 192-question course. Later content (katakana, extra N5 sets) is deliberately
 * excluded so the reported simulation figures stay reproducible.
 */
export const SIM_BANK_FILES = [
  'hiragana-vowels.json',
  'hiragana-k.json',
  'hiragana-s.json',
  'hiragana-t.json',
  'hiragana-n.json',
  'hiragana-h.json',
  'hiragana-m.json',
  'hiragana-y.json',
  'hiragana-r.json',
  'hiragana-w.json',
  'n5-numbers.json',
  'n5-greetings.json',
  'n5-family.json',
  'n5-food.json',
  'n5-time.json',
];

function resolveContentDir(): string {
  if (process.env.CONTENT_DIR) return resolve(process.env.CONTENT_DIR);
  let dir = __dirname;
  for (let i = 0; i < 6; i++) {
    const candidate = join(dir, 'content');
    if (existsSync(candidate)) return candidate;
    dir = dirname(dir);
  }
  throw new Error('Could not locate the content/ directory from ' + __dirname);
}

export async function loadSimBank(contentDir?: string): Promise<SimBank> {
  const dir = contentDir ?? resolveContentDir();
  const { skills, questions } = await loadContentFiles(dir, SIM_BANK_FILES);

  const simSkills: SimSkill[] = skills.map((s) => ({
    _id: s._id,
    level: s.level,
    prerequisites: s.prerequisites,
    bkt: { ...DEFAULT_BKT, ...s.bkt },
  }));

  const simQuestions = questions as unknown as Question[];
  const conceptIds = [...new Set(simQuestions.map((q) => q.conceptId))].sort();

  return { skills: simSkills, questions: simQuestions, conceptIds };
}
