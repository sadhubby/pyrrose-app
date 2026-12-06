# Pyrrose

Make a bouquet and send it. The person you send it to opens a link and finds
it waiting as live 3D ASCII art: they can turn it, zoom in, and tap any
flower to read what it means. A note and a Spotify song can go with it.

**Live:** https://sadhubby.github.io/pyrrose-app/

## How it works

- **The creator** (`/create/`) is a phone-first web app you can install to
  your home screen. You pick a shape (round, posy, cascade or Biedermeier),
  flowers and colours, greenery and trailing vines, a wrap, a ribbon and
  accents, then add a note and a song.
- **Sending** packs the whole bouquet into the link itself, after the `#`.
  There is no server and no account. On a phone, "share" sends the link with
  a picture of the bouquet; "email it" opens your own mail app.
- **The recipient page** (`/b/#…`) shows a card ("A bouquet from Sam"), then
  the bouquet assembles stem by stem. Tap a flower for its name and meaning
  ("Yellow tulips signify cheerful thoughts. Tulips in general represent
  perfect love.").
- **The engine** draws each flower from a small math recipe, sampled to
  points and shaded into coloured characters with a depth buffer (the
  donut.c technique). It doesn't touch the DOM, so it also runs in Node.

Anyone with a link can read its note, so the creator says so before you
send.

## Repository layout

```
pyrrose-app/
├── web/                     # the app: Vite multi-page site, vanilla JS
│   ├── index.html           # landing
│   ├── create/  b/  lab/    # creator, recipient page, engine lab
│   ├── public/              # icons and the link-preview card picture
│   ├── scripts/             # bench and build helpers
│   ├── src/
│   │   ├── engine/          # DOM-free ASCII renderer
│   │   ├── flowers/ extras/ # one recipe per flower, greenery, wrap, ribbon…
│   │   ├── bouquet/         # schema, arrangement, assembly, words
│   │   ├── catalog/         # flowers.json, extras.json (meanings, colours)
│   │   ├── share/           # link packing, the shared picture, email text
│   │   ├── creator/ viewer/ # the two pages
│   │   └── ui/              # the canvas view (orbit, zoom, move, tap)
│   └── test/                # Vitest, with ASCII snapshots
├── backend/                 # Supabase schema, for the backend "later"
├── docs/                    # architecture, guides, session notes
└── .github/workflows/       # publishes web/ to GitHub Pages
```

## Development

```sh
cd web
npm install
npm run dev        # http://localhost:4173 (also on your LAN)
npm test           # Vitest; npx vitest -u accepts new ASCII snapshots
npm run bench      # render-time benchmark
npm run build && npx vite preview --port 4180   # the built site, offline and install
```

Every merge to `main` that touches `web/` tests, builds and publishes the
site (`.github/workflows/pages.yml`). The build reads the site's address
from `SITE_URL`; it sets the page path and the link-preview picture.

## Phases

| Phase | | Status |
| :- | :- | :- |
| A, A2 | ASCII engine and quality pass | done |
| B | Bouquets: 9 flowers, 4 shapes, 9 greenery, filler and vines | done |
| C | Labels and the info card (lab) | done |
| D | Creator PWA and the share link | done |
| E | Recipient page | done |
| F | Sharing as a picture, "email it", preview card | done |
| G | Online at GitHub Pages | done |
| Next | Phone checks of creating a bouquet | in progress |
| Future | Backend: short links, emails sent by Pyrrose | not started |

Plan and decisions: [docs/architecture/ascii-bouquet.md](docs/architecture/ascii-bouquet.md).
What's next and why: [docs/architecture/next-steps.md](docs/architecture/next-steps.md).

## History

Pyrrose began as a Flutter app with 3D models, a three.js viewer and a
glTF pipeline. That work is kept under the `pre-ascii-pivot` tag.
