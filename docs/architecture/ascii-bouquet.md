# Pyrrose pivot: ASCII 3D bouquets (create → send → view)

Status: In progress
Last updated: 2026-12-06

## Context

Pyrrose today: a Flutter app (`app/`) renders single flowers with `flutter_scene` (box parts, a procedural tulip, a goxel `.glb` rose). A separate three.js page (`viewer/`) renders the same flowers a second time. The builder (Phase 3) was never built, and Supabase is not wired up.

**New direction:**
- The sender **builds a bouquet**: picks flowers, plus extras such as greenery, vines, wrap, ribbon and accents.
- They add a **message and/or a Spotify song** and **email it** to someone.
- The recipient opens a web page showing the bouquet as **live 3D ASCII art**. They can orbit it, and the characters re-render as it turns.
- **Leader lines** run from flowers to labels showing each flower's name and meaning.

> Changed since (Phases D–F): the bouquet travels as a link the sender shares, or emails from their own mail app, and the recipient taps a flower for its meaning instead of reading leader lines (those stay in the lab). Pyrrose itself sends no email until the backend ("Later").

**Decisions made (2026-12-04):**
- **Creator is a web app / PWA.** It shares one JS codebase with the viewer, works on phones and installs to the home screen. The Flutter app retires.
- **Flowers are parametric and ASCII-native.** Each flower is a small math recipe, sampled to points and rasterised into a character grid with a depth buffer (the "donut.c" technique). There is no WebGL, three.js, glTF or flutter_scene. Because the engine needs no DOM, the same code also renders the email snapshot.
- **Characters are coloured.** Each flower has its own hue, with brightness taken from lighting.

The bouquet research the user asked for is at the bottom of this plan. In Step 1 it is also saved into the repo as `docs/guides/bouquet-research.md`.

---

## Target layout

```
pyrrose-app/
├── web/                          # renamed from viewer/; Vite multi-page app
│   ├── index.html                # landing → "Make a bouquet"
│   ├── create/index.html         # creator (PWA, mobile-first)
│   ├── b/index.html              # recipient page: /b/#1.<data> (card, assembly, strip, note)
│   ├── lab/index.html            # engine lab
│   ├── src/
│   │   ├── engine/               # DOM-free ASCII renderer (runs in browser, Node, Deno)
│   │   │   ├── math.js           # vec3, rotations, orbit camera, projection w/ cell aspect
│   │   │   ├── sample.js         # parametric surface/curve → points {p, n, part}
│   │   │   ├── raster.js         # z-buffer + id-buffer + luminance → char ramp
│   │   │   ├── labels.js         # leader-line + label layout on the grid
│   │   │   └── export.js         # grid → plain text / HTML <pre> with colour spans
│   │   ├── flowers/              # one recipe per flower: rose.js, tulip.js, peony.js, …
│   │   ├── extras/               # greenery.js, vines.js, wrap.js, ribbon.js, accents.js
│   │   ├── bouquet/
│   │   │   ├── schema.js         # validate/normalise bouquet JSON (shared with edge fn)
│   │   │   ├── arrange.js        # shape layouts (round, posy, cascade, biedermeier)
│   │   │   └── assemble.js       # recipient page: when each object grows in
│   │   ├── catalog/flowers.json  # metadata + recipe params (replaces app/assets/catalog)
│   │   ├── catalog/extras.json   # greenery, vines, fillers, wraps, ribbons, accents
│   │   ├── ui/asciiCanvas.js     # draws grid to <canvas>; orbit, zoom, move, inertia
│   │   ├── ui/spotify.js         # parse track link → id, embed iframe
│   │   ├── ui/labelsUi.js        # info card, phone legend, screen-reader list (lab)
│   │   ├── share/link.js         # bouquet ⇄ URL fragment (deflate-raw, base64url)
│   │   ├── creator/              # draft store, step rules, thumbnails, one module per step
│   │   ├── viewer/               # recipient page: main, reveal (card), strip (tapped flower), note
│   │   └── api/supabase.js       # later: get_bouquet RPC, send-bouquet call
│   ├── test/                     # Vitest
│   └── vite.config.js            # multi-page + vite-plugin-pwa
├── backend/supabase/
│   ├── migrations/0001_init.sql  # existing
│   ├── migrations/0002_ascii_bouquets.sql
│   └── functions/send-bouquet/   # Deno edge fn: validate → insert → render → Resend
└── docs/guides/bouquet-research.md
```

