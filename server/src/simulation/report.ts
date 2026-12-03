import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { LearnerResult, SimBank, SimConfig } from './types.js';
import { runLearner } from './runner.js';
import { mean, pairedComparison, type PairedTest } from './stats.js';

/**
 * Run the full §8 experiment and aggregate results. Each learner runs under
 * BOTH strategies with the same per-learner seed (paired design, §8.1), then
 * every §8.2 metric is compared with the §8.3 paired statistics.
 */

const METRIC_KEYS = [
  'postTestRecall',
  'skillsMastered',
  'masteredAny',
  'wastedRepetition',
  'coverage',
] as const;
type MetricKey = (typeof METRIC_KEYS)[number];

const METRIC_LABEL: Record<MetricKey, string> = {
  postTestRecall: 'Post-test recall (primary)',
  skillsMastered: 'Skills mastered',
  masteredAny: 'Mastered 1+ skill (share)',
  wastedRepetition: 'Wasted repetition',
  coverage: 'Coverage',
};

export interface SimOutput {
  config: SimConfig;
  perLearner: { adaptive: LearnerResult[]; static: LearnerResult[] };
  metrics: Record<MetricKey, PairedTest>;
  /** Questions to mastery, over learners who mastered at least one skill only. */
  mastery: { adaptive: MasteryStat; static: MasteryStat };
  /** Mean true recall per day, both strategies (for the recall-over-days chart). */
  recallCurve: { day: number; adaptive: number; static: number }[];
}

export interface MasteryStat {
  learners: number;
  learnersMastered: number;
  /** Mean questions per mastered skill among those learners; null if none. */
  meanQuestionsToMastery: number | null;
}

export function masteryStat(results: LearnerResult[]): MasteryStat {
  const q = results.map((r) => r.questionsToMastery).filter((x): x is number => x !== null);
  return {
    learners: results.length,
    learnersMastered: q.length,
    meanQuestionsToMastery: q.length ? mean(q) : null,
  };
}

export function runSimulation(bank: SimBank, config: SimConfig): SimOutput {
  const adaptive: LearnerResult[] = [];
  const staticResults: LearnerResult[] = [];

  for (let id = 0; id < config.learners; id++) {
    adaptive.push(runLearner(id, 'adaptive', bank, config));
    staticResults.push(runLearner(id, 'static', bank, config));
  }

  const metrics = {} as Record<MetricKey, PairedTest>;
  for (const key of METRIC_KEYS) {
    metrics[key] = pairedComparison(
      adaptive.map((r) => r[key]),
      staticResults.map((r) => r[key]),
    );
  }

  const recallCurve: SimOutput['recallCurve'] = [];
  for (let day = 0; day < config.sessions; day++) {
    recallCurve.push({
      day: day + 1,
      adaptive: mean(adaptive.map((r) => r.recallByDay[day] ?? 0)),
      static: mean(staticResults.map((r) => r.recallByDay[day] ?? 0)),
    });
  }

  const mastery = { adaptive: masteryStat(adaptive), static: masteryStat(staticResults) };
  return { config, perLearner: { adaptive, static: staticResults }, metrics, mastery, recallCurve };
}

/** A plain-text results table for the terminal and the report. */
export function formatTable(out: SimOutput): string {
  const lines: string[] = [];
  const c = out.config;
  lines.push(
    `Simulation: ${c.learners} learners x 2 strategies x ${c.sessions} sessions ` +
      `of ${c.sessionSize} (forgetters: ${c.forgetterProfile}, seed ${c.seed})`,
  );
  lines.push('');
  const header = [
    'Metric'.padEnd(28),
    'Adaptive'.padStart(10),
    'Static'.padStart(10),
    'Diff'.padStart(10),
    'p (t)'.padStart(10),
    "Cohen's d".padStart(11),
  ].join(' ');
  lines.push(header);
  lines.push('-'.repeat(header.length));
  for (const key of METRIC_KEYS) {
    const m = out.metrics[key];
    lines.push(
      [
        METRIC_LABEL[key].padEnd(28),
        fmt(m.meanAdaptive).padStart(10),
        fmt(m.meanStatic).padStart(10),
        fmt(m.meanDiff).padStart(10),
        m.pValue.toExponential(2).padStart(10),
        m.cohensD.toFixed(3).padStart(11),
      ].join(' '),
    );
  }
  lines.push('');
  lines.push('Questions to mastery (only learners who mastered 1+ skill):');
  for (const s of ['adaptive', 'static'] as const) {
    const m = out.mastery[s];
    lines.push(
      `  ${s.padEnd(9)} ${m.learnersMastered}/${m.learners} learners, ` +
        (m.meanQuestionsToMastery === null ? 'n/a (none reached mastery)' : `${m.meanQuestionsToMastery.toFixed(1)} questions per skill`),
    );
  }
  return lines.join('\n');
}

