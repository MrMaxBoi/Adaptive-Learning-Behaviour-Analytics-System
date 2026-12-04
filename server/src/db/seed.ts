import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ContentFile, DEFAULT_BKT, type BktParams, type SkillIntro } from '@fyp/shared';
import { deriveQuestions, type SeedQuestion } from './derive.js';
import { loadEnv } from '../config.js';
import { connectDb, disconnectDb } from './connection.js';
import { QuestionModel, SkillModel } from './models/index.js';

/**
 * Seed script (§10): read every authored `content/*.json`, validate it with
 * the Zod ContentFile schema, fill defaults (type, difficulty, BKT), and upsert
 * skills + questions. Idempotent — re-running overwrites by _id.
 *
 * Run with: `npm run seed --workspace server`
 */

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Resolve the repo-root `content/` dir independently of run mode (TS from
 * `src/`, or compiled JS from `dist/src/`). Walk up until a `content/` folder
 * is found; allow an explicit `CONTENT_DIR` env override for deployments.
 */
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

const CONTENT_DIR = resolveContentDir();

export async function loadContentFiles(dir: string, only?: string[]): Promise<{
  skills: Array<{ _id: string; name: string; topic: string; level: number; prerequisites: string[]; bkt: BktParams; intro: SkillIntro | null }>;
  questions: Array<Record<string, unknown>>;
}> {
  const all = (await readdir(dir)).filter((f) => f.endsWith('.json'));
  // `only` freezes a caller to a named subset (the simulation bank); the seed
  // itself reads every file so new content reaches the app.
  const files = only ? all.filter((f) => only.includes(f)) : all;
  const skills: any[] = [];
  const questions: any[] = [];

  for (const file of files) {
    const raw = await readFile(join(dir, file), 'utf8');
    const parsed = ContentFile.parse(JSON.parse(raw));
    for (const s of parsed.skills) {
      skills.push({
        _id: s.id,
        name: s.name,
        topic: s.topic,
        level: s.level,
        prerequisites: s.prerequisites,
        bkt: { ...DEFAULT_BKT, ...(s.bkt ?? {}) },
        intro: s.intro ?? null,
      });
    }
    for (const q of parsed.questions) {
      questions.push({
        _id: q.id,
        skillId: q.skillId,
        conceptId: q.conceptId,
        type: q.type,
        prompt: q.prompt,
        options: q.options,
        answer: q.answer,
        explanation: q.explanation,
        difficulty: q.difficulty,
        say: q.say ?? null,
        ...(q.accept ? { accept: q.accept } : {}),
      });
    }
  }
  return { skills, questions };
}

async function main(): Promise<void> {
  const env = loadEnv();
  await connectDb(env.MONGODB_URI);

  const { skills, questions: authored } = await loadContentFiles(CONTENT_DIR);
  // Extra formats (listen, look-alikes, build the word) come from the authored
  // questions. Only the app's bank gets them; the simulation reads the files.
  const questions = [...authored, ...deriveQuestions(authored as unknown as SeedQuestion[])];

  for (const s of skills) {
    await SkillModel.findByIdAndUpdate(s._id, s, { upsert: true, new: true });
  }
  for (const q of questions) {
    await QuestionModel.findByIdAndUpdate(q._id, q, { upsert: true, new: true });
  }

  // eslint-disable-next-line no-console
  console.log(`Seeded ${skills.length} skills and ${questions.length} questions.`);
  await disconnectDb();
}

// Only run when invoked directly, not when imported by a test.
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    // eslint-disable-next-line no-console
    console.error('Seed failed:', err);
    process.exit(1);
  });
}
