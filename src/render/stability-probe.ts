import type { Game } from '../game/game';
import type { Renderer } from './renderer';

/**
 * I1a — temporal stability, measured on the real framebuffer.
 *
 * The probe freezes the simulation (`draw(game, 0)` advances no clock) and
 * reads the WebGL back buffer for N consecutive frames. It answers three
 * questions with numbers instead of impressions:
 *
 *  - frozen scene: how many pixels change at all between frames? (target: 0;
 *    a standard deviation of at most one 8-bit step over 60 frames);
 *  - slow pan: how many pixels alternate A-B-A (come back to their original
 *    value while the camera moves steadily), the signature of a shadow edge
 *    that flips between two texels instead of sliding? (target: ≤ 0.05 %);
 *  - shadow zones: the same counts restricted to the pixels the sun's shadow
 *    actually darkens, isolated by diffing a shadow-on frame against a
 *    shadow-off frame of the identical scene.
 *
 * The pan moves the *hero* by `pan` world units per frame; the frozen camera
 * follows exactly (`follow = 1`), so the camera positions are exact and the
 * probe never depends on frame timing.
 */
export interface StabilityOptions {
  frames?: number;
  /** World units the hero (and therefore the camera) moves per frame. */
  pan?: number;
  /** Sample every Nth pixel in x and y; 2 keeps every shadow edge in reach. */
  step?: number;
  /**
   * Quality level to pin. 0.75 keeps the shadow pass on without the bloom
   * composer, which a software rasteriser cannot run for 60 read-back frames.
   */
  quality?: number;
}

export interface StabilityReport {
  frames: number;
  width: number;
  height: number;
  sampled: number;
  /** Mean luminance of the last frame; 0 means the buffer was never filled. */
  mean: number;
  /** Pixels whose luminance changes across the frozen frames. */
  unstable: number;
  unstableRatio: number;
  borderUnstable: number;
  borderUnstableRatio: number;
  /** Pixels that do not return to their first value after the round trip. */
  aba: number;
  abaRatio: number;
  panSteps: number;
  /** Pixels the shadow map darkens, and how many of them misbehave. */
  shadowPixels: number;
  shadowUnstable: number;
  shadowAba: number;
  /** A-B-A restricted to the 3 px band along a shadow edge. */
  shadowBandPixels: number;
  shadowBandAba: number;
  /** Worst per-pixel standard deviation, in 0–255 luminance units. */
  sigmaMax: number;
  /** Strongest shadow contrast found (sum of RGB differences, 0–765). */
  maskThreshold: number;
}

export interface PenumbraReport {
  /** Median width, in drawing-buffer pixels, of the shadow's 15 %→85 % edge. */
  median: number;
  p90: number;
  rows: number;
  /** CSS pixels per drawing-buffer pixel (DPR of the canvas). */
  ratio: number;
}

function luminance(buffer: Uint8Array, index: number): number {
  const o = index * 4;
  return ((buffer[o] * 299 + buffer[o + 1] * 587 + buffer[o + 2] * 114) / 1000) | 0;
}

/** Luminance of the sampled pixels, one byte each. */
function sample(buffer: Uint8Array, width: number, step: number, out: Uint8Array): void {
  let k = 0;
  for (let y = 0; y < buffer.length / 4 / width; y += step) {
    for (let x = 0; x < width; x += step) out[k++] = luminance(buffer, y * width + x);
  }
}

