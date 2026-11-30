/** Last-resort error reporting and the readable recovery screen. */

export interface RuntimeErrorInfo {
  source: string;
  message: string;
  stack: string;
  time: string;
  count: number;
}

declare global {
  interface Window {
    __drLastError?: RuntimeErrorInfo;
  }
}

let overlay: HTMLElement | null = null;
let stackEl: HTMLElement | null = null;
let metaEl: HTMLElement | null = null;
let lastSignature = '';
let lastShown = 0;
let total = 0;

function describe(source: string, error: unknown): Omit<RuntimeErrorInfo, 'count'> {
  const err = error instanceof Error ? error : new Error(typeof error === 'string' ? error : JSON.stringify(error));
  return {
    source,
    message: err.message || String(error),
    stack: err.stack || `${err.name}: ${err.message}`,
    time: new Date().toISOString(),
  };
}

function ensureOverlay(): void {
  if (overlay || typeof document === 'undefined') return;
  const el = document.createElement('div');
  el.id = 'fatal-error';
  el.className = 'fatal-overlay';
  el.setAttribute('role', 'alertdialog');
  el.setAttribute('aria-modal', 'true');
  el.innerHTML = `
    <section class="fatal-card">
      <div class="fatal-mark" aria-hidden="true">⚠</div>
      <div class="fatal-copy">
        <h2>Une erreur est survenue</h2>
        <p class="fatal-lead">Le jeu a été protégé. Vous pouvez copier le détail ou recharger la page.</p>
        <p class="fatal-meta"></p>
        <pre class="fatal-stack" tabindex="0"></pre>
      </div>
      <div class="fatal-actions">
        <button type="button" class="btn gold" data-fatal="reload">Recharger</button>
        <button type="button" class="btn ghost" data-fatal="copy">Copier l'erreur</button>
        <button type="button" class="btn ghost" data-fatal="close">Fermer</button>
      </div>
    </section>`;
  document.body.appendChild(el);
  overlay = el;
  stackEl = el.querySelector('.fatal-stack');
  metaEl = el.querySelector('.fatal-meta');
  el.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-fatal]');
    if (!button) return;
    const action = button.dataset.fatal;
    if (action === 'reload') {
      location.reload();
      return;
    }
    if (action === 'close') {
      el.classList.remove('show');
      return;
    }
    if (action === 'copy') {
      const text = stackEl?.textContent ?? '';
      const done = () => {
        button.textContent = 'Copié';
        setTimeout(() => (button.textContent = "Copier l'erreur"), 1400);
      };
      navigator.clipboard?.writeText(text).then(done).catch(() => {
        const area = document.createElement('textarea');
        area.value = text;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        try {
          document.execCommand('copy');
          done();
        } finally {
          area.remove();
        }
      });
    }
  });
}

/** Report an error without ever throwing from the reporter itself. */
export function reportRuntimeError(source: string, error: unknown): RuntimeErrorInfo {
  const base = describe(source, error);
  const signature = `${base.source}|${base.message}|${base.stack.slice(0, 180)}`;
  const now = Date.now();
  total += 1;
  const info: RuntimeErrorInfo = { ...base, count: total };
  window.__drLastError = info;
  // Keep the console useful without making the error look like a second uncaught exception.
  if (signature !== lastSignature || now - lastShown > 5000) {
    lastSignature = signature;
    lastShown = now;
    console.warn(`[Dernier Rempart] ${source}:`, base.message, base.stack);
  }
  try {
    ensureOverlay();
    if (!overlay || !stackEl || !metaEl) return info;
    metaEl.textContent = `${source} · ${base.time}${total > 1 ? ` · ${total} erreurs` : ''}`;
    stackEl.textContent = `${base.message}\n\n${base.stack}`;
    overlay.classList.add('show');
  } catch {
    // The fallback screen is best-effort; the loop must never die because of it.
  }
  return info;
}

export function installGlobalErrorHandlers(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('error', (event) => {
    if (event.error || event.message) {
      reportRuntimeError('script', event.error ?? event.message);
    }
  });
  window.addEventListener('unhandledrejection', (event) => {
    reportRuntimeError('promise', event.reason);
  });
}