function fmt(x: number): string {
  if (!Number.isFinite(x)) return 'n/a';
  return Math.abs(x) >= 100 ? x.toFixed(1) : x.toFixed(4);
}

/** Per-learner results CSV (one row per learner per strategy). */
export function perLearnerCsv(out: SimOutput): string {
  const rows = [
    'learnerId,strategy,postTestRecall,skillsMastered,masteredAny,questionsToMastery,wastedRepetition,coverage',
  ];
  const all = [...out.perLearner.adaptive, ...out.perLearner.static];
  for (const r of all) {
    rows.push(
      [
        r.learnerId,
        r.strategy,
        r.postTestRecall.toFixed(6),
        r.skillsMastered,
        r.masteredAny,
        r.questionsToMastery === null ? '' : r.questionsToMastery.toFixed(6),
        r.wastedRepetition.toFixed(6),
        r.coverage.toFixed(6),
      ].join(','),
    );
  }
  return rows.join('\n');
}

/** Summary CSV: one row per metric with the paired statistics. */
export function summaryCsv(out: SimOutput): string {
  const rows = [
    'metric,meanAdaptive,meanStatic,meanDiff,sdDiff,t,df,pValueT,cohensD,wilcoxonW,wilcoxonP',
  ];
  for (const key of METRIC_KEYS) {
    const m = out.metrics[key];
    rows.push(
      [
        key,
        m.meanAdaptive.toFixed(6),
        m.meanStatic.toFixed(6),
        m.meanDiff.toFixed(6),
        m.sdDiff.toFixed(6),
        m.tStatistic.toFixed(6),
        m.df,
        m.pValue.toExponential(6),
        m.cohensD.toFixed(6),
        m.wilcoxonW.toFixed(2),
        m.wilcoxonP.toExponential(6),
      ].join(','),
    );
  }
  return rows.join('\n');
}

/** Questions to mastery among learners who mastered at least one skill. */
export function masteryCsv(out: SimOutput): string {
  const rows = ['strategy,learners,learnersMastered,shareMastered,meanQuestionsToMastery'];
  for (const s of ['adaptive', 'static'] as const) {
    const m = out.mastery[s];
    rows.push(
      [
        s,
        m.learners,
        m.learnersMastered,
        (m.learnersMastered / Math.max(1, m.learners)).toFixed(6),
        m.meanQuestionsToMastery === null ? '' : m.meanQuestionsToMastery.toFixed(6),
      ].join(','),
    );
  }
  return rows.join('\n');
}

/** Recall-over-days CSV for the report chart. */
export function recallCurveCsv(out: SimOutput): string {
  const rows = ['day,adaptive,static'];
  for (const p of out.recallCurve) {
    rows.push([p.day, p.adaptive.toFixed(6), p.static.toFixed(6)].join(','));
  }
  return rows.join('\n');
}

/** Write all three CSVs plus the text table to `outDir`. */
export async function writeOutputs(out: SimOutput, outDir: string): Promise<string[]> {
  await mkdir(outDir, { recursive: true });
  const tag = out.config.forgetterProfile + '-n' + out.config.sessionSize;
  const files: Array<[string, string]> = [
    [`per-learner-${tag}.csv`, perLearnerCsv(out)],
    [`summary-${tag}.csv`, summaryCsv(out)],
    [`recall-curve-${tag}.csv`, recallCurveCsv(out)],
    [`mastery-${tag}.csv`, masteryCsv(out)],
    [`table-${tag}.txt`, formatTable(out)],
  ];
  const written: string[] = [];
  for (const [name, body] of files) {
    const path = join(outDir, name);
    await writeFile(path, body + '\n', 'utf8');
    written.push(path);
  }
  return written;
}
