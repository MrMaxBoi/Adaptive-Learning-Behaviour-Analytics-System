import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../api/hooks.js';
import { DownloadCsvButton } from '../components/DownloadCsvButton.js';
import { ProfileSkeleton } from '../components/ui/Skeletons.js';

const GOAL_PRESETS = [10, 20, 30, 50];

/**
 * Profile (FR-03): display name, daily goal and class code. The daily goal
 * feeds the dashboard's goal ring; the class code links the learner to an
 * educator's class view (FR-54). Role is never editable here (NFR-05).
 */
export function ProfilePage() {
  const api = useApi();
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });

  const [name, setName] = useState('');
  const [goal, setGoal] = useState<number | ''>('');
  const [classCode, setClassCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!me.data) return;
    setName(me.data.displayName);
    setGoal(me.data.dailyGoal ?? '');
    setClassCode(me.data.classCode ?? '');
  }, [me.data]);

  if (me.isLoading) return <ProfileSkeleton />;
  if (me.isError || !me.data) return <p className="error">Could not load your profile.</p>;

  const isEducator = me.data.role === 'educator';
  const codeValid = /^[A-Za-z0-9-]*$/.test(classCode.trim());

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!codeValid) return;
    setSaving(true);
    setStatus(null);
    try {
      await api.updateMe({
        displayName: name.trim() || undefined,
        ...(goal !== '' ? { dailyGoal: goal } : {}),
        ...(isEducator ? {} : { classCode: classCode.trim() || null }),
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['me'] }),
        qc.invalidateQueries({ queryKey: ['summary'] }),
        qc.invalidateQueries({ queryKey: ['verdicts'] }),
        // The goal is part of the Today plan; refresh it so Home shows the new target.
        qc.invalidateQueries({ queryKey: ['today'] }),
      ]);
      setStatus({ kind: 'ok', text: 'Saved.' });
    } catch (err) {
      setStatus({ kind: 'error', text: err instanceof Error ? err.message : 'Could not save.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="profile-page">
      <header className="profile-head">
        <div>
          <span className="practice-eyebrow">Profile</span>
          <h1>Your profile</h1>
          <p className="profile-sub">{me.data.email}</p>
        </div>
        <span className="profile-role">
          <i aria-hidden="true" />
          {isEducator ? 'Educator' : 'Learner'}
        </span>
      </header>

      <form className="profile-form" onSubmit={save}>
        <label className="profile-field">
          <span className="profile-label">Display name</span>
          <input
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            autoComplete="nickname"
          />
        </label>

        <div className="profile-field" role="group" aria-labelledby="goal-label">
          <span id="goal-label" className="profile-label">
            Daily goal <span>questions</span>
          </span>
          <div className="goal-presets">
            {GOAL_PRESETS.map((g) => (
              <button
                type="button"
                key={g}
                className={`chip ${goal === g ? 'selected' : ''}`}
                aria-pressed={goal === g}
                onClick={() => setGoal(g)}
              >
                {g}
              </button>
            ))}
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={500}
              aria-label="Custom daily goal"
              placeholder="Custom"
              value={goal}
              onChange={(e) =>
                setGoal(e.target.value ? Math.max(1, Math.min(500, Number(e.target.value))) : '')
              }
            />
          </div>
        </div>

        <label className="profile-field">
          <span className="profile-label">Class code</span>
          <input
            value={classCode}
            maxLength={24}
            placeholder="From your teacher (optional)"
            autoCapitalize="characters"
            onChange={(e) => setClassCode(e.target.value)}
            aria-invalid={!codeValid}
            readOnly={isEducator}
          />
          <span className={codeValid ? 'profile-hint' : 'profile-hint is-error'}>
            {isEducator
              ? 'This is the class you teach. Share it with your learners. Only an admin can change it.'
              : codeValid
                ? 'Your teacher sees class totals and can download answers with names removed, never your name or email. Clear it to leave.'
                : 'Use letters, numbers and dashes only.'}
          </span>
        </label>

        <div className="profile-actions">
          <button className="primary" type="submit" disabled={saving || !codeValid}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
          {status && (
            <span className={status.kind === 'ok' ? 'profile-saved' : 'profile-error'} role="status">
              {status.text}
            </span>
          )}
        </div>
      </form>

      <section className="profile-data">
        <h2>Your data</h2>
        <p className="profile-hint">
          Download every answer you&apos;ve given as a spreadsheet (CSV): when you answered, the topic, what you
          picked, whether it was right and how long you took.
        </p>
        <DownloadCsvButton label="Download my answers (CSV)" download={api.downloadMyAttempts} />
        {!isEducator && (
          <p className="profile-replay-line">
            <Link className="profile-replay" to="/welcome">
              Replay the intro
            </Link>{' '}
            · the three-screen explanation you saw when you joined.
          </p>
        )}
      </section>

      <p className="profile-legal">
        <Link to="/terms">Terms of Service</Link> · <Link to="/privacy">Privacy Policy</Link>
        {me.data.termsAcceptedAt && (
          <>
            {' '}
            · accepted{' '}
            {new Date(me.data.termsAcceptedAt).toLocaleDateString(undefined, {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
            {me.data.termsVersion ? ` (v${me.data.termsVersion})` : ''}
          </>
        )}
      </p>
    </div>
  );
}
