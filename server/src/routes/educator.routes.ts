import { Router } from 'express';
import { requireRole } from '../middleware/auth.js';
import { users as usersRepo } from '../repositories/index.js';
import { getClassOverview } from '../services/educator.service.js';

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
      res.json(await getClassOverview(req.params.code, me?.classCode ?? null));
    } catch (err) {
      next(err);
    }
  });

  return r;
}
