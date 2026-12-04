# Bouquet creator and share link Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A mobile-first, installable creator that builds a bouquet in six steps over a live ASCII preview and ends in a link that opens the bouquet on a bare recipient page.

**Architecture:** Vite becomes multi-page (`/`, `/create/`, `/b/`, `/lab/`). DOM-free modules carry the logic and are unit-tested in Node: Spotify parsing, the link codec, the draft store, step rules and shape thumbnails. Thin DOM modules (one per step, the creator shell, the recipient page) are checked with Playwright. The bouquet travels in the URL fragment as `1.<deflate-raw, base64url>`.

**Tech Stack:** vanilla JS ES modules with JSDoc, Vite, Vitest (Node environment), `vite-plugin-pwa` (dev dependency), Playwright MCP for browser checks.

**Spec:** `docs/architecture/bouquet-creator.md`

## Global Constraints

- `web/` has no runtime dependencies; `vite-plugin-pwa` is a dev dependency.
- `web/src/engine/`, `web/src/share/`, `web/src/creator/draft.js`, `web/src/creator/rules.js`, `web/src/creator/thumbs.js` and `web/src/ui/spotify.js` stay DOM-free (they run in Node).
- Links between pages are relative (`../b/`, `./create/`), never root-absolute, for the Phase G base path.
- Draft key `pyrrose:draft:v1`; save debounce about 300 ms and on `pagehide`; preview rebuild debounce about 150 ms, camera kept.
- Starter bouquet: 3 red roses, 3 baby's breath, 3 eucalyptus, kraft wrap, satin bow, round.
- Caps come from `LIMITS` in `schema.js`: 1–12 per entry, 30 stems, filler + greenery 24, vines 8, to/from 40, message 500 code points.
- Link URL: `<base>/b/#1.<data>`. Decoding never throws.
- No labels in the creator preview. Phone: preview about 40% of the viewport height; at 900 px and wider, preview left and steps right.
- Tap targets at least 44 px; focus moves to a step's heading when the step changes; hints and blockers in an `aria-live="polite"` region.
- Workflow: conventional commits; **do not commit without the user's go-ahead**. Each task ends by reporting and asking to commit with the given message. The user merges.
- `cd web && npm test` stays green after every task.

## Review Focus

- **Text pasted from a share sheet** ("Listen to this! https://open.spotify.com/track/…?si=…"): the track is still found. Test in Task 2.
- **A link made by today's build opened by a later build**: it must still decode to the same bouquet. A committed golden fragment is decoded in a test. Task 3.
- **Emoji and non-Latin text in the note**: the round trip through deflate and base64url is exact, and the counter counts code points as the schema does. Tests in Tasks 3 and 5.
- **`localStorage` that throws** (Safari private mode, quota): the creator still works, just without saving. Test in Task 4.
- **A second bouquet link pasted into an open `b/` tab** (only the fragment changes): the page shows the new bouquet. Playwright check in Task 7.

---

### Task 1: Multi-page site and the lab at `/lab/`

**Files:**
- Move: `web/index.html` → `web/lab/index.html` (update its script and style paths)
- Create: `web/index.html` (landing placeholder: title, one line, link `./create/`), `web/create/index.html`, `web/b/index.html` (stubs with a heading each)
- Modify: `web/vite.config.js` (`build.rollupOptions.input` for the four pages)

- [ ] **Step 1:** Make the moves and the config change.
- [ ] **Step 2: Run** `cd web && npm run build && ls dist dist/lab dist/create dist/b`. Expected: an `index.html` in each.
- [ ] **Step 3: Playwright:** `http://localhost:4173/lab/?mode=bouquet&preset=mixed` draws the bouquet with labels, and the console is clean; `/`, `/create/` and `/b/` load.
- [ ] **Step 4: Run** `npm test`. Expected: all pass.
- [ ] **Step 5: Stop.** Report and ask to commit as `feat(web): split into landing, creator, viewer and lab pages`.

### Task 2: Spotify track links

**Files:** Create `web/src/ui/spotify.js`; Test `web/test/spotify.test.js`.

