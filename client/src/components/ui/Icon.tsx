import type { ReactNode } from 'react';

/**
 * One line-icon set for the whole product. Emoji and text glyphs render from
 * whatever font the OS picks, so the same page can mix colour emoji, missing
 * boxes and five different stroke weights. These are 24-unit outlines drawn
 * with `currentColor`; the caller sets size and stroke weight.
 */

export type IconName =
  | 'home'
  | 'practice'
  | 'topics'
  | 'profile'
  | 'class'
  | 'compare'
  | 'clock'
  | 'x'
  | 'calendar'
  | 'check'
  | 'hourglass'
  | 'bolt'
  | 'question'
  | 'eye'
  | 'book'
  | 'arrow'
  | 'refresh'
  | 'gauge'
  | 'stopwatch'
  | 'stack';

const PATHS: Record<IconName, ReactNode> = {
  home: (
    <>
      <path d="M4 11l8-7 8 7v9H4z" />
      <path d="M9 20v-6h6v6" />
    </>
  ),
  practice: (
    <>
      <path d="M4 20l4.5-1L20 7.5 16.5 4 5 15.5 4 20z" />
      <path d="M14 6l4 4" />
    </>
  ),
  topics: (
    <>
      <path d="M4 6.5 9 4l6 2.5L20 4v13.5L15 20l-6-2.5L4 20V6.5z" />
      <path d="M9 4v13.5M15 6.5V20" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </>
  ),
  class: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1" />
      <rect x="13" y="4" width="7" height="7" rx="1" />
      <rect x="4" y="13" width="7" height="7" rx="1" />
      <rect x="13" y="13" width="7" height="7" rx="1" />
    </>
  ),
  compare: (
    <>
      <path d="M12 3v18M5 8h14" />
      <path d="M7 8l-3 6a3 3 0 0 0 6 0L7 8zM17 8l-3 6a3 3 0 0 0 6 0l-3-6z" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  x: <path d="M6 6l12 12M18 6L6 18" />,
  calendar: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16" />
    </>
  ),
  check: <path d="M5 12l4 4L19 6" />,
  hourglass: <path d="M7 3h10v4l-5 5 5 5v4H7v-4l5-5-5-5z" />,
  bolt: <path d="M13 2L5 13h5l-1 9 9-12h-6z" />,
  question: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9a2.5 2.5 0 1 1 4 2c-.9.7-1.5 1.2-1.5 2.5" />
      <circle cx="12" cy="17" r="0.8" fill="currentColor" stroke="none" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  book: (
    <>
      <path d="M4 4h6a3 3 0 0 1 3 3v13a3 3 0 0 0-3-3H4z" />
      <path d="M20 4h-6a3 3 0 0 0-3 3v13a3 3 0 0 1 3-3h6z" />
    </>
  ),
  arrow: <path d="M4 12h15M13 6l6 6-6 6" />,
  refresh: (
    <>
      <path d="M20 11a8 8 0 1 0-2.3 6.4" />
      <path d="M20 4.5V11h-6.5" />
    </>
  ),
  gauge: (
    <>
      <path d="M4 17a8 8 0 1 1 16 0" />
      <path d="M12 17l3-4" />
    </>
  ),
  stopwatch: (
    <>
      <circle cx="12" cy="13" r="7" />
      <path d="M12 10v3l2 1M9 3h6M12 3v3" />
    </>
  ),
  stack: (
    <>
      <path d="M12 3l9 5-9 5-9-5 9-5z" />
      <path d="M3 12l9 5 9-5" />
      <path d="M3 16l9 5 9-5" />
    </>
  ),
};

export function Icon({
  name,
  size = 16,
  strokeWidth = 1.7,
  className,
}: {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
