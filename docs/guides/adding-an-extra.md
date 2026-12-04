# Adding an extra

Last updated: 2026-12-04

Extras are everything in a bouquet that isn't a flower. There are two kinds:

- **Greenery and filler** (eucalyptus, fern, baby's breath) are placed like
  flowers: they get a slot from `arrange.js`, a stem through the binding
  point and their own `obj`.
- **Finishing** (wrap, ribbon) is built once per bouquet in world space,
  around the binding point, from the layout's `wrapFrame`.

The reference examples are `web/src/extras/eucalyptus.js` (greenery),
`babysBreath.js` (filler with a bloom-like spray), `wrap.js` and
`ribbon.js`.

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

**Finishing** takes `{ detail, obj, variant, frame, params }`, where
`params` is `{ id }` for a wrap and `{ id, style, wrapped }` for a ribbon.
It works in world space:
- the binding point is the origin
- the bow faces +z
- `wrapRadius(frame, y)` gives the paper's smooth outline, for anything that
  sits on the wrap

Use `PART.paper` or `PART.ribbon`.

`palette(rgb)` receives the chosen colour for a wrap or ribbon. Greenery and
filler have fixed colours and ignore it.

## 2. Register it

- Add it to `EXTRA_RECIPES` in `web/src/extras/index.js`. Set
  `finishing: true` for a wrap or ribbon.
- Add an entry to `web/src/catalog/extras.json`:
  - greenery and filler: `id`, `name`, `kind`, `headRadius`,
    `stem: { wobble, nod }`, `meaning` and `recipe`
  - wraps and ribbons: `defaultColor` (and `styles` for ribbons)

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
