// Measures the two reference creatives and our current portrait capture.
// Every number in docs/ART_BIBLE.md comes from this script's output.
//
//   node scripts/measure-art.mjs
//
// Outputs:
//   docs/art/measure-kingshot.jpg   annotated hero box / shadow / sample patch
//   docs/art/measure-whiteout.jpg
//   docs/art/measure-ours.jpg
//   docs/art/montage.png            390x844 panels, captioned, no font needed
//   docs/art/measurements.json
//
// Notes on method:
// - Boxes and shadow points are annotated by eye on the 100 px grid overlay,
//   then drawn back onto the image so they can be checked. Coordinates are
//   pixels in the source image.
// - k-means runs on RGB samples every 4 px inside the "gameplay crop", which
//   excludes the store HUD and the marketing band at the bottom.
// - Camera pitch is derived from a circular landmark on the ground:
//   sin(pitch) = ellipse minor axis / major axis. Only trusted when the
//   landmark really is a circle in world space.
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const TARGET = {
  grass: { h: [80, 105], s: [0.35, 0.5], v: [0.38, 0.52] },
  earth: { h: [25, 35], s: [0.25, 0.4] },
  stoneS: 0.12,
  imageS: 0.35,
  imageL: [0.3, 0.5],
};

const SHOTS = [
  {
    id: 'kingshot',
    title: 'REFERENCE KINGSHOT',
    path: 'docs/art/reference-kingshot.jpg',
    source: 'App Store creative, Kingshot 1.14.28 (Century Games)',
    // Top bar and the "EXPLORE & EXPAND" band are UI/marketing, not art.
    crop: { x: 0, y: 130, w: 1199, h: 1980 },
    hero: { x: 597, y: 1300, w: 108, h: 145, label: 'roi monté, centre' },
    ellipse: null,
    ground: { x: 300, y: 2050, w: 240, h: 200, kind: 'herbe' },
    shadow: { top: [751, 659], base: [751, 783], tip: [836, 796] },
    softnessLine: [[730, 772], [880, 795]],
    units: 45, props: { count: 44, method: 'silhouettes distinctes dans la zone de jeu : 1 donjon, 9 maisons, 2 tours d\'archers, 1 moulin, 1 engin de siège, 2 tours de muraille, 1 porte, 10 arbres, 8 caisses/tonneaux, 6 rochers, 2 charrettes, 1 héros ; les pieux répétés comptent pour 1' },
    notes: 'Le héros est monté et très petit : la composition vend l\'armée et le camp, pas le personnage.',
  },
  {
    id: 'whiteout',
    title: 'REFERENCE WHITEOUT',
    path: 'docs/art/reference-whiteout.jpg',
    source: 'App Store creative, Whiteout Survival 1.34.16 (Century Games)',
    crop: { x: 0, y: 140, w: 1200, h: 1710 },
    hero: { x: 468, y: 728, w: 72, h: 140, label: 'soldat rouge au centre' },
    // The palisade is a true circle on the ground.
    ellipse: { x: 70, y: 650, w: 1055, h: 820, label: 'palissade circulaire' },
    ground: { x: 160, y: 1500, w: 320, h: 260, kind: 'neige' },
    shadow: { top: [905, 790], base: [905, 960], tip: [700, 1020] },
    softnessLine: [[640, 980], [850, 1030]],
    units: 6, props: { count: 21, method: '1 cabane, 1 palissade (comptée 1), 1 feu de camp, 4 sapins, 5 soldats, 1 ours, 6 rochers/monticules, 2 foyers sur la palissade' },
    notes: 'Palette neige : la référence n\'est pas une référence de vert, mais de contraste chaud/froid et de lumière.',
  },
  {
    id: 'ours',
    title: 'NOTRE JEU - MAINTENANT',
    path: 'docs/screenshots/pass11-portrait.png',
    source: 'Capture 864x1554, build pass11 (index-HtpdH_cR.js)',
    crop: { x: 0, y: 120, w: 864, h: 1150 },
    hero: { x: 385, y: 700, w: 100, h: 130, label: 'roi à pied' },
    // The dashed build ring is a true circle of radius 54 world units.
    ellipse: { x: 345, y: 770, w: 400, h: 315, label: 'anneau de construction' },
    ground: { x: 55, y: 945, w: 210, h: 210, kind: 'herbe' },
    shadow: { top: [620, 700], base: [620, 930], tip: [470, 1010] },
    softnessLine: [[420, 985], [560, 1000]],
    units: 7, props: { count: 37, method: '1 donjon, 1 tour de guet, 1 palissade, 1 porte, 1 charrette, 3 tonneaux, 4 caisses, 6 villageois, 8 arbres, 6 rochers, 3 tentes, 1 anneau de chantier, 1 puits' },
    notes: 'Notre roi occupe une part d\'écran 1,5 à 2,3 fois plus grande que dans les références.',
  },
];

const toHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h, s, l };
}

async function raw(path) {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}

function pixel(img, x, y) {
  const i = (y * img.width + x) * img.channels;
  return [img.data[i], img.data[i + 1], img.data[i + 2]];
}

/** k-means (k=6) on RGB samples, deterministic init spread across the crop. */
function kmeans(img, crop, k = 6) {
  const samples = [];
  for (let y = crop.y; y < crop.y + crop.h; y += 4) {
    for (let x = crop.x; x < crop.x + crop.w; x += 4) {
      const i = (y * img.width + x) * img.channels;
      samples.push([img.data[i], img.data[i + 1], img.data[i + 2]]);
    }
  }
  const centers = [];
  for (let i = 0; i < k; i++) centers.push(samples[Math.floor((i + 0.5) * samples.length / k)].slice());
  const assign = new Int32Array(samples.length);
  for (let iter = 0; iter < 14; iter++) {
    for (let i = 0; i < samples.length; i++) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const dr = samples[i][0] - centers[c][0];
        const dg = samples[i][1] - centers[c][1];
        const db = samples[i][2] - centers[c][2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bestD) { bestD = d; best = c; }
      }
      assign[i] = best;
    }
    const sums = Array.from({ length: k }, () => [0, 0, 0, 0]);
    for (let i = 0; i < samples.length; i++) {
      const s = sums[assign[i]];
      s[0] += samples[i][0]; s[1] += samples[i][1]; s[2] += samples[i][2]; s[3]++;
    }
    for (let c = 0; c < k; c++) {
      if (!sums[c][3]) continue;
      centers[c] = [sums[c][0] / sums[c][3], sums[c][1] / sums[c][3], sums[c][2] / sums[c][3]];
    }
  }
  const counts = new Array(k).fill(0);
  for (let i = 0; i < samples.length; i++) counts[assign[i]]++;
  return centers
    .map((c, i) => {
      const hsl = rgbToHsl(c[0], c[1], c[2]);
      return {
        hex: toHex(c[0], c[1], c[2]),
        share: counts[i] / samples.length,
        h: +hsl.h.toFixed(1), s: +hsl.s.toFixed(3), l: +hsl.l.toFixed(3),
      };
    })
    .sort((a, b) => b.share - a.share);
}

/** Mean HSL + share inside the colour guard for a rectangular patch. */
function regionStats(img, box) {
  let n = 0, s = 0, l = 0, v = 0, inGrass = 0;
  let hx = 0, hy = 0;
  for (let y = box.y; y < box.y + box.h; y += 2) {
    for (let x = box.x; x < box.x + box.w; x += 2) {
      const [r, g, b] = pixel(img, x, y);
      const hsl = rgbToHsl(r, g, b);
      hx += Math.cos((hsl.h * Math.PI) / 180);
      hy += Math.sin((hsl.h * Math.PI) / 180);
      s += hsl.s;
      l += hsl.l;
      v += Math.max(r, g, b) / 255;
      if (hsl.h >= TARGET.grass.h[0] && hsl.h <= TARGET.grass.h[1] && hsl.s >= TARGET.grass.s[0] && hsl.s <= TARGET.grass.s[1] && hsl.l >= TARGET.grass.v[0] && hsl.l <= TARGET.grass.v[1]) inGrass++;
      n++;
    }
  }
  let h = (Math.atan2(hy / n, hx / n) * 180) / Math.PI;
  if (h < 0) h += 360;
  return {
    meanH: +h.toFixed(1), meanS: +(s / n).toFixed(3), meanL: +(l / n).toFixed(3), meanV: +(v / n).toFixed(3),
    inGrassShare: +(inGrass / n).toFixed(3),
  };
}

function meanImage(img, crop) {
  let s = 0, l = 0, n = 0;
  for (let y = crop.y; y < crop.y + crop.h; y += 3) {
    for (let x = crop.x; x < crop.x + crop.w; x += 3) {
      const [r, g, b] = pixel(img, x, y);
      const hsl = rgbToHsl(r, g, b);
      s += hsl.s; l += hsl.l; n++;
    }
  }
  return { meanS: +(s / n).toFixed(3), meanL: +(l / n).toFixed(3) };
}

