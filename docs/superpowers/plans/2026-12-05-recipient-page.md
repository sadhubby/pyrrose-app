# Recipient Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the bare `/b/` page into the recipient experience: reveal card, stems that grow in, tap a flower for a strip with its meaning (no leader lines), sideways moving, note and Spotify embed, reduced motion.

**Architecture:** The engine gains an optional per-object partial reveal in `render`, driven by a DOM-free timeline in `bouquet/assemble.js`. The shared canvas view gains sideways moving, a hold on auto-rotate, an input lock, hidden-but-hittable label groups and a reveal setter. The recipient page is split into plain modules (`reveal.js`, `strip.js`, `note.js`) run by `viewer/main.js`.

**Tech Stack:** Vanilla JS ES modules with JSDoc, Vite 8, Vitest (Node environment), Playwright MCP for browser checks.

**Spec:** `docs/architecture/bouquet-viewer.md`

## Global Constraints

- `web/src/engine/` and `web/src/bouquet/` stay DOM-free (they run in Node and Deno).
- No runtime dependencies.
- `render` without `reveal` must give byte-identical grids to today (existing snapshots stay unchanged).
- The link format and the bouquet a link decodes to do not change.
- The lab keeps its leader lines, legend and modal card (`labelsUi` stays as it is).
- Exact copy: card `A bouquet from ${from}` / `A bouquet for you`; card button `open it`; hint `tap a flower to see what it means`; footer link `make your own bouquet`; note lines `To ${to}` and `From ${from}`.
- Assembly about 3 s in total, about 0.6 s per object; a test pins the total between 2 and 4 s for 1 stem and for 30.
- Tap targets at least 44 px. Reduced motion: no assembly, no auto-rotate, note shown at once.
- Workflow: conventional commits ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; stop after each task, report, and ask before committing.

## Decisions this plan makes (the spec leaves them to the builder)

