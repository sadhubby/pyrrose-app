# Cherry Blossom Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add cherry blossom as a ninth flower: a branching spray of five-petal blossoms that rises above the bouquet, pickable in the creator with a colour and a meaning.

**Architecture:** A new recipe `web/src/flowers/cherryBlossom.js` built like `lavender.js` (the spray grows up from the origin, the stem runs down), registered in `RECIPES` and given a catalog entry. The creator, link, layout and recipient page are all catalog-driven, so nothing else changes in code. Then tuning by eye, and the plan doc catches up with what was built.

**Tech Stack:** vanilla JS ES modules, Vitest, Playwright MCP, the lab page.

**Spec:** `docs/architecture/cherry-blossom.md`

## Global Constraints

- Catalog entry: id `cherry-blossom`, name `Cherry blossom`, scientificName `Prunus serrulata`, meaning `The beauty of fleeting moments`, role `secondary`, recipe `cherryBlossom`.
- Colours, in this order: `pink`, `deep pink`, `white` (white with a faint blush). No per-colour meanings. Pinks a step deeper than the real flower so they don't read as white.
- The spray grows up from the origin (like lavender); stem down to `-length` (−3 alone).
- Five petals per blossom, rounded, slightly cupped, a notch at each petal tip; darker centre with a few stamens; deeper-pink buds near twig tips; a few small green leaves; dark red-brown twigs and stem.
- Point budget: ≤ 14k at detail 1 (the existing per-recipe test).
- No layout, schema, link or creator code changes.
- Branch `feat/cherry-blossom-branches`. Conventional commits ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Stop after each task, report, and ask before committing.

## Decisions this plan makes (the spec leaves them to the builder)

- **Recipe key** `cherryBlossom`; file `cherryBlossom.js`; exports `PAL`, `cherryBlossomPalette(petalRgb)`, `buildCherryBlossom(cloud, options)`.
- **Palette:** shared indices (petal 1, sepal 3, stem 4, leaf 5) plus `centre` 6 (deeper pink), `bud` 7 (deeper still), `stamen` 8 (pale yellow), `twig` 9 (same red-brown as stem, a touch lighter). Stem `[104, 62, 56]`-ish; tuned in Task 2.
- **Starting values** (tuned in Task 2): spray about 0.5 tall and 0.45 across; 2–3 side twigs; 10–14 blossoms in clusters of 2–4; blossom radius about 0.045; 4–6 buds; 2–3 leaves; `stem: { wobble: 0.08, nod: 6 }`; `headRadius` 0.2.
- **Tiny parts** (petals, buds, stamens) sample at 2× detail, as lavender's buds do, so the "scales point count with detail" test holds.
- **Twigs are tagged `PART.stem`**; blossoms and buds at the twig tips sit above them, so "petal top above stem top" still holds.
- **A lab preset** "Cherry branches": cherry blossom only (pink 5, deep pink 2), bare stems, satin ribbon with tails, round shape. It mirrors the user's third photo.

## Review Focus

- **A cherry-only bouquet in every shape** (round, posy, cascade, Biedermeier): it builds, every stem passes through the binding, and nothing throws. Test in Task 1.
- **All three cherry colours mixed with many other flowers:** the palette stays within 255 entries. Test in Task 1.
- **The strip's words:** "3 deep pink cherry blossoms" / "Cherry blossoms signify the beauty of fleeting moments." (not "cherry blossomes", not a colour sentence). Test in Task 1.
- **Old links still open** with the new catalog: a link made before this change decodes unchanged. The existing `link.test.js` fixtures cover it; Task 1's suite run checks it.
- **Sprays hiding other flowers' faces** in a mixed bouquet: checked by eye in Task 2 from the front, the side and above.

---

### Task 1: The recipe, registered and tested

**Files:**
- Create: `web/src/flowers/cherryBlossom.js`
- Modify: `web/src/flowers/index.js` (`RECIPES`), `web/src/catalog/flowers.json` (new entry last)
- Test: `web/test/flowers.test.js`, `web/test/build.test.js`, `web/test/words.test.js`

**Interfaces:**
- Consumes: `RecipeOptions` and helpers from `web/src/flowers/parts.js`; `createRng` from `web/src/engine/random.js`; `sphere`, `surface`, `tube`, `transformRange`, `composeXf`, `pivotXf` from `web/src/engine/sample.js`.
- Produces: `buildCherryBlossom(cloud, { detail, obj, variant, stem, length, bindAt, wobbleScale })`, `cherryBlossomPalette(petalRgb) → number[][]`, `PAL`.

- [ ] **Step 1: Write the failing tests**

In `flowers.test.js`, after the per-catalog block:
```js
it('grows the cherry blossom spray up from its origin and spreads it out', () => {
  const entry = catalog.flowers.find((f) => f.id === 'cherry-blossom');
  const { cloud } = buildFlower(entry);
  const spray = computeBounds(cloud, (p) => p === PART.petal);
  expect(spray.max[1]).toBeGreaterThan(0.35);
  expect(Math.max(spray.size[0], spray.size[2])).toBeGreaterThan(0.3);
});
```
In `build.test.js`:
```js
it.each(['round', 'posy', 'cascade', 'biedermeier'])('builds a cherry-only %s bouquet', (shape) => {
  // stems: cherry-blossom pink 5, deep pink 2; wrap none; ribbon satin tails
  // expect: no throw; objects with kind 'flower' number 7; every stem through the binding (reuse the file's binding check)
});
it('keeps all three cherry colours plus every other flower within the palette', () => {
  // stems: cherry-blossom × 3 colours, plus one entry of each other flower's first colour (count 1 each)
  // expect: buildBouquet doesn't throw (it throws past 255 palette entries) and every point's pal has a colour
});
```
In `words.test.js`:
```js
const cherry = { kind: 'flower', id: 'cherry-blossom', name: 'Cherry blossom', colorId: 'deep pink', meaning: 'The beauty of fleeting moments' };
expect(describe1(cherry, 3)).toEqual({ title: '3 deep pink cherry blossoms', sentence: 'Cherry blossoms signify the beauty of fleeting moments.' });
```

