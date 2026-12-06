import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { CoachPick, InsightResponse, VerdictStatus } from '@fyp/shared';
import { useApi } from '../api/hooks.js';
import { Icon } from '../components/ui/Icon.js';
import { Skeleton } from '../components/ui/Skeletons.js';
import {
  Button,
  InstrumentBar,
  InstrumentMatrix,
  InstrumentSpark,
  InstrumentWeek,
  ReadoutCard,
  ReadoutGrid,
} from '../components/ui/index.js';
import {
  useAccuracy,
  useCoach,
  useInsight,
  useMe,
  useSummary,
  useToday,
  useTopics,
  useVerdicts,
} from './progress/queries.js';
import './home.css';

/**
 * The live Home. It runs inside the shared AppShell, so the brand, top nav and
 * phone tab bar are the same as every other page; only the paper container is
 * its own. The plan and the coach are server-backed.
 */

function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return 'Up late';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function seconds(ms: number | null): string {
  if (!ms) return '—';
  return `${(ms / 1000).toFixed(1)}s`;
}

function pickTo(p: CoachPick): string {
  if (p.kind === 'review') return p.skillId ? `/practice?focus=${p.skillId}` : '/practice';
  return p.skillId ? `/progress/topics/${p.skillId}` : '/progress/topics';
}

