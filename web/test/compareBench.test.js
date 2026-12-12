import { describe, expect, it } from 'vitest';
import { benchTable, compareBench } from '../scripts/compareBench.js';

const run = (cases) => ({ node: 'v24.0.0', cases: Object.entries(cases).map(([label, ms]) => ({ label, ms })) });

describe('compareBench', () => {
  it('passes identical runs', () => {
    const r = compareBench(run({ a: 2, b: 5 }), run({ a: 2, b: 5 }));
    expect(r.failed).toEqual([]);
    expect(r.rows).toEqual([
      { label: 'a', baseMs: 2, headMs: 2, change: 0 },
      { label: 'b', baseMs: 5, headMs: 5, change: 0 },
    ]);
  });

  it('fails a case 30% and 1 ms slower', () => {
    const r = compareBench(run({ a: 2, b: 3.33 }), run({ a: 2, b: 4.33 }));
    expect(r.failed).toEqual(['b']);
  });

  it('passes a case 50% but only 0.2 ms slower (the noise floor)', () => {
    const r = compareBench(run({ a: 0.4 }), run({ a: 0.6 }));
    expect(r.failed).toEqual([]);
    expect(r.rows[0].change).toBeCloseTo(0.5);
  });

  it('keeps a case only in head, with no baseline and not failed', () => {
    const r = compareBench(run({ a: 1 }), run({ a: 1, fresh: 9 }));
    expect(r.rows[1]).toEqual({ label: 'fresh', baseMs: null, headMs: 9, change: null });
    expect(r.failed).toEqual([]);
  });

  it('leaves out a case only in base', () => {
    const r = compareBench(run({ a: 1, gone: 3 }), run({ a: 1 }));
    expect(r.rows.map((row) => row.label)).toEqual(['a']);
  });

  it('treats a missing base as no baseline for every case', () => {
    const r = compareBench(null, run({ a: 1 }));
    expect(r.rows).toEqual([{ label: 'a', baseMs: null, headMs: 1, change: null }]);
    expect(r.failed).toEqual([]);
  });
});

describe('benchTable', () => {
  it('writes a Markdown table that marks failed cases', () => {
    const t = benchTable(compareBench(run({ a: 2, b: 2 }), run({ a: 2, b: 4, c: 1 })));
    const lines = t.trim().split('\n');
    expect(lines[0]).toMatch(/^\| case \|/);
    expect(lines).toHaveLength(2 + 3);
    expect(t).toContain('| b | 2.00 | 4.00 | +100% ❌ |');
    expect(t).toContain('| c | – | 1.00 | new |');
  });
});
