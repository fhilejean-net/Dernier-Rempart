import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Build identity. On CI the commit is already known (`GITHUB_SHA`); locally we
 * ask git. It lands in the bundle (`__BUILD_HASH__`), in `dist/version.json`
 * and in the service-worker cache name, so the deployed version is traceable.
 */
function gitHash(): string {
  const env = process.env.GITHUB_SHA ?? process.env.CF_PAGES_COMMIT_SHA;
  if (env) return env.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'dev';
  }
}

const BUILD_HASH = gitHash();
const BUILD_TIME = new Date().toISOString();

// base './' so the build works on GitHub Pages project sub-paths,
// on a root domain (Sites/Netlify) and straight from the filesystem.
export default defineConfig({
  base: './',
  server: { host: '0.0.0.0', port: 5173 },
  define: {
    __BUILD_HASH__: JSON.stringify(BUILD_HASH),
    __BUILD_TIME__: JSON.stringify(BUILD_TIME),
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 1200,
  },
  plugins: [
    {
      name: 'service-worker-version',
      closeBundle() {
        // The cache name changes with every build: a new service worker can
        // never keep serving the previous bundle's precache.
        const version = `dr-${BUILD_HASH}-${Date.now().toString(36)}`;
        const sw = resolve('dist/sw.js');
        writeFileSync(sw, readFileSync(sw, 'utf8').replace('__SW_VERSION__', version));
        // Read by the post-deploy smoke test to prove which commit is live.
        writeFileSync(resolve('dist/version.json'), `${JSON.stringify({ hash: BUILD_HASH, time: BUILD_TIME })}\n`);
      },
    },
  ],
});
