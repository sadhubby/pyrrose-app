// Browser tests (e2e/). They run against a production build served under
// /pyrrose-app/, as on GitHub Pages, so broken asset, manifest or
// service-worker paths show up here. Set E2E_BASE_URL to test another
// address (the live site, Phase 3) without starting a local server.
// Plan: docs/architecture/ci-health-analytics.md (Phase 2).
import { defineConfig, devices } from '@playwright/test';

const LOCAL = 'http://localhost:4180/pyrrose-app/';
const baseURL = process.env.E2E_BASE_URL ?? LOCAL;
const CI = !!process.env.CI;

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.js',
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    // The viewer skips the stems growing in and goes straight to
    // data-state="bouquet".
    reducedMotion: 'reduce',
    // Request routing can miss what a service worker handles; pwa.spec.js
    // turns them back on for itself.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    // WebKit: iOS Safari is the browser most likely to differ.
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
  ],
  webServer: process.env.E2E_BASE_URL ? undefined : {
    command: 'npm run build && npx vite preview --port 4180 --strictPort',
    env: { SITE_URL: LOCAL },
    url: LOCAL,
    reuseExistingServer: !CI,
    timeout: 120_000,
  },
});
