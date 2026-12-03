import type { DashboardSummaryResponse, InsightResponse } from '@fyp/shared';
import type { Env } from '../config.js';
import { responseDirection, seriesDirection } from './dashboard.service.js';
import { containsModelTerms } from './insight.service.js';

/**
 * AI insight service (SPEC.md §6, IR §2.3.5). The ONLY code that calls the LLM.
 *
 * - Input: a structured summary only (accuracy, weakest 3 skills, at-risk
 *   concepts, session streak, response-time trend). No name, email or raw
 *   attempt log is ever sent.
 * - Output: 2-3 short plain-language sentences.
 * - Model: OpenRouter, model name from configuration.
 * - Caching: one insight per learner per day (in-process).
 * - Fallback: no key, a timeout (default 5 s), an HTTP error, unusable output,
 *   or output that breaks NFR-07 all fall back to a deterministic template
 *   built from the same summary. The dashboard never waits on or fails
 *   because of the LLM (NFR-03).
 * - Boundary: the LLM only explains. It never selects questions or changes
 *   any model state; nothing it returns is written anywhere.
 */

/** The structured summary sent to the LLM (and used by the template). */
export interface InsightInput {
  accuracyPercent: number;
  accuracyTrend: 'up' | 'down' | 'flat';
  answeredTotal: number;
  /** Weakest practised topics, lowest mastery first (max 3). */
  weakestTopics: Array<{ name: string; masteryPercent: number }>;
  /** Concepts most at risk of being forgotten (max 5), learner-safe labels. */
  atRiskConcepts: string[];
  /** Consecutive days, ending today or yesterday, with a finished session. */
  sessionStreakDays: number;
  responseTrend: 'faster' | 'slower' | 'flat';
  dueToday: number;
  overdue: number;
  /** Pillar verdicts that need attention (headline + meaning), if any. */
  needsAttention?: string[];
}

const DAY_MS = 86_400_000;

/** Pure: derive the LLM input from the dashboard summary the learner already sees. */
export function buildInsightInput(s: DashboardSummaryResponse, now = new Date()): InsightInput {
  const weakestTopics = s.topicMastery.data
    .filter((b) => b.status === 'weak' || b.status === 'developing')
    .sort((a, b) => a.percent - b.percent)
    .slice(0, 3)
    .map((b) => ({ name: b.skillName, masteryPercent: b.percent }));

  const atRiskConcepts = s.weakConcepts.data
    .filter((w) => w.band === 'at_risk')
    .slice(0, 5)
    .map((w) => w.label);

  const answeredTotal = s.learningHistory.data.reduce((n, h) => n + h.answered, 0);

  return {
    accuracyPercent: s.overallAccuracy.data.percent,
    accuracyTrend: seriesDirection(s.overallAccuracy.data.trend),
    answeredTotal,
    weakestTopics,
    atRiskConcepts,
    sessionStreakDays: sessionStreak(
      s.learningHistory.data.map((h) => new Date(h.startedAt)),
      now,
    ),
    responseTrend: responseDirection(s.responseTime.data),
    dueToday: s.revisionProgress.data.dueToday,
    overdue: s.revisionProgress.data.overdue,
  };
}

/** Pure: consecutive local days with a session, counting back from today. */
export function sessionStreak(sessionDates: Date[], now = new Date()): number {
  const dayIndex = (d: Date) =>
    Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / DAY_MS);
  const days = new Set(sessionDates.map(dayIndex));
  let cursor = dayIndex(now);
  // A streak still counts if today's session hasn't happened yet.
  if (!days.has(cursor)) cursor -= 1;
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor -= 1;
  }
  return streak;
}

/** Pure: the deterministic fallback, from the same input the LLM would see. */
export function templateInsight(i: InsightInput): string[] {
  if (i.answeredTotal === 0) {
    return [
      'Welcome! Start with a short lesson, then a practice session.',
      'After a few sessions you will see personal tips here.',
    ];
  }
  const out: string[] = [];

  if (i.accuracyTrend === 'up') out.push(`You are getting ${i.accuracyPercent}% right and improving.`);
  else if (i.accuracyTrend === 'down')
    out.push(`You are getting ${i.accuracyPercent}% right, a little lower than before. Short, regular sessions help.`);
  else out.push(`You are getting ${i.accuracyPercent}% of questions right.`);

  if (i.overdue > 0 || i.dueToday > 0) {
    const n = i.overdue + i.dueToday;
    const focus = i.atRiskConcepts[0] ? `, starting with ${i.atRiskConcepts[0]}` : '';
    out.push(`You have ${n} ${n === 1 ? 'item' : 'items'} to review today${focus}.`);
  } else if (i.weakestTopics[0]) {
    out.push(`${i.weakestTopics[0].name} needs the most practice right now.`);
  }

  if (i.sessionStreakDays >= 2) out.push(`You have practised ${i.sessionStreakDays} days in a row. Keep it going!`);
  else if (i.responseTrend === 'faster') out.push('You are answering faster than before, a sign things are sticking.');
  else out.push('A short session every day works better than one long one.');

  return out.slice(0, 3);
}

