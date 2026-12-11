import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { ClassLearnerRow, ClassStage } from '@fyp/shared';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApi } from '../api/hooks.js';
import { MetricCard } from '../components/MetricCard.js';
import { DownloadCsvButton } from '../components/DownloadCsvButton.js';
import {
  InstrumentBar,
  InstrumentMatrix,
  InstrumentSpark,
  ReadoutCard,
  ReadoutGrid,
  type WarmStatus,
} from '../components/ui/index.js';
import { PHONE, useMediaQuery } from '../hooks/useMediaQuery.js';

const STAGE_LABEL: Record<ClassStage, string> = {
  not_started: 'Not started',
  cold_start: 'Getting started',
  foundation_building: 'Building foundations',
  core_practice: 'Core practice',
  adaptive_review: 'Mostly reviewing',
  advanced_expansion: 'Expanding',
};

const FLAG_LABEL: Record<ClassLearnerRow['flag'], string> = {
  lapsed: 'Lapsed',
  stalled: 'Reviewing only',
  needs_work: 'Needs work',
  coasting: 'Coasting',
  new: 'New',
  on_track: 'On track',
};

const FLAG_TONE: Record<ClassLearnerRow['flag'], string> = {
  lapsed: 'risk',
  stalled: 'warn',
  needs_work: 'risk',
  coasting: 'warn',
  new: 'muted',
  on_track: 'ok',
};

const MODALITY_LABEL: Record<string, string> = {
  mcq: 'Multiple choice',
  listen: 'Listening',
  lookalike: 'Look-alike',
  build: 'Build the word',
  type: 'Type the answer',
  other: 'Unclassified',
};

const PERIODS = [
  { weeks: 1, label: '1 week' },
  { weeks: 4, label: '4 weeks' },
  { weeks: 12, label: 'Term' },
];

function periodLabel(weeks: number): string {
  return PERIODS.find((p) => p.weeks === weeks)?.label ?? `${weeks} weeks`;
}

function weekLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return `w/c ${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })}`;
}

