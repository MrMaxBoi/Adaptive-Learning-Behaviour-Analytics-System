import { clerkMiddleware } from '@clerk/express';
import { createApp } from './app.js';
import { loadEnv, requireClerk } from './config.js';
import { connectDb, disconnectDb } from './db/connection.js';

/**
 * Production entrypoint: validate env, require Clerk keys, connect to MongoDB
 * (Atlas), mount clerkMiddleware() before auth, and listen.
 *
 * Deployment note: the backend is stateless (all state in Atlas), so Render's
 * free-tier sleep/restart loses nothing. SIGTERM closes the listener before
 * the process exits, so a deploy does not drop an in-flight answer.
 */
async function main(): Promise<void> {
  const env = loadEnv();
  const { publishableKey, secretKey } = requireClerk(env);

  await connectDb(env.MONGODB_URI);

  const app = createApp({
    env,
    preAuth: [clerkMiddleware({ publishableKey, secretKey })],
  });

  const server = app.listen(env.PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`Server listening on http://localhost:${env.PORT}`);
  });

  let closing = false;
  const shutdown = (signal: string) => {
    if (closing) return;
    closing = true;
    // eslint-disable-next-line no-console
    console.log(`${signal} received; closing`);
    const force = setTimeout(() => process.exit(1), 10_000);
    force.unref();
    server.close(() => {
      void disconnectDb().finally(() => {
        clearTimeout(force);
        process.exit(0);
      });
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Fatal startup error:', err);
  process.exit(1);
});