---

## The ASCII engine (the core change)

**Pipeline.** The engine is DOM-free in `web/src/engine/`.

1. **Sample, once per bouquet change.** Each recipe returns local-space points with normals and a `part` tag (petal, center, stem, leaf). It samples parametric surfaces:
   - rose: a spiral of cupped petals (polar rose curve, lifted along z)
   - tulip: a 6-petal cup from a lathe profile
   - sunflower: a disc plus ray petals
   - lily, daisy, peony and so on in the same way

   Sample density scales with grid resolution so no holes appear. `arrange.js` places each stem, and the points are pre-transformed to world space and cached. Budget: about 2–5k points per flower, and under 80k for a full bouquet.
2. **Each frame:**
   - Rotate by the orbit camera (yaw and pitch).
   - Project with a cell aspect correction, since characters are about 2× taller than wide.
   - Run a z-test into a `W×H` grid that stores depth, luminance, colour index and **object id** (which stem or extra).
3. **Shade.** Luminance is `ambient + max(0, n·L)`. It maps to a ramp such as `" .,-~:;=!*#$@"`, the classic donut.c ramp, which can be tuned. The cell colour is the part colour (petal, centre or stem green) scaled by luminance and quantised to about 8 shades per colour.
4. **Draw** (`ui/asciiCanvas.js`). A `<canvas>` with one `fillText` per same-colour run per row, which is cheap. The grid size fits the viewport: about 120×60 on desktop and about 64×48 on phones. Pinch or wheel changes cell size.
5. **Interact.**
   - Pointer drag orbits, with inertia and a gentle idle auto-rotate.
   - The id-buffer gives a hit test for free: tapping a cell gives the flower under it, which is highlighted and opens its info card.
   - `prefers-reduced-motion` disables auto-rotate.
6. **Export** (`export.js`). Grid → plain monospace text, or `<pre>` with inline-styled colour spans. This is used for email and a "copy as text" button.

