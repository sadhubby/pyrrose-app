# Adding a flower recipe

Last updated: 2026-12-04

A recipe is a function that adds a flower's points to a cloud, plus a function
that maps the chosen petal colour to a palette. The rose
(`web/src/flowers/rose.js`) and the tulip (`web/src/flowers/tulip.js`) are the
reference examples.

## 1. Write the recipe

Create `web/src/flowers/<name>.js` and export three things:

- `PAL`: the palette indices you use. Keep the shared ones (petal 1, sepal 3,
  stem 4, leaf 5) and add others from 6 up, for example darker tones for the
  inner petals.
- `<name>Palette(petalRgb)`: returns an array indexed by `PAL`. Greens and
  centre colours are fixed per recipe. Petal tones are derived from
  `petalRgb`.
- `build<Name>(cloud, { detail = 1, obj = 0 })`: adds the points. Tag every
  point with `{ pal, part: PART.<x>, obj }`.

Building blocks from `parts.js` and `engine/sample.js`:

| Helper | Use |
| :- | :- |
| `sheet({ length, width, widestAt, fullness, cup, curl, curlPower, reflex, fold, serration, twist })` | petals, sepals, leaves: a surface that grows along +y |
| `placement({ yaw, tilt, r0, at })` | lean a sheet out by `tilt`, push it `r0` from the axis, turn it to `yaw`, move it to `at` |
| `surface(cloud, fn, steps(len, detail), steps(width, detail), tag, xf)` | sample a sheet |
| `tube(cloud, stemCurve(top, bottom, bend, yaw), radius, steps(...), ringSteps(radius, detail), tag)` | stems and petioles |
| `sphere(cloud, center, r, steps, tag)` | hips, buds, flower centres |
| `GOLDEN` | 137.5°, for spiral petal arrangements |

Conventions:

- The bloom sits on y ≈ 0, and the stem runs down to y = −3.
- Always size samples with `steps()` and `ringSteps()`. They keep the point
  spacing constant, so `detail` scales the whole flower evenly and the hole
  test stays valid.

Shape tips:

- Negative `curl` bends a petal toward the axis. With `curlPower: 2` that
  gives bowls; with 3 it gives tips that tuck in.
- `reflex` flares the last 40% of a petal outward.
- `cup` curls the petal edges toward the centre.
- Use 2–3 palette tones (darker toward the centre) so the rings of petals
  read as rings.

## 2. Register it

- Add it to `RECIPES` in `web/src/flowers/index.js`:
  `{ build: build<Name>, palette: <name>Palette }`.
- Add a catalog entry to `web/src/catalog/flowers.json`: `id`, `name`,
  `scientificName`, `meaning`, `accent`, `recipe`, `role` (focal, secondary
  or filler), and `colors[]` with `{ id, hex, meaning }`. Pick meanings from
  `docs/guides/bouquet-research.md`.

## 3. Look at it

- `cd web && npm run dev`, then open `http://localhost:4173/?flower=<id>`.
  Orbit all the way around and at steep pitch.
- Hovering shows the part under the pointer.
- Try `?ramp=soft` and the detail slider.

## 4. Test it

`npm test` runs the per-recipe suite in `web/test/flowers.test.js`
automatically for every catalog entry:
- determinism
- unit normals
- the point budget (≤ 14k points at detail 1)
- the bloom sitting above the stem
- a colour for every `pal` used
- two ASCII snapshots

The first run writes the new snapshots. Read them in
`web/test/__snapshots__/flowers.test.js.snap`: the flower should be
recognisable as plain text. After an intended change to its look, accept the
new snapshots with `npx vitest -u`.
