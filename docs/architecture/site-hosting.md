# Putting Pyrrose online (Phase G)

Status: Draft
Last updated: 2026-12-05

## Overview

Pyrrose goes online at **`https://sadhubby.github.io/pyrrose-app/`**, so
anyone can make a bouquet and send it, and the link opens anywhere. Every
merge to `main` tests, builds and publishes the site. The old Flutter and
three.js project leaves the repo at the same time, so the README describes
what Pyrrose is now.

Phase G is done when the public address works end to end: make a bouquet,
send it, open the link, install the creator to a phone's home screen.

## Goals, non-goals, anti-goals

Goals:
- One address, published automatically from `main`.
- Links pasted in chats show the preview card with its picture.
- The live site is secure (`https://`), which unlocks the phone share sheet
  and home-screen install.

Non-goals:
- A custom domain. Chosen 2026-12-05: the GitHub address for now. Moving
  later is one setting (`SITE_URL`), but links already sent keep the old
  address.
- The backend ("Later").

Anti-goals:
- A broken build reaching the site: tests run first, and a failure stops
  the deploy.
- Losing the old work: it is tagged before it is removed.

## Approaches

1. **GitHub Actions with GitHub's own Pages deploy** (chosen). Builds on
   each push to `main` and publishes the result; nothing built lands in
   the repo.
2. A `gh-pages` branch of built files. Older route, clutters history, needs
   a third-party action. Rejected.
3. Uploading by hand. Rejected: a deploy after every merge.

## The design

- **Relative paths.** The build uses relative asset paths (Vite `base:
  './'`) so pages load under `/pyrrose-app/` and would under a domain root.
  The pages' `/src/…` links become relative. Checked by serving the built
  site under `/pyrrose-app/` locally before going online.
- **The workflow** (`.github/workflows/pages.yml`):
  - runs on pushes to `main` that change `web/` or the workflow, and by hand
  - Node 24, `npm ci` in `web/`, `npm test`, then `npm run build` with
    `SITE_URL=https://sadhubby.github.io/pyrrose-app/`
  - publishes `web/dist` with `actions/upload-pages-artifact` and
    `actions/deploy-pages`; one deploy at a time
- **Pages turned on** with "GitHub Actions" as its source, through the `gh`
  command line (the user asked for this on 2026-12-05).
- **Retiring the old project** (the plan's migration step):
  - tag `pre-ascii-pivot` on `main` before anything is removed, and push it
  - remove `app/`, `viewer/` and `tool/` in one commit,
    `chore: retire flutter app and 3D model pipeline`
  - rewrite `README.md` (what Pyrrose is, the live address, how to run
    and test `web/`, the phases) and `TODO.txt` (what's left)
  - update the "Project" paragraph of `AGENTS.md`, which says "mid-pivot"
    and "legacy folders stay untouched"
  - keep `backend/` (for "Later"), the old `report-*.txt` files and
    `.opencode/`
- **Live check:** a desktop browser runs the whole flow on the public
  address: the four pages load, a bouquet is made and sent, its link opens,
  the preview tags carry the real address and the card picture loads, and
  the manifest and service worker are in place for install. The user
  checks on a phone: install to the home screen, share to iMessage or
  WhatsApp, the clipboard after sharing, and "Email it".

## Left to the builder

- Exact workflow details (cache, action versions).
- README wording and section order.
