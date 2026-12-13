/**
 * Typed-answer matching for the "Type it" format (Phase D). Both the answer
 * and what the learner typed are brought to one canonical spelling, so fair
 * variants count as right:
 *  - spaces, hyphens, apostrophes and capitals are ignored;
 *  - Hepburn and Kunrei spellings are the same (shi/si, chi/ti, tsu/tu,
 *    fu/hu, ji/zi, sha/sya, cha/tya, ja/zya);
 *  - ん can be n or nn, and m before b/p (kombanwa = konbanwa);
 *  - long vowels with a macron or doubled (kyū = kyuu, ō = ou = oo).
 * A one-letter slip still counts as wrong; `isClose` lets the feedback say so.
 */

export function canonicalRomaji(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s'’\-.]/g, '')
    .replace(/[āâ]/g, 'aa')
    .replace(/[īî]/g, 'ii')
    .replace(/[ūû]/g, 'uu')
    .replace(/[ēê]/g, 'ee')
    .replace(/[ōô]/g, 'ou')
    .replace(/m(?=[bp])/g, 'n')
    .replace(/tsu/g, 'tu')
    .replace(/shi/g, 'si')
    .replace(/chi/g, 'ti')
    .replace(/sh/g, 'sy')
    .replace(/ch/g, 'ty')
    .replace(/fu/g, 'hu')
    .replace(/ji/g, 'zi')
    .replace(/jy/g, 'zy')
    .replace(/j/g, 'zy')
    .replace(/nn/g, 'n')
    .replace(/oo/g, 'ou');
}

/** Right when the typed text matches the answer or an accepted alternative. */
export function matchesTyped(typed: string, answer: string, accept: readonly string[] = []): boolean {
  const t = canonicalRomaji(typed);
  if (!t) return false;
  return [answer, ...accept].some((a) => canonicalRomaji(a) === t);
}

/** Levenshtein distance, small inputs only. */
function distance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]!;
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j]!;
      d[j] = Math.min(d[j]! + 1, d[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[b.length]!;
}

/**
 * Wrong, but one letter away from the answer (and the answer has 3+ letters).
 *
 * The length test uses the written answer, not its canonical form: "chi" is
 * three letters on screen but canonicalises to "ti" (two), and a learner who
 * types "ch" deserves the same hint as one who mistypes "neko".
 */
export function isClose(typed: string, answer: string): boolean {
  const t = canonicalRomaji(typed);
  const a = canonicalRomaji(answer);
  const written = answer.replace(/[\s'’\-.]/g, '');
  return Math.max(a.length, written.length) >= 3 && t !== a && distance(t, a) === 1;
}
