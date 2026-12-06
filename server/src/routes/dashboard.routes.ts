import { Router } from 'express';
import type { Env } from '../config.js';
import { getAccuracyDiagnosis } from '../services/accuracy.service.js';
import { getInsight } from '../services/ai-insight.service.js';
import { getCoachNote } from '../services/coach.service.js';
import { getItems, getNextUp, getProjection, getSummary } from '../services/dashboard.service.js';
import { getHabitCalendar, getHabitDay } from '../services/habits.service.js';
import { getMemoryPage } from '../services/memory.service.js';
import { getTodayPlan } from '../services/today.service.js';
import { validTimeZone } from '../services/time.js';
import { getVerdicts } from '../services/verdict.service.js';

/**
 * Learner dashboard API (§9, FR-50..52). Read-only. `requireAuth` ran earlier
 * and set `req.authContext`; a learner only ever reads their own data
 * (NFR-05) because the userId comes from the verified token, never the query.
 */
export function dashboardRouter(env: Env): Router {
  const r = Router();

  // The browser sends its IANA zone, so a streak and a calendar cell follow
  // the learner's clock rather than the server's. An unknown zone is ignored.
  const zoneOf = (req: { header: (name: string) => string | undefined }) =>
    validTimeZone(req.header('x-time-zone'));

  // GET /dashboard/insight  (§6). Separate from /summary so the main
  // dashboard never waits on the LLM (NFR-02, NFR-03). The coach also gets
  // the pillar verdicts that need attention, so it can build on them.
  r.get('/insight', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      const now = new Date();
      const tz = zoneOf(req);
      const [summary, verdicts] = await Promise.all([
        getSummary(userId, now, tz),
        getVerdicts(userId, now, tz),
      ]);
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
      res.json(await getVerdicts(userId, new Date(), zoneOf(req)));
    } catch (err) {
      next(err);
    }
  });

  // GET /dashboard/summary  (FR-50, FR-51)
  r.get('/summary', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      res.json(await getSummary(userId, new Date(), zoneOf(req)));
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

  // GET /dashboard/habits/calendar  (Habits page: ~13 months of day rows)
  r.get('/habits/calendar', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      res.json(await getHabitCalendar(userId, new Date(), zoneOf(req)));
    } catch (err) {
      next(err);
    }
  });

  // GET /dashboard/habits/day/:date  (Habits page: one day's sessions and topics)
  r.get('/habits/day/:date', async (req, res, next) => {
    try {
      const { date } = req.params;
      const asDate = /^\d{4}-\d{2}-\d{2}$/.test(date)
        ? new Date(`${date}T00:00:00Z`)
        : null;
      if (!asDate || Number.isNaN(asDate.getTime()) || asDate.toISOString().slice(0, 10) !== date) {
        res.status(400).json({
          error: { code: 'validation_error', message: 'date must be YYYY-MM-DD.' },
        });
        return;
      }
      const { userId } = req.authContext!;
      res.json(await getHabitDay(userId, date, zoneOf(req)));
    } catch (err) {
      next(err);
    }
  });

  // GET /dashboard/today  (Home hero: the one action for today)
  r.get('/today', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      res.json(await getTodayPlan(userId, new Date(), zoneOf(req)));
    } catch (err) {
      next(err);
    }
  });

  // GET /dashboard/coach  (persisted note; reload reads, it does not generate)
  r.get('/coach', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      res.json(await getCoachNote(userId, new Date(), zoneOf(req)));
    } catch (err) {
      next(err);
    }
  });

  // POST /dashboard/coach/regenerate  (manual refresh, max 2/day)
  r.post('/coach/regenerate', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      res.json(await getCoachNote(userId, new Date(), zoneOf(req), true));
    } catch (err) {
      next(err);
    }
  });

  return r;
}
