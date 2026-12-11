import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Express } from 'express';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { ClerkIdentity } from '../src/middleware/auth.js';
import { createApp } from '../src/app.js';
import { loadEnv, resetEnvCache } from '../src/config.js';
import { loadContentFiles } from '../src/db/seed.js';
import { QuestionModel, SkillModel } from '../src/db/models/index.js';
import {
  AccuracyDiagnosisResponse,
  ActiveSessionResponse,
  CoachNoteResponse,
  DashboardSummaryResponse,
  HabitCalendarResponse,
  HabitDayDetailResponse,
  InsightResponse,
  ItemsResponse,
  VerdictsResponse,
  MemoryPageResponse,
  NextUpResponse,
  ProjectionResponse,
  TodayPlan,
} from '@fyp/shared';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Integration tests (§11) against an in-memory MongoDB. A fake Clerk resolver
 * supplies a fixed identity so the auth chain runs end to end without the Clerk
 * SDK. Covers: just-in-time user provisioning, /me, the full practice flow
 * (session -> answer -> finish), and NFR-05 isolation (one learner cannot touch
 * another's session).
 */

const __dirname = dirname(fileURLToPath(import.meta.url));
const CONTENT_DIR = resolve(__dirname, '../../content');

/** Leave the suite in a clean state: no unfinished session for the current test. */
async function clearActiveSession() {
  const active = await request(app).get('/api/v1/practice/sessions/active');
  const session = active.body.session;
  if (session) {
    await request(app).post(`/api/v1/practice/sessions/${session.sessionId}/abandon`);
  }
}

/** A mixed session needs at least one opened topic; idempotent. */
async function openHiraganaVowels() {
  await request(app).post('/api/v1/practice/topics/hira-vowels/intro-seen');
}

let mongo: MongoMemoryServer;
let app: Express;

// Mutable identity the fake resolver returns, so tests can switch users.
let currentIdentity: ClerkIdentity = {
  clerkUserId: 'clerk_alice',
  email: 'alice@example.com',
  displayName: 'Alice',
};

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());

  resetEnvCache();
  const env = loadEnv({ MONGODB_URI: mongo.getUri() });
  app = createApp({ env, resolve: () => currentIdentity });

  // Seed content directly from the authored JSON.
  const { skills, questions } = await loadContentFiles(CONTENT_DIR);
  await SkillModel.insertMany(skills);
  await QuestionModel.insertMany(questions);
}, 60_000);

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(() => {
  currentIdentity = {
    clerkUserId: 'clerk_alice',
    email: 'alice@example.com',
    displayName: 'Alice',
  };
});

