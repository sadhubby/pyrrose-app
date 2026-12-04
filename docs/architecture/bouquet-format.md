# Bouquet format (version 2)

Status: In progress (schema done; layout contract lands with `arrange.js` in B1.2)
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
- **The extras' meanings** (eucalyptus = protection, fern = sincerity, baby's
  breath = everlasting love) are common modern ones. They still need
  checking against Greenaway (1884), as `docs/guides/bouquet-research.md`
  recommends.