**Interfaces:**
- Produces: `parseSpotifyTrack(text: string) → { ok: true, id: string } | { ok: false, reason: string }`, `embedUrl(id) → string`, `trackUrl(id) → string`.

- [ ] **Step 1: Write the failing tests:**
```js
const ID = '4uLU6hMCjMI75M1A2tKUQC';
it.each([
  `https://open.spotify.com/track/${ID}`,
  `https://open.spotify.com/track/${ID}?si=abc123`,
  `https://open.spotify.com/intl-de/track/${ID}`,
  `spotify:track:${ID}`,
  ID,
  `  Listen to this! https://open.spotify.com/track/${ID}?si=x  `,
])('finds the track in %s', (t) => expect(parseSpotifyTrack(t)).toEqual({ ok: true, id: ID }));
it.each(['album', 'playlist', 'artist', 'episode', 'show'])('rejects a %s link with a reason', (kind) => {
  const r = parseSpotifyTrack(`https://open.spotify.com/${kind}/${ID}`);
  expect(r.ok).toBe(false);
  expect(r.reason).toMatch(/only songs/i);
});
it.each(['', 'hello', `https://open.spotify.com/track/${ID.slice(1)}`, `https://example.com/track/${ID}`])
  ('rejects %j', (t) => expect(parseSpotifyTrack(t).ok).toBe(false));
it('builds the embed and track urls', () => {
  expect(embedUrl(ID)).toBe(`https://open.spotify.com/embed/track/${ID}`);
  expect(trackUrl(ID)).toBe(`https://open.spotify.com/track/${ID}`);
});
```
- [ ] **Step 2: Run** `npx vitest run test/spotify.test.js`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** in `web/src/ui/spotify.js`. Search the text for the first `open.spotify.com/…` URL or `spotify:` URI; the id is exactly 22 `[A-Za-z0-9]`. Reasons: "Only songs can be added, not albums, playlists or podcasts." and "That doesn't look like a Spotify song link."
- [ ] **Step 4: Run** the test. Expected: PASS. Then `npm test`.
- [ ] **Step 5: Stop.** Ask to commit as `feat(web): parse spotify track links`.

### Task 3: Share link codec

**Files:** Create `web/src/share/link.js`; Test `web/test/link.test.js`.

**Interfaces:**
- Consumes: `validateBouquet(input, catalogs)` from `bouquet/schema.js`.
- Produces: `LINK_VERSION = '1'`, `encodeBouquet(bouquet) → Promise<string>` (no `#`), `decodeBouquet(fragment: string, catalogs) → Promise<{ ok: true, bouquet } | { ok: false, reason: string }>` (a leading `#` is ignored).

- [ ] **Step 1: Write the failing tests:**
  - `round-trips a full bouquet`: the "mixed" preset plus a note and a song survives `encode`→`decode` with `toEqual`. The fragment starts with `1.` and matches `/^1\.[A-Za-z0-9_-]+$/`.
  - `draws the same grid after the round trip`: render the original and the decoded bouquet with `buildBouquet` at detail 0.5 into a 100×50 grid from a fixed camera; `toText` is equal.
  - `keeps emoji and non-Latin text exact`: a message of `'🌹 ありがとう — für dich'` round-trips exactly.
  - `decodes the golden link`: a fragment produced once in this task and committed as a constant in the test decodes to its committed bouquet JSON. The comment says: never regenerate; a failure means old links broke.
  - `rejects broken links with a reason`, each `ok: false` with a non-empty `reason` and no throw: `''`, `'2.abc'`, `'1.!!!'`, the valid fragment cut in half, a valid encoding of `'not json'`, and a valid encoding of `{ stems: [] }`.
  - `is short`: the round-trip bouquet's fragment is under 600 characters.
- [ ] **Step 2: Run** `npx vitest run test/link.test.js`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** with `CompressionStream('deflate-raw')` and `DecompressionStream`, JSON of the validated bouquet, and base64url without padding. Write the golden constant from the first passing encode.
- [ ] **Step 4: Run** the test, then `npm test`. Expected: PASS.
- [ ] **Step 5: Stop.** Ask to commit as `feat(web): pack a bouquet into a share link`.

