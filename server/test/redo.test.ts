import { describe, expect, it } from 'vitest';
import { redoPlan } from '../src/services/practice.service.js';

const at = (minute: number) => new Date(2026, 0, 1, 10, minute);

/**
 * The summary's redo replays a finished session's misses. `redoPlan` is the
 * pure choice of which questions those are; the service wraps it in ownership
 * and refusals (see api.integration.test.ts).
 */
describe('redoPlan', () => {
  it('keeps only the concepts whose last answer was wrong, in answer order', () => {
    const plan = redoPlan([
      { conceptId: 'a', questionId: 'qa', correct: false, answeredAt: at(0) },
      { conceptId: 'b', questionId: 'qb', correct: true, answeredAt: at(1) },
      { conceptId: 'c', questionId: 'qc', correct: false, answeredAt: at(2) },
    ]);
    expect(plan).toEqual([
      { questionId: 'qa', reason: 'redo' },
      { questionId: 'qc', reason: 'redo' },
    ]);
  });

  it('drops a concept that was answered right later in the same session', () => {
    const plan = redoPlan([
      { conceptId: 'a', questionId: 'qa1', correct: false, answeredAt: at(0) },
      { conceptId: 'a', questionId: 'qa2', correct: true, answeredAt: at(1) },
    ]);
    expect(plan).toEqual([]);
  });

  it('asks a concept once, using its latest question', () => {
    const plan = redoPlan([
      { conceptId: 'a', questionId: 'qa1', correct: false, answeredAt: at(0) },
      { conceptId: 'a', questionId: 'qa2', correct: false, answeredAt: at(1) },
    ]);
    expect(plan).toHaveLength(1);
    expect(plan[0]!.questionId).toBe('qa2');
  });
});
