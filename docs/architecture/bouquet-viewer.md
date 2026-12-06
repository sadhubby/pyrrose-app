# Recipient page (Phase E)

Status: Complete
Last updated: 2026-12-06

## Overview

The recipient page (`/b/#1.<data>`) is where the person a bouquet was made
for opens it. They will usually tap the link in a message on their phone.
They see a card ("A bouquet from Sam"), tap it, and watch the bouquet
assemble: stems grow in one by one, then the greenery, then the wrap and
ribbon. They can then turn, zoom and move the finished bouquet, as the
sender did while making it, and tap any flower to read what it means. The
note and the song sit beside or below the bouquet.

The page exists today in bare form (Phase D): it decodes the link and
shows the bouquet, with leader lines, a numbered phone legend, a modal info
card, the note as plain text and a plain song link. This phase turns it
into the finished experience. Everything still comes from the link; there
is no server.

Phase E is done when the whole recipient flow works on a phone and on a
desktop: card, assembly, turning, zooming, moving, tapping a flower, the
note and the song.

## Goals, non-goals, anti-goals

Goals:
- Opening the link feels like receiving something: a card first, then the
  bouquet being made in front of them.
- The bouquet is the page. Nothing covers it, and it can be explored freely.
- Meanings are found by touching a flower, not printed over the bouquet.
- The note and the song are easy to find once the bouquet is there.

Non-goals:
- Sharing extras: share as a picture, "Email it", a link preview card
  (next phase, Phase F).
- A backend, short links, email delivery (later; see "Phases" below).
- Changing the lab: it keeps its leader lines, legend and modal card.
- Any change to the link format or the bouquet a link decodes to.

Anti-goals (a failure even if it works):
- Lines or labels over the bouquet before the recipient asks.
- A card or panel that hides the bouquet or blocks turning it.
- An assembly in which flowers jump, change place, or end somewhere other
  than where the sender saw them.
- The bouquet turning away while someone reads about a flower they tapped.
- Motion for someone who asked their device for reduced motion.
- A page that waits on Spotify, or breaks without it.

## Decisions the user made (2026-12-05)

- **The recipient page comes next**, before any backend. The bouquet page
  is what the recipient should get; it already works from the link alone.
- **No leader lines or labels on the recipient page.** Tapping a flower
  highlights it, shows its name and meaning, and pauses the turning.
- **The name and meaning show in a strip under the bouquet** (option B),
  not beside the flower: it always fits on a phone and never covers the
  bouquet.
- **Keep the reveal card; then the bouquet assembles.**
- **Assembly: stems grow in** (approach 1 below).
- **The sharing extras come after this phase.**

## Approaches (assembly)

1. **Stems grow in (chosen).** Build the finished bouquet once. While it
   assembles, the renderer draws each object only up to a growing height
   along its own axis, so a stem rises from the binding point and its
   bloom appears at the top. Objects start one after another. The layout
   can't change, because every point is already in its final place.
   Costs a small renderer change: a per-point check, only while
   assembling.
2. **Stems pop in whole.** Same mechanism, each object appearing at once.
   Simpler, but reads as appearing rather than being made.
3. **The finished bouquet fades in.** No engine change, but it doesn't
   assemble, which is what was asked for.

Ruled out: adding stems to the bouquet one at a time and rebuilding. The
arrangement depends on the whole set of stems, so flowers would move as
the bouquet grew.

## The flow

```
┌──────────────────────────┐        ┌──────────────────────────┐
│                          │        │      (bouquet, turning)  │
│      A bouquet           │  tap   │          @@#*            │
│      from Sam            │ ─────► │        @@@##*            │
│                          │        │         *##*             │
│        open it           │        │          ||              │
│                          │        ├──────────────────────────┤
└──────────────────────────┘        │ To Alex                  │
                                    │ Happy birthday! These    │
                                    │ made me think of you.    │
                                    │ From Sam                 │
                                    │ [ Spotify player ▶ ]     │
                                    └──────────────────────────┘
```

1. **Reveal card.** "A bouquet from Sam", using the note's `from`;
   "A bouquet for you" when there is none. One button, "open it". The page
   title says the same. Nothing of the bouquet shows behind the card. The
   bouquet is built while the card is up, so opening is instant.
2. **Assembly**, about 3 seconds:
   - stems in the arrangement's order: focal, then secondary, then filler,
     then greenery, then trailing vines;
   - each object grows over about 0.6 s, and the next starts before the
     last finishes, so the whole run stays near 3 s at any bouquet size;
   - then the wrap rises around the stems, then the ribbon, then accents.

   Taps and drags wait until it finishes; a tap on the canvas during
   assembly skips to the end.
3. **The finished bouquet** turns slowly, as in the creator. Turning, zoom
   toward the pointer and pinch work as today.
