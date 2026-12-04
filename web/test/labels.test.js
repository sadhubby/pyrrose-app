import { describe, expect, it } from 'vitest';
import flowerCatalog from '../src/catalog/flowers.json';
import extrasCatalog from '../src/catalog/extras.json';
import { buildBouquet } from '../src/bouquet/build.js';
import { groupObjects } from '../src/bouquet/groups.js';
import { validateBouquet } from '../src/bouquet/schema.js';
import { createCamera, frameDistance, makeView, projectToCell } from '../src/engine/math.js';
import { createGrid, RAMPS, render } from '../src/engine/raster.js';
import { toText } from '../src/engine/export.js';
import {
  createLabelState, DESKTOP_MIN_COLS, DIM, findTargets, GUTTER, LABEL_STYLE, layoutLabels, overlayHit,
} from '../src/engine/labels.js';
import { PRESETS } from '../src/lab/presets.js';

const catalogs = { flowers: flowerCatalog.flowers, extras: extrasCatalog.extras };
const built = new Map();
function bouquetOf(input) {
  const key = JSON.stringify(input);
  if (!built.has(key)) {
    const r = validateBouquet(input, catalogs);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    const b = buildBouquet(r.bouquet, catalogs, { detail: 0.5 });
    built.set(key, { ...b, groups: groupObjects(b.objects) });
  }
  return built.get(key);
}
const presetInput = (id) => PRESETS.find((p) => p.id === id).bouquet;

/** A bouquet rendered into a grid from an orbit angle; zoom < 1 moves the camera in. */
function scene(input, { yaw = 0, pitch = 0.3, W = 140, H = 46, zoom = 1 } = {}) {
  const b = bouquetOf(typeof input === 'string' ? presetInput(input) : input);
  const grid = createGrid(W, H, 0.5);
  const camera = createCamera({ target: [...b.bounds.center], yaw, pitch });
  // Framed between the gutters on wide grids, as the view does.
  const cols = W >= DESKTOP_MIN_COLS ? W - 2 * GUTTER : W;
  camera.distance = frameDistance(b.bounds, camera.fov, (cols * 0.5) / H) * zoom;
  render(b.cloud, camera, grid);
  return { ...b, grid, camera };
}

const HIDDEN_ROSE = { seed: 21, stems: [{ flower: 'rose', color: 'red', count: 1 }, { flower: 'sunflower', count: 6 }] };

describe('findTargets', () => {
  it('ends every visible target on a cell of its own member', () => {
    for (const id of ['classic', 'garden', 'mixed']) {
      for (const yaw of [0, 1.5, 3, 4.5]) {
        const { grid, camera, groups } = scene(id, { yaw });
        const targets = findTargets(grid, camera, groups, createLabelState(groups.length));
        expect(targets).toHaveLength(groups.length);
        for (const t of targets) {
          if (t.hidden) continue;
          expect(grid.obj[t.row * grid.W + t.col], `${id} yaw ${yaw} group ${t.group}`).toBe(t.obj);
          expect(groups[t.group].objs).toContain(t.obj);
        }
      }
    }
  });

  it('marks a group hidden when none of its members show', () => {
    const { grid, camera, groups } = scene(HIDDEN_ROSE);
    const rose = groups.find((g) => g.id === 'rose');
    for (let i = 0; i < grid.W * grid.H; i++) if (rose.objs.includes(grid.obj[i])) grid.invZ[i] = 0;
    const targets = findTargets(grid, camera, groups, createLabelState(groups.length));
    expect(targets[rose.index].hidden).toBe(true);
    expect(targets.some((t) => !t.hidden)).toBe(true);
  });

  it('counts an anchor outside the grid as hidden', () => {
    const { grid, camera, groups } = scene('classic', { zoom: 0.15 });
    const targets = findTargets(grid, camera, groups, createLabelState(groups.length));
    const view = makeView(camera);
    for (const t of targets) {
      if (t.hidden) continue;
      const i = groups[t.group].objs.indexOf(t.obj);
      const p = projectToCell(groups[t.group].anchors[i], view, grid, camera.fov);
      expect(p).not.toBeNull();
      expect(p.col >= 0 && p.col < grid.W && p.row >= 0 && p.row < grid.H).toBe(true);
    }
    expect(targets.some((t) => t.hidden)).toBe(true);
  });

  it.each(['classic', 'mixed', 'garden', 'lily', 'cascade', 'biedermeier'])('keeps side and member while orbiting %s slowly', (id) => {
    const b = scene(id);
    const state = createLabelState(b.groups.length);
    const sides = b.groups.map(() => []), members = b.groups.map(() => []);
    for (let yaw = 0; yaw < Math.PI * 2; yaw += 0.02) {
      b.camera.yaw = yaw;
      render(b.cloud, b.camera, b.grid);
      for (const t of findTargets(b.grid, b.camera, b.groups, state)) {
        sides[t.group].push(t.side);
        members[t.group].push(t.obj);
      }
    }
    // A → B → A within `window` steps is flicker. A label changing side is
    // what a viewer notices most, so it must hold for 10 steps (11.5°). The
    // line end may hop between two flowers of the group as they trade
    // visibility, but not back within 4 steps (about 0.3 s at auto-rotate).
    const flickers = (seq, window) => {
      for (let i = 1; i < seq.length; i++) {
        if (seq[i] === seq[i - 1]) continue;
        for (let j = i + 1; j < Math.min(seq.length, i + window); j++) if (seq[j] === seq[i - 1]) return i;
      }
      return -1;
    };
    b.groups.forEach((g, k) => {
      expect(flickers(sides[k], 10), `${g.name} side`).toBe(-1);
      expect(flickers(members[k], 5), `${g.name} member`).toBe(-1);
    });
  });
});

