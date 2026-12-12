# CI, site health and analytics (practice plan)

Status: In progress
Last updated: 2026-12-12

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Check every PR before it merges, confirm after each deploy (and
once a day) that the live site works, and count visits without ever
seeing a note. The user also wants practice building CI/CD.

**Architecture:** GitHub Actions only, with no new hosting. A PR workflow
(`ci.yml`) runs the unit tests, the build and Playwright browser tests.
`pages.yml` gains a post-deploy check against the live site, and a
scheduled workflow (`health.yml`) runs the same check daily and opens or
closes an issue. A PR-only workflow reports bench and bundle-size changes
and Lighthouse scores. Analytics is a small hand-written sender to
GoatCounter that never sends the URL fragment.

**Tech Stack:** GitHub Actions, `gh`, Node 24, Vitest, `@playwright/test`
(dev only), `@lhci/cli` (dev only), GoatCounter's count endpoint (no
script tag, no npm package).

**Spec:** this page. Background: `ascii-bouquet.md` (what the app is),
`site-hosting.md` (how `pages.yml` deploys), `bouquet-creator.md` (the
link format).

## Overview

Today, tests run only inside `pages.yml`, after a merge to `main`. No
branch protection is on `main`, so a broken PR is first caught when it is
already deploying. Nothing checks the live site after a deploy, and
nothing measures use. This plan fixes that in six phases. Each phase is
one branch and one PR, merged before the next starts, so every PR runs
the checks the earlier phases added.

| Phase | Branch | Delivers |
| :- | :- | :- |
| 1 | `ci/pr-checks` | `ci.yml` on every PR, a shared setup action, a ruleset on `main`, Dependabot, CodeQL |
| 2 | `ci/browser-tests` | Playwright tests of the landing page, creator, recipient page and offline use, required on PRs |
| 3 | `ci/live-site-checks` | `version.json`, a wait-for-deploy script, a post-deploy check, a daily check that opens and closes an issue |
| 4 | `ci/perf-and-size-budgets` | Bench and bundle-size comparison against `main` as a PR comment, Lighthouse scores |
| 5 | `feat/privacy-safe-analytics` | Cookieless visit and event counts that never contain the fragment |
| 6 | `ci/releases-and-rollback` | Redeploying an older commit by hand; optional release-please |

Phases 1–3 matter most. Phases 4–6 can wait or be skipped.

## Global Constraints

- `web/` keeps **no runtime dependencies**. Playwright and Lighthouse CI
  are `devDependencies` only.
- `web/src/engine/` stays DOM-free. No analytics or test code goes in it.
- **The fragment (`#1.…`) never leaves the browser.** It holds the note.
  No request made by Pyrrose code may contain `#`, the fragment, or any
  note text.
- Action versions match `pages.yml`: `actions/checkout@v7`,
  `actions/setup-node@v7`, `actions/upload-pages-artifact@v5`,
  `actions/deploy-pages@v5`. Other actions use their current major.
- Node 24 everywhere, as in `pages.yml`.
- Site address: `https://sadhubby.github.io/pyrrose-app/`. Every build
  that tests runs against uses a `/pyrrose-app/` base path, never `/`.
- **Ask first** marks steps that change GitHub settings, create accounts
  or touch the live site. Stop and get the user's yes in chat before
  running them.
- Commit messages follow the repo's style (`ci:`, `test:`, `feat:`,
  `docs:`), one commit per task.
- At the end of each phase, add an "As shipped" table for that phase to
  this page and tick its tasks.

## Review Focus

1. **A docs-only PR must still get its required check.** A required check
   with a `paths:` filter never reports on a docs PR and blocks it
   forever. `ci.yml` has no path filter (Task 1.1). Task 1.2 Step 4
   checks this with an empty-commit PR.
2. **Tests must run under `/pyrrose-app/`.** At `/` they would miss broken
   asset, manifest or service-worker paths. The Playwright web server
   builds with `SITE_URL=http://localhost:4180/pyrrose-app/` (Task 2.1),
   and every test navigates with relative paths (`b/#…`, never `/b/#…`).
3. **The live check must test the deploy that just finished.** Pages'
   CDN can serve the old build for minutes. The live check waits until
   `version.json` has the new commit (Task 3.1).
4. **Note text must not leak into analytics** through the path, the
   referrer or the title. The viewer sets `document.title` to
   `A bouquet from <sender>`, so count requests never carry a title at
   all. Covered by unit tests (Task 5.1) and a browser test that
   inspects every count request (Task 5.3).
5. **Our own checks must not count as visits.** Every Playwright test,
   including the live and daily runs, answers count requests itself
   (Task 2.1 fixture), so they never reach GoatCounter.

---

## Phase 1: checks on every PR (`ci/pr-checks`)

### Task 1.1: Shared setup action and `ci.yml`

**Files:**
- Create: `.github/actions/setup-web/action.yml`
- Create: `.github/workflows/ci.yml`
- Modify: `.github/workflows/pages.yml` (the build job uses the action)

**Interfaces:**
- Produces: the composite action `./.github/actions/setup-web`, with input
  `dir` (default `web`). It runs `actions/setup-node@v7` (Node 24, npm
  cache keyed on `<dir>/package-lock.json`) and then `npm ci` in `<dir>`.
  Jobs check out the repo themselves first, because a local action can't
  run before checkout.
- Produces: the check named **`test and build`** (job id `test`). Phases
  1 and 2 make it required.

- [x] **Step 1: Lint the current workflows.**
  Run `podman run --rm -v "$PWD:/repo:Z" -w /repo docker.io/rhysd/actionlint:latest -color`
  (or `docker` in place of `podman`). Expected: no output, exit 0.
- [x] **Step 2: Write `setup-web/action.yml`.** It is a composite action,
  and each `run` step sets `shell: bash` and
  `working-directory: ${{ inputs.dir }}`.
- [x] **Step 3: Write `ci.yml`.**
  - `name: CI`
  - triggers: `on: pull_request` with **no `paths:` filter**, plus
    `workflow_dispatch`
  - `permissions: contents: read`
  - `concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }`
  - job `test`, `name: test and build`: checkout, `setup-web`,
    `npm test`, then `npm run build` with
    `SITE_URL: https://sadhubby.github.io/pyrrose-app/`
- [x] **Step 4: Switch `pages.yml` to the action.** Replace its
  setup-node and `npm ci` steps with `uses: ./.github/actions/setup-web`,
  and add `'.github/actions/**'` to its `push.paths`, so a change to the
  action is tested and deployed on `main`. Nothing else changes.
