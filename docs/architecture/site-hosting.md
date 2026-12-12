# Putting Pyrrose online (Phase G)

Status: Complete
Last updated: 2026-12-12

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

- **The site's path.** The build takes its path from `SITE_URL`
  (`/pyrrose-app/` on GitHub Pages, `/` for local builds), so pages load
  under `/pyrrose-app/` and would at a domain's root. Checked by serving
  the built site under `/pyrrose-app/` locally before going online. (The
  first design used relative paths; see "As shipped".)
- **The workflow** (`.github/workflows/pages.yml`):
  - runs on pushes to `main` that change `web/` or the workflow, and by hand
  - Node 24, `npm ci` in `web/`, `npm test`, then `npm run build` with
    `SITE_URL=https://sadhubby.github.io/pyrrose-app/`
  - since 2026-12-10 the Node and `npm ci` steps come from the shared
    `.github/actions/setup-web` action, which PR checks (`ci.yml`) use too;
    see `ci-health-analytics.md`
  - publishes `web/dist` with `actions/upload-pages-artifact` and
    `actions/deploy-pages`; one deploy at a time
  - since 2026-12-12 it can put an older commit back online (a rollback):
    `gh workflow run pages.yml -f ref=<sha>` builds, deploys and live-checks
    that commit; `gh workflow run pages.yml` returns to `main`, as does the
    next merge. It needs a commit from PR #26 or later, which added the
    live check; see `ci-health-analytics.md` (Phase 6)
  - since 2026-12-11 the build writes `dist/version.json` (the deployed
    commit and run), and a `live site check` job waits until Pages serves
    that commit, then runs the browser tests against the live site;
    `health.yml` runs the same tests daily and reports through a
    `site-health` issue (see `ci-health-analytics.md`, Phase 3)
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

## As shipped

Built on `feat/ship-to-github-pages` (2026-12-05).

| Piece | Where |
| :- | :- |
| The site's path | `base` in `web/vite.config.js`, from `SITE_URL` |
| The workflow | `.github/workflows/pages.yml` |
| Pages, source "GitHub Actions", https enforced | turned on with `gh api -X POST repos/sadhubby/pyrrose-app/pages -f build_type=workflow` |
| Recovery point | tag `pre-ascii-pivot` at `dab5fc9`, pushed |
| Old project removed | commit `chore: retire flutter app and 3D model pipeline` (`app/`, `viewer/`, `tool/`, the Flutter lines of `.gitignore`) |

### Changes made while building, and why

- **The path comes from `SITE_URL`, not relative paths.** With `base:
  './'` the built pages loaded, but the PWA's manifest link and service
  worker registration resolved against `/create/` and `/b/` instead of
  the site's root, so install and offline broke on those pages. An
  absolute path from the address avoids that; a plain local build still
  uses `/`, and `npm run dev` is unchanged. Moving to a domain means
  changing `SITE_URL` in the workflow only.
- **Action versions:** `actions/checkout@v7`, `actions/setup-node@v7`
  (Node 24, npm cache on `web/package-lock.json`),
  `actions/upload-pages-artifact@v5`, `actions/deploy-pages@v5`.
- **Kept:** `backend/` for "Later", the old `report-*.txt` files and
  `.opencode/`.

### Verified before the merge

- The built site served locally under `/pyrrose-app/`: all four pages load
  with no failed requests; the service worker's scope is `/pyrrose-app/`,
  the manifest's `start_url` is `/pyrrose-app/create/` and its icons load;
  a bouquet link opened cold shows its card and note.
- The workflow's commands, run on a clean copy of the repo: `npm ci`, 480
  tests passing, and a build whose `og:image` is
  `https://sadhubby.github.io/pyrrose-app/card.png`.

### Live check (2026-12-05, after PRs #9 and #10)

- Both deploys succeeded (build, then deploy).
- All four pages, `card.png`, the manifest and the service worker return
  200; `/b/` carries the real `og:url` and `og:image`.
- The full flow in a fresh private browser: make a bouquet on `/create/`
  at phone width, see the send step's 1080×1080 picture, copy the link,
  open it as `/pyrrose-app/b#…` (no slash): GitHub redirects to `/b/`, the
  card shows, the stems grow in, and tapping a flower opens its strip. No
  console errors or failed requests.

### Still open

- The user's phone checks (listed in `TODO.txt`): install, share to
  iMessage or WhatsApp, the clipboard after sharing, "Email it", the
  preview card in a chat.
- The recipient page at phone width on the live site (checked locally in
  Phase E, not live).
