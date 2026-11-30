import type { Enemy } from '../types';

/** Uniform grid used for projectile hits, area damage and light separation. */
export class SpatialHash {
  private cell: number;
  private map = new Map<number, Enemy[]>();

  constructor(cell = 90) {
    this.cell = cell;
  }

  clear(): void {
    this.map.clear();
  }

  private key(cx: number, cy: number): number {
    return (cx + 1024) * 4096 + (cy + 1024);
  }

  insert(e: Enemy): void {
    if (!Number.isFinite(e.x) || !Number.isFinite(e.y)) return;
    const cx = Math.floor(e.x / this.cell);
    const cy = Math.floor(e.y / this.cell);
    const k = this.key(cx, cy);
    const arr = this.map.get(k);
    if (arr) arr.push(e);
    else this.map.set(k, [e]);
  }

  query(x: number, y: number, radius: number, out: Enemy[] = []): Enemy[] {
    out.length = 0;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius)) return out;
    const minX = Math.floor((x - radius) / this.cell);
    const maxX = Math.floor((x + radius) / this.cell);
    const minY = Math.floor((y - radius) / this.cell);
    const maxY = Math.floor((y + radius) / this.cell);
    const r2 = radius * radius;
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const arr = this.map.get(this.key(cx, cy));
        if (!arr) continue;
        for (const e of arr) {
          if (!e.alive) continue;
          const dx = e.x - x;
          const dy = e.y - y;
          if (dx * dx + dy * dy <= r2) out.push(e);
        }
      }
    }
    return out;
  }
}
