import type {
  FinishSessionResponse,
  MemoryPageResponse,
  SkillIntro,
  StrategyName,
  TopicOption,
} from '@fyp/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApi } from '../api/hooks.js';
import { IntroLesson } from '../components/IntroLesson.js';
import { ItemSheet } from '../components/memory.js';
import { InfoButton } from '../components/MetricCard.js';
import { STATUS_LABEL } from '../components/metrics.js';
import { AdaptedLine, EngineSummary, QuestionSheet, ReasonChip, itemName } from '../components/practiceEngine.js';
import { QuestionBody } from '../components/questionTypes.js';
import { TopicMedal } from '../components/topics.js';
import { usePractice } from '../store/practice.js';
import { useVerdicts } from './progress/queries.js';

/**
 * The static baseline (§8) stays in the API for the evaluation, but real
 * learners don't see it unless VITE_SHOW_BASELINE=true, so their data is not
 * mixed with baseline sessions.
 */
const SHOW_BASELINE = import.meta.env.VITE_SHOW_BASELINE === 'true';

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
  /** Topic focus: null = all topics. `?focus=<skillId>` (from the dashboard) preselects one. */
  const [params, setParams] = useSearchParams();
  const [focus, setFocus] = useState<string | null>(() => params.get('focus'));
  /** `?lesson=1` (from a topic page) replays that topic's lesson once. */
  const [replayLesson, setReplayLesson] = useState(() => params.get('lesson') === '1');
  /** `?start=1` (or any `?focus=` link) starts that topic directly; `?lesson=1` replays instead. */
  const [booting, setBooting] = useState(
    () => params.get('start') === '1' || (params.has('focus') && params.get('lesson') !== '1'),
  );
  const bootedRef = useRef(false);
  useEffect(() => {
    // Consume the param once so a later "All topics" choice isn't overridden.
    if (params.has('focus') || params.has('lesson') || params.has('start')) setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** An open topic lesson, plus the session to start when it ends. */
  const [lesson, setLesson] = useState<{
    skillId: string;
    name: string;
    intro: SkillIntro;
    then: StrategyName;
  } | null>(null);

  const queryClient = useQueryClient();
  const topics = useQuery({ queryKey: ['topics'], queryFn: () => api.getTopics() });
  const verdicts = useVerdicts();
  const focusTopic = focus ? topics.data?.topics.find((t) => t.skillId === focus) : undefined;
  const focusName = focus ? focusTopic?.name ?? focus : null;
  const uncoveredCount = topics.data?.uncoveredCount ?? 0;
  const recommendationId = verdicts.data?.topics.action.to.match(/[?&]focus=([^&]+)/)?.[1];
  const recommended =
    topics.data?.topics.find((t) => t.skillId === recommendationId) ??
    topics.data?.topics.find((t) => t.uncovered && t.dueCount > 0) ??
    topics.data?.topics.find((t) => !t.uncovered) ??
    topics.data?.topics[0];

  const current = questions[index];
  const isLast = index >= questions.length - 1;

  /**
   * The reason pop-up pauses the response timer (FR-11): time spent reading
   * why a question is here must not turn a right answer into a "slow" one.
   */
  const [whyOpen, setWhyOpen] = useState(false);
  const pausedMs = useRef(0);
  const pausedAt = useRef<number | null>(null);
  const openWhy = () => {
    if (!lastResult) pausedAt.current = Date.now();
    setWhyOpen(true);
  };
  const closeWhy = () => {
    if (pausedAt.current !== null) pausedMs.current += Date.now() - pausedAt.current;
    pausedAt.current = null;
    setWhyOpen(false);
  };
  /** After answering, "See its card" opens the item's full card from the Memory page. */
  const [cardOpen, setCardOpen] = useState(false);
  /** The idle page's two disclosures: Continue's "why", All topics' "what's inside". */
  const [panel, setPanel] = useState<'continue' | 'all' | null>(null);
  const memory = useQuery({
    queryKey: ['memory'],
    queryFn: () => api.getMemory(),
    enabled: cardOpen || panel === 'all',
  });
  const cardItem = cardOpen && current ? memory.data?.items.find((i) => i.conceptId === current.conceptId) ?? null : null;
  /** One-time hint by the chip, until the learner taps it once. */
  const [hintSeen, setHintSeen] = useState(() => localStorage.getItem('reasonHintSeen') === '1');

  // Stamp the render time whenever a fresh question appears (FR-11).
  useEffect(() => {
    if (current && !lastResult) {
      markShown();
      pausedMs.current = 0;
      pausedAt.current = null;
      setCardOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?._id, lastResult]);

  /**
   * Start button. A topic the learner hasn't uncovered opens its lesson first;
   * the lesson's last card (or Skip) then starts the session.
   */
  async function start(strategy: StrategyName) {
    if (focusTopic && !focusTopic.uncovered && focusTopic.hasIntro) {
      await openLesson(focusTopic.skillId, strategy);
      return;
    }
    await begin(strategy);
  }

  async function openLesson(skillId: string, then: StrategyName) {
    setError(null);
    setLoading(true);
    try {
      const res = await api.getIntro(skillId);
      if (res.intro) setLesson({ skillId, name: res.name, intro: res.intro, then });
      else await begin(then);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the lesson.');
    } finally {
      setLoading(false);
    }
  }

  // Replay requested from a topic page: open the lesson once topics have loaded.
  useEffect(() => {
    if (!replayLesson || !focusTopic) return;
    setReplayLesson(false);
    if (focusTopic.hasIntro) void openLesson(focusTopic.skillId, 'adaptive');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replayLesson, focusTopic]);

  // Arriving from a topic page with "Practise": start that topic straight away
  // (its lesson if it is new, a session if it is opened) instead of the picker.
  useEffect(() => {
    if (!booting || !topics.data || bootedRef.current) return;
    if (!focusTopic) {
      setBooting(false);
      return;
    }
    bootedRef.current = true;
    void start('adaptive').finally(() => setBooting(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booting, topics.data, focusTopic]);

  async function finishLesson() {
    if (!lesson) return;
    setLoading(true);
    try {
      await api.markIntroSeen(lesson.skillId);
      void queryClient.invalidateQueries({ queryKey: ['topics'] });
    } catch {
      // Not fatal: practice can still start; the topic stays "new" for now.
    }
    const then = lesson.then;
    setLesson(null);
    await begin(then);
  }

  /** Skip is navigation, not completion: nothing is recorded about the lesson. */
  async function skipLesson() {
    if (!lesson) return;
    const then = lesson.then;
    setLesson(null);
    await begin(then);
  }

  async function begin(strategy: StrategyName) {
    await beginWith(focus, strategy);
  }

  async function beginWith(skillId: string | null, strategy: StrategyName = 'adaptive') {
    setError(null);
    setLoading(true);
    setSummary(null);
    try {
      const res = await api.createSession(strategy, skillId);
      setFocus(skillId);
      startSession(res.sessionId, res.questions);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start a session.');
    } finally {
      setLoading(false);
    }
  }

  /** The Continue card: start the recommended topic, lesson first if it is new. */
  async function startTopic(topic: TopicOption) {
    setPanel(null);
    if (!topic.uncovered && topic.hasIntro) {
      setFocus(topic.skillId);
      await openLesson(topic.skillId, 'adaptive');
      return;
    }
    await beginWith(topic.skillId);
  }

  async function answer(option: string) {
    if (!sessionId || !current || submitting) return;
    const elapsed = questionShownAt ? Math.max(0, Date.now() - questionShownAt - pausedMs.current) : 0;
    setSubmitting(true);
    try {
      const res = await api.submitAnswer(sessionId, current._id, option, elapsed);
      recordResult(res, option);
      // The item's card ("See its card") should show this answer.
      void queryClient.invalidateQueries({ queryKey: ['memory'] });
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
        void queryClient.invalidateQueries({ queryKey: ['items'] });
        void queryClient.invalidateQueries({ queryKey: ['projection'] });
        void queryClient.invalidateQueries({ queryKey: ['verdicts'] });
        void queryClient.invalidateQueries({ queryKey: ['memory'] });
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not finish the session.');
      }
    } else {
      next();
    }
  }

  // ---- Render states --------------------------------------------------
  if (booting && !lesson && !current) {
    return (
      <section className="card">
        <h2>Getting your session ready…</h2>
        <p className="muted">Picking the questions you need right now.</p>
      </section>
    );
  }

  if (lesson) {
    return (
      <IntroLesson
        name={lesson.name}
        intro={lesson.intro}
        busy={loading}
        onDone={() => void finishLesson()}
        onSkip={() => void skipLesson()}
      />
    );
  }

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
        {summary.engine && <EngineSummary engine={summary.engine} />}
        <div className="row">
          <button className="primary" onClick={() => begin('adaptive')}>
            {focusName ? `Practise ${focusName} again` : 'Practise again'}
          </button>
          <button className="ghost" onClick={() => { setSummary(null); setFocus(null); }}>
            Choose another topic
          </button>
        </div>
      </section>
    );
  }

  if (!sessionId) {
    return (
      <div className="dash practice-home">
        <header className="dash-head dash-head-row">
          <h1>Practice</h1>
          <InfoButton
            title="Practice"
            info={{
              shows: 'Two ways to start: the topic the app recommends, or a mixed session.',
              read: (
                <>
                  <strong>Continue</strong> is the topic the app would pick next. <strong>All topics</strong> mixes
                  due reviews, weak spots and new items from the topics you have opened.
                </>
              ),
              todo: 'Pick either; both start at once, with a lesson first if the topic is new.',
            }}
          />
        </header>

        {error && <p className="error">{error}</p>}
        {topics.isLoading && <p className="muted">Loading topics…</p>}
        {topics.isError && <p className="error">Could not load topics.</p>}

        {recommended && (
          <section className="practice-card is-primary">
            <div className="practice-eyebrow">Continue</div>
            <div className="practice-topic">
              <TopicMedal topic={recommended} />
              <div className="practice-copy">
                <div className="practice-name">{recommended.name}</div>
                <div className="practice-line">{topicLine(recommended)}</div>
              </div>
            </div>
            <button
              className="primary practice-start"
              disabled={loading}
              onClick={() => void startTopic(recommended)}
            >
              {loading ? 'Starting…' : 'Practise →'}
            </button>
            <button
              type="button"
              className="practice-more"
              aria-expanded={panel === 'continue'}
              onClick={() => setPanel(panel === 'continue' ? null : 'continue')}
            >
              Why this one? <span aria-hidden="true">{panel === 'continue' ? '▴' : '▾'}</span>
            </button>
            {panel === 'continue' && (
              <div className="practice-detail">
                {verdicts.data?.topics.meaning && <p>{verdicts.data.topics.meaning}</p>}
                {verdicts.data?.topics.comparison && (
                  <p className="practice-note">{verdicts.data.topics.comparison}</p>
                )}
              </div>
            )}
          </section>
        )}

        <section className="practice-card">
          <div className="practice-eyebrow">Or</div>
          <div className="practice-topic">
            <div className="practice-stack" aria-hidden="true">
              <span>あ</span>
              <span>ア</span>
              <span>語</span>
            </div>
            <div className="practice-copy">
              <div className="practice-name">All topics</div>
              <div className="practice-line">
                {uncoveredCount > 0
                  ? memory.data
                    ? `${memory.data.session.size} questions · ${uncoveredCount} topics`
                    : `${uncoveredCount} topics opened`
                  : 'Open a lesson to unlock'}
              </div>
            </div>
          </div>
          <button
            className="practice-start is-alt"
            disabled={loading || uncoveredCount === 0}
            onClick={() => void beginWith(null)}
          >
            {loading ? 'Starting…' : 'Start mixed session →'}
          </button>
          {uncoveredCount > 0 ? (
            <>
              <button
                type="button"
                className="practice-more"
                aria-expanded={panel === 'all'}
                onClick={() => setPanel(panel === 'all' ? null : 'all')}
              >
                What&apos;s inside? <span aria-hidden="true">{panel === 'all' ? '▴' : '▾'}</span>
              </button>
              {panel === 'all' && (
                <div className="practice-detail">
                  {memory.isLoading && <p className="muted">Reading your mix…</p>}
                  {memory.isError && <p className="muted">Could not read the mix; you can still start.</p>}
                  {memory.data && (
                    <MixPreview session={memory.data.session} topics={topics.data?.topics ?? []} />
                  )}
                  {SHOW_BASELINE && (
                    <button
                      className="link-btn"
                      disabled={loading}
                      onClick={() => void beginWith(null, 'static')}
                      title="Research baseline: a fixed sequence, not chosen for you"
                    >
                      Start a baseline set (research)
                    </button>
                  )}
                </div>
              )}
            </>
          ) : (
            <p className="practice-line practice-locked">
              <Link to="/progress/topics">Open a lesson in Topics →</Link>
            </p>
          )}
        </section>
      </div>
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
  const ctx = current.context;
  // Pulse the chip only when the reason changes from the last question.
  const pulse = !!ctx && (index === 0 || questions[index - 1]?.context?.kind !== ctx.kind);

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
      <div className="prompt-row">
        <h2 className="prompt">{current.prompt}</h2>
        {ctx && (
          <ReasonChip
            ctx={ctx}
            pulse={pulse}
            onOpen={() => {
              // Before answering: the question-mode pop-up. After: the item's full card.
              if (lastResult) setCardOpen(true);
              else openWhy();
              if (!hintSeen) {
                localStorage.setItem('reasonHintSeen', '1');
                setHintSeen(true);
              }
            }}
          />
        )}
      </div>
      {ctx && !hintSeen && index === 0 && !lastResult && (
        <p className="reason-hint">Tap the icon to see why the app picked this question.</p>
      )}
      {error && <p className="error">{error}</p>}

      <QuestionBody
        question={current}
        result={lastResult}
        selected={selectedOption}
        disabled={submitting}
        onAnswer={(opt) => void answer(opt)}
      />

      {lastResult && (
        <div className={`feedback ${lastResult.correct ? 'ok' : 'no'}`}>
          <strong className="fb-title">
            <span className="fb-icon" aria-hidden="true">{lastResult.correct ? '✓' : '\u2715\uFE0E'}</span>
            {lastResult.correct ? 'Correct' : 'Not quite'}
          </strong>
          <p>{lastResult.explanation}</p>
          {lastResult.adapted && (
            <AdaptedLine name={itemName(current, lastResult)} adapted={lastResult.adapted} onOpen={() => setCardOpen(true)} />
          )}
          <button className="primary" onClick={advance}>
            {isLast ? 'Finish session' : 'Next question'}
          </button>
        </div>
      )}
      {whyOpen && ctx && <QuestionSheet question={current} onClose={closeWhy} />}
      {cardOpen && cardItem && <ItemSheet item={cardItem} onClose={() => setCardOpen(false)} actions={false} />}
    </section>
  );
}

/** The one-line status under a topic's name on the Practice cards. */
function topicLine(t: TopicOption): string {
  if (!t.uncovered) return 'New lesson';
  const bits = [STATUS_LABEL[t.status]];
  if (t.masteryPercent !== null) bits.push(`${t.masteryPercent}%`);
  if (t.dueCount > 0) bits.push(`${t.dueCount} due`);
  return bits.join(' · ');
}

const MIX_ROWS = [
  { key: 'review', label: 'due reviews', colour: 'var(--no)' },
  { key: 'weak', label: 'weak topics', colour: 'var(--warn)' },
  { key: 'new', label: 'new items', colour: 'var(--primary)' },
  { key: 'reinforcement', label: 'refreshers', colour: 'var(--ok)' },
] as const;

/** What the mixed session will contain, from the same planner the Memory page uses. */
function MixPreview({
  session,
  topics,
}: {
  session: MemoryPageResponse['session'];
  topics: TopicOption[];
}) {
  const mix = MIX_ROWS.filter((r) => session.shares[r.key] > 0);
  const opened = topics.filter((t) => t.uncovered);
  return (
    <>
      <div
        className="practice-mix"
        role="img"
        aria-label={mix.map((r) => `${Math.round(session.shares[r.key] * 100)}% ${r.label}`).join(', ')}
      >
        {mix.map((r) => (
          <span key={r.key} style={{ flexGrow: session.shares[r.key], background: r.colour }} />
        ))}
      </div>
      <div className="practice-legend">
        {mix.map((r) => (
          <span key={r.key}>
            <i style={{ background: r.colour }} />
            {Math.round(session.shares[r.key] * 100)}% {r.label}
          </span>
        ))}
      </div>
      {opened.length > 0 && (
        <div className="practice-faces" aria-label="Topics in this session">
          {opened.slice(0, 10).map((t) => (
            <TopicMedal key={t.skillId} topic={t} size="sm" />
          ))}
        </div>
      )}
    </>
  );
}