describe('auth + /me', () => {
  it('rejects an unauthenticated request', async () => {
    const noAuthApp = createApp({
      env: loadEnv({ MONGODB_URI: mongo.getUri() }),
      resolve: () => null,
    });
    const res = await request(noAuthApp).get('/api/v1/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
  });

  it('provisions a user on first request and returns the profile', async () => {
    const res = await request(app).get('/api/v1/me');
    expect(res.status).toBe(200);
    expect(res.body.email).toBe('alice@example.com');
    expect(res.body.role).toBe('learner');
  });

  it('updates the profile (FR-03)', async () => {
    const res = await request(app)
      .patch('/api/v1/me')
      .send({ displayName: 'Alice A.', dailyGoal: 20 });
    expect(res.status).toBe(200);
    expect(res.body.displayName).toBe('Alice A.');
    expect(res.body.dailyGoal).toBe(20);
  });

  it('joins and leaves a class by code (FR-54)', async () => {
    const join = await request(app).patch('/api/v1/me').send({ classCode: 'DEMO-1' });
    expect(join.status).toBe(200);
    expect(join.body.classCode).toBe('DEMO-1');
    // Role is never writable from the profile endpoint.
    const promote = await request(app).patch('/api/v1/me').send({ role: 'educator' });
    expect(promote.body.role ?? 'learner').toBe('learner');
    const leave = await request(app).patch('/api/v1/me').send({ classCode: null });
    expect(leave.status).toBe(200);
    expect(leave.body.classCode).toBeNull();
    const bad = await request(app).patch('/api/v1/me').send({ classCode: 'no spaces!' });
    expect(bad.status).toBe(400);
  });

  it('rejects an invalid profile update (NFR-04 validation)', async () => {
    const res = await request(app).patch('/api/v1/me').send({ dailyGoal: -5 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
  });
});

describe('practice flow', () => {
  it('locks "All topics" until a topic intro is seen, then mixes only uncovered topics', async () => {
    const locked = await request(app).post('/api/v1/practice/sessions').send({});
    expect(locked.status).toBe(409);
    expect(locked.body.error.code).toBe('no_topics_uncovered');

    const intro = await request(app).get('/api/v1/practice/topics/hira-vowels/intro');
    expect(intro.status).toBe(200);
    expect(intro.body.intro.cards).toHaveLength(5);

    const seen = await request(app).post('/api/v1/practice/topics/hira-vowels/intro-seen');
    expect(seen.status).toBe(200);
    expect(seen.body.uncoveredCount).toBe(1);
    // Idempotent.
    const again = await request(app).post('/api/v1/practice/topics/hira-vowels/intro-seen');
    expect(again.body.uncoveredCount).toBe(1);

    const open = await request(app).post('/api/v1/practice/sessions').send({});
    expect(open.status).toBe(201);
    expect(
      open.body.questions.every((q: { skillId: string }) => q.skillId === 'hira-vowels'),
    ).toBe(true);
  });

  it('404s the intro of an unknown topic', async () => {
    const res = await request(app).post('/api/v1/practice/topics/nope/intro-seen');
    expect(res.status).toBe(404);
  });

  it('builds a session, answers, and finishes', async () => {
    const create = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ strategy: 'adaptive' });
    expect(create.status).toBe(201);
    expect(create.body.questions.length).toBeGreaterThan(0);
    // Public questions must not leak the answer.
    expect(create.body.questions[0]).not.toHaveProperty('answer');
    const sessionId: string = create.body.sessionId;
    const q0 = create.body.questions[0];

    const answer = await request(app)
      .post(`/api/v1/practice/sessions/${sessionId}/answers`)
      .send({ questionId: q0._id, selectedOption: q0.options[0], responseTimeMs: 3000 });
    expect(answer.status).toBe(200);
    expect(answer.body).toHaveProperty('correct');
    expect(answer.body).toHaveProperty('correctAnswer');
    expect(answer.body).toHaveProperty('explanation');

    const finish = await request(app)
      .post(`/api/v1/practice/sessions/${sessionId}/finish`)
      .send({});
    expect(finish.status).toBe(200);
    expect(finish.body.answered).toBe(1);
    expect(finish.body.strategy).toBe('adaptive');
  });

  it('redoes exactly the questions a finished session missed', async () => {
    await clearActiveSession();
    const create = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ strategy: 'adaptive' });
    expect(create.status).toBe(201);
    const sessionId: string = create.body.sessionId;
    const q0 = create.body.questions[0];

    // An option outside the bank is always wrong, so the miss is deterministic.
    const wrong = await request(app)
      .post(`/api/v1/practice/sessions/${sessionId}/answers`)
      .send({ questionId: q0._id, selectedOption: '__not_an_option__', responseTimeMs: 2000 });
    expect(wrong.body.correct).toBe(false);

    const finish = await request(app)
      .post(`/api/v1/practice/sessions/${sessionId}/finish`)
      .send({});
    expect(finish.body.answered).toBe(1);
    expect(finish.body.engine.reset).toHaveLength(1);

    const redo = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ redoOf: sessionId });
    expect(redo.status).toBe(201);
    expect(redo.body.strategy).toBe('redo');
    expect(redo.body.questions).toHaveLength(1);
    expect(redo.body.questions[0]._id).toBe(q0._id);
    expect(redo.body.questions[0].reason).toBe('redo');

    // One level only: finish the redo, then a redo of the redo is refused.
    await request(app)
      .post(`/api/v1/practice/sessions/${redo.body.sessionId}/answers`)
      .send({ questionId: q0._id, selectedOption: '__not_an_option__', responseTimeMs: 1500 });
    await request(app)
      .post(`/api/v1/practice/sessions/${redo.body.sessionId}/finish`)
      .send({});
    const again = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ redoOf: redo.body.sessionId });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('already_redone');
  });

  it('refuses a redo when the session missed nothing', async () => {
    await clearActiveSession();
    const create = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ strategy: 'adaptive' });
    const sessionId: string = create.body.sessionId;
    // Finish without answering: there is no miss to replay.
    const finish = await request(app)
      .post(`/api/v1/practice/sessions/${sessionId}/finish`)
      .send({});
    expect(finish.status).toBe(200);
    const redo = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ redoOf: sessionId });
    expect(redo.status).toBe(409);
    expect(redo.body.error.code).toBe('nothing_to_redo');
  });

  it('lists topics for the focus picker', async () => {
    const res = await request(app).get('/api/v1/practice/topics');
    expect(res.status).toBe(200);
    expect(res.body.topics).toHaveLength(27);
    expect(res.body.topics[0].skillId).toBe('hira-vowels');
    expect(res.body.topics[0].uncovered).toBe(true);
    expect(res.body.uncoveredCount).toBe(1);
    const vocab = res.body.topics.find((t: { skillId: string }) => t.skillId === 'n5-food');
    expect(vocab.recommendedLater).toBe(true);
    expect(vocab.uncovered).toBe(false);
    expect(vocab.hasIntro).toBe(true);
    expect(vocab.questionCount).toBe(20);
  });

  it('builds a focused session from only the chosen skill', async () => {
    const create = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ strategy: 'adaptive', focusSkillId: 'n5-food' });
    expect(create.status).toBe(201);
    expect(create.body.focusSkillId).toBe('n5-food');
    expect(create.body.questions.length).toBe(10);
    expect(
      create.body.questions.every((q: { skillId: string }) => q.skillId === 'n5-food'),
    ).toBe(true);
  });

  it('rejects an unknown focus skill with 404', async () => {
    const create = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ focusSkillId: 'no-such-skill' });
    expect(create.status).toBe(404);
  });

  it('never returns more than the session size', async () => {
    const create = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ strategy: 'static' });
    expect(create.status).toBe(201);
    expect(create.body.questions.length).toBeLessThanOrEqual(10);
  });

  it('blocks a learner from finishing another learner\'s session (NFR-05)', async () => {
    const create = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ strategy: 'adaptive' });
    const sessionId: string = create.body.sessionId;

    // Switch to a different Clerk identity (Bob).
    currentIdentity = {
      clerkUserId: 'clerk_bob',
      email: 'bob@example.com',
      displayName: 'Bob',
    };
    const res = await request(app)
      .post(`/api/v1/practice/sessions/${sessionId}/finish`)
      .send({});
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
  });

  it('resumes a mixed session at its first unanswered question', async () => {
    await clearActiveSession();
    await openHiraganaVowels();
    const create = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ strategy: 'adaptive' });
    expect(create.status).toBe(201);
    const sessionId: string = create.body.sessionId;
    const q0 = create.body.questions[0];

    const answer = await request(app)
      .post(`/api/v1/practice/sessions/${sessionId}/answers`)
      .send({
        questionId: q0._id,
        selectedOption: q0.options[0] ?? 'x',
        responseTimeMs: 1200,
      });
    expect(answer.status).toBe(200);

    const res = await request(app).get('/api/v1/practice/sessions/active');
    expect(res.status).toBe(200);
    const body = ActiveSessionResponse.parse(res.body);
    expect(body.session).not.toBeNull();
    expect(body.session!.sessionId).toBe(sessionId);
    expect(body.session!.focusSkillId).toBeNull();
    expect(body.session!.index).toBe(1);
    expect(body.session!.answered).toBe(1);
    expect(body.session!.questions).toHaveLength(create.body.questions.length);
    // The resumed plan is the same one, not a newly generated set.
    expect(body.session!.questions[0]?._id).toBe(q0._id);
  });

  it('resumes a focused session with its topic name and progress', async () => {
    await clearActiveSession();
    const create = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ focusSkillId: 'n5-food' });
    expect(create.status).toBe(201);
    const q0 = create.body.questions[0];
    await request(app)
      .post(`/api/v1/practice/sessions/${create.body.sessionId}/answers`)
      .send({
        questionId: q0._id,
        selectedOption: q0.options[0] ?? 'x',
        responseTimeMs: 900,
      });

    const res = await request(app).get('/api/v1/practice/sessions/active');
    const body = ActiveSessionResponse.parse(res.body);
    expect(body.session!.focusSkillId).toBe('n5-food');
    expect(body.session!.focusName).toBe('N5 food');
    expect(body.session!.index).toBe(1);
  });

  it('discards a session with answers, keeps the row and refuses later answers', async () => {
    await clearActiveSession();
    await openHiraganaVowels();
    const create = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ strategy: 'adaptive' });
    const sessionId: string = create.body.sessionId;
    const q0 = create.body.questions[0];

    // One answer makes this session carry real data, so discarding keeps the row.
    await request(app)
      .post(`/api/v1/practice/sessions/${sessionId}/answers`)
      .send({ questionId: q0._id, selectedOption: q0.options[0] ?? 'x', responseTimeMs: 1000 });

    const abandoned = await request(app)
      .post(`/api/v1/practice/sessions/${sessionId}/abandon`)
      .send({});
    expect(abandoned.status).toBe(200);
    expect(abandoned.body.abandoned).toBe(true);

    const active = await request(app).get('/api/v1/practice/sessions/active');
    expect(active.body.session).toBeNull();

    const q1 = create.body.questions[1];
    const late = await request(app)
      .post(`/api/v1/practice/sessions/${sessionId}/answers`)
      .send({ questionId: q1._id, selectedOption: q1.options[0] ?? 'x', responseTimeMs: 800 });
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('session_abandoned');
  });

  it('prunes a discarded session that holds no answers', async () => {
    await clearActiveSession();
    await openHiraganaVowels();
    const create = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ strategy: 'adaptive' });
    const sessionId: string = create.body.sessionId;
    const q0 = create.body.questions[0];

    const abandoned = await request(app)
      .post(`/api/v1/practice/sessions/${sessionId}/abandon`)
      .send({});
    expect(abandoned.status).toBe(200);

    const active = await request(app).get('/api/v1/practice/sessions/active');
    expect(active.body.session).toBeNull();

    // The empty session was deleted, not kept as an abandoned ghost: the row
    // is gone, so a later answer finds no session at all.
    const late = await request(app)
      .post(`/api/v1/practice/sessions/${sessionId}/answers`)
      .send({ questionId: q0._id, selectedOption: q0.options[0] ?? 'x', responseTimeMs: 800 });
    expect(late.status).toBe(404);
  });

  it('offers nothing to resume for a session with no answers', async () => {
    await clearActiveSession();
    await openHiraganaVowels();
    const create = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ strategy: 'adaptive' });
    expect(create.status).toBe(201);

    // Starting and quitting before the first answer leaves no progress, so the
    // resume card must not appear for it.
    const active = await request(app).get('/api/v1/practice/sessions/active');
    expect(active.body.session).toBeNull();
  });

  it('only ever exposes the newest unfinished session', async () => {
    await clearActiveSession();
    await openHiraganaVowels();
    const first = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ strategy: 'adaptive' });
    const second = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ strategy: 'adaptive' });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    // An empty session is not resumable, so give the newest one an answer to
    // make it the session the endpoint should return.
    const q0 = second.body.questions[0];
    await request(app)
      .post(`/api/v1/practice/sessions/${second.body.sessionId}/answers`)
      .send({ questionId: q0._id, selectedOption: q0.options[0] ?? 'x', responseTimeMs: 900 });

    const active = await request(app).get('/api/v1/practice/sessions/active');
    expect(active.body.session.sessionId).toBe(second.body.sessionId);
  });

  it('blocks another learner from abandoning your session (NFR-05)', async () => {
    await clearActiveSession();
    await openHiraganaVowels();
    const create = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ strategy: 'adaptive' });
    const sessionId: string = create.body.sessionId;

    currentIdentity = {
      clerkUserId: 'clerk_bob',
      email: 'bob@example.com',
      displayName: 'Bob',
    };
    const res = await request(app)
      .post(`/api/v1/practice/sessions/${sessionId}/abandon`)
      .send({});
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
  });
});

