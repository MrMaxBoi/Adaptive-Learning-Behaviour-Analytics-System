import type { ReactNode } from 'react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { VerdictStatus } from '@fyp/shared';
import {
  useAccuracy,
  useMe,
  useSummary,
  useTopics,
  useVerdicts,
} from '../progress/queries.js';
import './homePrototype.css';

/**
 * Scratch prototype for the reworked home. It is deliberately outside the
 * AppShell and keeps every style under `.proto-*` in one imported file, so
 * the live dashboard and the global theme are untouched.
 *
 * The data is real. The coach copy is a rules-based placeholder; the persisted
 * note, fingerprint and regeneration rules are not built yet. The preview
 * control exists only so all three Today states can be reviewed without
 * waiting for real reviews to clear.
 */

const STATUS: Record<VerdictStatus, string> = {
  good: 'Good',
  watch: 'Watch',
  act: 'Act',
  new: 'New',
};

type Preview = 'auto' | 'reviews' | 'lesson' | 'done';
type TodayState = Exclude<Preview, 'auto'>;

interface Pick {
  label: string;
  meta: string;
  why: string;
  to: string;
}

function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return 'Up late';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function minutesFor(items: number, msPerItem: number | null): number {
  // A review is not just its response time: reading the prompt and the
  // feedback adds several seconds. Floor it so "26 reviews · 2 min" (which the
  // screenshot showed) cannot happen.
  const ms = Math.max(msPerItem ?? 0, 7000);
  return Math.max(2, Math.ceil((items * ms) / 60_000));
}

function seconds(ms: number | null): string {
  if (!ms) return '—';
  return `${(ms / 1000).toFixed(1)}s`;
}

