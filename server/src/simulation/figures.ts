import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Report figures (SPEC §8.3) from the simulation CSVs in `docs/results/`.
 * Writes plain SVG (sharp in Word, LaTeX and browsers) with no dependencies:
 *
 *   npm run figures --workspace server
 *
 * Colours are a colour-blind-safe blue/orange pair, and the static line is
 * dashed, so the figures also read in greyscale print.
 */

const ADAPTIVE = '#1b6ca8';
const STATIC = '#d95f02';
const INK = '#222222';
const GRID = '#dddddd';
const FONT = 'Helvetica, Arial, sans-serif';

export type Row = Record<string, string>;

export function parseCsv(text: string): Row[] {
  const [head, ...lines] = text.trim().split(/\r?\n/);
  const keys = head!.split(',');
  return lines.map((l) => {
    const cells = l.split(',');
    return Object.fromEntries(keys.map((k, i) => [k, cells[i] ?? '']));
  });
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmt = (n: number, d = 2) => n.toFixed(d);

function svg(w: number, h: number, body: string[]): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${FONT}" font-size="13" fill="${INK}">`,
    `<rect width="${w}" height="${h}" fill="#ffffff"/>`,
    ...body,
    '</svg>',
    '',
  ].join('\n');
}

/** Nice upper bound for an axis. */
export function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function yAxis(x0: number, x1: number, y: (v: number) => number, max: number, label: string, top: number, bottom: number): string[] {
  const out: string[] = [];
  for (let i = 0; i <= 5; i++) {
    const v = (max * i) / 5;
    out.push(`<line x1="${x0}" x2="${x1}" y1="${y(v)}" y2="${y(v)}" stroke="${GRID}"/>`);
    out.push(`<text x="${x0 - 8}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`);
  }
  const cy = (top + bottom) / 2;
  out.push(`<text transform="translate(18 ${cy}) rotate(-90)" text-anchor="middle">${esc(label)}</text>`);
  return out;
}

function legend(x: number, y: number): string[] {
  return [
    `<line x1="${x}" x2="${x + 24}" y1="${y}" y2="${y}" stroke="${ADAPTIVE}" stroke-width="3"/>`,
    `<text x="${x + 30}" y="${y + 4}">Adaptive</text>`,
    `<line x1="${x + 110}" x2="${x + 134}" y1="${y}" y2="${y}" stroke="${STATIC}" stroke-width="3" stroke-dasharray="6 4"/>`,
    `<text x="${x + 140}" y="${y + 4}">Static (fixed sequence)</text>`,
  ];
}

/** Figure 1: mean true recall across the bank after each day. */
export function recallCurveSvg(rows: Row[], title: string): string {
  const W = 720, H = 420, L = 70, R = 24, T = 56, B = 60;
  const days = rows.map((r) => Number(r.day));
  const a = rows.map((r) => Number(r.adaptive));
  const s = rows.map((r) => Number(r.static));
  const max = niceMax(Math.max(...a, ...s));
  const dMax = Math.max(...days);
  const x = (d: number) => L + ((d - 1) / Math.max(1, dMax - 1)) * (W - L - R);
  const y = (v: number) => H - B - (v / max) * (H - T - B);
  const path = (vs: number[]) => vs.map((v, i) => `${i ? 'L' : 'M'}${fmt(x(days[i]!), 1)},${fmt(y(v), 1)}`).join(' ');
  const body = [
    `<text x="${W / 2}" y="24" text-anchor="middle" font-size="15" font-weight="bold">${esc(title)}</text>`,
    ...yAxis(L, W - R, y, max, 'Mean recall across the bank', T, H - B),
    ...days.filter((d) => d === 1 || d % 5 === 0).map((d) => `<text x="${x(d)}" y="${H - B + 20}" text-anchor="middle">${d}</text>`),
    `<text x="${(L + W - R) / 2}" y="${H - 18}" text-anchor="middle">Day (one session per day)</text>`,
    `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="${INK}"/>`,
    `<path d="${path(a)}" fill="none" stroke="${ADAPTIVE}" stroke-width="2.5"/>`,
    `<path d="${path(s)}" fill="none" stroke="${STATIC}" stroke-width="2.5" stroke-dasharray="6 4"/>`,
    ...legend(L + 10, T - 14),
  ];
  return svg(W, H, body);
}

