import { useClerk } from '@clerk/clerk-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LEGAL_UPDATED, LEGAL_VERSION, type OnboardingRequest, type TodayPlan } from '@fyp/shared';
import { useApi } from '../api/hooks.js';
import { MemoryCurve } from '../components/MemoryCurve.js';
import { useMe, useToday } from './progress/queries.js';
import './welcome.css';

/**
 * First-run onboarding (three screens) and the gate that decides whether to
 * show it. The intro is per account, not per browser: `onboardedAt` lives on
 * User, so signing in on another device does not replay it. Skipping records
 * the same timestamp, so it never blocks the app again; Profile can replay it.
 */

const STEPS = [
  {
    eyebrow: 'Welcome',
    title: 'You won’t decide what to study.',
    body: 'Each day the app gives you one plan: what’s due, what’s new, and when to stop. No decks to pick, no guessing what to revise.',
  },
  {
    eyebrow: 'How it works',
    title: 'It remembers for you.',
    body: 'Every answer moves the next review. Get it right and the gap grows; miss it and the word comes back tomorrow. The engine does the scheduling — you just answer.',
  },
  {
    eyebrow: 'Your pace',
    title: 'Set your daily goal.',
    body: 'A short session every day works better than one long one. You can change this any time in Profile.',
  },
] as const;

/** The real first plan, previewed on the first screen. */
function PlanPreview({ plan }: { plan: TodayPlan | undefined }) {
  if (!plan) {
    return (
      <div className="onb-preview" aria-hidden="true">
        <span className="onb-preview-kicker">Today’s plan</span>
        <div className="onb-preview-line" />
        <div className="onb-preview-line is-short" />
      </div>
    );
  }

  if (plan.state === 'reviews') {
    return (
      <div className="onb-preview">
        <span className="onb-preview-kicker">Today · clear the deck</span>
        <div className="onb-preview-big">
          <b>{plan.due}</b>
          <span>
            reviews due
            <br />
            <em>≈ {plan.estimateMinutes} min</em>
          </span>
        </div>
        <span className="onb-preview-cta">Start {plan.plannedReviews} reviews →</span>
      </div>
    );
  }

  if (plan.state === 'lesson') {
    return (
      <div className="onb-preview">
        <span className="onb-preview-kicker">Today · move forward</span>
        <h3>{plan.lesson?.name ?? 'A new topic'}</h3>
        <p>
          A new topic
          {plan.lesson ? ` · ≈ ${plan.lesson.minutes} min` : ''}
        </p>
        <span className="onb-preview-cta">Start the lesson →</span>
      </div>
    );
  }

  return (
    <div className="onb-preview">
      <span className="onb-preview-kicker">Today</span>
      <h3>{plan.state === 'rest' ? 'Nothing due yet.' : 'Day clear.'}</h3>
      <p>Reviews appear here as they come up. Until then, browse the topics.</p>
      <span className="onb-preview-cta">Browse topics →</span>
    </div>
  );
}

export function BootSplash() {
  return (
    <div className="boot" role="status" aria-label="Loading Adaptive Learning">
      <span className="boot-mark" aria-hidden="true">
        あ
      </span>
      <span className="boot-word">Adaptive Learning</span>
      <span className="boot-rule" aria-hidden="true" />
    </div>
  );
}

/**
 * Holds the signed-in app until the profile says whether the intro was seen
 * and whether the current legal version has been accepted. A failed profile
 * read lets the app through rather than trapping it behind a screen it cannot
 * complete.
 */
