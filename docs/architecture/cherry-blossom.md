# Cherry blossom

Status: Complete
Last updated: 2026-12-05

## Overview

The user wants cherry blossoms in Pyrrose, as a flower a sender can put in a
bouquet. Their reference photos show sprays, not single blooms:

- thin, dark red-brown twigs that fork into side twigs
- clusters of small five-petal pink flowers with darker centres along them
- a few deeper-pink buds and the odd small green leaf
- sprays that rise and arch outward above a vase
- one photo is a bouquet made only of cherry branches tied with a ribbon

## Approaches

1. **A flower in the catalog** (chosen by the user, 2026-12-05). It is picked
   in the Flowers step with a colour and a meaning card, like the rose. Each
   stem is a branching spray that rises above the other flowers, the way
   lavender does. Alone, it gives a bouquet of cherry branches; mixed in, it
   gives airy pink sprays among the other flowers.
2. An extra, like baby's breath. Simpler, but it could never be the main
   flower, so the all-cherry bouquet would be impossible, and it would only
   get an extra's short meaning. Rejected.

## Goals, non-goals, anti-goals

Goals:
- Reads as cherry blossom at ASCII size: dark twigs, pink five-petal
  flowers in clusters, buds.
- Works in every shape (round, posy, cascade, Biedermeier), alone or mixed.
- Old links keep opening. (They store flower names, so adding one is safe.)

Non-goals:
- A special "branches" shape or any change to the layout code. (The bouquet builder does now pass each flower the sky's direction; see "As shipped".)
- Per-colour meanings: no well-known ones exist, so the strip shows the
  general meaning.

Anti-goals:
- Pink so pale it reads as white in ASCII.
- Sprays so wide or tall they hide the other flowers' faces.

## The design

- **Catalog entry** (`flowers.json`):
  - id `cherry-blossom`, name "Cherry blossom", *Prunus serrulata*
  - meaning "The beauty of fleeting moments" (the Japanese *sakura* sense;
    Claude's proposal, accepted with option 1)
  - colours: soft pink, deep pink, white (a faint blush, so the white still
    reads as blossom). The pinks are a step deeper than the real flower.
  - role `secondary`
- **Recipe** (`web/src/flowers/cherryBlossom.js`), following
  `docs/guides/adding-a-flower-recipe.md`:
  - the spray grows *up* from the flower's origin, like lavender, so in a
    bouquet it stands above the dome
  - a main twig that forks into 2–3 side twigs (seeded), arching outward
  - clusters of blossoms on short stalks along the twigs; each blossom has
    five rounded, slightly cupped petals with the small notch at the tip
    that marks a cherry petal, and a darker centre with a few stamens
  - deeper-pink buds near the twig tips, and a few small green leaves
  - a dark red-brown woody stem below, nearly straight
  - every copy differs a little (seeded), as with the other flowers
- **Words:** "3 pink cherry blossoms" in the recipient's strip.
- **Plan doc** (`ascii-bouquet.md`), fixed on the same branch: the
  recipient page section (`/b/#…`, tap for meaning, no leader lines), the
  creator's Send step (share, copy link, "Email it", open it), the
  end-to-end check (no `?s=` links), the repo migration marked done, and
  9 flowers instead of 8.

## Left to the builder

- Exact colours, sizes, blossom counts and stem values (`wobble`, `nod`),
  tuned by looking at it in the lab and in mixed bouquets; within the
  recipe point budget (14k at detail 1).
- Whether a lab preset shows it off.

## Known edge

Someone who visited Pyrrose before this update and then opens a link with
cherry blossoms may get the old build for one visit (the service worker
updates in the background), which doesn't know the flower and says the
link can't be opened. A reload fixes it. Left as is.

## As shipped

Built on `feat/cherry-blossom-branches` (2026-12-05).

| Piece | Where |
| :- | :- |
| Recipe | `web/src/flowers/cherryBlossom.js` |
| Catalog entry | `web/src/catalog/flowers.json` (last) |
| The sky's direction for recipes | `stemCloud` in `web/src/bouquet/build.js`, option `up` |
| "Cherry branches" sample | `web/src/lab/presets.js` (pink 5, deep pink 2, bare stems, blush satin tails) |

Values: colours pink `#f4a0bf`, deep pink `#e8709c`, white `#f6e2e9`;
`headRadius` 0.3; `stem: { wobble: 0.08, nod: 6 }`; main twig 1.35 tall,
2–3 side twigs about 0.5 long; clusters of 2–3 blossoms; about 6.7k points
at detail 1.

### Changes made while building, and why

- **Bigger, airier sprays.** The first spray (0.5 tall, twigs 0.009 thick)
  read as a pink blob, and a cherry-only bouquet looked like tufts on bare
  stems. Longer twigs, smaller clusters starting further up, twigs 0.014
  thick (thinner ones vanish in ASCII) and a larger `headRadius`.
- **Taller sprays that turn toward the sky** (the user's choice, option 1
  of 2: sprays rise above the other flowers rather than stay accents at
  the rim). Cherry blossom is a secondary flower, so it sits on the rim
  and its spray leaned out about 36° with its slot (measured); even a long spray only came level
  with the roses. The bouquet builder now passes each flower recipe `up`,
  the sky's direction in its own space (like the `down` vines already
  get), and the spray turns 90% of the way toward it. Other recipes ignore
  it, so existing bouquets don't change. In the mixed test bouquet the
  roses top out at 2.4–2.9 and the sprays at 2.94–3.15.
- **Small parts sample finer.** Stamens are single points and centres and
  stalks use 2× detail, so the point count still halves with detail.

### Verified

- Tests: the spray rises and spreads; a cherry-only bouquet builds in every
  shape with each stem tied at the binding; every spray in a mixed bouquet
  points within 30° of the sky; all three colours with every other flower
  fit the palette; the strip reads "3 deep pink cherry blossoms" /
  "Cherry blossoms signify the beauty of fleeting moments." 501 passing.
- In the browser: the creator lists "Cherry blossom · the beauty of
  fleeting moments"; tapping sprays on the recipient page gives the right
  strip; the user picked taller sprays from screenshots of the lab sample
  and a mixed bouquet.

### Live check (2026-12-05, after PR #10)

On the public site: the creator adds "Pink cherry blossom" with pink, deep
pink and white swatches; its link opens fresh, the spray rises above the
roses, and tapping it shows "Pink cherry blossom — The beauty of fleeting
moments".