- [x] **Step 5: Run actionlint again.** Expected: no output.
- [x] **Step 6: Commit.** `ci: run tests and build on every pull request`

### Task 1.2: Watch it go red, then green

- [x] **Step 1: Push the branch and open a PR.**
  Run `git push -u origin ci/pr-checks`, then `gh pr create --fill`.
  Then run `gh pr checks --watch`. Expected: `test and build` passes.
- [x] **Step 2: Break a test on purpose.** In `web/test/math.test.js`,
  change one expected number, commit
  `test: break on purpose (to be removed)`, and push.
  `gh pr checks --watch` should then show `test and build` failing. Open
  the run with `gh run view --log-failed` and find the failing assertion.
- [x] **Step 3: Remove the broken commit.**
  Run `git reset --hard HEAD~1 && git push --force-with-lease`.
  Expected: the check is green again.
- [x] **Step 4: Check that a PR with no `web/` changes gets the check**
  (after Phase 1 merges). Run
  `git switch -c test/docs-only-check origin/main && git commit --allow-empty -m "test: docs-only PR check" && git push -u origin HEAD && gh pr create --fill`.
  Expected: `test and build` runs and passes. Close the PR without
  merging (`gh pr close --delete-branch`).

### Task 1.3: Protect `main` with a ruleset (Ask first)

**Files:**
- Create: `.github/rulesets/main.json` (kept in the repo so it can be
  reviewed and applied again)

**Interfaces:**
- Produces: a ruleset named `main` on the default branch, which requires
  the check `test and build`. Task 2.5 adds `browser tests` to it.

- [x] **Step 1: Write `main.json`.**
  - `"target": "branch"`, `"enforcement": "active"`
  - conditions: `ref_name.include = ["~DEFAULT_BRANCH"]`
  - `bypass_actors`: repository admins only, in pull-request mode
    (`{ "actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "pull_request" }`).
    An admin can still merge a PR if GitHub Actions itself is down, but
    can never push to `main` directly.
  - rules:
    - `deletion`
    - `non_fast_forward`
    - `pull_request` with `required_approving_review_count: 0` (one
      maintainer can merge their own PR)
    - `required_status_checks` with
      `[{ "context": "test and build" }]` and
      `strict_required_status_checks_policy: false`
- [x] **Step 2 (Ask first): Apply it.**
  Run `gh api -X POST repos/sadhubby/pyrrose-app/rulesets --input .github/rulesets/main.json`
  and note the returned `id` in this page's "As shipped" section.
- [x] **Step 3: Verify.**
  Run `gh api repos/sadhubby/pyrrose-app/rules/branches/main`. Expected:
  the list holds `pull_request`, `required_status_checks`, `deletion` and
  `non_fast_forward`. On the open PR, `test and build` is marked Required.
- [x] **Step 4: Commit.** `ci: protect main with a ruleset`

### Task 1.4: Dependabot and CodeQL

**Files:**
- Create: `.github/dependabot.yml`

- [x] **Step 1: Write `dependabot.yml`.**
  - `npm` in `/web`: weekly, `open-pull-requests-limit: 5`, every dev
    dependency in one group `dev-dependencies`
  - `github-actions` in `/`: weekly
- [x] **Step 2 (Ask first): Turn on CodeQL default setup.**
  Run `gh api -X PATCH repos/sadhubby/pyrrose-app/code-scanning/default-setup -f state=configured -f query_suite=default`.
  Verify with `gh api repos/sadhubby/pyrrose-app/code-scanning/default-setup`.
  Expected: `"state": "configured"`, with languages including
  `javascript-typescript` and `actions`.
- [x] **Step 3: Commit.** `ci: add dependabot for npm and actions`

### Task 1.5: Record Phase 1

- [x] **Step 1: Add a rule to `AGENTS.md`**, under `## Rules`:
  `- **CI**: work reaches main only through a PR whose required checks pass; never push to main.`
- [x] **Step 2: Fill in "As shipped" for Phase 1** on this page,
  including the ruleset id. In `site-hosting.md`, add one line noting
  that `pages.yml` now uses `setup-web`.
- [x] **Step 3: Commit.** `docs: record PR checks`, then merge the PR.

---

## Phase 2: browser tests (`ci/browser-tests`)

### Task 2.1: Playwright setup and shared fixtures

**Files:**
- Modify: `web/package.json`: add the devDependency `@playwright/test`
  and the script `"e2e": "playwright test"`
- Create: `web/playwright.config.js`
- Create: `web/e2e/fixtures.js`
- Create: `web/test/fixtures/links.js`
- Modify: `web/test/link.test.js` (imports the golden link from the
  fixture file)
- Modify: `.gitignore`: add `web/test-results/`, `web/playwright-report/`
  and `web/lighthouse/`

**Interfaces:**
- Produces: `web/test/fixtures/links.js` exports `GOLDEN` (string) and
  `GOLDEN_BOUQUET` (object). Both move unchanged out of `link.test.js`;
  the "never regenerate" comment moves with them.
- Produces: `web/e2e/fixtures.js` exports `test` and `expect`. `test`
  extends Playwright's `test` with:
  - an automatic fixture that answers requests to
    `**/open.spotify.com/**` with an empty `200` HTML page. This keeps
    tests off the network without the console errors an abort would
    log.
  - an automatic fixture that answers requests matching `**/count?**`
    with status 204 and records their URLs. It is exposed as
    `countRequests: string[]` and used by Task 5.3.
  - an automatic fixture that collects `pageerror` events and
    `console.error` messages, then asserts `expect(errors).toEqual([])`
    after the test
- Produces: the environment variable `E2E_BASE_URL`. When set, tests run
  against that address and no local server starts (Phase 3).
- Service workers are **blocked** in every test except `pwa.spec.js`.
  Playwright's request routing can miss requests a service worker
  handles, which would let Spotify, or a count request, reach the real
  network. Blocking them keeps the fixtures above reliable, most of all
  on the live site, where the worker is installed.

- [x] **Step 1: Move `GOLDEN` and `GOLDEN_BOUQUET`** to
  `test/fixtures/links.js` and import them in `link.test.js`.
  Run `cd web && npm test`. Expected: every test passes, with no snapshot
  changes.
- [x] **Step 2: Install Playwright.**
  Run `cd web && npm i -D @playwright/test && npx playwright install chromium webkit`.
