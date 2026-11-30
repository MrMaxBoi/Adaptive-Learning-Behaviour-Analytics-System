import { parseArgs } from 'node:util';
import { loadEnv } from '../config.js';
import { connectDb, disconnectDb } from './connection.js';
import { generateDemoClass } from './demo.js';
import { UserModel } from './models/index.js';

/**
 * Demo-data seed:
 *
 *   npm run seed:demo --workspace server -- [--class DEMO] [--learners 8]
 *       [--days 21] [--seed 42] [--learner you@example.com]
 *
 * Re-running replaces the previous demo learners of that class. `--learner`
 * ADDS the same kind of history to an existing account so its dashboard has
 * data; it never deletes anything from that account, so use a spare one.
 */
async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      class: { type: 'string', default: 'DEMO' },
      learners: { type: 'string', default: '8' },
      days: { type: 'string', default: '21' },
      seed: { type: 'string', default: '42' },
      learner: { type: 'string', multiple: true, default: [] },
    },
  });
  const learners = Number(values.learners);
  const days = Number(values.days);
  if (!Number.isInteger(learners) || learners < 1 || learners > 50) throw new Error('--learners must be 1-50');
  if (!Number.isInteger(days) || days < 1 || days > 90) throw new Error('--days must be 1-90');
  if (!/^[A-Za-z0-9-]{1,24}$/.test(values.class!)) throw new Error('--class: letters, digits and dashes only');

  const env = loadEnv();
  await connectDb(env.MONGODB_URI);
  try {
    const extraUserIds: string[] = [];
    for (const email of values.learner ?? []) {
      const u = await UserModel.findOne({ email: email.toLowerCase() }, { _id: 1 }).lean();
      if (!u) throw new Error(`no account for ${email}; sign in to the app once first`);
      extraUserIds.push(String(u._id));
    }
    const started = Date.now();
    const r = await generateDemoClass({
      env,
      classCode: values.class!,
      learners,
      days,
      seed: Number(values.seed),
      extraUserIds,
    });
    // eslint-disable-next-line no-console
    console.log(
      `Class ${values.class!.toUpperCase()}: ${r.learnerIds.length} demo learners` +
        (extraUserIds.length ? ` + ${extraUserIds.length} existing account(s)` : '') +
        `, ${r.sessions} sessions, ${r.answers} answers over ${days} days (${((Date.now() - started) / 1000).toFixed(1)}s).`,
    );
  } finally {
    await disconnectDb();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    // eslint-disable-next-line no-console
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
