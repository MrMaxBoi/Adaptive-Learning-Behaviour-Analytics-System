import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import './ui.css';

/**
 * Warm UI primitives. They read only `--w-*` tokens from theme.css, so they
 * render correctly inside a `.theme-warm` subtree. Home uses them directly;
 * the other screens still use the legacy classes in styles.css.
 */

export type WarmStatus = 'act' | 'watch' | 'good' | 'new';

const STATUS_WORD: Record<WarmStatus, string> = {
  act: 'Act',
  watch: 'Watch',
  good: 'Good',
  new: 'New',
};

export function TopBar({
  badge,
  nav,
  right,
  home = '/',
}: {
  badge?: string;
  nav?: ReactNode;
  right?: ReactNode;
  home?: string;
}) {
  return (
    <header className="w-top">
      <div className="w-top-inner">
        <Link className="w-brand" to={home}>
          <span className="w-mark" aria-hidden>
            あ
          </span>
          <span>Adaptive Learning</span>
          {badge && <span className="w-tag">{badge}</span>}
        </Link>
        {nav && <nav className="w-nav">{nav}</nav>}
        {right && <div className="w-top-right">{right}</div>}
      </div>
    </header>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <span className="w-eyebrow">{children}</span>;
}

export function StatusDot({ status, showLabel = true }: { status: WarmStatus; showLabel?: boolean }) {
  return (
    <span
      className={`w-status ${status}`}
      aria-label={showLabel ? undefined : STATUS_WORD[status]}
    >
      <i aria-hidden />
      {showLabel && STATUS_WORD[status]}
    </span>
  );
}

export function Button({
  children,
  to,
  onClick,
  variant = 'primary',
  block = false,
  disabled = false,
  className = '',
}: {
  children: ReactNode;
  to?: string;
  onClick?: () => void;
  variant?: 'primary' | 'ghost';
  block?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const cls = `w-button w-button-${variant}${block ? ' w-button-block' : ''}${
    className ? ` ${className}` : ''
  }`;
  if (to) {
    return (
      <Link className={cls} to={to}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className={cls} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

export function ReadoutGrid({ children }: { children: ReactNode }) {
  return <div className="w-readout-grid">{children}</div>;
}

export function ReadoutCard({
  index,
  name,
  status,
  value,
  denominator,
  unit,
  qualifier,
  instrument,
  to,
  onSelect,
}: {
  index: string;
  name: string;
  status: WarmStatus;
  value: ReactNode;
  denominator?: string | null;
  unit: string;
  qualifier: ReactNode;
  instrument: ReactNode;
  to?: string;
  /** Used instead of `to` when the card jumps to a section on the same page. */
  onSelect?: () => void;
}) {
  const body = (
    <>
      <div className="w-readout-head">
        <span className="w-readout-idx">{index}</span>
        <span className="w-readout-name">{name}</span>
        <StatusDot status={status} />
        {(to || onSelect) && (
          <span className="w-readout-go" aria-hidden>
            <svg
              viewBox="0 0 24 24"
              width="11"
              height="11"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12h13M12 5.5 18.5 12 12 18.5" />
            </svg>
          </span>
        )}
      </div>
      <div className="w-readout-val">
        {value}
        {denominator && <small>{denominator}</small>}
      </div>
      <div className="w-readout-unit">{unit}</div>
      <div className="w-readout-qual">{qualifier}</div>
      <div className="w-readout-inst">{instrument}</div>
    </>
  );
  return onSelect ? (
    <button type="button" className="w-readout w-readout-btn" onClick={onSelect}>
      {body}
    </button>
  ) : to ? (
    <Link className="w-readout" to={to}>
      {body}
    </Link>
  ) : (
    <div className="w-readout">{body}</div>
  );
}

export function InstrumentBar({
  segments,
}: {
  segments: Array<{ value: number; tone: 'ok' | 'warn' | 'risk' }>;
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  if (total === 0) {
    return (
      <span className="w-bar" aria-hidden>
        <i className="w-bar-empty" />
      </span>
    );
  }
  return (
    <span className="w-bar" aria-hidden>
      {segments
        .filter((s) => s.value > 0)
        .map((s, i) => (
          <i key={`${s.tone}-${i}`} className={s.tone} style={{ flexGrow: s.value }} />
        ))}
    </span>
  );
}

export function InstrumentMatrix({
  total,
  mastered,
  opened,
}: {
  total: number;
  mastered: number;
  opened: number;
}) {
  return (
    <span className="w-matrix" aria-hidden>
      {Array.from({ length: Math.max(0, total) }, (_, i) => (
        <i key={i} className={i < mastered ? 'm' : i < opened ? 'o' : ''} />
      ))}
    </span>
  );
}

/** A 14-day accuracy line. Values are 0-100. */
export function InstrumentSpark({ values }: { values: number[] }) {
  return (
    <svg className="w-spark" viewBox="0 0 220 18" preserveAspectRatio="none" aria-hidden>
      {values.length > 1 ? (
        <polyline
          points={values
            .map((v, i) => {
              const x = 2 + (i / (values.length - 1)) * 216;
              const y = 15 - (Math.max(0, Math.min(100, v)) / 100) * 13;
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ')}
          fill="none"
          stroke="var(--w-ok)"
          strokeWidth="1.8"
          vectorEffect="non-scaling-stroke"
        />
      ) : (
        <line
          x1="2"
          y1="9"
          x2="218"
          y2="9"
          stroke="var(--w-line-strong)"
          strokeWidth="1.2"
          strokeDasharray="2 3"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}

export function InstrumentWeek({ days }: { days: Array<{ date: string; active: boolean }> }) {
  return (
    <span className="w-week" aria-hidden>
      {days.map((d) => (
        <i key={d.date} className={d.active ? 'f' : ''} />
      ))}
    </span>
  );
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="w-empty">
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
