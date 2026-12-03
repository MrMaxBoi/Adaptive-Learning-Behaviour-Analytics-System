import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, expect, it, beforeAll } from 'vitest';
import {
  loadSimBank,
  runLearner,
  runSimulation,
  mean,
  stddev,
  pairedComparison,
  twoTailedT,
  wilcoxonSignedRank,
  type SimBank,
} from '../src/simulation/index.js';
import type { SimConfig } from '../src/simulation/types.js';

const here = dirname(fileURLToPath(import.meta.url));
const contentDir = resolve(here, '../../content');

/**
 * Reproducibility + correctness of the §8 simulation harness. Kept to a small
 * N so it runs fast under memory pressure; the full 100-learner run is the CLI.
 */

const SMALL: SimConfig = {
  learners: 8,
  sessions: 6,
  sessionSize: 10,
  postTestDelayDays: 7,
  forgetterProfile: 'normal',
  seed: 12345,
};

let bank: SimBank;
beforeAll(async () => {
  bank = await loadSimBank(contentDir);
});

describe('simulation bank', () => {
  it('loads the full authored bank (96 concepts, 15 skills)', () => {
    expect(bank.skills.length).toBe(15);
    expect(bank.conceptIds.length).toBe(96);
    expect(bank.questions.length).toBe(192);
  });
});

describe('reproducibility (NFR-09)', () => {
  it('same seed -> identical learner result', () => {
    const a = runLearner(3, 'adaptive', bank, SMALL);
    const b = runLearner(3, 'adaptive', bank, SMALL);
    expect(b).toEqual(a);
  });

  it('same seed -> identical full-simulation output', () => {
    const a = runSimulation(bank, SMALL);
    const b = runSimulation(bank, SMALL);
    expect(b.metrics).toEqual(a.metrics);
    expect(b.recallCurve).toEqual(a.recallCurve);
  });

  it('different learner ids give different hidden truth (not all identical)', () => {
    const r0 = runLearner(0, 'adaptive', bank, SMALL);
    const r1 = runLearner(1, 'adaptive', bank, SMALL);
    expect(r0.postTestRecall === r1.postTestRecall && r0.coverage === r1.coverage).toBe(
      false,
    );
  });
});

describe('harness invariants', () => {
  it('all metrics are in valid ranges', () => {
    const out = runSimulation(bank, SMALL);
    for (const r of [...out.perLearner.adaptive, ...out.perLearner.static]) {
      expect(r.postTestRecall).toBeGreaterThanOrEqual(0);
      expect(r.postTestRecall).toBeLessThanOrEqual(1);
      expect(r.coverage).toBeGreaterThanOrEqual(0);
      expect(r.coverage).toBeLessThanOrEqual(1);
      expect(r.wastedRepetition).toBeGreaterThanOrEqual(0);
      expect(r.wastedRepetition).toBeLessThanOrEqual(1);
      expect(r.skillsMastered).toBeGreaterThanOrEqual(0);
      expect([0, 1]).toContain(r.masteredAny);
      if (r.skillsMastered === 0) expect(r.questionsToMastery).toBeNull();
      else expect(r.questionsToMastery).toBeGreaterThan(0);
      expect(r.recallByDay.length).toBe(SMALL.sessions);
    }
  });

  it('paired design: each learner appears once per strategy', () => {
    const out = runSimulation(bank, SMALL);
    expect(out.perLearner.adaptive.length).toBe(SMALL.learners);
    expect(out.perLearner.static.length).toBe(SMALL.learners);
    const ids = out.perLearner.adaptive.map((r) => r.learnerId);
    expect(new Set(ids).size).toBe(SMALL.learners);
  });

  it('adaptive strategy covers at least as many concepts on average as static does not assume a winner', () => {
    // We do NOT assert adaptive wins (that is the empirical finding); we only
    // assert the comparison is computed over the full paired population.
    const out = runSimulation(bank, SMALL);
    expect(out.metrics.postTestRecall.n).toBe(SMALL.learners);
  });
});

describe('statistics', () => {
  it('mean and stddev match hand values', () => {
    expect(mean([2, 4, 6])).toBe(4);
    expect(stddev([2, 4, 6])).toBeCloseTo(2, 10);
  });

  it('two-tailed t p-value: t=0 -> 1', () => {
    expect(twoTailedT(0, 10)).toBeCloseTo(1, 10);
  });

  it('two-tailed t p-value matches a known reference (t=2.228, df=10 -> ~0.05)', () => {
    expect(twoTailedT(2.228, 10)).toBeCloseTo(0.05, 3);
  });

  it('paired comparison: identical arrays -> zero diff, p=1', () => {
    const r = pairedComparison([1, 2, 3, 4], [1, 2, 3, 4]);
    expect(r.meanDiff).toBe(0);
    expect(r.pValue).toBe(1);
    expect(r.cohensD).toBe(0);
  });

  it('paired comparison: a clear positive shift (with variance) is highly significant', () => {
    // Differences vary around a strong positive mean — the realistic case.
    const adaptive = [5, 7, 6, 9, 8, 11, 10, 13];
    const staticArr = [1, 2, 3, 4, 5, 6, 7, 8];
    const r = pairedComparison(adaptive, staticArr);
    expect(r.meanDiff).toBeGreaterThan(3);
    expect(r.sdDiff).toBeGreaterThan(0);
    expect(r.pValue).toBeLessThan(0.001);
    expect(r.cohensD).toBeGreaterThan(1);
  });

  it('paired comparison: zero-variance differences are handled (undefined t -> p=1)', () => {
    // When every difference is identical the t-test is undefined; we return p=1
    // rather than NaN/Infinity so the harness never crashes on degenerate data.
    const r = pairedComparison([5, 6, 7, 8], [1, 2, 3, 4]);
    expect(r.meanDiff).toBe(4);
    expect(r.sdDiff).toBe(0);
    expect(r.pValue).toBe(1);
  });

  it('wilcoxon: all-positive differences -> small p', () => {
    const { p } = wilcoxonSignedRank([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(p).toBeLessThan(0.05);
  });
});
