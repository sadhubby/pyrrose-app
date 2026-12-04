import { describe, expect, it } from 'vitest';
import flowerCatalog from '../src/catalog/flowers.json';
import extrasCatalog from '../src/catalog/extras.json';
import { buildBouquet } from '../src/bouquet/build.js';
import { groupObjects } from '../src/bouquet/groups.js';
import { validateBouquet } from '../src/bouquet/schema.js';
import { createCamera, frameDistance, makeView, projectToCell } from '../src/engine/math.js';
import { createGrid, render } from '../src/engine/raster.js';
import { createLabelState, findTargets } from '../src/engine/labels.js';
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
  camera.distance = frameDistance(b.bounds, camera.fov, (W * 0.5) / H) * zoom;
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

  it('keeps side and member while orbiting slowly', () => {
    const b = scene('classic');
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
    // No A → B → A within 10 steps: that would be flicker.
    const flickers = (seq) => {
      for (let i = 1; i < seq.length; i++) {
        if (seq[i] === seq[i - 1]) continue;
        for (let j = i + 1; j < Math.min(seq.length, i + 10); j++) if (seq[j] === seq[i - 1]) return i;
      }
      return -1;
    };
    b.groups.forEach((g, k) => {
      expect(flickers(sides[k]), `${g.name} side`).toBe(-1);
      expect(flickers(members[k]), `${g.name} member`).toBe(-1);
    });
  });
});