const SYSTEM_PROMPT = [
  'You are a friendly Japanese tutor writing a short note on a learner\'s progress dashboard.',
  'Write 2 or 3 short sentences, each under 25 words, in plain English.',
  'Use only the facts in the JSON. Do not invent numbers or topics.',
  'The learner already sees their numbers on the page, so do not restate them. Interpret instead: say what the facts mean for them and what to do next.',
  'If "needsAttention" is present, those are the areas the page has flagged: pick the most important one and explain why it matters, in your own words.',
  'Give one concrete next step, naming a topic or item from the JSON. Be encouraging but honest.',
  'Never mention probabilities, algorithms, models, scores out of 1, or technical terms.',
  'Reply with the sentences only: no greeting, no list markers, no quotes.',
].join(' ');

/** Pure: turn raw LLM text into 2-3 safe sentences, or null if unusable. */
export function parseInsight(text: string): string[] | null {
  const cleaned = text
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
    .join(' ')
    .replace(/^["']|["']$/g, '')
    .trim();
  if (!cleaned || cleaned.length > 600) return null;
  if (containsModelTerms(cleaned)) return null; // NFR-07 guard
  if (/https?:\/\//i.test(cleaned)) return null; // no links in learner text

  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (sentences.length === 0) return null;
  return sentences.slice(0, 3);
}

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/** One OpenRouter chat completion; throws on HTTP error or timeout. */
async function callOpenRouter(
  input: InsightInput,
  env: Env,
  fetchImpl: FetchLike,
): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), env.INSIGHT_TIMEOUT_MS);
  try {
    const res = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
        'X-Title': 'Adaptive Learning FYP',
      },
      body: JSON.stringify({
        model: env.OPENROUTER_MODEL,
        temperature: 0.4,
        max_tokens: 160,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: JSON.stringify(input) },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenRouter HTTP ${res.status}`);
    const body = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = body.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new Error('OpenRouter: no content');
    return content;
  } finally {
    clearTimeout(timer);
  }
}

// ---- One insight per learner per day (in-process cache) -------------------
const MAX_CACHE = 1000;
const cache = new Map<string, InsightResponse>();

function cacheKey(userId: string, now: Date): string {
  return `${userId}:${now.toISOString().slice(0, 10)}`;
}

/** For tests. */
export function clearInsightCache(): void {
  cache.clear();
}

/**
 * Get today's insight for a learner. `fetchImpl` is injectable so tests never
 * touch the network.
 */
export async function getInsight(
  userId: string,
  summary: DashboardSummaryResponse,
  env: Env,
  now = new Date(),
  fetchImpl: FetchLike = fetch,
  /** Pillar verdicts that need attention, as plain sentences (optional). */
  focus: string[] = [],
): Promise<InsightResponse> {
  const key = cacheKey(userId, now);
  const hit = cache.get(key);
  if (hit) return hit;

  const input: InsightInput = { ...buildInsightInput(summary, now), ...(focus.length ? { needsAttention: focus.slice(0, 4) } : {}) };
  let result: InsightResponse = {
    sentences: templateInsight(input),
    source: 'template',
    generatedAt: now.toISOString(),
  };

  // Brand-new learners get the template: nothing to analyse yet, no API cost.
  if (env.OPENROUTER_API_KEY && input.answeredTotal > 0) {
    try {
      const parsed = parseInsight(await callOpenRouter(input, env, fetchImpl));
      if (parsed) result = { sentences: parsed, source: 'ai', generatedAt: now.toISOString() };
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn('AI insight fell back to template:', (err as Error).message);
    }
  }

  // Cache only AI results and empty-history templates, so a transient
  // failure is retried on the next dashboard load rather than stuck all day.
  if (result.source === 'ai' || input.answeredTotal === 0 || !env.OPENROUTER_API_KEY) {
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
    cache.set(key, result);
  }
  return result;
}