**Leader lines and labels** (`labels.js`, recomputed every frame):
- **Anchors** are the projected head centres of focal and secondary flowers. Filler and greenery are grouped, for example "baby's breath ×5". An anchor counts as visible if the id-buffer near it holds that flower's id. Hidden flowers get dimmed lines, or none.
- **Desktop:** labels sit in left and right gutter columns of about 22 characters.
  - Side is chosen by the anchor's screen x, with hysteresis so labels don't flip back and forth while orbiting.
  - Labels on each side are sorted by y, and overlaps are pushed apart (at least 2 rows).
  - Lines are drawn as an elbow: a diagonal `/` `\` from the anchor, then `─` to the gutter, then `Rose · love`. They use a dim line colour on an overlay layer.
- **Phones** (too narrow for gutters): numbered markers `①②` sit at the anchors, with a legend list under the canvas.

---

## Bouquet model and arrangement

**Bouquet JSON (`version: 2`)**, validated by `bouquet/schema.js` on both client and server:

```json
{
  "version": 2, "layoutVersion": 1, "seed": 48213, "shape": "round",
  "stems":   [{ "flower": "rose", "color": "red", "count": 3 },
              { "flower": "tulip", "color": "yellow", "count": 4 }],
  "filler":  [{ "id": "babys-breath", "count": 5 }],
  "greenery":[{ "id": "eucalyptus", "count": 4 }],
  "trailing":[{ "id": "ivy", "count": 2 }],
  "wrap":    { "id": "kraft", "color": "#c8a27a" },
  "ribbon":  { "id": "satin", "color": "#f2c4ce", "style": "bow" },
  "accents": ["pearls"],
  "note":    { "to": "Alex", "from": "Sam", "message": "…" },
  "song":    { "spotifyTrackId": "4uLU6hMCjMI75M1A2tKUQC" }
}
```

The viewer stores only choices plus a `seed`. Positions are recomputed deterministically. `layoutVersion` pins the algorithm so old bouquets still look the same after changes. The total is capped at about 30 stems.

**`arrange.js`** follows the hand-tied spiral method from the research:
- Heads sit on a dome. Stems angle in toward a single binding point below, crossing as a spiral does.
- **Round:** focal flowers sit near the crown, placed by golden-angle phyllotaxis. Secondary flowers form a ring around them. Filler fills the gaps with seeded Poisson-disc sampling. Greenery sits at the rim, tilted outward.
- **Posy:** a smaller, looser dome with more greenery showing.
- **Cascade:** a round top, with trailing vines on Bézier curves hanging down the front in a teardrop shape.
- **Biedermeier:** concentric rings, one flower entry per ring, outward in the order they were added; heads are lifted to one even dome.
- **Finishing:** the wrap is a cone with a crinkle-noise normal for kraft or tissue paper, or bare stems. The ribbon is a band at the binding point, plus a bow or long tails. Accents:
  - pearls: a strand spiralling down the handle (wound round the tie on bare stems)
  - brooch: a faceted jewel cluster pinned on the bow's knot
  - charm: a gold heart locket on a chain from the ribbon, resting on the handle

**Catalog (`catalog/flowers.json`).** The existing `id`, `name`, `scientificName`, `meaning` and `accent` fields carry over. `parts`, `procedural` and `model` are replaced by:
- `recipe` plus params
- `colors[]`, each with an optional colour-specific meaning (rose: red = love, white = innocence, yellow = friendship)
- a default `role` (focal, secondary or filler)

There are 9 flowers: rose, tulip, peony, sunflower, lily, daisy, ranunculus, lavender and cherry blossom (added 2026-12-05, see [cherry-blossom.md](cherry-blossom.md)). `extras.json` holds:
- greenery: eucalyptus, fern, ruscus
- trailing: ivy, jasmine vine, amaranthus
- filler: baby's breath, waxflower, statice
- wraps: kraft, tissue, none
- ribbons: satin, twine
- accents: pearls, brooch, charm

Ruscus, waxflower and statice were left out of Phase B and added on
2026-12-06; see [more-extras.md](more-extras.md).

---

## Natural variation (realism)

Real stems are rarely straight, and no two flowers of a kind match. Every
recipe, extra and layout follows these rules, all seeded by `"<recipe>:<obj>"`
(A2's `engine/random.js`), so a bouquet still renders identically every time.

**Stems** (`parts.js` gains `naturalStem`, which replaces the fixed one-bow
`stemCurve`):
- The centreline is the straight line from the head to the base, plus 2–3
  low-frequency bends: `Σ a_k · sin(kπt) · d_k` for k = 1..3. Each bend has a
  random amplitude (smaller for higher k) and a random sideways direction
  `d_k`. That allows gentle bows, S-curves and kinks.
- `sin(kπt)` is zero at both ends, so the head and the base never move. The
  bloom stays at the origin, and in a bouquet every stem still passes exactly
  through the binding point.
- **Head nod:** the bloom tilts to follow the stem's tangent at the top, so a
  bent stem carries a tilted head instead of an upright one on a crooked
  stalk.
- **Taper and nodes:** the radius thins slightly toward the head and swells a
  little where a leaf attaches.
- Leaves and thorns attach at points on the curve and follow its tangent.

Status: built for rose, tulip, daisy, sunflower and the B1 greenery and
filler on `feat/bouquet-b1` (2026-12-04). At full-flower framing, wobble
below about 0.1 was invisible (under one character). Shipped values:

| Flower | Wobble | Nod |
| :- | :- | :- |
| rose | 0.11 | 8° |
| tulip | 0.2 | 18° |
| daisy | 0.13 | 10° |
| sunflower | 0.05 | 20° |
| peony | 0.09 | 14° |
| ranunculus | 0.14 | 12° |
| lily | 0.1 | 14° |
| lavender | 0.12 | 6° |
| cherry blossom | 0.08 | 6° |

The sunflower first had a 35° nod. That turned its face sideways in a
bouquet, so only the back of the head showed.

**Per-recipe character**, as `stem: { wobble, nod }` in the catalog:
- tulip: high wobble and nod (tulips curve and lean)
- rose: moderate wobble, small nod
- sunflower: thick and nearly straight, with a strong nod (the head droops)
- daisy and lavender: thin, wiry, moderate wobble
- greenery and fern: an arching rachis that droops toward its tip

**Other variation:**
- Bloom openness: ±10% petal tilt, so one rose in a bunch is more open and
  another more of a bud.
- Leaf droop, count (±1) and attachment height.
- Petal colour: none per flower. Palette blocks are shared per recipe and
  colour, so tinting each flower would use up the 255 palette entries.
  Shading already varies the look.

**In a bouquet** (`arrange.js`):
- The bends apply only between the head and the binding point.
- Below the binding the stems are bound tightly and stay straight down to
  the cut line.
- Wobble is scaled down by stem density (about 0.5× in a full round
  bouquet), so stems don't cross through each other's heads.

**Lab:** a "vary" button in flower mode steps `obj`, so variants can be
compared one after another.

**Tests:**
- the stem's ends don't move
- the same `obj` gives the same stem, and different `obj`s give different stems
- the deviation stays within the recipe's wobble bound
- tulip stems bend more than rose stems
- every leaf's base lies on the stem curve
- in a bouquet, the stem axes still pass through the binding point

## Creator (PWA, mobile-first)

The live ASCII preview stays pinned at the top while the sender works through these steps below it:

1. **Shape:** round, posy, cascade or Biedermeier, with a small ASCII thumbnail for each.
2. **Flowers:** pick a flower, colour and count. Its meaning is shown inline. A soft hint follows the research rule of thumb: 1–3 focal flowers, about 2× secondary, filler about 3× focal.
3. **Greenery and vines:** greenery, trailing vines and filler.
4. **Finishing:** wrap, ribbon (type, colour, bow or tails) and accents. A "shuffle" button picks a new seed.
5. **Note and song:**
   - to, from and a message of up to about 500 characters
   - a pasted Spotify track link, shown as a live embed preview
6. **Send** (as built in Phases D and F): a picture of the bouquet, then
   - on phones: "share" (the picture and the link together), "copy link", "Email it" and "open it"
   - on computers: "copy link", "save picture", "Email it" and "open it"
   - "Email it" opens the sender's own mail app; Pyrrose sends no email itself (that waits for the backend, "Later")

Drafts autosave to `localStorage`. `vite-plugin-pwa` adds the manifest and service worker so the creator can be installed. If a store app is wanted later, Capacitor can wrap the same build.

## Recipient viewer (`/b/#1.<data>`)

