import * as THREE from 'three';

/**
 * A single hand-painted meadow, generated once per chapter.
 *
 * The old ground was a 128 px grass tile repeated 80×80: at the game camera
 * the repetition was obvious and the equally repeated dark circles meant as
 * "mottling" read as grey stains. This paints one non-tiling field instead:
 * broad tonal drifts, dense blade clusters, flowers and a darker rim that
 * blends into the fog. Texel density is low by design (stylised carpet, not
 * photogrammetry), but nothing repeats on screen.
 */

interface Palette {
  base: string;
  dark: string;
  light: string;
  dry: string;
  flower: string[];
}

const PALETTES: Palette[] = [
  { base: '#5a9338', dark: '#3d6b26', light: '#78ae4d', dry: '#8b8a45', flower: ['#e8c64e', '#df9fb6', '#b79ad6'] },
  { base: '#4c8332', dark: '#345f25', light: '#69a245', dry: '#737d3e', flower: ['#dfbf47', '#cfdf90', '#a98bd1'] },
  { base: '#5f7d3d', dark: '#405d2e', light: '#7a9a50', dry: '#857c49', flower: ['#d6b95f', '#bccd8a', '#c09ecb'] },
  { base: '#7b8945', dark: '#5e6b35', light: '#98a25b', dry: '#a48d5a', flower: ['#dfc573', '#d3b188', '#c1b995'] },
  { base: '#cedde1', dark: '#aec2c8', light: '#edf5f6', dry: '#a3b4b8', flower: [] },
];

function hash(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/** Soft colour drift; radial gradients keep the transitions invisible. */
function paintDrift(ctx: CanvasRenderingContext2D, size: number, palette: Palette, rand: () => number): void {
  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = size * (0.05 + rand() * 0.16);
    const tone = rand() < 0.5 ? palette.dark : rand() < 0.55 ? palette.light : palette.dry;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, tone);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.08 + rand() * 0.1;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function paintBlades(ctx: CanvasRenderingContext2D, size: number, palette: Palette, rand: () => number): void {
  const tones = [palette.dark, palette.base, palette.light, palette.light, palette.base, palette.dry];
  // Clumps, not a uniform noise field: grass grows in tufts.
  const clumps = 1050;
  for (let c = 0; c < clumps; c++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const spread = 4 + rand() * 14;
    const count = 44 + Math.floor(rand() * 34);
    for (let i = 0; i < count; i++) {
      const x = cx + (rand() - 0.5) * spread * 2;
      const y = cy + (rand() - 0.5) * spread * 2;
      const h = 3 + rand() * 5.4;
      ctx.globalAlpha = 0.5 + rand() * 0.4;
      ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
      ctx.fillRect(x, y - h, 1 + Math.round(rand() * 1.4), h);
    }
  }
  ctx.globalAlpha = 1;
}

function paintDetails(ctx: CanvasRenderingContext2D, size: number, palette: Palette, rand: () => number): void {
  // Tiny flower patches. They are not collision-relevant, just life.
  if (palette.flower.length) {
    // Sparse clusters, not confetti: a handful of small yellow/pink heads.
    for (let patch = 0; patch < 46; patch++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const count = 2 + Math.floor(rand() * 5);
      for (let i = 0; i < count; i++) {
        const x = cx + (rand() - 0.5) * 26;
        const y = cy + (rand() - 0.5) * 20;
        ctx.fillStyle = palette.flower[Math.floor(rand() * palette.flower.length)];
        ctx.globalAlpha = 0.4 + rand() * 0.25;
        ctx.beginPath();
        ctx.arc(x, y, 0.7 + rand() * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // A few fallen leaves / pebbles, larger than blades so they read at range.
  ctx.globalAlpha = 0.4;
  for (let i = 0; i < 340; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() < 0.5 ? palette.dry : palette.dark;
    ctx.beginPath();
    ctx.ellipse(x, y, 1.6 + rand() * 2.4, 1 + rand() * 1.4, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Darkens the outer band so the field dissolves into fog, not a hard edge. */
function paintRim(ctx: CanvasRenderingContext2D, size: number, chapter: number): void {
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.28, size / 2, size / 2, size * 0.72);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, chapter === 5 ? 'rgba(52,74,84,0.34)' : 'rgba(42,56,32,0.36)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
}

export function makeMeadowTexture(chapter: number, seed = 1, size = 1536): THREE.CanvasTexture {
  const palette = PALETTES[Math.max(0, Math.min(PALETTES.length - 1, chapter - 1))];
  const rand = hash(seed * 7919 + chapter * 104729);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);
  ctx.fillStyle = palette.base;
  ctx.fillRect(0, 0, size, size);
  paintDrift(ctx, size, palette, rand);
  paintBlades(ctx, size, palette, rand);
  paintDetails(ctx, size, palette, rand);
  paintRim(ctx, size, chapter);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}


/**
 * Seamless grey-green grain multiplied over the meadow shader. The painted
 * texture carries the large shapes; this tile carries the blade-level detail
 * that would need a 8k canvas otherwise. Wrap-safe by construction.
 */
export function makeGrassDetailTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);
  ctx.fillStyle = '#e7eadc';
  ctx.fillRect(0, 0, size, size);
  const rand = hash(90210);
  const tones = ['#c2cbaa', '#d2d8bd', '#f2f4e6', '#b4c09a', '#dde3ca', '#aab88e'];
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const h = 2 + rand() * 5;
    const w = 1 + Math.round(rand() * 1.5);
    ctx.globalAlpha = 0.35 + rand() * 0.5;
    ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
    // Draw the wrapped copies so the tile has no seam.
    for (const ox of [0, -size, size]) {
      for (const oy of [0, -size, size]) {
        ctx.fillRect(x + ox, y + oy - h, w, h);
      }
    }
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
