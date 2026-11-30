import type { PublicQuestion } from '@fyp/shared';
import { create } from 'zustand';

/**
 * Practice session UI state. Response time (FR-11) is measured client-side:
 * `questionShownAt` is stamped when a question renders, and the elapsed time to
 * submit is sent with the answer. The store holds no answers or correctness —
 * that comes from the server per submission.
 */
interface AnswerResult {
  correct: boolean;
  correctAnswer: string;
  explanation: string;
}

interface PracticeState {
  sessionId: string | null;
  questions: PublicQuestion[];
  index: number;
  questionShownAt: number | null;
  lastResult: AnswerResult | null;
  /** The option the learner picked for the current question (for highlighting). */
  selectedOption: string | null;
  answeredCount: number;
  correctCount: number;

  startSession: (sessionId: string, questions: PublicQuestion[]) => void;
  markShown: () => void;
  recordResult: (result: AnswerResult, selectedOption: string) => void;
  next: () => void;
  reset: () => void;
}

const EMPTY = {
  sessionId: null,
  questions: [] as PublicQuestion[],
  index: 0,
  questionShownAt: null,
  lastResult: null,
  selectedOption: null,
  answeredCount: 0,
  correctCount: 0,
};

export const usePractice = create<PracticeState>((set) => ({
  ...EMPTY,

  startSession: (sessionId, questions) =>
    set({ ...EMPTY, sessionId, questions }),
  markShown: () => set({ questionShownAt: Date.now() }),
  recordResult: (result, selectedOption) =>
    set((s) => ({
      lastResult: result,
      selectedOption,
      answeredCount: s.answeredCount + 1,
      correctCount: s.correctCount + (result.correct ? 1 : 0),
    })),
  next: () =>
    set((s) => ({ index: s.index + 1, lastResult: null, selectedOption: null, questionShownAt: null })),
  reset: () => set({ ...EMPTY }),
}));
