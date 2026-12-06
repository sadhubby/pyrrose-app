# ASCII engine

Status: In progress (Phases A and A2 complete)
Last updated: 2026-12-06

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

### Grid contract (`raster.js`, `glyph.js`)

- The grid has two levels: a **sub-grid** of `ss·W × ss·H` samples (`ss` = 2)
  that points are projected into, and the **cell** grid that is drawn.
  `resolveCells` reduces each `ss×ss` block to one cell.
- Cell `invZ` = 1/depth of the nearest sample, and **0 means the cell is
  empty**. Everything else in a cell is only meaningful where `invZ > 0`.
- `pal`, `part` and `obj` come from the nearest sample in the block, so
  `hitTest` and the future leader-line anchors work on cells, not samples.
- **Shape characters:** the block's *front mask* is the set of samples within
  6% of the nearest depth. A full mask uses the shading ramp (`glyph` = 0).
  A partial mask is a silhouette, or a rim in front of a farther surface, and
  gets a character from `MASK_GLYPHS` indexed by mask bits (TL 1, TR 2, BL 4,
  BR 8), such as `/ \ | _ " ' , .`. `charAt` honours `glyph`, so export and the
  canvas need no special case. The shape characters are slightly darkened
  (`edgeInk`) so outlines read as lines.
- The colour key is `pal · SHADES + shade` (16 shades), so every palette index
  owns a block of shades. A bouquet has to give each flower its own `pal`
  range, through `appendCloud`'s `palOffset`. Keys are Uint16, which allows
  255 palette entries.

Render order and why each step exists:

1. **z-test into the sub-grid:** the nearest point wins its sample.
2. **Shading:**
   - two-sided, because petals are single sheets
   - wrap lighting, so cups fade instead of dropping to ambient
   - a camera-relative light, so the bouquet reads well from any orbit angle
   - a rim term, `rim · (1 − |n·v|)³`, which lifts silhouettes off the dark
     background
3. **Hole fill** (on the sub-grid): point sampling leaves pinholes where back
   surfaces show through. Filling them is cheaper than sampling more densely.
4. **Cavity:** a sample is darkened when most of its 5×5 neighbourhood is
   clearly nearer, as in the rose's bowl and the gaps between flowers.
5. **Resolve cells** into ramp or shape characters (above).
6. **Ink edges** (legacy, off by default): whole-cell darkening behind a nearer
   surface. It is the fallback outline when shape characters are turned off.

`buildPaletteCss` blends dark shades toward a cool tint instead of scaling to
black, so shadows read as shadow rather than mud.

`toText` and `toHtml` (`export.js`) are the email's plain-text and HTML
parts. `toText` is also what the snapshot tests compare.

### Detail follows zoom (`detail.js`)

- `requiredDetail` works out the world width of one sample at the scene's near
  side and picks the smallest detail level whose point spacing is at most
  about 1.2 samples. Hole fill closes single-sample gaps, so that is enough.
- Levels are fixed (`DETAIL_LEVELS`, 0.5 … 6) so scenes can be cached per
  level. Point count grows with detail², and a 600k-point budget caps the
  level.
- The view asks its `detailSource(level)` for a new scene in idle time and
  keeps drawing the old one until it arrives, so crossing a level never
  stutters.

### Seeded variation (`random.js`)

Recipes vary each copy of a flower with a mulberry32 RNG seeded by
`"<recipe>:<obj>"`. The same `obj` always gives the same flower, at every
detail level (jitter is drawn before any detail-dependent sampling), and
different `obj`s in a bouquet give different petals.

### Browser view (`web/src/ui/asciiCanvas.js`)

- It redraws only when something changed (input, coasting, auto-rotate or a
  new scene), to save battery on phones.
- **Flick:** velocity is measured over time, not per pointer event. Measuring
  per event made a fast drag coast about 2.5 rad.
- **Zoom toward the pointer:** wheel and pinch unproject the cell under the
  pointer and move the orbit target toward it while zooming in, and ease back
  to the focus centre while zooming out. Zooming toward the target alone
  ended on the rose's hip, not the petals the user pointed at.
- **Zoom limits:** the closest zoom comes from the bloom's focus box, the
  farthest from the whole flower.
- `prefers-reduced-motion` turns off both coasting and auto-rotate.
- `layout` exposes the cell size and origin, for HTML overlays (Phase C
  labels).
- **Moving sideways** (Phase E): two-finger drag, or shift/right-drag,
  shifts the orbit target in the screen plane (`panCamera`), clamped to the
  scene bounds (`clampTarget`) so part of the bouquet always stays in view.
- `hold(on)` stops auto-rotate and coasting; `lock(on)` ignores drags,
  pinch and the wheel but still reports taps; `setLabels(groups, { draw:
  false })` keeps tap and highlight without drawing labels; `setReveal`
  passes the assembly's partial reveal to `render`.

### Papers (`paper.js`)

Two papers: night (`#14110f`, colours as they are, shadows toward the
dark) and cream (`#f2ead9`). On cream, `buildPaletteCss(palette, { paper:
'cream' })` turns each colour into an ink with `inkOf` (at least 3:1 on the
paper) and fades shades toward the paper, the darkest at 60% ink;
`buildDimCss('cream')` dims toward the paper. The night palette is
unchanged. Why and the tuned values: `cream-paper-theme.md`.

### Partial reveal (`render(…, { reveal })`)

Draws objects only partly, for the recipient page's assembly. Per object id:
mode 0 draws it whole, mode 1 draws points with `p·axis ≤ limit`, mode 2
points within `limit` of a centre. Without `reveal`, rendering is unchanged
(byte-identical grids). The timeline that fills it is
`bouquet/assemble.js`; the contract is in
[bouquet-viewer.md](bouquet-viewer.md).

### Performance (Node 24, this dev machine, `ss` = 2)

| Load | Grid | ms/frame |
| :- | :- | :- |
| 1 rose | 140×46 | 0.48 |
| 30 roses, detail 1 (315k points) | 140×46 | 4.03 |
| 30 roses, detail 0.6 | 140×46 | 1.93 |
| 30 roses, detail 0.6 | 64×64 | 1.78 |

In Chrome, a rose zoomed all the way in (detail 6, 326k points) renders in
about 4 ms. At normal framing the rose picks detail 2 (38k points) and the
tulip 1.5.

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
- **Hole fill, cavity and outlines as cheap post passes on the grid.** The
  alternative was much denser sampling.
- **2×2 supersampling with shape characters (A2) rather than ramp-only
  cells.** Ramp characters only encode brightness, so petal edges came out
  as blocky stair-steps. Reading the sub-cell coverage lets a cell say which
  way an edge runs. On the 30-rose bench it took the frame from 3.5 to
  4.0 ms.
- **Detail chosen from zoom rather than a fixed level.** A fixed level either
  wasted points when zoomed out or broke into dots when zoomed in. Levels
  are discrete so geometry can be cached and rebuilt in idle time.
- **16 shades with a cool shadow tint (A2)** instead of 8 shades scaled to
  black, for smoother gradients across petal bowls.
- **The view matrix is Float32** for speed; projections agree to about 1e-4
  of a cell.
