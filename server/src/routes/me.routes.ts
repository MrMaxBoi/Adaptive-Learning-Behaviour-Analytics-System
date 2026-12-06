import { Router } from 'express';
import { OnboardingRequest, UpdateProfileRequest } from '@fyp/shared';
import { validateBody } from '../middleware/validate.js';
import { ForbiddenError, NotFoundError } from '../services/practice.service.js';
import { users as usersRepo } from '../repositories/index.js';

/** One shape for every /me response, so the new onboarding field cannot be missed. */
function toResponse(user: {
  _id: unknown;
  email: string;
  displayName: string;
  role: string;
  classCode?: string | null;
  dailyGoal?: number | null;
  onboardedAt?: Date | null;
}) {
  return {
    _id: String(user._id),
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    classCode: user.classCode ?? null,
    dailyGoal: user.dailyGoal ?? null,
    onboardedAt: user.onboardedAt ? user.onboardedAt.toISOString() : null,
  };
}

/** GET/PATCH /me — profile (FR-03). */
export function meRouter(): Router {
  const r = Router();

  r.get('/', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      const user = await usersRepo.findById(userId);
      if (!user) throw new NotFoundError('user not found');
      res.json(toResponse(user));
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /me/onboarding. One atomic call for the first-run flow: the name and
   * goal the learner chose, plus the timestamp that stops the intro reappearing.
   * Skipping sends an empty body, so it never nags.
   */
  r.post('/onboarding', validateBody(OnboardingRequest), async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      const patch: Record<string, unknown> = { onboardedAt: new Date() };
      if (req.body.displayName !== undefined) patch.displayName = req.body.displayName;
      if (req.body.dailyGoal !== undefined) patch.dailyGoal = req.body.dailyGoal;
      const user = await usersRepo.updateProfile(userId, patch);
      if (!user) throw new NotFoundError('user not found');
      res.json(toResponse(user));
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
      res.json(toResponse(user));
    } catch (err) {
      next(err);
    }
  });

  return r;
}