describe('dashboard', () => {
  // Runs after the practice flow, so Alice has answered at least one question.
  it('returns a summary that matches the shared contract (FR-50, FR-51)', async () => {
    // History lists finished sessions only, so finish one focused session.
    const create = await request(app)
      .post('/api/v1/practice/sessions')
      .send({ focusSkillId: 'n5-food' });
    const q0 = create.body.questions[0];
    await request(app)
      .post(`/api/v1/practice/sessions/${create.body.sessionId}/answers`)
      .send({ questionId: q0._id, selectedOption: q0.options[0], responseTimeMs: 2500 });
    await request(app).post(`/api/v1/practice/sessions/${create.body.sessionId}/finish`).send({});

    const res = await request(app).get('/api/v1/dashboard/summary');
    expect(res.status).toBe(200);
    const body = DashboardSummaryResponse.parse(res.body);
    expect(body.highlights.activity).toHaveLength(56);
    expect(body.highlights.questionsThisWeek).toBeGreaterThan(0);
    expect(body.highlights.streakDays).toBeGreaterThanOrEqual(1);
    expect(body.learningHistory.data.some((s) => s.focusSkillId === 'n5-food')).toBe(true);
  });

  it('returns next-up items (FR-52)', async () => {
    const res = await request(app).get('/api/v1/dashboard/next-up');
    expect(res.status).toBe(200);
    NextUpResponse.parse(res.body);
  });

  it('returns a retention projection (FR-53)', async () => {
    const res = await request(app).get('/api/v1/dashboard/projection');
    expect(res.status).toBe(200);
    const body = ProjectionResponse.parse(res.body);
    expect(body.days[0]).toBe(0);
    for (const c of body.concepts) {
      expect(c.points).toHaveLength(body.days.length);
      // Recall never rises without review.
      for (let i = 1; i < c.points.length; i++) {
        expect(c.points[i]).toBeLessThanOrEqual(c.points[i - 1]!);
      }
    }
  });

  it('returns every concept in the bank with the learner stats (pillar pages)', async () => {
    const res = await request(app).get('/api/v1/dashboard/items');
    expect(res.status).toBe(200);
    const body = ItemsResponse.parse(res.body);
    expect(body.items.length).toBeGreaterThan(0);
    // Unique per concept, and at least one answered item by now.
    expect(new Set(body.items.map((i) => i.conceptId)).size).toBe(body.items.length);
    const answered = body.items.filter((i) => i.attempts > 0);
    expect(answered.length).toBeGreaterThan(0);
    for (const i of answered) {
      expect(i.seen).toBe(true);
      expect(i.correct).toBeLessThanOrEqual(i.attempts);
    }
    for (const i of body.items.filter((x) => !x.seen)) expect(i.recall).toBeNull();
  });

  it('returns the Memory page: grouped items with replayed history (Memory pillar)', async () => {
    const res = await request(app).get('/api/v1/dashboard/memory');
    expect(res.status).toBe(200);
    const body = MemoryPageResponse.parse(res.body);
    expect(body.items.length).toBeGreaterThan(0);
    for (const i of body.items) {
      expect(i.history.length).toBe(i.attempts);
      expect(i.correct).toBeLessThanOrEqual(i.attempts);
      // The last replayed gap is the gap the scheduler stored.
      if (i.history.length) expect(i.history[i.history.length - 1]!.gapAfterDays).toBe(i.gapDays);
    }
    expect(body.exampleId).not.toBeNull();
  });

  it('returns the accuracy diagnosis (Accuracy & speed pillar)', async () => {
    const res = await request(app).get('/api/v1/dashboard/accuracy');
    expect(res.status).toBe(200);
    const body = AccuracyDiagnosisResponse.parse(res.body);
    expect(body.windowDays).toBe(7);
    // Every miss is assigned exactly one cause, so the buckets add up to misses.
    const causes =
      body.causes.confusion.count +
      body.causes.forgotten.count +
      body.causes.careless.count +
      body.causes.unlearned.count;
    expect(causes).toBe(body.misses);
    expect(body.recent.answers).toBeGreaterThanOrEqual(body.misses);
    expect(body.allTime.answers).toBeGreaterThanOrEqual(body.recent.answers);
    if (body.recent.correct > 0) {
      expect(body.recent.quickShare).not.toBeNull();
      expect(body.recent.quickShare!).toBeGreaterThanOrEqual(0);
      expect(body.recent.quickShare!).toBeLessThanOrEqual(100);
    }
    for (const cause of [
      body.causes.confusion,
      body.causes.forgotten,
      body.causes.careless,
      body.causes.unlearned,
      body.slow,
    ]) {
      expect(cause.previousCount).toBeGreaterThanOrEqual(0);
    }
    if (body.previous.answers === 0) {
      expect(body.causes.confusion.previousCount).toBe(0);
    }
    // The band follows the thresholds the response itself carries.
    if (body.band !== null && body.recent.accuracy !== null) {
      const expected =
        body.recent.accuracy >= body.rules.onTrackAt
          ? 'on_track'
          : body.recent.accuracy >= body.rules.watchAt
            ? 'watch'
            : 'needs_work';
      expect(body.band).toBe(expected);
    }
    // The hero line is oldest-first and carries right / total per day.
    for (let i = 1; i < body.daily.length; i += 1) {
      expect(body.daily[i]!.date >= body.daily[i - 1]!.date).toBe(true);
    }
    for (const day of body.daily) {
      expect(day.correct).toBeLessThanOrEqual(day.answered);
    }
  });

  it('returns a verdict for each pillar (dashboard + pillar pages)', async () => {
    const res = await request(app).get('/api/v1/dashboard/verdicts');
    expect(res.status).toBe(200);
    const body = VerdictsResponse.parse(res.body);
    // Alice has practised by now, so no pillar is still "new".
    expect(body.accuracy.status).not.toBe('new');
    expect(body.memory.seen).toBeGreaterThan(0);
    for (const v of Object.values(body)) expect(v.action.to.startsWith('/')).toBe(true);
  });

  it('falls back to the template insight without an API key (§6)', async () => {
    const res = await request(app).get('/api/v1/dashboard/insight');
    expect(res.status).toBe(200);
    const body = InsightResponse.parse(res.body);
    expect(body.source).toBe('template');
  });

  it('gives a brand-new learner an empty but valid dashboard', async () => {
    currentIdentity = { clerkUserId: 'clerk_carol', email: 'carol@example.com', displayName: 'Carol' };
    const summary = await request(app).get('/api/v1/dashboard/summary');
    expect(summary.status).toBe(200);
    const body = DashboardSummaryResponse.parse(summary.body);
    expect(body.highlights.streakDays).toBe(0);
    expect(body.learningHistory.data).toHaveLength(0);
    const projection = await request(app).get('/api/v1/dashboard/projection');
    expect(ProjectionResponse.parse(projection.body).concepts).toHaveLength(0);
  });
});