- [x] **Step 3: Write `playwright.config.js`.**
  - `testDir: './e2e'`, `testMatch: '**/*.spec.js'` (Vitest only picks up
    `test/**/*.test.js`, so the two never mix)
  - `baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:4180/pyrrose-app/'`
  - `webServer`, only when `E2E_BASE_URL` is unset:
    - command `npm run build && npx vite preview --port 4180 --strictPort`
    - env `SITE_URL=http://localhost:4180/pyrrose-app/`
    - url: the baseURL
    - `reuseExistingServer: !process.env.CI`, timeout 120 s
  - `use`: `reducedMotion: 'reduce'` (the viewer skips the stems growing
    in and goes straight to `data-state="bouquet"`),
    `serviceWorkers: 'block'`, `trace: 'retain-on-failure'`,
    `screenshot: 'only-on-failure'`
  - projects:
    - `desktop`: `devices['Desktop Chrome']`
    - `phone`: `devices['Pixel 7']`
    - `iphone`: `devices['iPhone 15']`, which runs in WebKit. Most
      recipients use phones, and iOS Safari is the browser most likely to
      differ.
  - `forbidOnly: !!process.env.CI`, `retries: process.env.CI ? 1 : 0`
  - reporter: `[['github'], ['html', { open: 'never' }]]` in CI,
    otherwise `'list'`
- [x] **Step 4: Write `e2e/fixtures.js`** as described in Interfaces.
- [x] **Step 5: Commit.** `test: set up playwright with shared fixtures`

### Task 2.2: Landing and recipient page

**Files:**
- Create: `web/e2e/landing.spec.js`
- Create: `web/e2e/recipient.spec.js`

**Interfaces:**
- Consumes: `test` and `expect` from `e2e/fixtures.js`; `GOLDEN` from
  `test/fixtures/links.js`
- Relies on these existing hooks:
  - `main.viewer[data-state]`: `loading` → `card` → `bouquet`, or
    `problem`
  - `#card-title`, `#card-open`
  - `#note-message`
  - `#groups-a11y button`, one per flower group, with text
    `"<name> — <meaning>"`; clicking one selects that group
  - `#strip`, `#strip-name`, `#strip-meaning`
  - `#problem`, `#problem-reason`

- [x] **Step 1: Write `landing.spec.js`.** Test
  `'links to the creator'`: go to `''`. Expect `h1` to have text
  `pyrrose`. Click `#make`. Expect the URL to match `/\/create\/$/`.
- [x] **Step 2: Write `recipient.spec.js`, test
  `'opens the golden link and shows a flower meaning'`.**
  - go to `` `b/#${GOLDEN}` ``
  - `#card-title` has text `A bouquet from Sam`
  - click `#card-open`
  - `main.viewer` has `data-state="bouquet"`
  - `#note-message` contains `For you, always.`
  - click the first `#groups-a11y button`
  - `#strip` is visible, and `#strip-name` and `#strip-meaning` are not
    empty
  - attach `await page.screenshot()` to the test as `bouquet`
- [x] **Step 3: Same file, one test per broken link, generated from a
  table.** Each goes to the address and expects `data-state="problem"`,
  `#problem` visible, and `#problem-reason` containing the text:
  - `b/` → `The link has no bouquet in it.`
  - `b/#2.abc` → `different version of Pyrrose`
  - `b/#1.!!!!` → `may have been cut off`
- [x] **Step 4: Run them.** Run `cd web && npm run e2e`. Expected: every
  test passes in `desktop`, `phone` and `iphone`.
- [x] **Step 5: Commit.** `test: browser tests for landing and recipient page`

### Task 2.3: Creator round trip and draft

**Files:**
- Create: `web/e2e/creator.spec.js`

**Interfaces:**
- Relies on:
  - `#step-title`, with step titles `Shape`, `Flowers`,
    `Greenery and vines`, `Finishing`, `Note and song` and `Send`
  - `#next`
  - the flowers step's `+ add a flower` button and its `button.pick`
    rows (name text such as `Tulip`)
  - note fields found by placeholder: `Their name`, `Your name` and
    `A few words to go with it`
  - `input.link` on the Send step
- A new browser context starts with an empty `localStorage`, so the
  creator opens on `Shape` with the starter bouquet (3 red roses).

- [x] **Step 1: Test `'makes a bouquet whose link opens it'`.**
  - go to `create/`; `#step-title` is `Shape`
  - click `#next`; the title is `Flowers`
  - click `+ add a flower`, then `button.pick` with text `Tulip`
  - click `#next` until the title is `Note and song`
  - fill `Alex`, `Sam` and `Made in CI` into the three note fields
  - click `#next`; the title is `Send`
  - `input.link` has a value matching `/\/pyrrose-app\/b\/#1\.[A-Za-z0-9_-]+$/`
  - go to that value; `#card-title` is `A bouquet from Sam`
  - click `#card-open`; the state is `bouquet`
  - `#note-message` contains `Made in CI`
  - `#groups-a11y` contains `Tulip`
- [x] **Step 2: Test `'keeps the draft after a reload'`.** Add a tulip
  as above, then `page.reload()`. Expected: the title is still `Flowers`,
  and the flower list shows a Tulip row.
- [x] **Step 3: Run, then commit.** Run `npm run e2e`; expected: all
  pass. Commit `test: creator round trip in the browser`.

### Task 2.4: Offline and install

**Files:**
- Create: `web/e2e/pwa.spec.js` (runs in the `desktop` project only; skip
  it with `test.skip(testInfo.project.name !== 'desktop')`). It is the one
  file that allows service workers:
  `test.use({ serviceWorkers: 'allow' })`.

- [x] **Step 1: Test `'has a manifest that starts on the creator'`.**
  Read the `link[rel=manifest]` href from `''`, then fetch it with
  `page.request`. Expected: status 200, and `start_url` is `./create/`.
- [x] **Step 2: Test `'opens a bouquet link offline'`.**
  - go to `''`
  - wait for
    `page.evaluate(() => navigator.serviceWorker.ready.then(() => true))`
    to return true within 15 s
  - `context.setOffline(true)`
  - go to `` `b/#${GOLDEN}` ``
  - `#card-title` is `A bouquet from Sam`
- [x] **Step 3: Run, then commit.** Commit `test: offline and install checks`.

### Task 2.5: Browser tests in CI, required

**Files:**
- Modify: `.github/workflows/ci.yml`
- Modify: `.github/rulesets/main.json`

