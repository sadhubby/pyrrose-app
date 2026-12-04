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
/** Another member takes over only with this many times the visible cells. */
export const MEMBER_SWITCH = 1.5;
/** A member with fewer visible cells than this doesn't count as showing. */
export const MIN_VISIBLE = 3;
/** How far (cells) to look for a member's own cell when its anchor is covered. */
export const SNAP = 3;

/**
 * Per group index, carried between frames.
 * @typedef {{ member: number[], side: Array<'left' | 'right' | null>, row: number[] }} LabelState
 */

/** @returns {LabelState} */
export function createLabelState(groupCount) {
  return {
    member: new Array(groupCount).fill(-1),
    side: new Array(groupCount).fill(null),
    row: new Array(groupCount).fill(-1),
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
  const counts = countVisible(grid);
  const view = makeView(camera);

  return groups.map((g, k) => {
    // Members that show, with where their line would end.
    const shown = [];
    g.objs.forEach((obj, i) => {
      const n = counts.get(obj) ?? 0;
      if (n < MIN_VISIBLE) return;
      const cell = anchorCell(grid, obj, projectToCell(g.anchors[i], view, grid, camera.fov));
      if (cell) shown.push({ obj, n, ...cell });
    });

    if (!shown.length) {
      const side = state.side[k] ?? (k % 2 ? 'right' : 'left');
      state.side[k] = side;
      const row = state.row[k] >= 0 ? state.row[k] : Math.floor(H / 2);
      return { group: k, col: -1, row, hidden: true, side, obj: -1 };
    }

    let pick = shown.reduce((a, b) => (b.n > a.n ? b : a));
    const kept = shown.find((s) => s.obj === state.member[k]);
    if (kept && pick.n < kept.n * MEMBER_SWITCH) pick = kept;
    state.member[k] = pick.obj;

    const mid = W / 2;
    let side = state.side[k];
    if (pick.col < mid - DEAD_BAND / 2) side = 'left';
    else if (pick.col > mid + DEAD_BAND / 2) side = 'right';
    else side ??= pick.col < mid ? 'left' : 'right';
    state.side[k] = side;
    state.row[k] = pick.row;
    return { group: k, col: pick.col, row: pick.row, hidden: false, side, obj: pick.obj };
  });
}

/** Front cells per object id. */
function countVisible(grid) {
  const counts = new Map();
  const { invZ, obj } = grid;
  for (let i = 0; i < invZ.length; i++) {
    if (invZ[i] === 0) continue;
    counts.set(obj[i], (counts.get(obj[i]) ?? 0) + 1);
  }
  return counts;
}

/**
 * The cell a member's line ends on: its projected anchor if the member is in
 * front there, else the nearest of its cells within SNAP. Null when the
 * anchor is off the grid or no cell of the member is near it.
 */
function anchorCell(grid, obj, p) {
  if (!p) return null;
  const c0 = Math.floor(p.col), r0 = Math.floor(p.row);
  if (c0 < 0 || r0 < 0 || c0 >= grid.W || r0 >= grid.H) return null;
  let best = null, bestD = Infinity;
  for (let dr = -SNAP; dr <= SNAP; dr++) {
    for (let dc = -SNAP; dc <= SNAP; dc++) {
      const c = c0 + dc, r = r0 + dr;
      if (c < 0 || r < 0 || c >= grid.W || r >= grid.H) continue;
      const i = r * grid.W + c;
      if (grid.invZ[i] === 0 || grid.obj[i] !== obj) continue;
      // Rows are about twice as tall as columns are wide.
      const d = dc * dc + 4 * dr * dr;
      if (d < bestD) {
        bestD = d;
        best = { col: c, row: r };
      }
    }
  }
  return best;
}