export function OnboardingGate({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const me = useMe();

  if (me.isLoading) return <BootSplash />;
  if (me.isError || !me.data) return <>{children}</>;

  const termsCurrent =
    !!me.data.termsAcceptedAt && me.data.termsVersion === LEGAL_VERSION;
  const onAcceptPage = pathname === '/accept-terms';

  // Educators skip the learner intro, but not the legal gate.
  if (me.data.role === 'educator') {
    if (!termsCurrent && !onAcceptPage) return <Navigate to="/accept-terms" replace />;
    if (termsCurrent && onAcceptPage) return <Navigate to="/" replace />;
    return <>{children}</>;
  }

  if (!me.data.onboardedAt && pathname !== '/welcome') {
    return <Navigate to="/welcome" replace />;
  }

  // An account that finished the intro before this version was recorded is
  // asked once, on its own screen, rather than being sent through the intro.
  if (me.data.onboardedAt && !termsCurrent && !onAcceptPage && pathname !== '/welcome') {
    return <Navigate to="/accept-terms" replace />;
  }
  if (termsCurrent && onAcceptPage) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

/**
 * The legal gate for accounts that already finished onboarding before a
 * version was stored (and for any future version bump). One decision, no tour.
 */
export function AcceptTermsPage() {
  const api = useApi();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const clerk = useClerk();
  const me = useMe();
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () => api.completeOnboarding({ acceptTerms: true }),
    onSuccess: (updated) => {
      qc.setQueryData(['me'], updated);
      navigate('/', { replace: true });
    },
  });

  async function submit() {
    if (!accepted) {
      setError('Tick the box to continue.');
      return;
    }
    setError(null);
    try {
      await save.mutateAsync();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your acceptance.');
    }
  }

  if (me.isLoading) return <BootSplash />;
  if (me.isError || !me.data) {
    return (
      <div className="onb">
        <main className="onb-main">
          <div className="onb-body">
            <h1>Could not load your account.</h1>
            <p className="onb-copy">Reload the page to try again.</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="onb">
      <header className="onb-bar">
        <div className="onb-brand">
          <span className="onb-mark" aria-hidden="true">
            あ
          </span>
          <span>Adaptive Learning</span>
        </div>
        <button
          type="button"
          className="onb-skip"
          onClick={() => void clerk.signOut({ redirectUrl: '/sign-in' })}
        >
          Sign out
        </button>
      </header>

      <main className="onb-main">
        <div className="onb-body onb-accept-body">
          <span className="onb-eyebrow">
            Legal · version {LEGAL_VERSION}
          </span>
          <h1>Before you continue.</h1>
          <p className="onb-copy">
            Please read and accept the Terms of Service and Privacy Policy to keep using
            Adaptive Learning. We record the version and the date you accept.
          </p>

          <div className="onb-setup">
            <label className="onb-terms">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
              />
              <span>
                I agree to the{' '}
                <Link to="/terms" target="_blank" rel="noreferrer">
                  Terms of Service
                </Link>{' '}
                and{' '}
                <Link to="/privacy" target="_blank" rel="noreferrer">
                  Privacy Policy
                </Link>
                . <em>Updated {LEGAL_UPDATED}.</em>
              </span>
            </label>
          </div>
        </div>
      </main>

      <footer className="onb-dock">
        <div className="onb-dock-inner">
          {error && (
            <span className="onb-error" role="alert">
              {error}
            </span>
          )}
          <button
            type="button"
            className="onb-next"
            disabled={!accepted || save.isPending}
            onClick={() => void submit()}
          >
            {save.isPending ? 'Saving…' : 'Accept and continue →'}
          </button>
        </div>
      </footer>
    </div>
  );
}

export function WelcomePage() {
  const api = useApi();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const me = useMe();
  const today = useToday();

  const [step, setStep] = useState(0);
  const [name, setName] = useState(me.data?.displayName ?? '');
  const [goal, setGoal] = useState(me.data?.dailyGoal ?? 10);
  const [error, setError] = useState<string | null>(null);

  const replaying = me.data?.onboardedAt != null;
  const needsTerms =
    !me.data?.termsAcceptedAt || me.data.termsVersion !== LEGAL_VERSION;
  const [accepted, setAccepted] = useState(
    () => !!me.data?.termsAcceptedAt && me.data.termsVersion === LEGAL_VERSION,
  );
  const canFinish = !needsTerms || accepted;
  const goals = Array.from(new Set([5, 10, 20, 30, me.data?.dailyGoal ?? 10])).sort(
    (a, b) => a - b,
  );

  const complete = useMutation({
    mutationFn: (body: OnboardingRequest) => api.completeOnboarding(body),
    onSuccess: (updated) => {
      // Write straight into the cache so the gate sees the timestamp before
      // the route changes; otherwise it would bounce back to /welcome.
      qc.setQueryData(['me'], updated);
      void qc.invalidateQueries({ queryKey: ['today'] });
    },
  });

  const current = STEPS[step]!;

  function goHomeOrFirstLesson() {
    const skillId =
      today.data?.lesson?.skillId ?? today.data?.reviewTopic?.skillId ?? null;
    // If the plan has not arrived, Home is the honest fallback: it shows the
    // same recommendation without dumping the learner into the session picker.
    if (!skillId) {
      navigate('/', { replace: true });
      return;
    }
    navigate(`/practice?focus=${encodeURIComponent(skillId)}`, { replace: true });
  }

  async function finish() {
    if (!canFinish) {
      setError('Accept the Terms of Service and Privacy Policy to continue.');
      return;
    }
    setError(null);
    try {
      await complete.mutateAsync({
        displayName: name.trim() || undefined,
        dailyGoal: goal,
        ...(needsTerms ? { acceptTerms: true } : {}),
      });
      goHomeOrFirstLesson();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your setup. Try again.');
    }
  }

  /**
   * Skip skips the tour, not the agreement: it lands on the final screen,
   * where the terms box and the start action live.
   */
  function skip() {
    if (replaying) {
      navigate('/');
      return;
    }
    setStep(STEPS.length - 1);
  }

  if (!me.data) return <BootSplash />;

  return (
    <div className="onb">
      <header className="onb-bar">
        <div className="onb-brand">
          <span className="onb-mark" aria-hidden="true">
            あ
          </span>
          <span>Adaptive Learning</span>
        </div>
        {(replaying || step < STEPS.length - 1) && (
          <button
            type="button"
            className="onb-skip"
            onClick={skip}
            disabled={complete.isPending}
          >
            {replaying ? 'Back to Home' : 'Skip the intro'}
          </button>
        )}
      </header>

      <main className="onb-main">
        <div className="onb-progress">
          <span className="onb-count">
            {String(step + 1).padStart(2, '0')} <i>/ 03</i>
          </span>
          <span
            className="onb-track"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={3}
            aria-valuenow={step + 1}
            aria-label="Intro progress"
          >
            <i style={{ width: `${((step + 1) / 3) * 100}%` }} />
          </span>
        </div>

        <div className="onb-body" key={step}>
          <span className="onb-eyebrow">{current.eyebrow}</span>
          <h1>{current.title}</h1>
          <p className="onb-copy">{current.body}</p>

          {step === 0 && <PlanPreview plan={today.data} />}
          {step === 1 && (
            <div className="onb-curve">
              <MemoryCurve />
            </div>
          )}

          {step === 2 && (
            <div className="onb-setup">
              <label className="onb-field">
                <span>What should we call you?</span>
                <input
                  value={name}
                  maxLength={80}
                  autoComplete="nickname"
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void finish();
                  }}
                />
                <em>From your sign-in. Correct it if you like.</em>
              </label>

              <div className="onb-field" role="group" aria-labelledby="onb-goal-label">
                <span id="onb-goal-label">Daily goal · questions</span>
                <div className="onb-goals">
                  {goals.map((g) => (
                    <button
                      type="button"
                      key={g}
                      className={goal === g ? 'on' : ''}
                      aria-pressed={goal === g}
                      onClick={() => setGoal(g)}
                    >
                      {g}
                    </button>
                  ))}
                </div>
                <em>You can change this any time in Profile.</em>
              </div>

              {needsTerms && (
                <label className="onb-terms">
                  <input
                    type="checkbox"
                    checked={accepted}
                    onChange={(e) => setAccepted(e.target.checked)}
                  />
                  <span>
                    I agree to the{' '}
                    <Link to="/terms" target="_blank" rel="noreferrer">
                      Terms of Service
                    </Link>{' '}
                    and{' '}
                    <Link to="/privacy" target="_blank" rel="noreferrer">
                      Privacy Policy
                    </Link>
                    .
                  </span>
                </label>
              )}
            </div>
          )}
        </div>
      </main>

      <footer className="onb-dock">
        <div className="onb-dock-inner">
          <button
            type="button"
            className="onb-back"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0 || complete.isPending}
          >
            Back
          </button>
          <div className="onb-dock-right">
            {error && (
              <span className="onb-error" role="alert">
                {error}
              </span>
            )}
            <button
              type="button"
              className="onb-next"
              disabled={
                complete.isPending ||
                (step === STEPS.length - 1 && !canFinish)
              }
              title={
                step === STEPS.length - 1 && !canFinish
                  ? 'Accept the terms to continue'
                  : undefined
              }
              onClick={() => {
                if (step < STEPS.length - 1) setStep((s) => s + 1);
                else void finish();
              }}
            >
              {complete.isPending
                ? 'Saving…'
                : step === STEPS.length - 1
                  ? 'Start your first lesson →'
                  : 'Next →'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
