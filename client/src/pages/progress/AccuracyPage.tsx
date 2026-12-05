import type { AccuracyDiagnosisResponse } from '@fyp/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { OverallAccuracy } from '../../components/metrics.js';
import { DetailsDrawer } from '../../components/verdict.js';
import { PHONE, useMediaQuery } from '../../hooks/useMediaQuery.js';
import { useAccuracy, useSummary } from './queries.js';

/**
 * Accuracy & speed is a diagnosis: why answers are being lost in a recent
 * window, and what is slow but still right. It deliberately has no Practise
 * button and no clickable rows -- the page's job is to explain, Practice's is
 * to act. Counts are answers, never bare percentages, so a small sample cannot
 * become a headline.
 */
const CAUSES = ['confusion', 'forgotten', 'careless', 'unlearned'] as const;

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

/** "Hiragana N row (2) · Hiragana R row (1)" for a finding's evidence. */
function tallyTopics(rows: Array<{ name: string; count: number }>): string {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(row.name, (totals.get(row.name) ?? 0) + row.count);
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => `${name} (${count})`)
    .join(' · ');
}

function missesWord(n: number): string {
  return n === 1 ? 'miss' : 'misses';
}

export function AccuracyPage() {
  const phone = useMediaQuery(PHONE);
  const diagnosis = useAccuracy();
  const summary = useSummary();

  if (diagnosis.isLoading) return <p className="muted">Loading…</p>;
  if (!diagnosis.data) return <p className="error">Could not load this page.</p>;
  const d = diagnosis.data;
  const headline = buildHeadline(d);

  return (
    <div className="dash pillar acc-page">
      <Link to="/" className="back-link">
        ← Dashboard
      </Link>
      <header className="dash-head">
        <h1>Accuracy &amp; speed</h1>
      </header>

      <section className="acc-card" aria-label="What is costing you">
        <div className="acc-card-head">
          <span className="acc-eyebrow">
            {d.status === 'ready' ? "WHAT'S COSTING YOU" : 'IN SHORT'}
          </span>
          <span className="acc-window">
            LAST {d.windowDays} DAYS · {d.recent.answers}{' '}
            {d.recent.answers === 1 ? 'ANSWER' : 'ANSWERS'}
          </span>
        </div>

        <div className={`acc-hero tone-${headline.tone}`}>
          <h2>{headline.title}</h2>
          <p>{headline.sub}</p>
        </div>

        {d.status === 'ready' && (
          <div className="acc-rows">
            {d.causes.confusion.count > 0 && (
              <Row
                count={d.causes.confusion.count}
                unit="MISSES"
                title="Look-alike pairs"
                sub="Not a gap in knowledge: your wrong answer is a specific other item, again and again."
              >
                <div className="acc-evidence">
                  {d.causes.confusion.pairs.map((p) => (
                    <span className="acc-pair" key={`${p.expected.conceptId}>${p.chosen.conceptId}`}>
                      <span className="acc-face">{p.expected.display ?? p.expected.label}</span>
                      <span className="acc-x" aria-label="read as">
                        →
                      </span>
                      <span className="acc-face wrong">{p.chosen.display ?? p.chosen.label}</span>
                      <span className="acc-mult">×{p.count}</span>
                    </span>
                  ))}
                </div>
                {d.causes.confusion.pairs.length > 0 && (
                  <p className="acc-topic-note">
                    Most in{' '}
                    {tallyTopics(
                      d.causes.confusion.pairs.map((p) => ({
                        name: p.expected.skillName,
                        count: p.count,
                      })),
                    )}
                  </p>
                )}
              </Row>
            )}

            {d.causes.forgotten.count > 0 && (
              <Row
                count={d.causes.forgotten.count}
                unit="MISSES"
                title="Forgotten"
                sub="You had these right before. They decayed rather than never landing."
              >
                <div className="acc-evidence">
                  {d.causes.forgotten.items.map((i) => (
                    <span className="acc-chip" key={i.conceptId}>
                      <b>{i.display ?? i.label}</b>
                      {i.display && i.display !== i.label ? ` · ${i.label}` : ''}
                    </span>
                  ))}
                </div>
                {d.causes.forgotten.items.length > 0 && (
                  <p className="acc-topic-note">
                    Most in{' '}
                    {tallyTopics(
                      d.causes.forgotten.items.map((i) => ({ name: i.skillName, count: 1 })),
                    )}
                  </p>
                )}
              </Row>
            )}

            {d.slow.count > 0 && (
              <Row
                count={d.slow.count}
                unit={d.slow.count === 1 ? 'TOPIC' : 'TOPICS'}
                title="Slow, not wrong"
                sub="Mostly right, but slower than your own pace. The cost is time, not a gap in knowledge."
              >
                <div>
                  {d.slow.topics.map((t) => (
                    <div className="acc-slow" key={t.skillId}>
                      <b>{t.name}</b>
                      <span>
                        {t.count} {t.count === 1 ? 'item' : 'items'} · {seconds(t.medianMs)} ·{' '}
                        {t.accuracy}% right
                      </span>
                    </div>
                  ))}
                </div>
              </Row>
            )}

            {d.causes.careless.count > 0 && (
              <Row
                count={d.causes.careless.count}
                unit="MISSES"
                title="Careless"
                sub="Wrong before you had read it. Slowing down on the answer screen is the whole fix."
              />
            )}

            {d.causes.unlearned.count > 0 && (
              <Row
                count={d.causes.unlearned.count}
                unit="MISSES"
                title="Still learning"
                sub="New items that have never been right yet. These aren't a problem; they're the material."
              />
            )}
          </div>
        )}

        <div className="acc-moving">
          <span>
            Accuracy{' '}
            {d.recent.accuracy === null ? (
              <b>—</b>
            ) : (
              <b>{d.recent.accuracy}%</b>
            )}
            {d.delta.accuracy !== null && (
              <>
                {' '}
                <em className={d.delta.accuracy >= 0 ? 'acc-up' : 'acc-down'}>
                  {d.delta.accuracy >= 0 ? '↑' : '↓'} {Math.abs(d.delta.accuracy)} pts
                </em>{' '}
                vs {d.previous.accuracy}% the {d.windowDays} days before
              </>
            )}
            {d.delta.accuracy === null && ' in this window'}
          </span>
          <span>
            Median{' '}
            {d.recent.medianMs === null ? (
              <b>—</b>
            ) : (
              <b>{seconds(d.recent.medianMs)}</b>
            )}
            {d.recent.medianMs !== null && d.previous.medianMs !== null
              ? ` (was ${seconds(d.previous.medianMs)})`
              : ''}
          </span>
        </div>
      </section>

      {summary.data && (
        <DetailsDrawer>
          <div className="span-all">
            <p className="acc-details-note">
              All-time, for context. The diagnosis above is the last {d.windowDays} days.
            </p>
            <OverallAccuracy
              data={summary.data.overallAccuracy}
              h={summary.data.highlights}
              height={phone ? 160 : 200}
            />
          </div>
        </DetailsDrawer>
      )}

      <details className="details-drawer pillar-how">
        <summary>How we work this out</summary>
        <div className="pillar-how-body">
          <p>
            The window is the last {d.windowDays} days; the comparison is the {d.windowDays} days
            before that. Every finding is a count of answers, so a topic with three answers cannot
            become the headline.
          </p>
          <p>
            Each wrong answer goes into one bucket, in this order. <strong>Look-alike</strong>: the
            answer you chose belongs to a different item (ね read as れ). <strong>Careless</strong>:
            wrong in under 1.5 seconds. <strong>Forgotten</strong>: you had it right before, so it
            decayed. <strong>Still learning</strong>: wrong on an item that has never been right.
          </p>
          <p>
            <strong>Slow</strong> is separate, and relative to you: an item counts when it is right
            at least 70% of the time but takes 1.6× your usual correct pace, and at least 2 seconds.
          </p>
        </div>
      </details>
    </div>
  );
}

