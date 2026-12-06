# Bouquet creator (Phase D)

Status: Complete
Last updated: 2026-12-06

## Overview

The creator is where someone makes a bouquet to give. They will mostly be on
a phone. A live ASCII preview stays pinned at the top while they go through
six steps below it, one screen at a time: shape, flowers, greenery and vines,
finishing, note and song, send. The draft saves on the device as they go, the
creator installs to the home screen, and it ends with a link. The link opens
the bouquet on a bare recipient page.

Phase D is done when a bouquet built on a phone can be opened from its link.

## Goals, non-goals, anti-goals

Goals:
- Make a bouquet on a phone in a few minutes, step by step, seeing it change
  with every choice.
- Learn the meanings while choosing: each flower, colour and extra shows its
  meaning where it is picked.
- Never lose a draft: closing the tab, reloading or going offline keeps it.
- Share by link, with no server and no account.
- Install to the home screen and work offline.

Non-goals (later phases):
- Email, Turnstile, Supabase and short links (Phase E).
- The recipient page's reveal, message styling and Spotify embed (Phase F).
  `b/` stays bare in Phase D.
- Several saved drafts, accounts, editing a bouquet after sending.

Anti-goals (a failure even if it works):
- A link that opens a different bouquet from the one in the preview.
- A lost draft.
- A blocked step that doesn't say why.
- A preview that jumps, resets its camera or freezes while choices change.
- A creator that reads like a settings form instead of making something.

## Approaches

**How the link carries the bouquet** (user chose A):
- **A. The bouquet is inside the link.** It is compressed into the URL's
  fragment (the part after `#`). This works today without a server, and can
  stay later as "share without email". Anyone who sees the link can read the
  note.
- B. A pretend local backend. Short codes, but links open only on the device
  that made them until Phase E.
- C. Build the Phase E backend first. Real short links, but more setup now.

**How the steps are laid out** (user chose A, after mockups):
- **A. One step at a time**, with back and next. The most guided, and the
  preview gets the most room.
- B. One long page that scrolls under the preview.
- C. Tabs along the bottom, in any order.

**How the code is built** (user chose 1):
- **1. Plain modules, one per step.** One draft store, and each step draws
  its screen from it. This matches the lab and has no runtime dependency.
- 2. Custom elements, one per step. Self-contained, but more boilerplate for
  reuse the creator doesn't need.
- A UI library (Preact, Lit) was ruled out: `web/` has no runtime
  dependencies.

## Design

### Pages

Vite becomes multi-page (`build.rollupOptions.input`):

| Path | Page |
| :- | :- |
| `/` | landing: one line on what Pyrrose is, "Make a bouquet", and "Continue your bouquet" when a draft exists |
| `/create/` | the creator |
| `/b/#…` | the bare recipient page |
| `/lab/` | the engine lab, moved from `/` unchanged |

Links between pages are relative, so the GitHub Pages base path in Phase G
needs no rewrite.

### Draft (`web/src/creator/draft.js`)

- The draft is bouquet input in the v2 format, plus the current step:
  `{ step, bouquet }`.
- It is stored in `localStorage` under `pyrrose:draft:v1` after every change
  (debounced to about 300 ms, and on `pagehide`).
- On load it is validated with `validateBouquet`. A corrupt or invalid
  draft is replaced by a new one; the user is not shown an error for it.
- A new draft starts from a small starter bouquet, not an empty one, so the
  preview has something to show on step 1: 3 red roses, 3 baby's breath,
  3 eucalyptus, kraft wrap, satin bow, round. Everything can be removed.
- The store has `get()`, `update(fn)` and `subscribe(fn)`. Steps change the
  draft only through `update`.
- "Start over" (on step 6, and on the landing page) asks first, then makes a
  new draft.

### Preview

- `createAsciiView` at the top, fed by `buildBouquet` from the draft. Labels
  are off: the preview is small on a phone, and meanings are shown in the
  steps instead.
- On a draft change the scene is rebuilt after a short debounce (about
  150 ms), keeping the camera, so turning the bouquet and then changing a
  colour doesn't reset the view.
- An invalid draft (for example a count over a cap) never reaches the
  preview: the steps prevent it, and if it happens anyway the last valid
  bouquet stays on screen.
- Height: about 40% of the viewport on a phone. On wide screens (900 px and
  up) the preview is on the left and the steps on the right.
- **Paper** (2026-12-06): a "cream paper / night" switch sits above
  back/next on every step and recolours the page, preview, thumbnails and
  picture; see `cream-paper-theme.md`.
