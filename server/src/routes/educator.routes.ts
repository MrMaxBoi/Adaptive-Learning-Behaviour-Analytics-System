import { Router } from 'express';
import { requireRole } from '../middleware/auth.js';
import { users as usersRepo } from '../repositories/index.js';
import { getClassLearner, getClassOverview } from '../services/educator.service.js';

/**
 * Educator API (FR-54, NFR-05). Every route needs the educator role, and the
 * service only returns the educator's own class.
 */
export function educatorRouter(): Router {
  const r = Router();
  r.use(requireRole('educator'));

  // GET /educator/classes/:code/overview
  r.get('/classes/:code/overview', async (req, res, next) => {
    try {
      const me = await usersRepo.findById(req.authContext!.userId);
      res.json(
        await getClassOverview(req.params.code, me?.classCode ?? null, {
          periodWeeks: req.query.period,
          segment: req.query.segment,
        }),
      );
    } catch (err) {
      next(err);
    }
  });

  // GET /educator/classes/:code/learners/:pseudonym
  // One learner's four pillars. The pseudonym is resolved inside the caller's
  // own class; an id from another class is a 404, never a leak.
  r.get('/classes/:code/learners/:pseudonym', async (req, res, next) => {
    try {
      const me = await usersRepo.findById(req.authContext!.userId);
      res.json(
        await getClassLearner(req.params.code, me?.classCode ?? null, req.params.pseudonym, {
          periodWeeks: req.query.period,
        }),
      );
    } catch (err) {
      next(err);
    }
  });

  return r;
}