export function quartiles(xs: number[]): { min: number; q1: number; med: number; q3: number; max: number } {
  const v = [...xs].sort((p, q) => p - q);
  const at = (p: number) => {
    const i = (v.length - 1) * p;
    const lo = Math.floor(i);
    const hi = Math.ceil(i);
    return v[lo]! + (v[hi]! - v[lo]!) * (i - lo);
  };
  return { min: v[0]!, q1: at(0.25), med: at(0.5), q3: at(0.75), max: v[v.length - 1]! };
}

/** Figure 2: post-test recall per learner, box plot plus jittered points. */
export function boxPlotSvg(rows: Row[], title: string): string {
  const W = 560, H = 420, L = 70, R = 24, T = 48, B = 60;
  const groups = [
    { name: 'Adaptive', color: ADAPTIVE, xs: rows.filter((r) => r.strategy === 'adaptive').map((r) => Number(r.postTestRecall)) },
    { name: 'Static', color: STATIC, xs: rows.filter((r) => r.strategy === 'static').map((r) => Number(r.postTestRecall)) },
  ];
  const max = niceMax(Math.max(...groups.flatMap((g) => g.xs)));
  const y = (v: number) => H - B - (v / max) * (H - T - B);
  const slot = (W - L - R) / groups.length;
  const body = [
    `<text x="${W / 2}" y="24" text-anchor="middle" font-size="15" font-weight="bold">${esc(title)}</text>`,
    ...yAxis(L, W - R, y, max, 'Post-test recall (share of bank)', T, H - B),
    `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="${INK}"/>`,
  ];
  groups.forEach((g, gi) => {
    const cx = L + slot * (gi + 0.5);
    const q = quartiles(g.xs);
    const bw = 70;
    // Deterministic jitter so the figure is reproducible.
    g.xs.forEach((v, i) => {
      const j = (((i * 2654435761) >>> 0) % 1000) / 1000 - 0.5;
      body.push(`<circle cx="${fmt(cx + 70 + j * 40, 1)}" cy="${fmt(y(v), 1)}" r="2.2" fill="${g.color}" fill-opacity="0.45"/>`);
    });
    body.push(
      `<line x1="${cx}" x2="${cx}" y1="${y(q.min)}" y2="${y(q.q1)}" stroke="${INK}"/>`,
      `<line x1="${cx}" x2="${cx}" y1="${y(q.q3)}" y2="${y(q.max)}" stroke="${INK}"/>`,
      `<line x1="${cx - 16}" x2="${cx + 16}" y1="${y(q.min)}" y2="${y(q.min)}" stroke="${INK}"/>`,
      `<line x1="${cx - 16}" x2="${cx + 16}" y1="${y(q.max)}" y2="${y(q.max)}" stroke="${INK}"/>`,
      `<rect x="${cx - bw / 2}" y="${y(q.q3)}" width="${bw}" height="${Math.max(1, y(q.q1) - y(q.q3))}" fill="${g.color}" fill-opacity="0.25" stroke="${g.color}" stroke-width="1.5"/>`,
      `<line x1="${cx - bw / 2}" x2="${cx + bw / 2}" y1="${y(q.med)}" y2="${y(q.med)}" stroke="${g.color}" stroke-width="3"/>`,
      `<text x="${cx + 20}" y="${H - B + 22}" text-anchor="middle">${g.name} (n = ${g.xs.length})</text>`,
      `<text x="${cx + 20}" y="${H - B + 40}" text-anchor="middle" font-size="12">median ${fmt(q.med, 3)}</text>`,
    );
  });
  return svg(W, H, body);
}

