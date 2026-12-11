import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Express } from 'express';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { ClassLearnerDetailResponse, EducatorOverviewResponse } from '@fyp/shared';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ClerkIdentity } from '../src/middleware/auth.js';
import { createApp } from '../src/app.js';
import { loadEnv, resetEnvCache } from '../src/config.js';
import { loadContentFiles } from '../src/db/seed.js';
import { generateDemoClass } from '../src/db/demo.js';
import { AttemptModel, QuestionModel, SessionModel, SkillModel, UserModel } from '../src/db/models/index.js';

/**
 * Educator view (FR-54, NFR-05) and the demo-data generator, end to end
 * against an in-memory MongoDB.
 */

const __dirname = dirname(fileURLToPath(import.meta.url));
let mongo: MongoMemoryServer;
let app: Express;
let identity: ClerkIdentity;
const env = () => loadEnv({ MONGODB_URI: mongo.getUri() });

const as = (clerkUserId: string) => {
  identity = { clerkUserId, email: `${clerkUserId}@example.com`, displayName: clerkUserId };
};

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  resetEnvCache();
  app = createApp({ env: env(), resolve: () => identity });
  const { skills, questions } = await loadContentFiles(resolve(__dirname, '../../content'));
  await SkillModel.insertMany(skills);
  await QuestionModel.insertMany(questions);
}, 60_000);

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

