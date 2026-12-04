# Bouquet format (version 2)

Status: In progress (schema and layout v1 done; assembly in B1.3)
Last updated: 2026-12-04

## Overview

A bouquet is stored and sent as a small JSON document of choices, not
geometry. The viewer rebuilds the 3D bouquet from it deterministically. The
same file, `web/src/bouquet/schema.js`, validates it in the creator, the lab
and the Phase E edge function. That is why it has no imports and no DOM, and
why the catalogs (`catalog/flowers.json`, `catalog/extras.json`) are passed
in rather than imported.

## Technical specs

`validateBouquet(input, { flowers, extras })` returns either
`{ ok: true, bouquet }` or `{ ok: false, errors: [{ path, message }] }`.
`formatErrors` prints them as `stems[1].color: "teal" is not a colour of tulip`.

Normalisation, so equal bouquets serialise to identical JSON:

- Missing fields get defaults:
  - version 2 and the newest layout version
  - a random uint32 seed
  - shape `round`
  - count 1, and the flower's first colour
  - a kraft wrap and a satin bow, in their catalog colours
- Keys come out in one fixed order, and colours are lower-cased.
- `trailing` and `accents` are always present as empty lists. B2 fills them
  without changing the shape of the document.
- `note` and `song` are left out entirely when empty.
- Text: names (`to`, `from`) collapse whitespace and control characters into
  single spaces. Messages keep line breaks (CRLF becomes LF) and lose other
  control characters. Both are trimmed.

Limits:

| What | Limit |
| :- | :- |
| count per entry | whole number, 1–12 |
| flower stems in total | 30 |
| filler + greenery in total | 24 |
| `note.to`, `note.from` | 40 characters |
| `note.message` | 500 characters |
| `song.spotifyTrackId` | 22 letters and digits |

Characters are counted as Unicode code points, so an emoji counts once.

### Layout version 1 (`web/src/bouquet/arrange.js`)

`arrange(bouquet, catalogs)` turns a bouquet into one placement per stem:
- the head's world position
- the unit stem axis
- a spin
- the recipe-to-world transform
- the distance to the binding point
- the stem length down to the cut plane
- a `variant` number that seeds that flower's look

Geometry:

- The binding point is the origin. Every stem is a straight axis from its
  head through it, and is cut level at y = −1.
- Heads sit on a sphere cap: 60° for round, 48° for posy. The cap's centre
  is `0.5 + 0.3·R` above the binding, where R is the dome radius. That makes
  rim stems cross at about 30–40°, not the cap's 60°, as in a hand-tied
  spiral.
- R is chosen so the heads cover 80% of the cap's area.
- Slots use equal-area phyllotaxis, in this order:
  - focal flowers innermost
  - then secondary flowers, filler and (posy only) half the greenery,
    interleaved evenly
  - the rest of the greenery in a ring 4–22° beyond the rim, sunk 0.1
  - filler is sunk 0.08
- A relaxation pass then pushes apart any heads closer than 0.9 × the sum of
  their radii. Mixed head sizes otherwise came as close as 0.22 × in a sweep
  of 200 seeds.
- `wrapFrame` is an hourglass: gathered at the binding (where the ribbon
  goes), flaring up to just under the rim heads and down past the stems'
  splay. `wobbleScale` calms the stems' natural bends as the bouquet fills
  up (1 at a few stems, 0.5 at 30).

**What layout version 1 freezes.** All of the following decides where a head
lands. Once a real bouquet has been sent, changing any of it needs
`LAYOUT_VERSION` 2, with version 1 kept alongside so old bouquets still look
the same:
- the RNG stream (`"layout1:<seed>"`) and the order of draws: variants in
  `obj` order, then the phase, the per-slot jitter in slot order, the ring,
  and the spins in `obj` order
- every constant listed above, and the slot-ordering rules
- `obj` numbering: stems, then filler, then greenery, in entry order
- each catalog entry's `headRadius`

Until the first real send (Phase E), all of these may still be tuned freely.

## Decisions

- **Strict: unknown fields are errors, not ignored.** Bouquets are stored and
  emailed, so a typo such as `colour` must fail loudly in the creator rather
  than silently produce a different bouquet. The exception is a wrap or
  ribbon of `"none"`, which drops a leftover colour or style: that is
  ordinary creator state, not a mistake.
- **Duplicate entries are rejected, not merged.** Merging would change the
  entry order, and the layout depends on that order.
- **Shapes and features from B2 are named in their errors** ("coming in
  B2"), so the creator can show them as disabled rather than unknown.
- **The song is stored as a track ID, not a link.** Turning a pasted link
  into an ID is the creator's job (`ui/spotify.js`, Phase D). The stored
  form has one valid spelling, and nothing that could carry tracking query
  strings.
- **Head sizes are catalog values (`headRadius`), not measured from the
  recipe.** Measuring would make a reshaped rose move the heads of every
  bouquet already sent. Recipe looks can then change freely, and layouts stay
  put.
- **Phyllotaxis plus relaxation rather than either one alone.** Phyllotaxis
  gives the even, spiralled spread of a hand-tied bouquet. Relaxation fixes
  only the overlaps that mixed sizes leave behind, so the spiral survives.
- **The dome's centre sits above the binding point** instead of at it. With
  the centre at the binding, rim stems would leave at 60° and splay so far
  below the binding that no wrap could hold them.
- **A posy is flatter, not automatically smaller.** With the same contents it
  is slightly wider than a round bouquet, because half its greenery joins
  the dome. A posy looks small because people put fewer stems in it.
- **The extras' meanings** (eucalyptus = protection, fern = sincerity, baby's
  breath = everlasting love) are common modern ones. They still need
  checking against Greenaway (1884), as `docs/guides/bouquet-research.md`
  recommends.