**Interfaces:**
- Produces: the check **`browser tests`** (job id `browser`).

- [x] **Step 1: Add the job `browser` to `ci.yml`**
  (`name: browser tests`).
  - checkout, `setup-web`
  - `actions/cache` on `~/.cache/ms-playwright`, with key
    `playwright-${{ runner.os }}-${{ hashFiles('web/package-lock.json') }}`
  - `npx playwright install --with-deps chromium webkit`
  - `npm run e2e`
  - `actions/upload-artifact` of `web/playwright-report`, with
    `if: ${{ !cancelled() }}` and `retention-days: 14`
- [x] **Step 2: Lint, push and watch.** Run actionlint, push, then
  `gh pr checks --watch`. Expected: `browser tests` passes. Download the
  report with `gh run download -n playwright-report` and open
  `index.html`; the `bouquet` screenshot is attached for each project.
- [x] **Step 3: Break it on purpose.** In `web/src/viewer/strip.js`,
  stop the strip from showing. Push, and confirm that `browser tests`
  fails and that the report has a trace. Then remove the commit with
  `git reset --hard HEAD~1 && git push --force-with-lease`.
- [x] **Step 4 (Ask first): Make the check required.** Add
  `{ "context": "browser tests" }` to `main.json`, then run
  `gh api -X PUT repos/sadhubby/pyrrose-app/rulesets/<id> --input .github/rulesets/main.json`.
- [x] **Step 5: Record and commit.** Add the `npm run e2e` command to
  `AGENTS.md` under Commands
  (`cd web && npm run e2e` — Playwright, builds and serves under /pyrrose-app/),
  and fill in "As shipped" here. Commit `ci: require browser tests on pull requests`.

---

## Phase 3: is the live site working? (`ci/live-site-checks`)

### Task 3.1: `version.json` and waiting for the deploy

**Files:**
- Create: `web/scripts/waitForDeploy.js`
- Create: `web/test/waitForDeploy.test.js`
- Modify: `.github/workflows/pages.yml`

**Interfaces:**
- Produces:
  `export async function waitForVersion({ url, sha, fetchFn = fetch, sleep, timeoutMs = 600_000, intervalMs = 15_000 }) → Promise<{ sha: string, tries: number }>`.
  - It fetches `` `${url}version.json?t=${Date.now()}` `` with
    `cache: 'no-store'`.
  - A 404, a network error or JSON that won't parse counts as "not yet".
  - It throws
    `` Error(`live site still on ${lastSha ?? 'nothing'} after ${timeoutMs / 1000} s`) ``.
  - When run as a script it takes `node scripts/waitForDeploy.js <siteUrl> <sha>`,
    exits 0 on a match and 1 on timeout.
- Produces: `dist/version.json` in the deployed site, holding
  `{"sha": "<deployed commit>", "run": "<GITHUB_RUN_ID>"}`. Workbox
  precaches only `html,js,css,svg,png`, so the service worker never
  serves an old copy.

- [x] **Step 1: Write the failing tests.**
  - `'resolves once the live sha matches'`: the fake fetch returns
    `{sha:'old'}` and then `{sha:'new'}`; expect `{ sha: 'new', tries: 2 }`
  - `'treats 404 and bad JSON as not yet'`
  - `'gives up after the timeout'`, with a fake `sleep` that advances a
    fake clock; expect a rejection with `live site still on old after 600 s`
- [x] **Step 2: Run.** Run `cd web && npx vitest run test/waitForDeploy.test.js`.
  Expected: FAIL (the module is missing).
- [x] **Step 3: Implement `waitForDeploy.js`**, then run the tests again.
  Expected: PASS.
- [x] **Step 4: Change `pages.yml`.**
  - Move `SITE_URL` to the workflow-level `env`.
  - After `npm run build`, add
    `printf '{"sha":"%s","run":"%s"}\n' "$(git rev-parse HEAD)" "$GITHUB_RUN_ID" > dist/version.json`.
    It uses `git rev-parse` rather than `$GITHUB_SHA` so the rollback in
    Phase 6 records the commit it actually deployed.
- [x] **Step 5: Commit.** `ci: publish version.json and a deploy waiter`

### Task 3.2: Check the live site after each deploy

**Files:**
- Modify: `.github/workflows/pages.yml`

- [x] **Step 1: Add the job `smoke`** (`name: live site check`,
  `needs: deploy`).
  - checkout with `ref: ${{ inputs.ref || github.sha }}`, the same
    commit the build job deployed. Until Phase 6 adds the `ref` input
    this is just `github.sha`. Without it, a rollback would wait for
    `main`'s commit and time out. Then `setup-web`.
  - restore the Playwright cache as in Task 2.5, then
    `npx playwright install --with-deps chromium webkit`
  - `node scripts/waitForDeploy.js "$SITE_URL" "$(git rev-parse HEAD)"`
  - `E2E_BASE_URL="$SITE_URL" npm run e2e`
  - upload `playwright-report` if the job fails

  The Task 2.1 fixture answers count requests, so this run never counts
  as a visit.
- [x] **Step 2: Lint, then commit.** Run actionlint. Commit
  `ci: check the live site after each deploy`.

### Task 3.3: A daily check that opens and closes an issue

**Files:**
- Create: `.github/workflows/health.yml`
- Create: `.github/scripts/health-issue.sh`

**Interfaces:**
- Produces: the label `site-health`. At most one open issue carries it at
  a time.
- `health-issue.sh fail|ok <run-url>` uses `gh` with `GH_TOKEN`:
  - It first runs `gh label create site-health --color B60205 --force`,
    which is safe to repeat.
  - It finds the open issue with
    `gh issue list --label site-health --state open --json number -q '.[0].number'`.
  - `fail`: comment `Still failing: <run-url>` on that issue if there is
    one, otherwise run `gh issue create --title "Live site check failing" --label site-health --body "<run-url>"`.
  - `ok`: if there is an open issue, comment `Passing again: <run-url>`
    and close it; otherwise do nothing.

- [x] **Step 1: Write `health.yml`.**
  - `on: schedule: [{ cron: '17 6 * * *' }]`, plus `workflow_dispatch`
    with a string input `base_url` (default
    `https://sadhubby.github.io/pyrrose-app/`)
  - `permissions: { contents: read, issues: write }`
  - job `check` (`name: daily live check`): checkout, setup, Playwright
    install, then `E2E_BASE_URL="${{ inputs.base_url || 'https://sadhubby.github.io/pyrrose-app/' }}" npm run e2e`
  - then, with `if: failure()`,
    `bash .github/scripts/health-issue.sh fail "$RUN_URL"`, and with
    `if: success()`, `… ok "$RUN_URL"`. `RUN_URL` is
    `${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}`.