const kindOf = (style) => style & 7;
const cellsOf = (overlay, test) => {
  const out = [];
  for (let r = 0; r < overlay.H; r++) {
    for (let c = 0; c < overlay.W; c++) {
      const i = r * overlay.W + c;
      if (overlay.ch[i] && test(overlay, i)) out.push({ c, r, i });
    }
  }
  return out;
};
const expectNoOverlap = (overlay, where) => {
  for (const side of ['left', 'right']) {
    const boxes = overlay.boxes.filter((b) => b.side === side).sort((a, b) => a.row - b.row);
    boxes.forEach((b, i) => {
      expect(b.row, where).toBeGreaterThanOrEqual(0);
      expect(b.row + 1, where).toBeLessThan(overlay.H);
      if (i) expect(b.row - boxes[i - 1].row, `${where} ${side}`).toBeGreaterThanOrEqual(3);
    });
  }
};

describe('layoutLabels in gutters', () => {
  const VIEWS = ['classic', 'garden', 'lily', 'cascade', 'biedermeier', 'mixed'].flatMap((id) => [0, 1, 2, 3, 4, 5].map((yaw) => [id, yaw]));

  it('never overlaps labels', () => {
    for (const [id, yaw] of VIEWS) {
      const { grid, camera, groups } = scene(id, { yaw });
      expectNoOverlap(layoutLabels(grid, camera, groups, createLabelState(groups.length)), `${id} yaw ${yaw}`);
    }
  });

  it('keeps label text in the gutters', () => {
    for (const [id, yaw] of VIEWS) {
      const { grid, camera, groups } = scene(id, { yaw });
      const overlay = layoutLabels(grid, camera, groups, createLabelState(groups.length));
      for (const { c } of cellsOf(overlay, (o, i) => [LABEL_STYLE.name, LABEL_STYLE.meaning].includes(kindOf(o.style[i])))) {
        expect(c < GUTTER || c >= grid.W - GUTTER, `${id} yaw ${yaw} col ${c}`).toBe(true);
      }
    }
  });

  it('joins each visible label to its target', () => {
    for (const [id, yaw] of VIEWS) {
      const { grid, camera, groups } = scene(id, { yaw });
      const targets = findTargets(grid, camera, groups, createLabelState(groups.length));
      const overlay = layoutLabels(grid, camera, groups, createLabelState(groups.length));
      const isLine = (c, r, g) => {
        const i = r * grid.W + c;
        return c >= 0 && r >= 0 && c < grid.W && r < grid.H && kindOf(overlay.style[i]) === LABEL_STYLE.line && overlay.group[i] === g;
      };
      for (const box of overlay.boxes) {
        const t = targets[box.group];
        if (t.hidden || t.col < GUTTER || t.col >= grid.W - GUTTER) continue;
        const near = [-1, 0, 1].some((dr) => [-1, 0, 1].some((dc) => isLine(t.col + dc, t.row + dr, box.group)));
        expect(near, `${id} yaw ${yaw} ${groups[box.group].name} at target`).toBe(true);
        const edge = box.side === 'left' ? GUTTER - 1 : grid.W - GUTTER;
        expect(isLine(edge, box.row, box.group), `${id} yaw ${yaw} ${groups[box.group].name} at gutter`).toBe(true);
      }
    }
  });

  it('draws hidden labels dim and without a line', () => {
    const { grid, camera, groups } = scene(HIDDEN_ROSE);
    const rose = groups.find((g) => g.id === 'rose');
    for (let i = 0; i < grid.W * grid.H; i++) if (rose.objs.includes(grid.obj[i])) grid.invZ[i] = 0;
    const overlay = layoutLabels(grid, camera, groups, createLabelState(groups.length));
    const mine = cellsOf(overlay, (o, i) => o.group[i] === rose.index);
    expect(mine.length).toBeGreaterThan(0);
    for (const { i } of mine) {
      expect(overlay.style[i] & DIM).toBeTruthy();
      expect(kindOf(overlay.style[i])).not.toBe(LABEL_STYLE.line);
    }
  });

  it('moves overflow to the other side and drops what cannot fit', () => {
    const { grid, camera, groups } = scene('mixed', { H: 20 });
    const overlay = layoutLabels(grid, camera, groups, createLabelState(groups.length));
    expectNoOverlap(overlay, 'mixed 140×20');
    expect(overlay.boxes.length).toBeLessThanOrEqual(2 * Math.floor((20 + 1) / 3));
  });

  it('finds the group under a label', () => {
    const { grid, camera, groups } = scene('classic');
    const overlay = layoutLabels(grid, camera, groups, createLabelState(groups.length));
    const box = overlay.boxes[0];
    expect(overlayHit(overlay, box.col, box.row)).toBe(box.group);
    const empty = cellsOf({ ...overlay, ch: overlay.ch.map((v) => (v ? 0 : 1)) }, () => true)[0];
    expect(overlayHit(overlay, empty.c, empty.r)).toBe(-1);
  });
});

