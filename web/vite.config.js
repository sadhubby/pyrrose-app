import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { previewTags } from './scripts/previewTags.js';

const page = (path) => fileURLToPath(new URL(path, import.meta.url));

const MAKE = { title: 'Pyrrose: make a bouquet', description: 'Make a bouquet of living ASCII flowers and send it.' };
/** Link-preview cards by page (the lab gets none). */
const PREVIEWS = {
  '/index.html': { ...MAKE, path: '' },
  '/create/index.html': { ...MAKE, path: 'create/' },
  '/b/index.html': { title: 'A bouquet for you', description: 'Live 3D ASCII flowers, made for you.', path: 'b/' },
};

/**
 * Writes each page's preview-card tags. SITE_URL (the site's full address,
 * set with hosting in Phase G) adds the card picture; without it the
 * picture is left out rather than given a wrong address.
 */
const previewCards = () => ({
  name: 'pyrrose-preview-cards',
  transformIndexHtml(html, ctx) {
    const preview = PREVIEWS[ctx.path];
    if (!preview) return html;
    return html.replace('</head>', `${previewTags({ ...preview, siteUrl: process.env.SITE_URL })}\n</head>`);
  },
});

export default defineConfig({
  // The site's path, from its address: /pyrrose-app/ on GitHub Pages, / for
  // local builds or a domain's root. (A relative base breaks the PWA's
  // manifest and service worker links on /create/ and /b/.)
  base: process.env.SITE_URL ? new URL(process.env.SITE_URL).pathname : '/',
  server: { port: 4173 },
  preview: { port: 4173 },
  build: {
    rollupOptions: {
      // Landing, creator, recipient viewer and the engine lab.
      input: {
        main: page('./index.html'),
        create: page('./create/index.html'),
        b: page('./b/index.html'),
        lab: page('./lab/index.html'),
      },
    },
  },
  plugins: [
    previewCards(),
    // Installs the creator to the home screen and precaches every page, so
    // the creator and bouquet links (which carry the whole bouquet) work
    // offline. Paths are relative for the Phase G base path.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Pyrrose',
        short_name: 'Pyrrose',
        description: 'Make a bouquet of living ASCII flowers and send it.',
        start_url: './create/',
        scope: './',
        display: 'standalone',
        theme_color: '#14110f',
        background_color: '#14110f',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{html,js,css,svg,png}'],
        // Each page is its own precached file; never answer /b/ with the landing page.
        navigateFallback: null,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['test/**/*.test.js'],
  },
});