- The canvas `aria-label` describes the bouquet in words ("3 red roses,
  3 baby's breath, eucalyptus, kraft wrap, satin bow").

### Steps (`web/src/creator/steps/*.js`)

Each step is a module with `{ id, title, render(container, draft), blocker(bouquet) }`.
`blocker` returns null or a sentence saying what is missing; next is
disabled and shows that sentence. The footer has back, six step dots (tap a
dot to jump to a step already visited), and next.

1. **Shape**: round, posy, cascade, Biedermeier. Each option has a small
   ASCII thumbnail of the current draft in that shape, plus one line on what
   the shape is ("a teardrop that trails down"). Cascade with no trailing
   vines gets a hint: "add a vine in step 3 for the trailing look".
2. **Flowers**: the draft's flower entries, each with:
   - name, colour swatches (the flower's colours), a count stepper and a
     remove button
   - the meaning under it: the colour's meaning when it has one, otherwise
     the flower's ("Red rose · romantic love")
   - "Add a flower" opens a list of every flower in the catalog with its meaning.
   - Steppers stop at 12 per entry and 30 stems in total, and say so.
   - A soft hint from the research rule of thumb (1–3 focal flowers, about
     twice as many secondary, filler about 3× focal). It never blocks.
   - Blocker: no flowers ("Add at least one flower").
3. **Greenery and vines**: three short lists (greenery, filler, trailing
   vines), each item with its meaning and a count stepper. Caps from
   `LIMITS` (filler + greenery 24, vines 8).
4. **Finishing**:
   - wrap: kraft, tissue or none, with 5 colour swatches
   - ribbon: satin, twine or none, with 5 colour swatches, and bow or tails
   - accents: pearls, brooch, charm, each on or off
   - "Shuffle": a new seed, so the same choices are arranged differently
5. **Note and song**:
   - to, from and message, with character counts (40 / 40 / 500)
   - a field for a Spotify track link. A valid link shows the Spotify embed
     as a preview. Album, playlist and podcast links get a sentence saying
     only songs work.
   - Both are optional.
6. **Send**:
   - a one-line summary of the bouquet
   - "Copy link", and "Share" where the browser has the share sheet
   - "Open it" to see the recipient page in a new tab
   - a short note that anyone with the link can read the message
   - "Start over"
   - Email arrives in Phase E; nothing about it shows yet.

### Link (`web/src/share/link.js`, DOM-free)

- `encodeBouquet(bouquet) → Promise<string>`: the validated bouquet as JSON,
  compressed with `deflate-raw` (`CompressionStream`, in browsers, Node and
  Deno), then base64url, prefixed with the format version: `1.<data>`.
- `decodeBouquet(fragment) → Promise<{ ok, bouquet, errors }>`: the reverse,
  then `validateBouquet`. A wrong version, bad base64, failed inflate, bad
  JSON or an invalid bouquet each give `ok: false` with a reason; nothing
  throws.
- The URL is `/b/#1.<data>`. The fragment is never sent to a server, so the
  note doesn't reach server logs. The seed and layoutVersion travel with it,
  so the recipient sees exactly the preview's arrangement.
- Size measured: a 9-flower cascade with every extra and a 500-character
  note is about 420 characters.

### Spotify (`web/src/ui/spotify.js`, DOM-free)

- `parseSpotifyTrack(text) → { ok: true, id } | { ok: false, reason }`.
  Accepts `https://open.spotify.com/track/<id>` (with `?si=…` and an
  `intl-xx/` segment), `spotify:track:<id>` and a bare 22-character id.
  Rejects album, playlist, artist, episode and show links with a reason,
  and anything else.
- `embedUrl(id)` gives `https://open.spotify.com/embed/track/<id>`.

### Recipient page, bare (`/b/`)

- Decodes the fragment and draws the bouquet full screen with labels and
  the info card, as in the lab.
- Shows the note as plain text and a plain "Listen on Spotify" link, so the
  whole round trip can be checked. Styling, the reveal and the embed are
  Phase F.
- A missing or broken link shows one sentence ("This bouquet link is
  incomplete") and a link to make one.
- The labels, legend and info-card code moves out of the lab into a shared
  module, used by both the lab and `b/`.

### Install and offline

- `vite-plugin-pwa` (dev dependency): a manifest (name Pyrrose, start URL
  `/create/`, standalone, theme and background `#14110f`) and a service
  worker that precaches every page.
- Because a link carries the whole bouquet, `b/` links open offline too once
  the app has been visited.
- Icons: a `@` in the accent red on the dark background, at 192 and 512 px,
  plus a maskable one.

### Accessibility

- Moving to a step puts focus on its heading.
- Tap targets are at least 44 px.
- Steppers are labelled ("Red roses, 3; increase").
- Errors and hints are announced (`aria-live="polite"`).
- `prefers-reduced-motion` already stops the preview's auto-rotate.

## Tests

- **Draft:** saves and restores; a corrupt or invalid stored draft gives a
  new starter draft; `update` notifies subscribers.
- **Link:** encode then decode gives the same bouquet, and the same ASCII
  grid from a fixed camera. Garbage, a wrong version, a truncated link and an
  invalid bouquet all give `ok: false` with a reason.
- **Spotify:** the accepted forms above; album, playlist, episode and
  artist links rejected; ids of the wrong length rejected.
- **Steps:** blockers (no flowers), caps (steppers stop at 12 and at 30 in
  total), the hint, and the cascade hint, tested on the step logic without
  a browser.
- **Playwright, phone size:** build a bouquet through all 6 steps, add a
  vine, a ribbon and a song; copy the link and open it in a new page; orbit,
  tap a flower, check the info card. Reload mid-way: the draft and step come
  back. Desktop size: the two-column layout. Console clean.
- **Offline:** after one visit, with the network off, `/create/` and a `b/`
  link still load.

## As shipped

Built on `feat/bouquet-creator-and-share-link` (2026-12-05). Where the code
differs from the design above, this section wins.

### Changes made while building, and why

- **A cascade always has a vine.** The schema refuses a cascade with no
  trailing vine, and an invalid draft is dropped on reload. Picking cascade
  with no vines adds 2 ivy (`withShape`), and the vines step won't take a
  cascade's last vine away (`canDecrease`). The cascade hint now points to
  step 3 instead of asking for a vine. Found when the preview stayed round
  after picking cascade, and a reload lost the draft.
- **The draft holds the validated bouquet**, with defaults filled and the
  seed fixed from the start, not raw input. Steps read `wrap.color` and so on
  directly, and the arrangement only changes on "shuffle".
- **Preview rebuilds** re-centre on the new bouquet and keep the sender's
  angle; the zoom is kept as a ratio of the framed distance.
- **Steppers at a limit** are `aria-disabled`, not `disabled`: a disabled
  button drops keyboard focus, and moving focus to the other side made
  repeated Enter count back down.
- **One flower, one colour, one row:** a colour another row of the same
  flower uses is disabled, and "add a flower" takes the first free colour.
- **`createLabelsUi(...).attach(view)`:** the view needs the UI's hover and
  tap handlers when it is created, so the view is attached afterwards.
- **Links over 8192 characters are refused**, so a crafted link can't
  inflate to megabytes. Real bouquets are 400–700.
- The service worker runs only in builds (`npm run build`, then
  `npx vite preview`), not in `npm run dev`.

### Measured

| What | Value |
| :- | :- |
| Link, 30-stem "mixed" preset with a short note | 432 characters |
| Link, cascade with tulips, ivy, accents, note and song | 473 characters |
| Shape thumbnail (24×12) | 4–35 ms each |
| Precache | 26 files, 166 KiB |

### Contracts

- **Link format `1.<data>`:** deflate-raw of the validated bouquet's JSON,
  base64url without padding. `test/link.test.js` decodes a committed golden
  link; never regenerate it. A change that breaks it breaks links already
  sent: give the new format a new version prefix and keep decoding `1.`.
- **Draft key `pyrrose:draft:v1`:** a stored draft this build can't validate
  is replaced by a new starter draft, silently. The one exception: a draft
  whose only fault is having no flowers (all removed, to choose others) is
  kept, note and seed included, and opens on the flowers step.
- **Old browsers:** links need deflate-raw streams (Safari 16.4+, Firefox
  113+, Chrome 103+). Without them, the send step and `b/` both say to
  update the browser instead of making or calling the link broken.

### Still open

- Copy and share on a real phone: the headless browser can't read its
  clipboard back, and has no share sheet.
- On phones, `b/` gives the bouquet little room under the legend and note
  (Phase F).
- `npm audit` reports 4 moderate issues in `glob` and `minimatch`, pulled in
  by `vite-plugin-pwa`'s build tooling. Build-time only; nothing ships.

## Calls made in writing this up (the user can override)

- A new draft starts from a starter bouquet (3 red roses, baby's breath,
  eucalyptus, kraft, satin bow), not empty.
- The link fragment format is `1.<deflate-raw, base64url>`.
- The landing page is minimal: what it is, "Make a bouquet", "Continue".
- Wrap and ribbon colours are 5 swatches each, not a free colour picker.
- `b/` shows the note as plain text and a plain song link, so the round trip
  is checkable before Phase F.
- No labels in the creator's preview; meanings are shown in the steps.
- Wide screens put the preview left and the steps right.
- The lab moves to `/lab/`.

## Left to the builder

- The swatch colours, within the existing palette style.
- Thumbnail size and detail for the shape step, as long as step 1 opens
  without a visible stall on a phone.
- Debounce times.
- Whether defaults are stripped before encoding to shorten links.

## Decisions

- **The bouquet travels inside the link** for now; Supabase short links come
  in Phase E (user, 2026-12-04).
- **`b/` stays bare** in Phase D (user, 2026-12-04).
- **One step at a time**, chosen from mockups (user, 2026-12-04).
- **Plain modules, one per step**, no UI library (user, 2026-12-04).
