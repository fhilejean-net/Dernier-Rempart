import { defineConfig } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// base './' so the build works on GitHub Pages project sub-paths,
// on a root domain (Sites/Netlify) and straight from the filesystem.
export default defineConfig({
  base: './',
  server: { host: '0.0.0.0', port: 5173 },
  build: {
    target: 'es2020',
    sourcemap: false,
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 1200,
  },
  plugins: [
    {
      name: 'service-worker-version',
      closeBundle() {
        const file = resolve('dist/sw.js');
        const version = `dr-${Date.now().toString(36)}`;
        writeFileSync(file, readFileSync(file, 'utf8').replace('__SW_VERSION__', version));
      },
    },
  ],
});
