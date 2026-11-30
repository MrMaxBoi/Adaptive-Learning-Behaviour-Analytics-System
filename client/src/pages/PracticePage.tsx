import type { FinishSessionResponse, StrategyName } from '@fyp/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useApi } from '../api/hooks.js';
import { TopicPicker } from '../components/TopicPicker.js';
import { usePractice } from '../store/practice.js';

/**
 * Practice screen (FR-10, FR-11, FR-12). Flow:
 *  1. Start a session (server plans the questions).
 *  2. Render each question; stamp render time for response-time measurement.
 *  3. On answer, send the elapsed ms; show immediate correct/explanation feedback.
 *  4. On the last question, finish the session and show a summary.
 */
export function PracticePage() {
  const api = useApi();
  const {
    sessionId,
    questions,
    index,
    questionShownAt,
    lastResult,
    selectedOption,
    answeredCount,
    startSession,
    markShown,
    recordResult,
    next,
    reset,
  } = usePractice();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [summary, setSummary] = useState<FinishSessionResponse | null>(null);
  /** Topic focus: null = all topics (the default smart session). */
  const [focus, setFocus] = useState<string | null>(null);

  const queryClient = useQueryClient();
  const topics = useQuery({ queryKey: ['topics'], queryFn: () => api.getTopics() });
  const focusName = focus
    ? topics.data?.topics.find((t) => t.skillId === focus)?.name ?? focus
    : null;

  const current = questions[index];
  const isLast = index >= questions.length - 1;

  // Stamp the render time whenever a fresh question appears (FR-11).
  useEffect(() => {
    if (current && !lastResult) markShown();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?._id, lastResult]);

  async function begin(strategy: StrategyName) {
    setError(null);
    setLoading(true);
    setSummary(null);
    try {
      const res = await api.createSession(strategy, focus);
      startSession(res.sessionId, res.questions);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start a session.');
    } finally {
      setLoading(false);
    }
  }

  async function answer(option: string) {
    if (!sessionId || !current || submitting) return;
    const elapsed = questionShownAt ? Date.now() - questionShownAt : 0;
    setSubmitting(true);
    try {
      const res = await api.submitAnswer(sessionId, current._id, option, elapsed);
      recordResult(res, option);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit your answer.');
    } finally {
      setSubmitting(false);
    }
  }

  async function advance() {
    if (!sessionId) return;
    if (isLast) {
      try {
        const s = await api.finishSession(sessionId);
        setSummary(s);
        reset();
        // Mastery and due counts changed; refresh the picker and dashboard.
        void queryClient.invalidateQueries({ queryKey: ['topics'] });
        void queryClient.invalidateQueries({ queryKey: ['summary'] });
        void queryClient.invalidateQueries({ queryKey: ['next-up'] });
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not finish the session.');
      }
    } else {
      next();
    }
  }

  // ---- Render states --------------------------------------------------
  if (summary) {
    const pct = summary.answered > 0 ? Math.round((summary.correct / summary.answered) * 100) : 0;
    return (
      <section className="card">
        <h2>Session complete</h2>
        <div className="summary-score">{pct}%</div>
        <p className="muted">
          You answered <strong>{summary.correct}</strong> of <strong>{summary.answered}</strong> correctly
          {focusName && <> in <strong>{focusName}</strong></>}.
        </p>
        <div className="row">
          <button className="primary" onClick={() => begin('adaptive')}>
            {focusName ? `Practise ${focusName} again` : 'Practise again'}
          </button>
          <button className="ghost" onClick={() => setSummary(null)}>
            Choose another topic
          </button>
        </div>
      </section>
    );
  }

  if (!sessionId) {
    return (
      <section className="card card-wide">
        <h2>What would you like to practise?</h2>
        <p className="muted">
          Pick a topic to focus on, or let the engine choose across everything. Either way it
          decides which questions you need most.
        </p>
        {error && <p className="error">{error}</p>}

        {topics.isLoading && <p className="muted">Loading topics…</p>}
        {topics.isError && <p className="error">Could not load topics. You can still start a session.</p>}
        {topics.data && (
          <TopicPicker topics={topics.data.topics} selected={focus} onSelect={setFocus} />
        )}

        <div className="row start-row">
          <button className="primary" disabled={loading} onClick={() => begin('adaptive')}>
            {loading ? 'Starting…' : focusName ? `Start ${focusName}` : 'Start a smart session'}
          </button>
          <button className="ghost" disabled={loading} onClick={() => begin('static')}>
            {focusName ? 'Standard set for this topic' : 'Start a standard set'}
          </button>
        </div>
      </section>
    );
  }

  if (!current) {
    return (
      <section className="card">
        <p>No questions in this session.</p>
        <button className="ghost" onClick={reset}>
          Back
        </button>
      </section>
    );
  }

  const pctThrough = Math.round(((index + (lastResult ? 1 : 0)) / questions.length) * 100);

  return (
    <section className="card">
      <div className="progress">
        <span>
          Question {index + 1} of {questions.length}
          {focusName && <span className="pill focus-pill">{focusName}</span>}
        </span>
        <span>{answeredCount} answered</span>
      </div>
      <div className="progress-bar">
        <span style={{ width: `${pctThrough}%` }} />
      </div>
      <h2 className="prompt">{current.prompt}</h2>
      {error && <p className="error">{error}</p>}

      <div className="options">
        {current.options.map((opt) => {
          // After answering: the correct answer is green; the learner's own
          // wrong pick is red; everything else is dimmed.
          let cls = 'option';
          if (lastResult) {
            if (opt === lastResult.correctAnswer) cls += ' correct';
            else if (opt === selectedOption) cls += ' wrong';
            else cls += ' dimmed';
          }
          return (
            <button
              key={opt}
              className={cls}
              disabled={!!lastResult || submitting}
              onClick={() => answer(opt)}
            >
              {opt}
            </button>
          );
        })}
      </div>

      {lastResult && (
        <div className={`feedback ${lastResult.correct ? 'ok' : 'no'}`}>
          <strong>{lastResult.correct ? '✓ Correct' : '✕ Not quite'}</strong>
          <p>{lastResult.explanation}</p>
          <button className="primary" onClick={advance}>
            {isLast ? 'Finish session' : 'Next question'}
          </button>
        </div>
      )}
    </section>
  );
}