- [x] **Step 2: Lint and commit.** Run actionlint and
  `bash -n .github/scripts/health-issue.sh`. Commit
  `ci: daily live check that files an issue`. Then record Phase 3 in
  "As shipped" and merge.
- [x] **Step 3 (Ask first, after the merge):** `gh workflow run` only
  works for workflows on the default branch, so these runs happen after
  merging.
  - Run `gh workflow run health.yml -f base_url=https://sadhubby.github.io/does-not-exist/`
    and then `gh run watch`. Expected: the run fails, and
    `gh issue list --label site-health` shows one issue.
  - Run `gh workflow run health.yml` with no input. Expected: the run
    passes, and the issue is closed with a "Passing again" comment.
- Note: GitHub turns off scheduled workflows in a public repo after 60
  days with no commits. A push turns them back on.

---

## Phase 4: speed and size limits (`ci/perf-and-size-budgets`)

These checks report but are **not required**. Timings on shared runners
are noisy, so a red result here is a prompt to look, not a hard block.

### Task 4.1: Bench as JSON and a comparison

**Files:**
- Modify: `web/scripts/bench.js`
- Modify: `web/package.json`: add the script
  `"bench:json": "node scripts/bench.js --json"`
- Create: `web/scripts/compareBench.js`
- Create: `web/test/compareBench.test.js`

**Interfaces:**
- `bench.js --json` prints exactly one line to stdout,
  `{"node":"v24…","cases":[{"label":"1 rose, detail 1","ms":0.42},…]}`.
  The human-readable lines go to stderr. Without `--json` the output is
  unchanged.
- `export function compareBench(base, head, { ratio = 1.25, minMs = 0.5 } = {}) → { rows: { label, baseMs: number|null, headMs: number, change: number|null }[], failed: string[] }`.
  A case fails only if `headMs > baseMs * ratio` **and**
  `headMs - baseMs > minMs`.
- `export function benchTable(result) → string`, a Markdown table.
- When run as a script, it takes
  `node scripts/compareBench.js <base.json|-> <head.json>`. `-` means no
  baseline. It prints the table and exits 1 if anything failed.

- [x] **Step 1: Write the failing tests:**
  - identical runs → `failed` is empty
  - 30% and 1 ms slower → that label is in `failed`
  - 50% but only 0.2 ms slower → not failed (the noise floor)
  - a case only in head → `baseMs: null`, not failed
  - a case only in base → left out
- [x] **Step 2: Run** `npx vitest run test/compareBench.test.js`.
  Expected: FAIL.
- [x] **Step 3: Implement** `compareBench.js` and the `--json` flag.
  Then run the tests (PASS), and run `npm run bench:json | node -e "JSON.parse(require('fs').readFileSync(0,'utf8'))"`.
  Expected: exit 0.
- [x] **Step 4: Commit.** `ci: bench output as JSON and a comparison`

### Task 4.2: Bundle size report

**Files:**
- Create: `web/scripts/sizeReport.js`
- Create: `web/test/sizeReport.test.js`

**Interfaces:**
- `export function sizeOf(distDir) → { files: { name, gzip }[], totalJs, totalCss }`.
  It gzips every `dist/assets/*.{js,css}` with `node:zlib` and strips the
  hash from each name: `words-CneJ4nA6.js` becomes `words.js`.
- `export function compareSize(base, head, { budgetJs = 100_000, growth = 0.10 } = {}) → { rows, failed: string[] }`.
  It fails when `head.totalJs > budgetJs`, or when
  `base && head.totalJs > base.totalJs * (1 + growth)`. On 2026-12-10 the
  total JS was about 79 KB gzipped.
- `export function sizeTable(result) → string`
- When run as a script it takes `node scripts/sizeReport.js <headDist> [baseDist]`.

- [x] **Step 1: Write the failing tests:**
  - the hash is stripped (`words-CneJ4nA6.js` → `words.js`,
    `pictureWorker-BdW6OsFK.js` → `pictureWorker.js`)
  - over budget → failed
  - grew 11% → failed
  - shrank → not failed
  - no base → only the budget applies
- [x] **Step 2: Run** (FAIL), **implement, run** (PASS).
- [x] **Step 3: Commit.** `ci: bundle size report`

### Task 4.3: The PR comment workflow

**Files:**
- Create: `.github/workflows/budgets.yml`

- [x] **Step 1: Write `budgets.yml`.**
  - `on: pull_request` with `paths: ['web/**']`. A path filter is fine
    here because the check is not required.
  - `permissions: { contents: read, pull-requests: write }`
  - job `budgets` (`name: speed and size`):
    - check out the PR into `head/`, and
      `${{ github.event.pull_request.base.sha }}` into `base/`
    - `uses: ./head/.github/actions/setup-web` (the action is under
      `head/` in this job) with `dir: head/web`, and again with
      `dir: base/web`
    - build both
    - `npm run bench:json > ../bench.json` in each, but in `base/` only if
      `grep -q -- '--json' base/web/scripts/bench.js`. The first PR has
      no baseline, so it passes `-`.
    - from `head/web`, run `compareBench.js` and `sizeReport.js`, and
      write both tables into `report.md`
    - `gh pr comment ${{ github.event.pull_request.number }} --body-file report.md --edit-last --create-if-none`
      with `GH_TOKEN: ${{ github.token }}`, so the PR keeps one comment
      that is updated in place. Skip this step on Dependabot and fork PRs
      (`if: github.actor != 'dependabot[bot]' && github.event.pull_request.head.repo.full_name == github.repository`),
      where the token is read-only; write the tables to
      `$GITHUB_STEP_SUMMARY` on every PR instead.
    - fail the job if either comparison failed
- [x] **Step 2: Push and check.** Expected: one comment on the PR with
  both tables. A second push edits that comment instead of adding
  another.
- [x] **Step 3: Commit.** `ci: comment speed and size changes on PRs`

### Task 4.4: Lighthouse

**Files:**
- Modify: `web/package.json`: add the devDependency `@lhci/cli` and the
  script `"lighthouse": "lhci autorun"`
- Create: `web/lighthouserc.json`
- Modify: `.github/workflows/budgets.yml` (a second job, `lighthouse`)

