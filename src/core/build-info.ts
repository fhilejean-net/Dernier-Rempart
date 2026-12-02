/**
 * Build identity, injected by Vite (`define`) at build time.
 *
 * The commit hash and the build date are shown in the settings and in the
 * `?debug=1` overlay so the version in hand can always be checked against the
 * deployed one. `window.__drVersion` exposes the same object to the smoke test.
 */
declare const __BUILD_HASH__: string;
declare const __BUILD_TIME__: string;

export const BUILD_HASH = typeof __BUILD_HASH__ === 'string' ? __BUILD_HASH__ : 'dev';
export const BUILD_TIME = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : '';

function shortDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** `abc1234 · 02/12/2026 18:20` — short enough for a settings line. */
export const BUILD_LABEL = [BUILD_HASH, shortDate(BUILD_TIME)].filter(Boolean).join(' · ');
