import { Router } from 'express';
import { UpdateProfileRequest } from '@fyp/shared';
import { validateBody } from '../middleware/validate.js';
import { ForbiddenError, NotFoundError } from '../services/practice.service.js';
import { users as usersRepo } from '../repositories/index.js';

/** GET/PATCH /me — profile (FR-03). */
export function meRouter(): Router {
  const r = Router();

  r.get('/', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      const user = await usersRepo.findById(userId);
      if (!user) throw new NotFoundError('user not found');
      res.json({
        _id: String(user._id),
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        classCode: user.classCode ?? null,
        dailyGoal: user.dailyGoal ?? null,
      });
    } catch (err) {
      next(err);
    }
  });

  r.patch('/', validateBody(UpdateProfileRequest), async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      // An empty class code means "leave the class"; codes are stored upper-case.
      const patch = { ...req.body };
      if ('classCode' in patch && req.authContext!.role === 'educator') {
        // An educator's class code decides which class they can read (FR-54),
        // so only the admin script may change it.
        throw new ForbiddenError('educators cannot change their class code here');
      }
      if ('classCode' in patch) {
        const code = typeof patch.classCode === 'string' ? patch.classCode.trim() : '';
        patch.classCode = code ? code.toUpperCase() : null;
      }
      const user = await usersRepo.updateProfile(userId, patch);
      if (!user) throw new NotFoundError('user not found');
      res.json({
        _id: String(user._id),
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        classCode: user.classCode ?? null,
        dailyGoal: user.dailyGoal ?? null,
      });
    } catch (err) {
      next(err);
    }
  });

  return r;
}
