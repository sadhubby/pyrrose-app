# Pyrrose — agent guide

## Project

Pyrrose lets someone build a bouquet, attach a note and/or Spotify song, and
send it as a link (with a picture on phones); the recipient opens it as live
3D ASCII art and taps flowers for their meanings. The app is `web/`, a
DOM-free ASCII engine plus Vite pages, published to
https://sadhubby.github.io/pyrrose-app/ on every merge to `main`. The old
Flutter/three.js/glTF work is under the `pre-ascii-pivot` tag.

Plan and phases: @docs/architecture/ascii-bouquet.md
Engine internals: docs/architecture/ascii-engine.md · new flowers: docs/guides/adding-a-flower-recipe.md

## Commands

- `cd web && npm install` — first-time setup
- `cd web && npm run dev` — http://localhost:4173 (also on LAN): `/` landing, `/create/` creator, `/b/#…` recipient, `/lab/` engine lab
- `cd web && npm run build && npx vite preview --port 4180` — built site with the service worker (offline, install)
- `cd web && npm test` — Vitest; `npx vitest -u` to accept new ASCII snapshots
- `cd web && npm run e2e` — Playwright, builds and serves under /pyrrose-app/ (`npx playwright install chromium webkit` once)
- `cd web && npm run bench` — render-time benchmark

## Conventions

- `web/` is vanilla JS ES modules with JSDoc types; no runtime dependencies.
- `web/src/engine/` must stay DOM-free so it also runs in Node and Deno.
- Session context and docs follow `.claude/skills/serialize-context/SKILL.md`.

## Rules

- **CI**: work reaches main only through a PR whose required checks pass; never push to main.
