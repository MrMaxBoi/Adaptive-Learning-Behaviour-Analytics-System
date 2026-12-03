import { Router } from 'express';
import type { Env } from '../config.js';
import { getInsight } from '../services/ai-insight.service.js';
import { getItems, getNextUp, getProjection, getSummary } from '../services/dashboard.service.js';

/**
 * Learner dashboard API (§9, FR-50..52). Read-only. `requireAuth` ran earlier
 * and set `req.authContext`; a learner only ever reads their own data
 * (NFR-05) because the userId comes from the verified token, never the query.
 */
export function dashboardRouter(env: Env): Router {
  const r = Router();

  // GET /dashboard/insight  (§6). Separate from /summary so the main
  // dashboard never waits on the LLM (NFR-02, NFR-03).
  r.get('/insight', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      const summary = await getSummary(userId);
      res.json(await getInsight(userId, summary, env));
    } catch (err) {
      next(err);
    }
  });

  // GET /dashboard/summary  (FR-50, FR-51)
  r.get('/summary', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      res.json(await getSummary(userId));
    } catch (err) {
      next(err);
    }
  });

  // GET /dashboard/next-up  (FR-52)
  r.get('/next-up', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      res.json(await getNextUp(userId));
    } catch (err) {
      next(err);
    }
  });

  // GET /dashboard/projection  (FR-53)
  r.get('/projection', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      res.json(await getProjection(userId));
    } catch (err) {
      next(err);
    }
  });

  // GET /dashboard/items  (pillar pages: per-item memory and accuracy)
  r.get('/items', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      res.json(await getItems(userId));
    } catch (err) {
      next(err);
    }
  });

  return r;
}
