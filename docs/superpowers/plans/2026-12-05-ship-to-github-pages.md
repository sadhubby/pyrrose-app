# Ship to GitHub Pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish `web/` to `https://sadhubby.github.io/pyrrose-app/` on every merge to `main`, and retire the old Flutter and three.js project.

**Architecture:** The build switches to relative paths so the pages load under `/pyrrose-app/`. A GitHub Actions workflow tests, builds with `SITE_URL`, and deploys with GitHub's Pages actions. Pages is turned on with `gh`. The old folders go in one commit after a recovery tag, and the README, `TODO.txt` and `AGENTS.md` describe the app as it is now.

**Tech Stack:** Vite 8, vite-plugin-pwa, Vitest, GitHub Actions (`actions/checkout`, `actions/setup-node`, `actions/upload-pages-artifact`, `actions/deploy-pages`), `gh`, Playwright MCP.

**Spec:** `docs/architecture/site-hosting.md`

## Global Constraints

- Site address: `https://sadhubby.github.io/pyrrose-app/`; the build's `SITE_URL` is exactly that.
- Tests run before every deploy; a failure stops it.
- Tag `pre-ascii-pivot` goes on `main` as it is before anything is removed (`dab5fc9`), and is pushed.
- Removal commit message: `chore: retire flutter app and 3D model pipeline`.
- Keep `backend/`, `report-*.txt` and `.opencode/`.
- Workflow: conventional commits ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Stop after each task, report, and ask before committing. The user opens and merges PRs.
- The site only goes live after the user merges to `main`. Task 5 waits for that.

## Decisions this plan makes (the spec leaves them to the builder)

- **The local check serves `web/dist` under `/pyrrose-app/`** with `python3 -m http.server` from a scratch folder holding a `pyrrose-app` link to `dist`. This copies the live layout without deploying.
- **Workflow:** Node 24, npm cache keyed on `web/package-lock.json`, two jobs. The `build` job uploads the artifact and the `deploy` job needs it. Concurrency group `pages`, without cancelling a deploy in progress. Permissions `contents: read`, `pages: write`, `id-token: write`.
- **The workflow is checked without new dependencies.** `node` parses it with a tiny inline YAML check (indentation and keys) and runs its exact commands locally. Its real proof is the first run after the merge.
- **Docs are finished before the merge** (Task 4), with the phase marked "live check pending". Task 5 confirms the live site, and only a needed fix makes a follow-up PR.

## Review Focus

- **A bouquet link opened cold** (no service worker yet, straight to `/pyrrose-app/b/#1.…`): the card and bouquet load. Checked in Task 1 locally and in Task 5 live.
- **The address without a trailing slash** (`/pyrrose-app/b#1.…`): GitHub redirects to `/b/` and the bouquet still opens, because the `#` part survives the redirect. Checked in Task 5.
- **The installed creator** (start URL and scope under `/pyrrose-app/`): it opens the creator, not a 404. Manifest URLs are checked in Tasks 1 and 5, and installing is the user's phone check.
- **A failing test on `main`:** nothing deploys. The workflow's `deploy` job needs `build`, which runs `npm test` before building. Checked by reading the workflow in Task 2.
- **The dev server after the path change:** `npm run dev` still serves every page at `/`, `/create/`, `/b/` and `/lab/`. Checked in Task 1.

---

### Task 1: Relative paths

**Files:**
- Modify: `web/vite.config.js` (add `base: './'`), `web/index.html`, `web/create/index.html`, `web/b/index.html`, `web/lab/index.html` (`/src/…` links become relative)

- [ ] **Step 1: Show the problem**

Run `npm run build`, then serve `dist` under `/pyrrose-app/` as described in the decisions. Open `http://localhost:8765/pyrrose-app/create/` in Playwright.
Expected: the page fails to load its scripts and styles (requests to `/assets/…` return 404).

- [ ] **Step 2: Fix it**

Set `base: './'`. In the HTML, change the links:
- the root page uses `./src/…`
- the pages one folder down use `../src/…`

- [ ] **Step 3: Check it under `/pyrrose-app/`**

Rebuild and serve the same way. Then check, all under `/pyrrose-app/`:
- **Every page loads.** `/`, `/create/`, `/b/` and `/lab/` load with no failed requests and no console errors.
- **The full flow works.** Make a bouquet on `/create/`, then open its link cold in a new browser context: the card and the bouquet show.
- **The PWA files resolve.**
  - The manifest's `start_url` resolves to `/pyrrose-app/create/` and its icons load.
  - The service worker registers with scope `/pyrrose-app/`.
- **Links from the landing page** go to `/pyrrose-app/create/`.

- [ ] **Step 4: Dev server and tests**

Run: `cd web && npx vitest run --testTimeout=30000 --maxWorkers=2`, then `npm run dev` and load each page.
Expected: every test passes, and every page loads at `/`, `/create/`, `/b/` and `/lab/`.

- [ ] **Step 5: Report and ask to commit** `build(web): use relative paths so the site works under /pyrrose-app/`

---

### Task 2: The workflow, and Pages turned on

**Files:**
- Create: `.github/workflows/pages.yml`