### Task 4: Draft store

**Files:** Create `web/src/creator/draft.js`; Test `web/test/draft.test.js`.

**Interfaces:**
- Consumes: `validateBouquet`.
- Produces:
  - `STARTER` (bouquet input, as in Global Constraints) and `DRAFT_KEY = 'pyrrose:draft:v1'`.
  - `createDraftStore({ storage, catalogs, delay = 300 })` returns `{ get(), update(fn), subscribe(fn) → unsubscribe, reset(), flush() }`.
    - A draft is `{ step: number, visited: number, bouquet: object }`. `step` and `visited` are 0–5.
    - `update(fn)` gives `fn` a `structuredClone` and stores what it returns, or the mutated clone.
    - `flush()` saves now.
  - `hasDraft(storage) → boolean`.

- [ ] **Step 1: Write the failing tests** (`storage` is a `Map`-backed fake with `getItem`/`setItem`/`removeItem`; fake timers):
  - `starts from the starter bouquet`: `get()` gives `{ step: 0, visited: 0, bouquet: STARTER }`, and `STARTER` passes `validateBouquet`.
  - `saves after the debounce and restores`: after `update` and `vi.advanceTimersByTime(300)`, a new store on the same storage gives the same draft.
  - `flush saves at once`.
  - `notifies subscribers once per update`, and not after unsubscribing.
  - `replaces a corrupt or invalid stored draft`: `'{'`, `'null'`, and a draft whose bouquet has a count of 99 each give the starter draft.
  - `works when storage throws`: a storage whose methods throw; the store still updates and notifies, and nothing throws.
  - `reset gives a new starter draft and saves it`.
  - `hasDraft` is true only after a save.
- [ ] **Step 2: Run** `npx vitest run test/draft.test.js`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement.** Validate on load only; the steps keep the draft valid.
- [ ] **Step 4: Run** the test, then `npm test`. Expected: PASS.
- [ ] **Step 5: Stop.** Ask to commit as `feat(web): keep the creator draft on the device`.

### Task 5: Step rules and shape thumbnails

**Files:** Create `web/src/creator/rules.js`, `web/src/creator/thumbs.js`; Test `web/test/rules.test.js`.

**Interfaces:**
- Consumes: `LIMITS`, the catalogs, `buildBouquet`, `render`, `toHtml`.
- Produces (`rules.js`):
  - `stemTotal(b)`, `extrasTotal(b)`, `trailingTotal(b)`
  - `canIncrease(b, list: 'stems' | 'filler' | 'greenery' | 'trailing', index) → { ok, reason? }` and `canAdd(b, list) → { ok, reason? }`
  - `blocker(stepId, b) → string | null`; step ids are `shape`, `flowers`, `greenery`, `finishing`, `note`, `send`
  - `balanceHint(b, catalogs) → string | null` (flowers step) and `fillerHint(b, catalogs) → string | null` (greenery step)
  - `cascadeHint(b) → string | null`
  - `meaningLine(entry, catalogs) → string`
  - `describeBouquet(b, catalogs) → string`
  - `textLength(s) → number` (code points)
  - `SWATCHES = { wrap: string[5], ribbon: string[5] }`, each led by the catalog's `defaultColor`
- Produces (`thumbs.js`): `shapeThumb(bouquet, shape, catalogs, { cols = 24, rows = 12 }) → string`, an HTML `<pre>` from `toHtml`, rendered at detail 0.5 from a fixed 3/4 camera.

