import { describe, expect, it } from 'vitest';
import { createCamera, frameDistance } from '../src/engine/math.js';
import { createCloud, sphere, surface } from '../src/engine/sample.js';
import {
  RAMPS, buildDimCss, buildPaletteCss, createGrid, hexToRgb, hitTest, rampChar, render, SHADES,
} from '../src/engine/raster.js';
import { steps } from '../src/flowers/parts.js';
import { requiredDetail } from '../src/engine/detail.js';
import { toText } from '../src/engine/export.js';

/** Square plane facing +z (toward a camera at yaw 0), centred at (0, 0, z). */
function plane(cloud, size, z, tag, facing = 1) {
  surface(cloud, (u, v) => {
    // Swap the lattice order to flip the computed normal for facing = -1.
    const [a, b] = facing > 0 ? [v, u] : [u, v];
    return [(a - 0.5) * size, (b - 0.5) * size, z];
  }, 80, 80, tag);
}

describe('render', () => {
  it('draws the nearer surface where two overlap (z-buffer) and tags it', () => {
    const cloud = createCloud();
    plane(cloud, 2, -1, { pal: 2, part: 2, obj: 2 }); // far, larger
    plane(cloud, 1, 0, { pal: 1, part: 1, obj: 1 });  // near, smaller
    const grid = createGrid(80, 40);
    render(cloud, createCamera({ distance: 5 }), grid);

    expect(hitTest(grid, 40, 20)).toEqual({ obj: 1, part: 1, pal: 1 });
    // Far plane shows around the near one (it spans rows ~11–29, the near one ~15–25).
    expect(hitTest(grid, 40, 12)?.obj).toBe(2);
    // Nothing outside both.
    expect(hitTest(grid, 1, 1)).toBeNull();
    expect(hitTest(grid, -1, 5)).toBeNull();
  });

  it('lights a sheet whichever face points at the eye (two-sided)', () => {
    const lit = (facing) => {
      const cloud = createCloud();
      plane(cloud, 1, 0, { pal: 1, part: 1, obj: 0 }, facing);
      const grid = createGrid(40, 20);
      render(cloud, createCamera({ distance: 4 }), grid);
      return grid.lum[10 * 40 + 20];
    };
    expect(lit(1)).toBeGreaterThan(0.5);
    expect(lit(-1)).toBeCloseTo(lit(1), 5);
  });

  it('leaves no holes, see-through cells or stray edge characters inside a sphere sampled at the required detail', () => {
    const grid = createGrid(120, 60, 0.5);
    const cam = createCamera({ fov: 40 * 0.0174533 });
    cam.distance = frameDistance({ size: [2, 2, 2] }, cam.fov, 1) * 0.92;
    const detail = requiredDetail({ camera: cam, grid, radius: 1 });

    // Front hemisphere (z ≥ 0, facing the camera at yaw 0) is pal 1, back is pal 2.
    const cloud = createCloud();
    sphere(cloud, [0, 0, 0], 1, steps(Math.PI, detail), { pal: 1, part: 1, obj: 0 });
    for (let i = 0; i < cloud.n; i++) if (cloud.pos[i * 3 + 2] < 0) cloud.pal[i] = 2;
    render(cloud, cam, grid);

    let inside = 0;
    for (let r = 0; r < grid.H; r++) {
      for (let c = 0; c < grid.W; c++) {
        const dx = (c + 0.5 - grid.W / 2) * grid.cellAspect;
        const dy = r + 0.5 - grid.H / 2;
        if (Math.hypot(dx, dy) > grid.H * 0.38) continue;
        const hit = hitTest(grid, c, r);
        expect(hit, `cell ${c},${r}`).not.toBeNull();
        expect(hit.pal, `cell ${c},${r}`).toBe(1);
        expect(grid.glyph[r * grid.W + c], `cell ${c},${r} glyph`).toBe(0);
        inside++;
      }
    }
    expect(inside).toBeGreaterThan(1500);
  });

  it('draws shape characters along a silhouette', () => {
    const cloud = createCloud();
    const n = steps(Math.PI, 3);
    sphere(cloud, [0, 0, 0], 1, n, { pal: 1, part: 1, obj: 0 });
    const grid = createGrid(120, 60, 0.5);
    const cam = createCamera({ distance: 3.4 });
    render(cloud, cam, grid);
    const glyphs = new Set();
    for (let i = 0; i < grid.W * grid.H; i++) if (grid.glyph[i]) glyphs.add(String.fromCharCode(grid.glyph[i]));
    // A circle's outline needs rising and falling diagonals and flat tops/bottoms.
    for (const ch of ['/', '\\']) expect(glyphs.has(ch), `has ${ch}`).toBe(true);
    expect(glyphs.has('_') || glyphs.has('"')).toBe(true);
  });

  it('keys colour as palette × shade', () => {
    const cloud = createCloud();
    plane(cloud, 1, 0, { pal: 3, part: 1, obj: 0 });
    const grid = createGrid(40, 20);
    render(cloud, createCamera({ distance: 4 }), grid);
    const i = 10 * 40 + 20;
    expect(Math.floor(grid.key[i] / SHADES)).toBe(3);
    expect(grid.key[i] % SHADES).toBe(Math.min(SHADES - 1, Math.floor(grid.lum[i] * SHADES)));
  });
});

