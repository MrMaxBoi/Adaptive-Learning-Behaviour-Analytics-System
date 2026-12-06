import './memoryCurve.css';

/**
 * The product's one explanatory diagram: a word's next review moving from 16
 * to 43 days after a right answer. Used on the sign-in page and in onboarding;
 * kept in one place so the numbers and the shape cannot drift between them.
 */
export function MemoryCurve({ caption }: { caption?: string }) {
  return (
    <figure className="memcurve">
      <svg
        className="memcurve-svg"
        viewBox="0 0 320 118"
        role="img"
        aria-label="A word's next review moved from 16 days to 43 days after one right answer"
      >
        <line
          x1="20"
          y1="66"
          x2="296"
          y2="66"
          stroke="var(--border)"
          strokeDasharray="3 4"
        />
        <text x="20" y="60" className="memcurve-label">
          50% · due
        </text>
        <path
          d="M20 20 C 80 26, 220 52, 292 66"
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2"
        />
        <circle cx="20" cy="20" r="3" fill="var(--primary)" />
        <circle cx="121" cy="35" r="3" fill="var(--muted)" />
        <circle cx="292" cy="66" r="3" fill="var(--primary)" />
        <text x="20" y="110" className="memcurve-label">
          today
        </text>
        <text x="120" y="80" textAnchor="middle" className="memcurve-label">
          was 16 days
        </text>
        <text x="292" y="80" textAnchor="end" className="memcurve-label">
          43 days
        </text>
      </svg>
      <figcaption className="memcurve-caption">
        {caption ??
          'One right answer moved this word’s next review from 16 days to 43. A miss would have brought it back tomorrow.'}
      </figcaption>
    </figure>
  );
}