As built in Phase E ([bouquet-viewer.md](bouquet-viewer.md)); the link carries the whole bouquet.

1. **Reveal card:** "A bouquet from Sam" (or "A bouquet for you"). Tapping it unwraps the bouquet, and the stems grow in one by one.
2. **Bouquet:** the orbitable ASCII bouquet, which can also be moved sideways. Tapping a flower opens a strip with its name, scientific name and meaning ("3 yellow tulips" / "Yellow tulips signify cheerful thoughts. Tulips in general represent perfect love."). There are no leader lines on this page; those stay in the lab.
3. **Below the bouquet:**
   - the note
   - a Spotify embed (`https://open.spotify.com/embed/track/<id>`)
   - a link to make your own bouquet

Reduced motion skips the growing in and the idle turn.

---

## Backend (Supabase + Resend)

**`0002_ascii_bouquets.sql`:**
- Adds `spec jsonb` (bouquet v2), `message`, `sender_name`, `recipient_name`, `spotify_track_id` and `sent_at`.
- **Fixes privacy.** The current `0001` policy lets anyone with the anon key select every bouquet, messages included. The migration revokes anon `select`. Reads go through a `get_bouquet(slug)` RPC with `security definer`, so a bouquet can only be fetched by its exact slug.
- Slugs are random IDs of 12 or more characters.
- **Private `deliveries` table:** recipient email, IP hash and timestamp. It has no anon access and is used for rate limits only.