/** Very dark pixels: a spike means inked cartoon outlines. */
function darkShare(img, crop) {
  let dark = 0, n = 0;
  for (let y = crop.y; y < crop.y + crop.h; y += 3) {
    for (let x = crop.x; x < crop.x + crop.w; x += 3) {
      const [r, g, b] = pixel(img, x, y);
      if (rgbToHsl(r, g, b).l < 0.06) dark++;
      n++;
    }
  }
  return +(dark / n).toFixed(4);
}

/** 10-90 % luminance transition width across a shadow edge, in pixels. */
function edgeWidth(img, line) {
  const [a, b] = line;
  const steps = 60;
  const vals = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = Math.round(a[0] + (b[0] - a[0]) * t);
    const y = Math.round(a[1] + (b[1] - a[1]) * t);
    const [r, g, bb] = pixel(img, x, y);
    vals.push(0.2126 * r + 0.7152 * g + 0.0722 * bb);
  }
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const lo = min + (max - min) * 0.1;
  const hi = min + (max - min) * 0.9;
  const at = (level) => {
    for (let i = 0; i < vals.length; i++) if (vals[i] >= level) return i;
    return vals.length - 1;
  };
  const px = Math.hypot(b[0] - a[0], b[1] - a[1]) / steps;
  if (max - min < 12) return null; // no shadow edge on this segment
  return +((at(hi) - at(lo)) * px).toFixed(1);
}

function shadowMetrics(s) {
  const dx = s.tip[0] - s.base[0];
  const dy = s.tip[1] - s.base[1];
  const objectH = Math.hypot(s.base[0] - s.top[0], s.base[1] - s.top[1]);
  const length = Math.hypot(dx, dy);
  let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angle < 0) angle += 360;
  return {
    directionDeg: +angle.toFixed(0),
    objectHeightPx: +objectH.toFixed(0),
    shadowLengthPx: +length.toFixed(0),
    lengthRatio: +(length / objectH).toFixed(2),
  };
}

function pitch(ellipse) {
  if (!ellipse) return null;
  const ratio = Math.min(ellipse.w, ellipse.h) / Math.max(ellipse.w, ellipse.h);
  return { ratio: +ratio.toFixed(3), pitchDeg: +(Math.asin(ratio) * 180 / Math.PI).toFixed(1) };
}

function svgOverlay(shot, img) {
  const parts = [];
  const h = shot.hero;
  parts.push(`<rect x="${h.x}" y="${h.y}" width="${h.w}" height="${h.h}" fill="none" stroke="#ff3b30" stroke-width="3"/>`);
  if (shot.ellipse) {
    const e = shot.ellipse;
    parts.push(`<ellipse cx="${e.x + e.w / 2}" cy="${e.y + e.h / 2}" rx="${e.w / 2}" ry="${e.h / 2}" fill="none" stroke="#00e5ff" stroke-width="3"/>`);
    parts.push(`<line x1="${e.x}" y1="${e.y + e.h / 2}" x2="${e.x + e.w}" y2="${e.y + e.h / 2}" stroke="#00e5ff" stroke-width="2"/>`);
    parts.push(`<line x1="${e.x + e.w / 2}" y1="${e.y}" x2="${e.x + e.w / 2}" y2="${e.y + e.h}" stroke="#00e5ff" stroke-width="2"/>`);
  }
  const s = shot.shadow;
  parts.push(`<polyline points="${s.top.join(',')} ${s.base.join(',')} ${s.tip.join(',')}" fill="none" stroke="#ffd60a" stroke-width="3"/>`);
  parts.push(`<circle cx="${s.tip[0]}" cy="${s.tip[1]}" r="7" fill="#ffd60a"/>`);
  const g = shot.ground;
  parts.push(`<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" fill="none" stroke="#7cff6b" stroke-width="3"/>`);
  return Buffer.from(`<svg width="${img.width}" height="${img.height}">${parts.join('')}</svg>`);
}

// Minimal 5x7 bitmap font so captions do not depend on system fonts.
const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '00110', '00110'],
  ':': ['00000', '00110', '00110', '00000', '00110', '00110', '00000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
};

function textSvg(text, x, y, scale, color) {
  const parts = [];
  let cx = x;
  for (const ch of text.toUpperCase()) {
    const glyph = FONT[ch] ?? FONT[' '];
    glyph.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        if (row[rx] === '1') parts.push(`<rect x="${cx + rx * scale}" y="${y + ry * scale}" width="${scale}" height="${scale}" fill="${color}"/>`);
      }
    });
    cx += 6 * scale;
  }
  return parts.join('');
}

