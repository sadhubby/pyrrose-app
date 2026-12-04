# Pyrrose — agent guide

## Project

Pyrrose lets someone build a bouquet, attach a message and/or Spotify song, and
email it; the recipient orbits the bouquet as live 3D ASCII art with labelled
flower meanings. The project is mid-pivot from 3D models (Flutter `app/`,
three.js `viewer/`, glTF `tool/`) to a DOM-free ASCII engine in `web/`.
The legacy folders stay untouched until the migration commit.

Plan and phases: @docs/architecture/ascii-bouquet.md
Engine internals: docs/architecture/ascii-engine.md · new flowers: docs/guides/adding-a-flower-recipe.md

## Commands

- `cd web && npm install` — first-time setup
- `cd web && npm run dev` — http://localhost:4173 (also on LAN): `/` landing, `/create/` creator, `/b/#…` recipient, `/lab/` engine lab
- `cd web && npm run build && npx vite preview --port 4180` — built site with the service worker (offline, install)
- `cd web && npm test` — Vitest; `npx vitest -u` to accept new ASCII snapshots
- `cd web && npm run bench` — render-time benchmark

## Conventions

- `web/` is vanilla JS ES modules with JSDoc types; no runtime dependencies.
- `web/src/engine/` must stay DOM-free so it also runs in Node and Deno.
- Session context and docs follow `.claude/skills/serialize-context/SKILL.md`.

## Rules
