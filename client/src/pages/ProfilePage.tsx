import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../api/hooks.js';
import { DownloadCsvButton } from '../components/DownloadCsvButton.js';
import { ProfileSkeleton } from '../components/ui/Skeletons.js';

/**
 * Profile (FR-03): your display name, your data and the legal record.
 * Role and class membership are assigned out of band (NFR-05), so there is
 * nothing to choose here; the daily goal is set once during onboarding.
 */
export function ProfilePage() {
  const api = useApi();
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.getMe() });

  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!me.data) return;
    setName(me.data.displayName);
  }, [me.data]);

  if (me.isLoading) return <ProfileSkeleton />;
  if (me.isError || !me.data) return <p className="error">Could not load your profile.</p>;

  const isEducator = me.data.role === 'educator';

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      await api.updateMe({ displayName: name.trim() || undefined });
      await qc.invalidateQueries({ queryKey: ['me'] });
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

        <div className="profile-actions">
          <button className="primary" type="submit" disabled={saving}>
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
