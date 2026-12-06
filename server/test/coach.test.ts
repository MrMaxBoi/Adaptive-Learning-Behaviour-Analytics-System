import { describe, expect, it } from 'vitest';
import { buildCoachNote, fingerprintOf, MAX_REGENERATIONS } from '../src/services/coach.service.js';

/** The coach's note is rules-based and persisted; these test the pure half. */

const base = {
  dayKey: '2026-12-06',
  due: 12,
  overdue: 3,
  doneToday: 0,
  streakDays: 5,
  reviewTopic: { skillId: 'hira-n', name: 'Hiragana N row', due: 10 },
  lesson: { skillId: 'hira-t', name: 'Hiragana T row', questions: 5, minutes: 2 },
  weakest: { skillId: 'hira-n', name: 'Hiragana N row', mastery: 35 },
};

describe('buildCoachNote', () => {
  it('puts the review first and explains why', () => {
    const note = buildCoachNote(base);
    expect(note.headline).toBe('Start with Hiragana N row.');
    expect(note.picks[0]?.kind).toBe('review');
    expect(note.picks[0]?.meta).toBe('10 due');
    expect(note.evidence).toContain('12 due today');
    expect(note.evidence).toContain('10 in Hiragana N row');
  });

  it('does not repeat the review topic as a drill', () => {
    const note = buildCoachNote(base);
    expect(note.picks.map((p) => p.kind)).toEqual(['review', 'lesson']);
  });

  it('opens with the lesson once reviews are clear', () => {
    const note = buildCoachNote({
      ...base,
      due: 0,
      overdue: 0,
      reviewTopic: null,
      weakest: { skillId: 'hira-k', name: 'Hiragana K row', mastery: 42 },
    });
    expect(note.headline).toBe('Open Hiragana T row next.');
    expect(note.picks[0]?.kind).toBe('lesson');
    expect(note.evidence).toContain('Reviews are clear');
    expect(note.picks.some((p) => p.kind === 'drill')).toBe(true);
  });

  it('says rest day when there is nothing to do', () => {
    const note = buildCoachNote({
      ...base,
      due: 0,
      overdue: 0,
      reviewTopic: null,
      lesson: null,
      doneToday: 0,
      weakest: null,
    });
    expect(note.headline).toBe('Rest day.');
    expect(note.picks).toHaveLength(0);
    expect(note.evidence).toContain('Nothing is due right now');
  });

  it('caps the strand at three picks', () => {
    const note = buildCoachNote(base);
    expect(note.picks.length).toBeLessThanOrEqual(3);
  });
});

describe('fingerprintOf', () => {
  const fp = (patch: Partial<Parameters<typeof fingerprintOf>[0]> = {}) =>
    fingerprintOf({
      dayKey: base.dayKey,
      due: base.due,
      overdue: base.overdue,
      reviewTopic: base.reviewTopic,
      lesson: base.lesson,
      weakest: base.weakest,
      newContentToday: 0,
      lastFinishedSessionId: 's1',
      ...patch,
    });

  it('is stable for the same state', () => {
    expect(fp()).toBe(fp());
  });

  it('changes when the day changes', () => {
    expect(fp({ dayKey: '2026-12-07' })).not.toBe(fp());
  });

  it('changes when a new answer moves the due bucket', () => {
    expect(fp({ due: 4 })).not.toBe(fp());
  });

  it('changes when a session finishes', () => {
    expect(fp({ lastFinishedSessionId: 's2' })).not.toBe(fp());
  });

  it('has a two-regeneration daily budget', () => {
    expect(MAX_REGENERATIONS).toBe(2);
  });
});
