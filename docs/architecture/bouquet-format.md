# Bouquet format (version 2)

Status: Complete (B1 and B2: all four shapes, vines and accents)
Last updated: 2026-12-06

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
- `trailing` and `accents` are always present as lists, empty when unused.
- `accents` is a list of accent ids (`pearls`, `brooch`, `charm`), each at
  most once, kept in the order given. `null` counts as none.
- `note` and `song` are left out entirely when empty.
- `paper` is `'cream'` or left out: `'night'` and a missing field both
  mean night, so night links are unchanged from before the field existed.
  See `cream-paper-theme.md`.
- Text: names (`to`, `from`) collapse whitespace and control characters into
  single spaces. Messages keep line breaks (CRLF becomes LF) and lose other
  control characters. Both are trimmed.

Limits:

| What | Limit |
| :- | :- |
| count per entry | whole number, 1–12 |
| flower stems in total | 30 |
| filler + greenery in total | 24 |
| trailing vines in total | 8 |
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
- Heads sit on a sphere cap: 60° for round, 48° for posy, 56° for cascade
  and 58° for Biedermeier. The cap's centre is `0.5 + 0.3·R` above the
  binding, where R is the dome radius. That makes
  rim stems cross at about 30–40°, not the cap's 60°, as in a hand-tied
  spiral.
- R is chosen so the heads cover 80% of the cap's area.
- **Biedermeier** places rings instead of the phyllotaxis below. Each
  flower entry, then each filler entry, gets a band of the cap sized by its
  heads' area, outward in entry order:
  - A band whose heads fit on one circle gets an evenly spaced ring, ±1° and
    ±0.04 rad of jitter. A lone first flower sits dead centre.
  - A wider band is filled by phyllotaxis within it.
  - Smaller heads are lifted by 0.8 × the difference from the biggest head,
    so the ring tops meet in one smooth dome.
  - Greenery forms the collar ring at the rim, as for round.
- Other shapes' slots use equal-area phyllotaxis, in this order:
  - focal flowers innermost
  - then secondary flowers, filler and (posy only) half the greenery,
    interleaved evenly
  - the rest of the greenery in a ring 4–22° beyond the rim, sunk 0.1
  - filler is sunk 0.08
- Greenery stems are short: they end 0.3 past the binding instead of at the
  cut line, so only flower and filler stems set the width of the wrap's
  skirt.
- Trailing vines leave the rim 0–8° past it, sunk 0.05, spread evenly over
  a front arc around +z, under the bow: ±0.85 rad for round and posy, ±0.6
  for a cascade. Their stems are short, like greenery's. Each gets:
  - `trail`, how far it drops: 1 for round, 0.8 for posy and 3 for a
    cascade, ±25%. In a cascade the outer vines are shorter, by
    `1 − 0.55·a²` where `a` runs from −1 to 1 across the arc, so the
    trails form a teardrop.
  - `down`, world down in its own frame
  - `reach`, how far it arches out first: from its head out to 0.12 past
    the wrap's top edge, so it drapes over the paper instead of hanging
    inside it
- A relaxation pass then pushes apart any heads closer than 0.9 × the sum of
  their radii. Mixed head sizes otherwise came as close as 0.22 × in a sweep
  of 200 seeds.
- `wrapFrame` is an hourglass:
  - gathered at the binding (waist radius 0.13), where the ribbon goes
  - flaring up to 0.85 × the rim heads' height, so the paper frames the
    bouquet
  - flaring down 0.55 past the binding, wide enough for the flower stems'
    splay `wobbleScale` calms the stems' natural bends as the bouquet fills
  up (1 at a few stems, 0.5 at 30).

**What layout version 1 freezes.** All of the following decides where a head
lands. Once a real bouquet has been sent, changing any of it needs
`LAYOUT_VERSION` 2, with version 1 kept alongside so old bouquets still look
the same:
- the RNG stream (`"layout1:<seed>"`) and the order of draws: variants in
  `obj` order, then the phase, the per-slot jitter in slot order, the ring,
  and the spins in `obj` order
