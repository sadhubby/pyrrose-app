# Bouquet labels and tap-to-info Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Label every kind of flower in a bouquet with its name and meaning on ASCII leader lines, highlight one group at a time, and open an info card on tap.

**Architecture:** A DOM-free `engine/labels.js` lays labels out each frame into an overlay on the character grid, carrying state between frames for hysteresis. The view draws the overlay over the bouquet and dims non-highlighted cells; `export.js` gets the same overlay and dimming. The lab hosts the info card, the phone list and the hidden accessible list until the Phase F viewer.

**Tech Stack:** vanilla JS ES modules with JSDoc, Vite, Vitest, Playwright MCP for browser checks. No runtime dependencies.

**Spec:** `docs/architecture/bouquet-labels.md`

## Global Constraints

- `web/src/engine/` stays DOM-free (runs in Node and Deno).
- One label per entry: group key is `kind|id|colorId`; kinds labelled: `flower`, `filler`, `greenery`, `trailing`. No counts in label text.
- Labels are 2 rows (name, then meaning), at least 1 blank row between labels on a side.
- Desktop when the grid has ≥ 110 columns: gutters of 24 columns each side. Narrower: numbered markers and a list, no gutters, no lines.
- Side dead band about 6 columns around the centre; member hysteresis about 1.5×.
- Wrap, ribbon and accents get no label and no highlight.
- Workflow: conventional commits; **do not commit without the user's go-ahead**. Each task ends by reporting to the user and asking to commit with the given message. The user merges.
- `cd web && npm test` must stay green after every task.

## Review Focus

- **Zoomed in so an anchor is off the grid**: the group counts as hidden (dim label, no line), no exception. Test in Task 2.
- **A bouquet with more groups than fit on one side** (the 30-stem `mixed` preset): overflow moves to the other side, nothing overlaps or leaves the grid. Test in Task 3.
- **Grid too short for all labels even on both sides** (a 140×20 grid): labels clamp inside the grid and still don't overlap; extras that can't fit are dropped from the gutter, never drawn on top of each other. Test in Task 3.
- **A drag that orbits must not open the card**: only a pointer that moved under 6 px between down and up is a tap. Checked in Task 6's Playwright step.
- **Switching preset or shuffling while a group is highlighted or the card is open**: the highlight clears and the card closes, no stale group index. Checked in Task 7's Playwright step.

---

## File structure

- Create `web/src/bouquet/groups.js`: objects → label groups (names, meanings, members).
- Create `web/src/engine/labels.js`: targets, desktop gutter layout, phone markers, overlay hit test.
- Modify `web/src/bouquet/build.js`: add `scientificName` to objects.
- Modify `web/src/engine/raster.js`: `buildDimCss`, `cellCss` helper.
- Modify `web/src/engine/export.js`: `overlay` and `highlight` options.
- Modify `web/src/ui/asciiCanvas.js`: gutter framing, overlay drawing, highlight, tap vs drag, overlay hit test.
- Modify `web/src/lab/main.js`, `web/index.html`, `web/src/style.css`: labels toggle, info card, phone list, hidden list.
- Tests: `web/test/groups.test.js`, `web/test/labels.test.js`, `web/test/export.test.js` (extend).
- Docs: `docs/architecture/bouquet-labels.md` (status, measured values), `docs/architecture/ascii-bouquet.md` (phase C row), session note.

---

### Task 1: Label groups

**Files:**
- Create: `web/src/bouquet/groups.js`
- Modify: `web/src/bouquet/build.js` (the two `objects.push` calls)
- Test: `web/test/groups.test.js`

**Interfaces:**
- Produces:
  ```js
  /** @typedef {{ index: number, key: string, kind: string, id: string, colorId?: string,
   *   name: string, meaning: string, scientificName?: string, colorMeaning?: string,
   *   objs: number[], anchors: number[][] }} LabelGroup */
  export function groupObjects(objects) // → LabelGroup[], in first-appearance (entry) order, index = position
  export const LABELLED_KINDS // Object.freeze(['flower', 'filler', 'greenery', 'trailing'])
  ```
  `BouquetObject` gains `scientificName?: string` (from the catalog entry, flowers and extras).

