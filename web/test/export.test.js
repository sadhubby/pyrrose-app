import { describe, expect, it } from 'vitest';
import { createGrid, SHADES } from '../src/engine/raster.js';
import { escapeHtml, toHtml, toText } from '../src/engine/export.js';

/** 5×2 grid; row 0: cells 1–3 lit with one colour key, row 1 empty. */
function sampleGrid() {
  const g = createGrid(5, 2);
  for (const c of [1, 2, 3]) {
    g.invZ[c] = 1;
    g.lum[c] = c === 3 ? 0.99 : 0.01;
    g.key[c] = 1 * SHADES + 4;
  }
  return g;
}

describe('export', () => {
  it('toText trims trailing space and blank rows', () => {
    expect(toText(sampleGrid(), '.#')).toBe(' ..#');
  });

  it('toHtml merges same-colour runs into one escaped span', () => {
    const css = Array(2 * SHADES).fill('#000');
    css[SHADES + 4] = 'rgb(1,2,3)';
    const html = toHtml(sampleGrid(), '<&', css);
    expect(html.match(/<span/g)).toHaveLength(1);
    expect(html).toContain('<span style="color:rgb(1,2,3)">&lt;&lt;&amp;</span>');
    expect(html.startsWith('<pre')).toBe(true);
  });

  it('escapeHtml covers the characters that matter in a <pre>', () => {
    expect(escapeHtml('<a href="x">&</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  });
});