- [ ] **Step 1: Write the workflow**

- **Triggers:** `push` to `main` with paths `web/**` and `.github/workflows/pages.yml`, plus `workflow_dispatch`.
- **`build` job:**
  1. Checkout, then setup-node 24 with the npm cache.
  2. In `web/`: `npm ci`, then `npm test`.
  3. `npm run build` with `SITE_URL: https://sadhubby.github.io/pyrrose-app/`.
  4. Upload the `web/dist` artifact.
- **`deploy` job:** `needs: build`, environment `github-pages` with the page URL, runs `actions/deploy-pages`.

- [ ] **Step 2: Check it locally**

1. Parse the file: no tabs, and the keys `on`, `permissions`, `concurrency` and `jobs` are present.
2. Run the job's commands in a clean copy of `web/`: `npm ci && npm test && SITE_URL=https://sadhubby.github.io/pyrrose-app/ npm run build`.

Expected: the build succeeds, and `dist/b/index.html` has `og:image` `https://sadhubby.github.io/pyrrose-app/card.png`.

- [ ] **Step 3: Turn on Pages**

Run: `gh api -X POST repos/sadhubby/pyrrose-app/pages -f build_type=workflow`, then `gh api repos/sadhubby/pyrrose-app/pages`.
Expected: `build_type` is `workflow`, and `html_url` is `https://sadhubby.github.io/pyrrose-app/`.

- [ ] **Step 4: Report and ask to commit** `ci: publish the site to GitHub Pages`

---

### Task 3: Retire the old project

**Files:**
- Delete: `app/`, `viewer/`, `tool/`
- Modify: `.gitignore` (drop the Flutter/Dart lines), `README.md`, `TODO.txt`, `AGENTS.md` (the Project paragraph only)

- [ ] **Step 1: Tag and push the recovery point**

Run: `git tag pre-ascii-pivot dab5fc9 && git push origin pre-ascii-pivot`
Expected: `git ls-remote --tags origin` lists `pre-ascii-pivot` at `dab5fc9`.

- [ ] **Step 2: Remove the folders**

Run: `git rm -r -q app viewer tool`. Also delete the untracked `tool/node_modules`. Drop the Flutter/Dart block from `.gitignore`.

Then: `grep -rn "app/\|viewer/\|tool/" web/src web/*.html web/*.js web/package.json docs/guides AGENTS.md`
Expected: nothing in `web/` points at the removed folders. Docs that mention them historically stay as they are.

- [ ] **Step 3: Suite and build**

Run: `cd web && npx vitest run --testTimeout=30000 --maxWorkers=2 && npm run build`
Expected: everything passes.

- [ ] **Step 4: Ask to commit** `chore: retire flutter app and 3D model pipeline`

- [ ] **Step 5: Rewrite the docs**
  - **`README.md`:**
    - what Pyrrose is now: make a bouquet, send its link or picture, and the recipient turns live ASCII flowers and taps them for their meanings
    - the live address
    - the commands from `AGENTS.md`
    - the repo layout as it is now
    - the phases with their status
    - a line about the `pre-ascii-pivot` tag
  - **`TODO.txt`:** what's left. That covers the real-phone checks, the backend ("Later") items, and the deferred minors from Phases E and F.
  - **`AGENTS.md`, Project paragraph:** drop "mid-pivot" and "legacy folders stay untouched until the migration commit". Say the app is `web/` and the old work is under the tag.

- [ ] **Step 6: Ask to commit** `docs: rewrite the README and TODO for the ASCII bouquet app`

---

### Task 4: Docs for the phase

**Files:**
- Modify: `docs/architecture/site-hosting.md` (Status Complete, "As shipped"), `docs/architecture/ascii-bouquet.md` (tick G, "live check pending"), `docs/memory/2026-12-04-session.md` (a Phase G section)

- [ ] **Step 1: Update the docs** with what was built, any changes made while building and why, and the checks still open.

- [ ] **Step 2: Final whole-branch review**, then report, and ask to commit `docs: mark phase G complete and record the session`. Then tell the user the branch is ready for their PR, and that merging it publishes the site.

---

### Task 5: Live check (after the user merges)

- [ ] **Step 1: Watch the deploy**

Run: `gh run list --workflow pages.yml --limit 1`, then `gh run watch <id>`.
Expected: `build` and `deploy` succeed.

- [ ] **Step 2: Check the public address in Playwright**

Use a desktop size and a phone size:
- **Pages:** all four pages load with no failed requests.
- **The flow:** make a bouquet, see the send step's picture, open its link cold.
- **Review Focus: no trailing slash.** `/pyrrose-app/b#1.…` still opens the bouquet.
- **Preview tags:** `curl` `/pyrrose-app/b/` and find the real `og:url` and `og:image`; `card.png` returns 200.
- **Install:** the manifest and service worker are in place.

- [ ] **Step 3: Report**

Give the user the live link and the phone checks:
- install to the home screen
- share to iMessage or WhatsApp
- the clipboard after sharing
- "Email it"
- pasting a link in a chat to see the preview card

Any fix goes on a new branch and its own PR.
