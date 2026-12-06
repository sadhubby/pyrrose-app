# Ruscus, waxflower and statice

Status: Draft
Last updated: 2026-12-06

## Overview

The plan (`ascii-bouquet.md`) promised ruscus as greenery and waxflower and
statice as filler, but Phase B shipped without them, so every bouquet's
filler is baby's breath. The user asked to add the three (2026-12-06) to
give senders more to choose from, with their meanings checked against
Greenaway (1884).

## Goals, non-goals, anti-goals

Goals:
- Each reads as itself at ASCII size and is distinct from what's there:
  ruscus from eucalyptus and fern, waxflower and statice from baby's
  breath.
- They appear in the creator's Greenery step and the recipient's strip
  with no code change outside the recipes, catalog and tests.
- Old links keep opening and look the same.

Non-goals:
- A colour choice for extras (the user chose fixed colours).
- The optional ideas from the research (more fillers, leatherleaf, more
  shapes); they stay in `TODO.txt`.

Anti-goals:
- Changing how existing bouquets look (baby's breath, eucalyptus and fern
  stay untouched).
- Filler so big or dark that it hides the flowers' faces.

## Approaches

1. **One recipe file per extra**, built like the existing extras (chosen;
   the only sensible way). Catalog-driven, so the creator, link, layout
   and strip pick them up.
2. A shared "spray" recipe for baby's breath, waxflower and statice.
   Rejected: the three look different, and reworking baby's breath would
   change bouquets already sent.
3. A colour choice for filler (statice and waxflower swatches). Rejected
   by the user in favour of fixed colours: it needs a format, link and
   creator change for a small gain.

## The design

| | Ruscus | Waxflower | Statice |
| :- | :- | :- | :- |
| Kind | greenery | filler | filler |
| Scientific name | *Ruscus hypophyllum* | *Chamelaucium uncinatum* | *Limonium sinuatum* |
| Look | long arching stems with alternating small, pointed, glossy oval leaves | woody branching sprigs, needle leaves, clusters of small five-petal flowers with darker centres | stiff winged stems branching into flat-topped clusters of papery florets with tiny white centres |
| Colour (fixed) | dark glossy green | pale pink | purple |
| Meaning (modern) | Thoughtfulness | Lasting success | Remembrance |
| Strip | "5 ruscus" / "Ruscus signifies thoughtfulness." | "3 waxflowers" / "Waxflowers signify lasting success." | "3 statice" / "Statice signifies remembrance." |

- **Meanings:** none of the three is in Greenaway's book, so all are
  modern (approved by the user, 2026-12-06). The book's "Wax plant"
  (susceptibility) is hoya, not waxflower, and its "Thrift" (sympathy) is
  a cousin of statice, not statice.
- **Words:** ruscus and statice are the same for one and many and take a
  singular verb, like eucalyptus (`MASS` in `bouquet/words.js`).
- Each recipe follows `docs/guides/adding-an-extra.md`: seeded by
  variant, `naturalStem` with `bendUntil`, foliage above `bindAt`,
  florets tagged `PART.petal`.

## Left to the builder

- Exact shapes, sizes, shades, `headRadius` and `stem` values, tuned by
  eye in the lab and in mixed bouquets; within the per-recipe point
  budget.
- Whether a lab preset shows them off, and which.