- the vines' separate stream (`"layout1:<seed>:trailing"`): their variants,
  then their rim slots and trails, then their spins
- every constant listed above, and the slot-ordering rules
- `obj` numbering: stems, then filler, greenery and trailing vines, in
  entry order
- each catalog entry's `headRadius`

Until the first real send (Phase E), all of these may still be tuned freely.

### Assembly (`web/src/bouquet/build.js`)

`buildBouquet(bouquet, catalogs, { detail })` runs `arrange`, builds each
stem with its recipe, and appends everything into one cloud. It returns:
- the cloud
- one shared palette
- bounds (also used as the framing focus)
- `objects[]`, one per stem: `obj`, kind, id, name, colour and its meaning,
  meaning, role, and `anchor`, the world centre of the bloom's petal points.
  These are what Phase C's labels and tap-to-info read.
- the layout
- `missing`: extras with no recipe yet. They are skipped instead of failing.

Contract:
- **`obj` is the placement's `obj`**, so `hitTest` on the grid maps straight
  to `objects`. The wrap, the ribbon, then each accent in list order follow
  the stems as the next numbers. A `"none"` wrap or ribbon adds no object,
  so the numbers close up.
- **Palette blocks:** one per kind + id + colour, shared by every stem that
  uses it, appended at `palOffset`. Index 0 of each block is unused, because
  recipes number their palettes from 1. More than 256 entries throws.
- **Recipes receive** `length` (head to cut line), `bindAt` (head to
  binding), `variant` and `wobbleScale`. A recipe must:
  - bend its stem only above `bindAt` (`naturalStem`'s `bendUntil`)
  - strip leaves that would fall below it
  - seed its variation from `variant`, not from `obj`

  A lone flower omits all four and behaves exactly as before.
- **Accents** are finishing pieces, built in world space from the
  `wrapFrame` like the wrap and ribbon. They receive `wrapped` and the
  ribbon's id, because where they sit depends on both:
  - **pearls:** with a wrap, about 2.5 turns spiralling down the skirt from
    just under the ribbon. With bare stems, two turns round the tie,
    riding on the stem fan.
  - **brooch:** pinned front-centre on the bow's knot, or on the band (or
    bare tie) when there is no ribbon. It tips up 12°.
  - **charm:** a gold heart locket on a 0.13 chain from the band's lower
    edge, about 50° right of the front so it clears the tails, lying on the
    skirt (or the stem fan).
  The bare stem fan is modelled as radius `0.06 + 0.9·depth`, measured on
  the presets.
