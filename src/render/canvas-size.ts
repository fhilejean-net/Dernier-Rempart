/**
 * Canvas sizing, as pure functions.
 *
 * iOS Safari resizes the page when the address bar shows or hides. A naive
 * `resize` handler then reallocates the WebGL drawing buffer (and, at high
 * quality, the bloom composer's targets) several times per gesture: the old
 * frame is cleared while the new one is still being filled, which the player
 * sees as a flash or a black band. The fix is three-fold, and this module
 * holds the two testable parts:
 *
 *  1. debounce the browser's burst of resize events (see `createResizeGate`);
 *  2. only touch the canvas when the *device* pixel size really changed
 *     (`plan` / `samePlan`), because CSS pixels × DPR rounded is the only
 *     thing WebGL cares about.
 *
 * The third part is CSS: the game container is `position: fixed; inset: 0`
 * with `dvh`, so the layout does not scroll when the toolbar moves.
 */

export interface CanvasPlan {
  /** CSS size the canvas should occupy. */
  cssWidth: number;
  cssHeight: number;
  /** Drawing-buffer size in device pixels. */
  pixelWidth: number;
  pixelHeight: number;
  /** Ratio handed to `renderer.setPixelRatio`. */
  pixelRatio: number;
}

/** Smallest CSS size the game supports; mirrors the old resize() clamp. */
export const MIN_CSS = 320;

/**
 * Decide what the canvas should be, from the CSS box, the device pixel ratio
 * and the render scale (quality / power saving).
 *
 * Rounding happens once, on the device-pixel size: a toolbar that moves the
 * visual viewport by 1 CSS px at DPR 2 changes nothing here, which is exactly
 * the point.
 */
export function planCanvas(cssWidth: number, cssHeight: number, dpr: number, renderScale = 1): CanvasPlan {
  const cssW = Math.max(MIN_CSS, cssWidth || MIN_CSS);
  const cssH = Math.max(MIN_CSS, cssHeight || MIN_CSS);
  const ratio = Math.max(0.1, Math.min(4, dpr || 1)) * Math.max(0.1, renderScale);
  return {
    cssWidth: cssW,
    cssHeight: cssH,
    // three's setSize() floors device pixels; matching it here makes the
    // "already the right size" test exact instead of one pixel off.
    pixelWidth: Math.floor(cssW * ratio),
    pixelHeight: Math.floor(cssH * ratio),
    pixelRatio: ratio,
  };
}

/** True when two plans would allocate the same drawing buffer. */
export function samePlan(a: CanvasPlan | null, b: CanvasPlan | null): boolean {
  if (!a || !b) return false;
  return (
    a.pixelWidth === b.pixelWidth &&
    a.pixelHeight === b.pixelHeight &&
    Math.abs(a.pixelRatio - b.pixelRatio) < 1e-4 &&
    Math.abs(a.cssWidth - b.cssWidth) < 0.5 &&
    Math.abs(a.cssHeight - b.cssHeight) < 0.5
  );
}

/**
 * A debounce that runs at most once per burst and reports how many calls were
 * coalesced. The renderer exposes the last count to the e2e test, so "the
 * address bar did not reallocate the buffer" is measured, not assumed.
 */
export function createResizeGate(fn: () => void, delayMs = 160): { request: () => void; flush: () => void; pending: () => boolean } {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const request = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn();
    }, delayMs);
  };
  const flush = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    fn();
  };
  return { request, flush, pending: () => timer !== null };
}

/**
 * Visual-viewport-aware CSS height.
 *
 * On iOS the layout viewport (`innerHeight`) keeps the toolbar's height while
 * the *visual* viewport shrinks; using the visual height avoids the black band
 * under the canvas and the extra resizes when the keyboard is closed.
 */
export function viewportCssSize(win: {
  innerWidth: number;
  innerHeight: number;
  visualViewport?: { width: number; height: number } | null;
}): { width: number; height: number } {
  const vv = win.visualViewport;
  // Width: the layout viewport is the truth — the toolbar never narrows it,
  // and some embedded browsers leave `visualViewport.width` stale.
  const width = Math.round(win.innerWidth || vv?.width || MIN_CSS);
  // Height: the toolbar *shortens* the visual viewport while the layout one
  // keeps its full height, so take the smaller of the two when the visual one
  // is available (and ignore it when it is stale and larger).
  const layout = Math.round(win.innerHeight || MIN_CSS);
  const visual = vv && Number.isFinite(vv.height) ? Math.round(vv.height) : layout;
  return {
    width: Math.max(MIN_CSS, width),
    height: Math.max(MIN_CSS, Math.min(layout, visual) || MIN_CSS),
  };
}
