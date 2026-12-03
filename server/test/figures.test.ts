import { describe, expect, it } from 'vitest';
import { masteryTableMd, metricsTableMd, niceMax, parseCsv, quartiles, recallCurveSvg, stars } from '../src/simulation/figures.js';

describe('report figures (§8.3)', () => {
  it('parses CSV rows by header', () => {
    expect(parseCsv('day,adaptive,static\n1,0.1,0.05\n2,0.2,0.07\n')).toEqual([
      { day: '1', adaptive: '0.1', static: '0.05' },
      { day: '2', adaptive: '0.2', static: '0.07' },
    ]);
  });

  it('computes quartiles with linear interpolation', () => {
    expect(quartiles([1, 2, 3, 4, 5])).toEqual({ min: 1, q1: 2, med: 3, q3: 4, max: 5 });
    expect(quartiles([1, 2, 3, 4]).med).toBe(2.5);
  });

  it('rounds axis maxima up to a nice value', () => {
    expect(niceMax(0.173)).toBe(0.2);
    expect(niceMax(0.24)).toBe(0.25);
    expect(niceMax(0.9)).toBe(1);
    expect(niceMax(0)).toBe(1);
  });

  it('marks significance', () => {
    expect([stars(0.0001), stars(0.005), stars(0.03), stars(0.08)]).toEqual(['***', '**', '*', 'n.s.']);
  });

  it('writes a well-formed SVG with both series', () => {
    const out = recallCurveSvg(parseCsv('day,adaptive,static\n1,0.1,0.05\n2,0.2,0.07\n3,0.25,0.08'), 'T');
    expect(out.startsWith('<svg')).toBe(true);
    expect(out).not.toMatch(/NaN|Infinity/);
    expect(out.match(/<path /g)).toHaveLength(2);
  });

  it('formats an underflowed p-value as a bound, not zero', () => {
    const md = metricsTableMd(
      [{ metric: 'postTestRecall', meanAdaptive: '0.1', meanStatic: '0', meanDiff: '0.1', pValueT: '1e-40', wilcoxonP: '0', cohensD: '3' }],
      'Cap',
    );
    expect(md).toContain('< 10^-16');
    expect(md).toContain('1.0 × 10^-40');
  });
});

describe('masteryTableMd', () => {
  it('shows n/a instead of 0 when no learner reached mastery', () => {
    const md = masteryTableMd(
      [
        { strategy: 'adaptive', learners: '100', learnersMastered: '18', shareMastered: '0.18', meanQuestionsToMastery: '291.7' },
        { strategy: 'static', learners: '100', learnersMastered: '0', shareMastered: '0', meanQuestionsToMastery: '' },
      ],
      'T',
    );
    expect(md).toContain('| adaptive | 18 of 100 | 291.7 |');
    expect(md).toContain('| static | 0 of 100 | n/a (none reached mastery) |');
  });
});