- [ ] **Step 1: Write the failing tests:**
  - **Caps:**
    - `canIncrease` is false at 12 in one entry, and false at 30 stems in total, with reasons "12 is the most for one kind" and "30 flowers is the most for one bouquet".
    - The same for filler + greenery at 24, and for vines at 8.
    - `canAdd('stems')` is false at 30.
  - **Blockers:** `blocker('flowers', { …STARTER, stems: [] })` is `'Add at least one flower'`; every other step returns null for `STARTER`.
  - **Hints:**
    - `balanceHint` with no focal flower names one (focal flowers come from the catalog `role`).
    - With 3 focal stems and fewer than 3 secondary stems it suggests "about twice as many"; at 6 secondary it is null.
    - `fillerHint` shows when filler is under 2× the focal stems, and is null otherwise.
    - `cascadeHint` shows for a cascade with no vines; it is null with a vine, and null for other shapes.
  - **Meaning:** `meaningLine({ flower: 'rose', color: 'red' })` is `'Red rose · romantic love'`. Lower-case the meaning after the dot, and use the colour meaning first.
  - **Description:** `describeBouquet(STARTER)` is `"3 red roses, 3 baby's breath, 3 eucalyptus, kraft paper, satin ribbon (bow)"`.
    - Plurals: ending in `y` → `ies`; `ranunculus`, `lavender` and extras unchanged; otherwise add `s`.
    - Wrap `none` → `bare stems`.
  - **Length:** `textLength('🌹ab') === 3`, matching what `validateBouquet` reports for `note.message`.
  - **Thumbnails:** `shapeThumb(STARTER, 'round')` starts with `<pre`; the round and cascade thumbnails differ; each takes under 150 ms in Node.
- [ ] **Step 2: Run** `npx vitest run test/rules.test.js`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** both modules.
- [ ] **Step 4: Run** the test, then `npm test`. Expected: PASS.
- [ ] **Step 5: Stop.** Ask to commit as `feat(web): add creator step rules and shape thumbnails`.

### Task 6: Shared labels UI (legend, accessible list, info card)

**Files:** Create `web/src/ui/labelsUi.js`; Modify `web/src/lab/main.js` (use it), `web/src/style.css` (only if selectors move).

**Interfaces:**
- Consumes: the view (`setLabels`, `setHighlight`, `overlay`, `labelMode`) and `groupObjects`.
- Produces: `createLabelsUi({ view, canvas, legend, a11yList, card })` returns:
  - `setBouquet(objects | null, { labels = true })`: builds the groups, the legend and the list, sets the canvas label, and closes the card
  - `onHover(hit, group)`, `onTap(hit, group)`: pass these to `createAsciiView`
  - `sync()`: call it from `onStats`

  The card keeps the element ids `info-name`, `info-sci`, `info-meaning`, `info-general` and `info-close`.

- [ ] **Step 1:** Move the code out of the lab without changing behaviour. This is a refactor: no new tests, and the existing suite must stay green.
- [ ] **Step 2: Run** `npm test`. Expected: all pass.
- [ ] **Step 3: Playwright** on `/lab/?mode=bouquet&preset=mixed`:
  - desktop: hover highlights, click opens the card, Escape closes it
  - phone: the legend shows, and a row opens the card
  - shuffle closes the card
  - console clean
- [ ] **Step 4: Stop.** Ask to commit as `refactor(web): share the labels ui between pages`.

### Task 7: Bare recipient page `/b/`

**Files:** Create `web/src/viewer/main.js`, `web/src/viewer/viewer.css`; Modify `web/b/index.html`.

**Interfaces:** Consumes `decodeBouquet`, `buildBouquet`, `createAsciiView`, `createLabelsUi`, `trackUrl`.

- [ ] **Step 1: Build the page:**
  - full-screen view with labels and the info card
  - under it, the note as plain text ("To Alex", the message, "From Sam") and a plain "Listen on Spotify" link to `trackUrl(id)`, each only when present
  - re-render on `hashchange`
  - a missing or broken link shows "This bouquet link is incomplete." with a link to `../create/`
- [ ] **Step 2: Playwright:**
  - encode the "mixed" preset with a note and a song in the page (`import('/src/share/link.js')`), then open `/b/#…` at desktop and phone size: the bouquet, labels, note and link show
  - tapping a flower opens the card
  - changing only the fragment to a second bouquet shows the second
  - `/b/` and `/b/#1.xyz` show the message
  - console clean
