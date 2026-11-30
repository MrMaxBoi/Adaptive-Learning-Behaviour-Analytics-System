/**
 * Statistics for the paired evaluation (SPEC.md §8.3): mean, standard
 * deviation, paired t-test with a p-value, a Wilcoxon signed-rank fallback,
 * and Cohen's d effect size. Pure functions, no dependencies.
 */

export function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** Sample standard deviation (n-1). */
export function stddev(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  const v = xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1);
  return Math.sqrt(v);
}

export interface PairedTest {
  n: number;
  meanAdaptive: number;
  meanStatic: number;
  meanDiff: number;
  sdDiff: number;
  tStatistic: number;
  df: number;
  pValue: number;
  cohensD: number;
  wilcoxonW: number;
  wilcoxonP: number;
}

/**
 * Paired comparison of `adaptive[i]` vs `static[i]` (same learner i, §8.1
 * paired design). Returns the t-test, Cohen's d (paired), and the Wilcoxon
 * signed-rank fallback for when differences are non-normal.
 */
export function pairedComparison(adaptive: number[], staticArr: number[]): PairedTest {
  const n = Math.min(adaptive.length, staticArr.length);
  const diffs: number[] = [];
  for (let i = 0; i < n; i++) diffs.push(adaptive[i]! - staticArr[i]!);

  const meanDiff = mean(diffs);
  const sdDiff = stddev(diffs);
  const se = sdDiff / Math.sqrt(n);
  const tStatistic = se === 0 ? 0 : meanDiff / se;
  const df = n - 1;
  const pValue = se === 0 ? 1 : twoTailedT(tStatistic, df);
  const cohensD = sdDiff === 0 ? 0 : meanDiff / sdDiff;

  const { w, p } = wilcoxonSignedRank(diffs);

  return {
    n,
    meanAdaptive: mean(adaptive.slice(0, n)),
    meanStatic: mean(staticArr.slice(0, n)),
    meanDiff,
    sdDiff,
    tStatistic,
    df,
    pValue,
    cohensD,
    wilcoxonW: w,
    wilcoxonP: p,
  };
}

/** Two-tailed p-value for Student's t with `df` degrees of freedom. */
export function twoTailedT(t: number, df: number): number {
  if (df <= 0) return 1;
  const x = df / (df + t * t);
  // p = I_x(df/2, 1/2) is the two-tailed tail area.
  const p = regularizedIncompleteBeta(x, df / 2, 0.5);
  return Math.min(1, Math.max(0, p));
}

/**
 * Wilcoxon signed-rank test (two-sided) with a normal approximation for the
 * p-value. Zero differences are dropped (Wilcoxon convention). For the small
 * N here the normal approximation with continuity correction is adequate and
 * is what the report cites as the non-parametric fallback.
 */
export function wilcoxonSignedRank(diffs: number[]): { w: number; p: number } {
  const nonZero = diffs.filter((d) => d !== 0);
  const n = nonZero.length;
  if (n === 0) return { w: 0, p: 1 };

  const sorted = nonZero
    .map((d, i) => ({ abs: Math.abs(d), sign: Math.sign(d), i }))
    .sort((a, b) => a.abs - b.abs);

  // Assign ranks, averaging ties.
  const ranks = new Array<number>(n);
  let j = 0;
  while (j < n) {
    let k = j;
    while (k + 1 < n && sorted[k + 1]!.abs === sorted[j]!.abs) k++;
    const avgRank = (j + 1 + (k + 1)) / 2;
    for (let m = j; m <= k; m++) ranks[m] = avgRank;
    j = k + 1;
  }

  let wPlus = 0;
  let wMinus = 0;
  for (let m = 0; m < n; m++) {
    if (sorted[m]!.sign > 0) wPlus += ranks[m]!;
    else wMinus += ranks[m]!;
  }
  const w = Math.min(wPlus, wMinus);

  const meanW = (n * (n + 1)) / 4;
  const sdW = Math.sqrt((n * (n + 1) * (2 * n + 1)) / 24);
  if (sdW === 0) return { w, p: 1 };
  const z = (Math.abs(w - meanW) - 0.5) / sdW; // continuity correction
  const p = 2 * (1 - normalCdf(z));
  return { w, p: Math.min(1, Math.max(0, p)) };
}

/** Standard normal CDF via erf. */
function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

function erf(x: number): number {
  // Abramowitz & Stegun 7.1.26, |error| < 1.5e-7.
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t *
      Math.exp(-x * x);
  return x >= 0 ? y : -y;
}

/**
 * Regularized incomplete beta I_x(a,b) via the Lentz continued fraction.
 * Used for the t-distribution tail. Accurate to ~1e-10.
 */
export function regularizedIncompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const lbeta =
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x);
  const front = Math.exp(lbeta) / a;
  const cf = betaContinuedFraction(x, a, b);
  const result = front * cf;
  // Use the symmetry relation when x is past the mean for stability.
  if (x < (a + 1) / (a + b + 2)) return result;
  return 1 - (Math.exp(lbeta) / b) * betaContinuedFraction(1 - x, b, a);
}

function betaContinuedFraction(x: number, a: number, b: number): number {
  const MAX = 200;
  const EPS = 3e-12;
  const TINY = 1e-30;
  let c = 1;
  let d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAX; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

/** Lanczos approximation for log Γ(x). */
export function logGamma(x: number): number {
  const g = 7;
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (x < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  }
  x -= 1;
  let a = c[0]!;
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i]! / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