- **Clipping:** points below the cut line are dropped while appending
  (`appendCloud`'s `clipBelowY`), which gives the stems a level cut. Vines
  are not clipped: their trails may hang below it.
- **Caching:** each stem's geometry is cached by everything that shapes it
  (flower, detail, variant, length, binding distance, wobble scale, and a
  vine's down, trail and reach), so a colour change or a rebuild after a
  zoom reuses it.

Measured (Node, this dev machine), for the 30-stem "mixed" preset:

| Detail | Points | Render | Build (cold) |
| :- | :- | :- | :- |
| 0.6 | 187k | 2.9 ms/frame | 156 ms |
| 1 | 430k | 5.8 ms/frame | 289 ms |

These figures include greenery, filler, wrap and ribbon. The preset mixes
sunflowers, roses, tulips and daisies. At normal framing
the view picks detail 0.5 (158k points, 2.1 ms in Chrome). Detail 1 appears
only when zoomed in.

**Known issue:** a cold build blocks the main thread. It runs in idle time,
but on a phone it may still be a visible pause on load and when zooming
changes the detail level. If it shows up in the real-phone check, move
building to a worker or spread it over several idle callbacks.

## Decisions

- **Strict: unknown fields are errors, not ignored.** Bouquets are stored and
  emailed, so a typo such as `colour` must fail loudly in the creator rather
  than silently produce a different bouquet. The exception is a wrap or
  ribbon of `"none"`, which drops a leftover colour or style: that is
  ordinary creator state, not a mistake.
- **Vines draw from their own random stream.** With one stream, adding a
  vine would shift every later draw and reshuffle the whole bouquet. Now a
  sender can add or remove ivy and the flowers stay where they were.
- **Vines are allowed on every shape**, not only the cascade. Ivy spilling
  over the front of a round bouquet is common. The cascade gives them long,
  tapering trails from a narrower arc.
- **A cascade needs at least one trailing vine.** The vines are what make a
  cascade; without them it would draw as a slightly smaller round bouquet.
  The schema says so, rather than quietly drawing something that doesn't
  look like what was chosen.
- **The cascade's trails are 3 units, about twice the dome's height.** At
  2.2 they ended level with the cut stems and read as a round bouquet with
  vines. Real cascades fall well below the hand.
- **Duplicate entries are rejected, not merged.** Merging would change the
  entry order, and the layout depends on that order.
- **Accents have no colour or meaning in v1.** They are ids only. Pearls,
  gold and crystal are what people expect, and floriography doesn't cover
  jewellery. A colour can be added later as an optional field without
  breaking stored bouquets.
- **Accents rest on the handle, never through it.** The charm and pearls
  follow the wrap's outline, or the fan of bare stems, which flares as fast
  as the skirt does. The first bare-stem pearls were wound at the ribbon's
  radius and were buried among the stems.
- **A Biedermeier's ring order is the entry order.** The sender chooses the
  stripes by the order they add flowers; two colours of one flower are two
  entries, so they make two rings. Filler rings come after the flower
  rings.
- **Biedermeier lifts smaller heads.** A real one is clipped even. At first
  a ring of ranunculus between taller roses was hidden by the roses'
  petals.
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
- **Leaves below the binding are stripped** (rose sprays move into the part
  of the stem above the binding; tulip leaves near the base are dropped).
  That is what florists do, and it keeps foliage from poking through the
  wrap.
- **The default satin colour is a deeper rose pink (`#e3859c`), not the
  pale pink from the first plan.** Pale colours shade toward white, so at
  ASCII sizes the ribbon read as white. A stronger colour keeps its hue in
  shadow. Anyone can still pick a pale ribbon.
- **The bow is about a quarter of a typical bouquet's width.** A first,
  realistically small knot covered under ten character cells and couldn't
  be seen.
- **Variation is seeded by the layout's `variant`, not `obj`.** `obj` is the
  stem's index, so seeding from it would give two bouquets with the same
  entries identical roses whatever their seed. Seeding from the variant
  makes "shuffle" change the flowers as well as their positions.
- **Meanings, checked against Greenaway (1884)** on 2026-12-06, using the
  Project Gutenberg text (ebook #31591):
  - Agree with the book: rose (love), red tulip, daisy, dwarf sunflower,
    peony ("shame, bashfulness"), ranunculus ("you are radiant with
    charms"), lily (imperial lily, "majesty"), white lily ("purity,
    sweetness"), ivy, jasmine.
  - Fern is now "Fascination", Greenaway's meaning (the user's choice).
    It was "Sincerity", a modern one.
  - Kept as modern meanings because the book's would be the wrong message
    for a gift (the user's choice): lavender "Devotion" (book: distrust),
    hanging amaranthus "Undying love" (love-lies-bleeding: "hopeless, not
    heartless"), yellow rose "Friendship" (book: decrease of love,
    jealousy), yellow tulip "Cheerful thoughts" (book: hopeless love).
  - Kept although the book differs: tulip "Perfect love" (book: fame),
    white rose "Innocence" (book: "I am worthy of you"), cherry blossom
    "The beauty of fleeting moments" (the book lists only the cherry
    tree, "good education").
  - Not in the book, so modern: red rose "Romantic love" (the book has
    only deep red, "bashful shame"), pink rose, purple tulip, eucalyptus,
    baby's breath, and (added 2026-12-06) ruscus "Thoughtfulness",
    waxflower "Lasting success" and statice "Remembrance". The book's "wax
    plant" (susceptibility) is hoya and its "thrift" (sympathy) a cousin of
    statice, so neither applies.
