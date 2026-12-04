# Bouquet labels and tap-to-info (Phase C)

Status: Complete
Last updated: 2026-12-04

## Overview

The person who receives a bouquet should be able to read it, not just orbit
it. Each kind of flower in the bouquet gets a label with its name and
meaning, joined to the bouquet by a thin ASCII leader line. One group at a
time can be highlighted: every flower in it brightens and the rest of the
bouquet dims, so the receiver sees at once where all the red roses are.
Tapping a flower opens a card with its full details.

Phase C builds this into the engine and shows it in the lab. The recipient
page is Phase F; it reuses everything here.

**Done when:** labels never overlap and don't flicker while orbiting, and
labels of hidden flowers dim.

## Goals, non-goals, anti-goals

Goals:
- One label per **entry** (a flower and colour, or a filler, greenery or
  vine id). No counts such as "×7": the highlight shows how many and where.
- All labels showing at once; one group highlighted at a time.
- Labels drawn as characters in the grid, so the same layout reaches the
  canvas, "copy as text", and later the email snapshot (Phase E).
- Phones: numbered markers on the bouquet and a list under it.
- Tap (or click) a flower or label: highlight its group and open an info
  card.

Non-goals:
- The recipient page itself, the reveal animation and the message (Phase F).
- Rendering the email (Phase E). Phase C only makes `toText`/`toHtml` able
  to include labels.
- Labels for the wrap, ribbon and accents. They carry no meaning; hover in
  the lab still names them.

Anti-goals (a failure even if it works):
- Labels that jump sides, reorder or flicker as the bouquet turns.
- Lines that cross the bouquet to reach a label on the far side.
- A label pointing at a flower that is hidden behind others, as if it were
  visible.
- Covering so much of the bouquet that it stops reading as a bouquet.

## Approaches

1. **Labels as characters in the grid** (chosen). The engine lays labels out
   every frame on the same cell grid, as an overlay layer: line characters
   and label text. The canvas, `toText` and `toHtml` all draw it.
   Native ASCII look, and one layout for the viewer, the copy button and the
   email. Canvas text is invisible to screen readers, so a visually hidden
   list carries the same content.
2. HTML labels and SVG lines over the canvas. Crisp, selectable and
   accessible for free, but it looks like a web page laid over ASCII art, and
   none of it reaches the email or the text copy.
3. Lines in the grid and text in HTML. Keeping HTML text aligned to grid
   cells while orbiting and zooming is fiddly, and the email still needs a
   second version.

The user chose 1.

## Design

### Groups (`labels.js`, from `objects[]`)

- A group is every object with the same `kind`, `id` and `colorId`: one
  entry in the bouquet. Kinds labelled: `flower`, `filler`, `greenery`,
  `trailing`.
- Label text, two rows:
  - row 1, the name: `Red rose`, built from the colour and the flower name
    (`Baby's breath`, `Ivy` for extras, which have no colour)
  - row 2, dimmer, the meaning: the colour meaning when the colour has one,
    otherwise the flower's meaning
- `buildBouquet` adds `scientificName` to each object, for the info card.
- Group order is entry order (stems, filler, greenery, trailing). Phone
  marker numbers follow it, so they match the bouquet as it was made.

### Layout each frame (`web/src/engine/labels.js`, DOM-free)

`layoutLabels(grid, camera, groups, state, opts)` returns an overlay plus
the updated `state` (carried between frames for hysteresis):

1. **Visible cells.** One pass over the grid counts, per object, its cells
   in front. A member is visible if its count is above a small threshold.
2. **Target per group.** Pick the member with the most visible cells; keep
   last frame's member unless another has clearly more (hysteresis, about
   1.5×), so the line doesn't jump between roses while orbiting.
3. **Anchor.** Project the member's world anchor. If that cell isn't the
   member's own (something is in front), snap to the nearest cell of the
   member within a few cells. No cell found: the group is **hidden**.