export function stars(p: number): string {
  return p < 0.001 ? '***' : p < 0.01 ? '**' : p < 0.05 ? '*' : 'n.s.';
}

export interface Condition { key: string; label: string; summary: Row[] }

/** Figure 3: post-test recall in every §8.3 sensitivity condition. */
export function sensitivitySvg(conditions: Condition[], metric: string, yLabel: string, title: string): string {
  const W = 760, H = 440, L = 70, R = 24, T = 56, B = 78;
  const vals = conditions.map((c) => {
    const r = c.summary.find((m) => m.metric === metric)!;
    return { label: c.label, a: Number(r.meanAdaptive), s: Number(r.meanStatic), p: Number(r.pValueT) };
  });
  const max = niceMax(Math.max(...vals.flatMap((v) => [v.a, v.s])) * 1.15);
  const y = (v: number) => H - B - (v / max) * (H - T - B);
  const slot = (W - L - R) / vals.length;
  const bw = Math.min(40, slot / 3);
  const body = [
    `<text x="${W / 2}" y="24" text-anchor="middle" font-size="15" font-weight="bold">${esc(title)}</text>`,
    ...yAxis(L, W - R, y, max, yLabel, T, H - B),
    `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="${INK}"/>`,
    `<rect x="${L + 10}" y="${T - 22}" width="14" height="14" fill="${ADAPTIVE}"/><text x="${L + 30}" y="${T - 10}">Adaptive</text>`,
    `<rect x="${L + 110}" y="${T - 22}" width="14" height="14" fill="${STATIC}"/><text x="${L + 130}" y="${T - 10}">Static</text>`,
    `<text x="${W - R}" y="${T - 10}" text-anchor="end" font-size="12">paired t-test: *** p &lt; 0.001, ** p &lt; 0.01, * p &lt; 0.05</text>`,
  ];
  vals.forEach((v, i) => {
    const cx = L + slot * (i + 0.5);
    body.push(
      `<rect x="${cx - bw - 2}" y="${y(v.a)}" width="${bw}" height="${H - B - y(v.a)}" fill="${ADAPTIVE}"/>`,
      `<rect x="${cx + 2}" y="${y(v.s)}" width="${bw}" height="${Math.max(0.5, H - B - y(v.s))}" fill="${STATIC}"/>`,
      `<text x="${cx - bw / 2 - 2}" y="${y(v.a) - 5}" text-anchor="middle" font-size="11">${fmt(v.a, 3)}</text>`,
      `<text x="${cx + bw / 2 + 2}" y="${y(v.s) - 5}" text-anchor="middle" font-size="11">${fmt(v.s, 3)}</text>`,
      `<text x="${cx}" y="${Math.min(y(v.a), y(v.s)) - 20}" text-anchor="middle" font-weight="bold">${stars(v.p)}</text>`,
      `<text x="${cx}" y="${H - B + 20}" text-anchor="middle">${esc(v.label)}</text>`,
    );
  });
  body.push(`<text x="${(L + W - R) / 2}" y="${H - 18}" text-anchor="middle">Condition (100 paired learners each, 30 sessions)</text>`);
  return svg(W, H, body);
}

const METRIC_NAMES: Record<string, string> = {
  postTestRecall: 'Post-test recall (primary)',
  skillsMastered: 'Skills mastered',
  masteredAny: 'Mastered 1+ skill (share)',
  wastedRepetition: 'Wasted repetition',
  coverage: 'Coverage',
};

/** p-values; the normal approximation underflows to exactly 0 for huge effects. */
const sci = (p: number) =>
  p === 0 ? '< 10^-16' : p < 0.001 ? p.toExponential(1).replace('e', ' × 10^') : fmt(p, 3);