**Interfaces:**
- `lighthouserc.json`:
  - `collect.startServerCommand`:
    `npx vite preview --port 4181 --strictPort`, run after
    `SITE_URL=http://localhost:4181/pyrrose-app/ npm run build`
  - `collect.url`:
    - `http://localhost:4181/pyrrose-app/`
    - `…/create/`
    - `…/b/#<GOLDEN>`, with the literal golden string
  - `numberOfRuns: 3`
  - assertions:
    - `categories:accessibility` `["error", { "minScore": 0.9 }]`
    - `categories:best-practices` `["warn", { "minScore": 0.9 }]`
    - `categories:performance` `["warn", { "minScore": 0.8 }]`
  - `upload.target: "filesystem"`, `outputDir: "./lighthouse"`. Reports
    stay in this repo's artifacts rather than being uploaded publicly.

- [x] **Step 1: Run it locally.** Run
  `cd web && SITE_URL=http://localhost:4181/pyrrose-app/ npm run build && npm run lighthouse`.
  If accessibility scores below 0.9, set `minScore` to the current score
  rounded down to 0.05. Then list the failing audits under "Follow-ups"
  on this page instead of fixing them in this PR.
- [x] **Step 2: Add the `lighthouse` job** (`name: lighthouse`): build,
  `npm run lighthouse`, then upload `web/lighthouse` as an artifact.
- [x] **Step 3: Commit, record, merge.** Commit
  `ci: lighthouse scores on PRs`. Record "As shipped", including the
  first scores.

---

## Phase 5: privacy-safe analytics (`feat/privacy-safe-analytics`)

**Before starting (Ask first):** the user creates a GoatCounter site
(free for non-commercial use; no cookies). For example, the code
`pyrrose` gives the endpoint `https://pyrrose.goatcounter.com/count`.
Store it as a repository **variable**, not a secret, since it appears in
the built JS anyway:
`gh variable set GOATCOUNTER_ENDPOINT --body https://pyrrose.goatcounter.com/count`.
If the user prefers no analytics provider, skip this phase.

### Task 5.1: Building the count URL (pure, tested)

**Files:**
- Create: `web/src/analytics/count.js` (DOM-free)
- Create: `web/test/count.test.js`

**Interfaces:**
- `export const EVENTS`, exactly:
  `['send-reached', 'link-copied', 'link-shared', 'picture-saved', 'email-opened', 'bouquet-opened', 'flower-tapped', 'link-broken', 'frame-ms-8', 'frame-ms-16', 'frame-ms-33', 'frame-ms-slow']`
- `export function pagePath(pathname, base) → string`. It strips `base`,
  keeps a leading `/`, and cuts anything from `#` or `?`. For example,
  `('/pyrrose-app/b/', '/pyrrose-app/')` gives `'/b/'`.
- `export function countUrl({ endpoint, path, event = false, referrer = '', screen = '', rnd }) → string | null`
  - It returns `null` when `endpoint` is empty, or when `event` is true
    and `path` is not in `EVENTS`.
  - Parameters:
    - `p`: the path (passed through `pagePath`), or the event name
    - `e=true`: events only
    - `r`: only `new URL(referrer).origin`, or nothing if that throws
    - `s`: the screen size
    - `rnd`: a cache-buster
  - It **never sends `t` (title)**, because the viewer's
    `document.title` holds the sender's name.

- [ ] **Step 1: Write the failing tests:**
  - no endpoint → `null`
  - the `pagePath` example above
  - `pagePath('/pyrrose-app/b/#1.abc', '/pyrrose-app/')` → `'/b/'`
  - the referrer `https://wa.me/some/path?x=1` → `r=https%3A%2F%2Fwa.me`
    and nothing more
  - an event URL has `e=true`
  - an unknown event → `null`
  - no URL ever has a `t=` parameter
  - a page view built with `path: '/b/#1.secret'` contains no `%23`,
    `#` or `secret`
- [ ] **Step 2: Run** (FAIL), **implement, run** (PASS).
- [ ] **Step 3: Commit.** `feat: build privacy-safe count URLs`

### Task 5.2: Sending counts from the pages

**Files:**
- Create: `web/src/analytics/beacon.js`
- Modify: `web/src/landing.js`, `web/src/creator/main.js`,
  `web/src/viewer/main.js` (a page view on load)
- Modify: `web/src/creator/steps/send.js`, `web/src/viewer/strip.js`,
  `web/src/viewer/main.js` (events)
- Modify: `.github/workflows/pages.yml`: add
  `VITE_GOATCOUNTER: ${{ vars.GOATCOUNTER_ENDPOINT }}` to the build env

**Interfaces:**
- `export function trackPageview(): void` and
  `export function track(event: string): void`
  - The endpoint comes from `import.meta.env.VITE_GOATCOUNTER`, and the
    base from `import.meta.env.BASE_URL`.
  - They do nothing when the endpoint is unset (dev, PR builds), when
    `navigator.globalPrivacyControl === true`, or when
    `navigator.doNotTrack === '1'`.
  - They send with
    `fetch(url, { mode: 'no-cors', keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer' })`
    and never throw. Browsers already leave the fragment out of the
    `Referer` header; `no-referrer` drops the header entirely. They use `fetch` rather than `sendBeacon` so that
    Playwright can intercept the request in every browser, which
    Tasks 2.1 and 5.3 rely on.
- Where each event fires:
  - `send-reached`: the Send step renders a valid bouquet
  - `link-copied`: `copyLink` succeeds
  - `link-shared`: `navigator.share` resolves
  - `picture-saved`: the save-picture link is clicked
  - `email-opened`: the email link is clicked
  - `bouquet-opened`: `#card-open` is clicked
  - `flower-tapped`: the strip's `select` runs
  - `link-broken`: the viewer enters `problem`
  - `frame-ms-*`: once per visit, 5 s after the state becomes `bouquet`,
    bucketed on `view.stats.renderMs + view.stats.drawMs` (≤ 8, ≤ 16,
    ≤ 33, slow)
- The lab sends nothing.

- [ ] **Step 1: Implement and wire up the events.** Run
  `cd web && npm test && npm run build`. Expected: everything passes.
  Running `grep -r goatcounter dist/` finds nothing, because the build
  has no endpoint.
- [ ] **Step 2: Commit.** `feat: count visits and key actions without cookies`

### Task 5.3: Browser test: nothing private leaves