export function runStabilityProbe(renderer: Renderer, game: Game, options: StabilityOptions = {}): StabilityReport {
  const frames = Math.max(2, options.frames ?? 60);
  const pan = options.pan ?? 0;
  const step = Math.max(1, options.step ?? 2);
  const wasPaused = game.paused;
  const wasFrozen = renderer.visualFrozen;
  const heroX = game.hero.x;
  const heroY = game.hero.y;
  // Pin the adaptive quality: a software rasteriser (CI, SwiftShader) drops it
  // within two seconds, which halves the shadow map and switches shadows off,
  // so an unpinned probe would measure a different renderer on every machine.
  const g = game as unknown as { quality: number };
  const wasQuality = g.quality;
  g.quality = options.quality ?? 0.75;
  game.paused = true;
  renderer.visualFrozen = true;
  renderer.debugShadows(true);

  const { width, height } = renderer.pixelSize();
  const buffer = new Uint8Array(width * height * 4);
  const cols = Math.ceil(width / step);
  const rows = Math.ceil(height / step);
  const total = cols * rows;
  const frame = new Uint8Array(total);
  const min = new Uint8Array(total).fill(255);
  const max = new Uint8Array(total).fill(0);
  const sum = new Float32Array(total);
  const sumSq = new Float32Array(total);
  // The 8 % border band the address bar and the safe-area insets threaten.
  const bandX = Math.ceil(cols * 0.08);
  const bandY = Math.ceil(rows * 0.08);

  for (let f = 0; f < frames; f++) {
    renderer.draw(game, 0);
    renderer.readPixels(buffer);
    sample(buffer, width, step, frame);
    for (let j = 0; j < total; j++) {
      const v = frame[j];
      if (v < min[j]) min[j] = v;
      if (v > max[j]) max[j] = v;
      sum[j] += v;
      sumSq[j] += v * v;
    }
  }

  let unstable = 0;
  let borderUnstable = 0;
  let sigmaMax = 0;
  let meanSum = 0;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const j = y * cols + x;
      const mean = sum[j] / frames;
      meanSum += mean;
      const variance = Math.max(0, sumSq[j] / frames - mean * mean);
      const sigma = Math.sqrt(variance);
      if (sigma > sigmaMax) sigmaMax = sigma;
      if (max[j] !== min[j]) {
        unstable++;
        if (x < bandX || y < bandY || x >= cols - bandX || y >= rows - bandY) borderUnstable++;
      }
    }
  }

  // Shadow mask: the pixels that get darker when the shadow pass is on.
  const on = new Uint8Array(total);
  renderer.debugShadows(true);
  renderer.draw(game, 0);
  renderer.readPixels(buffer);
  sample(buffer, width, step, on);
  const off = new Uint8Array(total);
  renderer.debugShadows(false);
  renderer.draw(game, 0);
  renderer.readPixels(buffer);
  sample(buffer, width, step, off);
  renderer.debugShadows(true);
  const shadow = new Uint8Array(total);
  let shadowPixels = 0;
  let maskThreshold = 0;
  for (let j = 0; j < total; j++) {
    const diff = off[j] - on[j];
    if (diff > maskThreshold) maskThreshold = diff;
    if (diff >= 4) {
      shadow[j] = 1;
      shadowPixels++;
    }
  }
  // Edge band: shadow pixels with a lit neighbour (3 px), where flicker lives.
  const band = new Uint8Array(total);
  let shadowBandPixels = 0;
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      const j = y * cols + x;
      if (!shadow[j]) continue;
      const edge =
        !shadow[j - 1] || !shadow[j + 1] || !shadow[j - cols] || !shadow[j + cols] || !shadow[j - cols - 1] || !shadow[j - cols + 1] || !shadow[j + cols - 1] || !shadow[j + cols + 1];
      if (edge) {
        band[j] = 1;
        shadowBandPixels++;
      }
    }
  }
  let shadowUnstable = 0;
  for (let j = 0; j < total; j++) if (shadow[j] && max[j] !== min[j]) shadowUnstable++;

  // Pan: A-B-A is a pixel that returns to its value after one intermediate
  // frame — the visual signature of an edge jumping between two texels.
  let aba = 0;
  let shadowAba = 0;
  let shadowBandAba = 0;
  let panSteps = 0;
  if (pan !== 0) {
    // A slow, regular translation out and back: A → … → B → … → A. The camera
    // ends exactly where it started, so every pixel must return to its first
    // value. A pixel that does not is the A-B-A failure the player sees as
    // shimmer: the frame is no longer a function of the camera position.
    panSteps = Math.max(2, Math.floor(frames / 2));
    const outFrames: Uint8Array[] = [];
    for (let f = 0; f < panSteps; f++) {
      game.hero.x = heroX + pan * f;
      renderer.draw(game, 0);
      renderer.readPixels(buffer);
      const lum = new Uint8Array(total);
      sample(buffer, width, step, lum);
      outFrames.push(lum);
    }
    const bad = new Uint8Array(total);
    for (let f = panSteps - 2; f >= 0; f--) {
      game.hero.x = heroX + pan * f;
      renderer.draw(game, 0);
      renderer.readPixels(buffer);
      sample(buffer, width, step, frame);
      const expected = outFrames[f];
      for (let j = 0; j < total; j++) if (expected[j] !== frame[j]) bad[j] = 1;
    }
    for (let j = 0; j < total; j++) {
      if (!bad[j]) continue;
      aba++;
      if (shadow[j]) shadowAba++;
      if (band[j]) shadowBandAba++;
    }
    game.hero.x = heroX;
  }

  game.paused = wasPaused;
  renderer.visualFrozen = wasFrozen;
  g.quality = wasQuality;
  renderer.draw(game, 0);
  return {
    frames,
    width,
    height,
    sampled: total,
    mean: meanSum / total,
    unstable,
    unstableRatio: unstable / total,
    borderUnstable,
    borderUnstableRatio: borderUnstable / Math.max(1, total - (cols - 2 * bandX) * (rows - 2 * bandY)),
    aba,
    abaRatio: aba / total,
    shadowPixels,
    shadowUnstable,
    shadowAba,
    shadowBandPixels,
    shadowBandAba,
    panSteps,
    sigmaMax,
    maskThreshold,
  };
}

