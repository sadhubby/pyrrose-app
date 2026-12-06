# Ruscus, Waxflower and Statice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add ruscus (greenery), waxflower and statice (filler) as catalog extras with fixed colours and modern meanings.

**Architecture:** One recipe file per extra in `web/src/extras/`, built like `eucalyptus.js` (greenery) and `babysBreath.js` (filler), registered in `EXTRA_RECIPES` and given a catalog entry. The creator, link, layout and strip are catalog-driven; the only other code change is two names added to `MASS` in `bouquet/words.js`.

**Tech Stack:** vanilla JS ES modules, Vitest, Playwright MCP, the lab page.

**Spec:** `docs/architecture/more-extras.md`

## Global Constraints

- Catalog entries (appended in this order after `babys-breath`, before `ivy`, so the Greenery step lists them with their kind):
  - `{ id: "ruscus", name: "Ruscus", scientificName: "Ruscus hypophyllum", kind: "greenery", meaning: "Thoughtfulness", recipe: "ruscus" }`
  - `{ id: "waxflower", name: "Waxflower", scientificName: "Chamelaucium uncinatum", kind: "filler", meaning: "Lasting success", recipe: "waxflower" }`
  - `{ id: "statice", name: "Statice", scientificName: "Limonium sinuatum", kind: "filler", meaning: "Remembrance", recipe: "statice" }`
- Fixed colours: ruscus dark glossy green; waxflower pale pink; statice purple. `palette()` ignores its argument.
- Strip wording: "5 ruscus" / "Ruscus signifies thoughtfulness."; "3 waxflowers" / "Waxflowers signify lasting success."; "3 statice" / "Statice signifies remembrance."
- No change to baby's breath, eucalyptus, fern, the schema, the link or the layout.
- Per-extra point budget: ≤ 8000 at detail 1 (the existing extras test).
- Follow `docs/guides/adding-an-extra.md`: RNG seeded `'<id>:' + variant`; `naturalStem` with `bendUntil` from `bindAt`; foliage above `bindAt`; florets tagged `PART.petal`.
- Branch `feat/ruscus-waxflower-statice`. Conventional commits ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Stop after each task, report, and ask before committing.

## Decisions this plan makes (the spec leaves them to the builder)

- **Files and exports:** `ruscus.js` → `PAL`, `ruscusPalette`, `buildRuscus`; `waxflower.js` → `PAL`, `waxflowerPalette`, `buildWaxflower`; `statice.js` → `PAL`, `staticePalette`, `buildStatice`.
- **Starting values** (tuned in Task 4): ruscus `headRadius` 0.3, `stem { wobble: 0.12, nod: 22 }`, 2–3 arching sprays of 8–12 alternating leaves about 0.07 long; waxflower `headRadius` 0.22, `stem { wobble: 0.1, nod: 8 }`, 4–6 woody branches with clusters of 3–6 five-petal florets about 0.02 across; statice `headRadius` 0.24, `stem { wobble: 0.06, nod: 6 }`, 3–5 winged branches ending in flat-topped clusters of papery florets with white centres.
- **Tiny parts** (florets, petals) sample at `detail * 2` where needed, as cherry blossom does.
- **Lab preset** "Wildflower mix" in `lab/presets.js`: roses and daisies with statice, waxflower and ruscus, kraft wrap, twine bow, posy.

## Review Focus

- **Every flower colour plus every extra in one bouquet:** stays within 255 palette entries. Test in Task 3.
- **Strip words for ruscus and statice:** no "ruscuses"/"statices", singular verb. Tests in Tasks 1 and 3.
- **Old links:** a link made before this change decodes and builds identically. Covered by the existing `link.test.js` fixtures; every task's suite run checks it, and no existing snapshot may change.
- **A full filler mix** (filler + greenery at the 24 limit, all three new ones): builds without throwing and every point has a colour. Test in Task 3.
- **New filler hiding flower faces** in a mixed bouquet: checked by eye in Task 4 from the front, side and above.

