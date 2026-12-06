# Cream Paper Theme Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the sender choose cream paper or night for a bouquet, and show that choice in the creator, its preview and thumbnails, the share picture and the recipient's page, with a recipient switch that isn't remembered.

**Architecture:** The choice is a bouquet field, `paper: 'cream'`, written only for cream. A DOM-free `engine/paper.js` holds both colour schemes and the ink mapping; `buildPaletteCss`, the canvas, the picture and the thumbnails take a `paper` name. Pages switch colours through CSS variables under `:root[data-paper="cream"]`, set by a small `ui/paper.js`.

**Tech Stack:** vanilla JS ES modules, CSS custom properties, Vitest, Playwright MCP.

**Spec:** `docs/architecture/cream-paper-theme.md`

## Global Constraints

- Two papers: `night` (default, today's look) and `cream`. Labels in the UI, exactly: "cream paper" and "night".
- Link/bouquet field: `paper: 'cream'` only; night is the absence of the field. A dark bouquet's JSON and link must be byte-identical to today's.
- Cream background `#f2ead9`; page text `#3b3a2c`. Night stays `#14110f` / `#e9e1d8`.
- Ink on cream (approach B): each colour's lightness capped, saturation lifted a little, shadows fade toward the paper; whites become a soft warm-grey pencil, pinks stay pink.
- Creator switch: a slim bar directly above back/next, on every step including Send.
- Recipient switch: at the bottom of the panel next to "make your own bouquet"; never stored (no localStorage, no URL change).
- Untouched: landing page, `card.png`, Spotify player, night colours.
- `web/src/engine/` stays DOM-free.
- Branch `feat/cream-paper-theme`. Conventional commits ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Stop after each task, report, and ask before committing.

## Decisions this plan makes (the spec leaves them to the builder)

- **Names:** field `paper`; scheme names `'night' | 'cream'`; module `web/src/engine/paper.js` exports `PAPERS`, `paperOf(bouquet)`, `inkOf(rgb)`; `web/src/ui/paper.js` exports `applyPaper(paper)` (sets `document.documentElement.dataset.paper` and every `meta[name="theme-color"]`).
- **`PAPERS`:** `{ night: { background: '#14110f', ink: '#e9e1d8' }, cream: { background: '#f2ead9', ink: '#3b3a2c' } }`.
- **Ink mapping start values** (tuned in Task 6): lightness capped at 0.42, saturation ×1.1 (no lift for near-greys); colours with lightness > 0.85 and saturation < 0.25 (whites) → warm grey `[136, 126, 112]` (3.3:1 on cream); shade k = 0.35 + 0.65·t from the paper toward the ink.
- **Send step:** changing the paper there re-opens the step, so the link and picture are made again for the new choice.
- **Lab:** `?paper=cream` only.

## Review Focus

- **Old and dark links:** a link made before this change opens unchanged, and a night bouquet's link is the same string as before. Test in Task 1.
- **Bad `paper` values** in a hand-edited link (`"blue"`, `1`): rejected with the path `paper`, like any other bad field. Test in Task 1.
- **Every catalog colour on cream** stays visible: each palette colour at full shade has at least 3:1 contrast against `#f2ead9`. Test in Task 2.
- **Switching paper on the Send step:** the copied link and the picture follow the new choice, not the old one. Checked in Task 4's browser check.
- **Recipient switch then reload:** the page opens again in the sender's choice. Checked in Task 5's browser check.

---

### Task 1: The `paper` field in the bouquet and the link

**Files:**
- Modify: `web/src/bouquet/schema.js` (`TOP_KEYS`, validation, output; typedef)
- Test: `web/test/schema.test.js`, `web/test/link.test.js`

**Interfaces:**
- Produces: a validated bouquet has `paper: 'cream'` when cream, and no `paper` key otherwise.

- [ ] **Step 1: Write the failing tests:**
```js
// schema.test.js
it('keeps cream paper and leaves night out', () => {
  expect(validateBouquet({ ...minimal, paper: 'cream' }, catalogs).bouquet.paper).toBe('cream');
  expect('paper' in validateBouquet({ ...minimal, paper: 'night' }, catalogs).bouquet).toBe(false);
  expect('paper' in validateBouquet(minimal, catalogs).bouquet).toBe(false);
});
it('rejects an unknown paper', () => {
  for (const paper of ['blue', 1, null]) {
    expect(validateBouquet({ ...minimal, paper }, catalogs).errors).toContainEqual({ path: 'paper', message: 'must be cream or night' });
  }
});
// link.test.js
it('round-trips cream paper', async () => { /* encode then decode a bouquet with paper: 'cream'; decoded.paper === 'cream' */ });
it('gives a night bouquet the same link as before', async () => { /* encodeBouquet of an existing fixture equals its committed fragment */ });
```
  (`minimal` is the file's smallest valid bouquet; reuse what's there.)
- [ ] **Step 2: Run** `cd web && npx vitest run test/schema.test.js test/link.test.js` → FAIL (unknown key `paper`).
- [ ] **Step 3: Implement** in `schema.js`.
- [ ] **Step 4: Run the suite** `cd web && npx vitest run --testTimeout=30000 --maxWorkers=2` → all pass, no snapshot changes.
- [ ] **Step 5: Report and ask to commit** `feat(bouquet): carry the cream paper choice in the bouquet`

---

### Task 2: Colour schemes and ink in the engine

**Files:**
- Create: `web/src/engine/paper.js`
- Modify: `web/src/engine/raster.js` (`buildPaletteCss(palette, { cool, paper })`, `buildDimCss(paper)`), `web/src/engine/export.js` (no change to its signature; callers pass `background`)
- Test: `web/test/paper.test.js` (create), `web/test/raster.test.js`

**Interfaces:**
- Produces: `PAPERS`, `paperOf(bouquet) → 'night' | 'cream'`, `inkOf(rgb: number[]) → number[]`; `buildPaletteCss(palette, { cool = true, paper = 'night' })`; `buildDimCss(paper = 'night')`.

- [ ] **Step 1: Write the failing tests** in `paper.test.js`:
```js
it('reads the paper from a bouquet', () => {
  expect(paperOf({})).toBe('night');
  expect(paperOf({ paper: 'cream' })).toBe('cream');
});
it('turns white into a warm grey pencil', () => {
  const [r, g, b] = inkOf([242, 240, 234]);
  expect(r).toBeGreaterThanOrEqual(g); expect(g).toBeGreaterThanOrEqual(b);
  expect(contrast([r, g, b], [242, 234, 217])).toBeGreaterThanOrEqual(3);
});
it('keeps a pink pink', () => {
  const ink = inkOf([244, 160, 191]);
  expect(hueOf(ink)).toBeCloseTo(hueOf([244, 160, 191]), 1); // within ~0.05 of a turn
  expect(ink[0]).toBeGreaterThan(ink[1]);
});
it('makes every catalog colour readable on cream', () => {
  // every flower colour hex and every recipe/extra palette entry: contrast(inkOf(rgb), cream) ≥ 3
});
```
  In `raster.test.js`:
```js
it('leaves the night palette exactly as before', () => {
  expect(buildPaletteCss(PAL, { paper: 'night' })).toEqual(buildPaletteCss(PAL));
});
it('fades cream shadows toward the paper', () => {
  // shade 0 of a colour is closer to #f2ead9 than shade 15
});
```
  (`contrast` and `hueOf` are small helpers in the test file: WCAG relative luminance ratio and HSL hue.)
- [ ] **Step 2: Run** `cd web && npx vitest run test/paper.test.js test/raster.test.js` → FAIL (no module).
- [ ] **Step 3: Implement** `paper.js` and the `paper` option in `raster.js` with the start values above.
- [ ] **Step 4: Run the suite** → all pass, no snapshot changes (night output is identical).
- [ ] **Step 5: Report and ask to commit** `feat(engine): add cream paper colours with ink on paper`

---

### Task 3: Canvas, share picture and thumbnails follow the paper

**Files:**
- Modify: `web/src/ui/asciiCanvas.js` (option `paper`, method `setPaper(paper)`; background and palette from it), `web/src/share/drawPicture.js` (background and palette from `paperOf(bouquet)`, including `pixelInkX`), `web/src/creator/thumbs.js` (`shapeThumb` passes `paper` and `background`), `web/src/lab/main.js` (`?paper=cream`)
- Test: `web/test/thumbs.test.js` (create)

**Interfaces:**
- Consumes: Task 2's `PAPERS`, `paperOf`, `buildPaletteCss({ paper })`, `buildDimCss(paper)`.
- Produces: `createAsciiView(canvas, { …, paper })`, `view.setPaper(paper: 'night' | 'cream')`; `shapeThumb` draws on the bouquet's paper.

- [ ] **Step 1: Write the failing test:**
```js
it('draws a cream bouquet\'s thumbnail on cream', () => {
  const html = shapeThumb({ ...bouquet, paper: 'cream' }, 'round', catalogs);
  expect(html).toContain('background:#f2ead9');
  expect(shapeThumb(bouquet, 'round', catalogs)).toContain('background:#14110f');
});
```
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the three changes.
- [ ] **Step 4: Run the suite** → all pass. **Browser check** (dev, private context): the lab with `?paper=cream` shows the bouquet on cream; the picture from a cream draft (Task 4 not yet built: call `bouquetPicture` from the page console in a private context) is cream; console clean.
- [ ] **Step 5: Report and ask to commit** `feat(web): draw the preview, picture and thumbnails on the chosen paper`

---

### Task 4: Page colours and the creator's switch

**Files:**
- Create: `web/src/ui/paper.js`
- Modify: `web/src/style.css` (`:root[data-paper="cream"]` variables; the three `rgb(20 17 15 / …)` veils become a `--veil` variable), `web/src/creator/creator.css`, `web/create/index.html` (switch bar above `.stepnav`), `web/src/creator/main.js` (switch ↔ `bouquet.paper`, `applyPaper`, `view.setPaper`, re-open the Send step when paper changes there)
- Test: `web/test/draft.test.js`

**Interfaces:**
- Consumes: Task 1's field, Task 3's `view.setPaper`.
- Produces: `applyPaper(paper: 'night' | 'cream')`.

- [ ] **Step 1: Write the failing test:**
```js
it('keeps the cream paper choice in the draft', () => {
  // create a draft store on a memory storage, update bouquet.paper = 'cream', flush, reload: bouquet.paper === 'cream'
});
```
- [ ] **Step 2: Run** `cd web && npx vitest run test/draft.test.js` → FAIL if the draft normalises the field away; if it already passes, it pins the behaviour.
- [ ] **Step 3: Implement.** The switch is two radio buttons labelled "cream paper" and "night" in a `fieldset` (keyboard and screen-reader friendly), defaulting to night.
- [ ] **Step 4: Run the suite** → all pass. **Browser check** (dev, private context, 420×860): the switch shows above back/next on steps 1 and 6; choosing cream turns the page, preview and shape thumbnails cream at once; reload keeps it; on the Send step, switching paper makes a new link (it contains or drops `paper`) and a new picture on the new paper; console clean. Screenshots for the user.
- [ ] **Step 5: Report and ask to commit** `feat(creator): add the cream paper / night switch above back and next`

---

### Task 5: The recipient's page

**Files:**
- Modify: `web/b/index.html` (switch next to "make your own bouquet"), `web/src/viewer/main.js` (`applyPaper(paperOf(bouquet))` before the card shows; switch toggles `view.setPaper` and `applyPaper`; nothing stored), `web/src/viewer/viewer.css` (the hard-coded `#f0e4ce` and `#c9a868` text colours become variables with cream values)

- [ ] **Step 1: Browser check first, to see it fail** (dev, private context): a cream link opens on night. Note it.
- [ ] **Step 2: Implement.**
- [ ] **Step 3: Browser check** at 390×844 and 1100×760: a cream link opens on cream, card included; a night link on night; tapping a flower dims the rest toward the paper; the switch flips the page and bouquet; a reload opens in the sender's choice again; localStorage is untouched; console clean. Screenshots for the user.
- [ ] **Step 4: Run the suite** → all pass.
- [ ] **Step 5: Report and ask to commit** `feat(viewer): open a bouquet on its sender's paper, with a switch`

---

### Task 6: Tune the ink by eye

**Files:**
- Modify: `web/src/engine/paper.js` (values), `web/src/style.css` (cream page colours if needed)

- [ ] **Step 1:** Screenshots on cream of the lab presets "classic", "wild", "garden", "cherry" and "mixed", plus the creator and recipient pages. Expected: whites read as pencil, pinks as pink, deep colours like the reference card; nothing vanishes.
- [ ] **Step 2: Show the user** and tune until they're happy.
- [ ] **Step 3: Run the suite** → all pass (Task 2's contrast test still holds).
- [ ] **Step 4: Report and ask to commit** `feat(engine): tune the cream paper inks`

---

### Task 7: Docs

**Files:**
- Modify: `docs/architecture/cream-paper-theme.md` (Status Complete, "As shipped"), `docs/architecture/bouquet-format.md` (the `paper` field), `docs/architecture/bouquet-creator.md` and `bouquet-viewer.md` (the switches), `docs/architecture/ascii-engine.md` (papers and ink), `docs/architecture/next-steps.md` if it lists this, `docs/memory/2026-12-04-session.md`

- [ ] **Step 1:** Record what shipped, the tuned values and why; `date +%Y-%m-%d`.
- [ ] **Step 2: Final whole-branch review**, report, ask to commit `docs: record the cream paper theme`. Tell the user merging publishes it.

---

### Task 8: Live check (after the user merges)

- [ ] **Step 1:** `gh run watch` the Pages run → build and deploy succeed.
- [ ] **Step 2:** On the public site in private contexts: make a cream bouquet, see the cream picture, open its link cold on cream, flip the switch, reload (back to cream); a night link unchanged. Close the browser.
- [ ] **Step 3:** Report.
