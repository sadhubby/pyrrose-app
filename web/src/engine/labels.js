// Labels for a rendered bouquet, laid out on the character grid. Each frame
// this finds, for every label group, the member to point at, where its line
// ends and which side its label goes; then lays the labels out in gutters
// (desktop) or as numbered markers (phone) into an overlay the view and the
// text export draw over the bouquet. State carried between frames keeps
// labels from flickering while orbiting. DOM-free.
// Contract: docs/architecture/bouquet-labels.md.
import { makeView, projectToCell } from './math.js';

/** Gutter width each side, in columns. */
export const GUTTER = 24;
/** Narrower grids get numbered markers instead of gutters. */
export const DESKTOP_MIN_COLS = 110;
/** Around the centre column a label keeps its side. */
export const DEAD_BAND = 6;
/**
 * Another member takes over only with this many times the visible cells,
 * and at least SWITCH_MARGIN more (on a few cells, a ratio is just noise).
 */
export const MEMBER_SWITCH = 1.5;
export const SWITCH_MARGIN = 3;
/**
 * Visibility counts a member's cells near its head (within KEEP_SNAP of the
 * anchor), not its stem. A member needs this many to start showing...
 */
export const MIN_VISIBLE = 3;
/** ...but the member already pointed at keeps showing down to this many... */
export const KEEP_VISIBLE = 1;
/** ...and a group that has gone hidden needs this many to come back. */
export const REAPPEAR = 6;
/** How far (cells) to look for a member's own cell when its anchor is covered. */
export const SNAP = 3;
/** The kept member may look this far, so a passing leaf doesn't drop it; any further and it would be a stem, not the head. */
export const KEEP_SNAP = 9;

/**
 * Per group index, carried between frames: the member pointed at, its
 * label's side and last row, and whether it showed last frame.
 * @typedef {{ member: number[], side: Array<'left' | 'right' | null>, row: number[], shown: boolean[] }} LabelState
 */

/** @returns {LabelState} */
export function createLabelState(groupCount) {
  return {
    member: new Array(groupCount).fill(-1),
    side: new Array(groupCount).fill(null),
    row: new Array(groupCount).fill(-1),
    shown: new Array(groupCount).fill(false),
  };
}

/**
 * @typedef {object} Target
 * @property {number} group
 * @property {number} col     where the line ends (-1 when hidden and never seen)
 * @property {number} row
 * @property {boolean} hidden no member shows: dim label, no line
 * @property {'left' | 'right'} side
 * @property {number} obj     the member pointed at (-1 when hidden)
 */

/**
 * @param {import('./raster.js').Grid} grid rendered this frame
 * @param {import('./math.js').Camera} camera
 * @param {Array<{ objs: number[], anchors: number[][] }>} groups
 * @param {LabelState} state updated in place
 * @returns {Target[]} one per group, in group order
 */
export function findTargets(grid, camera, groups, state) {
  const { W, H } = grid;
  const view = makeView(camera);

  return groups.map((g, k) => {
    // Members that show, with where their line would end. The member kept
    // from last frame stays in with fewer cells and looks further for one of
    // its own cells when its anchor is covered, so it isn't dropped for a
    // frame and swapped with another member (flicker).
    const shown = [];
    g.objs.forEach((obj, i) => {
      const kept = state.shown[k] && obj === state.member[k];
      const returning = !state.shown[k] && state.member[k] !== -1;
      const head = headCells(grid, obj, projectToCell(g.anchors[i], view, grid, camera.fov));
      if (!head || head.n < (kept ? KEEP_VISIBLE : returning ? REAPPEAR : MIN_VISIBLE)) return;
      const cell = kept ? head.far : head.near;
      if (cell) shown.push({ obj, n: head.n, ...cell });
    });
    state.shown[k] = shown.length > 0;

    if (!shown.length) {
      const side = state.side[k] ?? (k % 2 ? 'right' : 'left');
      state.side[k] = side;
      const row = state.row[k] >= 0 ? state.row[k] : Math.floor(H / 2);
      return { group: k, col: -1, row, hidden: true, side, obj: -1 };
    }

    const mid = W / 2;
    const kept = shown.find((s) => s.obj === state.member[k]);
    const across = (s) => state.side[k] !== null && (s.col < mid) !== (state.side[k] === 'left');
    // While the kept member shows at all, the line never moves across the
    // centre to another: the label would jump sides and, as often as not,
    // jump back.
    const beats = (s) => s === kept || !kept
      || (!(across(s) && !across(kept)) && s.n >= kept.n * MEMBER_SWITCH && s.n - kept.n >= SWITCH_MARGIN);
    // With the kept member gone, a member on the label's side still wins over one across.
    const pool = shown.filter(beats);
    const near = kept ? pool : pool.filter((s) => !across(s));
    const pick = (near.length ? near : pool).reduce((a, b) => (b.n > a.n ? b : a));
    state.member[k] = pick.obj;

    let side = state.side[k];
    if (pick.col < mid - DEAD_BAND / 2) side = 'left';
    else if (pick.col > mid + DEAD_BAND / 2) side = 'right';
    else side ??= pick.col < mid ? 'left' : 'right';
    state.side[k] = side;
    state.row[k] = pick.row;
    return { group: k, col: pick.col, row: pick.row, hidden: false, side, obj: pick.obj };
  });
}

