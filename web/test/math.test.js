import { describe, expect, it } from 'vitest';
import {
  DEG, PITCH_LIMIT, clampCamera, createCamera, frameDistance, makeView, projectToCell, unprojectCell,
} from '../src/engine/math.js';

const grid = (W = 120, H = 60, cellAspect = 0.5) => ({ W, H, cellAspect });

describe('projection', () => {
  it('puts the camera target at the grid centre', () => {
    const cam = createCamera({ target: [1, 2, 3], yaw: 0.7, pitch: 0.3, distance: 5 });
    const p = projectToCell([1, 2, 3], makeView(cam), grid(), cam.fov);
    // The view matrix is Float32 for speed, so allow ~1e-4 of a cell.
    expect(p.col).toBeCloseTo(60, 4);
    expect(p.row).toBeCloseTo(30, 4);
    expect(p.z).toBeCloseTo(5, 4);
  });

  it('keeps world squares square in pixels for any cell aspect', () => {
    for (const cellAspect of [0.5, 0.6, 1]) {
      const g = grid(120, 60, cellAspect);
      const cam = createCamera({ distance: 5 });
      const view = makeView(cam);
      const right = projectToCell([0.5, 0, 0], view, g, cam.fov);
      const up = projectToCell([0, 0.5, 0], view, g, cam.fov);
      const dxPixels = (right.col - 60) * cellAspect; // in units of cell height
      const dyPixels = 30 - up.row;
      expect(dxPixels).toBeCloseTo(dyPixels, 6);
    }
  });

  it('maps the vertical field of view onto the full grid height', () => {
    const cam = createCamera({ distance: 4, fov: 40 * DEG });
    const edge = Math.tan(20 * DEG) * 4;
    const p = projectToCell([0, edge, 0], makeView(cam), grid(), cam.fov);
    expect(p.row).toBeCloseTo(0, 6);
  });

  it('unprojectCell inverts projectToCell', () => {
    const cam = createCamera({ target: [0.2, -0.4, 0.1], yaw: 1.1, pitch: -0.3, distance: 4 });
    const view = makeView(cam);
    const g = grid(90, 50, 0.55);
    for (const p of [[0.3, 0.2, -0.5], [-1, 0.5, 0.4], [0, -1, 0]]) {
      const c = projectToCell(p, view, g, cam.fov);
      const back = unprojectCell(c.col, c.row, 1 / c.z, view, g, cam.fov);
      for (let a = 0; a < 3; a++) expect(back[a]).toBeCloseTo(p[a], 4);
    }
  });

  it('rejects points behind the eye', () => {
    const cam = createCamera({ distance: 2 });
    expect(projectToCell([0, 0, 5], makeView(cam), grid(), cam.fov)).toBeNull();
  });

  it('orbits: positive yaw moves the eye toward +x', () => {
    const { eye } = makeView(createCamera({ yaw: 90 * DEG, distance: 3 }));
    expect(eye[0]).toBeCloseTo(3, 6);
    expect(eye[2]).toBeCloseTo(0, 6);
  });
});

describe('camera limits', () => {
  it('clamps pitch so the view never flips over the pole', () => {
    expect(createCamera({ pitch: 3 }).pitch).toBe(PITCH_LIMIT);
    const cam = createCamera();
    cam.pitch = -3;
    cam.distance = 1000;
    clampCamera(cam, 1, 10);
    expect(cam.pitch).toBe(-PITCH_LIMIT);
    expect(cam.distance).toBe(10);
  });

  it('frameDistance keeps a box inside the grid from every angle', () => {
    const bounds = { center: [0, 0, 0], size: [1, 3, 1] };
    const g = grid(64, 48, 0.55);
    const cam = createCamera({ fov: 40 * DEG });
    cam.distance = frameDistance(bounds, cam.fov, (g.W * g.cellAspect) / g.H);
    for (let yaw = 0; yaw < 360; yaw += 30) {
      for (const pitch of [-0.5, 0, 0.5]) {
        cam.yaw = yaw * DEG;
        cam.pitch = pitch;
        const view = makeView(cam);
        for (const x of [-0.5, 0.5]) for (const y of [-1.5, 1.5]) for (const z of [-0.5, 0.5]) {
          const p = projectToCell([x, y, z], view, g, cam.fov);
          expect(p.col).toBeGreaterThanOrEqual(0);
          expect(p.col).toBeLessThanOrEqual(g.W);
          expect(p.row).toBeGreaterThanOrEqual(0);
          expect(p.row).toBeLessThanOrEqual(g.H);
        }
      }
    }
  });
});
