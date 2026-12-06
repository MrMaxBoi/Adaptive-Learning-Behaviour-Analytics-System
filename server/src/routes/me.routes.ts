import { Router } from 'express';
import { LEGAL_VERSION, OnboardingRequest, UpdateProfileRequest } from '@fyp/shared';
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
  termsAcceptedAt?: Date | null;
  termsVersion?: string | null;
}) {
  return {
    _id: String(user._id),
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    classCode: user.classCode ?? null,
    dailyGoal: user.dailyGoal ?? null,
    onboardedAt: user.onboardedAt ? user.onboardedAt.toISOString() : null,
    termsAcceptedAt: user.termsAcceptedAt ? user.termsAcceptedAt.toISOString() : null,
    termsVersion: user.termsVersion ?? null,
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
   * goal the learner chose, the timestamp that stops the intro reappearing, and
   * the legal acceptance when it is sent. The server stamps the version, so a
   * stale client cannot claim a version it did not show.
   */
  r.post('/onboarding', validateBody(OnboardingRequest), async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      const existing = await usersRepo.findById(userId);
      if (!existing) throw new NotFoundError('user not found');

      const acceptedCurrent =
        !!existing.termsAcceptedAt && existing.termsVersion === LEGAL_VERSION;
      const accept = req.body.acceptTerms === true;

      // The first completion must record acceptance of the current version.
      // Replaying the intro for an account that already accepted stays open.
      if (!acceptedCurrent && !accept) {
        res.status(400).json({
          error: {
            code: 'terms_required',
            message: 'Accept the Terms of Service and Privacy Policy to continue.',
          },
        });
        return;
      }

      const patch: Record<string, unknown> = { onboardedAt: new Date() };
      if (req.body.displayName !== undefined) patch.displayName = req.body.displayName;
      if (req.body.dailyGoal !== undefined) patch.dailyGoal = req.body.dailyGoal;
      if (accept && !acceptedCurrent) {
        patch.termsAcceptedAt = new Date();
        patch.termsVersion = LEGAL_VERSION;
      }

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
