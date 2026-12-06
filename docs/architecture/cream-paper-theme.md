# Cream paper theme

Status: Draft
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