describe('layoutLabels with markers', () => {
  const PHONE = { W: 64, H: 60 };

  it('picks markers on narrow grids', () => {
    const { grid, camera, groups } = scene('classic', PHONE);
    const overlay = layoutLabels(grid, camera, groups, createLabelState(groups.length));
    expect(cellsOf(overlay, (o, i) => kindOf(o.style[i]) === LABEL_STYLE.name)).toHaveLength(0);
    expect(cellsOf(overlay, (o, i) => kindOf(o.style[i]) === LABEL_STYLE.marker).length).toBeGreaterThan(0);
    expect(overlay.boxes).toHaveLength(0);
  });

  it('numbers groups in entry order at their targets', () => {
    for (const id of ['classic', 'mixed']) {
      const { grid, camera, groups } = scene(id, PHONE);
      const targets = findTargets(grid, camera, groups, createLabelState(groups.length));
      const overlay = layoutLabels(grid, camera, groups, createLabelState(groups.length));
      for (const t of targets) {
        if (t.hidden) continue;
        const label = String(t.group + 1);
        // At the target, or shifted right where an earlier marker was in the way.
        const at = (c) => [...label].every((d, j) => overlay.ch[t.row * grid.W + c + j] === d.charCodeAt(0)
          && overlay.group[t.row * grid.W + c + j] === t.group);
        const found = [0, 1, 2, 3].some((dx) => at(t.col + dx) || at(t.col - label.length + 1 - dx));
        expect(found, `${id} marker ${label}`).toBe(true);
      }
    }
  });

  it('leaves hidden groups unmarked', () => {
    const { grid, camera, groups } = scene(HIDDEN_ROSE, PHONE);
    const rose = groups.find((g) => g.id === 'rose');
    for (let i = 0; i < grid.W * grid.H; i++) if (rose.objs.includes(grid.obj[i])) grid.invZ[i] = 0;
    const overlay = layoutLabels(grid, camera, groups, createLabelState(groups.length));
    expect(cellsOf(overlay, (o, i) => o.group[i] === rose.index)).toHaveLength(0);
    expect(cellsOf(overlay, (o, i) => kindOf(o.style[i]) === LABEL_STYLE.marker).length).toBeGreaterThan(0);
  });
});

describe('labels in text', () => {
  it('renders the classic bouquet with labels', () => {
    const { grid, camera, groups } = scene('classic', { yaw: 0.6, pitch: 0.42 });
    const overlay = layoutLabels(grid, camera, groups, createLabelState(groups.length));
    expect(`\n${toText(grid, RAMPS.classic, { overlay })}\n`).toMatchSnapshot();
  });
});
