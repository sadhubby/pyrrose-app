import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { compareSize, sizeOf, sizeTable } from '../scripts/sizeReport.js';

const made = [];
/** A fake dist/ with the given files under assets/. */
function dist(files) {
  const dir = mkdtempSync(join(tmpdir(), 'pyrrose-size-'));
  made.push(dir);
  mkdirSync(join(dir, 'assets'));
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, 'assets', name), body);
  return dir;
}
afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

const size = (totalJs, totalCss = 0) => ({ files: [{ name: 'main.js', gzip: totalJs }], totalJs, totalCss });

describe('sizeOf', () => {
  it('strips the hash from each name', () => {
    const s = sizeOf(dist({
      'words-CneJ4nA6.js': 'export const a = 1;',
      'pictureWorker-BdW6OsFK.js': 'self.onmessage = () => {};',
      'schema-C8--M9xj.css': 'body { color: red }',
    }));
    expect(s.files.map((f) => f.name).sort()).toEqual(['pictureWorker.js', 'schema.css', 'words.js']);
  });

  it('adds up gzipped JS and CSS separately, ignoring other files', () => {
    const s = sizeOf(dist({
      'a-AAAAAAAA.js': 'x'.repeat(5000),
      'b-BBBBBBBB.js': 'y'.repeat(5000),
      'c-CCCCCCCC.css': 'z'.repeat(5000),
      'logo-DDDDDDDD.png': 'not counted',
    }));
    expect(s.files).toHaveLength(3);
    const js = s.files.filter((f) => f.name.endsWith('.js')).reduce((n, f) => n + f.gzip, 0);
    expect(s.totalJs).toBe(js);
    expect(s.totalCss).toBe(s.files.find((f) => f.name === 'c.css').gzip);
    expect(s.totalJs).toBeGreaterThan(0);
    expect(s.totalJs).toBeLessThan(10_000); // gzipped, not raw
  });
});

describe('compareSize', () => {
  it('fails over budget', () => {
    expect(compareSize(null, size(100_001)).failed).toHaveLength(1);
  });

  it('fails when JS grew 11%', () => {
    expect(compareSize(size(50_000), size(55_500)).failed).toHaveLength(1);
  });

  it('passes when JS shrank', () => {
    expect(compareSize(size(50_000), size(40_000)).failed).toEqual([]);
  });

  it('applies only the budget with no base', () => {
    expect(compareSize(null, size(99_000)).failed).toEqual([]);
    expect(compareSize(null, size(99_000), { budgetJs: 90_000 }).failed).toHaveLength(1);
  });

  it('lists each file with its base size, or null when new', () => {
    const base = { files: [{ name: 'main.js', gzip: 100 }], totalJs: 100, totalCss: 0 };
    const head = { files: [{ name: 'main.js', gzip: 120 }, { name: 'new.js', gzip: 50 }], totalJs: 170, totalCss: 0 };
    expect(compareSize(base, head).rows).toEqual([
      { name: 'main.js', baseGzip: 100, headGzip: 120 },
      { name: 'new.js', baseGzip: null, headGzip: 50 },
    ]);
  });
});

describe('sizeTable', () => {
  it('writes a Markdown table with totals and the reasons it failed', () => {
    const t = sizeTable(compareSize(size(50_000), size(60_000)));
    expect(t).toMatch(/^\| file \|/);
    expect(t).toContain('| main.js | 48.8 KB | 58.6 KB | +20% |');
    expect(t).toContain('| **total JS** | 48.8 KB | 58.6 KB | +20% ❌ |');
    expect(t).toContain('grew more than 10%');
  });
});
