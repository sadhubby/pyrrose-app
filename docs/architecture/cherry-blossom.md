# Cherry blossom

Status: Draft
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
- A special "branches" shape or any change to the layout code.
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
