# Bouquet research

_Collected 2026-12-04 for the ASCII bouquet pivot (see [ascii-bouquet.md](../architecture/ascii-bouquet.md))._


**Hand-tied spiral method.** This is the method the arrangement algorithm follows.
1. **Prepare.** Strip the lower foliage and recut the stems.
2. **Spiral.** Start with focal flowers and hold each new stem at about 45°, crossing in the same direction. Turn the bouquet as stems are added so it stays balanced.
3. **Layer.** Add secondary flowers, then filler, then greenery, spread evenly.
4. **Bind.** Tie at a single binding point and cut the stems to an even length. A good spiral can stand up on its own.
5. **Finish.** Cover the binding with ribbon or yarn.

A common ratio: 1 focal flower to a few secondary varieties, with about 3 filler stems per focal flower and greenery filling the gaps.

**Shapes:**
- **Round:** classic and structured.
- **Posy:** smaller and looser, with more greenery.
- **Nosegay / tussie-mussie:** a tight round bunch of uniform length.
- **Biedermeier:** concentric rings, which give a striped effect.
- **Cascade / waterfall:** a round top that trails into a teardrop. Built as a hand-tied spiral, with the trailing parts added last.
- **Pageant / arm sheaf:** long stems carried in the crook of the arm.
- **Pomander:** a full sphere hung from a ribbon.

**Extras:**
- **Greenery:** eucalyptus (silvery, drapes softly), ruscus, leatherleaf and fern.
- **Trailing vines:** ivy (the classic "waterfall" shape), jasmine vine, amaranthus and trailing eucalyptus.
- **Filler:** baby's breath, waxflower, spray roses, mini carnations and chamomile.
- **Wraps:** brown kraft paper, translucent tissue underneath, satin or lace ribbon wound over the binding, long ribbon tails echoing the vines.
- **Accents:** wired-in brooches, pearl strands, heirloom charms (photo, cameo, small tag).

**Flower meanings (floriography).** Victorian meanings were never one fixed standard, and sources disagree. Examples:
- Tulip: "perfect lover" or "boldness".
- Peony: "bashfulness" or "prosperity".
- Sunflower: "adoration" for the dwarf variety, "haughtiness" for the tall one.

The catalog should hold one curated one-line meaning per flower, plus per-colour meanings where they are well known, such as rose colours. Kate Greenaway's *Language of Flowers* (1884) is the reference to check against.

**Rendering references:**
- three.js `AsciiEffect` default ramp `' .:-=+*#%@'` and the luminance formula `0.299r + 0.587g + 0.114b`. Not used, but they inform the ramp.
- A Codrops article on real-time ASCII shaders.
- The donut.c-style z-buffered point sampling that this plan uses.

**Spotify:**
- The oEmbed endpoint turns a track URL into embed markup and needs no auth.
- Embeds may play only 30-second previews for listeners who aren't logged in.
- The iFrame control API officially covers podcasts only, so v1 uses a plain embed iframe.

**Sources:**
- Spiral method: [Flower Moxie](https://flowermoxie.com/pages/how-to-build-a-bouquet-with-the-spiral-method), [Homes & Gardens](https://www.homesandgardens.com/living/how-to-create-a-hand-tied-bouquet), [Floral Design Institute](https://floraldesigninstitute.com/flower-school-hand-tied-bouquet-tutorial.html), [Plantagen](https://plantagen.se/en/articles/tips-and-tricks/indoor-plants-and-interior/create-your-own-flower-bouquet-learn-the-spiral-technique), [Bloom & Wild](https://bloomandwild.com/diy-hand-tied-bouquet)
- Shapes: [Wikipedia: Flower bouquet](https://en.wikipedia.org/wiki/Flower_bouquet), [The Knot glossary](https://www.theknot.com/content/a-glossary-of-bouquets-and-wedding-flowers), [FiftyFlowers: 12 types](https://fiftyflowers.com/blogs/wedding-flowers/12-types-of-wedding-bouquets), [WeddingWire shape glossary](https://www.weddingwire.ca/wedding-ideas/wedding-bouquet-shape-glossary--c186)
- Cascade and vines: [The Knot: cascade bouquets](https://www.theknot.com/content/cascade-bouquets), [Florists' Review: cascade](https://floristsreview.com/?p=881304), [FiftyFlowers: greenery](https://fiftyflowers.com/blogs/wedding-flowers/how-to-choose-the-best-greenery-for-your-wedding-flowers)
- Filler and wraps: [FiftyFlowers DIY tutorial](https://fiftyflowers.com/blogs/diy-flowers/how-to-diy-wedding-bouquet-tutorial), [The Daily Star](https://www.thedailystar.net/shout/news/guide-building-bouquet-3246691), [WeddingWire wraps](https://www.weddingwire.com/wedding-ideas/13-beautiful-bouquet-wrap-ideas), [HGTV brooch bouquet](https://www.hgtv.com/design/make-and-celebrate/handmade/how-to-make-a-brooch-bridal-bouquet)
- Meanings: [Farmer's Almanac](https://www.almanac.com/flower-meanings-language-flowers), [Iowa State Extension](https://yardandgarden.extension.iastate.edu/how-to/flowers-and-their-meanings-language-flowers), [Farmgirl Flowers](https://farmgirlflowers.com/blog/flower-meanings-language-of-flowers)
- ASCII rendering: [three.js AsciiEffect](https://threejs.org/docs/pages/AsciiEffect.html), [Codrops: Efecto ASCII shaders](https://tympanus.net/codrops/2026/01/04/efecto-building-real-time-ascii-and-dithering-effects-with-webgl-shaders), [Emil Widlund: rendering as ASCII](https://polar.sh/emilwidlund/posts/the-secrets-behind-rendering-anything-as-ascii)
- Spotify: [oEmbed reference](https://developer.spotify.com/documentation/embeds/reference/oembed), [Embeds overview](https://developer.spotify.com/documentation/embeds)