/** The one sentence at the top: the dominant cause, or why there isn't one yet. */
function buildHeadline(d: AccuracyDiagnosisResponse): {
  title: string;
  sub: string;
  tone: 'no' | 'warn' | 'primary' | 'ok';
} {
  if (d.status === 'new') {
    return {
      title: 'No answers yet',
      sub: 'Your accuracy and speed show up after your first practice round.',
      tone: 'ok',
    };
  }
  if (d.recent.answers === 0) {
    return {
      title: `No answers in the last ${d.windowDays} days`,
      sub: 'Practise once and this page starts diagnosing again.',
      tone: 'ok',
    };
  }
  if (d.misses === 0) {
    return {
      title: `${d.recent.answers} answers, nothing wrong`,
      sub: 'No misses in the window. The one thing left to watch is speed, below.',
      tone: 'ok',
    };
  }
  if (d.status === 'too_early') {
    return {
      title: `${d.recent.answers} answers so far`,
      sub: 'The cause breakdown appears after 10 answers in the window, so one bad round cannot define you.',
      tone: 'ok',
    };
  }

  const dominant = CAUSES.map((key) => ({ key, count: d.causes[key].count })).sort(
    (a, b) => b.count - a.count,
  )[0]!;
  const n = dominant.count;
  const m = d.misses;
  const share = m === 1 ? 'Your only miss' : `${n} of your ${m} ${missesWord(m)}`;

  switch (dominant.key) {
    case 'confusion':
      return {
        title: m === 1 ? 'Your only miss was a look-alike pair' : `${share} are look-alike pairs`,
        sub: 'Not gaps in knowledge: your wrong answer is a specific other item, again and again.',
        tone: 'no',
      };
    case 'forgotten':
      return {
        title: m === 1 ? 'Your only miss was something you had right before' : `${share} are things you had right before`,
        sub: 'They decayed rather than never landing. A review round is the whole fix.',
        tone: 'warn',
      };
    case 'careless':
      return {
        title: m === 1 ? 'Your only miss came in under 1.5 seconds' : `${share} came in under 1.5 seconds`,
        sub: 'Wrong before you had read it. Slowing down on the answer screen is the whole fix.',
        tone: 'warn',
      };
    default:
      return {
        title: m === 1 ? 'Your only miss was an item still forming' : `${share} are items you are still learning`,
        sub: 'New items that have never been right yet. These are the material, not a problem.',
        tone: 'primary',
      };
  }
}

function Row({
  count,
  unit,
  title,
  sub,
  children,
}: {
  count: number;
  unit: string;
  title: string;
  sub: string;
  children?: ReactNode;
}) {
  return (
    <div className="acc-row">
      <div className="acc-count">
        {count}
        <small>{unit}</small>
      </div>
      <div className="acc-body">
        <b>{title}</b>
        <p>{sub}</p>
        {children}
      </div>
    </div>
  );
}
