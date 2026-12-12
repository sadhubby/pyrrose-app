// Gzipped size of every built JS and CSS file, compared with the PR's base
// build. Fails when the total JS goes over a budget or grows too much.
//   node scripts/sizeReport.js <headDist> [baseDist]   → exit 1 if it failed
// Plan: docs/architecture/ci-health-analytics.md (Task 4.2).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

/** @typedef {{ files: { name: string, gzip: number }[], totalJs: number, totalCss: number }} Size */

/** Vite's content hash: `words-CneJ4nA6.js` → `words.js`. */
const HASH = /-[A-Za-z0-9_-]{8}(?=\.(?:js|css)$)/;

/** @param {string} distDir @returns {Size} */
export function sizeOf(distDir) {
  const dir = join(distDir, 'assets');
  /** @type {Map<string, number>} */
  const byName = new Map();
  for (const file of readdirSync(dir).sort()) {
    if (!/\.(?:js|css)$/.test(file)) continue;
    const name = file.replace(HASH, '');
    const gzip = gzipSync(readFileSync(join(dir, file)), { level: 9 }).length;
    byName.set(name, (byName.get(name) ?? 0) + gzip);
  }
  const files = [...byName].map(([name, gzip]) => ({ name, gzip }));
  const total = (ext) => files.filter((f) => f.name.endsWith(ext)).reduce((n, f) => n + f.gzip, 0);
  return { files, totalJs: total('.js'), totalCss: total('.css') };
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
const pct = (base, head) => {
  const p = Math.round((head / base - 1) * 100);
  return `${p > 0 ? '+' : ''}${p}%`;
};

/**
 * @param {Size|null} base  null when there is no baseline
 * @param {Size} head
 * @param {{ budgetJs?: number, growth?: number }} [opts]
 */
export function compareSize(base, head, { budgetJs = 100_000, growth = 0.10 } = {}) {
  const before = new Map((base?.files ?? []).map((f) => [f.name, f.gzip]));
  const rows = head.files.map((f) => ({ name: f.name, baseGzip: before.get(f.name) ?? null, headGzip: f.gzip }));
  const failed = [];
  if (head.totalJs > budgetJs) failed.push(`total JS ${kb(head.totalJs)} is over the ${kb(budgetJs)} budget`);
  if (base && head.totalJs > base.totalJs * (1 + growth)) {
    failed.push(`total JS grew more than ${Math.round(growth * 100)}% (${pct(base.totalJs, head.totalJs)})`);
  }
  return { rows, failed, base, head };
}

/** @param {ReturnType<typeof compareSize>} result */
export function sizeTable({ rows, failed, base, head }) {
  const line = (name, b, h, mark = '') =>
    `| ${name} | ${b === null || b === undefined ? '–' : kb(b)} | ${kb(h)} | ${b ? pct(b, h) : 'new'}${mark} |`;
  const lines = ['| file | base gzip | head gzip | change |', '| :- | -: | -: | -: |'];
  for (const r of rows) lines.push(line(r.name, r.baseGzip, r.headGzip));
  lines.push(line('**total JS**', base?.totalJs, head.totalJs, failed.length ? ' ❌' : ''));
  lines.push(line('**total CSS**', base?.totalCss, head.totalCss));
  if (failed.length) lines.push('', ...failed.map((f) => `❌ ${f}`));
  return `${lines.join('\n')}\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [headDist, baseDist] = process.argv.slice(2);
  if (!headDist) {
    console.error('usage: node scripts/sizeReport.js <headDist> [baseDist]');
    process.exit(1);
  }
  const result = compareSize(baseDist ? sizeOf(baseDist) : null, sizeOf(headDist));
  process.stdout.write(sizeTable(result));
  if (result.failed.length) process.exit(1);
}
