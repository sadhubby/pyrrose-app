// Browser view for the ASCII engine: fits a character grid to a <canvas>,
// draws coloured runs, and turns pointer/touch/wheel input into an orbit.
import { clampCamera, frameDistance, makeView, unprojectCell } from '../engine/math.js';
import { requiredDetail } from '../engine/detail.js';
import { buildPaletteCss, charAt, createGrid, hitTest, RAMPS, render } from '../engine/raster.js';
import { toText } from '../engine/export.js';

export const FONT_FAMILY = 'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';
export const BACKGROUND = '#14110f';

const ORBIT_SPEED = 0.008; // radians per CSS pixel dragged
const INERTIA_DAMPING = 5; // 1/s: a flick coasts for roughly 1/5 s worth of its speed
const MAX_SPIN = 6; // rad/s cap on flick speed
const FLICK_WINDOW_MS = 80; // a pause longer than this before release means "no flick"
const IDLE_MS = 2500;
const AUTO_ROTATE = 0.25; // radians per second

/**
 * @param {HTMLCanvasElement} canvas
 * @param {object} o
 * @param {import('../engine/sample.js').Cloud} o.cloud
 * @param {Array<number[] | null>} o.palette
 * @param {import('../engine/math.js').Camera} o.camera
 * @param {ReturnType<import('../engine/sample.js').computeBounds>} o.bounds everything; sets the zoom-out limit
 * @param {ReturnType<import('../engine/sample.js').computeBounds>} [o.focus] what to frame initially (defaults to bounds)
 * @param {string} [o.ramp]
 * @param {(hit: ReturnType<typeof hitTest>) => void} [o.onHover]
 * @param {(stats: object) => void} [o.onStats]
 * @param {boolean} [o.still] never auto-rotate (reproducible screenshots)
 * @param {import('../engine/raster.js').RenderOptions & { cool?: boolean }} [o.renderOptions]
 * @param {(level: number) => object} [o.detailSource] rebuilds the scene at a detail level
 * @param {number} [o.detail] detail level the initial scene was built at (default 1)
 * @param {number} [o.detailBias] multiplies the detail zoom asks for (default 1)
 */