describe('ramps and palette', () => {
  it('maps darkest and brightest to the ramp ends', () => {
    for (const ramp of Object.values(RAMPS)) {
      expect(rampChar(0, ramp)).toBe(ramp[0]);
      expect(rampChar(1, ramp)).toBe(ramp[ramp.length - 1]);
      expect(rampChar(0.999, ramp)).toBe(ramp[ramp.length - 1]);
    }
  });

  it('builds one CSS colour per key, brightest at the base colour', () => {
    const css = buildPaletteCss([null, hexToRgb('#ff8000')], { cool: false });
    expect(css).toHaveLength(2 * SHADES);
    expect(css[SHADES + SHADES - 1]).toBe('rgb(255,128,0)');
    expect(css[SHADES]).toBe('rgb(64,32,0)');
  });

  it('tints shadows cool but leaves the brightest shade alone', () => {
    const css = buildPaletteCss([null, [200, 200, 200]]);
    expect(css[SHADES + SHADES - 1]).toBe('rgb(200,200,200)');
    const [r, g, b] = css[SHADES].match(/\d+/g).map(Number);
    expect(b).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(r);
  });
});

describe('partial reveal', () => {
  // obj 1: an upright strip from y = -1 to 1 at x = -0.8; obj 2: a sphere of radius 0.5 at x = 0.8.
  function scene() {
    const cloud = createCloud();
    surface(cloud, (u, v) => [-0.8 + (u - 0.5) * 0.4, (v - 0.5) * 2, 0], 40, 120, { pal: 1, part: 1, obj: 1 });
    sphere(cloud, [0.8, 0, 0], 0.5, 60, { pal: 2, part: 2, obj: 2 });
    return cloud;
  }
  const camera = () => createCamera({ distance: 5 });
  function draw(reveal) {
    const grid = createGrid(80, 40);
    render(scene(), camera(), grid, reveal ? { reveal } : {});
    return grid;
  }
  /** Reveal arrays for ids 0..2: every object on the +y axis, whole. */
  function reveal() {
    const r = { mode: new Uint8Array(3), vec: new Float32Array(9), limit: new Float32Array(3).fill(Infinity) };
    for (const o of [1, 2]) { r.mode[o] = 1; r.vec[o * 3 + 1] = 1; }
    return r;
  }
  /** Rows holding a drawn cell of object o. */
  const rowsOf = (grid, o) => {
    const rows = [];
    for (let i = 0; i < grid.W * grid.H; i++) if (grid.invZ[i] > 0 && grid.obj[i] === o) rows.push(Math.floor(i / grid.W));
    return rows;
  };
  const cellsOf = (grid, o) => rowsOf(grid, o).length;

  it('draws the same grid as no reveal when every limit is Infinity', () => {
    const plain = draw(null), revealed = draw(reveal());
    expect(Array.from(revealed.invZ)).toEqual(Array.from(plain.invZ));
    expect(toText(revealed, RAMPS.classic)).toBe(toText(plain, RAMPS.classic));
  });

  it('hides an object whose limit is -Infinity', () => {
    const r = reveal();
    r.limit[2] = -Infinity;
    const grid = draw(r), plain = draw(null);
    expect(cellsOf(plain, 2)).toBeGreaterThan(0);
    expect(cellsOf(grid, 2)).toBe(0);
    expect(cellsOf(grid, 1)).toBe(cellsOf(plain, 1));
  });

  it('draws an axis object only up to its limit', () => {
    const r = reveal();
    r.limit[1] = 0; // the strip's lower half
    const grid = draw(r), plain = draw(null);
    const half = rowsOf(grid, 1), whole = rowsOf(plain, 1);
    expect(Math.max(...half)).toBe(Math.max(...whole)); // same bottom
    expect(Math.min(...half)).toBeGreaterThanOrEqual(grid.H / 2 - 1); // top near the middle
    expect(Math.min(...whole)).toBeLessThan(grid.H / 2 - 5);
  });

  it('draws a radial object only within its radius', () => {
    const r = reveal();
    r.mode[2] = 2;
    r.vec.set([0.8, 0, 0], 6);
    r.limit[2] = 0;
    expect(cellsOf(draw(r), 2)).toBe(0);
    r.limit[2] = 0.5 + 1e-6;
    expect(cellsOf(draw(r), 2)).toBe(cellsOf(draw(null), 2));
  });

  it('leaves mode-0 objects alone', () => {
    const r = reveal();
    r.mode[1] = 0;
    r.limit[1] = -Infinity;
    expect(cellsOf(draw(r), 1)).toBe(cellsOf(draw(null), 1));
  });
});

describe('cream paper', () => {
  const PAL = [null, [200, 40, 60], [242, 240, 234]];
  const rgbOf = (css) => css.match(/\d+/g).map(Number);
  const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  it('leaves the night palette exactly as before', () => {
    expect(buildPaletteCss(PAL, { paper: 'night' })).toEqual(buildPaletteCss(PAL));
    expect(buildDimCss('night')).toEqual(buildDimCss());
  });
  it('fades cream shadows toward the paper', () => {
    const css = buildPaletteCss(PAL, { paper: 'cream' });
    const cream = hexToRgb('#f2ead9');
    expect(dist(rgbOf(css[1 * SHADES]), cream)).toBeLessThan(dist(rgbOf(css[1 * SHADES + SHADES - 1]), cream));
  });
  it('dims toward the paper on cream', () => {
    const dim = buildDimCss('cream');
    const cream = hexToRgb('#f2ead9');
    expect(dist(rgbOf(dim[0]), cream)).toBeLessThan(dist(rgbOf(dim[SHADES - 1]), cream));
  });
});
