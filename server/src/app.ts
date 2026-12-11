import express, { type Express } from 'express';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import type { Env } from './config.js';
import {
  type ClerkResolver,
  clerkResolver,
  requireAuth,
} from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { meRouter } from './routes/me.routes.js';
import { practiceRouter } from './routes/practice.routes.js';
import { dashboardRouter } from './routes/dashboard.routes.js';
import { educatorRouter } from './routes/educator.routes.js';
import { exportRouter } from './routes/export.routes.js';

/**
 * Build the Express app (§9). The Clerk resolver is injectable so integration
 * tests can supply a fake identity and skip the real Clerk SDK; production
 * passes the Clerk-backed resolver and mounts `clerkMiddleware()` first.
 */
export interface AppOptions {
  env: Env;
  resolve?: ClerkResolver;
  /** Extra middleware to run before auth (e.g. clerkMiddleware in prod). */
  preAuth?: express.RequestHandler[];
}

export function createApp(opts: AppOptions): Express {
  const { env, resolve = clerkResolver, preAuth = [] } = opts;
  const app = express();
  const production = env.NODE_ENV === 'production';

  // Do not advertise the framework (S1 in docs/evaluation/deployment-readiness.md).
  app.disable('x-powered-by');
  // Render terminates TLS and forwards one hop, so this is what makes req.ip
  // the learner's address rather than the proxy's -- the rate limiter needs it.
  app.set('trust proxy', 1);

  app.use(
    helmet({
      // The API is JSON only, but the browser client is on another origin.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  if (production) app.use(compression());

  if (production) {
    // Minimal access log: method, path, status, duration. Never the headers.
    app.use((req, res, next) => {
      const started = Date.now();
      res.on('finish', () => {
        // eslint-disable-next-line no-console
        console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - started}ms`);
      });
      next();
    });
  }

  app.use(express.json());

  // Simple CORS for the client origin (dev + deployed frontend). The expose
  // header lets the browser read the CSV filename; without it the download is
  // `export.csv` cross-origin.
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const allowed = env.CLIENT_ORIGIN.split(',').map((s) => s.trim());
    if (origin && allowed.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  // Abuse controls run only in production, so tests and local work are not
  // metered. The insight endpoint is stricter because it can call the LLM.
  if (production) {
    app.use(
      '/api/v1',
      rateLimit({
        windowMs: 60_000,
        limit: 120,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
      }),
    );
    app.use(
      '/api/v1/dashboard/insight',
      rateLimit({
        windowMs: 60_000,
        limit: 10,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: {
          error: { code: 'rate_limited', message: 'Too many requests. Try again in a minute.' },
        },
      }),
    );
  }

  // Liveness + readiness: 503 when Mongo is not connected, so the host does
  // not keep serving a process whose database is gone.
  app.get('/api/v1/health', (_req, res) => {
    const db = mongoose.connection.readyState === 1;
    res.status(db ? 200 : 503).json({ ok: db, db: db ? 'up' : 'down' });
  });

  for (const mw of preAuth) app.use(mw);

  // Everything below /api/v1 (except health) requires auth.
  const api = express.Router();
  api.use(requireAuth(resolve));
  api.use('/me', meRouter());
  api.use('/practice', practiceRouter(env));
  api.use('/dashboard', dashboardRouter(env));
  api.use('/educator', educatorRouter());
  api.use('/export', exportRouter());
  app.use('/api/v1', api);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
