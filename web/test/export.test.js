import { describe, expect, it } from 'vitest';
import { buildDimCss, buildOverlayCss, cellCss, createGrid, SHADES } from '../src/engine/raster.js';
import { escapeHtml, toHtml, toText } from '../src/engine/export.js';
import { createOverlay, DIM, HIGHLIGHT, LABEL_STYLE } from '../src/engine/labels.js';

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

describe('labels in export', () => {
  /** An overlay over the 5×2 sample: a line on bouquet cell 2, a name "Hi" on row 1. */
  function sampleOverlay() {
    const o = createOverlay(5, 2);
    o.ch[2] = 0x2500;
    o.style[2] = LABEL_STYLE.line;
    o.group[2] = 0;
    for (const [c, ch] of [[5, 'H'], [6, 'i']]) {
      o.ch[c] = ch.charCodeAt(0);
      o.style[c] = LABEL_STYLE.name;
      o.group[c] = 0;
    }
    return o;
  }

  it('writes overlay characters over the bouquet in text', () => {
    expect(toText(sampleGrid(), '.#', { overlay: sampleOverlay() })).toBe(' .-#\nHi');
  });

  it('dims cells outside the highlight', () => {
    const g = sampleGrid();
    g.obj[1] = 1;
    g.obj[2] = 2;
    const css = Array(2 * SHADES).fill('#000');
    css[SHADES + 4] = 'rgb(1,2,3)';
    const dim = buildDimCss();
    expect(dim).toHaveLength(SHADES);
    expect(cellCss(g, 1, css, dim, new Set([2]))).toBe(dim[4]);
    expect(cellCss(g, 2, css, dim, new Set([2]))).toBe('rgb(1,2,3)');
    expect(cellCss(g, 1, css, dim, null)).toBe('rgb(1,2,3)');
    expect(cellCss(g, 1, css, dim, new Set())).toBe('rgb(1,2,3)');
  });

  it('colours overlay runs in html', () => {
    const css = Array(2 * SHADES).fill('#000');
    const html = toHtml(sampleGrid(), '.#', css, { overlay: sampleOverlay() });
    expect(html).toContain(`<span style="color:${buildOverlayCss()[LABEL_STYLE.name]}">Hi</span>`);
    expect(html).toContain(`<span style="color:${buildOverlayCss()[LABEL_STYLE.line]}">-</span>`);
  });

  it('colours the label of a highlighted group whose flowers are all hidden', () => {
    // layoutLabels ORs DIM (hidden) and HIGHLIGHT (the open group) together.
    const css = buildOverlayCss();
    for (const s of Object.values(LABEL_STYLE)) {
      expect(css[s | DIM | HIGHLIGHT], `style ${s}`).toBe(css[s]);
    }
    const o = sampleOverlay();
    o.style[5] = o.style[6] = LABEL_STYLE.name | DIM | HIGHLIGHT;
    const html = toHtml(sampleGrid(), '.#', Array(2 * SHADES).fill('#000'), { overlay: o });
    expect(html).not.toContain('undefined');
  });
});
