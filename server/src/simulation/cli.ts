import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { loadSimBank } from './bank.js';
import { runSimulation, formatTable, writeOutputs } from './report.js';
import { DEFAULT_SIM_CONFIG, type SimConfig } from './types.js';

/**
 * Simulation CLI (SPEC.md §8). Runs the 100 x 2 x 30 experiment, prints the
 * comparison table, and writes CSV + text outputs to `docs/results/`.
 *
 *   npm run simulate --workspace server
 *   npm run simulate --workspace server -- --sensitivity
 *
 * Flags:
 *   --learners N   --sessions N   --session-size N   --seed N
 *   --profile normal|fast|slow
 *   --sensitivity  run the §8.3 sweep (session sizes 5/20, fast/slow forgetters)
 */

const __dirname = dirname(fileURLToPath(import.meta.url));

function resolveResultsDir(): string {
  let dir = __dirname;
  for (let i = 0; i < 6; i++) {
    if (existsSync(join(dir, 'docs'))) return join(dir, 'docs', 'results');
    dir = dirname(dir);
  }
  return resolve(__dirname, '../../../docs/results');
}

function parseArgs(argv: string[]): { config: SimConfig; sensitivity: boolean } {
  const config: SimConfig = { ...DEFAULT_SIM_CONFIG };
  let sensitivity = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => Number(argv[++i]);
    if (a === '--learners') config.learners = next();
    else if (a === '--sessions') config.sessions = next();
    else if (a === '--session-size') config.sessionSize = next();
    else if (a === '--seed') config.seed = next();
    else if (a === '--profile') config.forgetterProfile = argv[++i] as SimConfig['forgetterProfile'];
    else if (a === '--sensitivity') sensitivity = true;
  }
  return { config, sensitivity };
}

async function runOne(bank: Awaited<ReturnType<typeof loadSimBank>>, config: SimConfig, outDir: string): Promise<void> {
  const started = Date.now();
  const out = runSimulation(bank, config);
  const written = await writeOutputs(out, outDir);
  // eslint-disable-next-line no-console
  console.log('\n' + formatTable(out));
  // eslint-disable-next-line no-console
  console.log(
    `\nWrote ${written.length} files to ${outDir} in ${((Date.now() - started) / 1000).toFixed(1)}s`,
  );
}

async function main(): Promise<void> {
  const { config, sensitivity } = parseArgs(process.argv.slice(2));
  const bank = await loadSimBank();
  const outDir = resolveResultsDir();

  // Primary run (§8.1).
  await runOne(bank, config, outDir);

  if (sensitivity) {
    // §8.3 sensitivity sweep: session sizes 5 and 20, fast and slow forgetters.
    const variants: Array<Partial<SimConfig>> = [
      { sessionSize: 5 },
      { sessionSize: 20 },
      { forgetterProfile: 'fast' },
      { forgetterProfile: 'slow' },
    ];
    for (const v of variants) {
      // eslint-disable-next-line no-console
      console.log(`\n=== Sensitivity: ${JSON.stringify(v)} ===`);
      await runOne(bank, { ...config, ...v }, outDir);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    // eslint-disable-next-line no-console
    console.error('Simulation failed:', err);
    process.exit(1);
  });
}
