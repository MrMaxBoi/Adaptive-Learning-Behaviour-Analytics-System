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
  | 'download'
  | 'refresh'
  | 'gauge'
  | 'stopwatch'
  | 'stack'
  | 'sound'
  | 'sound-off'
  | 'gear'
  | 'target'
  | 'spark'
  | 'flame'
  | 'trend'
  | 'undo'
  | 'pause'
  | 'exit';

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
  download: (
    <>
      <path d="M12 4v10" />
      <path d="M7.5 9.5 12 14l4.5-4.5" />
      <path d="M5 20h14" />
    </>
  ),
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
  sound: (
    <>
      <path d="M4 9.5h3.3L12 6.2v11.6L7.3 14.5H4z" />
      <path d="M15.2 9.2a4 4 0 0 1 0 5.6" />
      <path d="M17.8 6.6a7.5 7.5 0 0 1 0 10.8" />
    </>
  ),
  'sound-off': (
    <>
      <path d="M4 9.5h3.3L12 6.2v11.6L7.3 14.5H4z" />
      <path d="M16 9.5l5 5M21 9.5l-5 5" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  spark: <path d="M12 3l1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3z" />,
  flame: (
    <>
      <path d="M12 3c2.2 3 5 4.4 5 8a5 5 0 0 1-10 0c0-2 1-3.2 2.2-4.2 0 2 .8 3.2 1.8 3.2.9 0 1.4-.8 1-3z" />
    </>
  ),
  trend: (
    <>
      <path d="M4 17l6-6 4 4 6-8" />
      <path d="M15 7h5v5" />
    </>
  ),
  undo: (
    <>
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h9a7 7 0 1 1 0 14h-3" />
    </>
  ),
  pause: <path d="M8 5v14M16 5v14" />,
  exit: (
    <>
      <path d="M14 4h5v16h-5" />
      <path d="M10 8l-4 4 4 4M6 12h10" />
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