describe('demo data + educator overview', () => {
  let demoIds: string[] = [];

  it('generates demo learners through the real practice service', async () => {
    // A real account that also receives history and must survive re-runs.
    as('clerk_real');
    await request(app).get('/api/v1/me');
    const real = await UserModel.findOne({ clerkUserId: 'clerk_real' }).lean();

    const r = await generateDemoClass({
      env: env(), classCode: 'demo', learners: 4, days: 7, seed: 7, extraUserIds: [String(real!._id)],
    });
    expect(r.learnerIds).toHaveLength(4);
    expect(r.sessions).toBeGreaterThanOrEqual(5); // every account practises on day one
    expect(r.answers).toBe(r.sessions * 10);
    demoIds = r.learnerIds;

    const realSessions = await SessionModel.countDocuments({ userId: real!._id });
    expect(realSessions).toBeGreaterThan(0);

    // Re-running replaces the demo learners and leaves the real account alone.
    const again = await generateDemoClass({ env: env(), classCode: 'DEMO', learners: 4, days: 7, seed: 7 });
    expect(await UserModel.countDocuments({ classCode: 'DEMO' })).toBe(4);
    expect(again.learnerIds.some((id) => demoIds.includes(id))).toBe(false);
    expect(await SessionModel.countDocuments({ userId: { $in: demoIds } })).toBe(0);
    expect(await SessionModel.countDocuments({ userId: real!._id })).toBe(realSessions);
    demoIds = again.learnerIds;
  }, 60_000);

  it('forbids learners (NFR-05)', async () => {
    as('clerk_learner');
    const res = await request(app).get('/api/v1/educator/classes/DEMO/overview');
    expect(res.status).toBe(403);
  });

  it('gives the class educator aggregates only', async () => {
    as('clerk_teacher');
    await request(app).get('/api/v1/me');
    await UserModel.updateOne({ clerkUserId: 'clerk_teacher' }, { role: 'educator', classCode: 'DEMO' });

    const res = await request(app).get('/api/v1/educator/classes/demo/overview');
    expect(res.status).toBe(200);
    const body = EducatorOverviewResponse.parse(res.body);
    expect(body.learnerCount).toBe(4); // the educator is not counted
    expect(body.stages.reduce((s, x) => s + x.learners, 0)).toBe(4);
    expect(body.accuracyTrend.length).toBeGreaterThan(0);
    expect(body.activeThisWeek).toBeGreaterThan(0);
    expect(body.weakSkills.length).toBeLessThanOrEqual(5);
    // No learner identifiers leave the server.
    const raw = JSON.stringify(res.body);
    for (const id of demoIds) expect(raw).not.toContain(id);
    expect(raw).not.toContain('@demo.invalid');
  });

  it("forbids an educator from reading another class", async () => {
    as('clerk_teacher');
    const res = await request(app).get('/api/v1/educator/classes/OTHER/overview');
    expect(res.status).toBe(403);
  });

  it("opens one learner's four pillars from a pseudonym", async () => {
    as('clerk_teacher');
    const overview = await request(app).get('/api/v1/educator/classes/DEMO/overview?period=4');
    const pseudonym = overview.body.perLearner[0].pseudonym as string;
    const res = await request(app).get(
      `/api/v1/educator/classes/DEMO/learners/${encodeURIComponent(pseudonym)}?period=4`,
    );
    expect(res.status).toBe(200);
    const body = ClassLearnerDetailResponse.parse(res.body);
    expect(body.pseudonym).toBe(pseudonym);
    expect(body.periodWeeks).toBe(4);
    expect(body.topics.length).toBeGreaterThan(0);
    expect(body.sentence.length).toBeGreaterThan(0);
    // The item-level view still never names the account.
    const raw = JSON.stringify(res.body);
    for (const id of demoIds) expect(raw).not.toContain(id);
    expect(raw).not.toContain('@demo.invalid');
  });

  it('does not resolve a pseudonym outside the class', async () => {
    as('clerk_teacher');
    const res = await request(app).get('/api/v1/educator/classes/DEMO/learners/learner-zzzz');
    expect(res.status).toBe(404);
  });

  it("forbids a learner opening a classmate's detail", async () => {
    as('clerk_learner');
    const res = await request(app).get('/api/v1/educator/classes/DEMO/learners/learner-zzzz');
    expect(res.status).toBe(403);
  });

  it("exports a learner's own attempts only (FR-56)", async () => {
    as('clerk_real');
    const real = await UserModel.findOne({ clerkUserId: 'clerk_real' }).lean();
    const res = await request(app).get('/api/v1/export/attempts.csv');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="my-attempts-/);
    const lines = res.text.trimEnd().split('\r\n');
    expect(lines[0]).toMatch(/^answered_at,learner,session,/);
    expect(lines.length - 1).toBe(await AttemptModel.countDocuments({ userId: real!._id }));
    expect(lines.slice(1).every((l) => l.split(',')[1] === 'me')).toBe(true);
    for (const id of demoIds) expect(res.text).not.toContain(id);
  });

  it('forbids learners from the class export', async () => {
    as('clerk_learner');
    const res = await request(app).get('/api/v1/export/classes/DEMO/attempts.csv');
    expect(res.status).toBe(403);
  });

  it('exports the educator\'s class with anonymous labels', async () => {
    as('clerk_teacher');
    const res = await request(app).get('/api/v1/export/classes/demo/attempts.csv');
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toMatch(/filename="class-DEMO-attempts-/);
    const rows = res.text.trimEnd().split('\r\n').slice(1).map((l) => l.split(','));
    expect(rows.length).toBe(await AttemptModel.countDocuments({ userId: { $in: demoIds } }));
    const labels = new Set(rows.map((r) => r[1]));
    expect([...labels].every((l) => /^learner-[1-4]$/.test(l!))).toBe(true);
    expect(rows.every((r) => /^s\d+$/.test(r[2]!))).toBe(true);
    expect(rows.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r[0]!))).toBe(true);
    for (const id of demoIds) expect(res.text).not.toContain(id);
    expect(res.text).not.toMatch(/@demo\.invalid|demo_|[0-9a-f]{24}/);
  });

  it('forbids an educator exporting another class', async () => {
    as('clerk_teacher');
    const res = await request(app).get('/api/v1/export/classes/OTHER/attempts.csv');
    expect(res.status).toBe(403);
  });

  it('stops an educator changing their own class code', async () => {
    as('clerk_teacher');
    const res = await request(app).patch('/api/v1/me').send({ classCode: 'OTHER' });
    expect(res.status).toBe(403);
    const me = await request(app).get('/api/v1/me');
    expect(me.body.classCode).toBe('DEMO');
  });
});