**Files:**
- Modify: `web/playwright.config.js`: add
  `VITE_GOATCOUNTER=http://localhost:4180/count` to the webServer env, so
  local and CI builds send count requests and the fixture catches them
- Create: `web/e2e/analytics.spec.js`

**Interfaces:**
- Consumes: the `countRequests` fixture from Task 2.1

- [ ] **Step 1: Test `'counts the visit and actions, never the note'`.**
  Open the golden link, open the card, and tap the first flower. Then:
  - some request in `countRequests` has `p=bouquet-opened`, and some has
    `p=flower-tapped`
  - **no** request contains `#`, `%23`, `For you`, `Sam`, `Alex` or
    `GOLDEN.slice(2, 20)`
- [ ] **Step 2: Test `'sends nothing with Global Privacy Control'`.** In
  `page.addInitScript`, define `navigator.globalPrivacyControl` to return
  `true`, then repeat the flow. Expected: `countRequests` is empty.
- [ ] **Step 3: Run, then commit.** Run `npm run e2e`; expected: all
  pass. Commit `test: analytics never sends the note`.

### Task 5.4: Tell people

- [ ] **Step 1: Add one line to the landing page** (`web/index.html`)
  under the `Make a bouquet` link:
  `<p class="dim">Pyrrose counts visits without cookies. Your note and flowers are never sent to it.</p>`
- [ ] **Step 2: Add a "What is counted" section to this page.** List the
  event list, what is never sent (the fragment, notes, names, full
  referrers), and that GPC and Do Not Track turn counting off.
- [ ] **Step 3: Commit, record, merge.** Commit
  `docs: say what Pyrrose counts`. After the deploy, open the live site
  once and confirm the visit shows in the GoatCounter dashboard.

---

## Phase 6: rollback and releases (`ci/releases-and-rollback`)

### Task 6.1: Redeploy an older commit (rollback)

**Files:**
- Modify: `.github/workflows/pages.yml`

- [x] **Step 1: Add a `ref` input.** Give `workflow_dispatch` an optional
  string input `ref`, and check out with
  `ref: ${{ inputs.ref || github.sha }}`. `version.json` already records
  `git rev-parse HEAD` (Task 3.1), and the `smoke` job checks out the
  same ref (Task 3.2), so the live check waits for the right commit.
- [x] **Step 2: Commit and merge.** Commit
  `ci: redeploy any commit by hand`, then merge.
- [x] **Step 3 (Ask first): Practise once.** This briefly puts an older
  site live.
  - Run `gh workflow run pages.yml -f ref=<the commit before the merge>`.
    Expected: `curl -s https://sadhubby.github.io/pyrrose-app/version.json`
    shows that commit, and the live check passes.
  - Run `gh workflow run pages.yml` to go back to `main`.
- Note: the next merge to `main` deploys `main` again, so a rollback
  lasts only until the fix is merged.

### Task 6.2 (optional): Release notes with release-please

Skipped (2026-12-12): the user chose not to add release notes. The
steps stay here in case they're wanted later.

**Files:**
- Create: `.github/workflows/release.yml`
- Create: `release-please-config.json`, which gives the package `web`
  `release-type: node` and `package-name: pyrrose-web`
- Create: `.release-please-manifest.json`: `{ "web": "0.1.0" }`

- [ ] **Step 1 (Ask first): Create the token.** A PR opened with the
  default `GITHUB_TOKEN` doesn't start other workflows, so the release
  PR would never get its required checks. The user creates a
  fine-grained token (this repo only; Contents and Pull requests set to
  read and write) and stores it with
  `gh secret set RELEASE_PLEASE_TOKEN`.
- [ ] **Step 2: Write `release.yml`.** It runs on `push` to `main` and
  uses `googleapis/release-please-action` (current major) with
  `token: ${{ secrets.RELEASE_PLEASE_TOKEN }}`. Deploys stay on every
  merge to `main`; releases only add tags and a changelog.
- [ ] **Step 3: Merge and check.** Expected: a "chore: release 0.2.0" PR
  appears, its checks run, and merging it creates the tag `web-v0.2.0`
  and `web/CHANGELOG.md`.

---

## Decisions

- **No path filter on `ci.yml`.** Required checks have to report on
  every PR, docs included, and the job takes about a minute. The
  not-required `budgets.yml` keeps its filter.
- **The ruleset is kept in the repo** (`.github/rulesets/main.json`), so
  a settings change is reviewed like code. Admins may bypass it only
  through a PR, as an escape hatch if Actions is down (2026-12-10).
- **Service workers are off in browser tests** except the offline test,
  so request routing always sees count and Spotify requests (review,
  2026-12-10).
- **One set of browser tests, three uses:** PRs against a local preview,
  each deploy against the live site, and the daily check. The address is
  chosen with `E2E_BASE_URL`.
- **`version.json` rather than sleeping** after a deploy. It proves which
  commit is live, and the rollback relies on it.
- **The daily check reports through one GitHub issue,** opened on
  failure and closed on recovery. That needs no outside monitoring
  service or account.
- **Speed and size checks report but don't block,** because timings on
  shared runners are noisy.
- **GoatCounter's count endpoint, called by our own code,** rather than
  their script. The code is small, so it's clear exactly what each
  request holds, and no third-party JS runs on the page. Cloudflare Web
  Analytics and Plausible were the alternatives. Sentry-style error
  reporting was ruled out for now, because it records full URLs (and so
  the note) unless carefully scrubbed.
- **Deploys stay on every merge to `main`.** Release tags are optional
  bookkeeping, not a gate.

## As shipped

### Phase 1: checks on every PR (2026-12-10, PR #23)

| What | As shipped |
| :- | :- |
| `ci.yml` | `test and build` on every PR and by hand; `pages.yml` and `ci.yml` share `.github/actions/setup-web` |
| Red, then green | Passed on the first push; a broken `math.test.js:13` failed the check and its log named the assertion; green again after the commit was dropped |
| Ruleset `main` | id `29203826`, active on the default branch: deletion, non-fast-forward, PR required (0 approvals), `test and build` required; admins bypass only through a PR |
| Dependabot | npm in `/web` (dev dependencies grouped, at most 5 PRs) and GitHub Actions, weekly |
| CodeQL | Default setup, default suite, `actions` and `javascript-typescript`; not a required check |