describe('habits calendar', () => {
  it('returns ~13 months of day rows, oldest first, ending today', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard/habits/calendar')
      .set('X-Time-Zone', 'Asia/Kuala_Lumpur');
    expect(res.status).toBe(200);
    const body = HabitCalendarResponse.parse(res.body);
    expect(body.days).toHaveLength(400);
    for (let i = 1; i < body.days.length; i += 1) {
      expect(body.days[i]!.date > body.days[i - 1]!.date).toBe(true);
    }
    expect(body.days.at(-1)!.date).toBe(body.to);
    expect(body.days[0]!.date).toBe(body.from);
    for (const day of body.days) {
      expect(day.correct).toBeLessThanOrEqual(day.questions);
      expect(day.sessions).toBeLessThanOrEqual(day.questions);
    }
    // Alice has answered by now, so the window has activity and a first day.
    expect(body.days.some((d) => d.questions > 0)).toBe(true);
    expect(body.firstActivity).not.toBeNull();
  });

  it("returns one day's sessions, topics and misses", async () => {
    const calendar = await request(app)
      .get('/api/v1/dashboard/habits/calendar')
      .set('X-Time-Zone', 'Asia/Kuala_Lumpur');
    const body = HabitCalendarResponse.parse(calendar.body);
    const day = [...body.days].reverse().find((d) => d.questions > 0)!;
    expect(day).toBeDefined();

    const res = await request(app)
      .get(`/api/v1/dashboard/habits/day/${day.date}`)
      .set('X-Time-Zone', 'Asia/Kuala_Lumpur');
    expect(res.status).toBe(200);
    const detail = HabitDayDetailResponse.parse(res.body);
    expect(detail.date).toBe(day.date);
    expect(detail.questions).toBe(day.questions);
    expect(detail.correct).toBe(day.correct);
    expect(detail.sessions.length).toBe(day.sessions);
    expect(detail.newQuestions + detail.reviewQuestions).toBe(detail.questions);
    expect(detail.topics.reduce((n, t) => n + t.questions, 0)).toBe(detail.questions);
    expect(detail.activeMs).toBeGreaterThan(0);
    // Every answer is sent in order, so the session view needs no second call.
    expect(detail.attempts).toHaveLength(detail.questions);
    expect(detail.attempts.reduce((n, a) => n + (a.correct ? 1 : 0), 0)).toBe(detail.correct);
    for (const a of detail.attempts) {
      expect(a.prompt).toBeTruthy();
      expect(a.sessionId).toBeTruthy();
      expect(a.answeredAt).toBeTruthy();
    }
    for (const s of detail.sessions) {
      expect(s.answered).toBeGreaterThan(0);
      expect(s.correct).toBeLessThanOrEqual(s.answered);
      expect(s.sessionId).toBeTruthy();
      expect(['on_track', 'watch', 'needs_work']).toContain(s.band);
    }
    for (const t of detail.topics) {
      expect(t.correct).toBeLessThanOrEqual(t.questions);
      expect(['on_track', 'watch', 'needs_work']).toContain(t.band);
    }
    for (const m of detail.mistakes) {
      expect(m.count).toBeGreaterThan(0);
    }
  });

  it('rejects a malformed day', async () => {
    const res = await request(app).get('/api/v1/dashboard/habits/day/not-a-date');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
  });
});