function fmtSigned(n: number | null, unit = ''): string {
  if (n === null) return '–';
  const rounded = Math.round(n * 10) / 10;
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded}${unit ? ` ${unit}` : ''}`;
}

function fmtMinutes(n: number | null): string {
  return n === null ? '–' : `${Math.round(n)} min`;
}

/**
 * Class-level status words. The thresholds are policy, not measurement; they
 * mirror the per-learner accuracy bands so one vocabulary colours both levels.
 */
function memoryStatus(atRisk: number, items: number): WarmStatus {
  if (items === 0) return 'new';
  const share = atRisk / items;
  return share >= 0.3 ? 'act' : share >= 0.15 ? 'watch' : 'good';
}

function topicStatus(weak: number, opened: number): WarmStatus {
  if (opened === 0) return 'new';
  const share = weak / opened;
  return share >= 0.4 ? 'act' : share >= 0.2 ? 'watch' : 'good';
}

function accuracyStatus(percent: number | null): WarmStatus {
  if (percent === null) return 'new';
  return percent >= 70 ? 'good' : percent >= 50 ? 'watch' : 'act';
}

function consistencyStatus(active: number, learners: number): WarmStatus {
  if (learners === 0) return 'new';
  const share = active / learners;
  return share >= 0.7 ? 'good' : share >= 0.4 ? 'watch' : 'act';
}

function learnerConsistencyStatus(activeDays: number, answers: number): WarmStatus {
  if (answers === 0) return 'new';
  return activeDays >= 4 ? 'good' : activeDays >= 2 ? 'watch' : 'act';
}

function deltaTone(n: number | null, goodIsDown = false): string | undefined {
  if (n === null || n === 0) return undefined;
  const good = goodIsDown ? n < 0 : n > 0;
  return good ? 'ok' : 'risk';
}

function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

function Cell({ value, label, tone }: { value: string | number; label: string; tone?: string }) {
  return (
    <div className={`class-cell${tone ? ` is-${tone}` : ''}`}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

/**
 * Educator class review (FR-54, §7.3), rebuilt around the same four pillars a
 * learner sees on Home: Memory, Topics, Accuracy, Consistency. Each card carries
 * one number and its honest denominator; the sections underneath are the
 * analysis. Class totals and term-stable pseudonyms only (NFR-05); the one
 * item-level view is a single learner, opened on tap, never preloaded.
 */
export function EducatorPage() {
  const api = useApi();
  const phone = useMediaQuery(PHONE);
  const [period, setPeriod] = useState(4);
  const [segment, setSegment] = useState('all');
  const [selected, setSelected] = useState<string | null>(null);
  const [openTopic, setOpenTopic] = useState<string | null>(null);

  const me = useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });
  const code = me.data?.classCode ?? null;
  const overview = useQuery({
    queryKey: ['class-review', code, period, segment],
    queryFn: () => api.getClassOverview(code!, { period, segment }),
    enabled: me.data?.role === 'educator' && Boolean(code),
  });
  const learner = useQuery({
    queryKey: ['class-learner', code, selected, period],
    queryFn: () => api.getClassLearner(code!, selected!, { period }),
    enabled: Boolean(code && selected),
  });

  if (me.isLoading) return <p className="muted">Loading…</p>;
  if (me.data?.role !== 'educator') return <p className="muted">This page is for educators.</p>;
  if (!code) return <p className="muted">No class is linked to your account yet. Ask an admin to set one.</p>;
  if (overview.isLoading) return <p className="muted">Reading class {code}…</p>;
  if (overview.isError || !overview.data) return <p className="error">Could not load class {code}.</p>;

  const o = overview.data;
  const mem = o.memory;
  const con = o.consistency;
  const chartHeight = phone ? 200 : 260;

  const spread = o.perLearner.reduce(
    (acc, r) => {
      if (r.answers < 5 || r.accuracy === null) acc.tooFew++;
      else if (r.accuracy < 50) acc.under50++;
      else if (r.accuracy < 70) acc.fifty++;
      else if (r.accuracy < 85) acc.seventy++;
      else acc.eightyFive++;
      return acc;
    },
    { under50: 0, fifty: 0, seventy: 0, eightyFive: 0, tooFew: 0 },
  );

  const weakest = o.stuck.topics[0];

  const openLearner = (pseudonym: string) => {
    setSelected(pseudonym);
    setOpenTopic(null);
    window.setTimeout(() => scrollToSection('learner-view'), 0);
  };

  return (
    <div className="dash educator class-review">
      <header className="dash-head class-head">
        <div>
          <p className="class-eyebrow">Class review</p>
          <h1>Class {o.classCode}</h1>
          <p className="muted">
            {o.learnerCount} learner{o.learnerCount === 1 ? '' : 's'} · {periodLabel(o.periodWeeks)} ·{' '}
            {o.segment.label}
            {o.smallSample ? ' · small sample: read as description' : ''}
          </p>
        </div>
        <DownloadCsvButton
          label="Download class answers (CSV)"
          download={() => api.downloadClassAttempts(o.classCode)}
        />
      </header>

      {selected ? (
        <section className="class-learner" id="learner-view">
          <div className="class-learner-head">
            <button type="button" className="link-btn class-back" onClick={() => setSelected(null)}>
              ← Back to the class
            </button>
            <span className="class-learner-id">{selected}</span>
            <span className={`class-flag is-${FLAG_TONE[learner.data?.flag ?? 'new']}`}>
              {FLAG_LABEL[learner.data?.flag ?? 'new']}
            </span>
            {learner.data && (
              <span className="muted class-learner-meta">
                {STAGE_LABEL[learner.data.stage]} ·{' '}
                {learner.data.lastActiveDays === null
                  ? 'never active'
                  : `last active ${learner.data.lastActiveDays}d ago`}
              </span>
            )}
          </div>

          {learner.isLoading && <p className="muted">Reading {selected}…</p>}
          {learner.isError && <p className="error">Could not read {selected}.</p>}
          {learner.data && (
            <>
              <p className="class-learner-sentence">{learner.data.sentence}</p>

              <ReadoutGrid>
                <ReadoutCard
                  index="01"
                  name="Memory"
                  status={memoryStatus(learner.data.memory.atRisk, learner.data.memory.items)}
                  value={learner.data.memory.strong + learner.data.memory.fading}
                  denominator={learner.data.memory.items ? `/${learner.data.memory.items}` : null}
                  unit="holding"
                  qualifier={
                    learner.data.memory.atRisk > 0 ? (
                      <span className="neg">{learner.data.memory.atRisk} at risk</span>
                    ) : (
                      <span className="ok">nothing at risk</span>
                    )
                  }
                  instrument={
                    <InstrumentBar
                      segments={[
                        { value: learner.data.memory.strong, tone: 'ok' },
                        { value: learner.data.memory.fading, tone: 'warn' },
                        { value: learner.data.memory.atRisk, tone: 'risk' },
                      ]}
                    />
                  }
                  onSelect={() => scrollToSection('learner-memory')}
                />
                <ReadoutCard
                  index="02"
                  name="Topics"
                  status={topicStatus(
                    learner.data.topics.filter((t) => t.status === 'weak').length,
                    learner.data.topics.length,
                  )}
                  value={learner.data.topics.filter((t) => t.answers > 0).length}
                  denominator={`/${learner.data.topics.length}`}
                  unit="practised"
                  qualifier={`${learner.data.topics.filter((t) => t.status === 'mastered').length} mastered`}
                  instrument={
                    <InstrumentMatrix
                      total={learner.data.topics.length}
                      mastered={learner.data.topics.filter((t) => t.status === 'mastered').length}
                      opened={learner.data.topics.filter((t) => t.answers > 0).length}
                    />
                  }
                  onSelect={() => scrollToSection('learner-topics')}
                />
                <ReadoutCard
                  index="03"
                  name="Accuracy"
                  status={accuracyStatus(learner.data.accuracy.percent)}
                  value={learner.data.accuracy.percent ?? '–'}
                  denominator={learner.data.accuracy.percent === null ? null : '%'}
                  unit="right"
                  qualifier={
                    learner.data.accuracy.medianMs === null
                      ? 'no timing'
                      : `${(learner.data.accuracy.medianMs / 1000).toFixed(1)}s typical`
                  }
                  instrument={
                    <InstrumentBar
                      segments={[
                        { value: learner.data.accuracy.percent ?? 0, tone: 'ok' },
                        { value: 100 - (learner.data.accuracy.percent ?? 0), tone: 'risk' },
                      ]}
                    />
                  }
                  onSelect={() => scrollToSection('learner-accuracy')}
                />
                <ReadoutCard
                  index="04"
                  name="Consistency"
                  status={learnerConsistencyStatus(
                    learner.data.consistency.activeDays7,
                    learner.data.consistency.sessions,
                  )}
                  value={learner.data.consistency.activeDays7}
                  denominator="/7"
                  unit="days"
                  qualifier={`${learner.data.consistency.sessions} sessions`}
                  instrument={
                    <InstrumentBar
                      segments={[
                        { value: learner.data.consistency.activeDays7, tone: 'ok' },
                        { value: Math.max(0, 7 - learner.data.consistency.activeDays7), tone: 'risk' },
                      ]}
                    />
                  }
                  onSelect={() => scrollToSection('learner-consistency')}
                />
              </ReadoutGrid>

              <section className="metric class-pillar" id="learner-topics">
                <div className="class-pillar-head">
                  <span className="class-num">02</span>
                  <h3>Topics</h3>
                  <span className="class-pillar-tag">Tap for the words</span>
                </div>
                {learner.data.topics.length === 0 ? (
                  <p className="empty-hint">No topics started yet.</p>
                ) : (
                  <ul className="class-topic-list">
                    {learner.data.topics.map((t) => {
                      const open = openTopic === t.skillId;
                      const missed = learner.data.missed.filter((m) => m.skillId === t.skillId);
                      return (
                        <li key={t.skillId} className={`class-topic-item${open ? ' is-open' : ''}`}>
                          <button
                            type="button"
                            className="class-topic-btn"
                            aria-expanded={open}
                            onClick={() => setOpenTopic(open ? null : t.skillId)}
                          >
                            <span className="class-topic-name">{t.skillName}</span>
                            <span className={`class-topic-status is-${t.status}`}>{t.status.replace('_', ' ')}</span>
                            <span className="class-topic-meta">
                              {t.accuracy === null ? '–' : `${t.accuracy}%`} right · {t.answers} answers
                            </span>
                            <span className="class-topic-mastery">{t.masteryPercent}% mastery</span>
                            <span className="class-topic-caret" aria-hidden>
                              {open ? '−' : '+'}
                            </span>
                          </button>
                          {open && (
                            <div className="class-topic-body">
                              <p className="muted">
                                {t.wrong} wrong of {t.answers} in this window · {t.masteryPercent}% mastery
                              </p>
                              {missed.length === 0 ? (
                                <p className="empty-hint">No wrong answers here in this window.</p>
                              ) : (
                                <ul className="class-missed">
                                  {missed.map((m) => (
                                    <li key={m.questionId}>
                                      <span className="class-missed-prompt">{m.prompt}</span>
                                      <span className="class-missed-count">
                                        {m.wrong}/{m.answers} wrong
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <div className="class-pillar-grid">
                <section className="metric class-pillar" id="learner-memory">
                  <div className="class-pillar-head">
                    <span className="class-num">01</span>
                    <h3>Memory</h3>
                  </div>
                  <div className="class-cells">
                    <Cell value={learner.data.memory.strong} label="strong" />
                    <Cell value={learner.data.memory.fading} label="fading" />
                    <Cell value={learner.data.memory.atRisk} label="at risk" tone="risk" />
                    <Cell value={learner.data.memory.due} label="due now" />
                  </div>
                  <p className="class-foot">
                    Same retention estimate as the Memory page; {learner.data.memory.items} items seen.
                  </p>
                </section>

                <section className="metric class-pillar" id="learner-accuracy">
                  <div className="class-pillar-head">
                    <span className="class-num">03</span>
                    <h3>Accuracy</h3>
                  </div>
                  <div className="class-cells">
                    <Cell
                      value={learner.data.accuracy.percent === null ? '–' : `${learner.data.accuracy.percent}%`}
                      label="right"
                    />
                    <Cell
                      value={fmtSigned(learner.data.accuracy.deltaPts)}
                      label="vs prior"
                      tone={deltaTone(learner.data.accuracy.deltaPts)}
                    />
                    <Cell
                      value={
                        learner.data.accuracy.medianMs === null
                          ? '–'
                          : `${(learner.data.accuracy.medianMs / 1000).toFixed(1)}s`
                      }
                      label="median"
                    />
                    <Cell value={learner.data.consistency.abandoned} label="abandoned" />
                  </div>
                  <p className="class-foot">Accuracy is the engine's setpoint, not the learning outcome.</p>
                </section>

                <section className="metric class-pillar" id="learner-consistency">
                  <div className="class-pillar-head">
                    <span className="class-num">04</span>
                    <h3>Consistency</h3>
                  </div>
                  <div className="class-cells">
                    <Cell value={`${learner.data.consistency.activeDays7}/7`} label="days active" />
                    <Cell value={learner.data.consistency.sessions} label="sessions" />
                    <Cell value={learner.data.consistency.abandoned} label="abandoned" tone={learner.data.consistency.abandoned > 0 ? 'warn' : undefined} />
                    <Cell
                      value={learner.data.lastActiveDays === null ? 'never' : `${learner.data.lastActiveDays}d`}
                      label="last active"
                    />
                  </div>
                </section>
              </div>
            </>
          )}
        </section>
      ) : (
        <>
          <section className="class-deck" aria-label="Where the class stands">
            <div className="class-deck-head">Where the class stands</div>
            <ReadoutGrid>
              <ReadoutCard
                index="01"
                name="Memory"
                status={memoryStatus(mem.atRisk, mem.items)}
                value={mem.strong + mem.fading}
                denominator={mem.items ? `/${mem.items}` : null}
                unit="holding"
                qualifier={mem.atRisk > 0 ? `${mem.atRisk} at risk` : 'nothing at risk'}
                instrument={
                  <InstrumentBar
                    segments={[
                      { value: mem.strong, tone: 'ok' },
                      { value: mem.fading, tone: 'warn' },
                      { value: mem.atRisk, tone: 'risk' },
                    ]}
                  />
                }
                onSelect={() => scrollToSection('pillar-memory')}
              />
              <ReadoutCard
                index="02"
                name="Topics"
                status={topicStatus(o.topics.weak, o.topics.opened)}
                value={o.topics.opened}
                denominator={`/${o.topics.total}`}
                unit="opened"
                qualifier={`${o.topics.mastered} mastered`}
                instrument={
                  <InstrumentMatrix
                    total={o.topics.total}
                    mastered={o.topics.mastered}
                    opened={o.topics.opened}
                  />
                }
                onSelect={() => scrollToSection('pillar-topics')}
              />
              <ReadoutCard
                index="03"
                name="Accuracy"
                status={accuracyStatus(o.accuracy.percent)}
                value={o.accuracy.percent ?? '–'}
                denominator={o.accuracy.percent === null ? null : '%'}
                unit="right"
                qualifier={
                  weakest
                    ? `${weakest.learnersWeak} weak at ${weakest.skillName}`
                    : 'no weak topic'
                }
                instrument={
                  <InstrumentSpark
                    values={o.weekly.filter((w) => w.accuracy !== null).map((w) => w.accuracy as number)}
                  />
                }
                onSelect={() => scrollToSection('pillar-accuracy')}
              />
              <ReadoutCard
                index="04"
                name="Consistency"
                status={consistencyStatus(con.active7, o.learnerCount)}
                value={con.medianActiveDays7 === null ? '–' : con.medianActiveDays7}
                denominator="/7"
                unit="days"
                qualifier={`${con.active7} of ${o.learnerCount} practised`}
                instrument={
                  <InstrumentBar
                    segments={[
                      { value: con.active7, tone: 'ok' },
                      { value: Math.max(0, o.learnerCount - con.active7), tone: 'risk' },
                    ]}
                  />
                }
                onSelect={() => scrollToSection('pillar-consistency')}
              />
            </ReadoutGrid>
          </section>

          <div className="class-controls">
            <div className="class-control">
              <span className="class-control-label">Period</span>
              <div className="class-segbtns" role="group" aria-label="Period">
                {PERIODS.map((p) => (
                  <button
                    key={p.weeks}
                    type="button"
                    className={period === p.weeks ? 'is-on' : ''}
                    aria-pressed={period === p.weeks}
                    onClick={() => {
                      setPeriod(p.weeks);
                      setSegment('all');
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <label className="class-control">
              <span className="class-control-label">Segment</span>
              <select value={segment} onChange={(e) => setSegment(e.target.value)}>
                {o.segments.map((seg) => (
                  <option key={seg.key} value={seg.key}>
                    {seg.label} ({seg.learners})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <section className="metric class-pillar" id="pillar-memory">
            <div className="class-pillar-head">
              <span className="class-num">01</span>
              <h3>Memory</h3>
              <span className="class-pillar-tag">Items, not answers</span>
            </div>
            {mem.items === 0 ? (
              <p className="empty-hint">Nobody in this segment has reviewed an item yet.</p>
            ) : (
              <>
                <div className="class-cells">
                  <Cell value={mem.strong} label="strong" />
                  <Cell value={mem.fading} label="fading" tone="warn" />
                  <Cell value={mem.atRisk} label="at risk" tone="risk" />
                  <Cell value={mem.due} label="due now" />
                </div>
                <p className="class-foot">
                  {mem.learnersWithItems} of {o.learnerCount} learners have reviewed items. Bands use the
                  same retention estimate as the Memory page.
                </p>
              </>
            )}
          </section>

          <section className="metric class-pillar" id="pillar-topics">
            <div className="class-pillar-head">
              <span className="class-num">02</span>
              <h3>Topics</h3>
              <span className="class-pillar-tag">By wrong share</span>
            </div>
            {o.stuck.topics.length === 0 ? (
              <p className="empty-hint">No answers in this window.</p>
            ) : (
              <div className="class-table-wrap">
                <table className="class-table">
                  <thead>
                    <tr>
                      <th>Topic</th>
                      <th>Wrong</th>
                      <th>Answers</th>
                      <th>Learners</th>
                      <th>vs prior</th>
                    </tr>
                  </thead>
                  <tbody>
                    {o.stuck.topics.map((t) => (
                      <tr key={t.skillId}>
                        <td data-label="Topic">
                          <strong>{t.skillName}</strong>
                        </td>
                        <td data-label="Wrong">
                          <span className={`class-delta is-${t.wrongShare >= 40 ? 'risk' : t.wrongShare >= 25 ? 'warn' : 'ok'}`}>
                            {t.wrongShare}%
                          </span>
                        </td>
                        <td data-label="Answers">{t.answers}</td>
                        <td data-label="Learners">
                          {t.learnersAttempted} of {o.learnerCount}
                        </td>
                        <td data-label="vs prior">
                          <span className={`class-delta is-${deltaTone(t.deltaWrongPts, true) ?? 'muted'}`}>
                            {fmtSigned(t.deltaWrongPts, 'pts')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="class-split">
              <div>
                <h4 className="class-sub">Question type</h4>
                {o.stuck.modalities.length === 0 ? (
                  <p className="empty-hint">No answers to compare.</p>
                ) : (
                  <ul className="class-hbars">
                    {o.stuck.modalities.map((m) => (
                      <li key={m.type}>
                        <span>{MODALITY_LABEL[m.type] ?? m.type}</span>
                        <span className="class-hbar">
                          <i style={{ width: `${m.wrongShare}%` }} />
                        </span>
                        <b>{m.wrongShare}%</b>
                        <small>{m.answers}</small>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h4 className="class-sub">Stage flow</h4>
                <div className="class-cells is-tight">
                  <Cell value={o.learning.movedUp} label="moved up" tone="ok" />
                  <Cell value={o.learning.stayed} label="stayed" />
                  <Cell value={o.learning.movedDown} label="moved down" tone={o.learning.movedDown > 0 ? 'risk' : undefined} />
                  <Cell value={o.learning.neverStarted} label="not started" />
                </div>
                <p className="class-foot">
                  {o.stuck.newItemShare === null ? '–' : `${o.stuck.newItemShare}%`} of answers were new
                  content · {o.stuck.reviewOnlyLearners} reviewing only.
                </p>
              </div>
            </div>
          </section>

          <section className="metric class-pillar" id="pillar-accuracy">
            <div className="class-pillar-head">
              <span className="class-num">03</span>
              <h3>Accuracy</h3>
              <span className="class-pillar-tag">A setpoint, shown small</span>
            </div>
            <div className="class-cells">
              <Cell value={o.accuracy.percent === null ? '–' : `${o.accuracy.percent}%`} label="right" />
              <Cell
                value={fmtSigned(o.accuracy.deltaPts)}
                label="vs prior"
                tone={deltaTone(o.accuracy.deltaPts)}
              />
              <Cell value={spread.under50} label="under 50%" tone={spread.under50 > 0 ? 'risk' : undefined} />
              <Cell value={spread.eightyFive} label="85% or more" tone="ok" />
            </div>
            <div className="class-split">
              <MetricCard
                title="Participation and accuracy"
                sentence="Bars: learners who answered. Line: accuracy. A week with no answers is a gap, not a zero."
                className="class-chart"
              >
                <ResponsiveContainer width="100%" height={chartHeight}>
                  <ComposedChart data={o.weekly} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="week" tickFormatter={weekLabel} minTickGap={22} />
                    <YAxis yAxisId="left" allowDecimals={false} domain={[0, Math.max(4, o.learnerCount)]} />
                    <YAxis yAxisId="right" orientation="right" domain={[0, 100]} ticks={[0, 50, 100]} width={30} />
                    <Tooltip
                      labelFormatter={(v) => weekLabel(String(v))}
                      formatter={(value, name) =>
                        name === 'Accuracy %' ? [`${value}%`, name] : [String(value), name]
                      }
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="activeLearners"
                      name="Learners"
                      fill="var(--surface-2)"
                      stroke="var(--border-strong)"
                      radius={[3, 3, 0, 0]}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="accuracy"
                      name="Accuracy %"
                      stroke="var(--primary)"
                      strokeWidth={2}
                      connectNulls={false}
                      dot={{ r: 2.5 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </MetricCard>
              <div>
                <h4 className="class-sub">The spread</h4>
                <p className="class-foot">
                  Each learner's own accuracy, so one heavy user cannot carry the class figure.
                </p>
                <div className="class-cells is-tight">
                  <Cell value={spread.under50} label="under 50" tone="risk" />
                  <Cell value={spread.fifty} label="50–69" tone="warn" />
                  <Cell value={spread.seventy} label="70–84" tone="ok" />
                  <Cell value={spread.eightyFive} label="85+" tone="ok" />
                </div>
                <p className="class-foot">
                  {spread.tooFew} learner{spread.tooFew === 1 ? '' : 's'} had fewer than 5 answers and are
                  not banded. Accuracy sits near 70-80% by design: the engine serves items at the edge.
                </p>
              </div>
            </div>
          </section>

          <section className="metric class-pillar" id="pillar-consistency">
            <div className="class-pillar-head">
              <span className="class-num">04</span>
              <h3>Consistency</h3>
              <span className="class-pillar-tag">Last 7 days</span>
            </div>
            <div className="class-cells">
              <Cell value={`${con.active7}/${o.learnerCount}`} label="practised" />
              <Cell value={con.medianActiveDays7 === null ? '–' : con.medianActiveDays7} label="median days /7" />
              <Cell value={o.dose.lapsed14} label="lapsed 14d+" tone={o.dose.lapsed14 > 0 ? 'risk' : undefined} />
              <Cell value={con.sessionsPerLearner === null ? '–' : con.sessionsPerLearner} label="sessions each" />
            </div>
            <div className="class-days" role="img" aria-label="Learners active on each of the last seven days">
              {con.days.map((d) => (
                <span className="class-day" key={d.date} title={`${d.learners} learners on ${d.date}`}>
                  <i style={{ height: `${Math.max(4, (d.learners / Math.max(1, o.learnerCount)) * 100)}%` }} />
                  <small>
                    {new Date(`${d.date}T00:00:00Z`).toLocaleDateString(undefined, {
                      weekday: 'narrow',
                      timeZone: 'UTC',
                    })}
                  </small>
                </span>
              ))}
            </div>
            <p className="class-foot">
              {o.dose.answers} answers, {o.dose.top2Share === null ? '–' : `${o.dose.top2Share}%`} from the two
              busiest learners; median session {fmtMinutes(o.dose.medianSessionMinutes)}. Answers are a
              denominator, never a headline.
            </p>
          </section>

          <section className="metric class-pillar" id="pillar-scope">
            <div className="class-pillar-head">
              <h3>Who needs what?</h3>
              <span className="class-pillar-tag">Tap a row</span>
            </div>
            {o.perLearner.length === 0 ? (
              <p className="empty-hint">No learners match this segment.</p>
            ) : (
              <div className="class-table-wrap">
                <table className="class-table is-clickable">
                  <thead>
                    <tr>
                      <th>Learner</th>
                      <th>Last active</th>
                      <th>Sessions</th>
                      <th>Answers</th>
                      <th>Accuracy</th>
                      <th>Gain</th>
                      <th>Stage</th>
                      <th>Due</th>
                      <th>Flag</th>
                      <th aria-label="Open" />
                    </tr>
                  </thead>
                  <tbody>
                    {o.perLearner.map((r) => (
                      <tr key={r.pseudonym} onClick={() => openLearner(r.pseudonym)}>
                        <td data-label="Learner">
                          <strong>{r.pseudonym}</strong>
                        </td>
                        <td data-label="Last active">
                          {r.lastActiveDays === null ? 'never' : `${r.lastActiveDays}d ago`}
                        </td>
                        <td data-label="Sessions">{r.sessions}</td>
                        <td data-label="Answers">{r.answers}</td>
                        <td data-label="Accuracy">{r.accuracy === null ? '–' : `${r.accuracy}%`}</td>
                        <td data-label="Gain">
                          <span className={`class-delta is-${deltaTone(r.gainPts) ?? 'muted'}`}>
                            {fmtSigned(r.gainPts)}
                          </span>
                        </td>
                        <td data-label="Stage">{STAGE_LABEL[r.stage]}</td>
                        <td data-label="Due">{r.dueBacklog}</td>
                        <td data-label="Flag">
                          <span className={`class-flag is-${FLAG_TONE[r.flag]}`}>{FLAG_LABEL[r.flag]}</span>
                        </td>
                        <td className="class-row-go">
                          <button
                            type="button"
                            className="link-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              openLearner(r.pseudonym);
                            }}
                          >
                            Open →
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="class-foot">
              Pseudonyms are stable for the term and derived one-way from the account id. No names or emails
              are shown; item-level detail opens one learner at a time.
            </p>
          </section>

          <p className="field-hint privacy-note">
            No names or emails reach this page. Per-learner detail is visible to you as the class's
            educator, and only one learner is loaded at a time.
          </p>
        </>
      )}
    </div>
  );
}