4. **The note** fades in when assembly ends: "To Alex", the message,
   "From Sam", then the Spotify player. On phones it sits below the
   bouquet; on wide screens, to its right. A small "make your own bouquet"
   link closes the page.
5. **Tapping a flower** highlights its group (the rest dims, as today),
   stops the turning, and shows the strip in the note's place:

   ```
   ┌──────────────────────────┐
   │ Red rose ×3              │
   │ Rosa                     │
   │ Romantic love            │
   │ Rose: love and devotion  │
   └──────────────────────────┘
   ```

   The strip shows the group's name, the scientific name when there is
   one, the colour's meaning, and the flower's own meaning after it when
   both exist (what today's card shows). Tapping another flower moves the
   selection. Tapping empty space, or the strip's close button, clears it:
   the note comes back, and the turning resumes after the usual idle pause.
   Dragging and zooming still work while a flower is selected; the
   highlight stays.
6. **A one-time hint**, "tap a flower to see what it means", appears under
   the bouquet after assembly and goes away at the first tap on a flower.

## Moving the bouquet sideways

New in the shared canvas view (`ui/asciiCanvas.js`), so the creator
preview gets it too:
- phones: two-finger drag moves; pinch still zooms (both from the same
  two-finger gesture: midpoint movement moves, span change zooms);
- desktop: right-drag or shift-drag moves;
- moving shifts the orbit target in the camera's screen plane, clamped so
  the bouquet's bounds can't leave the view entirely;
- a scene reset (new bouquet, "shuffle" in the creator) re-centres.

## Technical specs

### Engine: partial reveal (DOM-free)

`render(cloud, camera, grid, { reveal })`, where `reveal` is optional and,
when absent, rendering is unchanged (byte-identical grids):

```js
reveal = {
  base:  Float32Array,  // 3 per object id: where growth starts (world)
  axis:  Float32Array,  // 3 per object id: unit direction of growth
  len:   Float32Array,  // 1 per object id: full length along axis
  level: Float32Array,  // 1 per object id: 0 = hidden … 1 = whole
}
```

A point of object `o` is drawn when its distance along `axis[o]` from
`base[o]` is at most `level[o] · len[o]`. A level of 1 draws the whole
object, whatever overhangs the axis.

### Assembly timeline (`bouquet/assemble.js`, DOM-free)

- `assemblyPlan(objects, layout)` returns the per-object `base`, `axis`
  and `len`, and each object's start and end time:
  - stems: base at the cut line on the stem's own axis, axis toward the
    head;
  - trailing vines: base at the binding point, axis toward the vine's end;
  - wrap: base at its bottom, axis +y; ribbon and accents: the same,
    over a short time.
- `revealAt(plan, t)` fills `level` for time `t` in seconds. Before an
  object's start it is 0; after its end, 1.
- `plan.duration` is the end of the last object.

### Page modules (`web/src/viewer/`)

- `main.js`: decodes the link (as today) and runs the states:
  card → assembling → bouquet; the problem page stays as it is.
- `reveal.js`: the card.
- `strip.js`: selection, highlight, pausing the turning, the strip, the
  one-time hint, and the screen-reader list (whose buttons select the
  same way). Replaces `labelsUi` on this page.
- `note.js`: the note and the Spotify embed (`ui/spotify.js`'s
  `embedUrl`), added only when the bouquet has a song.

The view needs a way to hold the turning while a flower is selected (for
example `view.hold(on)`); reduced motion already disables it.

## Accessibility

- The card's button gets focus on load; Enter or Space opens it.
- When the bouquet is ready, focus moves to the canvas, whose label
  describes the bouquet and points to the flower list.
- The screen-reader list of flowers stays; choosing one selects it
  exactly like a tap, and the strip is an `aria-live` region.
- Reduced motion: the bouquet appears whole straight after the card, with
  no turning, and the note shows at once.
- Tap targets stay at least 44 px.

## Tests

- **Engine:** with every level at 1 the grid equals a render without
  `reveal`; with an object at 0 none of its cells is drawn; a stem at
  0.5 draws its lower half and not its head.
- **Timeline:** objects start in role order (focal first, wrap after every
  stem, ribbon after the wrap); levels never decrease with time; the
  duration stays between 2 and 4 s for one stem and for 30; at
  `t ≥ duration` every level is 1.
- **Moving:** moving keeps the camera's distance and angles; the clamp
  holds; a scene reset re-centres.
- **Playwright**, phone and desktop:
  - the card, then assembly, then the note;
  - tap a flower: the strip shows the right name and meaning, and the
    turning stops; tap empty space: the note returns;
  - two-finger and shift-drag moving;
  - reduced motion skips the assembly;
  - a bouquet with no note and no song shows no empty note area;
  - a second link pasted into an open tab shows the new bouquet, from
    its card;
  - console clean.
- **Bench:** frame time during assembly for the 30-stem preset stays
  within the current target.

## Phases

The phase table in `ascii-bouquet.md` changes to:
- **E: Recipient page** (this document).
- **F: Sharing extras**: share as a picture, "Email it", a link preview
  card.
- **G: Ship**: GitHub Pages, PWA install, docs.
- **Later: Backend**: Supabase, short links, email delivery, Turnstile;
  only when one of them is wanted.

## As shipped

Built on `feat/recipient-page-reveal-and-assembly` (2026-12-05). Where the
code differs from the design above, this section wins.

### The reveal contract, as built

The design's `base / axis / len / level` became what the render loop needs,
per object id:

```js
reveal = {
  mode:  Uint8Array,   // 0 drawn whole, 1 grows along an axis, 2 grows out from a centre
  vec:   Float32Array, // 3 per id: the unit axis (mode 1) or the centre (mode 2)
  limit: Float32Array, // mode 1: draw where p·axis ≤ limit; mode 2: where |p − centre| ≤ limit
}
```

- `limit` Infinity draws the whole object, -Infinity none. Without `reveal`
  the grid is byte-identical to before (a test checks it).
- `assemblyPlan(scene)` measures each object's range from its own points,
  so "fully grown" is exactly the whole object.
- **Vines grow out from their head** (mode 2): they hang below it, so
  growing along the stem axis showed the dangling trail first.
- **A fully grown object is mode 0**, so the renderer skips its check, and
  the page drops the reveal once the assembly ends.

### Timings

| Part | Value |
| :- | :- |
| Stems, filler, greenery, vines together | 2.2 s (`GROW_SECONDS`) |
| One object | at least 0.6 s; a lone stem takes the whole 2.2 s |
| Wrap | 0.5 s, from 2.2 s |
| Ribbon | 0.4 s, 0.4 s after the wrap starts |
| Accents | 0.3 s each, 0.1 s apart |
| 30-stem bouquet with wrap and ribbon | about 3.0 s in total |

Easing is `1 − (1 − x)³` per object.

Render cost (Node, 30 stems at detail 0.6, 140×46): 3.1 ms without a reveal,
2.0 ms halfway through (half the points are skipped), and 4.5 ms in the
worst case, every object checked and whole, which the mode-0 rule avoids.

### Changes made while building, and why

- **The note fills in before the assembly**, invisible until the end.
  Filled in afterwards, it made the panel grow on phones, the canvas
  shrink, and the bouquet jump smaller just as it finished.
- **The panel under the bouquet has a fixed height on phones** (38dvh,
  scrolling). The strip is shorter than the note and player, so selecting a
  flower resized the canvas and moved the flower under the finger.
- **Screen readers hear the selection** from a separate, always-present
  live region ("3 red roses. Red roses signify romantic love. …"): a live region that is itself
  hidden and shown is announced unreliably.
- **During the assembly** the view holds still and ignores drags; a tap
  skips to the end. The card's text is also the page title.
- **The strip says the meaning in a sentence** (`bouquet/words.js`), at
  the user's request: "3 yellow tulips", then "Yellow tulips signify
  cheerful thoughts. Tulips in general represent perfect love." The
  earlier "Yellow tulip ×3 / Cheerful thoughts / Tulip: Perfect love"
  left it unclear which meaning belonged to what. The general sentence is
  left out when it repeats the colour's meaning (white daisies). Lavender,
  baby's breath, eucalyptus, ivy and amaranthus take "signifies";
  ranunculus keeps its plural. The creator's `describeBouquet` shares the
  same `plural`.
- `labelsUi`, the numbered legend and the modal card are gone from `b/`;
  the lab keeps them.

### Paper (2026-12-06)

The page opens on the bouquet's paper (night or cream), card included.
A "cream paper · night" switch beside "make your own bouquet" changes it
for this visit only; nothing is stored, so each bouquet opens as its
sender chose. A link that can't be opened always shows on night, even
after a cream bouquet in the same tab. See `cream-paper-theme.md`.

### Still open

- Two-finger moving on a real phone: the headless browser's emulated
  touches produced no pointer events, so it was checked with pointer events
  sent straight to the canvas.
- (Fixed 2026-12-05, see [small-known-issues.md](small-known-issues.md):
  a bouquet with no note gets a shorter fixed panel on phones, and the
  Spotify player loads when the assembly ends, in space kept for it.)

## Left to the builder

- Exact timings and easing, within "about 3 s" and "about 0.6 s per
  object".
- The look of the card, strip and note, using the existing palette and
  monospace type; the card's "unwrapping" transition.
- How the hint fades.
- The clamp for moving, as long as part of the bouquet always stays in
  view.
