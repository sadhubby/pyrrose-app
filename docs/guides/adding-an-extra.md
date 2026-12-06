# Adding an extra

Last updated: 2026-12-06

Extras are everything in a bouquet that isn't a flower. There are four kinds:

- **Greenery and filler** (eucalyptus, fern, ruscus, baby's breath,
  waxflower, statice) are placed like
  flowers: they get a slot from `arrange.js`, a stem through the binding
  point and their own `obj`.
- **Trailing vines** (ivy, jasmine, amaranthus) are placed like greenery,
  but on the front rim, and their trail hangs down over the wrap.
- **Finishing** (wrap, ribbon) is built once per bouquet in world space,
  around the binding point, from the layout's `wrapFrame`.
- **Accents** (pearls, brooch, charm) are finishing too, chosen by id in
  the bouquet's `accents` list.

The reference examples are `web/src/extras/eucalyptus.js` (greenery),
`babysBreath.js` (filler with a bloom-like spray), `ivy.js` (a vine, with
the shared helpers in `vine.js`), `wrap.js` and `ribbon.js`.

## 1. Write the recipe

Create `web/src/extras/<name>.js` and export a `PAL` object, a
`<name>Palette(rgb?)` function and a `build<Name>(cloud, options)` function.

**Greenery or filler** takes the same `RecipeOptions` as a flower
(`flowers/parts.js`), and follows the same rules as a flower recipe
(`docs/guides/adding-a-flower-recipe.md`):
- Seed the RNG from `'<name>:' + variant`.
- Use `naturalStem` with `bendUntil` from `bindAt`, and scale its wobble with
  `stemWobble`.
- Keep foliage above `bindAt`.
- The leafy top sits at or above the origin, and the stem runs down to
  `-length`.
- In a bouquet, greenery stems are short: `arrange.js` ends them 0.3 past the
  binding, so they never reach the cut line or the wrap's skirt.
- Tag florets as `PART.petal`, so the label anchor lands on them. Foliage
  that has no petals gets the centre of its non-stem points.

**A trailing vine** also takes three layout values:
- `down`: world down in the recipe's frame. The frame is a stem's (+y runs
  up the stem axis), so the vine can't assume down is −y.
- `trail`: how far the trail drops (1 for a round bouquet, 0.8 for a posy;
  the cascade makes it longer).
- `reach`: how far the trail must arch out before it hangs, so it clears
  the wrap's top edge.

Build the short stem into the binding with `vineStem`, and the trail with
`vinePath({ down, length: trail, reach, rng })`. Place leaves and flowers
along it with `leafXf(at, grow, face)`: turn their faces toward `path.out`,
since hanging foliage faces outward. Defaults for all three let a lone vine
render in tests. Tag tassels and flowers as `PART.petal`.

**Finishing** takes `{ detail, obj, variant, frame, params }`, where
`params` is `{ id }` for a wrap, `{ id, style, wrapped }` for a ribbon and
`{ id, wrapped, ribbon }` for an accent.
It works in world space:
- the binding point is the origin
- the bow faces +z
- `wrapRadius(frame, y)` gives the paper's smooth outline, for anything that
  sits on the wrap
- `ribbonRadius` and `knotFront` (`ribbon.js`) give where the band and the
  bow's knot are
- `onHandle(frame, y, azimuth, wrapped, lift)` (`handle.js`) gives a point
  on the handle below the binding, with its outward normal and upward
  tangent, on the wrap or on the bare stem fan. Use it for anything that
  rests against the handle.

Use `PART.paper`, `PART.ribbon` or `PART.accent`. Small parts such as beads
and stones are below one character at bouquet framing, so make them a
distinct colour rather than relying on their shape.

`palette(rgb)` receives the chosen colour for a wrap or ribbon. Greenery,
filler and vines have fixed colours and ignore it.

## 2. Register it

- Add it to `EXTRA_RECIPES` in `web/src/extras/index.js`. Set
  `finishing: true` for a wrap, ribbon or accent.
- Add an entry to `web/src/catalog/extras.json`:
  - greenery, filler and trailing: `id`, `name`, `kind`, `headRadius`,
    `stem: { wobble, nod }`, `meaning` and `recipe`
  - wraps and ribbons: `defaultColor` (and `styles` for ribbons)
  - accents: `id`, `name`, `kind: "accent"` and `recipe`

  `headRadius` is part of the layout contract
  (`docs/architecture/bouquet-format.md`). Once real bouquets have been sent,
  changing it moves their heads.

## 3. Look at it and test it

- Add it to a preset in `web/src/lab/presets.js`, or make a new preset, then
  open `http://localhost:4173/?mode=bouquet&preset=<id>`. Orbit all the way
  round, including from below.
- `npm test` runs `web/test/extras.test.js` for every catalog entry. It
  checks:
  - determinism, and variation by `variant`
  - unit normals and the point count
  - a colour for every palette index used
  - `obj` tagging
  - shape checks per kind
  - a text snapshot, which the first run writes. Read it, and accept
    intended changes with `npx vitest -u`.
