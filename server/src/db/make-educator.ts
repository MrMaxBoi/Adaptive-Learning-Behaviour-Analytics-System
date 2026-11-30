import { UpdateProfileRequest } from '@fyp/shared';
import { loadEnv } from '../config.js';
import { connectDb, disconnectDb } from './connection.js';
import { UserModel } from './models/index.js';

/**
 * Admin script (FR-02, FR-54): give an existing account the educator role and
 * the class it may read. Learners cannot promote themselves in the app, so
 * this is the only way an account becomes an educator.
 *
 *   npm run make-educator --workspace server -- <email> <CLASSCODE>
 *   npm run make-educator --workspace server -- <email> --learner   (demote)
 *
 * The account must have signed in once, since users are created on first login.
 */
async function main(): Promise<void> {
  const [email, codeArg] = process.argv.slice(2);
  if (!email || !codeArg) {
    throw new Error('usage: make-educator <email> <CLASSCODE> | make-educator <email> --learner');
  }
  const demote = codeArg === '--learner';
  let classCode: string | null = null;
  if (!demote) {
    const parsed = UpdateProfileRequest.shape.classCode.safeParse(codeArg);
    if (!parsed.success || !parsed.data) throw new Error('class code: letters, digits and dashes only, max 24');
    classCode = parsed.data.toUpperCase();
  }

  const env = loadEnv();
  await connectDb(env.MONGODB_URI);
  try {
    const user = await UserModel.findOneAndUpdate(
      { email: email.toLowerCase() },
      demote ? { role: 'learner' } : { role: 'educator', classCode },
      { new: true },
    ).lean();
    if (!user) throw new Error(`no account for ${email}; sign in to the app once first`);
    // eslint-disable-next-line no-console
    console.log(
      demote
        ? `${user.email} is now a learner.`
        : `${user.email} is now an educator for class ${user.classCode}.`,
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
