import { useQuery } from '@tanstack/react-query';
import type { ClassStage } from '@fyp/shared';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApi } from '../api/hooks.js';
import { MetricCard } from '../components/MetricCard.js';
import { DownloadCsvButton } from '../components/DownloadCsvButton.js';
import { PHONE, useMediaQuery } from '../hooks/useMediaQuery.js';

const STAGE_LABEL: Record<ClassStage, string> = {
  not_started: 'Not started',
  cold_start: 'Getting started',
  foundation_building: 'Building foundations',
  core_practice: 'Core practice',
  adaptive_review: 'Mostly reviewing',
  advanced_expansion: 'Expanding',
};

function weekLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return `w/c ${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })}`;
}

/**
 * Educator class view (FR-54, §7.3). Class totals only: accuracy by week, the
 * topics most learners are weak at, and how many learners are at each stage.
 * The server checks the role and that this is the educator's own class.
 */
export function EducatorPage() {
  const api = useApi();
  const phone = useMediaQuery(PHONE);
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });
  const code = me.data?.classCode ?? null;
  const overview = useQuery({
    queryKey: ['class-overview', code],
    queryFn: () => api.getClassOverview(code!),
    enabled: me.data?.role === 'educator' && Boolean(code),
  });

  if (me.isLoading) return <p className="muted">Loading…</p>;
  if (me.data?.role !== 'educator') return <p className="muted">This page is for educators.</p>;
  if (!code) return <p className="muted">No class is linked to your account yet. Ask an admin to set one.</p>;
  if (overview.isLoading) return <p className="muted">Loading class {code}…</p>;
  if (overview.isError || !overview.data) return <p className="error">Could not load class {code}.</p>;

  const o = overview.data;
  const maxStage = Math.max(1, ...o.stages.map((s) => s.learners));
  const chartHeight = phone ? 160 : 220;

  return (
    <div className="dash educator">
      <header className="dash-head">
        <h1>Class {o.classCode}</h1>
        <p className="muted">{o.sentence}</p>
      </header>

      <div className="tier tier-class">
        <section className="metric class-stats">
          <h3>At a glance</h3>
          <div className="stat-row">
            <div><span className="big-number">{o.learnerCount}</span><span className="stat-label">learners</span></div>
            <div><span className="big-number">{o.activeThisWeek}</span><span className="stat-label">active this week</span></div>
            <div>
              <span className="big-number">{o.accuracyTrend.at(-1)?.value ?? '–'}{o.accuracyTrend.length ? '%' : ''}</span>
              <span className="stat-label">latest weekly accuracy</span>
            </div>
          </div>
          <p className="field-hint">Share the code <strong>{o.classCode}</strong> with learners. They join from their Profile page.</p>
          <DownloadCsvButton
            label="Download class answers (CSV)"
            download={() => api.downloadClassAttempts(o.classCode)}
          />
          <p className="field-hint">Learners appear as learner-1, learner-2… with dates but no times. The labels are reshuffled on every download.</p>
        </section>

        <MetricCard title="Class accuracy by week" sentence="Share of all answers in the class that were correct, per week." className="class-accuracy">
          {o.accuracyTrend.length > 1 ? (
            <ResponsiveContainer width="100%" height={chartHeight}>
              <LineChart data={o.accuracyTrend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" tickFormatter={weekLabel} minTickGap={24} />
                <YAxis domain={[0, 100]} ticks={[0, 50, 100]} />
                <Tooltip labelFormatter={(v) => weekLabel(String(v))} />
                <Line type="monotone" dataKey="value" name="Accuracy %" stroke="var(--primary)" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="empty-hint">The trend appears after two weeks of class activity.</p>
          )}
        </MetricCard>

        <MetricCard
          title="Topics learners find hardest"
          sentence={o.weakSkills.length ? 'How many learners are weak at each topic, out of everyone in the class.' : 'No learner is weak at any topic right now.'}
          className="class-weak"
        >
          {o.weakSkills.length > 0 && (
            <ul className="hbar-list">
              {o.weakSkills.map((s) => (
                <li key={s.skillId}>
                  <div className="hbar-label">
                    <span>{s.skillName}</span>
                    <span className="muted">{s.learnersWeak} of {o.learnerCount} · avg {s.avgMasteryPercent}%</span>
                  </div>
                  <div className="progress-bar"><span className="weak-fill" style={{ width: `${(s.learnersWeak / Math.max(1, o.learnerCount)) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </MetricCard>

        <MetricCard title="Where learners are" sentence="Each learner's stage at their most recent session." className="class-stages">
          <ul className="hbar-list">
            {o.stages.map((s) => (
              <li key={s.stage}>
                <div className="hbar-label">
                  <span>{STAGE_LABEL[s.stage]}</span>
                  <span className="muted">{s.learners}</span>
                </div>
                <div className="progress-bar"><span style={{ width: `${(s.learners / maxStage) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        </MetricCard>
      </div>

      <p className="field-hint privacy-note">You see class totals only. Individual learners' answers stay private.</p>
    </div>
  );
}