export function HomePrototypePage() {
  const me = useMe();
  const summary = useSummary();
  const verdicts = useVerdicts();
  const topics = useTopics();
  const accuracy = useAccuracy();

  const [preview, setPreview] = useState<Preview>('auto');
  const [regens, setRegens] = useState(2);
  const [regeneratedAt, setRegeneratedAt] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);

  if (summary.isLoading || verdicts.isLoading || topics.isLoading) {
    return (
      <div className="proto">
        <TopBar />
        <div className="proto-inner">
          <p className="proto-loading">Loading your briefing…</p>
        </div>
      </div>
    );
  }
  if (!summary.data || !verdicts.data) {
    return (
      <div className="proto">
        <TopBar />
        <div className="proto-inner">
          <p className="proto-loading">Could not load the prototype data.</p>
        </div>
      </div>
    );
  }

  const s = summary.data;
  const v = verdicts.data;
  const list = topics.data?.topics ?? [];
  const due = s.revisionProgress.data.dueToday + s.revisionProgress.data.overdue;
  const doneToday = s.revisionProgress.data.doneToday;
  const streak = s.highlights.streakDays;
  const medianMs = accuracy.data?.recent.medianMs ?? null;

  const nextTopic = list
    .filter((t) => !t.uncovered && t.hasIntro && !t.recommendedLater)
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))[0];
  const lesson = nextTopic
    ? { id: nextTopic.skillId, name: nextTopic.name, questions: nextTopic.questionCount }
    : { id: '', name: 'a new topic', questions: 5 };

  const topDue = [...list]
    .filter((t) => t.dueCount > 0)
    .sort((a, b) => b.dueCount - a.dueCount)[0];
  const weak = [...list]
    .filter((t) => t.status === 'weak' || t.status === 'developing')
    .sort((a, b) => (a.masteryPercent ?? 100) - (b.masteryPercent ?? 100))[0];

  const realState: TodayState = due > 0 ? 'reviews' : nextTopic ? 'lesson' : 'done';
  const state: TodayState = preview === 'auto' ? realState : preview;
  const reviewCount = due > 0 ? due : 12;
  const reviewMinutes = minutesFor(reviewCount, medianMs);
  // The done preview needs a finished day to show the payoff, so it uses a
  // sample count when today has none. The control is labelled "Preview state".
  const shownDone = preview === 'done' ? Math.max(doneToday, 12) : doneToday;
  const restDay = state === 'done' && shownDone === 0;
  const clearedReviews =
    state === 'reviews' ? 0 : preview === 'auto' ? doneToday : due > 0 ? due : 12;

  const pair = accuracy.data?.causes.confusion.pairs[0];
  const drill: Pick | null = pair
    ? {
        label: `Drill ${pair.expected.display ?? pair.expected.label} / ${pair.chosen.display ?? pair.chosen.label}`,
        meta: `${pair.count}×`,
        why: `You chose ${pair.chosen.label} for ${pair.expected.label} ${pair.count} times this week.`,
        to: `/progress/topics/${pair.expected.skillId}`,
      }
    : weak
      ? {
          label: `Sharpen ${weak.name}`,
          meta: `${weak.masteryPercent ?? 0}%`,
          why: `${weak.name} is your weakest opened topic right now.`,
          to: `/progress/topics/${weak.skillId}`,
        }
      : null;

  const lessonPick: Pick = {
    label: `Learn ${lesson.name}`,
    meta: lesson.questions ? `${lesson.questions} questions` : 'new topic',
    why: `The next unopened topic on your map.`,
    to: lesson.id ? `/progress/topics/${lesson.id}` : '/progress/topics',
  };

  const picks: Pick[] = [];
  if (state === 'reviews') {
    picks.push(
      topDue
        ? {
            label: `Review ${topDue.name}`,
            meta: `${topDue.dueCount} due`,
            why: `${topDue.dueCount} items in ${topDue.name} are due today.`,
            to: `/practice?focus=${topDue.skillId}`,
          }
        : {
            label: 'Clear the review queue',
            meta: `${reviewCount} due`,
            why: `${reviewCount} reviews are waiting across your opened topics.`,
            to: '/practice',
          },
    );
    picks.push(lessonPick);
  } else if (state === 'lesson') {
    picks.push(lessonPick);
    if (drill) picks.push(drill);
  } else {
    if (drill) picks.push(drill);
    if (weak && drill?.label !== `Sharpen ${weak.name}`) {
      picks.push({
        label: `Sharpen ${weak.name}`,
        meta: `${weak.masteryPercent ?? 0}%`,
        why: `Your weakest opened topic right now.`,
        to: `/progress/topics/${weak.skillId}`,
      });
    }
  }

  const headline =
    state === 'reviews'
      ? topDue
        ? `Start with ${topDue.name}.`
        : `Clear ${reviewCount} reviews first.`
      : state === 'lesson'
        ? `Open ${lesson.name} next.`
        : `You're clear for today.`;
  const evidence =
    state === 'reviews'
      ? `${reviewCount} due today · ${topDue ? `${topDue.dueCount} in ${topDue.name}` : 'across your opened topics'}.`
      : state === 'lesson'
        ? `Reviews are clear. ${lesson.questions || 5} questions in ${lesson.name}.`
        : restDay
          ? `Nothing is due right now · ${streak}-day streak.`
          : `${shownDone} answered today · ${s.highlights.accuracyThisWeek ?? 0}% this week · ${streak}-day streak.`;

  // ---- Ledger ------------------------------------------------------------
  const totalMemory = v.memory.health.strong + v.memory.health.fading + v.memory.health.atRisk;
  const holding = v.memory.health.strong + v.memory.health.fading;
  const pct = (n: number) => (totalMemory ? Math.round((n / totalMemory) * 100) : 0);
  const opened = list.filter((t) => t.uncovered).length;
  const mastered = list.filter((t) => t.status === 'mastered').length;
  const activeDays = v.habits.activeDays7;
  const topicTotal = list.length || 27;
  const daily = accuracy.data?.daily ?? [];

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
          <span className="proto-card-neg">{v.memory.health.atRisk} slipping</span>
        ) : (
          <span className="proto-card-ok">nothing slipping</span>
        ),
      instrument: (
        <span className="proto-deck-bar" aria-hidden>
          <i className="moss" style={{ width: `${pct(v.memory.health.strong)}%` }} />
          <i className="ochre" style={{ width: `${pct(v.memory.health.fading)}%` }} />
          <i className="risk" style={{ flex: 1 }} />
        </span>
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
      instrument: (
        <span className="proto-matrix" aria-hidden>
          {Array.from({ length: topicTotal }, (_, i) => (
            <i key={i} className={i < mastered ? 'm' : i < opened ? 'o' : ''} />
          ))}
        </span>
      ),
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
      instrument: (
        <svg className="proto-spark" viewBox="0 0 220 18" preserveAspectRatio="none" aria-hidden>
          {daily.length > 1 ? (
            <polyline
              points={daily
                .map((d, i) => {
                  const x = 2 + (i / (daily.length - 1)) * 216;
                  const y = 15 - (d.accuracy / 100) * 13;
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(' ')}
              fill="none"
              stroke="var(--moss)"
              strokeWidth="1.8"
              vectorEffect="non-scaling-stroke"
            />
          ) : (
            <line
              x1="2"
              y1="9"
              x2="218"
              y2="9"
              stroke="var(--rule-strong)"
              strokeWidth="1.2"
              strokeDasharray="2 3"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      ),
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
        <span className="proto-week" aria-hidden>
          {s.highlights.activity.slice(-7).map((d) => (
            <i key={d.date} className={d.value > 0 ? 'f' : ''} />
          ))}
        </span>
      ),
    },
  ];

  return (
    <div className="proto">
      <TopBar />

      <div className="proto-inner">
        <div className="proto-preview">
          <span className="proto-eyebrow">Preview state</span>
          {(
            [
              ['auto', 'Live data'],
              ['reviews', 'Reviews due'],
              ['lesson', 'Deck clear'],
              ['done', 'Day clear'],
            ] as Array<[Preview, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={preview === key ? 'on' : ''}
              aria-pressed={preview === key}
              onClick={() => setPreview(key)}
            >
              {label}
            </button>
          ))}
          <span className="proto-note">Prototype only</span>
        </div>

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
          <span className="proto-streak">🔥 {streak > 0 ? `${streak}-day streak` : 'No streak yet'}</span>
        </div>

        <div className="proto-hero">
          <section className={`proto-today is-${state}`}>
            <div className="proto-eyebrow">
              {state === 'reviews'
                ? 'Today · clear the deck'
                : state === 'lesson'
                  ? 'Today · move forward'
                  : 'Today · done'}
              {preview !== 'auto' && <span className="proto-ghost"> · preview</span>}
            </div>

            {state === 'reviews' && (
              <>
                <div className="proto-big">
                  <b>{reviewCount}</b>
                  <span>
                    reviews due
                    <br />
                    <em>≈ {reviewMinutes} min</em>
                  </span>
                </div>
                <Link className="proto-btn" to="/practice">
                  Start {reviewCount} reviews →
                </Link>
                <div className="proto-secondary">
                  <Link to="/progress/memory">See what&apos;s due</Link> · then{' '}
                  <b>{lesson.name}</b>
                  {lesson.questions ? ` · ${lesson.questions} questions` : ''}
                </div>
              </>
            )}

            {state === 'lesson' && (
              <>
                <h2 className="proto-h2">{lesson.name}</h2>
                <p className="proto-sub">
                  A new topic{lesson.questions ? ` · ${lesson.questions} questions` : ''} · ≈{' '}
                  {Math.max(2, Math.round((lesson.questions || 5) * 0.5))} min
                </p>
                <Link
                  className="proto-btn"
                  to={lesson.id ? `/progress/topics/${lesson.id}` : '/progress/topics'}
                >
                  Start the lesson →
                </Link>
                <div className="proto-secondary">
                  Reviews are clear. <Link to="/progress/topics">Browse topics</Link>
                </div>
              </>
            )}

            {state === 'done' && (
              <>
                <h2 className="proto-h2">{restDay ? 'Rest day.' : 'Day clear.'}</h2>
                <p className="proto-sub">
                  {restDay
                    ? 'Nothing is due right now. The next reviews will appear as they come up.'
                    : `${shownDone} answered today · ${s.highlights.accuracyThisWeek ?? 0}% this week · ${streak}-day streak.`}
                </p>
                <Link className="proto-btn" to="/practice">
                  Practise a little more →
                </Link>
                <div className="proto-secondary">Come back tomorrow; reviews will be waiting.</div>
              </>
            )}
          </section>

          <section className="proto-coach">
            <div className="proto-coach-top">
              <span className="proto-eyebrow">The coach</span>
              <button
                type="button"
                className="proto-regen"
                aria-label={
                  regens === 0
                    ? 'No regenerations left today'
                    : `Regenerate the coach note. ${regens} left today.`
                }
                disabled={regens === 0}
                onClick={() => {
                  setRegens((n) => Math.max(0, n - 1));
                  setRegeneratedAt('just now');
                  setSpinning(true);
                }}
                title={regens === 0 ? 'No regenerations left today' : `Regenerate · ${regens} left today`}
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
                    key={`${p.label}-${i}`}
                    className={`proto-node${i === 0 ? ' on' : ''}`}
                    to={p.to}
                    title={p.why}
                  >
                    <span className="proto-dot" aria-hidden />
                    <span className="proto-node-label">{p.label}</span>
                    <span className="proto-node-meta">{p.meta}</span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="proto-evidence">Nothing to chase. Rest is part of the plan.</p>
            )}

            {picks[0] && <p className="proto-why">{picks[0].why}</p>}

            <p className="proto-updated">
              Updated after your last session · {regeneratedAt ?? '3h ago'} ·{' '}
              <span>{regens} regenerations left today</span>
            </p>
          </section>
        </div>

        {clearedReviews > 0 && (
          <div className="proto-cleared">
            <span>
              <i aria-hidden>✓</i> {clearedReviews} reviews cleared
            </span>
            {state === 'done' && (
              <span>
                <i aria-hidden>✓</i> {lesson.name} started
              </span>
            )}
            <span className="proto-cleared-note">Moved here so the next move gets the room.</span>
          </div>
        )}

        <section className="proto-deck" aria-label="Where you stand">
          <div className="proto-deck-head">Where you stand</div>
          <div className="proto-deck-grid">
            {cards.map((card) => (
              <Link className="proto-card" to={card.to} key={card.name}>
                <div className="proto-card-head">
                  <span className="proto-card-idx">{card.index}</span>
                  <span className="proto-card-name">{card.name}</span>
                  <span className={`proto-card-status ${card.status}`}>
                    <i aria-hidden />
                    {STATUS[card.status]}
                  </span>
                </div>
                <div className="proto-card-val">
                  {card.value}
                  {card.denominator && <small>{card.denominator}</small>}
                </div>
                <div className="proto-card-unit">{card.unit}</div>
                <div className="proto-card-qual">{card.qualifier}</div>
                <div className="proto-card-inst">{card.instrument}</div>
              </Link>
            ))}
          </div>
        </section>

        <p className="proto-foot">
          Prototype · live data, warm theme scoped to this route. The coach copy is rules-based;
          persistence, the fingerprint and the AI selection are not built yet.
        </p>
      </div>
    </div>
  );
}

function TopBar() {
  return (
    <header className="proto-top">
      <div className="proto-top-inner">
        <Link className="proto-brand" to="/prototype/home">
          <span className="proto-mark" aria-hidden>
            あ
          </span>
          <span>Adaptive Learning</span>
          <span className="proto-tag">Prototype</span>
        </Link>
        <nav className="proto-nav">
          <Link to="/">Dashboard</Link>
          <Link to="/practice">Practice</Link>
          <Link to="/progress/topics">Topics</Link>
        </nav>
        <Link className="proto-exit" to="/">
          ← Back to app
        </Link>
      </div>
    </header>
  );
}
