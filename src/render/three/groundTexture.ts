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
  // Deep meadow green: the previous mint `#4fc985` read as a plastic toy field
  // and washed out the whole scene. This is a cooler, darker sage that keeps
  // the painted grain but stops the ground from glowing.
  { base: '#3f8a63', dark: '#31734f', light: '#56a075', dry: '#86996a', flower: ['#b9a75f', '#a3868f', '#8b83a3'] },
  { base: '#517f38', dark: '#375f27', light: '#6d9c48', dry: '#6f7741', flower: ['#dfbf47', '#cfdf90', '#a98bd1'] },
  { base: '#607a42', dark: '#435c31', light: '#7b9456', dry: '#827a4c', flower: ['#d6b95f', '#bccd8a', '#c09ecb'] },
  { base: '#7a854a', dark: '#5c6738', light: '#959c60', dry: '#9c875c', flower: ['#dfc573', '#d3b188', '#c1b995'] },
  { base: '#c6d5d9', dark: '#a7bbc0', light: '#e4edef', dry: '#9fb0b4', flower: [] },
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
  // Small, low-contrast blobs. The old 5–21 %-of-the-map gradients read as
  // blurred light streaks on screen, like the ground was out of focus.
  // Fewer, weaker blobs: the poster references are almost flat colour, and
  // large light patches read as faded paint at the game camera.
  for (let i = 0; i < 44; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = size * (0.03 + rand() * 0.06);
    const tone = rand() < 0.68 ? palette.dark : palette.base;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, tone);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.04 + rand() * 0.04;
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
  const clumps = 1500;
  for (let c = 0; c < clumps; c++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const spread = 3 + rand() * 9;
    const count = 34 + Math.floor(rand() * 26);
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
    // Sparse clusters, not confetti: a handful of small, muted heads.
    for (let patch = 0; patch < 16; patch++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const count = 2 + Math.floor(rand() * 5);
      for (let i = 0; i < count; i++) {
        const x = cx + (rand() - 0.5) * 26;
        const y = cy + (rand() - 0.5) * 20;
        ctx.fillStyle = palette.flower[Math.floor(rand() * palette.flower.length)];
        ctx.globalAlpha = 0.16 + rand() * 0.14;
        ctx.beginPath();
        ctx.arc(x, y, 0.7 + rand() * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // A few fallen leaves / pebbles, larger than blades so they read at range.
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 220; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() < 0.5 ? palette.dry : palette.dark;
    ctx.beginPath();
    ctx.ellipse(x, y, 1.2 + rand() * 1.8, 0.8 + rand() * 1.1, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Darkens the outer band so the field dissolves into fog, not a hard edge. */
function paintRim(ctx: CanvasRenderingContext2D, size: number, chapter: number): void {
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.28, size / 2, size / 2, size * 0.72);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  // Much lighter rim: the ad references have no dark band at all, and a heavy
  // vignette on the ground fought the bright green.
  grad.addColorStop(1, chapter === 5 ? 'rgba(46,66,74,0.2)' : 'rgba(26,58,42,0.24)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
}

export function makeMeadowTexture(chapter: number, seed = 1, size = 2048): THREE.CanvasTexture {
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
 * Low-frequency splat mask for the PBR ground: red = worn dirt, green = rock.
 * Broad soft blobs only, so it never reads as a repeating pattern; the shader
 * samples it with the macro map's UVs.
 */
export function makeSplatTexture(seed = 1, size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);
  const rand = hash(seed * 6151 + 17);
  // Dirt: a handful of broad patches, denser toward the middle band where the
  // camp and its roads sit.
  for (let i = 0; i < 26; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = size * (0.05 + rand() * 0.11);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const strength = 0.35 + rand() * 0.45;
    g.addColorStop(0, `rgba(255,0,0,${strength})`);
    g.addColorStop(1, 'rgba(255,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rock: sparse, mostly near the edge of the field.
  for (let i = 0; i < 16; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = size * (0.3 + rand() * 0.2);
    const x = size / 2 + Math.cos(angle) * radius;
    const y = size / 2 + Math.sin(angle) * radius;
    const r = size * (0.03 + rand() * 0.07);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,255,0,${0.25 + rand() * 0.4})`);
    g.addColorStop(1, 'rgba(0,255,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Seamless grey-green grain multiplied over the meadow shader. The painted
 * texture carries the large shapes; this tile carries the blade-level detail
 * that would need a 8k canvas otherwise. Wrap-safe by construction.
 */
export function makeGrassDetailTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);
  ctx.fillStyle = '#c6cbc1';
  ctx.fillRect(0, 0, size, size);
  const rand = hash(90210);
  // Single-pixel grain, not clumps of pale blades: the old 128 px clump tile
  // smeared into mossy light patches as soon as the camera magnified it.
  const tones = ['#b4bba0', '#c6ccb6', '#a6ae96', '#d2d6c6', '#bcc2aa', '#aeb69c'];
  for (let i = 0; i < 30000; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    ctx.globalAlpha = 0.18 + rand() * 0.3;
    ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
    const h = i % 9 === 0 ? 2 : 1;
    ctx.fillRect(x, y, 1, h);
    if (y + h > size) ctx.fillRect(x, y - size, 1, h);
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
