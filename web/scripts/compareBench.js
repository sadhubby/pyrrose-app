// Compares two `npm run bench:json` runs (the PR's base and head) and prints
// a Markdown table. Shared runners are noisy, so a case fails only when it is
// both `ratio` times slower and more than `minMs` slower.
//   node scripts/compareBench.js <base.json|-> <head.json>   → exit 1 if a case failed
// Plan: docs/architecture/ci-health-analytics.md (Task 4.1).
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** @typedef {{ node: string, cases: { label: string, ms: number }[] }} BenchRun */
/** @typedef {{ label: string, baseMs: number|null, headMs: number, change: number|null }} BenchRow */

/**
 * @param {BenchRun|null} base  null when there is no baseline
 * @param {BenchRun} head
 * @param {{ ratio?: number, minMs?: number }} [opts]
 * @returns {{ rows: BenchRow[], failed: string[] }}
 */
export function compareBench(base, head, { ratio = 1.25, minMs = 0.5 } = {}) {
  const before = new Map((base?.cases ?? []).map((c) => [c.label, c.ms]));
  const rows = [];
  const failed = [];
  for (const { label, ms: headMs } of head.cases) {
    const baseMs = before.get(label) ?? null;
    const change = baseMs === null || baseMs === 0 ? null : headMs / baseMs - 1;
    rows.push({ label, baseMs, headMs, change });
    if (baseMs !== null && headMs > baseMs * ratio && headMs - baseMs > minMs) failed.push(label);
  }
  return { rows, failed };
}

/** @param {{ rows: BenchRow[], failed: string[] }} result */
export function benchTable({ rows, failed }) {
  const lines = ['| case | base ms | head ms | change |', '| :- | -: | -: | -: |'];
  for (const r of rows) {
    const base = r.baseMs === null ? '–' : r.baseMs.toFixed(2);
    let change = 'new';
    if (r.baseMs !== null) {
      const pct = Math.round((r.change ?? 0) * 100);
      change = `${pct > 0 ? '+' : ''}${pct}%${failed.includes(r.label) ? ' ❌' : ''}`;
    }
    lines.push(`| ${r.label} | ${base} | ${r.headMs.toFixed(2)} | ${change} |`);
  }
  return `${lines.join('\n')}\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [basePath, headPath] = process.argv.slice(2);
  if (!basePath || !headPath) {
    console.error('usage: node scripts/compareBench.js <base.json|-> <head.json>');
    process.exit(1);
  }
  const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
  const result = compareBench(basePath === '-' ? null : read(basePath), read(headPath));
  process.stdout.write(benchTable(result));
  if (result.failed.length) process.exit(1);
}
