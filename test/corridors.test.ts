import { describe, expect, it } from 'vitest';
import { HERO_HEIGHT } from '../src/data/balance';
import { BUILDING_FOOT_H } from '../src/data/building-scale';
import { approachLanes, gateAngles, gateRadius } from '../src/data/lanes';
import type { BuildingType } from '../src/types';
import { makeGame } from './helpers/game';

/**
 * F1e — the bailey must stay walkable. We rasterise every building footprint
 * at Donjon 10 (every plot built, max tier is irrelevant to the footprint),
 * erode the free space by one hero height, then flood-fill from the keep:
 * a point belongs to the same component only if a 2 H-wide corridor reaches
 * it. Each gate and each build circle must be reachable, and at least 45 % of
 * the interior must remain free.
 */
describe('F1e — couloirs libres de 2 H', () => {
  it('chaque cercle et chaque porte restent reliés au Donjon au niveau 10', () => {
    const { game } = makeGame();
    game.save.dungeon = 10;
    game.initSlots();
    // Build every plot the Donjon unlocks, so the test measures the full village.
    for (const slot of game.slots) {
      if (!slot.guard && slot.unlock > 10) continue;
      const type = slot.kind === 'free' ? 'farm' : slot.kind;
      slot.building = {
        type,
        tier: 3,
        branch: 0,
        hp: 100,
        maxHp: 100,
        cooldown: 0,
        prodTimer: 0,
        flash: 0,
        soldiers: 0,
        soldierHp: 0,
        soldierMaxHp: 0,
        buffTimer: 0,
      };
    }

    const step = 4;
    const gate = gateRadius(game.worldSize, 10);
    const pad = 120;
    const size = Math.ceil((gate * 2 + pad * 2) / step);
    const minX = game.keepX - gate - pad;
    const minY = game.keepY - gate - pad;
    const blocked = new Uint8Array(size * size);
    const inside = new Uint8Array(size * size);
    const idx = (x: number, y: number) => y * size + x;
    const cellX = (x: number) => Math.floor((x - minX) / step);
    const cellY = (y: number) => Math.floor((y - minY) / step);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const wx = minX + (x + 0.5) * step;
        const wy = minY + (y + 0.5) * step;
        inside[idx(x, y)] = Math.hypot(wx - game.keepX, wy - game.keepY) <= gate ? 1 : 0;
      }
    }
    for (const slot of game.slots) {
      if (!slot.building) continue;
      const kind = slot.building.type as BuildingType;
      const side = (BUILDING_FOOT_H[kind] ?? 2) * HERO_HEIGHT;
      const x0 = cellX(slot.x - side / 2);
      const x1 = cellX(slot.x + side / 2);
      const y0 = cellY(slot.y - side / 2);
      const y1 = cellY(slot.y + side / 2);
      for (let y = Math.max(0, y0); y <= Math.min(size - 1, y1); y++) {
        for (let x = Math.max(0, x0); x <= Math.min(size - 1, x1); x++) blocked[idx(x, y)] = 1;
      }
    }
    // Erode free space by H: a cell is traversable only if a full hero height
    // around it is free, which is exactly a 2 H-wide corridor.
    const clearance = Math.ceil(HERO_HEIGHT / step);
    const open = new Uint8Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!inside[idx(x, y)] || blocked[idx(x, y)]) continue;
        let ok = true;
        for (let dy = -clearance; dy <= clearance && ok; dy++) {
          for (let dx = -clearance; dx <= clearance; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
            if (blocked[idx(nx, ny)] || !inside[idx(nx, ny)]) {
              ok = false;
              break;
            }
          }
        }
        if (ok) open[idx(x, y)] = 1;
      }
    }

    const startX = cellX(game.keepX);
    const startY = cellY(game.keepY);
    // The keep's own footprint is not a build slot; start from the nearest open
    // cell so the courtyard centre is allowed to be occupied by the Donjon.
    let start = -1;
    for (let r = 0; r < 40 && start < 0; r++) {
      for (let dy = -r; dy <= r && start < 0; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = startX + dx;
          const y = startY + dy;
          if (x >= 0 && y >= 0 && x < size && y < size && open[idx(x, y)]) {
            start = idx(x, y);
            break;
          }
        }
      }
    }
    expect(start, 'le Donjon doit toucher une zone libre').toBeGreaterThanOrEqual(0);
    const seen = new Uint8Array(size * size);
    const queue = [start];
    seen[start] = 1;
    for (let head = 0; head < queue.length; head++) {
      const cell = queue[head];
      const x = cell % size;
      const y = Math.floor(cell / size);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const next = idx(nx, ny);
        if (seen[next] || !open[next]) continue;
        seen[next] = 1;
        queue.push(next);
      }
    }

    const reachable = (wx: number, wy: number, radius = clearance): boolean => {
      const cx = cellX(wx);
      const cy = cellY(wy);
      // Accept any open cell within the target's own access ring: a building
      // occupies its circle's centre, so the corridor reaches its edge.
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const x = cx + dx;
          const y = cy + dy;
          if (x < 0 || y < 0 || x >= size || y >= size) continue;
          if (seen[idx(x, y)]) return true;
        }
      }
      return false;
    };

    const lanes = approachLanes(game.worldSize, game.keepX, game.keepY, 10);
    const gates = gateAngles(lanes);
    for (const angle of gates) {
      // The door itself sits in the wall, where a 2 H eroded corridor cannot
      // reach by construction. Test the inner threshold 2 H before the gate:
      // that is the mouth the hero and the horde actually walk through.
      const x = game.keepX + Math.cos(angle) * (gate - HERO_HEIGHT * 2);
      const y = game.keepY + Math.sin(angle) * (gate - HERO_HEIGHT * 2);
      expect(reachable(x, y), `porte ${Math.round((angle * 180) / Math.PI)}°`).toBe(true);
    }
    for (const slot of game.slots) {
      const ring = Math.ceil((game.slotRadius(slot) + HERO_HEIGHT) / step);
      expect(reachable(slot.x, slot.y, ring), `cercle ${slot.id}`).toBe(true);
    }

    let interior = 0;
    let free = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!inside[idx(x, y)]) continue;
        interior++;
        // The headline is the surface a 2 H body can actually occupy, not the
        // set of cells free of buildings. `open` already carries the erosion.
        if (open[idx(x, y)]) free++;
      }
    }
    const ratio = free / Math.max(1, interior);
    expect(ratio, `surface libre ${(ratio * 100).toFixed(1)} %`).toBeGreaterThanOrEqual(0.45);
  });
});
