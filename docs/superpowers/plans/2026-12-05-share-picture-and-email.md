# Share as a Picture and Email Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A bouquet leaves the creator as a picture of itself plus its link (share sheet on phones, save picture and copy link on computers), with an "Email it" mail link and a fixed preview card for bare links.

**Architecture:** DOM-free layout and wording live in `web/src/share/picture.js` and `web/src/share/message.js`, tested in Node. A thin browser module, `web/src/share/drawPicture.js`, renders the bouquet with the existing engine into a canvas and returns a PNG blob. The creator's send step makes the picture when it opens and picks its buttons by what the device can share. A tiny Vite plugin writes the preview-card tags into the pages at build time.

**Tech Stack:** Vanilla JS ES modules with JSDoc, Vite 8, Vitest (Node environment), Playwright MCP for browser checks.

**Spec:** `docs/architecture/bouquet-sharing.md`

## Global Constraints

- `web/src/engine/`, `web/src/bouquet/` and the new `share/picture.js` and `share/message.js` stay DOM-free (they run in Node).
- No runtime dependencies.
- The link format and the bouquet a link decodes to do not change.
- The note, the song and the recipient's name never appear in the picture, the share text or the email.
- Picture: 1080 × 1080 PNG; background `#14110f`; title `#f0e4ce`, weight 600, 46 px, monospace (`FONT_FAMILY`); footer `pyrrose`, `#7d7266`, 22 px; bouquet at yaw 0.6, pitch 0.42, about 11 px characters, detail 2.
- Exact copy:
  - title `A bouquet from ${from}` / `A bouquet for you` (today's `cardTitle`)
  - share text `${title}: ${url}`
  - after sharing: `The link is copied too. If it didn't come through, paste it under the picture.`
  - email subject `${title}`; body `${title}`, blank line, `${url}`, blank line, `Open it to see the bouquet turn and read what each flower means.`
  - next to "email it": `Attach the saved picture if you'd like it in the email too.`
  - buttons `share`, `copy link`, `save picture`, `email it`, `open it`
  - file name `bouquet-from-<name>.png`, or `bouquet.png`
  - preview card title `A bouquet for you` on `/b/`, `Pyrrose: make a bouquet` on `/` and `/create/`
- Workflow: conventional commits ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; stop after each task, report, and ask before committing.

## Decisions this plan makes (the spec leaves them to the builder)

- **`cardTitle` moves** to `bouquet/words.js` (DOM-free), because `viewer/reveal.js` reads `window` when it loads. `reveal.js` imports it from there; `viewer/main.js` keeps working through `reveal.js`'s re-export.
- **Framing is two renders.** Render at the page's framing distance × 0.85 (the approved sample), measure the drawn outline, scale the distance once so the outline's height is 90% of the band (or its width 96%, whichever is tighter), and render again.
- **Centring keeps the outline inside the band.** The bouquet is centred horizontally on its ink. If that would push the outline past either side of the band, it is moved back just far enough to fit.
- **Detail is capped by the point budget.** Detail 2 unless the bouquet's point count would pass `POINT_BUDGET`, then the next level down that fits (`DETAIL_LEVELS`).
- **The card image comes from a lab button** ("save card image") that draws the "Classic red" preset at 1200 × 630, so the committed PNG can be remade.
- **The site address build setting is `SITE_URL`** (an environment variable read in `vite.config.js`).

## Review Focus

- **A sender name with emoji, or 40 characters long:** the title shrinks to fit inside the side margins; an emoji-only name gives the file name `bouquet.png`. Tests in Task 1.
- **A one-sided bouquet** (a cascade, or greenery all on one side): ink centring never pushes the outline out of the band. Test in Task 1.
- **Leaving or changing the bouquet while the picture is still being made:** no late write into a step that has gone, and the picture shown always matches the current bouquet. Playwright check in Task 3.
- **The share sheet cancelled, or refusing files:** cancelling says nothing; a refusal falls back to sharing the link alone. Playwright check in Task 3 (stubbed `navigator.share` and `navigator.canShare`).
- **The biggest bouquet** (30 stems, every extra): the picture is ready in under 2 s on a desktop and stays under the point budget. Playwright check in Task 2.

---

### Task 1: Picture layout and title, DOM-free

**Files:**
- Create: `web/src/share/picture.js`
- Modify: `web/src/bouquet/words.js` (add `cardTitle`), `web/src/viewer/reveal.js` (import and re-export it)
- Test: `web/test/picture.test.js`, `web/test/words.test.js`

**Interfaces:**
- Produces:
  - `cardTitle(from?: string): string` in `bouquet/words.js`
  - `pictureLayout(width: number, height: number): { width, height, band: { top, bottom, left, right }, titleY, footerY, titleSize, footerSize, cellSize }`. For 1080 × 1080: band `{ top: 130, bottom: 1000, left: 40, right: 1040 }`, `titleY` 56, `footerY` 1028, `titleSize` 46, `footerSize` 22, `cellSize` 11. Other sizes scale these by `height / 1080`, with the band's sides at `40 × scale` from each edge.
  - `inkBox(grid: { W, H, invZ }): { c0, c1, r0, r1, inkCol } | null`: the outline in cells, and the mean of `col + 0.5` over drawn cells. `null` when nothing is drawn.
  - `framingFactor(box, cols: number, rows: number): number`: multiply the camera distance by this. `max(boxRows / (0.9 × rows), boxCols / (0.96 × cols))`.
  - `placeBouquet(box, cellW: number, cellH: number, band): { ox: number, oy: number }`: the pixel offset of cell (0, 0).
  - `fitTitleSize(measure: (text: string, size: number) => number, text: string, maxWidth: number, start = 46, min = 20): number`
  - `pictureFileName(from?: string): string`

- [ ] **Step 1: Write the failing tests**

`picture.test.js`, using small hand-made grids (`invZ` as a `Float32Array` with 1 where drawn):
- `pictureLayout(1080, 1080)` equals the values above; `pictureLayout(1200, 630).band.top` is `130 × 630 / 1080` rounded to the nearest pixel.
- `inkBox` of an empty grid is `null`; for a 10 × 4 grid with cells drawn at columns 2–3 on every row and column 9 on row 0, `c0` 2, `c1` 9, `r0` 0, `r1` 3, `inkCol` ≈ `(2.5 × 4 + 3.5 × 4 + 9.5) / 9`.
- `framingFactor` with a box 45 rows tall in a 100-row grid gives `0.5`; one 98 columns wide in a 100-column grid with only 10 rows tall gives `98 / 96`.
- `placeBouquet` centres the ink: the ink's pixel x (`ox + inkCol × cellW`) equals the band's middle, and the outline's middle row equals the band's middle y.
- **Review Focus:** `placeBouquet` with the ink far to one side (columns 0–1 dense, one cell at column 60, band 64 cells wide) keeps `ox + c1 × cellW + cellW ≤ band.right` and `ox + c0 × cellW ≥ band.left`.
- **Review Focus:** `fitTitleSize` with `measure = (t, s) => t.length × s × 0.6` returns 46 for `A bouquet from Sam` in 1000 px, and for a 40-character name returns the largest size ≤ 46 whose width ≤ 1000 (never below 20).
- `pictureFileName('Sam')` is `bouquet-from-sam.png`; `'Mary Jane O\'Neil'` gives `bouquet-from-mary-jane-o-neil.png`; **Review Focus:** `'🌸🌸'`, `''` and `undefined` give `bouquet.png`.

`words.test.js` gains: `cardTitle('Sam')` is `A bouquet from Sam`; `cardTitle()` and `cardTitle('')` are `A bouquet for you`.

- [ ] **Step 2: Run the tests to see them fail**

Run: `cd web && npx vitest run test/picture.test.js test/words.test.js --testTimeout=30000`
Expected: FAIL. `picture.js` can't be found, and `cardTitle` is not exported from `words.js`.

- [ ] **Step 3: Implement**

Write `share/picture.js` with the signatures above. Move `cardTitle` into `bouquet/words.js`. Change `viewer/reveal.js` to `import { cardTitle } from '../bouquet/words.js'` and `export { cardTitle }`.

- [ ] **Step 4: Run the tests, then the whole suite**

Run: `cd web && npx vitest run --testTimeout=30000`
Expected: every test passes.

- [ ] **Step 5: Report and ask to commit** `feat(share): lay out a bouquet picture`

---

### Task 2: Draw the picture

**Files:**
- Create: `web/src/share/drawPicture.js`

**Interfaces:**
- Consumes: everything Task 1 produces; `buildBouquet`, `createCamera`, `frameDistance`, `createGrid`, `render`, `buildPaletteCss`, `charAt`, `RAMPS`, `FONT_FAMILY`, `BACKGROUND`, `DETAIL_LEVELS`, `POINT_BUDGET`.
- Produces:
  - `drawBouquetPicture(canvas: HTMLCanvasElement | OffscreenCanvas, bouquet, catalogs, { width = 1080, height = 1080 } = {}): void`
  - `bouquetPicture(bouquet, catalogs, opts?): Promise<Blob>` (PNG)

- [ ] **Step 1: Implement `drawBouquetPicture`**

Do these in order:
1. Lay out with `pictureLayout`.
2. Build the scene at the capped detail level.
3. Make the grid for the band at `cellSize`, with the cell width measured from `FONT_FAMILY`.
4. Render twice, as in the framing decision.
5. Draw the cells in runs of one colour per row, as `asciiCanvas` does.
6. Draw the title, sized with `fitTitleSize`, then the footer.

`bouquetPicture` creates the canvas, draws, and returns `canvas.toBlob` (or `convertToBlob`) as PNG.

- [ ] **Step 2: Browser check**

With `npm run dev`, use Playwright on `/create/` to import the module and draw these three bouquets:
- the approved sample bouquet (3 red roses, 3 yellow tulips, 2 white daisies, 4 baby's breath, 3 eucalyptus, kraft, satin bow, from Sam)
- 1 rose with no wrap and no ribbon
- the lab's "Bridal cascade" preset

For each, read the pixels (`getImageData`) and check:
- the title's ink middle and the footer's ink middle are within 6 px of 540
- the bouquet's ink middle is within 6 px of 540, unless the band clamp applies
- the bouquet's outline stays inside the band
- the outline's height is 85–92% of the band's height, or its width is the tighter limit

Save the sample's PNG to `.playwright-mcp/` and look at it next to the approved sample.

- [ ] **Step 3: Review Focus check: the biggest bouquet**

Draw the lab's "Mixed (30 stems)" preset with every extra. Expected: under 2 s from call to blob on the desktop, and a scene under `POINT_BUDGET` points.

- [ ] **Step 4: Report and ask to commit** `feat(share): draw a bouquet as a picture`

---

### Task 3: The send step: share, save, email

**Files:**
- Create: `web/src/share/message.js`
- Modify: `web/src/creator/steps/send.js`, `web/src/creator/creator.css`
- Test: `web/test/message.test.js`

**Interfaces:**
- Consumes: `bouquetPicture`, `pictureFileName`, `cardTitle`, `encodeBouquet`.
- Produces:
  - `shareText(title: string, url: string): string`
  - `mailtoHref(title: string, url: string): string`: `mailto:?subject=…&body=…`, encoded with `encodeURIComponent`, lines joined with `\r\n`
  - `AFTER_SHARE`, `EMAIL_HINT`: the exact copy strings

- [ ] **Step 1: Write the failing tests**

`message.test.js`:
- `shareText('A bouquet from Sam', 'https://x/b/#1.abc')` is `A bouquet from Sam: https://x/b/#1.abc`.
- `mailtoHref` starts with `mailto:?subject=A%20bouquet%20from%20Sam&body=`.
- Its decoded body is exactly the title, a blank line, the url, a blank line, then `Open it to see the bouquet turn and read what each flower means.`, all joined by `\r\n`.
- A title with `&`, `?` and `#` (`A bouquet from Sam & Jo?#`) round-trips through `decodeURIComponent` of the subject unchanged.
- The url in the body stays one piece; its `#` is encoded.
- Neither output contains the note's text when built from a bouquet with a note.

- [ ] **Step 2: Run the tests to see them fail**

Run: `cd web && npx vitest run test/message.test.js --testTimeout=30000`
Expected: FAIL, because `message.js` can't be found.

- [ ] **Step 3: Implement `message.js`, then the send step**

`send.js`:
- When the step opens, make the link and the picture together, behind the existing `alive` guard.
- Show the picture as a small `<img class="picture">` (object URL, revoked when the step closes) above the link field.
- `canShareFiles` is `navigator.canShare?.({ files: [file] })` once the picture exists. Choose the buttons by the spec's table.
- **share:** `navigator.share({ files: [file], text: shareText(title, url) })`. Then copy the link and announce `AFTER_SHARE`.
  - An `AbortError` (cancelled) does nothing.
  - Any other error falls back to `navigator.share({ title, text: shareText(title, url) })`, the link alone.
- **save picture:** an `<a download={pictureFileName(from)}>` pointing at the picture's object URL.
- **email it:** an `<a href={mailtoHref(title, url)}>`, with `EMAIL_HINT` beside it in the step's faint style.
- Delete the stale "Email comes with the backend" comment.

`creator.css`: `.picture` is at most 160 px wide, square, with the line colour as its border.

- [ ] **Step 4: Run the whole suite**

Run: `cd web && npx vitest run --testTimeout=30000`
Expected: every test passes.

- [ ] **Step 5: Browser checks**

Run each of these at 390 × 844 and at 1400 × 900, on `/create/` with a built bouquet, at the send step:
- **The picture appears.** It matches the preview bouquet, and the link field fills in.
- **The buttons fit the device.** With real Chromium (no file sharing) the buttons are copy link, save picture, email it and open it. With `navigator.canShare` and `navigator.share` stubbed to accept files, they are share, copy link, email it and open it.
- **Share passes the right things.** It calls the stub with one PNG file and the share text, copies the link, and announces `AFTER_SHARE`.
- **Review Focus: cancel and refusal.**
  - A stub that rejects with `AbortError` announces nothing.
  - A stub that rejects files with `NotAllowedError` triggers a second call with no files.
- **Save picture downloads the PNG.** Playwright's download event has the name `bouquet-from-sam.png`.
- **Email it is correct.** Its `href` equals `mailtoHref(title, url)`.
- **Review Focus: leaving or changing mid-picture.**
  - Go back a step while the picture is being made, then come back: no errors in the console, and one picture.
  - Change the bouquet and return to send: the picture shows the new bouquet.

- [ ] **Step 6: Report and ask to commit** `feat(web): send a bouquet as a picture with its link`

---

### Task 4: The fixed preview card

**Files:**
- Create: `web/scripts/previewTags.js`, `web/public/card.png` (from the lab button)
- Modify: `web/vite.config.js`, `web/lab/index.html` and `web/src/lab/main.js` (the button)
- Test: `web/test/previewTags.test.js`

**Interfaces:**
- Consumes: `drawBouquetPicture` (1200 × 630), the lab's `PRESETS`.
- Produces: `previewTags({ title: string, description: string, siteUrl?: string, path: string }): string`, the `<meta>` tags as HTML.

- [ ] **Step 1: Write the failing tests**

`previewTags.test.js`:
- With `siteUrl: 'https://example.org/pyrrose/'` and `path: 'b/'`, the output has `og:title`, `og:description`, `og:type` `website` and `twitter:card` `summary_large_image`.
- It also has `og:image` `https://example.org/pyrrose/card.png`, `og:image:width` 1200, `og:image:height` 630, and `og:url` `https://example.org/pyrrose/b/`.
- Without `siteUrl` there is no `og:image`, `og:url` or `twitter:image`, and `twitter:card` is `summary`.
- A title with `"` and `<` is escaped.

- [ ] **Step 2: Run the tests to see them fail**

Run: `cd web && npx vitest run test/previewTags.test.js --testTimeout=30000`
Expected: FAIL, because `previewTags.js` can't be found.

- [ ] **Step 3: Implement**

Write `previewTags.js`. In `vite.config.js`, a plugin's `transformIndexHtml` inserts the tags before `</head>`, using `process.env.SITE_URL`. The title and path come from the page:

| Page | Title | Path |
| :- | :- | :- |
| `/b/` | `A bouquet for you` | `b/` |
| `/` | `Pyrrose: make a bouquet` | (none) |
| `/create/` | `Pyrrose: make a bouquet` | `create/` |

The description is `Live 3D ASCII flowers, made for you.` on `/b/`, and `Make a bouquet of living ASCII flowers and send it.` on the other two.

The lab gets a "save card image" button. It draws the "Classic red" preset at 1200 × 630 and downloads `card.png`. Commit that file to `web/public/`.

- [ ] **Step 4: Run the whole suite, then build**

Run: `cd web && npx vitest run --testTimeout=30000 && npm run build && grep -c 'og:' dist/b/index.html && SITE_URL=https://example.org/pyrrose/ npm run build && grep -o 'og:image" content="[^"]*' dist/b/index.html`
Expected: tests pass. The first build has `og:` tags but no `og:image`. The second prints `og:image" content="https://example.org/pyrrose/card.png`.

- [ ] **Step 5: Look at `card.png`** and check it reads as a bouquet, with a centred title, in a landscape picture.

- [ ] **Step 6: Report and ask to commit** `feat(web): give every link a preview card`

---

### Task 5: Docs and final check

**Files:**
- Modify: `docs/architecture/bouquet-sharing.md` (Status Complete, an "As shipped" section with any changes made while building and why), `docs/architecture/ascii-bouquet.md` (tick Phase F, with branch and date)
- Create: `docs/memory/2026-12-05-session.md` if none exists for the day, otherwise add to it

- [ ] **Step 1: Full suite and build**

Run: `cd web && npx vitest run --testTimeout=30000 && npm run build`
Expected: everything passes, and the build succeeds.

- [ ] **Step 2: End-to-end on the built site**

Run `npx vite preview --port 4180`. Then:
1. Make a bouquet on `/create/` at phone width and reach send.
2. Check the picture and buttons.
3. Open the link: the recipient page shows the same bouquet.

- [ ] **Step 3: Update the docs** as listed above.

- [ ] **Step 4: Final whole-branch review**, then report, listing the real-phone checks only the user can do:
- the share sheet with iMessage and WhatsApp
- the clipboard after sharing on iOS Safari
- "Email it" in their mail app

- [ ] **Step 5: Ask to commit** `docs: mark phase F complete and record the session`