Changed from the plan:
- Dependabot's GitHub Actions entry lists `directories: [/, /.github/actions/*]`
  instead of `directory: /`. `/` only reads `.github/workflows/`, so the
  `actions/setup-node` pin inside `setup-web` would never be updated.

Docs-only PR (Task 1.2 step 4, 2026-12-11): PR #24, an empty commit on
`main`, got `test and build` and it passed; closed without merging.

### Phase 2: browser tests (2026-12-11, PR #25)

| What | As shipped |
| :- | :- |
| Setup | `@playwright/test` 1.66 (dev only), `npm run e2e`; `playwright.config.js` builds with `SITE_URL=http://localhost:4180/pyrrose-app/` and serves it, or tests `E2E_BASE_URL` when set |
| Fixtures | `e2e/fixtures.js`: Spotify answered with an empty page, `**/count?**` answered 204 and recorded as `countRequests`, any `pageerror` or `console.error` fails the test; service workers blocked except in `pwa.spec.js` |
| Tests | 9 tests (`landing`, `recipient` with 3 broken links, `creator` round trip and draft, `pwa` manifest and offline) in `desktop`, `phone` (Pixel 7) and `iphone` (iPhone 15, WebKit): 23 pass, 4 skip (the PWA pair outside desktop) |
| CI | Job `browser tests` in `ci.yml`, about a minute; Playwright browsers cached on the lock file; `playwright-report` kept 14 days with a `bouquet` screenshot per project |
| Red, then green | Green on the first push (run 48705951288); with the strip hidden on purpose every project failed at `recipient.spec.js:16` and the report held traces (run 48706194218); green again after the commit was dropped |
| Required | `browser tests` added to ruleset `29203826` beside `test and build` |

Changed from the plan:
- The flower list is reached with focus and Enter, not a click. It is
  clipped until focus moves into it (`.sr-list:not(:focus-within)`), so a
  click never becomes possible; keyboard is the path the list is for.
- The creator test looks for `/tulip/i` in the flower list: it reads
  `Red tulip — …`, so the plan's `Tulip` never matched.
- `actions/cache@v6` and `actions/upload-artifact@v7`, their current majors.
- WebKit can't start on the Fedora dev machine (Playwright's build wants
  Ubuntu's `libicu74` and `libjpeg-turbo8`), so locally only `desktop`
  and `phone` run (`npx playwright test --project=desktop --project=phone`);
  `iphone` runs in CI.

### Phase 3: is the live site working? (2026-12-11, PR #26)

| What | As shipped |
| :- | :- |
| `version.json` | Written into `dist/` after the build: `{"sha": "<git rev-parse HEAD>", "run": "<run id>"}`; not precached by the service worker |
| Deploy waiter | `web/scripts/waitForDeploy.js`: polls `version.json?t=…` with `cache: 'no-store'` every 15 s for up to 10 min; 404, network errors and HTML count as "not yet"; 4 unit tests |
| `live site check` | Job `smoke` in `pages.yml` after `deploy`: waits for the deployed commit, then runs the browser tests with `E2E_BASE_URL` set to the site; report uploaded on failure |
| Daily check | `health.yml` at 06:17 UTC and by hand (`base_url` input); `health-issue.sh` opens, comments on and closes one `site-health` issue |
| Before merging | The browser tests passed against the live site from the dev machine (16 passed in `desktop` and `phone`) |

Changed from the plan:
- `waitForVersion` also takes `now` (defaults to `Date.now`), so the
  timeout test can run on a fake clock.
- The `smoke` checkout uses `ref: ${{ github.sha }}`. `inputs.ref` does
  not exist until Phase 6 adds it, and actionlint rejects it; Phase 6
  changes the line to `inputs.ref || github.sha`.
- `smoke` runs with `contents: read` only; the workflow's
  `pages: write` and `id-token: write` are for `deploy`.
- `pages.yml` only runs when `web/` or the workflows change, so a
  docs-only merge gets no live check; the daily check covers it.

Practice runs (Task 3.3 step 3, 2026-12-12): against a missing address
the daily check failed and opened issue #27 (run 48985546141); run again
normally, it passed, commented "Passing again" and closed #27 (run
48986029882).

### Phase 4: speed and size limits (2026-12-12, PR #28)

| What | As shipped |
| :- | :- |
| Bench | `npm run bench:json` prints one JSON line (8 cases), the usual lines go to stderr; `scripts/compareBench.js` fails a case only if it is 25% **and** 0.5 ms slower; 7 unit tests |
| Size | `scripts/sizeReport.js` gzips `dist/assets/*.{js,css}` (hash stripped from names); fails over 100 KB of JS or on more than 10% growth; 8 unit tests. First report: 77.0 KB JS, 4.0 KB CSS |
| `speed and size` | Job in `budgets.yml` on PRs touching `web/`: builds and benches base and head, keeps one PR comment with both tables (edited in place on each push), writes them to the step summary, fails if either comparison failed; not required |
| `lighthouse` | Second job: `@lhci/cli` 0.17 (dev only), `npm run lighthouse` with `web/lighthouserc.json`, 3 runs each of the landing page, the creator and a recipient link; reports kept 14 days as the `lighthouse` artifact |
| First scores | All three pages, locally and in CI: performance 1, accessibility 1, best practices 0.96 (SEO 0.82, not checked) |

Changed from the plan:
- `compareBench` takes `base = null` for "no baseline", which is what the
  script's `-` passes; `compareSize` also returns `base` and `head` so the
  table can show the totals, and its `failed` list holds readable reasons.
- `lighthouserc.json` sets `startServerReadyPattern: "4181"`, and
  `web/.lighthouseci/` (Lighthouse CI's scratch folder) is git-ignored.
- The first PR has no speed baseline (its base has no `--json`), as
  planned; the size table compares from the start.

### Phase 6: rollback (2026-12-12, PR #29)

| What | As shipped |
| :- | :- |
| `ref` input | `pages.yml`'s `workflow_dispatch` takes an optional `ref`; `build` and `live site check` both check out `inputs.ref \|\| github.sha` |
| Practice | Rolled back to `ac59341` (run 48988609436): `version.json` showed it and the live check passed on the first try; `gh workflow run pages.yml` put `3472968` (`main`) back (run 48988827673), live check passed |
| Release notes | Task 6.2 skipped by the user's choice |

Changed from the plan:
- The input's description says it needs a commit from PR #26 or later:
  older commits have no browser tests or deploy waiter, so their live
  check would fail.
- `site-hosting.md`, the contract `pages.yml` names, documents the
  rollback too.
