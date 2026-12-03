import { beforeEach, describe, expect, it } from 'vitest';
import type { DashboardSummaryResponse } from '@fyp/shared';
import { loadEnv, resetEnvCache } from '../src/config.js';
import {
  buildInsightInput,
  clearInsightCache,
  getInsight,
  parseInsight,
  sessionStreak,
  templateInsight,
  type FetchLike,
} from '../src/services/ai-insight.service.js';
import { containsModelTerms } from '../src/services/insight.service.js';

/** §6 AI insight service: input shaping, fallback, safety, caching. No network. */

const DAY = 86_400_000;
const now = new Date('2026-11-30T12:00:00Z');

function summary(partial: Partial<{ answered: number; days: number }> = {}): DashboardSummaryResponse {
  const days = partial.days ?? 3;
  const answered = partial.answered ?? 10;
  const history = Array.from({ length: answered > 0 ? days : 0 }, (_, k) => ({
    sessionId: `s${k}`,
    startedAt: new Date(now.getTime() - k * DAY).toISOString(),
    strategy: 'adaptive' as const,
    focusSkillId: null,
    answered,
    accuracy: 70,
  }));
  return {
    masteryOverTime: { sentence: '', data: [] },
    highlights: {
      streakDays: days,
      questionsThisWeek: answered * days,
      questionsLastWeek: 0,
      accuracyThisWeek: 70,
      accuracyLastWeek: null,
      activity: [],
    },
    overallAccuracy: {
      sentence: '',
      data: { percent: 72, trend: [{ date: 'a', value: 60 }, { date: 'b', value: 72 }] },
    },
    topicMastery: {
      sentence: '',
      data: [
        { skillId: 'hira-k', skillName: 'Hiragana K row', status: 'weak', percent: 30 },
        { skillId: 'hira-vowels', skillName: 'Hiragana vowels', status: 'mastered', percent: 97 },
        { skillId: 'hira-s', skillName: 'Hiragana S row', status: 'developing', percent: 60 },
        { skillId: 'n5-food', skillName: 'N5 food', status: 'not_started', percent: 0 },
      ],
    },
    retentionTrend: { sentence: '', data: [] },
    weakConcepts: {
      sentence: '',
      data: [
        { conceptId: 'kana-ki', skillId: 'kana-k', label: 'き (ki)', band: 'at_risk' },
        { conceptId: 'kana-su', skillId: 'kana-s', label: 'す (su)', band: 'fading' },
      ],
    },
    responseTime: { sentence: '', data: [{ date: 'a', value: 6000 }, { date: 'b', value: 4000 }] },
    revisionProgress: { sentence: '', data: { dueToday: 2, doneToday: 0, overdue: 1 } },
    learningHistory: { sentence: '', data: history },
  } as DashboardSummaryResponse;
}

function env(extra: Record<string, string> = {}) {
  resetEnvCache();
  return loadEnv({ MONGODB_URI: 'mongodb://x', ...extra } as NodeJS.ProcessEnv);
}

function fakeFetch(content: string, status = 200): { fn: FetchLike; calls: () => number; lastBody: () => any } {
  let calls = 0;
  let body: any;
  const fn: FetchLike = async (_url, init) => {
    calls += 1;
    body = JSON.parse(String(init.body));
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status });
  };
  return { fn, calls: () => calls, lastBody: () => body };
}

beforeEach(() => clearInsightCache());

describe('buildInsightInput', () => {
  it('sends only structured, learner-safe facts', () => {
    const i = buildInsightInput(summary(), now);
    expect(i.weakestTopics.map((t) => t.name)).toEqual(['Hiragana K row', 'Hiragana S row']);
    expect(i.atRiskConcepts).toEqual(['き (ki)']);
    expect(i.accuracyTrend).toBe('up');
    expect(i.responseTrend).toBe('faster');
    expect(i.sessionStreakDays).toBe(3);
    // No identity fields of any kind.
    const json = JSON.stringify(i);
    expect(json).not.toMatch(/email|displayName|userId|clerk/i);
  });
});

