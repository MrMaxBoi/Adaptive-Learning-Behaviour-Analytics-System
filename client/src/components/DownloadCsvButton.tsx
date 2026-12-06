import { useState } from 'react';
import { Icon } from './ui/Icon.js';

/** A button that runs a CSV download (FR-56) and reports failures inline. */
export function DownloadCsvButton({ label, download }: { label: string; download: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      await download();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="row">
      <button type="button" className="ghost download-btn" onClick={run} disabled={busy}>
        {busy ? (
          'Preparing…'
        ) : (
          <>
            <Icon name="download" size={16} /> {label}
          </>
        )}
      </button>
      {error && <span className="error-text" role="status">{error}</span>}
    </div>
  );
}