describe('home data', () => {
  it('returns one coherent today plan', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard/today')
      .set('X-Time-Zone', 'Asia/Kuala_Lumpur');
    expect(res.status).toBe(200);
    const body = TodayPlan.parse(res.body);
    expect(['reviews', 'lesson', 'done', 'rest']).toContain(body.state);
    // The profile goal is carried into the one daily plan (FR-03).
    expect(body.dailyGoal).toBe(20);
    expect(body.overdue).toBeLessThanOrEqual(body.due);
    // The state is the machine: reviews exactly when something is due.
    expect(body.state === 'reviews').toBe(body.due > 0);
    expect(body.plannedReviews).toBeLessThanOrEqual(body.due);
    expect(body.plannedReviews).toBeLessThanOrEqual(10);
    if (body.due === 0) expect(body.estimateMinutes).toBe(0);
    if (body.lesson) {
      expect(body.lesson.questions).toBeLessThanOrEqual(5);
      expect(body.lesson.minutes).toBeGreaterThan(0);
    }
    if (body.reviewTopic) {
      expect(body.reviewTopic.due).toBeGreaterThan(0);
      expect(body.reviewTopic.due).toBeLessThanOrEqual(body.due);
    }
  });

  it('persists the coach note and caps manual regeneration at two a day', async () => {
    const a = await request(app)
      .get('/api/v1/dashboard/coach')
      .set('X-Time-Zone', 'Asia/Kuala_Lumpur');
    expect(a.status).toBe(200);
    const first = CoachNoteResponse.parse(a.body);

    // A reload reads the stored note: same timestamp, no new generation.
    const b = await request(app)
      .get('/api/v1/dashboard/coach')
      .set('X-Time-Zone', 'Asia/Kuala_Lumpur');
    expect(b.status).toBe(200);
    const second = CoachNoteResponse.parse(b.body);
    expect(second.generatedAt).toBe(first.generatedAt);
    expect(second.remainingRegenerations).toBe(first.remainingRegenerations);

    const r1 = await request(app).post('/api/v1/dashboard/coach/regenerate');
    expect(r1.status).toBe(200);
    expect(CoachNoteResponse.parse(r1.body).remainingRegenerations).toBe(1);

    const r2 = await request(app).post('/api/v1/dashboard/coach/regenerate');
    expect(r2.status).toBe(200);
    expect(CoachNoteResponse.parse(r2.body).remainingRegenerations).toBe(0);

    const r3 = await request(app).post('/api/v1/dashboard/coach/regenerate');
    expect(r3.status).toBe(409);
    expect(r3.body.error.code).toBe('regeneration_limit');
  });
});