- [ ] **Step 3: Run** `npm test`. Expected: all pass.
- [ ] **Step 4: Stop.** Ask to commit as `feat(web): open a bouquet from its link`.

### Task 8: Creator shell, preview and the shape step

**Files:**
- Create: `web/src/creator/main.js` (store, preview, navigation), `web/src/creator/steps/shape.js`, `web/src/creator/creator.css`
- Modify: `web/create/index.html`
- Create: stubs for the other five steps, each exporting `{ id, title, render }` with a heading only

**Interfaces:**
- Consumes: `createDraftStore`, `blocker`, `describeBouquet`, `cascadeHint`, `shapeThumb`, `createAsciiView`, `buildBouquet`, `validateBouquet`.
- Produces: the step module contract `{ id, title, render(container, store, ctx) }`, where `ctx = { catalogs, announce(text) }`. `render` returns an optional cleanup function. The step order is `shape, flowers, greenery, finishing, note, send`.

- [ ] **Step 1: Build the shell:**
  - preview on top (or left at ≥ 900 px), labels off; rebuild debounced at 150 ms with the camera kept; the last valid scene stays if validation fails
  - footer with back, 6 dots and next
    - dots up to `visited` are buttons
    - next is disabled with the blocker text shown and announced
  - focus on the step heading after a step change
  - the canvas `aria-label` comes from `describeBouquet`
  - `pagehide` calls `flush`
- [ ] **Step 2: Build the shape step:** 4 options, each with its `shapeThumb`, its name and one line:
  - round: "full and even"
  - posy: "small and loose"
  - cascade: "a teardrop that trails down"
  - biedermeier: "rings of colour"

  The cascade hint shows when it applies.
- [ ] **Step 3: Playwright** at 390×844 and 1400×900:
  - picking a shape changes the preview without resetting a turned camera
  - next and back work, and the dots jump back
  - reload returns to the same step and shape
  - console clean
- [ ] **Step 4: Run** `npm test`. Expected: all pass.
- [ ] **Step 5: Stop.** Ask to commit as `feat(web): add the creator shell and shape step`.

### Task 9: Flowers step and greenery step

**Files:** Modify `web/src/creator/steps/flowers.js`, `web/src/creator/steps/greenery.js`, `web/src/creator/creator.css`.

**Interfaces:** Consumes `canIncrease`, `canAdd`, `balanceHint`, `fillerHint`, `meaningLine`, `blocker`.

- [ ] **Step 1: Flowers step:**
  - one row per entry: name, colour swatches, a labelled stepper ("Red roses, 3; increase"), remove, and `meaningLine` under it
  - "Add a flower" lists the 8 flowers with their meanings; adding one makes an entry with count 1 in the first colour
  - steppers disable at the caps and announce the reason
  - the balance hint shows when it applies
- [ ] **Step 2: Greenery step:**
  - three lists (greenery, filler, trailing vines); each item has its meaning and a stepper starting at 0
  - 0 removes the entry
  - caps as in the rules; the filler hint shows when it applies
- [ ] **Step 3: Playwright** at phone size:
  - add a tulip, change its colour, step to 12: the stepper stops, with the reason
  - remove all flowers: next is blocked with "Add at least one flower"
  - add ivy: it appears in the preview
  - console clean
- [ ] **Step 4: Run** `npm test`. Expected: all pass.
- [ ] **Step 5: Stop.** Ask to commit as `feat(web): add the flowers and greenery steps`.

### Task 10: Finishing, note and song, send; landing "continue"

**Files:** Modify `web/src/creator/steps/finishing.js`, `note.js`, `send.js`, `web/index.html`; Create `web/src/landing.js`.

**Interfaces:** Consumes `SWATCHES`, `parseSpotifyTrack`, `embedUrl`, `textLength`, `LIMITS`, `encodeBouquet`, `hasDraft`, `describeBouquet`.

- [ ] **Step 1: Finishing:**
  - wrap (kraft, tissue, none) with its swatches
  - ribbon (satin, twine, none) with its swatches, and bow or tails
  - accent toggles
  - "Shuffle", which sets a new random uint32 seed
