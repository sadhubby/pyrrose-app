// Grid → text. Plain text for "copy" and email plain-text parts; HTML <pre>
// with colour spans for the email body. Labels, when given, are drawn over
// the bouquet. No DOM.
import { buildDimCss, buildOverlayCss, cellCss, charAt } from './raster.js';

/** Overlay character at cell i as plain ASCII (the box-drawing line becomes '-'). */
const overlayChar = (code) => (code === 0x2500 ? '-' : String.fromCharCode(code));

/**
 * @param {import('./raster.js').Grid} grid
 * @param {{ overlay?: import('./labels.js').Overlay | null }} [o]
 */
export function toText(grid, ramp, { overlay = null } = {}) {
  const lines = [];
  for (let r = 0; r < grid.H; r++) {
    let line = '';
    for (let c = 0; c < grid.W; c++) {
      const i = r * grid.W + c;
      line += overlay?.ch[i] ? overlayChar(overlay.ch[i]) : charAt(grid, i, ramp);
    }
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
 * @param {{ background?: string, overlay?: import('./labels.js').Overlay | null,
 *   highlightObjs?: Set<number> | null }} [o]
 */
export function toHtml(grid, ramp, paletteCss, { background = '#14110f', overlay = null, highlightObjs = null } = {}) {
  const overlayCss = overlay ? buildOverlayCss() : null;
  const dimCss = highlightObjs ? buildDimCss() : null;
  const rows = [];
  for (let r = 0; r < grid.H; r++) {
    let html = '';
    let runColour = null; // null = background
    let run = '';
    const flush = () => {
      if (!run) return;
      html += runColour === null ? run : `<span style="color:${runColour}">${escapeHtml(run)}</span>`;
      run = '';
    };
    for (let c = 0; c < grid.W; c++) {
      const i = r * grid.W + c;
      let colour, ch;
      if (overlay?.ch[i]) {
        colour = overlayCss[overlay.style[i]];
        ch = overlayChar(overlay.ch[i]);
      } else {
        colour = grid.invZ[i] === 0 ? null : cellCss(grid, i, paletteCss, dimCss, highlightObjs);
        ch = charAt(grid, i, ramp);
      }
      if (colour !== runColour) {
        flush();
        runColour = colour;
      }
      run += ch;
    }
    if (runColour === null) run = run.trimEnd();
    flush();
    rows.push(html);
  }
  return `<pre style="background:${background};font-family:ui-monospace,Menlo,Consolas,monospace;line-height:1;margin:0;padding:12px">${rows.join('\n')}</pre>`;
}