/**
 * A member's visible cells around its projected anchor: how many lie within
 * KEEP_SNAP, and the nearest within SNAP (`near`) and within KEEP_SNAP
 * (`far`), where its line would end. Null when the anchor is off the grid.
 */
function headCells(grid, obj, p) {
  if (!p) return null;
  const c0 = Math.floor(p.col), r0 = Math.floor(p.row);
  if (c0 < 0 || r0 < 0 || c0 >= grid.W || r0 >= grid.H) return null;
  let n = 0, near = null, far = null, nearD = Infinity, farD = Infinity;
  for (let dr = -KEEP_SNAP; dr <= KEEP_SNAP; dr++) {
    for (let dc = -KEEP_SNAP; dc <= KEEP_SNAP; dc++) {
      const c = c0 + dc, r = r0 + dr;
      if (c < 0 || r < 0 || c >= grid.W || r >= grid.H) continue;
      const i = r * grid.W + c;
      if (grid.invZ[i] === 0 || grid.obj[i] !== obj) continue;
      n++;
      // Rows are about twice as tall as columns are wide.
      const d = dc * dc + 4 * dr * dr;
      if (d < farD) {
        farD = d;
        far = { col: c, row: r };
      }
      if (Math.abs(dc) <= SNAP && Math.abs(dr) <= SNAP && d < nearD) {
        nearD = d;
        near = { col: c, row: r };
      }
    }
  }
  return { n, near, far };
}

// ---- overlay --------------------------------------------------------------

/** What an overlay cell is; DIM or HIGHLIGHT may be OR-ed on. */
export const LABEL_STYLE = Object.freeze({ line: 1, name: 2, meaning: 3, marker: 4 });
export const DIM = 8;
export const HIGHLIGHT = 16;

/** Line characters. `─` becomes `-` in plain text. */
const LINE = Object.freeze({ h: 0x2500, v: 0x7c, up: 0x2f, down: 0x5c }); // ─ | / \

/**
 * @typedef {object} LabelBox
 * @property {number} group
 * @property {'left' | 'right'} side
 * @property {number} row   the name row; the meaning is on row + 1
 * @property {number} col   first column of the text
 * @property {number} width
 *
 * @typedef {object} Overlay
 * @property {number} W
 * @property {number} H
 * @property {Uint16Array} ch    char code; 0 = no overlay here
 * @property {Uint8Array} style  LABEL_STYLE value | DIM | HIGHLIGHT
 * @property {Int16Array} group  group index; -1 = none
 * @property {LabelBox[]} boxes
 */

/** @returns {Overlay} */
export function createOverlay(W, H) {
  return { W, H, ch: new Uint16Array(W * H), style: new Uint8Array(W * H), group: new Int16Array(W * H).fill(-1), boxes: [] };
}

/** Group index of the label or line at a cell, or -1. */
export function overlayHit(overlay, col, row) {
  col = Math.floor(col);
  row = Math.floor(row);
  if (col < 0 || row < 0 || col >= overlay.W || row >= overlay.H) return -1;
  const i = row * overlay.W + col;
  return overlay.ch[i] ? overlay.group[i] : -1;
}

/**
 * Lays out this frame's labels.
 * @param {import('./raster.js').Grid} grid rendered this frame
 * @param {import('./math.js').Camera} camera
 * @param {Array<{ name: string, meaning: string, objs: number[], anchors: number[][] }>} groups
 * @param {LabelState} state carried between frames
 * @param {{ highlight?: number, mode?: 'gutters' | 'markers' }} [o]
 * @returns {Overlay}
 */
export function layoutLabels(grid, camera, groups, state, { highlight = -1, mode } = {}) {
  const overlay = createOverlay(grid.W, grid.H);
  const targets = findTargets(grid, camera, groups, state);
  const look = (k, base) => base | (targets[k].hidden ? DIM : 0)
    | (highlight < 0 ? 0 : k === highlight ? HIGHLIGHT : DIM);
  if ((mode ?? (grid.W >= DESKTOP_MIN_COLS ? 'gutters' : 'markers')) === 'markers') {
    for (const t of targets) if (!t.hidden) writeMarker(overlay, t, look(t.group, LABEL_STYLE.marker));
    return overlay;
  }

  for (const [side, rows] of placeRows(targets, grid.W, grid.H)) {
    for (const [k, row] of rows) {
      const box = writeBox(overlay, side, row, k, groups[k], look);
      overlay.boxes.push(box);
      if (!targets[k].hidden) writeLine(overlay, targets[k], side, row, k, look(k, LABEL_STYLE.line));
    }
  }
  return overlay;
}