---

### Task 1: Ruscus

**Files:**
- Create: `web/src/extras/ruscus.js`
- Modify: `web/src/extras/index.js`, `web/src/catalog/extras.json`, `web/src/bouquet/words.js` (`MASS` gains `'ruscus'`)
- Test: `web/test/words.test.js` (the per-catalog `extras.test.js` covers the recipe automatically)

**Interfaces:**
- Produces: `buildRuscus(cloud, RecipeOptions)`, `ruscusPalette() → Array<number[]>`, `PAL`.

- [ ] **Step 1: Write the failing test** in `words.test.js`:
```js
const ruscus = { kind: 'greenery', id: 'ruscus', name: 'Ruscus', meaning: 'Thoughtfulness' };
it('treats ruscus as the same for one and many', () => {
  expect(describe1(ruscus, 5)).toEqual({ title: '5 ruscus', sentence: 'Ruscus signifies thoughtfulness.' });
});
```
- [ ] **Step 2: Run** `cd web && npx vitest run test/words.test.js` → FAIL ("5 ruscuses").
- [ ] **Step 3: Implement** the recipe, its registration, the catalog entry and `MASS`, with the values above.
- [ ] **Step 4: Run the suite** `cd web && npx vitest run --testTimeout=30000 --maxWorkers=2` → all pass; one new snapshot (ruscus) in `extras.test.js.snap`, none changed. Read it: alternating leaves on arching stems.
- [ ] **Step 5: Report and ask to commit** `feat(extras): add ruscus greenery`

---

### Task 2: Waxflower

**Files:**
- Create: `web/src/extras/waxflower.js`
- Modify: `web/src/extras/index.js`, `web/src/catalog/extras.json`
- Test: `web/test/words.test.js`

**Interfaces:**
- Produces: `buildWaxflower(cloud, RecipeOptions)`, `waxflowerPalette()`, `PAL`.

- [ ] **Step 1: Write the failing tests:**
```js
// build.test.js
it('draws waxflower with its meaning', () => {
  const b = valid({ seed: 5, stems: [{ flower: 'rose' }], filler: [{ id: 'waxflower', count: 2 }] });
  const { objects, missing } = buildBouquet(b, catalogs, { detail: 0.5 });
  expect(missing).toEqual([]);
  expect(objects.filter((o) => o.kind === 'filler').map((o) => [o.id, o.meaning]))
    .toEqual([['waxflower', 'Lasting success'], ['waxflower', 'Lasting success']]);
});
// words.test.js (pins the wording; a regular plural, so it may pass already)
const waxflower = { kind: 'filler', id: 'waxflower', name: 'Waxflower', meaning: 'Lasting success' };
it('names waxflowers', () => {
  expect(describe1(waxflower, 3)).toEqual({ title: '3 waxflowers', sentence: 'Waxflowers signify lasting success.' });
});
```
- [ ] **Step 2: Run** `cd web && npx vitest run test/build.test.js test/words.test.js` → FAIL (unknown extra `waxflower`).
- [ ] **Step 3: Implement** the recipe, registration and catalog entry.
- [ ] **Step 4: Run the suite** → all pass; one new snapshot (waxflower), none changed. Read it: a branching spray of small florets.
- [ ] **Step 5: Report and ask to commit** `feat(extras): add waxflower filler`

---

### Task 3: Statice, and the whole catalog together

**Files:**
- Create: `web/src/extras/statice.js`
- Modify: `web/src/extras/index.js`, `web/src/catalog/extras.json`, `web/src/bouquet/words.js` (`MASS` gains `'statice'`)
- Test: `web/test/words.test.js`, `web/test/build.test.js`

**Interfaces:**
- Produces: `buildStatice(cloud, RecipeOptions)`, `staticePalette()`, `PAL`.