- **Reveal contract** (refines the spec's `base/axis/len/level` into what the hot loop needs): per object id `o`, `mode[o]` is 0 (always drawn), 1 (axis) or 2 (radial); `vec[3o..3o+2]` is a unit axis (mode 1) or a centre (mode 2); a point is drawn when `p·axis ≤ limit[o]` (mode 1) or `|p − centre| ≤ limit[o]` (mode 2). `limit = Infinity` draws the whole object, `-Infinity` hides it.
- **Ranges come from the cloud**, not guessed from the layout: `assemblyPlan` measures each object's min and max along its axis (or max radius), so level 1 is exactly "whole".
- **Trailing vines grow radially from their head** (they hang below it, so growing along the stem axis would show the trail first).
- **During assembly** the view holds still (no auto-rotate) and ignores drags; a tap skips to the end.

## Review Focus

- **A new link pasted into an open tab mid-assembly**: the old assembly stops and the new bouquet starts from its own card. Playwright check in Task 5.
- **A zoom-level rebuild during or after assembly** (a new cloud at another detail): the reveal limits still apply and the end state is the whole bouquet. Test in Task 2.
- **Names and notes with emoji or long text** on the card, the title and the note: shown exactly, wrapped, never as markup. Playwright check in Task 4.
- **Spotify unreachable** (offline, blocked): the bouquet and note still show; nothing waits for the player. Playwright check in Task 4.
- **The smallest bouquet** (1 stem, no extras, bare stems, no ribbon): assembly still lasts 2–4 s and ends whole. Test in Task 2.

---

### Task 1: Partial reveal in the renderer

**Files:**
- Modify: `web/src/engine/raster.js` (`render`, lines ~92–150)
- Modify: `web/scripts/bench.js` (one new row)
- Test: `web/test/raster.test.js`

**Interfaces:**
- Produces: `render(cloud, camera, grid, { ...opts, reveal })` with
  `reveal: { mode: Uint8Array, vec: Float32Array, limit: Float32Array } | undefined`, all indexed by object id (length ≥ max obj + 1; `vec` 3 per id).

- [ ] **Step 1: Write the failing tests** in `test/raster.test.js`, using a two-object cloud (a vertical line of points for obj 1 from y = 0 to y = 1, a sphere for obj 2) rendered from a fixed camera:

```js
describe('partial reveal', () => {
  it('draws the same grid as no reveal when every limit is Infinity', () => {
    // mode 1 for both, axis [0,1,0], limit Infinity
    expect(Array.from(revealed.sub.invZ)).toEqual(Array.from(plain.sub.invZ));
    expect(toText(revealed, RAMPS.classic)).toBe(toText(plain, RAMPS.classic));
  });
  it('hides an object whose limit is -Infinity', () => {
    // obj 2 hidden: no cell holds obj 2; obj 1 cells unchanged
  });
  it('draws an axis object only up to its limit', () => {
    // obj 1 limit 0.5: its topmost drawn cell is about halfway up; no cell above y = 0.5 projects there
  });
  it('draws a radial object only within its radius', () => {
    // obj 2 mode 2, centre = sphere centre, limit 0 → hidden; limit = radius + 1e-6 → whole
  });
  it('leaves mode-0 objects alone', () => {
    // mode 0 for obj 1 with limit -Infinity: still drawn
  });
});
```

- [ ] **Step 2: Run them**

Run: `cd web && npx vitest run test/raster.test.js`
Expected: the new tests FAIL (reveal is ignored); existing tests pass.

- [ ] **Step 3: Implement** in `render`: when `opts.reveal` is set, before projecting point `i`, read `o = cloud.obj[i]`; skip the point when `mode[o] === 1 && p·axis > limit[o]`, or `mode[o] === 2 && |p − centre|² > limit[o]²` (with `limit < 0` hiding). No work when `reveal` is absent.

- [ ] **Step 4: Run the whole suite**

Run: `cd web && npx vitest run --testTimeout=30000`
Expected: all pass; no snapshot changes.

- [ ] **Step 5: Bench row** in `scripts/bench.js`: the `mixed` preset at detail 0.6 rendered with a reveal at mid-assembly (every object mode 1, axis [0,1,0], limit at the middle of its range). Run `npm run bench`; expected: within 10% of the row without reveal.

- [ ] **Step 6: Commit** (after the user approves)

```bash
git add web/src/engine/raster.js web/test/raster.test.js web/scripts/bench.js
git commit -m "feat(engine): draw objects partly for the assembly"
```

---

### Task 2: Assembly timeline

**Files:**
- Create: `web/src/bouquet/assemble.js`
- Test: `web/test/assemble.test.js`

**Interfaces:**
- Consumes: `buildBouquet(bouquet, catalogs, { detail })` → `{ cloud, objects, layout }`; `objects[i] = { obj, kind, role, … }`, kinds `flower | filler | greenery | trailing | wrap | ribbon | accent`; `layout.placements[i] = { obj, kind, role, head, up, … }`. Task 1's reveal contract.
- Produces:
  - `assemblyPlan(scene) → { size, mode: Uint8Array, vec: Float32Array, lo: Float32Array, hi: Float32Array, start: Float32Array, end: Float32Array, duration: number }` (indexed by obj; `size` = max obj + 1)
  - `revealAt(plan, t, out?) → { mode, vec, limit }` (reuses `out`'s arrays when given)
  - `GROW_SECONDS = 2.2`

- [ ] **Step 1: Write the failing tests** in `test/assemble.test.js` with `PRESETS` (mixed, 30 stems) and a minimal bouquet (`{ shape: 'round', stems: [{ flower: 'rose', color: 'red', count: 1 }], wrap: { id: 'none' }, ribbon: { id: 'none' } }`):

```js
it('orders objects by role: focal, secondary, filler, greenery, trailing, then wrap, ribbon, accents', () => {
  // start times are non-decreasing in that role order; every wrap start ≥ every stem start;
  // ribbon start ≥ wrap start; accents after the ribbon
});
it('never shrinks an object as time passes', () => {
  // for t in 0..duration step 0.05, every limit is ≥ its value at the previous t
});
it('ends whole', () => {
  // revealAt(plan, plan.duration): every limit is Infinity; the grid equals a render without reveal
});
it('starts empty', () => {
  // revealAt(plan, 0): no cell drawn
});
it('lasts about 3 seconds at any size', () => {
  // 2 ≤ duration ≤ 4 for the minimal bouquet and for mixed
});
it('grows stems from the cut end up', () => {
  // halfway through a stem's own window, the head point (placement.head) is not drawn and the cut end is
});
it('grows vines out from their head', () => {
  // a cascade preset: vines use mode 2 with centre = placement.head
});
it('still applies to a cloud built at another detail', () => {
  // plan from detail 0.5, revealAt(duration) on the detail-1 cloud equals a plain render of it;
  // mid-assembly on the detail-1 cloud hides the same objects as on the detail-0.5 cloud
});
```

- [ ] **Step 2: Run them**

Run: `cd web && npx vitest run test/assemble.test.js`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `assemblyPlan` and `revealAt`.**
  - Axes: flowers, filler, greenery: mode 1, axis = `placement.up`. Trailing: mode 2, centre = `placement.head`. Wrap, ribbon, accent: mode 1, axis `[0, 1, 0]`.
  - Ranges: one pass over the cloud; for mode 1, `lo/hi` = min/max of `p·axis` over the object's points; for mode 2, `lo = 0`, `hi` = max `|p − centre|`.
  - Times (the algorithm the tests don't fix):

```js
// growing objects (everything but wrap/ribbon/accent), sorted by role rank then obj
const k = growing.length;
const d = Math.min(GROW_SECONDS, Math.max(0.6, (2 * GROW_SECONDS) / k));
const step = k > 1 ? (GROW_SECONDS - d) / (k - 1) : 0;
// growing[i]: start = i * step, end = start + d
// then, from F = GROW_SECONDS: wrap [F, F + 0.5]; ribbon [F + w, F + w + 0.4] where w = 0.4 if a wrap exists else 0;
// accents one after another every 0.1 s from the ribbon's start + 0.2, each 0.3 s
```

  - `revealAt`: level = clamp((t − start)/(end − start), 0, 1), eased with `1 − (1 − x)³`; limit = `-Infinity` at 0, `Infinity` at 1, else `lo + level·(hi − lo)`.

- [ ] **Step 4: Run the suite**

Run: `cd web && npx vitest run --testTimeout=30000`
Expected: all pass.

- [ ] **Step 5: Commit** (after the user approves)

```bash
git add web/src/bouquet/assemble.js web/test/assemble.test.js
git commit -m "feat(bouquet): time the assembly stem by stem"
```

---

### Task 3: Moving, holding and locking in the canvas view

**Files:**
- Modify: `web/src/engine/math.js` (two pure functions)
- Modify: `web/src/ui/asciiCanvas.js`
- Test: `web/test/math.test.js`

**Interfaces:**
- Produces in `math.js`:
  - `panCamera(camera, dx, dy)`: moves `camera.target` in the screen plane by `dx`, `dy` given as fractions of the view height (positive dx moves the bouquet right, positive dy moves it down); mutates and returns the camera; yaw, pitch and distance unchanged.
  - `clampTarget(camera, bounds)`: keeps `camera.target` inside `bounds` (min/max box); mutates and returns.
- Produces on the view returned by `createAsciiView`:
  - `setReveal(reveal | null)`: passed to `render`; marks dirty.
  - `hold(on: boolean)`: while on, no auto-rotate and no inertia.
  - `lock(on: boolean)`: while on, drags, pinch, wheel and moving are ignored; taps are still reported.
  - `setLabels(groups, { draw = true } = {})`: with `draw: false`, groups are used for hit tests and highlight only: no overlay, no gutters, framing as without labels. `labelMode` is null when not drawn.
  - Input: two-finger drag moves (midpoint delta) while span change zooms; mouse right-drag or shift-drag moves; the context menu is suppressed on the canvas; `setScene(…, { reset: true })` re-centres (as today).

- [ ] **Step 1: Write the failing tests** in `test/math.test.js`:

```js
describe('panCamera', () => {
  it('keeps distance and angles', () => { /* yaw, pitch, distance equal before and after */ });
  it('moves the target along the screen axes', () => {
    // yaw 0, pitch 0: dx > 0 moves target toward -x (bouquet moves right); dy > 0 moves target +y;
    // the move length is |dx| * 2 * distance * tan(fov / 2)
  });
});
describe('clampTarget', () => {
  it('keeps the target inside the bounds', () => { /* target far outside → on the box surface */ });
  it('leaves a target inside alone', () => {});
});
```

- [ ] **Step 2: Run them**

Run: `cd web && npx vitest run test/math.test.js`
Expected: FAIL, not exported.

- [ ] **Step 3: Implement** `panCamera` and `clampTarget` (use `makeView(camera).right/up`), then the view changes listed in Interfaces. Moving calls `panCamera` then `clampTarget(camera, bounds)` and sets `lastInput`.

- [ ] **Step 4: Run the suite**

Run: `cd web && npx vitest run --testTimeout=30000`
Expected: all pass.

- [ ] **Step 5: Browser check** with `npm run dev` and Playwright (`/create/`, 390×844 and 1400×900): shift-drag moves the preview; two-finger drag (dispatch two touch pointers) moves it without zooming much; pinch still zooms; the bouquet can't be moved fully out of view; one-finger drag still orbits; the lab's labels still work; console clean.

- [ ] **Step 6: Commit** (after the user approves)

```bash
git add web/src/engine/math.js web/src/ui/asciiCanvas.js web/test/math.test.js
git commit -m "feat(web): move the bouquet sideways"
```

---

### Task 4: Reveal card, assembly and note on the recipient page

**Files:**
- Modify: `web/b/index.html`, `web/src/viewer/main.js`, `web/src/viewer/viewer.css`
- Create: `web/src/viewer/reveal.js`, `web/src/viewer/note.js`

**Interfaces:**
- Consumes: Task 2's `assemblyPlan`, `revealAt`; Task 3's `setReveal`, `hold`, `lock`; `embedUrl(id)` from `ui/spotify.js`; `decodeBouquet` as today.
- Produces:
  - `showCard(el, { from }) → Promise<void>` in `reveal.js`: fills the card, focuses "open it", resolves on activation.
  - `showNote(el, bouquet)` in `note.js`: renders to/message/from and, when there is a song, the Spotify iframe (`loading="lazy"`, `title="Spotify player"`, `allow="encrypted-media"`, height 152); hides `el` when there is neither.
  - Page states on `main.dataset.state`: `card`, `assembling`, `bouquet`, `problem`.

- [ ] **Step 1: Markup and layout.** `b/index.html`: a `#card` section (heading + `open it` button) shown first; the viewer `main` with the canvas, an `aside` holding `#note`, `#strip` (Task 5) and `#hint` (Task 5), and the footer link `make your own bouquet` → `../create/`; `#problem` unchanged. In state `card` only the card shows (nothing of the bouquet behind it). CSS: phones stack the aside under the canvas (aside up to about 40dvh, scrolling); from 900 px wide, the aside sits right of the canvas (about 22rem). The note fades in when the state becomes `bouquet`.

- [ ] **Step 2: Flow in `main.js`** per decoded link:
  1. state `card`; set `document.title` to the card text; build the scene and the plan while the card shows;
  2. on "open it": create or reuse the view with `setLabels(groups, { draw: false })`; if reduced motion, `setReveal(null)` and go to step 4;
  3. state `assembling`: `hold(true)`, `lock(true)`, a rAF loop calling `setReveal(revealAt(plan, elapsed))` until `plan.duration`; a canvas tap skips to the end;
  4. state `bouquet`: `setReveal(null)`, `lock(false)`, `hold(false)`, `showNote`, focus the canvas.
  A `hashchange` cancels any running loop (a load ticket, as today) and starts again from step 1.

- [ ] **Step 3: Browser check** (`npm run dev`, Playwright, 390×844 and 1400×900, with the sample link from the design and with one made by the creator):
  - card text `A bouquet from Sam`; a bouquet with no `from` shows `A bouquet for you`; the title matches;
  - after "open it", screenshots at about 0.5 s, 1.5 s and the end show stems growing, then the wrap, then the whole bouquet; then the note and player;
  - reduced motion (`emulateMedia({ reducedMotion: 'reduce' })`): whole bouquet and note at once, no turning;
  - a bouquet without note and song: no empty note area;
  - Review Focus: a `from`/note with emoji and a 500-character message shows exactly and wraps; with requests to `open.spotify.com` aborted, the bouquet and note still show;
  - Review Focus: changing the hash to a second link during assembly shows the second bouquet's card, and the first assembly does not continue;
  - console clean.

- [ ] **Step 4: Run the suite**

Run: `cd web && npx vitest run --testTimeout=30000`
Expected: all pass.

- [ ] **Step 5: Commit** (after the user approves)

```bash
git add web/b/index.html web/src/viewer/
git commit -m "feat(web): open a bouquet from its card and watch it assemble"
```

---

### Task 5: Tap a flower for its strip

**Files:**
- Create: `web/src/viewer/strip.js`
- Modify: `web/src/viewer/main.js`, `web/b/index.html`, `web/src/viewer/viewer.css`

**Interfaces:**
- Consumes: `groupObjects(objects)` (`LabelGroup`: `name`, `scientificName?`, `colorMeaning?`, `colorId?`, `meaning`, `objs`); the view's `setHighlight(group)`, `hold(on)`, `onTap(hit, group)`, `onHover(hit, group)`.
- Produces: `createStrip({ strip, note, hint, a11yList }) → { attach(view), setBouquet(objects), onTap(hit, group), onHover(hit, group), showHint() }`.

- [ ] **Step 1: Implement `strip.js`.**
  - Selecting group `g`: `view.setHighlight(g)`, `view.hold(true)`, hide the note, show the strip: name with `×n` when the group has more than one member (`Red rose ×3`), the scientific name when present, `colorMeaning ?? meaning`, and `${flowerName}: ${meaning}` when both a colour meaning and a flower meaning exist (as `labelsUi` builds `info-general`). The strip has a close button (44 px) and is `aria-live="polite"`.
  - Clearing (tap on empty space, on a non-labelled object such as the wrap, or close): `setHighlight(-1)`, `hold(false)`, strip hidden, note shown.
  - Hover (mouse only, `(hover: hover)`) highlights without selecting, as today, and never while something is selected.
  - The screen-reader list (`.sr-list`) lists the groups; each button selects like a tap.
  - `showHint()` shows `tap a flower to see what it means` under the bouquet; the first selection hides it for good (this page view).
- [ ] **Step 2: Wire it** in `main.js`: replace `labelsUi` with the strip; call `showHint()` when the state becomes `bouquet`; taps during `assembling` still skip (Task 4) and never select.

- [ ] **Step 3: Browser check** (Playwright, 390×844 and 1400×900):
  - no leader lines, gutters or numbered legend at any width;
  - tapping a rose shows `Red rose ×3`, `Rosa`, its meanings; the other flowers dim; the camera yaw stays the same for 4 s;
  - tapping a tulip moves the selection; tapping empty space brings the note back and the turning resumes after the idle pause;
  - dragging while selected orbits and keeps the highlight;
  - the hint shows after assembly and is gone after the first tap;
  - console clean.
- [ ] **Step 4: Run the suite**

Run: `cd web && npx vitest run --testTimeout=30000`
Expected: all pass.

- [ ] **Step 5: Commit** (after the user approves)

```bash
git add web/src/viewer/ web/b/index.html
git commit -m "feat(web): tap a flower to read its meaning"
```

---

### Task 6: Docs

**Files:**
- Modify: `docs/architecture/bouquet-viewer.md` (Status Complete, an "As shipped" section: the reveal contract as built, timings measured, the bench row, what is still open)
- Modify: `docs/architecture/ascii-engine.md` (a short "Partial reveal" section: the contract and that absent `reveal` changes nothing)
- Modify: `docs/architecture/ascii-bouquet.md` (Phase E ✅ with date, branch and link; target layout gains `bouquet/assemble.js` and the viewer modules)
- Modify: `docs/memory/2026-12-04-session.md` (Phase E section: the user's decisions, what was built, lessons, verification)

Follow `.claude/skills/serialize-context/SKILL.md` (date from `date +%Y-%m-%d`).

- [ ] **Step 1: Write the four edits.**
- [ ] **Step 2: Run the suite**

Run: `cd web && npx vitest run --testTimeout=30000`
Expected: all pass.

- [ ] **Step 3: Commit** (after the user approves)

```bash
git add docs/
git commit -m "docs: mark phase E complete and record the session"
```