/**
 * Chooses a row for every label that fits: each side sorted by its
 * targets' rows and pushed apart to 3-row pitch (2 rows of text and a
 * blank); a side over capacity sends the labels nearest the centre across,
 * and anything still over is dropped.
 * @returns {Array<['left' | 'right', Array<[number, number]>]>}
 */
function placeRows(targets, W, H) {
  const capacity = Math.floor((H + 1) / 3);
  const off = (t) => (t.hidden ? 0 : Math.abs(t.col - W / 2));
  const bySide = { left: [], right: [] };
  for (const t of targets) bySide[t.side].push(t);
  for (const [from, to] of [['left', 'right'], ['right', 'left']]) {
    const extra = bySide[from].length - capacity;
    if (extra <= 0) continue;
    bySide[from].sort((a, b) => off(a) - off(b));
    const moved = bySide[from].splice(0, Math.min(extra, Math.max(0, capacity - bySide[to].length)));
    bySide[to].push(...moved);
  }
  return /** @type {const} */ (['left', 'right']).map((side) => {
    // Over capacity even after moving: drop hidden labels first.
    const list = bySide[side].sort((a, b) => Number(a.hidden) - Number(b.hidden)).slice(0, capacity);
    list.sort((a, b) => a.row - b.row || a.group - b.group);
    const rows = list.map((t) => Math.max(0, Math.min(H - 2, t.row)));
    for (let i = 1; i < rows.length; i++) rows[i] = Math.max(rows[i], rows[i - 1] + 3);
    if (rows.length && rows[rows.length - 1] > H - 2) {
      rows[rows.length - 1] = H - 2;
      for (let i = rows.length - 2; i >= 0; i--) rows[i] = Math.min(rows[i], rows[i + 1] - 3);
    }
    return [side, list.map((t, i) => [t.group, rows[i]])];
  });
}

const fit = (text, width) => (text.length > width ? `${text.slice(0, width - 1)}…` : text);

/** Name and meaning, right-aligned in the left gutter, left-aligned in the right one. */
function writeBox(overlay, side, row, k, group, look) {
  const width = GUTTER - 2;
  const lines = [fit(group.name, width), fit(group.meaning, width)];
  const w = Math.max(...lines.map((l) => l.length));
  const styles = [LABEL_STYLE.name, LABEL_STYLE.meaning];
  lines.forEach((text, j) => {
    const start = side === 'left' ? GUTTER - 1 - text.length : overlay.W - GUTTER + 1;
    for (let x = 0; x < text.length; x++) put(overlay, start + x, row + j, text.charCodeAt(x), look(k, styles[j]), k);
  });
  return { group: k, side, row, col: side === 'left' ? GUTTER - 1 - lines[0].length : overlay.W - GUTTER + 1, width: w };
}

/**
 * From the target: diagonally toward the label's row, then straight down or
 * up if rows remain, then across to the gutter edge. Never over label text.
 */
function writeLine(overlay, t, side, row, k, style) {
  const endCol = side === 'left' ? GUTTER - 1 : overlay.W - GUTTER;
  let c = t.col, r = t.row;
  const sc = Math.sign(endCol - c), sr = Math.sign(row - r);
  while (c !== endCol || r !== row) {
    let ch;
    if (c !== endCol && r !== row) {
      c += sc;
      r += sr;
      ch = sr * sc < 0 ? LINE.up : LINE.down;
    } else if (r !== row) {
      r += sr;
      ch = LINE.v;
    } else {
      c += sc;
      ch = LINE.h;
    }
    const kind = overlay.style[r * overlay.W + c] & 7;
    if (kind === LABEL_STYLE.name || kind === LABEL_STYLE.meaning) continue;
    put(overlay, c, r, ch, style, k);
  }
}

/**
 * The group's number (index + 1) at its target, moved right (or, at the
 * grid's edge, left) a cell at a time where an earlier marker is in the way.
 */
function writeMarker(overlay, t, style) {
  const text = String(t.group + 1);
  const free = (c) => c >= 0 && c + text.length <= overlay.W
    && [...text].every((_, j) => (overlay.style[t.row * overlay.W + c + j] & 7) !== LABEL_STYLE.marker);
  const start = Math.min(t.col, overlay.W - text.length);
  let c = start;
  for (let dx = 1; !free(c) && dx <= 4; dx++) c = free(start + dx) ? start + dx : start - dx;
  if (!free(c)) return;
  for (let j = 0; j < text.length; j++) put(overlay, c + j, t.row, text.charCodeAt(j), style, t.group);
}

function put(overlay, c, r, ch, style, k) {
  if (c < 0 || r < 0 || c >= overlay.W || r >= overlay.H) return;
  const i = r * overlay.W + c;
  overlay.ch[i] = ch;
  overlay.style[i] = style;
  overlay.group[i] = k;
}
