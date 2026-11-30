import { defineConfig } from 'vite';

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
});