- [ ] **Step 1: Write the failing tests:**
```js
// words.test.js
const statice = { kind: 'filler', id: 'statice', name: 'Statice', meaning: 'Remembrance' };
it('treats statice as the same for one and many', () => {
  expect(describe1(statice, 3)).toEqual({ title: '3 statice', sentence: 'Statice signifies remembrance.' });
});
// build.test.js
it('keeps every flower colour and every extra within the palette', () => {
  // stems: every catalog flower × every colour, count 1 (26 stems, under the 30 cap)
  // filler: babys-breath, waxflower, statice; greenery: eucalyptus, fern, ruscus; trailing: ivy, jasmine, amaranthus; shape cascade
  // expect: buildBouquet doesn't throw, palette.length ≤ 256, every point's pal has a colour
});
it('builds a full filler mix at the extras limit', () => {
  // filler: babys-breath 4, waxflower 4, statice 4; greenery: eucalyptus 4, fern 4, ruscus 4 (24 total), one rose
  // expect: validateBouquet ok, buildBouquet doesn't throw, 24 objects of kind filler or greenery, every point's pal has a colour
});
```
- [ ] **Step 2: Run** `cd web && npx vitest run test/build.test.js test/words.test.js` → FAIL (unknown extra `statice`; "3 statices").
- [ ] **Step 3: Implement** the recipe, registration, catalog entry and `MASS`.
- [ ] **Step 4: Run the suite** → all pass; one new snapshot (statice), none changed. Read it: flat-topped floret clusters on stiff branches.
- [ ] **Step 5: Report and ask to commit** `feat(extras): add statice filler`

---

### Task 4: Tune by eye

**Files:**
- Modify: the three recipes, `web/src/catalog/extras.json` (`headRadius`, `stem`), `web/src/lab/presets.js` ("Wildflower mix")
- Test: `web/test/__snapshots__/extras.test.js.snap` (re-accepted for the three only)

- [ ] **Step 1: Look.** Lab (`npm run dev`) in extra mode for each, orbiting and from steep pitch; then "Wildflower mix" and the "classic red" preset with baby's breath swapped for each new filler, at desktop and phone sizes, from front, side and above. Expected: ruscus distinct from eucalyptus and fern; waxflower reads pink, statice reads purple, both distinct from baby's breath; flower faces still visible.
- [ ] **Step 2: Show the user screenshots** and tune until they're happy.
- [ ] **Step 3:** `cd web && npx vitest run -u test/extras.test.js --maxWorkers=2 && npx vitest run --testTimeout=30000 --maxWorkers=2` → all pass; only the three new snapshots changed.
- [ ] **Step 4: Creator check** (private browser context): the Greenery step lists Ruscus under Greenery and Waxflower and Statice under Filler with their meanings; a bouquet with all three opens by link on `/b/` and tapping each gives the strip wording above.
- [ ] **Step 5: Report and ask to commit** `feat(extras): tune ruscus, waxflower and statice and add a wildflower preset`

---

### Task 5: Docs

**Files:**
- Modify: `docs/architecture/more-extras.md` (Status Complete, "As shipped" with shipped values and changes made while tuning), `docs/architecture/ascii-bouquet.md` (catalog list; drop the "planned but not built" note), `docs/architecture/bouquet-format.md` (meanings section: the three modern meanings), `TODO.txt` (remove the first "More to build" item), `docs/memory/2026-12-04-session.md`

- [ ] **Step 1:** Record what shipped and why; `date +%Y-%m-%d` for Last updated.
- [ ] **Step 2: Final whole-branch review**, report, ask to commit `docs: record ruscus, waxflower and statice`. Tell the user merging publishes the site.

---

### Task 6: Live check (after the user merges)

- [ ] **Step 1:** `gh run list --workflow pages.yml --limit 1`, then `gh run watch <id> --exit-status` → build and deploy succeed.
- [ ] **Step 2:** On the public site in a private context: the creator lists the three; a link with all three opens cold and each tap gives its strip. Close the browser.
- [ ] **Step 3:** Report.