**Edge function `functions/send-bouquet`** (Deno), which imports the shared `schema.js` and `engine/`:
1. Verify the Turnstile token, then rate-limit: for example 5 sends per IP per day and 3 per recipient per day.
2. Validate the spec, insert the bouquet and generate the slug.
3. Render the **email**:
   - Subject: "Sam sent you a bouquet".
   - An HTML `<pre>` with the coloured ASCII snapshot from a nice fixed angle, rendered server-side by the same engine.
   - The message.
   - An "Open your bouquet →" button to the viewer link.
   - A "Listen: <track title>" link. The title comes from Spotify's no-auth oEmbed endpoint. Emails can't run iframes, so this is a link rather than an embed.
   - A plain-text alternative that uses the mono ASCII.
4. Send through the **Resend** API. This needs a verified sending domain. API keys live in Supabase secrets.

**Hosting:** GitHub Pages serves `web/` through a GitHub Action (`vite build`), as already planned in Phase 5.

---

## Repo migration

Done 2026-12-05 (Phase G): the old project is removed and kept under the tag `pre-ascii-pivot`.


1. Tag `pre-ascii-pivot` so the Flutter and 3D work can be recovered.
2. Rename `viewer/` → `web/` and add Vite, Vitest and `vite-plugin-pwa`. three.js and the CDN import map go away.
3. Move the catalog metadata from `app/assets/catalog/flowers.json` into `web/src/catalog/flowers.json` in the new schema.
4. Remove the following in one commit, `chore: retire flutter app and 3D model pipeline`:
   - `app/`
   - `tool/gltf_to_glb.mjs` and `tool/sync_catalog.dart`
   - the `.glb` assets
   - `viewer/src/scene/proceduralTulip.js`

   The Flutter tests (catalog parsing, sRGB, rotation order) go too. Their equivalents for the new schema are rewritten in Vitest.
5. Rewrite the README roadmap and `TODO.txt` for the new phases. Add `docs/guides/bouquet-research.md`, which holds the research below.

## Phases

| # | Phase | Done when |
|---|-------|-----------|
| A ✅ | **Engine spike**: math, sample, raster, canvas, orbit; rose + tulip recipes. Done 2026-12-04, see [ascii-engine.md](ascii-engine.md); real-phone check pending | One flower orbits smoothly at 120×60 on desktop and ≥30 fps on a mid-range phone; looks good |
| A2 ✅ | **Quality pass**: supersampled shape characters, detail follows zoom, richer light, seeded variation. Done 2026-12-04, see [ascii-engine.md](ascii-engine.md) | Outlines read as lines; zooming into a bloom stays solid; 30 roses under 6 ms/frame |
| B ✅ | **Bouquet**. B1 done 2026-12-04 on `feat/bouquet-b1`: natural variation, schema, round and posy layouts, assembly, eucalyptus, fern, baby's breath, wrap, ribbon, daisy, sunflower, lab bouquet mode; see [bouquet-format.md](bouquet-format.md). B2 done 2026-12-04 on `feat/bouquet-b2-more-flowers-and-shapes`: peony and ranunculus, lily and lavender, trailing vines, cascade, Biedermeier, accents | Same seed gives an identical grid; every shape renders with wrap and ribbon |
| C ✅ | **Labels and interaction**: leader lines, gutters, mobile legend, tap → info card. Done 2026-12-04 on `feat/flower-labels-and-info-card`, see [bouquet-labels.md](bouquet-labels.md) | Labels never overlap and don't flicker while orbiting; hidden flowers dim |
| D ✅ | **Creator PWA**: steps 1–6, drafts, Spotify preview, copy link. Done 2026-12-05 on `feat/bouquet-creator-and-share-link`, see [bouquet-creator.md](bouquet-creator.md); the bouquet travels in the link's fragment until Phase E | A bouquet built on a phone can be opened by link (local or Supabase) |
| E ✅ | **Recipient page**: reveal card, stems grow in, tap a flower for its meaning (no leader lines), move sideways, note and Spotify embed, reduced motion. Done 2026-12-05 on `feat/recipient-page-reveal-and-assembly`, see [bouquet-viewer.md](bouquet-viewer.md) | Full recipient flow on desktop and phone |
| F ✅ | **Sharing extras**: share as a picture, "Email it" in the sender's own mail app, a link preview card. Done 2026-12-05 on `feat/share-picture-and-email`, see [bouquet-sharing.md](bouquet-sharing.md); real-phone check pending | A shared link arrives with a picture or preview |
| G ✅ | **Ship**: GitHub Pages action, PWA install, docs. Done 2026-12-05 on `feat/ship-to-github-pages`, see [site-hosting.md](site-hosting.md); the old Flutter/three.js project removed (tag `pre-ascii-pivot`); live check passed the same day (phone checks pending) | Public URL works end to end |
| Later | **Backend** (a future feature; see [next-steps.md](next-steps.md), after the phone checks), only once short links, per-bouquet previews or emails from Pyrrose are wanted: migration 0002, `get_bouquet` RPC, `send-bouquet` + Resend + Turnstile. Reordered 2026-12-05: the link already carries the whole bouquet, and a backend would store private notes and run an open email form | A real email arrives with the ASCII snapshot and a working link; anon can't list bouquets |

