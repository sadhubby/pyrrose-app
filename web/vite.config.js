import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const page = (path) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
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
  test: {
    environment: 'node',
    include: ['test/**/*.test.js'],
  },
});