export function createAsciiView(canvas, o) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { alpha: false }));
  const camera = o.camera;
  let cloud = o.cloud;
  let bounds = o.bounds;
  let focus = o.focus ?? o.bounds;
  let palette = o.palette;
  let ramp = o.ramp ?? RAMPS.classic;
  let renderOptions = o.renderOptions ?? {};
  let paletteCss = buildPaletteCss(palette, { cool: renderOptions.cool !== false });
  let detailSource = o.detailSource ?? null;
  let detailBias = o.detailBias ?? 1;
  let level = o.detail ?? 1;
  let pendingLevel = 0;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let grid = createGrid(1, 1);
  let cellW = 8, cellH = 16, fontSize = 14, originX = 0, originY = 0, cssW = 1, cssH = 1;
  let minDistance = 1, maxDistance = 30;

  let dirty = true;
  let velYaw = 0, velPitch = 0; // rad/s
  let lastInput = performance.now();
  let lastMove = 0;
  let lastFrame = performance.now();
  const stats = { renderMs: 0, drawMs: 0, fps: 60, cols: 0, rows: 0, points: 0, detail: level };

  // ---- layout -------------------------------------------------------------

  function fit() {
    const rect = canvas.getBoundingClientRect();
    cssW = Math.max(1, rect.width);
    cssH = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // About 140 columns on wide screens, 64 on phones; never below 9 px.
    const targetCols = cssW >= 700 ? 140 : 64;
    ctx.font = `100px ${FONT_FAMILY}`;
    const advance = ctx.measureText('M').width / 100; // glyph width per px of font size
    fontSize = Math.max(9, Math.min(22, cssW / (targetCols * advance)));
    ctx.font = `${fontSize}px ${FONT_FAMILY}`;
    cellW = ctx.measureText('M').width;
    cellH = fontSize;

    const cols = Math.max(8, Math.floor(cssW / cellW));
    const rows = Math.max(8, Math.floor(cssH / cellH));
    grid = createGrid(cols, rows, cellW / cellH);
    originX = (cssW - cols * cellW) / 2;
    originY = (cssH - rows * cellH) / 2;
    stats.cols = cols;
    stats.rows = rows;
    reframe(false);
    dirty = true;
  }

  /** Sets zoom limits from the bounds; optionally snaps the camera to the focus. */
  function reframe(snap) {
    const aspect = (grid.W * cellW) / (grid.H * cellH);
    const focusD = frameDistance(focus, camera.fov, aspect);
    minDistance = focusD * 0.3;
    maxDistance = frameDistance(bounds, camera.fov, aspect) * 1.5;
    if (snap) {
      camera.target = [...focus.center];
      camera.distance = focusD;
    }
    clampCamera(camera, minDistance, maxDistance);
  }

  // ---- drawing ------------------------------------------------------------

  function draw() {
    const t0 = performance.now();
    render(cloud, camera, grid, renderOptions);
    const t1 = performance.now();

    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.font = `${fontSize}px ${FONT_FAMILY}`;
    ctx.textBaseline = 'top';
    const { W, H, invZ, key } = grid;
    let style = -1;
    for (let r = 0; r < H; r++) {
      const y = originY + r * cellH;
      let c = 0;
      while (c < W) {
        const i = r * W + c;
        if (invZ[i] === 0) { c++; continue; }
        const k = key[i];
        let run = '';
        const start = c;
        while (c < W && invZ[r * W + c] !== 0 && key[r * W + c] === k) {
          run += charAt(grid, r * W + c, ramp);
          c++;
        }
        if (k !== style) {
          ctx.fillStyle = paletteCss[k];
          style = k;
        }
        ctx.fillText(run, originX + start * cellW, y);
      }
    }
    const t2 = performance.now();
    const a = 0.1;
    stats.renderMs += (t1 - t0 - stats.renderMs) * a;
    stats.drawMs += (t2 - t1 - stats.drawMs) * a;
    stats.points = cloud.n;
    stats.detail = level;
    checkDetail();
  }

  // ---- detail follows zoom --------------------------------------------------

  const idle = (fn) => (window.requestIdleCallback
    ? window.requestIdleCallback(fn, { timeout: 120 })
    : setTimeout(fn, 16));

  /** Schedules a rebuild when the zoom needs a different sampling density. */
  function checkDetail() {
    if (!detailSource || pendingLevel) return;
    const radius = Math.max(...focus.size) / 2;
    const want = requiredDetail({
      camera, grid, radius, bias: detailBias,
      basePoints: cloud.n / (level * level),
    });
    if (want === level) return;
    pendingLevel = want;
    idle(() => {
      const target = pendingLevel;
      const next = detailSource?.(target);
      pendingLevel = 0;
      if (!next) return;
      level = target;
      applyScene(next, false);
    });
  }

  function applyScene(next, reset) {
    cloud = next.cloud;
    bounds = next.bounds;
    focus = next.focus ?? next.bounds;
    palette = next.palette;
    paletteCss = buildPaletteCss(palette, { cool: renderOptions.cool !== false });
    reframe(reset);
    dirty = true;
  }

  // ---- animation loop ---------------------------------------------------------

  let raf = 0;
  function tick(now) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    stats.fps += (1 / Math.max(dt, 1e-3) - stats.fps) * 0.1;

    const still = reducedMotion.matches || o.still;
    if (pointers.size === 0 && !still) {
      if (Math.abs(velYaw) > 0.01 || Math.abs(velPitch) > 0.01) {
        camera.yaw += velYaw * dt;
        camera.pitch += velPitch * dt;
        const decay = Math.exp(-INERTIA_DAMPING * dt);
        velYaw *= decay;
        velPitch *= decay;
        clampCamera(camera, minDistance, maxDistance);
        dirty = true;
      } else if (now - lastInput > IDLE_MS) {
        camera.yaw += AUTO_ROTATE * dt;
        dirty = true;
      }
    }
    if (dirty) {
      dirty = false;
      draw();
      o.onStats?.(stats);
    }
  }

  // ---- input --------------------------------------------------------------------

  /** @type {Map<number, { x: number, y: number }>} */
  const pointers = new Map();
  let pinchStart = 0, pinchDistance = 0;

  const cellAt = (e) => {
    const rect = canvas.getBoundingClientRect();
    return [(e.clientX - rect.left - originX) / cellW, (e.clientY - rect.top - originY) / cellH];
  };
  const pinchSpan = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  function onDown(e) {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    velYaw = velPitch = 0;
    lastInput = performance.now();
    if (pointers.size === 2) {
      pinchStart = pinchSpan();
      pinchDistance = camera.distance;
    }
    if (e.pointerType !== 'mouse') o.onHover?.(hitTest(grid, ...cellAt(e)));
  }

  function onMove(e) {
    const p = pointers.get(e.pointerId);
    if (!p) {
      o.onHover?.(hitTest(grid, ...cellAt(e)));
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    const now = performance.now();
    lastInput = now;
    if (pointers.size === 1) {
      const dYaw = -dx * ORBIT_SPEED, dPitch = dy * ORBIT_SPEED;
      camera.yaw += dYaw;
      camera.pitch += dPitch;
      // Smoothed angular velocity for the flick on release.
      const dt = Math.max(8, now - (lastMove || now - 16)) / 1000;
      const k = 0.4;
      velYaw = clampSpin(velYaw + (dYaw / dt - velYaw) * k);
      velPitch = clampSpin(velPitch + (dPitch / dt - velPitch) * k);
      lastMove = now;
    } else if (pointers.size === 2 && pinchStart > 0) {
      const [a, b] = [...pointers.values()];
      zoomAt(pinchDistance * (pinchStart / Math.max(1, pinchSpan())), (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
    clampCamera(camera, minDistance, maxDistance);
    dirty = true;
  }

  function onUp(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchStart = 0;
    const now = performance.now();
    lastInput = now;
    if (reducedMotion.matches || now - lastMove > FLICK_WINDOW_MS || pointers.size > 0) {
      velYaw = velPitch = 0;
    }
    lastMove = 0;
  }

  /**
   * Changes the camera distance, keeping what is under (clientX, clientY)
   * roughly in place: zooming in slides the orbit target toward the surface
   * under the pointer, zooming out eases it back toward the framed centre.
   */
  function zoomAt(newDistance, clientX, clientY) {
    const old = camera.distance;
    camera.distance = newDistance;
    clampCamera(camera, minDistance, maxDistance);
    const frac = 1 - camera.distance / old; // > 0 zooming in
    const [col, row] = cellAt({ clientX, clientY });
    const ci = Math.floor(row) * grid.W + Math.floor(col);
    const t = camera.target;
    if (frac > 0 && col >= 0 && row >= 0 && col < grid.W && row < grid.H && grid.invZ[ci] > 0) {
      const p = unprojectCell(col, row, grid.invZ[ci], makeView({ ...camera, distance: old }), grid, camera.fov);
      for (let a = 0; a < 3; a++) t[a] += (p[a] - t[a]) * frac;
    } else if (frac < 0) {
      const k = Math.min(1, -frac * 2);
      for (let a = 0; a < 3; a++) t[a] += (focus.center[a] - t[a]) * k;
    }
    lastInput = performance.now();
    dirty = true;
  }

  function onWheel(e) {
    e.preventDefault();
    zoomAt(camera.distance * Math.exp(e.deltaY * 0.001), e.clientX, e.clientY);
  }

  const clampSpin = (v) => Math.max(-MAX_SPIN, Math.min(MAX_SPIN, v));

  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', (e) => { if (!pointers.has(e.pointerId)) o.onHover?.(null); });
  canvas.addEventListener('wheel', onWheel, { passive: false });

  const resizeObserver = new ResizeObserver(fit);
  resizeObserver.observe(canvas);
  fit();
  reframe(true);
  raf = requestAnimationFrame(tick);

  return {
    camera,
    stats,
    get grid() { return grid; },
    /** Cell geometry in CSS pixels relative to the canvas (for overlays). */
    get layout() { return { cellW, cellH, originX, originY }; },
    /**
     * Swaps the drawn scene; `reset` re-frames the camera on its focus.
     * `detail` is the level it was built at; `source` replaces the rebuild hook.
     */
    setScene(next, { reset = false, detail = level, source = detailSource } = {}) {
      level = detail;
      detailSource = source;
      pendingLevel = 0;
      applyScene(next, reset);
    },
    /** Overrides engine render options (lighting, glyphs, cavity, cool shadows…). */
    setRenderOptions(next) {
      renderOptions = { ...renderOptions, ...next };
      paletteCss = buildPaletteCss(palette, { cool: renderOptions.cool !== false });
      dirty = true;
    },
    /** Scales the detail zoom asks for (1 = default). */
    setDetailBias(bias) {
      detailBias = bias;
      dirty = true;
    },
    setRamp(next) {
      ramp = next;
      dirty = true;
    },
    /** Re-renders on the next frame (e.g. after changing the camera). */
    invalidate() { dirty = true; },
    toText: () => toText(grid, ramp),
    destroy() {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
    },
  };
}
