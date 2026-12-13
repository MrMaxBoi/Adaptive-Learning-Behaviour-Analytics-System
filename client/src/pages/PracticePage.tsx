import type {
  ActiveSession,
  FinishSessionResponse,
  MemoryPageResponse,
  SkillIntro,
  StrategyName,
  TopicOption,
} from '@fyp/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiRequestError } from '../api/client.js';
import { useApi } from '../api/hooks.js';
import { IntroLesson } from '../components/IntroLesson.js';
import { ItemSheet } from '../components/memory.js';
import { InfoButton } from '../components/MetricCard.js';
import { Modal } from '../components/Modal.js';
import { STATUS_LABEL } from '../components/metrics.js';
import { AdaptedLine, EngineSummary, QuestionSheet, ReasonChip, itemName } from '../components/practiceEngine.js';
import { QuestionBody } from '../components/questionTypes.js';
import { TopicBadge, TopicMedal, topicStartLabel } from '../components/topics.js';
import { Icon } from '../components/ui/Icon.js';
import { PracticeSkeleton } from '../components/ui/Skeletons.js';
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
    hydrateSession,
    markShown,
    recordResult,
    next,
    reset,
  } = usePractice();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [summary, setSummary] = useState<FinishSessionResponse | null>(null);
  /** The session the summary belongs to, so its redo can name its misses. */
  const [finishedId, setFinishedId] = useState<string | null>(null);
  /** Topic focus: null = all topics. `?focus=<skillId>` (from the dashboard) preselects one. */
  const [params, setParams] = useSearchParams();
  const [focus, setFocus] = useState<string | null>(() => params.get('focus'));
  /** `?lesson=1` (from a topic page) replays that topic's lesson once. */
  const [replayLesson, setReplayLesson] = useState(() => params.get('lesson') === '1');
  /** `?start=1` (or any `?focus=` link) starts that topic directly; `?lesson=1` replays instead. */
  const [booting, setBooting] = useState(
    () => params.get('start') === '1' || (params.has('focus') && params.get('lesson') !== '1'),
  );
  /** `?start=1` with no topic (Home's "Start <n> reviews") starts a mixed session. */
  const [startMixed] = useState(() => params.get('start') === '1' && !params.has('focus'));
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

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const topics = useQuery({ queryKey: ['topics'], queryFn: () => api.getTopics() });
  /**
   * The server-side session left midway. This is what makes a reload or a
   * closed tab resume the same plan; the in-memory store alone cannot.
   */
  const active = useQuery({
    queryKey: ['active-session'],
    queryFn: () => api.getActiveSession(),
    enabled: !sessionId,
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const activeSession = !sessionId ? (active.data?.session ?? null) : null;
  /** Both start cards are held until the learner resumes or discards. */
  const sessionLocked = active.isLoading || !!activeSession;
  const verdicts = useVerdicts();
  const focusTopic = focus ? topics.data?.topics.find((t) => t.skillId === focus) : undefined;
  const focusName = focus
    ? (focusTopic?.name ?? activeSession?.focusName ?? focus)
    : null;
  const uncoveredCount = topics.data?.uncoveredCount ?? 0;
  /** The topic wall behind the mixed card's disclosure. */
  const hasOpenedTopics = topics.data?.topics.some((t) => t.uncovered) ?? false;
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
  const [panel, setPanel] = useState<'continue' | null>(null);
  /** Resuming and discarding the unfinished session. */
  const [discardOpen, setDiscardOpen] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  /** The question screen's X: leave while keeping the session resumable. */
  const [leaveOpen, setLeaveOpen] = useState(false);
  const memory = useQuery({
    queryKey: ['memory'],
    queryFn: () => api.getMemory(),
    // The mix preview is shown by default on the idle page; still lazily
    // fetched by the item card during a session.
    enabled: cardOpen || uncoveredCount > 0,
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
    if (sessionLocked) return;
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
    // Wait for the active-session check first: an unfinished session wins over
    // a fresh start, even when the link asked for a specific topic.
    if (active.isLoading) return;
    bootedRef.current = true;
    if (activeSession) {
      setBooting(false);
      setFocus(activeSession.focusSkillId);
      return;
    }
    if (!focusTopic && !startMixed) {
      setBooting(false);
      return;
    }
    void start('adaptive').finally(() => setBooting(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booting, topics.data, focusTopic, active.isLoading, activeSession]);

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

  /** X on the lesson: leave without recording a lesson or starting a session. */
  function exitLesson() {
    setLesson(null);
    setFocus(null);
    setError(null);
  }

  /** The session is over; drop it from the resume card immediately. */
  function clearActiveCache() {
    queryClient.setQueryData(['active-session'], { session: null });
  }

  /** Mastery and due counts changed; refresh every surface that reads them. */
  function refreshAfterSession() {
    for (const key of [
      'active-session',
      'topics',
      'summary',
      'items',
      'verdicts',
      'memory',
      'projection',
      'accuracy',
      'today',
      'coach',
    ]) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
  }

  /** Resume the server-held session at its first unanswered question. */
  function resume(s: ActiveSession) {
    setError(null);
    setSummary(null);
    setPanel(null);
    setFocus(s.focusSkillId);
    if (s.index >= s.questions.length) {
      void finishResumed(s.sessionId);
      return;
    }
    hydrateSession(s.sessionId, s.questions, s.index, s.answered, s.correct);
  }

  /** Every question was answered before the learner quit: close it and show the summary. */
  async function finishResumed(sessionId: string) {
    setLoading(true);
    try {
      const res = await api.finishSession(sessionId);
      setSummary(res);
      setFinishedId(sessionId);
      reset();
      clearActiveCache();
      refreshAfterSession();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not finish the session.');
    } finally {
      setLoading(false);
    }
  }

  async function discardSession() {
    if (!activeSession) return;
    setDiscarding(true);
    setError(null);
    try {
      await api.abandonSession(activeSession.sessionId);
      setDiscardOpen(false);
      setFocus(null);
      reset();
      clearActiveCache();
      refreshAfterSession();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not discard the session.');
    } finally {
      setDiscarding(false);
    }
  }

  /**
   * X on the question screen. A session with answers is kept so it can be
   * resumed; an empty one is dropped -- it has nothing to resume, and leaving
   * a ghost "session in progress" card was the bug. The server deletes a
   * zero-answer session on abandon, so nothing is stored.
   */
  async function leaveSession() {
    setLeaveOpen(false);
    const id = sessionId;
    const empty = answeredCount === 0;
    reset();
    setFocus(null);
    setSummary(null);
    if (id && empty) {
      try {
        await api.abandonSession(id);
      } catch {
        // Its card would let the learner discard it; nothing was answered.
      }
      clearActiveCache();
    }
    refreshAfterSession();
  }

  async function begin(strategy: StrategyName) {
    await beginWith(focus, strategy);
  }

  async function beginWith(skillId: string | null, strategy: StrategyName = 'adaptive') {
    setError(null);
    setLoading(true);
    setSummary(null);
    setFinishedId(null);
    try {
      const res = await api.createSession(strategy, skillId);
      setFocus(skillId);
      startSession(res.sessionId, res.questions);
    } catch (e) {
      // A dropped connection throws a TypeError ("Failed to fetch"); show the
      // written message rather than the browser's wording.
      setError(e instanceof ApiRequestError ? e.message : 'Could not start a session.');
    } finally {
      setLoading(false);
    }
  }

  /**
   * The summary's second look: the server replays the misses of `sourceId`,
   * so the client never has to remember which questions were wrong. The
   * summary stays on screen if the call fails, so its band is not lost.
   */
  async function beginRedo(sourceId: string) {
    setError(null);
    setLoading(true);
    try {
      const res = await api.createSession('adaptive', null, sourceId);
      setSummary(null);
      setFinishedId(null);
      setFocus(res.focusSkillId ?? null);
      startSession(res.sessionId, res.questions);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the redo.');
    } finally {
      setLoading(false);
    }
  }

  /** The Continue card: start the recommended topic, lesson first if it is new. */
  async function startTopic(topic: TopicOption) {
    setPanel(null);
    if (sessionLocked) return;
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
      setError(e instanceof ApiRequestError ? e.message : 'Could not submit your answer.');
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
        setFinishedId(sessionId);
        reset();
        clearActiveCache();
        refreshAfterSession();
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
      <div className="practice-loading">
        <section className="practice-head">
          <div>
            <span className="practice-eyebrow">Practice</span>
            <h1>Getting your session ready…</h1>
            <p className="practice-lead">Picking the questions you need right now.</p>
          </div>
        </section>
        <PracticeSkeleton />
      </div>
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
        onExit={exitLesson}
      />
    );
  }

  if (summary) {
    const pct = summary.answered > 0 ? Math.round((summary.correct / summary.answered) * 100) : 0;
    const verdict =
      summary.answered === 0
        ? 'No answers yet'
        : pct >= 80
          ? 'Strong session'
          : pct >= 50
            ? 'Progress made'
            : 'A tough set';
    const average = summary.avgResponseMs > 0 ? `${(summary.avgResponseMs / 1000).toFixed(1)}s` : '—';
    // The engine's reset list is exactly the set the server replays: concepts
    // whose last answer in this session was wrong. A redo of a redo is refused.
    const missed = summary.engine?.reset ?? [];
    const canRedo = summary.strategy !== 'redo' && missed.length > 0 && finishedId !== null;
    return (
      <section className="practice-summary">
        <header className="practice-summary-head">
          <div>
            <span className="practice-eyebrow">
              {summary.strategy === 'redo' ? 'Second look complete' : 'Session complete'}
            </span>
            <h1>{verdict}</h1>
            <p>
              {summary.correct} of {summary.answered} right
              {focusName ? ` · ${focusName}` : ''}.
            </p>
          </div>
          <div className="practice-summary-score">
            <b>{pct}%</b>
            <span>accuracy</span>
          </div>
        </header>
        <div className="practice-summary-stats">
          <div>
            <span>Right</span>
            <b>{summary.correct}</b>
          </div>
          <div>
            <span>Answers</span>
            <b>{summary.answered}</b>
          </div>
          <div>
            <span>Average</span>
            <b>{average}</b>
          </div>
        </div>
        {summary.engine && <EngineSummary engine={summary.engine} />}
        {error && <p className="error">{error}</p>}
        {canRedo && (
          <section className="practice-redo" aria-labelledby="practice-redo-title">
            <span className="practice-eyebrow">To fix</span>
            <h2 id="practice-redo-title" className="practice-redo-title">
              {missed.length === 1 ? 'One to take again.' : `${missed.length} to take again.`}
            </h2>
            <p className="practice-redo-lead">
              Only the ones you missed. Same questions, nothing new.
            </p>
            <div className="practice-redo-chips">
              {missed.slice(0, 6).map((name, k) => (
                <span key={`${name}-${k}`}>{name}</span>
              ))}
              {missed.length > 6 && <span className="is-more">+{missed.length - 6}</span>}
            </div>
            <button
              className="primary practice-cta"
              disabled={loading}
              onClick={() => {
                if (finishedId) void beginRedo(finishedId);
              }}
            >
              {loading
                ? 'Starting…'
                : missed.length === 1
                  ? 'Redo the one you missed →'
                  : `Redo the ${missed.length} you missed →`}
            </button>
          </section>
        )}
        {summary.strategy === 'redo' && missed.length > 0 && (
          <p className="practice-redo-note">
            Still {missed.length === 1 ? 'one' : missed.length} to fix.{' '}
            {missed.length === 1 ? 'It' : 'They'}&apos;ll be back tomorrow.
          </p>
        )}
        <div className="practice-summary-actions">
          <button className={canRedo ? 'ghost' : 'primary'} onClick={() => begin('adaptive')}>
            {focusName ? `Practise ${focusName} again` : 'Practise again'}
          </button>
          <button
            className="ghost"
            onClick={() => {
              setSummary(null);
              setFocus(null);
              navigate('/progress/topics');
            }}
          >
            Browse topics →
          </button>
        </div>
      </section>
    );
  }

  if (!sessionId) {
    const resumeTopic = activeSession?.focusSkillId
      ? topics.data?.topics.find((t) => t.skillId === activeSession.focusSkillId)
      : undefined;
    return (
      <div className="dash practice-home">
        <header className="practice-head">
          <div>
            <span className="practice-eyebrow">Practice</span>
            <h1>What to do next</h1>
            <p className="practice-lead">
              One session at a time. The app picks the questions closest to slipping.
            </p>
          </div>
          <InfoButton
            title="Practice"
            info={{
              shows: 'How to resume a session you left, or start a new one.',
              read: (
                <>
                  If you left a session midway, it appears at the top of this page: resume it, or discard
                  it first. <strong>Next up</strong> is the topic the app would pick next.{' '}
                  <strong>Mixed session</strong> draws due reviews, weak spots and new items from the topics
                  you have opened.
                </>
              ),
              todo: 'Pick either; a new topic starts with its lesson first.',
            }}
          />
        </header>

        {error && <p className="error">{error}</p>}
        {topics.isLoading && <p className="muted">Loading topics…</p>}
        {topics.isError && <p className="error">Could not load topics.</p>}

        {activeSession && (
          <section className="practice-resume">
            <div className="practice-resume-top">
              <span className="practice-eyebrow">Session in progress</span>
              <span className="practice-resume-count">
                {activeSession.answered} / {activeSession.questions.length}
              </span>
            </div>
            <div className="practice-topic">
              {resumeTopic ? (
                <TopicMedal topic={resumeTopic} />
              ) : (
                <div className="practice-stack" aria-hidden="true">
                  <span>あ</span>
                  <span>ア</span>
                  <span>語</span>
                </div>
              )}
              <div className="practice-copy">
                <h2 className="practice-name">{activeSession.focusName ?? 'Mixed session'}</h2>
                <p className="practice-line">
                  {Math.max(0, activeSession.questions.length - activeSession.answered)} left · answers saved
                </p>
              </div>
            </div>
            <div className="practice-progress" aria-hidden="true">
              <span
                style={{
                  width: `${Math.round(
                    (activeSession.answered / Math.max(1, activeSession.questions.length)) * 100,
                  )}%`,
                }}
              />
            </div>
            <div className="practice-resume-actions">
              <button
                className="primary practice-resume-btn"
                disabled={loading}
                onClick={() => resume(activeSession)}
              >
                {loading
                  ? 'Opening…'
                  : activeSession.index >= activeSession.questions.length
                    ? 'See summary →'
                    : 'Resume session →'}
              </button>
              <button
                type="button"
                className="practice-discard"
                onClick={() => setDiscardOpen(true)}
              >
                Discard
              </button>
            </div>
            <p className="practice-note">
              Your answers are saved. New sessions are paused until this one ends.
            </p>
          </section>
        )}

        {!activeSession && recommended && (
          <section className="practice-next">
            <div className="practice-next-head">
              <span className="practice-eyebrow">Next up</span>
              <span className="practice-next-state">{topicLine(recommended)}</span>
            </div>
            <div className="practice-next-main">
              <TopicMedal topic={recommended} />
              <div>
                <h2>{recommended.name}</h2>
                <p className="practice-next-reason">
                  {!recommended.uncovered && recommended.hasIntro
                    ? 'A short lesson comes first, then the questions.'
                    : recommended.dueCount > 0
                      ? 'Starts with the items closest to slipping.'
                      : 'A review to keep it from fading.'}
                </p>
              </div>
            </div>
            <button
              className="primary practice-cta"
              disabled={loading || sessionLocked}
              onClick={() => void startTopic(recommended)}
            >
              {loading ? 'Starting…' : topicStartLabel(recommended)}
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

        {!activeSession && !recommended && (
          <section className="practice-next practice-empty">
            <span className="practice-eyebrow">Start here</span>
            <h2>Nothing to practise yet</h2>
            <p className="practice-lead">
              Open a topic and its first lesson to add words to your deck.
            </p>
            <button className="primary practice-cta" onClick={() => navigate('/progress/topics')}>
              Browse topics →
            </button>
          </section>
        )}

        {!activeSession && uncoveredCount > 0 && (
          <>
            {/* The alternative is a peer of Next up, not a footnote: same card
                shell, its own details, a full-width action. The rule and the
                outline button keep Next up ranked first. */}
            {recommended && (
              <div className="practice-or" aria-hidden="true">
                <span>or</span>
              </div>
            )}
            <section className="practice-next practice-mixed-card">
              <div className="practice-next-head">
                <span className="practice-eyebrow">All topics</span>
                <span className="practice-next-state">
                  {memory.data
                    ? `${memory.data.session.size} questions`
                    : `${uncoveredCount} ${uncoveredCount === 1 ? 'topic' : 'topics'}`}
                </span>
              </div>
              <div className="practice-next-main">
                <div className="practice-stack" aria-hidden="true">
                  <span>あ</span>
                  <span>ア</span>
                  <span>語</span>
                </div>
                <div>
                  <h2>Mixed session</h2>
                  <p className="practice-next-reason">
                    {memory.data
                      ? `Due reviews, weak spots and new items from the ${uncoveredCount} ${
                          uncoveredCount === 1 ? 'topic' : 'topics'
                        } you've opened.`
                      : "Due reviews, weak spots and new items from the topics you've opened."}
                  </p>
                </div>
              </div>
              {memory.data && <MixBar session={memory.data.session} />}
              {memory.isLoading && <p className="practice-mixed-note">Reading your mix…</p>}
              {memory.isError && (
                <p className="practice-mixed-note">Could not read the mix; you can still start.</p>
              )}
              <button
                className="ghost practice-cta practice-mixed-cta"
                disabled={loading || sessionLocked}
                onClick={() => void beginWith(null)}
              >
                {loading ? 'Starting…' : 'Start mixed session →'}
              </button>
              {topics.data && hasOpenedTopics && (
                <details className="practice-mixed-topics">
                  <summary className="practice-more">
                    Which topics? <span aria-hidden="true">▾</span>
                  </summary>
                  <MixTopics
                    topics={topics.data.topics}
                    onOpenTopic={(t) =>
                      navigate(`/progress/topics/${t.skillId}`, { state: { from: 'practice' } })
                    }
                  />
                </details>
              )}
              {SHOW_BASELINE && (
                <button
                  className="link-btn"
                  disabled={loading || sessionLocked}
                  onClick={() => void beginWith(null, 'static')}
                  title="Research baseline: a fixed sequence, not chosen for you"
                >
                  Start a baseline set (research)
                </button>
              )}
            </section>
          </>
        )}

        {!activeSession && recommended && (
          <p className="practice-browse">
            <Link to="/progress/topics">Browse all topics →</Link>
          </p>
        )}

        {discardOpen && activeSession && (
          <Modal onClose={() => setDiscardOpen(false)} labelledBy="discard-session-title">
            <h3 id="discard-session-title">Discard this session?</h3>
            <p className="muted">
              Your {activeSession.answered === 1 ? 'answer is' : `${activeSession.answered} answers are`}{' '}
              already saved. The questions you haven&apos;t answered won&apos;t be asked.
            </p>
            <div className="row">
              <button
                className="primary"
                disabled={discarding}
                onClick={() => setDiscardOpen(false)}
              >
                Keep practising
              </button>
              <button
                className="ghost danger-btn"
                disabled={discarding}
                onClick={() => void discardSession()}
              >
                {discarding ? 'Discarding…' : 'Discard session'}
              </button>
            </div>
          </Modal>
        )}
      </div>
    );
  }

  if (!current) {
    return (
      <section className="practice-next practice-empty">
        <span className="practice-eyebrow">Practice</span>
        <h2>No questions in this session</h2>
        <p className="practice-lead">The plan came back empty. Start again from the Practice page.</p>
        <button className="primary practice-cta" onClick={reset}>
          Back to Practice
        </button>
      </section>
    );
  }

  const pctThrough = Math.round(((index + (lastResult ? 1 : 0)) / questions.length) * 100);
  const ctx = current.context;
  // Pulse the chip only when the reason changes from the last question.
  const pulse = !!ctx && (index === 0 || questions[index - 1]?.context?.kind !== ctx.kind);
  // The item card opened from this feedback shows the answer just given, and
  // the path it replaced. Only the practice card gets this; Memory stays clean.
  const outcome =
    lastResult?.adapted && ctx
      ? {
          actualDays: lastResult.adapted.gapAfter,
          otherDays: lastResult.correct ? ctx.ifWrongDays : ctx.ifRightDays,
          otherLabel: lastResult.correct ? 'If missed' : 'If right',
          correct: lastResult.correct,
        }
      : undefined;

  return (
    <section className={`practice-question ${lastResult ? 'has-advance' : ''}`}>
      <header className="practice-question-head">
        <span className="practice-eyebrow">
          {focusName ? `${focusName} · ` : ''}Question {index + 1} of {questions.length}
        </span>
        <div className="practice-question-meta">
          <span>{answeredCount} answered</span>
          <button
            type="button"
            className="session-exit"
            aria-label="Leave session"
            title="Leave session (your answers are saved)"
            disabled={submitting}
            onClick={() => setLeaveOpen(true)}
          >
            <Icon name="exit" size={17} />
          </button>
        </div>
      </header>
      <div className="practice-question-bar" aria-hidden="true">
        <span style={{ width: `${pctThrough}%` }} />
      </div>
      <div className="practice-prompt-row">
        <h2 className="practice-prompt">{current.prompt}</h2>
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
        <p className="reason-hint">Tap Why to see how this question was chosen.</p>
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
        <div className={`feedback ${lastResult.correct ? 'ok' : 'no'}`} aria-live="polite">
          <strong className="fb-title">
            <span className="fb-icon" aria-hidden="true">
              <Icon name={lastResult.correct ? 'check' : 'x'} size={13} strokeWidth={2.4} />
            </span>
            {lastResult.correct ? 'Correct' : 'Not quite'}
          </strong>
          <p>{lastResult.explanation}</p>
          {lastResult.adapted && (
            <AdaptedLine
              name={itemName(current, lastResult)}
              adapted={lastResult.adapted}
              ctx={ctx}
              onOpen={() => setCardOpen(true)}
            />
          )}
        </div>
      )}
      {lastResult &&
        createPortal(
          <div className="practice-advance">
            <span className="pa-count">
              {index + 1} / {questions.length}
            </span>
            <button className="primary" onClick={advance}>
              {isLast ? 'Finish session' : 'Next question →'}
            </button>
          </div>,
          document.body,
        )}
      {whyOpen && ctx && <QuestionSheet question={current} onClose={closeWhy} />}
      {cardOpen && cardItem && (
        <ItemSheet item={cardItem} onClose={() => setCardOpen(false)} actions={false} outcome={outcome} />
      )}
      {leaveOpen && (
        <Modal onClose={() => setLeaveOpen(false)} labelledBy="leave-session-title">
          <h3 id="leave-session-title">Leave this session?</h3>
          <p className="muted">
            Your answers are saved. Practice will show a Continue card so you can pick up here.
          </p>
          <div className="row">
            <button className="primary" onClick={() => setLeaveOpen(false)}>
              Keep practising
            </button>
            <button className="ghost" onClick={() => void leaveSession()}>
              Leave
            </button>
          </div>
        </Modal>
      )}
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

/** The mixed session's composition: one share rule, then its legend. */
function MixBar({ session }: { session: MemoryPageResponse['session'] }) {
  const mix = MIX_ROWS.filter((r) => session.shares[r.key] > 0);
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
    </>
  );
}

/** Which topics feed the mix; sits behind the card's "Which topics?" tap. */
function MixTopics({
  topics,
  onOpenTopic,
}: {
  topics: TopicOption[];
  onOpenTopic: (topic: TopicOption) => void;
}) {
  const opened = topics.filter((t) => t.uncovered);
  return (
    <div className="practice-mix-topics">
      <div className="topic-wall">
        {opened.map((t) => (
          <TopicBadge key={t.skillId} topic={t} onOpen={onOpenTopic} />
        ))}
      </div>
      <p className="practice-line practice-mix-hint">Tap a topic to see what&apos;s in it.</p>
    </div>
  );
}
