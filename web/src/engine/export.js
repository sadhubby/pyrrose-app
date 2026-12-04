// Grid → text. Plain text for "copy" and email plain-text parts; HTML <pre>
// with colour spans for the email body. No DOM.
import { charAt } from './raster.js';

/** @param {import('./raster.js').Grid} grid */
export function toText(grid, ramp) {
  const lines = [];
  for (let r = 0; r < grid.H; r++) {
    let line = '';
    for (let c = 0; c < grid.W; c++) line += charAt(grid, r * grid.W + c, ramp);
    lines.push(line.trimEnd());
  }
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  while (lines.length && lines[0] === '') lines.shift();
  return lines.join('\n');
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const escapeHtml = (s) => s.replace(/[&<>"]/g, (ch) => ESCAPES[ch]);

/**
 * `<pre>` with one inline-styled span per run of same-colour cells.
 * @param {import('./raster.js').Grid} grid
 * @param {string[]} paletteCss from buildPaletteCss
 */
export function toHtml(grid, ramp, paletteCss, { background = '#14110f' } = {}) {
  const rows = [];
  for (let r = 0; r < grid.H; r++) {
    let html = '';
    let runKey = -1;
    let run = '';
    const flush = () => {
      if (!run) return;
      html += runKey < 0 ? run : `<span style="color:${paletteCss[runKey]}">${escapeHtml(run)}</span>`;
      run = '';
    };
    for (let c = 0; c < grid.W; c++) {
      const i = r * grid.W + c;
      const k = grid.invZ[i] === 0 ? -1 : grid.key[i];
      if (k !== runKey) {
        flush();
        runKey = k;
      }
      run += charAt(grid, i, ramp);
    }
    if (runKey < 0) run = run.trimEnd();
    flush();
    rows.push(html);
  }
  return `<pre style="background:${background};font-family:ui-monospace,Menlo,Consolas,monospace;line-height:1;margin:0;padding:12px">${rows.join('\n')}</pre>`;
}
