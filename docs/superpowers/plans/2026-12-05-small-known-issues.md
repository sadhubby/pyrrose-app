# Small Known Issues Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the seven small issues listed in `TODO.txt`: share fallbacks, the picture stutter and its cache, the recipient page's no-note space and Spotify timing, and the audit warnings.

**Architecture:** "What does share send" becomes a pure function the send step asks on every tap. The picture is drawn in a module worker (`bouquetPicture` already supports `OffscreenCanvas` when there's no `document`), with the page as fallback. The recipient page splits the note from the player and loads the player when the assembly ends. npm `overrides` patch the build tooling.

**Tech Stack:** vanilla JS ES modules, Vite module workers, Vitest, Playwright MCP, npm overrides.

**Spec:** `docs/architecture/small-known-issues.md`

## Global Constraints

- Refused-picture message, exactly: `That app didn't take the picture. Tap share again to send just the link.`
- Never more than one `navigator.share` call per tap.
- The phone panel under the bouquet keeps a fixed height in every case (the canvas never resizes on a tap).
- The Spotify player's space (152 px) is kept from the start; the iframe is added when the assembly ends, or straight away with reduced motion.
- Overrides: `glob` ≥ 14.0.6 and `minimatch` ≥ 11.0.8 under `workbox-build`; if the build or the precache list breaks, drop them and record why in `TODO.txt`.
- No change to how the picture or the pages look.
- Branch `fix/small-known-issues`. Conventional commits ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Stop after each task, report, ask before committing.

## Decisions this plan makes (the spec leaves them to the builder)

- **Share decision:** `shareAction({ url, file, pictureFailed, refused }) → 'wait' | 'both' | 'link'` in `web/src/share/message.js`, plus `REFUSED_PICTURE` there.
- **Worker:** `web/src/share/pictureWorker.js` imports the catalogs itself and answers `{ bouquet }` with `{ blob }` or `{ error }`. The page side is `makePicture(bouquet, catalogs) → Promise<Blob>` in `web/src/share/makePicture.js`: worker when `Worker` and `OffscreenCanvas` with a 2D context exist, else `bouquetPicture` on the page; a worker error also falls back to the page. The worker is terminated after each answer.
- **No note:** `hasNote(bouquet) → boolean` (note text or a song) exported from `web/src/viewer/note.js`; the page sets `main.dataset.note = 'none'` when false. Phone height then `max(22dvh, 11rem)`.
- **Player:** `showNote` keeps the text and reserves the player's space; `loadPlayer(el, song)` adds the iframe, called from the viewer's `finish()`.

## Review Focus

- **The share sheet cancelled by the user** (AbortError): nothing changes, no message, next tap shares both again. Test in Task 1.
- **Picture still drawing when share is tapped:** the button is disabled until the picture or its failure arrives (`'wait'`). Test in Task 1.
- **Worker fails to start or errors** (old Safari, a CSP, a crash): the picture is drawn on the page instead. Checked in Task 2 by forcing the fallback.
- **Leaving the send step while the worker draws:** the answer is ignored and the worker terminated. Checked in Task 2.
- **A song but no note text:** the page counts it as a note (keeps the player's space). Test in Task 3.

---

### Task 1: What share sends

**Files:**
- Modify: `web/src/share/message.js`, `web/src/creator/steps/send.js`
- Test: `web/test/message.test.js`

**Interfaces:**
- Produces: `shareAction({ url: string, file: File | null, pictureFailed: boolean, refused: boolean }) → 'wait' | 'both' | 'link'`; `REFUSED_PICTURE: string`.

- [ ] **Step 1: Write the failing tests** in `message.test.js`:
```js
describe('shareAction', () => {
  const file = {};
  it('waits for the link', () => expect(shareAction({ url: '', file, pictureFailed: false, refused: false })).toBe('wait'));
  it('waits while the picture is drawing', () => expect(shareAction({ url: 'u', file: null, pictureFailed: false, refused: false })).toBe('wait'));
  it('shares both when it can', () => expect(shareAction({ url: 'u', file, pictureFailed: false, refused: false })).toBe('both'));
  it('shares the link alone when the picture failed', () => expect(shareAction({ url: 'u', file: null, pictureFailed: true, refused: false })).toBe('link'));
  it('shares the link alone after an app refused the picture', () => expect(shareAction({ url: 'u', file, pictureFailed: false, refused: true })).toBe('link'));
});
it('says what to do after a refused picture', () => expect(REFUSED_PICTURE).toBe("That app didn't take the picture. Tap share again to send just the link."));
```
- [ ] **Step 2: Run** `cd web && npx vitest run test/message.test.js` → FAIL (not exported).
- [ ] **Step 3: Implement** `shareAction` and `REFUSED_PICTURE`. In `send.js`: track `pictureFailed` and `refused`; `ready()` disables share when `shareAction(...) === 'wait'`; the share handler makes exactly one `navigator.share` call: `'both'` → files + text; `'link'` → title + text. On a `'both'` failure that isn't `AbortError`, set `refused = true` and announce `REFUSED_PICTURE`. On the picture's failure set `pictureFailed = true` and call `ready()`. After a successful share, keep today's copy + `AFTER_SHARE`.
- [ ] **Step 4: Run the suite** `cd web && npx vitest run --testTimeout=30000 --maxWorkers=2` → all pass.
- [ ] **Step 5: Browser check** (local dev, private context, `navigator.share`/`canShare` stubbed by init script): share with files rejecting `NotAllowedError` → one call, the message announced, the next tap shares `{ title, text }`; an `AbortError` → no message, next tap shares files again; with `bouquetPicture` failing (stub `OffscreenCanvas`/`toBlob` to throw) → share enabled once the link exists, shares the link.
- [ ] **Step 6: Report and ask to commit** `fix(web): make share fall back to the link within a tap`

---

### Task 2: The picture in a worker

**Files:**
- Create: `web/src/share/pictureWorker.js`, `web/src/share/makePicture.js`
- Modify: `web/src/creator/steps/send.js` (use `makePicture`, terminate on leaving)

**Interfaces:**
- Consumes: `bouquetPicture(bouquet, catalogs, opts) → Promise<Blob>` (`web/src/share/drawPicture.js`).
- Produces: `makePicture(bouquet, catalogs, { signal? }) → Promise<Blob>`; an aborted signal terminates the worker and rejects with `AbortError`.

- [ ] **Step 1: Show the problem.** Local dev, private context, a `PerformanceObserver` for `longtask` added by init script. Open `/create/` with the "Mixed (30 stems)" bouquet as the draft, go to Send. Expected: a long task of several hundred ms while the picture draws. Note the number.
- [ ] **Step 2: Implement** the worker (`new Worker(new URL('./pictureWorker.js', import.meta.url), { type: 'module' })`) and `makePicture` with the feature test and fallbacks from Decisions. In `send.js`, pass an `AbortController` signal and abort it in the step's cleanup.
- [ ] **Step 3: Check it.** Same setup: no long task over 100 ms from the picture; the picture appears at 1080×1080 and looks the same as before (both paths call `bouquetPicture`). The high-detail flower shapes are no longer cached on the page (they were built in the worker). Force the fallback (init script deletes `OffscreenCanvas`): the picture still appears. Leave the step mid-draw: no error in the console.
- [ ] **Step 4: Build check.** `cd web && npm run build` → the worker is emitted under `dist/assets/` and listed in `dist/sw.js`'s precache; `npx vitest run --testTimeout=30000 --maxWorkers=2` → all pass.
- [ ] **Step 5: Report and ask to commit** `perf(web): draw the share picture in a background worker`

---

### Task 3: Recipient page: no-note space and Spotify timing

**Files:**
- Modify: `web/src/viewer/note.js`, `web/src/viewer/main.js`, `web/src/viewer/viewer.css`
- Test: `web/test/note.test.js` (create)

**Interfaces:**
- Produces: `hasNote(bouquet) → boolean`; `showNote(el, bouquet)` (text + reserved player space); `loadPlayer(el, song)`.

- [ ] **Step 1: Write the failing test** `note.test.js`:
```js
it('counts a note or a song as something to show', () => {
  expect(hasNote({})).toBe(false);
  expect(hasNote({ note: {} })).toBe(false);
  expect(hasNote({ note: { message: 'hi' } })).toBe(true);
  expect(hasNote({ note: { from: 'Sam' } })).toBe(true);
  expect(hasNote({ song: { spotifyTrackId: '4uLU6hMCjMI75M1A2tKUQC' } })).toBe(true);
});
```
- [ ] **Step 2: Run** `cd web && npx vitest run test/note.test.js` → FAIL.
- [ ] **Step 3: Implement.** `hasNote`; `showNote` reserves the player (a class giving it `height: 152px` when there's a song) without an iframe; `loadPlayer` adds the iframe; `main.js` sets `main.dataset.note = 'none'` when `!hasNote(bouquet)` and calls `loadPlayer` in `finish()`; CSS `.viewer[data-note="none"] .side { height: max(22dvh, 11rem); }` under the phone layout only.
- [ ] **Step 4: Run the suite** → all pass.
- [ ] **Step 5: Browser check** at 390×844: a bouquet with no note → shorter panel, tapping a flower shows the whole strip and the canvas height doesn't change (compare `canvas.getBoundingClientRect()` before and after). A bouquet with a song → no `open.spotify.com` request until the assembly ends; with reduced motion, straight away; the panel doesn't shift when the player arrives. Desktop at 1100 wide unchanged.
- [ ] **Step 6: Report and ask to commit** `fix(viewer): fit the panel to a bouquet without a note and load Spotify after the assembly`

---

### Task 4: Audit warnings

**Files:**
- Modify: `web/package.json` (`overrides`), `web/package-lock.json`

- [ ] **Step 1:** Note the current precache count: `grep -o '"url":"[^"]*"' dist/sw.js | wc -l` after `npm run build`.
- [ ] **Step 2:** Add `"overrides": { "workbox-build": { "glob": "^14.0.6", "minimatch": "^11.0.8" } }` (and for `glob`'s own `minimatch` if `npm ls` still shows a vulnerable one), then `npm install`.
- [ ] **Step 3: Check.** `npm audit` → 0 vulnerabilities; `npm run build` succeeds; the precache count matches Step 1; `npx vitest run --testTimeout=30000 --maxWorkers=2` passes; the built site (`npx vite preview --port 4180`) registers its service worker and loads `/create/` offline after one visit. If any check fails, revert and record why in `TODO.txt`.
- [ ] **Step 4: Report and ask to commit** `build(web): patch glob and minimatch in the build tooling`

---

### Task 5: Docs

**Files:**
- Modify: `docs/architecture/small-known-issues.md` (Status Complete, "As shipped"), `docs/architecture/bouquet-sharing.md` and `docs/architecture/bouquet-viewer.md` (the changed behaviour), `TODO.txt` (remove fixed items), `docs/memory/2026-12-04-session.md`

- [ ] **Step 1:** Record what shipped, changes made while building and why, and what's still open.
- [ ] **Step 2: Final whole-branch review**, report, ask to commit `docs: record the small fixes`. Tell the user merging publishes the site.
