import { Router } from 'express';
import { CreateSessionRequest, SubmitAnswerRequest } from '@fyp/shared';
import type { Env } from '../config.js';
import { validateBody } from '../middleware/validate.js';
import {
  abandonSession,
  createSession,
  finishSession,
  getActiveSession,
  getIntro,
  listTopics,
  markIntroSeen,
  submitAnswer,
} from '../services/practice.service.js';

/**
 * Practice API (§9): build a session, submit an answer, finish a session.
 * All routes assume `requireAuth` ran earlier and set `req.authContext`.
 */
export function practiceRouter(env: Env): Router {
  const r = Router();

  // POST /practice/sessions  (FR-40..43)
  r.post('/sessions', validateBody(CreateSessionRequest), async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      const strategy = req.body.strategy ?? 'adaptive';
      const focusSkillId = req.body.focusSkillId ?? null;
      const redoOf = req.body.redoOf ?? null;
      const now = new Date();
      const result = await createSession(
        userId,
        strategy,
        env,
        now,
        now.getTime() & 0xffffffff,
        focusSkillId,
        redoOf,
      );
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  // GET /practice/sessions/active  (resume where the learner left off)
  r.get('/sessions/active', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      res.json(await getActiveSession(userId));
    } catch (err) {
      next(err);
    }
  });

  // POST /practice/sessions/:id/abandon  (discard an unfinished session)
  r.post('/sessions/:id/abandon', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      res.json(await abandonSession(userId, String(req.params.id)));
    } catch (err) {
      next(err);
    }
  });

  // GET /practice/topics  (topic focus picker)
  r.get('/topics', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      res.json(await listTopics(userId));
    } catch (err) {
      next(err);
    }
  });

  // GET /practice/topics/:skillId/intro  (teaching intro content)
  r.get('/topics/:skillId/intro', async (req, res, next) => {
    try {
      res.json(await getIntro(String(req.params.skillId)));
    } catch (err) {
      next(err);
    }
  });

  // POST /practice/topics/:skillId/intro-seen  (finished the intro; skip does not call it)
  r.post('/topics/:skillId/intro-seen', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      res.json(await markIntroSeen(userId, String(req.params.skillId)));
    } catch (err) {
      next(err);
    }
  });

  // POST /practice/sessions/:id/answers  (FR-10..30)
  r.post('/sessions/:id/answers', validateBody(SubmitAnswerRequest), async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      const { questionId, selectedOption, responseTimeMs } = req.body;
      const result = await submitAnswer(
        userId,
        String(req.params.id),
        questionId,
        selectedOption,
        responseTimeMs,
        env,
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // POST /practice/sessions/:id/finish  (FR-12)
  r.post('/sessions/:id/finish', async (req, res, next) => {
    try {
      const { userId } = req.authContext!;
      const result = await finishSession(userId, String(req.params.id));
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return r;
}
