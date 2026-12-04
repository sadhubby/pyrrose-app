# ASCII engine

Status: In progress (Phase A complete)
Last updated: 2026-12-04

## Overview

`web/src/engine/` turns parametric flowers into live, coloured ASCII art. Each
flower is sampled once into a point cloud with normals. Every frame, the
points are projected into a character grid with a depth buffer, shaded, and
drawn as coloured runs of characters. The engine has no DOM and no
dependencies, so the same code runs in the browser (the lab, creator and
viewer), in Node (tests, bench) and in Deno (the Phase E edge function, which
renders the email snapshot).

## Technical specs

### Coordinates and camera

- y is up. A flower's bloom sits around y ∈ [0, 0.6]; its stem runs down to
  y = −3.
- The camera orbits `target` with `yaw` (around +y; positive turns the eye
  toward +x), `pitch` (positive looks down; clamped to ±80°), `distance` and
  vertical `fov`.
- `makeView` returns a Float32 3×3 matrix whose rows are right, up and forward.
  View z is positive in front of the eye, and points nearer than `NEAR`
  (0.05) are dropped.

### Projection

```
s   = H / (2 · tan(fov/2) · cellAspect)
col = W/2 + (x'/z') · s
row = H/2 − (y'/z') · s · cellAspect
```

`cellAspect` is the character width ÷ height. The browser measures it from
the font (≈0.6); Node uses 0.5. The vertical fov always spans the grid height,
and world squares stay square in pixels.

### Point cloud (`sample.js`)

The cloud is stored as struct-of-arrays and grows as points are added:

| Field | Meaning |
| :- | :- |
| `pos`, `nrm` | position and unit normal (Float32 ×3) |
| `pal` | palette index: which colour the point gets |
| `part` | meaning of the point: `PART` = petal 1, center 2, sepal 3, stem 4, leaf 5 |
| `obj` | which object the point belongs to (a flower in a bouquet) |

Generators:

- `surface(fn(u,v))` takes its normals from finite differences of ∂u × ∂v.
  Where the surface pinches to a point (a petal tip), the normal is borrowed
  from just inside.
- `tube(curve(t), radius)` builds stems.
- `sphere` builds hips and test shapes.
- `appendCloud(dst, src, { xf, palOffset, obj })` places copies of a flower
  into a bouquet.

### Grid contract (`raster.js`)

- `invZ` = 1/depth of the nearest point, and **0 means the cell is empty**.
  Everything else in a cell is only meaningful where `invZ > 0`.
- `pal`, `part` and `obj` are copied from the point that won the cell.
  `hitTest` and the future leader lines rely on this.
- The colour key is `pal · SHADES + shade`, so every palette index owns a
  block of shades. A bouquet has to give each flower its own `pal` range,
  through `appendCloud`'s `palOffset`.
- Characters and colours are chosen when drawing or exporting, never stored.

Render order and why each step exists:

1. **z-test:** the nearest point wins its cell.
2. **Shading:**
   - two-sided, because petals are single sheets
   - wrap lighting, so cups fade instead of dropping to ambient
   - a camera-relative light, so the bouquet reads well from any orbit angle
3. **Hole fill:** point sampling leaves pinholes where back surfaces show
   through. Filling them is cheaper than sampling more densely.
4. **Ink edges:** darkening cells just behind a nearer surface outlines
   overlapping petals, which flat shading loses.

`toText` and `toHtml` (`export.js`) are the email's plain-text and HTML
parts. `toText` is also what the snapshot tests compare.

### Browser view (`web/src/ui/asciiCanvas.js`)

- It redraws only when something changed (input, coasting, auto-rotate or a
  new scene), to save battery on phones.
- **Flick:** velocity is measured over time, not per pointer event. Measuring
  per event made a fast drag coast about 2.5 rad.
- **Zoom limits:** the closest zoom comes from the bloom's focus box, the
  farthest from the whole flower.
- `prefers-reduced-motion` turns off both coasting and auto-rotate.
- `layout` exposes the cell size and origin, for HTML overlays (Phase C
  labels).

### Performance (Node 24, this dev machine)

| Load | Grid | ms/frame |
| :- | :- | :- |
| 1 rose (10k points) | 140×46 | 0.32 |
| 30 roses, detail 1 (308k) | 140×46 | 3.51 |
| 30 roses, detail 0.6 (123k) | 140×46 | 1.54 |
| 30 roses, detail 0.6 | 64×64 | 1.43 |

In Chrome, one flower renders in about 0.5 ms and draws in 0.1–0.2 ms.

## Decisions

- **Point sampling + z-buffer (donut.c style) rather than WebGL/three.js or
  rendering to pixels and converting to ASCII.** It is DOM-free, so the email
  snapshot can be rendered on the server with the same code. It is
  deterministic, which makes text-snapshot tests possible. It also hands over
  the object ID for each cell, which gives tap-picking and leader-line anchors
  for free.
- **Camera-relative light.** A world-fixed light left the back of the bouquet
  dark when orbited. Bouquets are meant to be turned around, so the light
  moves with the viewer.
- **Two-sided shading.** Petals are single sheets, not closed solids.
- **Hole fill and ink edges as cheap post passes on the grid.** The
  alternative was much denser sampling: hole fill is cheaper than
  oversampling, and ink edges are what make layered petals legible.
- **Detail scales point spacing** (`SPACING` = 0.022 world units at detail
  1). Bouquets, where each flower is smaller on screen, should render at
  detail ≈ 0.6.
- **The view matrix is Float32** for speed; projections agree to about 1e-4
  of a cell.
