/**
 * Calendar-day helpers. A "day" is the learner's day, not the server's, so the
 * streak and the habits calendar agree with the clock on their phone. Every
 * function takes an optional IANA zone; without one it falls back to the
 * server's own clock (development, scripts, tests).
 */

const DAY_MS = 86_400_000;

/** One formatter per zone: `dayKeyIn` runs once per attempt and per day. */
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** A validated IANA zone, or undefined to mean the server's zone. */
export function validTimeZone(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length === 0 || value.length > 64) return undefined;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date());
    return value;
  } catch {
    return undefined;
  }
}

/** YYYY-MM-DD for an instant, in the given zone. */
export function dayKeyIn(d: Date, timeZone?: string): string {
  if (!timeZone) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  const parts = formatterFor(timeZone).formatToParts(d);
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

/** Move a YYYY-MM-DD key by whole days. Parsed as UTC so DST cannot skew it. */
export function shiftDayKey(key: string, delta: number): string {
  return new Date(Date.parse(`${key}T00:00:00Z`) + delta * DAY_MS).toISOString().slice(0, 10);
}

/** `a - b` in whole calendar days. */
export function daysBetweenKeys(a: string, b: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY_MS);
}

/** A partial month key (YYYY-MM) for comparing month boundaries. */
export function monthKey(key: string): string {
  return key.slice(0, 7);
}