---

## Verification

- **Unit tests** (`cd web && npx vitest`):
  - Engine: the projection's cell aspect, z-buffer occlusion (the near flower wins), and the ramp mapping.
  - **Text snapshot tests:** rendering each recipe from a fixed camera with `export.js` gives a stable plain-text grid, committed as snapshots, so changes to the look show up in the diff.
  - `arrange.js` is deterministic: the same seed and layoutVersion give the same positions.
  - Schema rejects bad input: unknown IDs, counts over the cap, messages that are too long, bad Spotify IDs.
  - `labels.js`: no two labels share a row band; hysteresis holds.
  - Spotify link parsing: `open.spotify.com/track/…`, `?si=` query, `spotify:track:` URIs, and rejecting album and playlist links.
- **Edge function:** `supabase functions serve` plus `deno test` for validation, rate limits and an email HTML snapshot. Then a manual send to your own inbox, checked in Gmail and Apple Mail to confirm the `<pre>` colours survive.
- **End to end:** use `npm run dev` and the Playwright MCP to drive the creator. Pick flowers, add ivy, a ribbon and a song, then copy the link, open the `/b/#1.…` link in a fresh browser, open the card, drag to orbit, and tap a flower to check the strip's name and meaning. Take screenshots at desktop and phone widths.
- **Performance:** frame time in the DevTools performance panel with a 30-stem bouquet on a throttled phone profile (target under 16 ms/frame).
- **Privacy:** a plain anon `select * from bouquets` with the anon key returns nothing, while `get_bouquet('<slug>')` returns one row.

---

## Research: how bouquets are built (saved to `docs/guides/bouquet-research.md`)

**Hand-tied spiral method.** This is the method the arrangement algorithm follows.
1. **Prepare.** Strip the lower foliage and recut the stems.
2. **Spiral.** Start with focal flowers and hold each new stem at about 45°, crossing in the same direction. Turn the bouquet as stems are added so it stays balanced.
3. **Layer.** Add secondary flowers, then filler, then greenery, spread evenly.
4. **Bind.** Tie at a single binding point and cut the stems to an even length. A good spiral can stand up on its own.
5. **Finish.** Cover the binding with ribbon or yarn.

A common ratio: 1 focal flower to a few secondary varieties, with about 3 filler stems per focal flower and greenery filling the gaps.

**Shapes:**
- **Round:** classic and structured.
- **Posy:** smaller and looser, with more greenery.
- **Nosegay / tussie-mussie:** a tight round bunch of uniform length.
- **Biedermeier:** concentric rings, which give a striped effect.
- **Cascade / waterfall:** a round top that trails into a teardrop. Built as a hand-tied spiral, with the trailing parts added last.
- **Pageant / arm sheaf:** long stems carried in the crook of the arm.
- **Pomander:** a full sphere hung from a ribbon.

**Extras:**
- **Greenery:** eucalyptus (silvery, drapes softly), ruscus, leatherleaf and fern.
- **Trailing vines:** ivy (the classic "waterfall" shape), jasmine vine, amaranthus and trailing eucalyptus.
- **Filler:** baby's breath, waxflower, spray roses, mini carnations and chamomile.
- **Wraps:** brown kraft paper, translucent tissue underneath, satin or lace ribbon wound over the binding, long ribbon tails echoing the vines.
- **Accents:** wired-in brooches, pearl strands, heirloom charms (photo, cameo, small tag).