- [ ] **Step 1: Write the failing tests** in `web/test/groups.test.js`, building presets with `validateBouquet` + `buildBouquet(…, { detail: 0.5 })`:
  - `it('makes one group per entry')`: preset `classic` (7 red roses, baby's breath, eucalyptus) → groups `.map(g => g.key)` equals `['flower|rose|red', 'filler|babys-breath|', 'greenery|eucalyptus|']`; the rose group has 7 `objs` and 7 `anchors`.
  - `it('splits colours of one flower')`: `{ stems: [{ flower: 'rose', color: 'red', count: 2 }, { flower: 'rose', color: 'white', count: 2 }] }` → 2 groups.
  - `it('leaves out wrap, ribbon and accents')`: preset `biedermeier` (has pearls and charm) → no group with kind `wrap`, `ribbon` or `accent`.
  - `it('names colour first and prefers the colour meaning')`: red rose group → `name: 'Red rose'`, `meaning: 'Romantic love'`, `scientificName` truthy; baby's breath → `name: "Baby's breath"`, `meaning: 'Everlasting love'`.

- [ ] **Step 2: Run** `cd web && npx vitest run test/groups.test.js` — Expected: FAIL, cannot import `groups.js`.

- [ ] **Step 3: Implement `groupObjects(objects)`** in `web/src/bouquet/groups.js`. Flower name is `${Capitalised colorId} ${name.toLowerCase()}`; extras use the object's `name`. Meaning is `colorMeaning ?? meaning`. Add `scientificName: entry.scientificName` to the stem objects in `build.js`.

- [ ] **Step 4: Run** `cd web && npm test` — Expected: all pass.

- [ ] **Step 5: Stop.** Report and ask to commit as `feat(web): group bouquet objects into label groups`.

---

### Task 2: Label targets (visibility, member, anchor, side)

**Files:**
- Create: `web/src/engine/labels.js`
- Test: `web/test/labels.test.js`

**Interfaces:**
- Consumes: `LabelGroup` (Task 1, only `objs` and `anchors` are read; the engine doesn't import `bouquet/`), `makeView`, `projectToCell` from `engine/math.js`, `Grid` from `raster.js`.
- Produces:
  ```js
  export const GUTTER = 24, DESKTOP_MIN_COLS = 110, DEAD_BAND = 6, MEMBER_SWITCH = 1.5, MIN_VISIBLE = 3, SNAP = 3;
  /** @typedef {{ member: number[], side: Array<'left'|'right'|null> }} LabelState  // per group index */
  export function createLabelState(groupCount) // → LabelState with member: -1s, side: nulls
  /** @typedef {{ group: number, col: number, row: number, hidden: boolean, side: 'left'|'right', obj: number }} Target */
  export function findTargets(grid, camera, groups, state) // → Target[] (one per group, in group order); updates state in place
  ```

- [ ] **Step 1: Write the failing tests.** Fixture helper `scene(presetId, { yaw, pitch, W = 140, H = 46, zoom = 1 })`: build the preset, `createGrid(W, H, 0.5)`, camera `createCamera({ target: bounds.center, yaw, pitch, distance: frameDistance(bounds, fov, aspect) * zoom })`, `render`, `groupObjects`. Tests:
  - `it('ends every visible target on a cell of its own member')`: presets `classic`, `garden`, `mixed` × yaw `[0, 1.5, 3, 4.5]`: for each target with `!hidden`, `grid.obj[row * W + col] === target.obj` and `groups[g].objs` includes `target.obj`.
  - `it('marks a group hidden when none of its members show')`: build `{ stems: [{ flower: 'rose', color: 'red', count: 1 }, { flower: 'sunflower', count: 6 }] }`, then clear every grid cell whose `obj` is the rose's (set `invZ` to 0) before `findTargets` → the rose target is `hidden`.
  - `it('counts an anchor outside the grid as hidden')`: classic at `zoom: 0.15` (anchors off-grid for most groups) → no throw, and every target whose projected anchor is off-grid is `hidden`.
  - `it('keeps side and member while orbiting slowly')`: classic, yaw from 0 to 2π in 0.02 steps with one shared `state`; for each group, record side and member per step; assert no `A→B→A` change within any 10 consecutive steps.

- [ ] **Step 2: Run** `cd web && npx vitest run test/labels.test.js` — Expected: FAIL, no `labels.js`.

- [ ] **Step 3: Implement `findTargets`** in `web/src/engine/labels.js`:
  1. One pass over `grid.obj`/`grid.invZ` counting visible cells per obj.
  2. Member: the obj with most cells ≥ `MIN_VISIBLE`; keep `state.member[g]` unless the best has ≥ `MEMBER_SWITCH`× its count.
  3. Anchor: `projectToCell(anchor, makeView(camera), grid, camera.fov)`; if the cell isn't the member's, search the square of radius `SNAP` for the nearest member cell. Off-grid or not found → `hidden: true`.
  4. Side: `col < W/2 - DEAD_BAND/2` → left, `> W/2 + DEAD_BAND/2` → right, else keep `state.side[g]` (default by sign).

- [ ] **Step 4: Run** `cd web && npm test` — Expected: all pass.

- [ ] **Step 5: Stop.** Report and ask to commit as `feat(web): find label targets with visibility and hysteresis`.

---

### Task 3: Gutter layout and leader lines (desktop)

**Files:**
- Modify: `web/src/engine/labels.js`
- Test: `web/test/labels.test.js`

**Interfaces:**
- Consumes: `findTargets`, `LabelState`, `GUTTER` (Task 2).
- Produces:
  ```js
  export const LABEL_STYLE = Object.freeze({ line: 1, name: 2, meaning: 3, marker: 4 });
  export const DIM = 8, HIGHLIGHT = 16;        // style flags OR-ed onto LABEL_STYLE
  /** @typedef {{ W: number, H: number, ch: Uint16Array, style: Uint8Array, group: Int16Array,
   *   boxes: Array<{ group: number, side: 'left'|'right', row: number, col: number, width: number }> }} Overlay
   *  // ch 0 = no overlay; group -1 = none */
  export function createOverlay(W, H) // → Overlay
  export function layoutLabels(grid, camera, groups, state, { highlight = -1, mode } = {})
  // → Overlay. mode: 'gutters' | 'markers'; default 'gutters' when grid.W >= DESKTOP_MIN_COLS
  export function overlayHit(overlay, col, row) // → group index or -1
  ```
  Line characters on the overlay: `/`, `\`, `|`, `─` (U+2500). `toText` (Task 5) maps `─` to `-`.

- [ ] **Step 1: Write the failing tests** (use the Task 2 fixture):
  - `it('never overlaps labels')`: presets `classic`, `garden`, `lily`, `cascade`, `biedermeier`, `mixed` × yaw `[0, 1, 2, 3, 4, 5]`: for each side, boxes sorted by row have `next.row - prev.row >= 3`, and every box has `row >= 0`, `row + 1 < H`.
  - `it('keeps label text in the gutters')`: every overlay cell with style `name` or `meaning` has `col < GUTTER` or `col >= W - GUTTER`.
  - `it('joins each visible label to its target')`: for every non-hidden target, the overlay has a `line` cell within 1 cell of `(target.col, target.row)`, and the label box row has `line` cells reaching the gutter edge.
  - `it('draws hidden labels dim and without a line')`: in the hidden-rose setup from Task 2, the rose's box cells all carry `DIM` and no `line` cell has `group` equal to the rose's group.
  - `it('moves overflow to the other side and drops what cannot fit')`: `mixed` on a 140×20 grid → no overlap (as above) and `boxes.length <= 2 * Math.floor((20 + 1) / 3)`.
  - `it('finds the group under a label')`: for the first box, `overlayHit(overlay, box.col, box.row) === box.group`; an empty cell gives `-1`.

- [ ] **Step 2: Run** `cd web && npx vitest run test/labels.test.js` — Expected: the new tests FAIL.

- [ ] **Step 3: Implement `layoutLabels` (gutters mode) and `overlayHit`.** Per side: sort targets by `row`, place each 2-row box at its row clamped to `[0, H-2]`, then push down so pitch ≥ 3, then if the last overflows, push up from the bottom; capacity per side is `Math.floor((H + 1) / 3)`; overflow moves the targets nearest the centre column to the other side, and anything still over capacity is dropped. Box text: name on `row`, meaning on `row + 1`, right-aligned in the left gutter and left-aligned in the right, truncated with `…` to `GUTTER - 2`. Line from `(target.col, target.row)` toward the box's name row: diagonal for `min(|dr|, |dc|)` steps (`/` when rising toward the right or falling toward the left, otherwise `\`), then `|` or `─` for the rest, then `─` along the name row to the gutter edge. Lines don't write over cells already holding box text. Hidden targets: box only, all cells `| DIM`. When `highlight >= 0`, the highlighted group's cells get `HIGHLIGHT` and every other group's get `DIM`.

- [ ] **Step 4: Run** `cd web && npm test` — Expected: all pass.

- [ ] **Step 5: Stop.** Report and ask to commit as `feat(web): lay out bouquet labels in gutters with leader lines`.

---

### Task 4: Numbered markers (phone)

**Files:**
- Modify: `web/src/engine/labels.js`
- Test: `web/test/labels.test.js`

**Interfaces:**
- Consumes: `layoutLabels`, `findTargets`, `createOverlay` (Tasks 2–3).
- Produces: `layoutLabels(…, { mode: 'markers' })` writes each visible group's number `String(index + 1)` at its target cell (continuing right for 2 digits) with style `marker` and `group` set; no boxes, no lines.

- [ ] **Step 1: Write the failing tests** (64×60 grid, preset `classic` and `mixed`):
  - `it('picks markers on narrow grids')`: with no `mode` given and `W = 64`, the overlay has no `name` cells and has `marker` cells.
  - `it('numbers groups in entry order at their targets')`: for each non-hidden target, the overlay chars starting at `(col, row)` spell `String(group + 1)`.
  - `it('leaves hidden groups unmarked')`: hidden-rose setup → no cell with `group` equal to the rose's group.

- [ ] **Step 2: Run** `cd web && npx vitest run test/labels.test.js` — Expected: new tests FAIL.

- [ ] **Step 3: Implement markers mode.** Where two markers would overlap, shift the later one right by one cell (keep within the grid).

- [ ] **Step 4: Run** `cd web && npm test` — Expected: all pass.

- [ ] **Step 5: Stop.** Report and ask to commit as `feat(web): number label groups on narrow screens`.

---

### Task 5: Highlight dimming and overlay in text export

**Files:**
- Modify: `web/src/engine/raster.js`, `web/src/engine/export.js`
- Test: `web/test/export.test.js`, `web/test/labels.test.js` (the deferred snapshot)

**Interfaces:**
- Consumes: `Overlay`, `LABEL_STYLE`, `DIM`, `HIGHLIGHT` (Task 3).
- Produces:
  ```js
  // raster.js
  export function buildDimCss() // → string[SHADES]: a warm grey ramp, brightest about rgb(92,84,76)
  export function buildOverlayCss() // → Record<number, string> keyed by style value incl. flags
  export function cellCss(grid, i, paletteCss, dimCss, highlightObjs) // → paletteCss[key] or dimCss[shade] when highlightObjs is a non-empty Set without grid.obj[i]
  // export.js
  export function toText(grid, ramp, { overlay } = {})            // overlay chars win; '─' → '-'
  export function toHtml(grid, ramp, paletteCss, { background, overlay, highlightObjs } = {})
  ```

- [ ] **Step 1: Write the failing tests** in `export.test.js`:
  - `it('writes overlay characters over the bouquet in text')`: a 4×2 grid with one bouquet cell and an overlay `─` at the same cell → `toText` gives `-` there.
  - `it('dims cells outside the highlight')`: `cellCss` with `highlightObjs = new Set([2])` returns `dimCss[shade]` for obj 1 and `paletteCss[key]` for obj 2; with `null`, always `paletteCss[key]`.
  - `it('colours overlay runs in html')`: `toHtml` with an overlay contains `buildOverlayCss()[LABEL_STYLE.name]` as a span colour.
  - In `labels.test.js`, `it('renders the classic bouquet with labels')`: `toText(grid, RAMPS.classic, { overlay })` of `classic` at 140×46, yaw 0.6, pitch 0.42, matches a snapshot.

- [ ] **Step 2: Run** `cd web && npx vitest run test/export.test.js test/labels.test.js` — Expected: FAIL.

- [ ] **Step 3: Implement.** Overlay colours: line a dim warm grey, name a light cream, meaning a muted gold, marker bright cream on the bouquet; `DIM` variants about 45% brightness, `HIGHLIGHT` variants full brightness.

- [ ] **Step 4: Run** `cd web && npm test` — Expected: all pass; accept the one new snapshot after reading it.

- [ ] **Step 5: Stop.** Report and ask to commit as `feat(web): draw label overlay and highlight dimming in text export`.

---

### Task 6: View: gutters, overlay, highlight, tap

**Files:**
- Modify: `web/src/ui/asciiCanvas.js`

**Interfaces:**
- Consumes: `layoutLabels`, `overlayHit`, `createLabelState`, `GUTTER`, `DESKTOP_MIN_COLS` (Tasks 2–4), `buildDimCss`, `buildOverlayCss`, `cellCss` (Task 5).
- Produces, on the object `createAsciiView` returns:
  ```js
  setLabels(groups | null)              // null = no labels; resets LabelState
  setHighlight(groupIndex)              // -1 = none
  get overlay()                         // last Overlay or null
  get labelMode()                       // 'gutters' | 'markers' | null
  ```
  New options: `onTap(hit, group)` (group = group index or -1; hit from `hitTest`), and `onHover(hit, group)` gains the `group` argument.

- [ ] **Step 1: Implement.**
  - Framing: when labels are set and `grid.W >= DESKTOP_MIN_COLS`, `reframe` uses the aspect of `W - 2 * GUTTER` columns.
  - Each frame after `render`: `overlay = layoutLabels(grid, camera, groups, state, { highlight })`; draw the bouquet with `cellCss` (highlight Set = that group's `objs`), skipping cells where `overlay.ch` is set; then draw overlay runs by style.
  - Group under the pointer: `overlayHit` first, else the group containing `hitTest(...).obj`.
  - Tap: a pointer whose total movement from down to up is under 6 px and which didn't pinch → `onTap(hit, group)`. Dragging keeps orbiting as now.
  - Labels change every frame only while the camera moves; with `dirty` false nothing redraws, as now.

- [ ] **Step 2: Check in the browser** (dev server on 4173, lab with a temporary `?labels=1` read in Task 7, or call `setLabels` from the console): classic at 1400×900 shows gutters; a 20-step drag rotates without the card logic firing (`onTap` not called — log it); a click without movement calls `onTap` once. Console clean.

- [ ] **Step 3: Run** `cd web && npm test && npm run bench` — Expected: all pass; bench numbers within 10% of before (labels are not in the bench path).

- [ ] **Step 4: Stop.** Report and ask to commit as `feat(web): draw labels, highlight and taps in the ascii view`.

---

### Task 7: Lab: labels, info card, phone list, accessible list

**Files:**
- Modify: `web/src/lab/main.js`, `web/index.html`, `web/src/style.css`

**Interfaces:**
- Consumes: `groupObjects` (Task 1), view `setLabels`, `setHighlight`, `overlay`, `labelMode`, `onTap`, `onHover` (Task 6), `toText(..., { overlay })` (Task 5).
- Produces: URL `?labels=0` turns labels off (default on in bouquet mode, absent in flower mode).

- [ ] **Step 1: Implement.**
  - Bouquet mode: `view.setLabels(groupObjects(objects))` on every scene change; flower mode `setLabels(null)`. Preset change, shuffle or any override: `setHighlight(-1)` and close the card.
  - Hover (desktop): `setHighlight(group)` while over a group; `-1` when leaving, unless the card is open.
  - Tap or click on a group, or Enter on a list row: open the card for it and highlight it.
  - Card: `<dialog id="info">` with name, scientific name (italic), meaning, colour meaning when present, and a close button. Closes on the button, Escape, or a tap on empty canvas; on close, highlight `-1` and focus returns to what had it.
  - Phone (`view.labelMode === 'markers'`): an `<ol id="legend">` under the canvas, one row per group: `1  Red rose — Romantic love` as a button; hidden groups get a `dim` class.
  - Accessible list: a visually hidden `<ul id="groups-a11y">` with every group's name and meaning, always present in bouquet mode.
  - "Copy as text" includes the overlay.
  - A "labels" toggle button in the bouquet controls row, synced to the URL.

- [ ] **Step 2: Check with Playwright** (dev server on 4173):
  - every preset at 1400×900 and 390×844: labels or markers and legend visible, screenshots saved to `.playwright-mcp/c-*`, console clean
  - a slow full orbit on `mixed` (36 steps of 10°), screenshots compared for labels changing side back and forth
  - desktop: hover a rose → others dim; click → card with "Red rose", "Rosa", "Romantic love"; Escape closes it and clears the dim
  - phone: tap a legend row → card; drag across the canvas → no card
  - shuffle while the card is open → card closes, no dim
  - keyboard: Tab to a legend row (phone) or list, Enter opens the card, Escape returns focus

- [ ] **Step 3: Run** `cd web && npm test` — Expected: all pass.

- [ ] **Step 4: Stop.** Report and ask to commit as `feat(web): add labels, info card and legend to the lab`.

---

### Task 8: Docs and phase wrap-up

**Files:**
- Modify: `docs/architecture/bouquet-labels.md` (status Complete, measured thresholds, decisions learned while tuning), `docs/architecture/ascii-bouquet.md` (Phase C row ✅ with branch and link), `docs/memory/2026-12-04-session.md` (Phase C section, following `.claude/skills/serialize-context/SKILL.md`).

- [ ] **Step 1: Update the docs** with the values actually shipped (`MIN_VISIBLE`, `SNAP`, `MEMBER_SWITCH`, `DEAD_BAND`, colours) and any change made while tuning, with its reason.
- [ ] **Step 2: Run** `cd web && npm test` — Expected: all pass.
- [ ] **Step 3: Stop.** Report and ask to commit as `docs: mark phase C complete and record the session`.
