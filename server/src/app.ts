import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

/**
 * Locate the built SPA. The module runs from `server/dist/src` in the image and
 * from `server/src` under vite/vitest, so walk up instead of hard-coding depth.
 */
function findClientDist(): string | null {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let depth = 0; depth < 6; depth += 1) {
    const candidate = path.join(dir, 'client', 'dist');
    if (existsSync(path.join(candidate, 'index.html'))) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/** Clerk's frontend API host, decoded from the publishable key (public value). */
function clerkFrontendHost(publishableKey: string | undefined): string | null {
  if (!publishableKey) return null;
  const encoded = publishableKey.replace(/^pk_(test|live)_/, '');
  if (encoded === publishableKey) return null;
  const host = Buffer.from(encoded, 'base64').toString('utf8').replace(/\$$/, '');
  return /^[a-z0-9.-]+$/i.test(host) ? host : null;
}

/**
 * CSP for the SPA document. Helmet's default fits JSON, but the page loads
 * Clerk's frontend API, Cloudflare's bot check and Clerk's runtime-injected
 * styles. Directives follow Clerk's manual CSP guide.
 */
function spaCsp(publishableKey: string | undefined): string {
  const host = clerkFrontendHost(publishableKey);
  const fapi = host ? `https://${host}` : 'https://*.clerk.accounts.dev';
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' ${fapi} https://challenges.cloudflare.com https://*.protect.clerk.com`,
    `connect-src 'self' ${fapi} https://*.protect.clerk.com:*`,
    "img-src 'self' data: https://img.clerk.com",
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "frame-src 'self' https://challenges.cloudflare.com https://*.protect.clerk.com",
    "form-action 'self'",
    "base-uri 'self'",
    "frame-ancestors 'self'",
    "object-src 'none'",
  ].join('; ');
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
      // JSON by default; the SPA document overrides CSP and COOP below.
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

  // Single-host deployment: the same service serves the built SPA, so the
  // browser calls /api/v1 on its own origin -- no CORS, no VITE_API_BASE.
  // Production only; `vite dev` owns the client in development.
  if (production) {
    const clientDist = findClientDist();
    if (!clientDist) {
      // eslint-disable-next-line no-console
      console.warn('[app] client/dist not found; serving the API only');
    } else {
      const indexHtml = readFileSync(path.join(clientDist, 'index.html'), 'utf8').replaceAll(
        '__CLERK_PUBLISHABLE_KEY__',
        env.CLERK_PUBLISHABLE_KEY ?? '',
      );
      const csp = spaCsp(env.CLERK_PUBLISHABLE_KEY);

      // `/index.html` would bypass the injection below; send it to the route
      // that serves the prepared document.
      app.get('/index.html', (_req, res) => res.redirect(301, '/'));

      // Vite fingerprints everything under assets/, so it can be cached hard.
      app.use(
        '/assets',
        express.static(path.join(clientDist, 'assets'), { maxAge: '1y', immutable: true }),
      );
      app.use(express.static(clientDist, { index: false, maxAge: '1h' }));

      app.get('*', (req, res, next) => {
        // Unknown API paths keep the JSON 404 envelope, and a missing hashed
        // asset must not be answered with HTML.
        if (req.path === '/api' || req.path.startsWith('/api/')) return next();
        if (req.path.startsWith('/assets/')) return next();
        if (!req.accepts('html')) return next();
        res.setHeader('Content-Security-Policy', csp);
        // Clerk's OAuth popup needs the opener relationship to survive.
        res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
        res.setHeader('Cache-Control', 'no-store');
        res.type('html').send(indexHtml);
      });
    }
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