4. **Side.** Left gutter if the anchor is left of centre, right if right,
   with a dead band of about 6 columns around the centre where the group
   keeps its previous side.
5. **Rows.** On each side, sort labels by anchor row, then push them apart
   so 2-row labels have at least 1 blank row between them, keeping them as
   close to their anchor rows as fits. If a side has more labels than fit,
   the overflow moves to the other side.
6. **Line.** From the anchor: a diagonal (`/` or `\`) toward the label's row,
   then `─` (or `-` in plain text) to the gutter edge, then the label. Lines
   avoid crossing other labels' text. They are drawn over the bouquet, in a
   dim line colour.
7. **Hidden groups.** The label stays in place, drawn dim, with no line. An
   anchor outside the grid (zoomed in past it) counts as hidden.

Overlay cells hold a character, a style (line, name, meaning, marker, and
a dim or highlighted variant of each) and the group they belong to, so
hovering or tapping a label finds its group the way `hitTest` finds a
flower. Where the overlay has a cell, it
replaces the bouquet's character there.

### Desktop and phone

- **Desktop** (grid ≥ about 110 columns): gutters of 24 columns each side.
  The bouquet is framed into the middle columns, so it gets slightly
  smaller; its own cells may still pass under a gutter when zoomed in.
- **Phone** (narrower): no gutters and no lines. Each visible group's anchor
  gets its number (`1`…`9`, then `10`…), drawn bright over the bouquet. A
  list under the canvas shows `1  Red rose — Romantic love` per group.
  Hidden groups' numbers are left off the bouquet and dimmed in the list.

### Highlight (`raster.js` render option, drawn by the view)

- `highlight: Set<obj> | null`. When set, cells of other objects are drawn
  in a dim, desaturated shade of their brightness, so the bouquet keeps its
  shape; highlighted cells keep full colour. Their labels and line are drawn
  bright and the others dim.
- Desktop: hovering a flower or its label highlights the group; leaving
  clears it. Clicking opens the info card and keeps the highlight until the
  card closes.
- Phone: tapping a flower, marker or list row highlights the group and opens
  the card. A drag that orbits is not a tap.

### Info card (DOM, in the lab for now)

- Name, scientific name, meaning, colour meaning (when there is one).
- Closes with a close button, Escape, or tapping empty space. Focus moves to
  the card when it opens and back when it closes.
- Phase F restyles it for the recipient page.

### Text export

`toText(grid, ramp, { overlay })` and `toHtml(…, { overlay })` include the
labels. "Copy as text" in the lab uses it, and Phase E's email will.

### Accessibility

A visually hidden list next to the canvas gives every group's name and
meaning, updated when the bouquet changes. Markers and the list are
reachable by keyboard; Enter opens the card.

## Tests

- Grouping: seven red roses make one group; two colours of rose make two;
  wrap, ribbon and accents make none.
- Layout, on preset bouquets from several cameras:
  - no two labels share a row band, and no label text overlaps a line
  - every visible group's line ends on a cell of one of its members
  - a group hidden behind others gets no line and is marked dim
- Hysteresis: orbiting in small steps, no label changes side or member
  except where the anchor clearly crossed the dead band.
- Highlight: with a highlight set, every non-highlighted cell gets the dim
  style and highlighted cells keep their colour key.
- Text snapshot: one preset rendered with labels, as plain text.
- Playwright: every preset at desktop and phone size, a slow full orbit with
  screenshots checked for flicker, hover and click on desktop, tap and the
  list on phone, keyboard open and close of the card, clean console.

## As shipped

Built on `feat/flower-labels-and-info-card` (2026-12-04). Where the code
differs from the design above, this section wins.

### Thresholds (`web/src/engine/labels.js`)

| Constant | Value | What it does |
| :- | :- | :- |
| `GUTTER` | 24 | gutter width each side, in columns |
| `DESKTOP_MIN_COLS` | 110 | narrower grids get phone markers |
| `MIN_VISIBLE` | 3 | head cells a member needs to become the target |
| `KEEP_VISIBLE` | 1 | head cells that keep last frame's member |
| `REAPPEAR` | 6 | head cells a hidden group needs to come back |
| `SNAP` | 3 | how far a new member's line end may move off the anchor to land on the member |
| `KEEP_SNAP` | 9 | the same for the kept member; also the radius that counts as "head" |
| `MEMBER_SWITCH` | 1.5 | another member must have this many times the kept one's cells… |
| `SWITCH_MARGIN` | 3 | …and at least this many more |
| `DEAD_BAND` | 6 | columns around the centre where a label keeps its side |

### Rules learned while tuning

Only the classic preset was in the first flicker test. Orbiting the mixed
preset in the browser showed labels blinking and lines hopping, so:

- **Visibility counts head cells only**: a member's cells within
  `KEEP_SNAP` of its anchor. Counting all its cells let a visible stem keep
  a hidden head's label lit.
- **Separate thresholds to keep, take and regain a target** (1 / 3 / 6), so
  a group near the edge of visibility doesn't blink.
- **An absolute switch margin** on top of the ratio: with 2 cells against 3,
  the ratio alone switched on noise.
- **No switch to a member across the centre** while the kept member still
  shows, since the line would cross the bouquet. With no kept member,
  members on the label's own side are preferred.
- **Overflow:** a side over capacity (`(H+1)/3` labels) sends the labels
  nearest the centre across; anything still over is dropped, hidden labels
  first.
- **Flicker test windows:** a side may not flip back within 10 orbit steps
  (11.5°); a line end may not hop back within 5. Neighbouring flowers of one
  group that really do take turns hiding each other may still swap; that is
  occlusion, not flicker. The test runs on all 6 presets.

### Colours (`raster.js`)

| Style | RGB |
| :- | :- |
| line | 150, 132, 112 |
| line, highlighted | 232, 214, 180 |
| name | 240, 228, 206 |
| meaning | 201, 168, 104 |
| marker | 255, 244, 220 |
| dimmed bouquet | warm grey ramp, brightest 92, 84, 76 |

Dim label variants fade 45% toward the background (20, 17, 15). In text,
`─` is written as `-`.

### Lab

- Hover highlights only on devices that can hover, and not while the card
  is open. A click opens the card; a click that misses every group closes
  it. A drag over 6 px or a pinch is never a tap.
- Phone: the legend lists every group and dims those not on screen; its
  rows open the card.
- A "labels" button turns them off (`labels=0` in the URL).
- The highlight is drawn by the view (`cellCss` with the highlighted
  objects), not as a `render` option.

### Still open

- On phones the legend takes about 30% of the height, so the bouquet is
  small (Phase F).
- The real-phone check.

## Calls made in writing this up (the user can override)

- Names read `Red rose`, `Coral ranunculus`, `Baby's breath`: colour first,
  as people say it.
- In the lab's single-flower mode there are no labels; they are for
  bouquets.
- Hovering the wrap, ribbon or an accent highlights nothing.

## Left to the builder

- Exact thresholds (visible-cell count, member hysteresis, dead band, snap
  radius), tuned against the presets.
- The dim and line colours, within the existing palette style.
- How the lab toggles labels on and off.

## Decisions

- **One label per entry, no counts.** The highlight shows how many there are
  and where, more clearly than "×7" (user, 2026-12-04).
- **All labels showing, one group highlighted at a time**, rather than one
  label at a time: the meanings are the point of the gift, so they shouldn't
  hide until someone thinks to tap (user, 2026-12-04).
- **Labels in the grid, not HTML**, so one layout serves the viewer, the
  text copy and the email (user, 2026-12-04).
- **No labels for wrap, ribbon or accents**: they have no meaning to show.