**Flower meanings (floriography).** Victorian meanings were never one fixed standard, and sources disagree. Examples:
- Tulip: "perfect lover" or "boldness".
- Peony: "bashfulness" or "prosperity".
- Sunflower: "adoration" for the dwarf variety, "haughtiness" for the tall one.

The catalog should hold one curated one-line meaning per flower, plus per-colour meanings where they are well known, such as rose colours. Kate Greenaway's *Language of Flowers* (1884) is the reference to check against.

**Rendering references:**
- three.js `AsciiEffect` default ramp `' .:-=+*#%@'` and the luminance formula `0.299r + 0.587g + 0.114b`. Not used, but they inform the ramp.
- A Codrops article on real-time ASCII shaders.
- The donut.c-style z-buffered point sampling that this plan uses.

**Spotify:**
- The oEmbed endpoint turns a track URL into embed markup and needs no auth.
- Embeds may play only 30-second previews for listeners who aren't logged in.
- The iFrame control API officially covers podcasts only, so v1 uses a plain embed iframe.

**Sources:**
- Spiral method: [Flower Moxie](https://flowermoxie.com/pages/how-to-build-a-bouquet-with-the-spiral-method), [Homes & Gardens](https://www.homesandgardens.com/living/how-to-create-a-hand-tied-bouquet), [Floral Design Institute](https://floraldesigninstitute.com/flower-school-hand-tied-bouquet-tutorial.html), [Plantagen](https://plantagen.se/en/articles/tips-and-tricks/indoor-plants-and-interior/create-your-own-flower-bouquet-learn-the-spiral-technique), [Bloom & Wild](https://bloomandwild.com/diy-hand-tied-bouquet)
- Shapes: [Wikipedia: Flower bouquet](https://en.wikipedia.org/wiki/Flower_bouquet), [The Knot glossary](https://www.theknot.com/content/a-glossary-of-bouquets-and-wedding-flowers), [FiftyFlowers: 12 types](https://fiftyflowers.com/blogs/wedding-flowers/12-types-of-wedding-bouquets), [WeddingWire shape glossary](https://www.weddingwire.ca/wedding-ideas/wedding-bouquet-shape-glossary--c186)
- Cascade and vines: [The Knot: cascade bouquets](https://www.theknot.com/content/cascade-bouquets), [Florists' Review: cascade](https://floristsreview.com/?p=881304), [FiftyFlowers: greenery](https://fiftyflowers.com/blogs/wedding-flowers/how-to-choose-the-best-greenery-for-your-wedding-flowers)
- Filler and wraps: [FiftyFlowers DIY tutorial](https://fiftyflowers.com/blogs/diy-flowers/how-to-diy-wedding-bouquet-tutorial), [The Daily Star](https://www.thedailystar.net/shout/news/guide-building-bouquet-3246691), [WeddingWire wraps](https://www.weddingwire.com/wedding-ideas/13-beautiful-bouquet-wrap-ideas), [HGTV brooch bouquet](https://www.hgtv.com/design/make-and-celebrate/handmade/how-to-make-a-brooch-bridal-bouquet)
- Meanings: [Farmer's Almanac](https://www.almanac.com/flower-meanings-language-flowers), [Iowa State Extension](https://yardandgarden.extension.iastate.edu/how-to/flowers-and-their-meanings-language-flowers), [Farmgirl Flowers](https://farmgirlflowers.com/blog/flower-meanings-language-of-flowers)
- ASCII rendering: [three.js AsciiEffect](https://threejs.org/docs/pages/AsciiEffect.html), [Codrops: Efecto ASCII shaders](https://tympanus.net/codrops/2026/01/04/efecto-building-real-time-ascii-and-dithering-effects-with-webgl-shaders), [Emil Widlund: rendering as ASCII](https://polar.sh/emilwidlund/posts/the-secrets-behind-rendering-anything-as-ascii)
- Spotify: [oEmbed reference](https://developer.spotify.com/documentation/embeds/reference/oembed), [Embeds overview](https://developer.spotify.com/documentation/embeds)
