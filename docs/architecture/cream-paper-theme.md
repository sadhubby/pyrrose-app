# Cream paper theme

Status: Complete
Last updated: 2026-12-06

## Overview

Pyrrose draws every bouquet as coloured characters on a dark "night"
page. The user wants a second look: a cream, paper-like page, like a
hand-drawn card on watercolour paper (their reference: Christmas trees in
olive green, brick red, mustard and soft pink on cream). The sender
chooses cream paper or night while making the bouquet, and the choice
carries through everything that shows it: the live preview, the share
picture and the recipient's page.

## Goals, non-goals, anti-goals

Goals:
- The sender picks cream paper or night from the first step, and can
  change it at any time.
- The creator page, its live preview and shape thumbnails, the share
  picture and the recipient's page all show the chosen look.
- On cream, every colour stays visible, white flowers included, and the
  bouquet reads like ink or pencil on paper.
- The recipient can switch for themselves while reading.

Non-goals:
- The landing page, the lab and the static link-preview card (`card.png`)
  stay as they are. A per-bouquet preview card waits for the backend.
- Following the phone's own light/dark setting.
- Theming the Spotify player.

Anti-goals:
- A dark bouquet looking or linking any differently than it does today.
- Pale colours (white daisies, baby's breath, tissue paper) vanishing on
  cream.
- The recipient's switch overriding what the next sender chose.

## Approaches

**Where the choice lives in the creator** (the user's call, 2026-12-06):
1. A persistent switch in a slim bar just above back/next, on every step
   (chosen by the user: decide before anything else, change any time).
2. A choice in the Finishing step, next to wrap and ribbon (Claude's
   first proposal). Rejected: the user wants it settled before building.

**The recipient's switch** (the user's call):
1. Not remembered: each bouquet opens as its sender chose; the switch
   lasts while the page is open (chosen).
2. Remembered on that phone. Rejected: it would override the sender.

**How colours become ink on cream** (from a throwaway render of three
sample bouquets, 2026-12-06; the user chose B):
- A. Today's colours on cream. Rejected: white and pale parts disappear,
  pinks wash out.
- B. Ink on paper (chosen): each colour deepened into an ink (lightness
  capped, a little more saturation), and shadows fade toward the paper
  the way the night look's fade toward the dark. Closest to the reference.
- C. A lighter, pastel ink. Rejected in favour of B's depth.

Two fixes to B, agreed with the choice: whites become a soft warm-grey
pencil instead of tan, and pinks stay pink (less saturation boost).

## The design

- **The choice:** night (the default, as today) or cream paper. It is part
  of the bouquet and is saved with the draft like every other choice.
- **In the link:** one new optional field, written only for cream paper,
  so dark bouquets and their links stay exactly as they are. Old links,
  which don't have it, open as night.
- **Creator:** a two-way switch, "cream paper" and "night", in a slim bar
  above back/next on every step. Choosing it changes the whole creator
  page at once: page colours, the live preview and the shape thumbnails.
- **Share picture:** drawn on cream with the ink colours when cream is
  chosen, on both the background-drawing and the on-page paths.
- **Recipient's page:** opens in the sender's choice, the reveal card
  included. A quiet switch at the bottom of the panel, next to "make
  your own bouquet", flips it for this visit only.
- **Page colours on cream:** cream background close to the reference
  paper, dark olive-brown text, a muted line colour; the phone's browser
  bar colour follows the page.
- **Claude's calls** (small gaps a builder would hit):
  - When a flower is tapped, the rest of the bouquet dims toward the
    paper on cream, as it dims toward the dark at night.
  - The lab gets a URL switch for cream, only so the look can be tuned
    and screenshotted; it isn't a lab feature beyond that.
  - The switch is on the Send step too, so the sender can still change it
    there; the picture is redrawn when they do.

## Known edge

As with new flowers, someone who visited before this update may get the
old cached site for one visit; it doesn't know the new field, so a cream
bouquet's link says it can't be opened until a reload. Dark links are
unaffected.

## Left to the builder

- Exact cream and ink values, and how whites and pinks are mapped, tuned
  by eye with the user from screenshots.
- The field's name and values in the link, and the switch's markup and
  styling, keeping the two words "cream paper" and "night".
- How the colour scheme is passed to the engine, the canvas, the picture
  and the pages.

## As shipped

Built on `feat/cream-paper-theme` (2026-12-06), in the plan's order:
`docs/superpowers/plans/2026-12-06-cream-paper-theme.md`.

**The field.** `paper: 'cream'` in the bouquet, written only for cream.
`'night'` and a missing field both normalise to no field, so a night
bouquet's link is byte-identical to before (a test pins the golden link).
Anything else is rejected: `paper: must be cream or night`.

**The ink** (`web/src/engine/paper.js`, DOM-free):
- Each colour is mixed, 2% at a time, toward a deep shade of its own hue
  (HSL lightness 0.3, saturation at most 0.6) blended half-and-half with
  the page ink `#3b3a2c`, until it reaches **3:1** contrast on the paper
  `#f2ead9`. Deep colours already at 3:1 are left as they are.
- Results: red rose `#c81e32` (unchanged), pink `#b77288` (dusty rose),
  waxflower `#a47b85`, yellow `#9c8227` (mustard), green `#5a8c46`
  (olive), kraft `#9e805e`; whites become a warm grey pencil.
- Shades fade from the ink toward the paper, the darkest at 60% ink
  (`CREAM_SHADE_MIN` in `raster.js`): the characters carry most of the
  shading. A tapped flower's surroundings dim toward the paper.

**Pages.** `web/src/ui/paper.js` `applyPaper` sets `:root[data-paper]`
(CSS variables in `style.css`) and every `theme-color` meta tag. The canvas
takes `paper` and has `setPaper`; the share picture and shape thumbnails
read the bouquet's paper. The lab takes `?paper=cream`.

**Creator.** A `fieldset#paper` of two radios, "cream paper" and "night",
in a bar between the steps and back/next (on wide screens, above back/next
in the right column). Changing it updates the page and preview at once,
and re-opens the shape step (thumbnails) or the send step (link and
picture) when one of those is showing.

**Recipient page.** Opens on the bouquet's paper before the card shows.
"cream paper · night" sits beside "make your own bouquet"; it changes the
page and bouquet for this visit only and stores nothing.

**Live check** passed after the merge (PR #19, 2026-12-06), at phone size
in fresh browser windows: cream in the creator turns the page, preview,
thumbnails and share picture cream; its link opens cream on the
recipient page, card included; the switch changes it for the visit only
(a reload opens cream again, nothing stored); a night link opens on
night; no console errors.

### Changes made while building, and why

- **Ink by mixing, not HSL darkening.** The first ink lowered lightness
  until 2.2:1. On screen the bouquets were too faint: shadows were faded
  twice (sparser characters, then a 35% shade floor), and the inks were
  barely darker than the paper. Raising the floor in HSL turned pale pinks
  hot magenta (`#f12e76`). Mixing toward a deep tint warmed by the page ink
  keeps pinks dusty and yellows mustard, like the reference card, at 3:1.
- **No separate white rule.** The first version mapped whites to a fixed
  pencil grey, but a warm off-white (`rgb(244,239,230)`) slipped past the
  white test at 2.2:1. Mixing toward a near-grey deep shade gives whites
  the pencil look on its own.
- **The recipient switch has its own class** (`.own-row`): `.foot` was
  already the lab's footer and drew a border through the link.