/**
 * I1.3 — measure the hero's shadow penumbra on the real frame.
 *
 * The shadow pass is switched off and on for the *same* frozen scene, the two
 * frames are diffed, and the edge width is read from the resulting ramp. Only
 * the region around the hero is analysed, so buildings' shadows cannot flatter
 * the number.
 */
export function measurePenumbra(renderer: Renderer, game: Game, radiusPx = 200): PenumbraReport {
  const wasPaused = game.paused;
  const wasFrozen = renderer.visualFrozen;
  const g = game as unknown as { quality: number };
  const wasQuality = g.quality;
  g.quality = 1;
  game.paused = true;
  renderer.visualFrozen = true;
  // A measurement must not read the pose of the moment: the walk cycle and the
  // attack phase swing the silhouette, and the same build measured 6.4 px in
  // one run and 9.8 px in the next. Freeze both for the three reference draws.
  const hero = game.hero as unknown as { anim: number; moving: boolean; facing: number };
  const wasPose = { anim: hero.anim, moving: hero.moving, facing: hero.facing };
  hero.anim = 0;
  hero.moving = false;
  hero.facing = 0;
  renderer.canonicalHeroPose();
  // Apply the pinned quality before toggling the light: `draw` re-enables the
  // shadow pass whenever the quality level changes, which would erase the
  // shadow-off reference frame and report a penumbra of zero. The additive
  // warm-light batch (halos, pools, hero ring) is hidden during the read: it
  // brightens the same ground in both frames and is not part of the shadow edge.
  renderer.debugWarmLights(false);
  renderer.debugShadows(true);
  renderer.draw(game, 0);
  const { width, height } = renderer.pixelSize();
  const buffer = new Uint8Array(width * height * 4);
  renderer.debugShadows(false);
  renderer.draw(game, 0);
  renderer.readPixels(buffer);
  const off = new Uint8Array(buffer);
  renderer.debugShadows(true);
  renderer.draw(game, 0);
  renderer.readPixels(buffer);

  // Measure across the hero's own shadow: sample short lines perpendicular to
  // the shadow direction, 16–36 units out from his feet. Rows across the whole
  // 220 px window also cut the palisade's shadow and the gaps between limbs,
  // and their 25–75 width is not the renderer's penumbra.
  const dirX = 430;
  const dirZ = -250;
  const dirLen = Math.hypot(dirX, dirZ) || 1;
  const widths: number[] = [];
  for (let step = 0; step <= 12; step++) {
    const along = 16 + (step * 20) / 12;
    const px = game.hero.x + (dirX / dirLen) * along;
    const pz = game.hero.y + (dirZ / dirLen) * along;
    const centre = renderer.projectPoint(px, 0, pz);
    if (centre.x < 40 || centre.x > width - 40 || centre.y < 40 || centre.y > height - 40) continue;
    const raw = new Float32Array(81);
    for (let i = -40; i <= 40; i++) {
      const x = Math.round(centre.x + i);
      const y = Math.round(centre.y);
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const o = (y * width + x) * 4;
      raw[i + 40] = Math.max(0, off[o] - buffer[o]) + Math.max(0, off[o + 1] - buffer[o + 1]) + Math.max(0, off[o + 2] - buffer[o + 2]);
    }
    // Grass blades give the raw profile ±10 units of noise, which reads as a
    // wide penumbra; a 5-px moving average keeps the shadow edge and drops it.
    const profile = new Float32Array(81);
    let lo = Infinity;
    let hi = 0;
    for (let i = 0; i < 81; i++) {
      let acc = 0;
      let n = 0;
      for (let k = Math.max(0, i - 2); k <= Math.min(80, i + 2); k++) {
        acc += raw[k];
        n++;
      }
      const value = acc / Math.max(1, n);
      profile[i] = value;
      if (value < lo) lo = value;
      if (value > hi) hi = value;
    }
    const depth = hi - lo;
    if (depth < 18) continue;
    const at = (level: number): number => {
      for (let i = 1; i < profile.length; i++) {
        const a = profile[i - 1];
        const b = profile[i];
        if (a < level && b >= level) return i - 1 + (level - a) / Math.max(1e-6, b - a);
      }
      return NaN;
    };
    const p25 = at(lo + depth * 0.25);
    const p75 = at(lo + depth * 0.75);
    if (Number.isFinite(p25) && Number.isFinite(p75)) widths.push(Math.abs(p75 - p25));
  }
  void radiusPx;
  widths.sort((a, b) => a - b);
  const at = (q: number): number => (widths.length ? widths[Math.min(widths.length - 1, Math.floor(q * widths.length))] : 0);
  game.paused = wasPaused;
  renderer.visualFrozen = wasFrozen;
  g.quality = wasQuality;
  hero.anim = wasPose.anim;
  hero.moving = wasPose.moving;
  hero.facing = wasPose.facing;
  renderer.debugWarmLights(true);
  renderer.debugShadows(true);
  return { median: at(0.5), p90: at(0.9), rows: widths.length, ratio: width / Math.max(1, window.innerWidth) };
}