describe('sessionStreak', () => {
  it('counts consecutive days back from today, allowing today to be pending', () => {
    const d = (k: number) => new Date(now.getTime() - k * DAY);
    expect(sessionStreak([d(0), d(1), d(2)], now)).toBe(3);
    expect(sessionStreak([d(1), d(2)], now)).toBe(2);
    expect(sessionStreak([d(0), d(2)], now)).toBe(1);
    expect(sessionStreak([], now)).toBe(0);
  });
});

describe('templateInsight', () => {
  it('produces 1-3 sentences with no model terms, for new and active learners', () => {
    for (const s of [summary({ answered: 0 }), summary(), summary({ days: 1 })]) {
      const out = templateInsight(buildInsightInput(s, now));
      expect(out.length).toBeGreaterThanOrEqual(1);
      expect(out.length).toBeLessThanOrEqual(3);
      for (const line of out) expect(containsModelTerms(line)).toBe(false);
    }
  });
});

describe('parseInsight (output guard)', () => {
  it('strips list markers and keeps at most 3 sentences', () => {
    expect(parseInsight('- Great work.\n- Review き today.\n- Keep going! Extra.')).toEqual([
      'Great work.',
      'Review き today.',
      'Keep going!',
    ]);
  });
  it('rejects NFR-07 model terms, links, and empty output', () => {
    expect(parseInsight('Your recall probability is 0.4.')).toBeNull();
    expect(parseInsight('The algorithm thinks you are fine.')).toBeNull();
    expect(parseInsight('See https://example.com for more.')).toBeNull();
    expect(parseInsight('   ')).toBeNull();
  });
});

describe('getInsight', () => {
  it('uses the template and never calls out when no API key is set', async () => {
    const f = fakeFetch('Should not be used.');
    const r = await getInsight('u1', summary(), env(), now, f.fn);
    expect(r.source).toBe('template');
    expect(f.calls()).toBe(0);
  });

  it('returns the AI text when the call succeeds, and caches it for the day', async () => {
    const f = fakeFetch('Nice progress this week. Review き (ki) today to keep it fresh.');
    const e = env({ OPENROUTER_API_KEY: 'test-key' });
    const r1 = await getInsight('u1', summary(), e, now, f.fn);
    const r2 = await getInsight('u1', summary(), e, now, f.fn);
    expect(r1.source).toBe('ai');
    expect(r1.sentences).toHaveLength(2);
    expect(r2).toEqual(r1);
    expect(f.calls()).toBe(1);
    expect(f.lastBody().model).toBe('openai/gpt-4o-mini');
  });

  it('falls back to the template on HTTP error, and retries next time', async () => {
    const bad = fakeFetch('x', 500);
    const e = env({ OPENROUTER_API_KEY: 'test-key' });
    const r = await getInsight('u1', summary(), e, now, bad.fn);
    expect(r.source).toBe('template');
    await getInsight('u1', summary(), e, now, bad.fn);
    expect(bad.calls()).toBe(2);
  });

  it('falls back when the model output breaks NFR-07', async () => {
    const f = fakeFetch('Your BKT mastery probability is 0.3.');
    const r = await getInsight('u1', summary(), env({ OPENROUTER_API_KEY: 'k' }), now, f.fn);
    expect(r.source).toBe('template');
  });

  it('falls back on timeout', async () => {
    const slow: FetchLike = (_u, init) =>
      new Promise((_res, rej) => {
        init.signal?.addEventListener('abort', () => rej(new Error('aborted')));
      });
    const r = await getInsight(
      'u1', summary(), env({ OPENROUTER_API_KEY: 'k', INSIGHT_TIMEOUT_MS: '30' }), now, slow,
    );
    expect(r.source).toBe('template');
  });

  it('skips the LLM for a learner with no history', async () => {
    const f = fakeFetch('Hello.');
    const r = await getInsight('u1', summary({ answered: 0 }), env({ OPENROUTER_API_KEY: 'k' }), now, f.fn);
    expect(r.source).toBe('template');
    expect(f.calls()).toBe(0);
  });
});
