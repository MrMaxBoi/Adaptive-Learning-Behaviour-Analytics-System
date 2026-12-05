import { Router } from 'express';
import type { Env } from '../config.js';
import { getAccuracyDiagnosis } from '../services/accuracy.service.js';
import { getInsight } from '../services/ai-insight.service.js';
import { getItems, getNextUp, getProjection, getSummary } from '../services/dashboard.service.js';
import { getMemoryPage } from '../services/memory.service.js';
import { getVerdicts } from '../services/verdict.service.js';

/**
 * Learner dashboard API (§9, FR-50..52). Read-only. `requireAuth` ran earlier
 * and set `req.authContext`; a learner only ever reads their own data
 * (NFR-05) because the userId comes from the verified token, never the query.
 */
export function dashboardRouter(env: Env): Router {
  const r = Router();

  // GET /dashboard/insight  (§6). Separate from /summary so the main
  // dashboard never waits on the LLM (NFR-02, NFR-03). The coach also gets
  // the pillar verdicts that need attention, so it can build on them.
  r.get('/insight', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      const now = new Date();
      const [summary, verdicts] = await Promise.all([getSummary(userId, now), getVerdicts(userId, now)]);
      const focus = Object.values(verdicts)
        .filter((v) => v.status === 'act' || v.status === 'watch')
        .map((v) => `${v.headline}. ${v.meaning}`);
      res.json(await getInsight(userId, summary, env, now, fetch, focus));
    } catch (err) {
      next(err);
    }
  });

  // GET /dashboard/verdicts  (pillar verdicts for the dashboard and pillar pages)
  r.get('/verdicts', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      res.json(await getVerdicts(userId));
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

  // GET /dashboard/accuracy  (Accuracy & speed page: recent window + causes)
  r.get('/accuracy', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      res.json(await getAccuracyDiagnosis(userId));
    } catch (err) {
      next(err);
    }
  });

  // GET /dashboard/memory  (Memory page: grouped items, history, engine walkthrough, timing check)
  r.get('/memory', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      res.json(await getMemoryPage(userId));
    } catch (err) {
      next(err);
    }
  });

  return r;
}
