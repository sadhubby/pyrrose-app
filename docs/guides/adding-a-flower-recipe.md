# Adding a flower recipe

Last updated: 2026-12-05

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
- `build<Name>(cloud, options)`: adds the points. Tag every point with
  `{ pal, part: PART.<x>, obj }`. The options are `RecipeOptions` in
  `parts.js`:
  - `detail`, `obj` and `stem` for every flower
  - in a bouquet, also `length`, `bindAt`, `variant` and `wobbleScale`

  Support all of them; see "In a bouquet" below.
- Start the build with `const rng = createRng('<name>:' + variant)`, where
  `variant` defaults to `obj`, (from
  `engine/random.js`) and jitter lengths, widths and angles a few percent
  with `rng.jitter()`. Every copy of a flower in a bouquet then looks a
  little different, but always the same way. Draw all jitter in a fixed order
  that does not depend on `detail`, so zooming never changes the flower.

Building blocks from `parts.js` and `engine/sample.js`:

| Helper | Use |
| :- | :- |
| `sheet({ length, width, widestAt, fullness, cup, curl, curlPower, reflex, roll, fold, serration, teeth, twist, ruffle, ruffles })` | petals, sepals, leaves: a surface that grows along +y |
| `placement({ yaw, tilt, r0, at, spin })` | lean a sheet out by `tilt`, push it `r0` from the axis, turn it to `yaw`, move it to `at` |
| `midrib(cloud, fn, length, detail, tag, xf, { from, to })` | a raised vein line along a leaf, in a darker tone |
| `surface(cloud, fn, steps(len, detail), steps(width, detail), tag, xf)` | sample a sheet |
| `naturalStem({ top, bottom, radius, rng, wobble, nod, nodes })` | a seeded, bent stem: `curve`, `radius`, `frame(t)` and `headXf` (see below) |
| `tube(cloud, curve, radius, steps(...), ringSteps(radius, detail), tag, xf)` | stems, petioles, thorns |
| `transformRange`, `composeXf`, `pivotXf` (`engine/sample.js`) | tilt a finished bloom; attach parts in a stem's frame |
| `sphere(cloud, center, r, steps, tag)` | hips, buds, flower centres |
| `GOLDEN` | 137.5°, for spiral petal arrangements |

Conventions:

- The bloom sits on y ≈ 0, and the stem runs down to y = −3.
- Always size samples with `steps()` and `ringSteps()`. They keep the point
  spacing constant, so `detail` scales the whole flower evenly and the hole
  test stays valid.

Stems:

- Build the bloom (petals, sepals, hip) upright on +y first and note
  `cloud.n`. Then make the stem with `naturalStem` and lean the bloom onto it
  with `transformRange(cloud, 0, headEnd, stem.headXf)`. A bent stem then
  carries a tilted head, not an upright head on a crooked stalk.
- Attach leaves and thorns at `stem.curve(t)` and turn them with
  `pivotXf(stem.frame(t), at)` (compose with `placement` via `composeXf`), so
  they follow the bend. Pass their `t` values as `nodes` so the stem swells
  there.
- Read `wobble` and `nod` from the `stem` option, which `buildFlower` fills
  from the catalog entry, and keep recipe defaults equal to the catalog
  values.

In a bouquet:

- Stem from the head down to `-length`, not a fixed −3.
- Pass `bendUntil` = where `bindAt` falls on the stem, so the stem bends only
  above the binding. Scale wobble with `stemWobble(base, bendLength,
  wobbleScale)`.
- Drop leaves that would sit below `bindAt`. Draw their random numbers
  anyway, so the rest of the flower doesn't change.
- `npm test` checks this for every catalog flower in `build.test.js`:
  stems pass through the binding, no leaves below it, and stems are cut
  level.

Shape tips:

- Flat-faced flowers (daisy, sunflower) use tilts near 80–90° for their ray
  petals, plus a centre surface tagged `PART.center`. The sunflower samples
  its disc ring by ring with `pushPoint`, so that each seed can get its own
  palette entry; a single `surface` call gives every point the same tag.
- Prefer mid-tone colours for dark parts. A near-black brown shades to black
  on the dark backdrop, and the sunflower's disc vanished until it was
  lightened.

- Negative `curl` bends a petal toward the axis. With `curlPower: 2` that
  gives bowls; with 3 it gives tips that tuck in.