async function montage(panelPaths) {
  const W = 390;
  const H = 844;
  const CAP = 46;
  const GAP = 8;
  const totalW = W * panelPaths.length + GAP * (panelPaths.length - 1);
  const totalH = H + CAP;
  const composites = [];
  const svgParts = [];
  for (let i = 0; i < panelPaths.length; i++) {
    const left = i * (W + GAP);
    const buf = await sharp(panelPaths[i].path).resize(W, H, { fit: 'cover', position: 'centre' }).jpeg({ quality: 90 }).toBuffer();
    composites.push({ input: buf, left, top: 0 });
    svgParts.push(`<rect x="${left}" y="${H}" width="${W}" height="${CAP}" fill="#14110d"/>`);
    svgParts.push(textSvg(panelPaths[i].caption, left + 14, H + 14, 3, '#d8b06a'));
  }
  await sharp({ create: { width: totalW, height: totalH, channels: 3, background: '#0b0a08' } })
    .composite([...composites, { input: Buffer.from(`<svg width="${totalW}" height="${totalH}">${svgParts.join('')}</svg>`), left: 0, top: 0 }])
    .png()
    .toFile('docs/art/montage.png');
  return { width: totalW, height: totalH };
}

const results = [];
for (const shot of SHOTS) {
  const img = await raw(shot.path);
  const palette = kmeans(img, shot.crop, 6);
  const image = meanImage(img, shot.crop);
  const ground = regionStats(img, shot.ground);
  const hero = {
    heightPx: shot.hero.h,
    imageHeightPx: img.height,
    heightPct: +((shot.hero.h / img.height) * 100).toFixed(2),
    widthPx: shot.hero.w,
    box: shot.hero,
  };
  const odd = {
    palette,
    imageMeanS: image.meanS,
    imageMeanL: image.meanL,
    darkShare: darkShare(img, shot.crop),
    ground: { ...ground, box: shot.ground, kind: shot.ground.kind },
    hero,
    camera: shot.ellipse ? { ellipse: shot.ellipse, ...pitch(shot.ellipse) } : { ellipse: null, pitchDeg: null, note: 'pas de repère circulaire fiable' },
    shadow: { ...shadowMetrics(shot.shadow), points: shot.shadow, softnessPx: edgeWidth(img, shot.softnessLine) },
    props: shot.props,
    units: shot.units,
    source: shot.source,
    notes: shot.notes,
  };
  results.push({ id: shot.id, title: shot.title, path: shot.path, ...odd });
  await sharp(shot.path)
    .composite([{ input: svgOverlay(shot, img), left: 0, top: 0 }])
    .jpeg({ quality: 90 })
    .toFile(`docs/art/measure-${shot.id}.png`);
}

writeFileSync('docs/art/measurements.json', JSON.stringify({ target: TARGET, shots: results }, null, 2));

for (const r of results) {
  console.log(`\n=== ${r.id} — ${r.title} ===`);
  console.log(`hero ${r.hero.heightPx}px / ${r.hero.imageHeightPx}px = ${r.hero.heightPct}% of screen height`);
  console.log(`image mean S ${r.imageMeanS}  L ${r.imageMeanL}  dark<0.06 ${(r.darkShare * 100).toFixed(2)}%`);
  console.log(`ground ${r.ground.kind}: H ${r.ground.meanH}° S ${r.ground.meanS} V ${r.ground.meanV} L ${r.ground.meanL}  in-target ${(r.ground.inGrassShare * 100).toFixed(1)}%`);
  console.log('palette:', r.palette.map((p) => `${p.hex} H${p.h} S${p.s} L${p.l} ${(p.share * 100).toFixed(1)}%`).join(' | '));
  console.log(`camera: ${r.camera.pitchDeg === null ? r.camera.note : `${r.camera.pitchDeg}° (ratio ${r.camera.ratio})`}`);
  console.log(`shadow: ${r.shadow.directionDeg}° length/height ${r.shadow.lengthRatio} soft edge ${r.shadow.softnessPx === null ? 'n/a' : r.shadow.softnessPx + 'px'}`);
  console.log(`props: ${r.props.count}  units: ${r.units}`);
}

const montageInfo = await montage([
  { path: 'docs/art/reference-kingshot.jpg', caption: 'REFERENCE KINGSHOT' },
  { path: 'docs/art/reference-whiteout.jpg', caption: 'REFERENCE WHITEOUT' },
  { path: 'docs/screenshots/pass11-portrait.png', caption: 'NOTRE JEU ACTUEL' },
]);
console.log(`\nmontage ${montageInfo.width}x${montageInfo.height}`);