/** Table 1 (markdown): all five metrics for one run. */
export function metricsTableMd(summary: Row[], caption: string): string {
  const lines = [
    `**${caption}**`,
    '',
    '| Metric | Adaptive (mean) | Static (mean) | Difference | p (paired t) | p (Wilcoxon) | Cohen\'s d |',
    '|---|---:|---:|---:|---:|---:|---:|',
  ];
  for (const r of summary) {
    lines.push(
      `| ${METRIC_NAMES[r.metric!] ?? r.metric} | ${fmt(Number(r.meanAdaptive), 3)} | ${fmt(Number(r.meanStatic), 3)} | ${fmt(Number(r.meanDiff), 3)} | ${sci(Number(r.pValueT))} | ${sci(Number(r.wilcoxonP))} | ${fmt(Number(r.cohensD))} |`,
    );
  }
  return lines.join('\n') + '\n';
}

/**
 * Questions to mastery, over learners who mastered at least one skill. Not a
 * paired test: a learner who never masters has no value, so the groups differ.
 */
export function masteryTableMd(rows: Row[], caption: string): string {
  const lines = [
    `**${caption}**`,
    '',
    '| Strategy | Learners who mastered 1+ skill | Mean questions per mastered skill |',
    '|---|---:|---:|',
  ];
  for (const r of rows) {
    const q = r.meanQuestionsToMastery ? fmt(Number(r.meanQuestionsToMastery), 1) : 'n/a (none reached mastery)';
    lines.push(`| ${r.strategy} | ${r.learnersMastered} of ${r.learners} | ${q} |`);
  }
  return lines.join('\n') + '\n';
}

const CONDITIONS = [
  { key: 'normal-n5', label: '5 per session' },
  { key: 'normal-n10', label: '10 per session (base)' },
  { key: 'normal-n20', label: '20 per session' },
  { key: 'fast-n10', label: 'Fast forgetters' },
  { key: 'slow-n10', label: 'Slow forgetters' },
];

function resultsDir(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    if (existsSync(join(dir, 'docs', 'results'))) return join(dir, 'docs', 'results');
    dir = dirname(dir);
  }
  return resolve('docs/results');
}

async function main(): Promise<void> {
  const dir = resultsDir();
  const out = join(dir, 'figures');
  await mkdir(out, { recursive: true });
  const read = async (f: string) => parseCsv(await readFile(join(dir, f), 'utf8'));

  const files: Array<[string, string]> = [
    ['fig1-recall-curve.svg', recallCurveSvg(await read('recall-curve-normal-n10.csv'), 'Mean recall over 30 days: adaptive vs static (normal forgetters, 10 per session)')],
    ['fig2-post-test-box.svg', boxPlotSvg(await read('per-learner-normal-n10.csv'), 'Post-test recall per learner, 7 days after the last session')],
  ];
  const conditions: Condition[] = [];
  for (const c of CONDITIONS) conditions.push({ ...c, summary: await read(`summary-${c.key}.csv`) });
  files.push(
    ['fig3-sensitivity-recall.svg', sensitivitySvg(conditions, 'postTestRecall', 'Post-test recall (mean)', 'Post-test recall across sensitivity conditions')],
    ['fig4-sensitivity-mastered.svg', sensitivitySvg(conditions, 'skillsMastered', 'Skills mastered (mean per learner)', 'Skills durably mastered across sensitivity conditions')],
  );
  const base = conditions.find((c) => c.key === 'normal-n10')!;
  let md = metricsTableMd(base.summary, 'Table 1. Adaptive vs static, base run (100 paired learners, normal forgetters, 30 sessions of 10)');
  for (const c of conditions.filter((x) => x.key !== 'normal-n10')) {
    md += '\n' + metricsTableMd(c.summary, `Sensitivity: ${c.label}`);
  }
  md += '\n' + masteryTableMd(await read('mastery-normal-n10.csv'), 'Table 2. Questions to mastery, base run (only learners who mastered at least one skill)');
  files.push(['tables.md', md]);

  for (const [name, content] of files) await writeFile(join(out, name), content);
  // eslint-disable-next-line no-console
  console.log(`Wrote ${files.length} files to ${out}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    // eslint-disable-next-line no-console
    console.error(err);
    process.exit(1);
  });
}
