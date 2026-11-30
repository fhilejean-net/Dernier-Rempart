// Procedurally generates the PWA icons as PNG files (no external assets, no native deps).
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = new URL('../public/icons/', import.meta.url);

function crc32(buf) {
  let c;
  const table = [];
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const name = Buffer.from(type, 'ascii');
  const body = Buffer.concat([name, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(size, pixels) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

function drawIcon(size, maskable) {
  const px = Buffer.alloc(size * size * 4);
  const put = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    const al = a / 255;
    px[i] = Math.round(px[i] * (1 - al) + r * al);
    px[i + 1] = Math.round(px[i + 1] * (1 - al) + g * al);
    px[i + 2] = Math.round(px[i + 2] * (1 - al) + b * al);
    px[i + 3] = Math.max(px[i + 3], a);
  };
  const rect = (x, y, w, h, c, a = 255) => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(xx, yy, c[0], c[1], c[2], a);
  };
  const radius = maskable ? size * 0.02 : size * 0.2;
  // rounded dark background with vertical gradient
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = Math.max(radius - x, x - (size - radius), 0);
      const dy = Math.max(radius - y, y - (size - radius), 0);
      if (Math.hypot(dx, dy) > radius) continue;
      const t = y / size;
      put(x, y, 24 + t * 10, 39 + t * 14, 52 + t * 16);
    }
  }
  const gold = [232, 182, 76];
  const pale = [255, 236, 178];
  const dark = [28, 30, 38];
  const u = size / 100;
  // shield
  for (let y = 18; y < 88; y++) {
    const w = (y < 62 ? 27 : 27 - (y - 62) * 0.9) * u;
    rect(Math.round(50 * u - w), Math.round(y * u), Math.round(w * 2), Math.ceil(u), gold);
  }
  // shield inner
  for (let y = 23; y < 83; y++) {
    const w = (y < 62 ? 22 : 22 - (y - 62) * 0.78) * u;
    rect(Math.round(50 * u - w), Math.round(y * u), Math.round(w * 2), Math.ceil(u), [42, 51, 68]);
  }
  // castle
  rect(Math.round(31 * u), Math.round(48 * u), Math.round(38 * u), Math.round(26 * u), gold);
  rect(Math.round(35 * u), Math.round(40 * u), Math.round(8 * u), Math.round(10 * u), gold);
  rect(Math.round(46 * u), Math.round(40 * u), Math.round(8 * u), Math.round(10 * u), gold);
  rect(Math.round(57 * u), Math.round(40 * u), Math.round(8 * u), Math.round(10 * u), gold);
  // crenellations
  for (const x of [33, 40, 47, 54, 61]) rect(Math.round(x * u), Math.round(44 * u), Math.round(5 * u), Math.round(5 * u), gold);
  // gate
  rect(Math.round(44 * u), Math.round(58 * u), Math.round(12 * u), Math.round(16 * u), dark);
  for (let i = 0; i < 5; i++) rect(Math.round((45 + i * 2.2) * u), Math.round(60 * u), Math.ceil(u), Math.round(7 * u), [80, 90, 110]);
  // windows
  rect(Math.round(37 * u), Math.round(52 * u), Math.round(4 * u), Math.round(6 * u), pale);
  rect(Math.round(59 * u), Math.round(52 * u), Math.round(4 * u), Math.round(6 * u), pale);
  // crown
  rect(Math.round(42 * u), Math.round(27 * u), Math.round(16 * u), Math.round(5 * u), pale);
  for (const x of [42, 49, 56]) {
    rect(Math.round(x * u), Math.round(21 * u), Math.round(4 * u), Math.round(7 * u), pale);
  }
  // stars
  const star = (x, y, r) => {
    for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) if (Math.abs(xx) + Math.abs(yy) <= r) put(Math.round(x + xx), Math.round(y + yy), pale[0], pale[1], pale[2], 230);
  };
  star(22 * u, 30 * u, 2 * u);
  star(78 * u, 34 * u, 1.6 * u);
  star(76 * u, 70 * u, 1.4 * u);
  return png(size, px);
}

mkdirSync(OUT, { recursive: true });
for (const size of [32, 180, 192, 512]) {
  const buf = drawIcon(size, false);
  writeFileSync(new URL(`icon-${size}.png`, OUT), buf);
}
writeFileSync(new URL('icon-maskable-512.png', OUT), drawIcon(512, true));
writeFileSync(new URL('favicon.png', OUT), drawIcon(32, false));
console.log('Generated PWA icons in public/icons');
