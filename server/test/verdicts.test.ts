import { describe, expect, it } from 'vitest';
import type { DashboardSummaryResponse, ItemDetail, TopicOption } from '@fyp/shared';
import { buildVerdicts, type VerdictInput } from '../src/services/verdict.service.js';
import { containsModelTerms } from '../src/services/insight.service.js';

/** Pillar verdicts: fixed thresholds, learner-safe wording. */

const DAY = 86_400_000;
const now = new Date(2026, 11, 3, 15, 0, 0);
const ago = (d: number) => new Date(now.getTime() - d * DAY);

function item(p: Partial<ItemDetail> & { conceptId: string }): ItemDetail {
  return {
    label: p.conceptId,
    skillId: 'hira-vowels',
    skillName: 'Hiragana vowels',
    seen: true,
    recall: 90,
    band: 'strong',
    lastSeenAt: ago(0).toISOString(),
    firstSeenAt: ago(5).toISOString(),
    fadesInDays: 10,
    dueInDays: 3,
    attempts: 2,
    correct: 2,
    accuracy: 100,
    medianResponseMs: 3000,
    ...p,
  };
}

function topic(p: Partial<TopicOption> & { skillId: string }): TopicOption {
  return {
    name: p.skillId,
    topic: 'hiragana',
    level: 1,
    status: 'not_started',
    masteryPercent: null,
    questionCount: 10,
    dueCount: 0,
    recommendedLater: false,
    uncovered: false,
    hasIntro: true,
    ...p,
  };
}

function activity(activeDaysAgo: number[]): DashboardSummaryResponse['highlights']['activity'] {
  return Array.from({ length: 56 }, (_, k) => {
    const daysAgo = 55 - k;
    return { date: `d${k}`, value: activeDaysAgo.includes(daysAgo) ? 10 : 0 };
  });
}

function input(p: Partial<VerdictInput> = {}): VerdictInput {
  return {
    items: [],
    topics: [topic({ skillId: 'hira-vowels' }), topic({ skillId: 'hira-k' })],
    attempts: [],
    highlights: {
      streakDays: 0,
      questionsThisWeek: 0,
      questionsLastWeek: 0,
      accuracyThisWeek: null,
      accuracyLastWeek: null,
      activity: activity([]),
    },
    overallAccuracy: 0,
    goal: null,
    doneToday: 0,
    due: 0,
    now,
    ...p,
  };
}

describe('buildVerdicts', () => {
  it('gives a brand-new learner "new" everywhere, with a start action', () => {
    const v = buildVerdicts(input());
    for (const x of Object.values(v)) {
      expect(x.status).toBe('new');
      expect(x.action.to).toMatch(/^\/practice/);
    }
  });

  it('memory: Act when 30%+ of items are at risk, with the studied-once comparison', () => {
    const items = [
      item({ conceptId: 'a' }),
      item({ conceptId: 'i', recall: 60, band: 'fading', fadesInDays: 2 }),
      item({ conceptId: 'u', recall: 20, band: 'at_risk', fadesInDays: 0, dueInDays: -2 }),
      // Seen today: studied once would still remember it.
      item({ conceptId: 'e', firstSeenAt: ago(0.2).toISOString() }),
    ];
    const m = buildVerdicts(input({ items })).memory;
    expect(m.status).toBe('watch'); // 1 of 4 = 25% at risk, 1 overdue
    expect(m.kept).toBe(3);
    expect(m.seen).toBe(4);
    expect(m.studiedOnce).toBe(1);
    expect(m.timeline.now.map((x) => x.label)).toEqual(['u']);
    expect(m.timeline.week.map((x) => x.label)).toEqual(['i']);
    expect(m.comparison).toContain('remember about 1 of these 4');

    const worse = buildVerdicts(
      input({ items: [...items, item({ conceptId: 'o', recall: 10, band: 'at_risk', fadesInDays: 0 })] }),
    ).memory;
    expect(worse.status).toBe('act'); // 2 of 5 = 40%
    expect(worse.action.label).toContain('2 slipping');
  });

  it('accuracy: Act on a topic under 50% right, using only topics with 5+ answers', () => {
    const items = [
      item({ conceptId: 'ka', skillId: 'hira-k', skillName: 'Hiragana K row', attempts: 6, correct: 2 }),
      item({ conceptId: 'a', attempts: 3, correct: 0 }), // too few answers to judge
    ];
    const attempts = [{ correct: true, answeredAt: ago(1) }];
    const a = buildVerdicts(input({ items, attempts, overallAccuracy: 60 })).accuracy;
    expect(a.status).toBe('act');
    expect(a.worst?.name).toBe('Hiragana K row');
    expect(a.action.to).toBe('/practice?focus=hira-k');
  });

  it('accuracy: compares with the first week once there is a week of history', () => {
    const attempts = [
      { correct: false, answeredAt: ago(10) },
      { correct: true, answeredAt: ago(9) },
      { correct: true, answeredAt: ago(1) },
    ];
    const a = buildVerdicts(input({ attempts, overallAccuracy: 67 })).accuracy;
    expect(a.firstWeek).toBe(50);
    expect(a.comparison).toContain('vs 50% in your first week');
  });

  it('habits: Act after 2+ days off with reviews waiting', () => {
    const attempts = [{ correct: true, answeredAt: ago(3) }];
    const items = [item({ conceptId: 'a', fadesInDays: 1 })];
    const h = buildVerdicts(input({ attempts, items, due: 4, highlights: { ...input().highlights, activity: activity([3]) } })).habits;
    expect(h.status).toBe('act');
    expect(h.headline).toBe('3 days without practice');
    expect(h.meaning).toContain('about 1 more item fade');
  });

  it('habits: Good when practising today and on 3+ of the last 7 days', () => {
    const attempts = [{ correct: true, answeredAt: now }];
    const h = buildVerdicts(
      input({ attempts, goal: 20, doneToday: 8, highlights: { ...input().highlights, activity: activity([0, 1, 3]) } }),
    ).habits;
    expect(h.status).toBe('good');
    expect(h.comparison).toBe('8 of your 20-question goal today.');
  });

  it('topics: pace from topics mastered so far; Act when a topic is stuck after 30 answers', () => {
    const topics = [
      topic({ skillId: 'hira-vowels', status: 'mastered', uncovered: true, masteryPercent: 97 }),
      topic({ skillId: 'hira-k', status: 'weak', uncovered: true, masteryPercent: 30 }),
      topic({ skillId: 'hira-s' }),
      topic({ skillId: 'hira-t' }),
    ];
    const attempts = [{ correct: true, answeredAt: ago(7) }];
    const t = buildVerdicts(input({ topics, attempts })).topics;
    expect(t.status).toBe('watch');
    expect(t.headline).toBe('1 of 2 opened topics mastered');
    // 1 topic in 7 days, 3 left: 21 days = 3 weeks.
    expect(t.paceWeeks).toBe(3);

    const items = [item({ conceptId: 'ka', skillId: 'hira-k', attempts: 30, correct: 10 })];
    expect(buildVerdicts(input({ topics, attempts, items })).topics.status).toBe('act');
  });

  it('never uses model terms in learner-facing text (NFR-07)', () => {
    const items = [item({ conceptId: 'u', recall: 20, band: 'at_risk', fadesInDays: 0, dueInDays: -2 })];
    const v = buildVerdicts(input({ items, attempts: [{ correct: false, answeredAt: ago(3) }], due: 2 }));
    for (const x of Object.values(v)) {
      for (const s of [x.headline, x.meaning, x.comparison ?? '', x.rule]) expect(containsModelTerms(s)).toBe(false);
    }
  });
});