function timeAgo(iso: string): string {
  const diff = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (diff < 90) return 'just now';
  const m = Math.round(diff / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

/** The page's own shape, held while the four Home queries land. */
function HomeSkeleton() {
  return (
    <div className="proto sk-wrap" aria-busy="true">
      <div className="proto-inner">
        <span className="sk-sr">Loading your briefing…</span>

        <div className="proto-head">
          <div className="sk-head-copy">
            <Skeleton width="132px" height="9px" />
            <Skeleton width="min(330px, 64vw)" height="42px" radius="6px" className="sk-gap" />
          </div>
          <Skeleton width="104px" height="24px" radius="999px" />
        </div>

        <div className="proto-hero">
          <div className="sk-card sk-today">
            <Skeleton width="92px" height="9px" />
            <Skeleton width="116px" height="58px" radius="4px" className="sk-gap" />
            <Skeleton width="100%" height="40px" radius="10px" className="sk-gap" />
          </div>
          <div className="sk-card">
            <Skeleton width="76px" height="9px" />
            <Skeleton width="72%" height="22px" radius="4px" className="sk-gap" />
            <Skeleton width="100%" height="10px" className="sk-gap" />
            <Skeleton width="92%" height="10px" className="sk-line" />
            <Skeleton width="64%" height="10px" className="sk-line" />
          </div>
        </div>

        <div className="proto-deck">
          <Skeleton width="108px" height="9px" />
          <div className="w-readout-grid sk-deck">
            {[0, 1, 2, 3].map((i) => (
              <div className="sk-card sk-readout" key={i}>
                <Skeleton width="58%" height="9px" />
                <Skeleton width="72px" height="38px" radius="4px" className="sk-gap" />
                <Skeleton width="100%" height="4px" className="sk-gap" />
                <Skeleton width="46%" height="8px" className="sk-line" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * FR-55: the AI summary, in its own band rather than inside the coach card.
 * The coach note is persisted and has a regeneration budget; this summary has
 * its own daily cache, its own source and its own timestamp, so merging the
 * two would make the "Updated" line lie about one of them.
 */
function InsightBand({
  data,
  isLoading,
  isError,
}: {
  data: InsightResponse | undefined;
  isLoading: boolean;
  isError: boolean;
}) {
  const isAi = data?.source === 'ai';

  return (
    <section className="proto-read" aria-label="A read on your progress">
      <div className="proto-read-head">
        <span className="proto-eyebrow">The read</span>
        {data && (
          <span
            className={`proto-source${isAi ? ' is-ai' : ''}`}
            title={
              isAi
                ? 'Written by a language model from the counts and topic names on this page.'
                : 'No model was used for this one; it uses the built-in wording over the same numbers.'
            }
          >
            {isAi ? 'AI-written' : 'Built-in'}
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="proto-read-skeleton" aria-hidden="true">
          <span />
          <span />
          <span className="is-short" />
        </div>
      ) : isError ? (
        <p className="proto-read-wait">
          The summary is unavailable right now. Everything else on this page is up to date.
        </p>
      ) : data ? (
        <>
          <p className="proto-read-text" aria-live="polite">
            {data.sentences.join(' ')}
          </p>
          <p className="proto-read-foot">
            Built from your counts, topics and timing only — never your name, email or
            individual answers.
          </p>
        </>
      ) : null}
    </section>
  );
}

export function HomePage() {
  const api = useApi();
  const queryClient = useQueryClient();
  const me = useMe();
  const summary = useSummary();
  const verdicts = useVerdicts();
  const topics = useTopics();
  const accuracy = useAccuracy();
  const today = useToday();
  const coach = useCoach();
  const insight = useInsight();

  const [spinning, setSpinning] = useState(false);
  const regen = useMutation({
    mutationFn: () => api.regenerateCoach(),
    onSuccess: (data) => queryClient.setQueryData(['coach'], data),
  });

  if (
    summary.isLoading ||
    verdicts.isLoading ||
    topics.isLoading ||
    today.isLoading
  ) {
    return <HomeSkeleton />;
  }
  if (!summary.data || !verdicts.data || !today.data) {
    return (
      <div className="proto">
        <div className="proto-inner">
          <p className="proto-loading">Could not load your home.</p>
        </div>
      </div>
    );
  }

  const s = summary.data;
  const v = verdicts.data;
  const plan = today.data;
  const list = topics.data?.topics ?? [];
  const state = plan.state;
  const due = plan.due;
  const plannedReviews = plan.plannedReviews;
  const doneToday = plan.doneToday;
  const streak = plan.streakDays;
  const reviewMinutes = plan.estimateMinutes;
  const medianMs = accuracy.data?.recent.medianMs ?? null;
  const daily = accuracy.data?.daily ?? [];

  const lesson = plan.lesson
    ? {
        id: plan.lesson.skillId,
        name: plan.lesson.name,
        questions: plan.lesson.questions,
        minutes: plan.lesson.minutes,
      }
    : null;
  const restDay = state === 'rest';

  const note = coach.data;
  const picks = note?.picks ?? [];
  const remaining = note?.remainingRegenerations ?? 2;
  const headline = coach.isLoading
    ? 'Writing today’s note…'
    : coach.isError
      ? 'The coach is unavailable right now.'
      : (note?.headline ?? 'Writing today’s note…');
  const evidence = note?.evidence ?? (coach.isLoading ? 'It will appear here in a moment.' : '');

  // ---- Readout cards -----------------------------------------------------
  const totalMemory = v.memory.health.strong + v.memory.health.fading + v.memory.health.atRisk;
  const holding = v.memory.health.strong + v.memory.health.fading;
  const opened = list.filter((t) => t.uncovered).length;
  const mastered = list.filter((t) => t.status === 'mastered').length;
  const activeDays = v.habits.activeDays7;
  const topicTotal = list.length || 27;

  const cards: Array<{
    index: string;
    name: string;
    to: string;
    status: VerdictStatus;
    value: string;
    denominator: string | null;
    unit: string;
    qualifier: ReactNode;
    instrument: ReactNode;
  }> = [
    {
      index: '01',
      name: 'Memory',
      to: '/progress/memory',
      status: v.memory.status,
      value: String(holding),
      denominator: totalMemory ? `/${totalMemory}` : null,
      unit: 'holding',
      qualifier:
        v.memory.health.atRisk > 0 ? (
          <span className="neg">{v.memory.health.atRisk} slipping</span>
        ) : (
          <span className="ok">nothing slipping</span>
        ),
      instrument: (
        <InstrumentBar
          segments={[
            { value: v.memory.health.strong, tone: 'ok' },
            { value: v.memory.health.fading, tone: 'warn' },
            { value: v.memory.health.atRisk, tone: 'risk' },
          ]}
        />
      ),
    },
    {
      index: '02',
      name: 'Topics',
      to: '/progress/topics',
      status: v.topics.status,
      value: String(opened),
      denominator: `/${topicTotal}`,
      unit: 'opened',
      qualifier: `${mastered} mastered`,
      instrument: <InstrumentMatrix total={topicTotal} mastered={mastered} opened={opened} />,
    },
    {
      index: '03',
      name: 'Accuracy',
      to: '/progress/accuracy',
      status: v.accuracy.status,
      value: String(v.accuracy.overall),
      denominator: '%',
      unit: 'right',
      qualifier: medianMs ? `${seconds(medianMs)} typical` : 'no timing yet',
      instrument: <InstrumentSpark values={daily.map((d) => d.accuracy)} />,
    },
    {
      index: '04',
      name: 'Consistency',
      to: '/progress/habits',
      status: v.habits.status,
      value: String(activeDays),
      denominator: '/7',
      unit: 'days',
      qualifier: streak > 0 ? `${streak}-day streak` : 'no streak yet',
      instrument: (
        <InstrumentWeek
          days={s.highlights.activity.slice(-7).map((d) => ({
            date: d.date,
            active: d.value > 0,
          }))}
        />
      ),
    },
  ];

  return (
    <div className="proto">
      <div className="proto-inner">
        <div className="proto-head">
          <div>
            <div className="proto-eyebrow">
              {new Date().toLocaleDateString(undefined, {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}
            </div>
            <h1>
              {greeting()}
              {me.data ? `, ${me.data.displayName.split(' ')[0]}` : ''}
            </h1>
          </div>
          <span className="proto-streak">
            <Icon name="flame" size={13} /> {streak > 0 ? `${streak}-day streak` : 'No streak yet'}
          </span>
        </div>

        <div className="proto-hero">
          <section className={`proto-today is-${state}`}>
            <div className="proto-eyebrow">
              {state === 'reviews'
                ? 'Today · clear the deck'
                : state === 'lesson'
                  ? 'Today · move forward'
                  : state === 'rest'
                    ? 'Today · rest'
                    : 'Today · done'}
            </div>

            {state === 'reviews' && (
              <>
                <div className="proto-big">
                  <b>{due}</b>
                  <span>
                    reviews due
                    <br />
                    <em>
                      {plannedReviews < due
                        ? `${plannedReviews} of ${due} in this session`
                        : `all ${due} in this session`}{' '}
                      · ≈ {reviewMinutes} min
                    </em>
                  </span>
                </div>
                <Button to="/practice" block className="proto-today-cta">
                  Start {plannedReviews} reviews →
                </Button>
                <div className="proto-secondary">
                  <Link to="/progress/memory">See what&apos;s due</Link>
                  {lesson ? (
                    <>
                      {' '}
                      · then <b>{lesson.name}</b>
                    </>
                  ) : (
                    <>
                      {' '}
                      · then <Link to="/progress/topics">browse topics</Link>
                    </>
                  )}
                </div>
              </>
            )}

            {state === 'lesson' && (
              <>
                <h2 className="proto-h2">{lesson?.name ?? 'A new topic'}</h2>
                <p className="proto-sub">
                  A new topic{lesson ? ` · ≈ ${lesson.minutes} min` : ''}
                </p>
                <Button
                  to={lesson ? `/progress/topics/${lesson.id}` : '/progress/topics'}
                  block
                  className="proto-today-cta"
                >
                  Start the lesson →
                </Button>
                <div className="proto-secondary">
                  Reviews are clear. <Link to="/progress/topics">Browse topics</Link>
                </div>
              </>
            )}

            {(state === 'done' || restDay) && (
              <>
                <h2 className="proto-h2">{restDay ? 'Rest day.' : 'Day clear.'}</h2>
                <p className="proto-sub">
                  {restDay
                    ? 'Nothing is due right now. The next reviews will appear as they come up.'
                    : `${doneToday} answered today · ${s.highlights.accuracyThisWeek ?? 0}% this week · ${streak}-day streak.`}
                </p>
                {restDay ? (
                  <Button to="/progress/topics" block className="proto-today-cta">
                    Browse topics →
                  </Button>
                ) : (
                  <Button to="/practice" block className="proto-today-cta">
                    Practise a little more →
                  </Button>
                )}
                <div className="proto-secondary">Come back tomorrow; reviews will be waiting.</div>
              </>
            )}

            {plan.dailyGoal !== null && (
              <div className={`proto-goal${doneToday >= plan.dailyGoal ? ' is-met' : ''}`}>
                <div className="proto-goal-top">
                  <span className="proto-goal-label">
                    {doneToday >= plan.dailyGoal ? 'Daily goal met' : 'Daily goal'}
                  </span>
                  <span className="proto-goal-num">
                    <b>{doneToday}</b> of {plan.dailyGoal} today
                  </span>
                </div>
                <span className="proto-goal-bar" aria-hidden="true">
                  <i
                    style={{
                      width: `${Math.min(100, Math.round((doneToday / plan.dailyGoal) * 100))}%`,
                    }}
                  />
                </span>
              </div>
            )}
          </section>

          <section className="proto-coach">
            <div className="proto-coach-top">
              <span className="proto-eyebrow">The coach</span>
              <button
                type="button"
                className="proto-regen"
                aria-label={
                  remaining === 0
                    ? 'No regenerations left today'
                    : `Regenerate the coach note. ${remaining} left today.`
                }
                disabled={!note || remaining === 0 || regen.isPending}
                onClick={() => {
                  setSpinning(true);
                  regen.mutate();
                }}
                title={
                  remaining === 0
                    ? 'No regenerations left today'
                    : `Regenerate · ${remaining} left today`
                }
              >
                <svg
                  className={spinning ? 'is-spinning' : ''}
                  viewBox="0 0 24 24"
                  width="14"
                  height="14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  onAnimationEnd={() => setSpinning(false)}
                >
                  <path d="M20 11a8 8 0 1 0-2.4 6.4" />
                  <path d="M20 4.5V11h-6.5" />
                </svg>
                <span className="proto-regen-label">Regenerate</span>
              </button>
            </div>

            <h2 className="proto-chead">{headline}</h2>
            <p className="proto-evidence">{evidence}</p>

            {picks.length > 0 ? (
              <div className="proto-strand">
                {picks.map((p, i) => (
                  <Link
                    key={`${p.kind}-${p.label}-${i}`}
                    className={`proto-node${i === 0 ? ' on' : ''}`}
                    to={pickTo(p)}
                    title={p.why}
                  >
                    <span className="proto-dot" aria-hidden />
                    <span className="proto-node-label">{p.label}</span>
                    <span className="proto-node-meta">{p.meta}</span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="proto-evidence">
                {coach.isLoading ? 'One moment.' : 'Nothing to chase. Rest is part of the plan.'}
              </p>
            )}

            {picks[0] && <p className="proto-why">{picks[0].why}</p>}
            {regen.error && (
              <p className="proto-regen-error">
                {regen.error instanceof Error ? regen.error.message : 'Could not regenerate.'}
              </p>
            )}

            <p className="proto-updated">
              {note ? `Updated ${timeAgo(note.generatedAt)}` : 'Waiting for the first note'} ·{' '}
              <span>
                {remaining} {remaining === 1 ? 'regeneration' : 'regenerations'} left today
              </span>
            </p>
          </section>
        </div>

        {state !== 'reviews' && doneToday > 0 && (
          <div className="proto-cleared">
            <span>
              <Icon name="check" size={13} /> {doneToday} answered today
            </span>
            <span className="proto-cleared-note">Moved here so the next move gets the room.</span>
          </div>
        )}

        <InsightBand
          data={insight.data}
          isLoading={insight.isLoading}
          isError={insight.isError}
        />

        <section className="proto-deck" aria-label="Where you stand">
          <div className="proto-deck-head">Where you stand</div>
          <ReadoutGrid>
            {cards.map((card) => (
              <ReadoutCard
                key={card.name}
                index={card.index}
                name={card.name}
                status={card.status}
                value={card.value}
                denominator={card.denominator}
                unit={card.unit}
                qualifier={card.qualifier}
                instrument={card.instrument}
                to={card.to}
              />
            ))}
          </ReadoutGrid>
        </section>

        <p className="proto-foot">
          Live home · the plan and the coach are built from your own practice data ·{' '}
          <Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link>
        </p>
      </div>
    </div>
  );
}