- [ ] **Step 2: Note and song:**
  - to, from and message, with `textLength` counters ("12 / 500") and a hard stop at the limit
  - the Spotify field: a valid link shows the embed iframe (`embedUrl`, `loading="lazy"`); an invalid one shows its reason; clearing the field removes the song
- [ ] **Step 3: Send:**
  - the `describeBouquet` summary
  - "Copy link" (clipboard, with a "Copied" announcement)
  - "Share" only when `navigator.share` exists
  - "Open it" (new tab), linking to `new URL('../b/#' + fragment, location.href)`
  - the line "Anyone with this link can read your note."
  - "Start over" with `confirm`
- [ ] **Step 4: Landing:** "Make a bouquet" goes to `./create/`. With `hasDraft`, it says "Continue your bouquet" and adds a "Start over" that resets the draft, after a confirm, before going there.
- [ ] **Step 5: Playwright end to end** at 390×844:
  - starter → cascade → add tulips → add ivy → satin tails, pearls → a note with an emoji → a song link with `?si=`
  - send: copy the link (read the clipboard in the page) and open it in a new page; the same bouquet shows (compare `toText` from both pages at the same camera), with the note and the song link
  - tap a flower on `b/`: the card opens
  - console clean on both pages
- [ ] **Step 6: Run** `npm test`. Expected: all pass.
- [ ] **Step 7: Stop.** Ask to commit as `feat(web): finish the creator with note, song and share link`.

### Task 11: Install and offline

**Files:**
- Modify: `web/package.json` (devDependency `vite-plugin-pwa`), `web/vite.config.js`, the four HTML pages (manifest link and `theme-color`)
- Create: `web/public/icon.svg`, `web/public/icon-192.png`, `web/public/icon-512.png`, `web/public/icon-maskable-512.png`

- [ ] **Step 1: Make the icons:** an accent-red `@` on `#14110f`, drawn as `icon.svg`. Render the PNGs from it once in the browser with Playwright screenshots, and commit them. The maskable one keeps the glyph inside the central 80%.
- [ ] **Step 2: Configure the plugin:**
  - `registerType: 'autoUpdate'`
  - manifest:

    | Field | Value |
    | :- | :- |
    | `name`, `short_name` | `Pyrrose` |
    | `start_url` | `./create/` |
    | `scope` | `./` |
    | `display` | `standalone` |
    | `theme_color`, `background_color` | `#14110f` |
    | `icons` | the three PNGs |

  - Workbox precaches `**/*.{html,js,css,svg,png}`.
- [ ] **Step 3: Run** `npm run build`. Expected: `dist/sw.js` and `dist/manifest.webmanifest`.
- [ ] **Step 4: Playwright on `npm run preview`.** Port 4173 is taken by the dev server, so use the port Vite reports.
  - Load `/create/` and wait for `navigator.serviceWorker.ready`.
  - Go offline (`context.setOffline(true)`). `/create/` reloads with the draft, and a `b/` link made in Task 10 opens.
  - The manifest is valid in the Application panel equivalent: `fetch` it and check the fields.
- [ ] **Step 5: Run** `npm test`. Expected: all pass.
- [ ] **Step 6: Stop.** Ask to commit as `feat(web): install the creator and work offline`.

### Task 12: Docs and phase wrap-up

**Files:** Modify:
- `docs/architecture/bouquet-creator.md`: status Complete, plus what changed while building and why
- `docs/architecture/ascii-bouquet.md`: the Phase D row marked ✅ with the branch and a link; the target layout updated for `lab/`, `share/` and `viewer/`
- `docs/memory/2026-12-04-session.md`: a Phase D section
- `AGENTS.md`: the commands section, with the lab now at `/lab/`

- [ ] **Step 1: Update the docs**, following `.claude/skills/serialize-context/SKILL.md`.
- [ ] **Step 2: Run** `npm test`. Expected: all pass.
- [ ] **Step 3: Stop.** Ask to commit as `docs: mark phase D complete and record the session`.
