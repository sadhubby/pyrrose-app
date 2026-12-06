# Ruscus, waxflower and statice

Status: Complete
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

## As shipped

Built on `feat/ruscus-waxflower-statice` (2026-12-06).

| Piece | Where |
| :- | :- |
| Recipes | `web/src/extras/ruscus.js`, `waxflower.js`, `statice.js` |
| Catalog entries | `web/src/catalog/extras.json`, after baby's breath |
| Same-for-many names ("5 ruscus", "3 statice") | `MASS` in `web/src/bouquet/words.js` |
| "Wildflower mix" sample | `web/src/lab/presets.js` (pink roses, daisies, statice, waxflower, ruscus; posy, kraft, twine bow) |

Values: ruscus `headRadius` 0.3, `stem { wobble: 0.12, nod: 22 }`, leaves
up to 0.17 long, about 1.9k points at detail 1; waxflower `headRadius`
0.22, `stem { wobble: 0.1, nod: 8 }`, branches 0.6–0.85 long, about 5.7k
points; statice `headRadius` 0.24, `stem { wobble: 0.06, nod: 6 }`,
clusters about 0.085 across, about 4.6k points.

### Changes made while tuning, and why

- **Ruscus: bigger leaves, brighter green.** At first the leaves were too
  small and too dark to show at the rim; they now read as fronds, distinct
  from eucalyptus.
- **Statice: bigger, more saturated clusters on longer branches,** so the
  purple shows between the flowers.
- **Waxflower: much taller sprays** (the user's choice, option 1 of 2; the
  other was a whiter flower with a blush). The layout sets every filler
  about 0.4–0.5 below the flower heads (measured); baby's breath shows
  there because it's white, but pale pink vanished among pink and red
  roses. Raising filler in the layout would move flowers in bouquets
  already sent, so the waxflower's own branches grew instead: its flowers
  now reach 2.69 against the roses' median head height of 2.45 (2.27
  before).

### Verified

- Tests: the strip words for all three; waxflower's meaning in a built
  bouquet; every flower colour plus every extra in one cascade within the
  palette; a full filler mix at the 24 limit builds with every point
  coloured. No existing snapshot changed. 538 passing.
- In the browser: the creator's Greenery step lists Ruscus under greenery
  and Waxflower and Statice under filler with their meanings; a link with
  all three opens on `/b/`, and tapping each shows its strip.

### Live check (2026-12-06, after PR #16)

On the public site, in fresh private browsers with no console errors or
failed requests: the creator's Greenery step lists the three with their
meanings, and a link with all three opens cold on `/b/`, where tapping each
shows its strip ("5 waxflowers", "5 statice", "5 ruscus", with the
scientific names and meanings above).

### Known edge

As with the cherry blossom, someone who visited before this update may get
the old build for one visit, which doesn't know these extras and says the
link can't be opened. A reload fixes it. Left as is.