- `reflex` flares the last 40% of a petal outward.
- `cup` curls the petal edges toward the centre.
- `roll` rolls the edges near the tip back outward, as on open rose petals.
- `ruffle` makes the rim wavy (`ruffles` waves across the width), as on
  peony petals. The waves grow toward the rim, so the petal base stays smooth.
- **Round, full blooms** (peony, ranunculus): start the middle petals higher
  (`placement`'s `at`) and let the outer ones lean far out and then curl
  hard back inward. Petals that only lean out leave a flat-topped cone, or
  a flat underside seen from the side. Compare the bloom's height to its
  width: a bomb peony is about 0.6, a ranunculus about 0.55.
- **Spike flowers** (lavender): build the spike rising *up* from the
  origin, with the stem running up inside it. The layout puts the origin on
  the dome, so a spike hanging down from it disappears among the other
  blooms. Real lavender stands above them.
- **Branching sprays** (cherry blossom): grow the spray up from the
  origin like a spike, with a main twig, side twigs that fork off it and
  droop toward their tips (`twigCurve`), and clusters of small blossoms on
  short stalks. Tag twigs `PART.stem` but end each one with buds, so the
  petals stay above it. Twigs under about 0.012 radius vanish in ASCII.
  On a bouquet's rim a spray leans out with its slot and gets lost; read
  the `up` option (the sky's direction in recipe space, passed in a bouquet
  only) and turn the spray toward it, as `cherryBlossom.js` does with
  `RISE`. Other recipes ignore `up`.
- Tiny repeated parts (buds) hit the minimum samples per part, so their
  point count stops halving with detail. Sample them with a higher detail
  factor (lavender uses 2×) so lower detail still saves points.
- Pale colours shade toward white at ASCII sizes. Pick a blush or pastel a
  step deeper than the real flower, or it reads as white in a bouquet.
- `fullness` above about 0.7 narrows the outline toward a soft point (tulip).
- Use 2–3 palette tones (darker toward the centre) so the rings of petals
  read as rings.

## 2. Register it

- Add it to `RECIPES` in `web/src/flowers/index.js`:
  `{ build: build<Name>, palette: <name>Palette }`.
- Add a catalog entry to `web/src/catalog/flowers.json`: `id`, `name`,
  `scientificName`, `meaning`, `accent`, `recipe`, `role` (focal, secondary
  or filler), and `colors[]` with `{ id, hex, meaning }`. Pick meanings from
  `docs/guides/bouquet-research.md`.
- Give it `stem: { wobble, nod }`: wobble is the first bend's amplitude in
  world units on a 3-unit stem, and nod is the extra head lean in degrees.
  For reference: rose `0.11, 8`, tulip `0.2, 18`, daisy `0.13, 10` and
  sunflower `0.05, 20`. Pick by how stiff the real stem is, and keep the nod
  modest: in a bouquet the head nods away from its slot, and a strong nod
  hides the flower's face (see "Natural variation" in
  `docs/architecture/ascii-bouquet.md`).

## 3. Look at it

- `cd web && npm run dev`, then open `http://localhost:4173/?flower=<id>`.
  Orbit all the way around and at steep pitch.
- Hovering shows the part under the pointer.
- Press "vary" (or `?obj=`) to step through variants: stem bends, openness
  and petals should all change, and each variant should still look natural.
- Try `?ramp=soft`, the detail × slider and the "glyphs" toggle. Zoom into
  the bloom: detail rises with zoom, and the surface should stay solid.
- `?yaw=&pitch=&dist=&still=1` pins the camera for repeatable screenshots;
  `?fx=-rim,-cavity,-glyphs,-cool` turns effects off one at a time.

## 4. Test it

`npm test` runs the per-recipe suite in `web/test/flowers.test.js`
automatically for every catalog entry:
- determinism
- unit normals
- the point budget (≤ 14k points at detail 1)
- the bloom sitting above the stem
- a colour for every `pal` used
- two ASCII snapshots, sampled at the detail `requiredDetail` picks for the
  snapshot camera (sampling at detail 1 leaves holes at `ss` = 2)

The first run writes the new snapshots. Read them in
`web/test/__snapshots__/flowers.test.js.snap`: the flower should be
recognisable as plain text. After an intended change to its look, accept the
new snapshots with `npx vitest -u`.