- [ ] **Step 2: Run to see them fail**

Run: `cd web && npx vitest run test/flowers.test.js test/build.test.js test/words.test.js --maxWorkers=2`
Expected: FAIL; the catalog has no `cherry-blossom`. (The words test may already pass; it pins the wording.)

- [ ] **Step 3: Add the catalog entry, the recipe and its registration**, with the values in Global Constraints and Decisions. Follow `docs/guides/adding-a-flower-recipe.md`: bloom built upright first, `naturalStem` with `bendUntil` from `bindAt`, leaves below the binding dropped but their random numbers still drawn. The notch: a sheet whose tip is pulled down at the midline (or two lobes); the builder picks.

- [ ] **Step 4: Run the whole suite**

Run: `cd web && npx vitest run --testTimeout=30000 --maxWorkers=2`
Expected: all pass; one new snapshot written for the cherry blossom in `flowers.test.js.snap`, none changed. Read the new snapshot's text to see it looks like a spray.

- [ ] **Step 5: Report and ask to commit** `feat(flowers): add cherry blossom sprays`

---

### Task 2: Tune it by eye

**Files:**
- Modify: `web/src/flowers/cherryBlossom.js`, `web/src/catalog/flowers.json` (colours, `stem`, `headRadius`), `web/src/lab/presets.js` (the "Cherry branches" preset)
- Test: `web/test/__snapshots__/flowers.test.js.snap` (re-accepted)

- [ ] **Step 1: Look at it.** In the lab (`npm run dev`, `/lab/?flower=cherry-blossom`): orbit all round and from steep pitch, step "vary", zoom into a blossom. Then the "Cherry branches" preset and a mixed bouquet (roses + cherry blossom + eucalyptus) at desktop and phone sizes, from the front, the side and above. Expected: dark twigs, five-petal pink blossoms that read as pink (not white), buds, and the other flowers' faces still visible.

- [ ] **Step 2: Show the user screenshots** of the single spray, "Cherry branches", and the mixed bouquet, and tune until they're happy.

- [ ] **Step 3: Re-accept the snapshot and run the suite**

Run: `cd web && npx vitest run -u test/flowers.test.js --maxWorkers=2 && npx vitest run --testTimeout=30000 --maxWorkers=2`
Expected: all pass; only the cherry blossom snapshot changed.

- [ ] **Step 4: Check the creator end to end.** On `/create/`: cherry blossom is in the Flowers step with three colours and its meaning; make a cherry bouquet, open its link; on `/b/`, tap a spray. Expected: "N pink cherry blossoms" and its meaning in the strip; the send step's picture shows the sprays.

- [ ] **Step 5: Report and ask to commit** `feat(flowers): tune the cherry blossom and add a cherry branches preset`

---

### Task 3: Docs

**Files:**
- Modify: `docs/architecture/cherry-blossom.md` (Status Complete, "As shipped"), `docs/architecture/ascii-bouquet.md`, `docs/guides/adding-a-flower-recipe.md` (a shape tip for branching sprays), `README.md` ("8 flowers" → 9), `docs/memory/2026-12-04-session.md` (a cherry blossom section)

- [ ] **Step 1: Fix `ascii-bouquet.md`:**
  - the recipient page section: `/b/#1.…`, the reveal card, stems growing in, tap a flower for its meaning in the strip, no leader lines, note and Spotify below
  - the creator's Send step: share (picture + link), copy link, "Email it", open it; no email field or captcha
  - the end-to-end check: open the copied `/b/#…` link, not `?s=`
  - the repo migration: done 2026-12-05 (tag `pre-ascii-pivot`)
  - 9 v1 flowers, cherry blossom included; its stem values in the variation table
  - Last updated date from `date +%Y-%m-%d`

- [ ] **Step 2: The rest** of the files above, recording the values that shipped and any change made while tuning, with its reason.

- [ ] **Step 3: Final whole-branch review**, then report and ask to commit `docs: record the cherry blossom and bring the plan up to date`. Tell the user the branch is ready for their PR and that merging publishes it.

---

### Task 4: Live check (after the user merges)

- [ ] **Step 1:** `gh run list --workflow pages.yml --limit 1`, then `gh run watch <id>`. Expected: build and deploy succeed.
- [ ] **Step 2:** On `https://sadhubby.github.io/pyrrose-app/` in Playwright, at desktop and phone sizes: the four pages load with no failed requests; make a bouquet with cherry blossoms, see the send step's picture, open its link cold and tap a spray. (This also finishes the Phase G live check, which stopped before the browser flow.)
- [ ] **Step 3:** Report, with the phone checks still in `TODO.txt`.
