import * as THREE from 'three';
import { GeoBuilder, MAT, addFlag, markShadows } from './materials';
import { baileyTowerHeight, baileyWallRadius } from '../../data/bailey';
import { clampRampart, rampartDesign } from '../../data/rampart';
import { WATER_DEEP, WATER_SHALLOW, waterRing, waterSurface } from './water';
import { WALL_PIER_HALF, angleGap, wallGateCut, wallSpans } from '../../data/wall-shape';

/**
 * Outer bailey around the keep. It starts as a wooden palisade at Dungeon 2
 * and becomes a stone fortress with a moat, gatehouses and bastions later.
 * The sweep of the wall follows `baileyWallRadius`, the very outline the
 * collision uses: no gaps at the joints, no wall section floating off the
 * towers.
 */
export type FortState = 'intact' | 'damaged' | 'critical' | 'ruin';

export interface GateTorchSpot {
  x: number;
  z: number;
  ground: number;
}

const TWO_PI = Math.PI * 2;

/** A cross-section point: [outward offset from the wall centreline, height]. */
type ProfilePoint = readonly [number, number];

const wallRadiusAt = (a: number, worldSize: number, lvl: number): number =>
  baileyWallRadius(a, worldSize, lvl);

const gateWidthFor = (gate: number, gates: number[]): number => (gate === gates[0] ? 46 : 38);

/**
 * World positions of the gate torches from Donjon 3 on. They flank each pair
 * of piers on the real wall outline, shared with the warm-light anchors.
 */
export function gateTorchSpots(
  cx: number,
  cz: number,
  worldSize: number,
  level: number,
  gates: number[],
): GateTorchSpot[] {
  const lvl = Math.max(1, Math.min(10, level));
  const stone = level >= 4;
  const out: GateTorchSpot[] = [];
  for (const gate of gates) {
    const r = wallRadiusAt(gate, worldSize, lvl);
    const width = gateWidthFor(gate, gates);
    const reach = r + 5.5;
    const off = Math.asin(Math.min(0.45, (width + 7.8) / reach));
    for (const side of [-1, 1]) {
      const a = gate + side * off;
      out.push({
        x: cx + Math.cos(a) * reach,
        z: cz + Math.sin(a) * reach,
        ground: stone ? 4.1 : 2.8,
      });
    }
  }
  return out;
}

/**
 * Gate torch built from materials the rampart mesh already draws (wood, iron,
 * and the gold of the gate flags): it adds no material batch, so the draw
 * budget stays flat. The warm halo supplies the fire glow around the cone.
 */
function addGateTorch(b: GeoBuilder, x: number, z: number, ground: number): void {
  b.cylinder(1.1, 1.5, 19, MAT.woodDark, [x, ground + 9.5, z], 6);
  b.add(new THREE.TorusGeometry(1.9, 0.35, 4, 9), MAT.ironDark, [x, ground + 15.4, z], [Math.PI / 2, 0, 0]);
  b.cylinder(2.6, 1.7, 3.2, MAT.ironDark, [x, ground + 20.2, z], 8);
  b.cylinder(2.1, 2.3, 2.2, MAT.woodDark, [x, ground + 22.5, z], 7);
  b.add(new THREE.ConeGeometry(2.2, 7.4, 8), MAT.gold, [x, ground + 27, z], [0, 0, 0.08]);
  b.add(new THREE.ConeGeometry(1.25, 5.2, 7), MAT.gold, [x + 0.25, ground + 28.4, z], [0, 0, -0.1]);
}

/**
 * Sweep a cross-section along the bailey outline between two bearings.
 *
 * Each profile edge is its own smooth strip (smooth along the curve, sharp
 * between edges), which gives a continuous wall that hugs the collision
 * polygon instead of a chain of boxes with cracks at every joint.
 */
function addWallRibbon(
  b: GeoBuilder,
  material: THREE.Material,
  cx: number,
  cz: number,
  start: number,
  end: number,
  profile: ProfilePoint[],
  wallRadius: (a: number) => number,
  step = 0.07,
  uvScale = 22,
): void {
  if (profile.length < 2) return;
  const count = Math.max(2, Math.ceil((end - start) / step));
  const outCos: number[] = [];
  const outSin: number[] = [];
  const radii: number[] = [];
  const arc: number[] = [];
  let total = 0;
  let prevX = 0;
  let prevZ = 0;
  for (let i = 0; i <= count; i++) {
    const a = start + ((end - start) * i) / count;
    const r = wallRadius(a);
    const c = Math.cos(a);
    const s = Math.sin(a);
    const px = cx + c * r;
    const pz = cz + s * r;
    if (i > 0) total += Math.hypot(px - prevX, pz - prevZ);
    arc.push(total);
    outCos.push(c);
    outSin.push(s);
    radii.push(r);
    prevX = px;
    prevZ = pz;
  }
  const vCoord: number[] = [0];
  for (let k = 1; k < profile.length; k++) {
    vCoord.push(vCoord[k - 1] + Math.hypot(profile[k][0] - profile[k - 1][0], profile[k][1] - profile[k - 1][1]));
  }
  for (let k = 0; k < profile.length - 1; k++) {
    const d0 = profile[k][0];
    const y0 = profile[k][1];
    const d1 = profile[k + 1][0];
    const y1 = profile[k + 1][1];
    const positions = new Float32Array((count + 1) * 2 * 3);
    const uvs = new Float32Array((count + 1) * 2 * 2);
    const indices: number[] = [];
    for (let i = 0; i <= count; i++) {
      const c = outCos[i];
      const s = outSin[i];
      const r = radii[i];
      const o = i * 6;
      positions[o] = cx + c * (r + d0);
      positions[o + 1] = y0;
      positions[o + 2] = cz + s * (r + d0);
      positions[o + 3] = cx + c * (r + d1);
      positions[o + 4] = y1;
      positions[o + 5] = cz + s * (r + d1);
      const u = arc[i] / uvScale;
      uvs[i * 4] = u;
      uvs[i * 4 + 1] = vCoord[k] / uvScale;
      uvs[i * 4 + 2] = u;
      uvs[i * 4 + 3] = vCoord[k + 1] / uvScale;
      if (i < count) {
        const a0 = i * 2;
        indices.push(a0, a0 + 1, a0 + 2, a0 + 2, a0 + 1, a0 + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    b.add(geo, material);
    geo.dispose();
  }
}

/** Tapered block placed in the wall frame (tangent = local width, radial = depth). */
function addFrustum(
  b: GeoBuilder,
  material: THREE.Material,
  cx: number,
  cz: number,
  angle: number,
  tangentOffset: number,
  radialOffset: number,
  w: number,
  d: number,
  y0: number,
  h: number,
  taper = 0.72,
): void {
  const nx = Math.cos(angle);
  const nz = Math.sin(angle);
  const tx = -Math.sin(angle);
  const tz = Math.cos(angle);
  const ox = cx + nx * radialOffset + tx * tangentOffset;
  const oz = cz + nz * radialOffset + tz * tangentOffset;
  const corners: [number, number][] = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ];
  const base = corners.map(([u, v]) => [ox + tx * u + nx * v, y0, oz + tz * u + nz * v] as const);
  const top = corners.map(
    ([u, v]) => [ox + tx * u * taper + nx * v * taper, y0 + h, oz + tz * u * taper + nz * v * taper] as const,
  );
  const verts: number[] = [];
  const uvs: number[] = [];
  // UVs in wall-frame units: the frustum merges with the textured stone/wood
  // batches, and mergeGeometries drops the whole batch if one primitive has
  // a different attribute set (the old defect that hid every merlon).
  const push = (p: readonly [number, number, number]) => {
    verts.push(p[0], p[1], p[2]);
    uvs.push(((p[0] - ox) * tx + (p[2] - oz) * tz) / 12 + 0.5, (p[1] - y0) / 12);
  };
  const tri = (p: readonly [number, number, number], q: readonly [number, number, number], r: readonly [number, number, number]) => {
    push(p);
    push(q);
    push(r);
  };
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    tri(base[i], base[j], top[j]);
    tri(base[i], top[j], top[i]);
  }
  tri(top[0], top[1], top[2]);
  tri(top[0], top[2], top[3]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  b.add(geo, material);
  geo.dispose();
}

const FRUSTUM_MERLON = 0.68;

export function rampartModel(
  level: number,
  worldSize: number,
  cx: number,
  cz: number,
  gateBearings?: number[],
  state: FortState = 'intact',
  rampartLevel = 1,
): THREE.Group {
  const b = new GeoBuilder();
  const lvl = Math.max(1, Math.min(10, level));
  const woodBase = MAT.wood.clone();
  woodBase.color.setHex(0x9a6238);
  woodBase.roughness = 0.88;
  const capWood = MAT.woodDark.clone();
  capWood.color.setHex(0x603b24);
  const thatchDark = MAT.thatchDark;
  const earthMat = MAT.dirt.clone();
  earthMat.color.setHex(0x5a4934);

  const design = rampartDesign(rampartLevel);
  const rampart = design.level;
  const stone = design.stone;
  const reinforced = design.reinforced;
  const walkway = design.walkway;
  const fortress = design.fortress;
  const wallH = stone ? 45 + Math.min(4, lvl) : 42 + lvl * 0.6;
  const wallD = (stone ? 13 : 7) + design.depthBonus;
  const hw = wallD / 2;

  const stoneBase = MAT.stone.clone();
  stoneBase.color.setHex(0xdfd3bc);
  stoneBase.roughness = 0.9;
  const capBase = MAT.stoneLight.clone();
  capBase.color.setHex(0xefe4ce);
  const material = stone ? stoneBase : woodBase;
  const cap = stone ? capBase : capWood;

  const gates =
    gateBearings && gateBearings.length ? gateBearings : [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
  const gateWidths = gates.map((gate) => gateWidthFor(gate, gates));
  const wallRadius = (a: number): number => wallRadiusAt(a, worldSize, lvl);
  const spans = wallSpans(gates, gateWidths, wallRadius);
  const towerHeights: number[] = [];

  // Enough sections to melt into each other at the joints while keeping the
  // ribbon well inside the triangle budget.
  const RIBBON_STEP = stone ? 0.075 : 0.085;
  const spanArc = (span: { start: number; end: number }): number => {
    const mid = (span.start + span.end) / 2;
    return wallRadius(mid) * (span.end - span.start);
  };

  // ------------------------------------------------------------------
  // Grounding bank: one continuous ribbon under the wall, whatever the
  // material. It also hides the bottom of the logs or the masonry footing.
  // ------------------------------------------------------------------
  const bankOuter = hw + (stone ? 8.6 : 7.6);
  for (const span of spans) {
    addWallRibbon(
      b,
      earthMat,
      cx,
      cz,
      span.start,
      span.end,
      [
        [bankOuter, 0.15],
        [bankOuter - 2.2, stone ? 4.4 : 4.0],
        [hw + 1.4, stone ? 5.4 : 5.0],
        [-hw - 1.4, stone ? 5.4 : 5.0],
        [-bankOuter + 2.2, stone ? 4.4 : 4.0],
        [-bankOuter, 0.15],
      ],
      wallRadius,
      RIBBON_STEP,
      18,
    );
  }

  let segment = 0;
  if (stone) {
    // ------------------------------------------------------------------
    // Stone wall: one continuous wall-walk body, continuous coping and an
    // outer parapet ribbon, with evenly spaced chamfered merlons.
    // ------------------------------------------------------------------
    const top = wallH + 4.1;
    for (const span of spans) {
      addWallRibbon(
        b,
        stoneBase,
        cx,
        cz,
        span.start,
        span.end,
        [
          [hw + 3.3, -1.5],
          [hw + 2.4, 6.0],
          [hw + 0.8, Math.min(wallH - 8.5, wallH * 0.84)],
          [hw, wallH - 1.2],
          [hw - 0.9, wallH],
          [-hw + 3.4, wallH],
          [-hw + 0.2, wallH - 1.4],
          [-hw - 2.0, 6.0],
          [-hw - 3.3, -1.5],
        ],
        wallRadius,
        RIBBON_STEP,
        24,
      );
      // Dark stone plinth on the field side.
      addWallRibbon(
        b,
        MAT.stoneDark,
        cx,
        cz,
        span.start,
        span.end,
        [
          [hw + 4.3, 0.1],
          [hw + 4.2, 4.2],
          [hw + 3.6, 5.2],
          [hw + 2.5, 5.2],
        ],
        wallRadius,
        RIBBON_STEP,
        16,
      );
      // Parapet + coping, a single profiled ribbon: the long chamfered cap
      // catches the light and stops the wall from reading as a flat slab.
      addWallRibbon(
        b,
        capBase,
        cx,
        cz,
        span.start,
        span.end,
        [
          [hw + 0.2, wallH - 0.4],
          [hw + 1.0, wallH + 2.5],
          [hw + 1.65, wallH + 3.3],
          [hw + 0.85, top],
          [hw - 3.6, top],
          [hw - 4.15, wallH + 3.35],
          [hw - 4.15, wallH + 0.05],
        ],
        wallRadius,
        RIBBON_STEP,
        20,
      );
      // Low inner kerb: from the courtyard the wall now shows a carved top
      // edge above the walkway instead of a single flat band.
      const kd = hw - 2.8;
      addWallRibbon(
        b,
        capBase,
        cx,
        cz,
        span.start,
        span.end,
        [
          [-kd + 1.8, wallH - 0.4],
          [-kd + 1.8, wallH + 1.85],
          [-kd + 1.4, wallH + 2.45],
          [-kd - 0.15, wallH + 2.45],
          [-kd - 0.5, wallH + 1.95],
          [-kd - 0.5, wallH - 0.1],
        ],
        wallRadius,
        RIBBON_STEP,
        20,
      );
    }

    for (const span of spans) {
      // Merlons sit on the outer half of the parapet.
      const length = spanArc(span);
      const count = Math.max(2, Math.round(length / 23));
      for (let i = 0; i < count; i++) {
        const a = span.start + ((i + 0.5) / count) * (span.end - span.start);
        const r = wallRadius(a);
        addFrustum(
          b,
          capBase,
          cx + Math.cos(a) * r,
          cz + Math.sin(a) * r,
          a,
          0,
          hw - 1.35,
          Math.min(11, (length / count) * 0.56),
          3.7,
          top - 0.15,
          4.9,
          FRUSTUM_MERLON,
        );
      }
      // Walkway handrail for the crenellated / fortress levels, planted on
      // the inner kerb so it never floats above the wall-walk.
      if (walkway && state !== 'ruin') {
        const railD = -(hw - 3.1);
        addWallRibbon(
          b,
          MAT.woodDark,
          cx,
          cz,
          span.start,
          span.end,
          [
            [railD + 0.5, wallH + 3.9],
            [railD + 0.5, wallH + 5.3],
            [railD - 0.5, wallH + 5.3],
            [railD - 0.5, wallH + 3.9],
            [railD + 0.5, wallH + 3.9],
          ],
          wallRadius,
          RIBBON_STEP,
          18,
        );
        const posts = Math.max(2, Math.round(length / 48));
        for (let i = 0; i < posts; i++) {
          const a = span.start + ((i + 0.5) / posts) * (span.end - span.start);
          const r = wallRadius(a) + railD;
          b.cylinder(0.85, 1.1, 4.0, MAT.woodDark, [cx + Math.cos(a) * r, wallH + 4.45, cz + Math.sin(a) * r], 5);
        }
      }
      // Fortress: stone corbels carry the parapet overhang.
      if (fortress && state !== 'ruin') {
        const braces = Math.max(2, Math.round(length / 58));
        for (let i = 0; i < braces; i++) {
          const a = span.start + ((i + 0.5) / braces) * (span.end - span.start);
          const r = wallRadius(a);
          addFrustum(
            b,
            MAT.stoneDark,
            cx + Math.cos(a) * r,
            cz + Math.sin(a) * r,
            a,
            0,
            hw + 2.3,
            4.6,
            4.8,
            wallH - 6.4,
            4.8,
            0.52,
          );
        }
      }
    }
    segment = spans.length;
  } else {
    // ------------------------------------------------------------------
    // Wooden palisade: touching round logs swept along the real outline,
    // pointed caps, continuous rails and heavier principal posts.
    // ------------------------------------------------------------------
    if (reinforced) {
      // Stone footing ring under the logs.
      for (const span of spans) {
        addWallRibbon(
          b,
          MAT.stoneDark,
          cx,
          cz,
          span.start,
          span.end,
          [
            [hw + 8.2, 0.2],
            [hw + 7.4, 5.8],
            [hw + 5.8, 6.9],
            [-hw - 5.8, 6.9],
            [-hw - 7.4, 5.8],
            [-hw - 8.2, 0.2],
          ],
          wallRadius,
          RIBBON_STEP,
          18,
        );
      }
    }
    const heights = [-0.6, 0.9, -1.4, 0.3, 1.5, -0.9, 0.6, -1.1];
    const leanA = [0.018, -0.014, 0.022, -0.02, 0.01, -0.016, 0.02, 0];
    for (const span of spans) {
      const length = spanArc(span);
      // Bottom radius 7.2: logs overlap slightly so no daylight shows through.
      const count = Math.max(2, Math.round(length / 12.2));
      for (let i = 0; i < count; i++) {
        const a = span.start + ((i + 0.5) / count) * (span.end - span.start);
        const r = wallRadius(a) + ((i % 3) - 1) * 0.45;
        const x = cx + Math.cos(a) * r;
        const z = cz + Math.sin(a) * r;
        const h = wallH + heights[(i + Math.floor(span.start * 7)) % heights.length];
        b.add(
          new THREE.CylinderGeometry(5.7, 7.25, h + 1.6, 6, 1, true),
          woodBase,
          [x, (h + 1.6) / 2 - 1.2, z],
          [leanA[i % 8], a, leanA[(i + 3) % 8]],
        );
        if (i % 6 === 2) {
          // Principal post with a pointed cap reads taller and stronger.
          b.add(new THREE.CylinderGeometry(7.1, 8.4, h + 8.2, 6, 1, true), woodBase, [x, (h + 8.2) / 2 - 1.2, z]);
          b.add(
            new THREE.ConeGeometry(7.6, 6.8, 6, 1, true),
            capWood,
            [x, h + 7.6 + 1.6, z],
            [0, i * 1.3, 0],
          );
        } else {
          b.add(
            new THREE.ConeGeometry(6.2, 6.4, 6, 1, true),
            capWood,
            [x, h + 1.9, z],
            [0, i * 0.9, 0],
          );
        }
      }
      // Continuous rails: both faces at courtyard and field side.
      const railLevels = reinforced ? [0.34, 0.64, 0.88] : [0.36, 0.7];
      for (const level of railLevels) {
        const y = wallH * level;
        const d = 7.3 + (reinforced ? 0.2 : 0);
        for (const side of [1, -1]) {
          const d0 = d * side;
          addWallRibbon(
            b,
            capWood,
            cx,
            cz,
            span.start,
            span.end,
            [
              [d0 + 0.85, y - 1.5],
              [d0 + 0.85, y + 1.5],
              [d0 - 0.85, y + 1.5],
              [d0 - 0.85, y - 1.5],
              [d0 + 0.85, y - 1.5],
            ],
            wallRadius,
            RIBBON_STEP,
            16,
          );
        }
      }
      segment += count;
    }
  }

  // Banners hanging on the inner face add colour and scale to the long wall.
  for (let s = 0; s < spans.length; s++) {
    const span = spans[s];
    if (gateBearings && gateBearings.length === 0) continue;
    const length = spanArc(span);
    const banners = Math.max(1, Math.floor(length / 560));
    for (let i = 0; i < banners; i++) {
      if (state === 'ruin') continue;
      if (state === 'critical' && (i + s) % 2 === 1) continue;
      const a = span.start + ((i + 0.5) / banners) * (span.end - span.start);
      const r = wallRadius(a) - (stone ? hw - 0.4 : 6.9);
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      const cloth = (i + s) % 2 ? MAT.clothBlue : MAT.clothRed;
      b.box(7.5, wallH * 0.25, 0.7, cloth, [x, wallH * 0.66, z], [0, -a - Math.PI / 2, 0]);
      b.cylinder(0.45, 0.55, wallH * 0.4, MAT.woodDark, [x + Math.cos(a) * 0.5, wallH * 0.58, z + Math.sin(a) * 0.5], 5);
    }
  }

  // ------------------------------------------------------------------
  // Watchtowers on the outline: octagon corners plus a few mid-span towers.
  // Every one is anchored on `baileyWallRadius`, clear of the gates.
  // ------------------------------------------------------------------
  const bastionA = Math.PI * 1.18;
  const gateCuts = gates.map((gate, i) => ({
    a: gate,
    cut: wallGateCut(gate, gateWidths[i], wallRadius(gate)),
  }));
  const clearOfGates = (a: number): boolean =>
    gateCuts.every((g) => angleGap(a, g.a) > g.cut + 0.105);
  const clearOfBastion = (a: number): boolean =>
    angleGap(a, bastionA) * wallRadius(a) > (stone ? 56 : 50);
  const candidates: { a: number; corner: boolean }[] = [];
  for (let k = 0; k < 8; k++) {
    const a = ((k * Math.PI) / 4) % TWO_PI;
    if (clearOfGates(a) && clearOfBastion(a)) candidates.push({ a, corner: true });
  }
  for (const span of spans) {
    const count = Math.max(1, Math.round(spanArc(span) / 390));
    for (let i = 0; i < count; i++) {
      const a = span.start + ((i + 0.5) / count) * (span.end - span.start);
      if (clearOfGates(a) && clearOfBastion(a)) candidates.push({ a, corner: false });
    }
  }
  const placedTowers: { a: number; corner: boolean }[] = [];
  for (const cand of candidates) {
    const r = wallRadius(cand.a);
    const tooClose = placedTowers.some(
      (p) => angleGap(cand.a, p.a) * r < (stone ? 86 : 74),
    );
    if (tooClose) continue;
    placedTowers.push(cand);
  }
  const liveTowers =
    state === 'ruin'
      ? []
      : state === 'critical'
        ? placedTowers.filter((_, i) => i % 2 === 0)
        : placedTowers;

  const addTower = (a: number, corner: boolean): void => {
    const r = wallRadius(a);
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    towerHeights.push(baileyTowerHeight(lvl, 0));
    if (!stone) {
      const R = (corner ? 10.2 : 11.0) + (rampart - 1) * 0.6;
      const shaftTop = wallH + 3.6;
      b.add(new THREE.CylinderGeometry(R * 0.82, R * 1.1, 9.5, 9, 1, true), capWood, [x, 4.25, z]);
      b.add(
        new THREE.CylinderGeometry(R * 0.82, R * 0.96, shaftTop - 7.5, 9, 1, true),
        material,
        [x, 7.5 + (shaftTop - 7.5) / 2, z],
      );
      b.add(new THREE.CylinderGeometry(R * 1.16, R * 0.86, 2.8, 9, 1, false), capWood, [x, shaftTop + 1.4, z]);
      for (let k = 0; k < 7; k++) {
        const ka = (k / 7) * TWO_PI + a;
        b.cylinder(1.7, 2.1, 6.0, capWood, [x + Math.cos(ka) * R * 1.06, shaftTop + 5.0, z + Math.sin(ka) * R * 1.06], 5);
      }
      b.cone(R * 1.28, 10.2, thatchDark, [x, shaftTop + 2.0 + 5.1, z], 9);
      b.cylinder(0.55, 0.85, 2.8, MAT.ironDark, [x, shaftTop + 13.0, z], 5);
    } else {
      const R = (corner ? 10.4 : 11.3) + (rampart - 1) * 0.45;
      const shaftTop = wallH + 4.0;
      const baseH = 9.0;
      b.add(new THREE.CylinderGeometry(R * 0.95, R * 1.28, baseH, 10, 1, true), MAT.stoneDark, [x, baseH / 2, z]);
      b.add(
        new THREE.CylinderGeometry(R * 0.86, R * 0.96, shaftTop - baseH + 0.2, 10, 1, true),
        material,
        [x, baseH + (shaftTop - baseH) / 2, z],
      );
      b.add(new THREE.CylinderGeometry(R * 0.94, R * 0.94, 1.6, 10, 1, false), cap, [x, wallH * 0.6, z]);
      b.add(new THREE.CylinderGeometry(R * 1.18, R * 0.86, 3.4, 10, 1, false), cap, [x, shaftTop + 1.7, z]);
      for (let k = 0; k < 10; k++) {
        const ka = (k / 10) * TWO_PI;
        addFrustum(b, cap, x, z, ka, 0, R * 1.07, 4.2, 2.6, shaftTop + 3.35, 5.0, FRUSTUM_MERLON);
      }
      // Two dark arrow loops facing outwards and inwards.
      for (const dir of [0, Math.PI]) {
        const fa = a + dir;
        b.box(
          1.7,
          4.8,
          1.1,
          MAT.stoneDark,
          [x + Math.cos(fa) * R * 0.9, wallH * 0.62, z + Math.sin(fa) * R * 0.9],
          [0, -fa - Math.PI / 2, 0],
        );
      }
      if (walkway) {
        const roofMat = fortress ? MAT.ironDark : MAT.tile;
        b.cone(R * 0.98, 6.8, roofMat, [x, shaftTop + 3.9 + 3.4, z], 10);
        b.cylinder(0.5, 0.85, 1.8, MAT.gold, [x, shaftTop + 11.3, z], 5);
      }
    }
  };
  for (const spot of liveTowers) addTower(spot.a, spot.corner);

  // ------------------------------------------------------------------
  // Gates: round piers at the exact doorway edges, an arched stone lintel
  // (or tied log lintel with a thatch roof), raised portcullis and banners.
  // ------------------------------------------------------------------
  const pierR = WALL_PIER_HALF;
  for (const gate of gates) {
    const gateR = wallRadius(gate);
    const gx = cx + Math.cos(gate) * gateR;
    const gz = cz + Math.sin(gate) * gateR;
    const nx = Math.cos(gate);
    const nz = Math.sin(gate);
    const tx = Math.cos(gate + Math.PI / 2);
    const tz = Math.sin(gate + Math.PI / 2);
    const gateWidth = gateWidthFor(gate, gates);
    const gateH = state === 'ruin' ? Math.min(20, wallH * 0.42) : Math.min(42, wallH - 2);

    for (const side of [-1, 1]) {
      const x = gx + tx * side * gateWidth;
      const z = gz + tz * side * gateWidth;
      // Dressed stone footing grounds every pier, wood or stone.
      b.cylinder(8.1, 8.9, stone ? 6 : 4.6, MAT.stoneDark, [x, stone ? 3 : 2.3, z], 10);
      if (!stone) {
        const postH = gateH + 1.2;
        b.cylinder(5.7, 6.55, postH, material, [x, 3 + postH / 2, z], 10);
        for (const yy of [gateH * 0.38, gateH * 0.74]) {
          b.cylinder(6.85, 6.85, 1.3, capWood, [x, yy, z], 10);
        }
        b.cylinder(7.5, 6.1, 1.9, capWood, [x, gateH + 4.85, z], 10);
        b.cone(8.1, 7.4, thatchDark, [x, gateH + 9.5, z], 9);
        b.cylinder(0.55, 0.8, 3.0, MAT.ironDark, [x, gateH + 14.5, z], 5);
      } else {
        const shaftH = gateH + 0.2;
        b.cylinder(6.0, 6.65, shaftH, material, [x, 5 + shaftH / 2, z], 10);
        b.cylinder(7.45, 6.7, 2.1, cap, [x, gateH + 6.3, z], 10);
        // Slit window on the outer face of the pier.
        b.box(1.4, 4.6, 1.0, MAT.stoneDark, [x + nx * (pierR - 0.6), gateH * 0.66, z + nz * (pierR - 0.6)], [0, -gate - Math.PI / 2, 0]);
        if (walkway) {
          b.cone(7.3, 6.2, fortress ? MAT.ironDark : MAT.tile, [x, gateH + 10.45, z], 9);
          b.cylinder(0.45, 0.75, 2.2, MAT.gold, [x, gateH + 14.65, z], 5);
        } else {
          // Crenellated ring on the round cap (chamfered merlons, not slabs).
          for (let k = 0; k < 6; k++) {
            const ka = (k / 6) * TWO_PI;
            addFrustum(b, cap, x, z, ka, 0, 5.5, 3.2, 2.2, gateH + 7.25, 3.9, FRUSTUM_MERLON);
          }
        }
      }
    }

    if (state !== 'ruin') {
      const halfW = gateWidth + 5.8;
      if (stone) {
        const archBottom = gateH + 2.2;
        const archTop = gateH + 12.8;
        const inner = gateWidth - 2;
        const rise = 7.0;
        const shape = new THREE.Shape();
        shape.moveTo(-halfW, archTop);
        shape.lineTo(-halfW, archBottom);
        for (let i = 0; i <= 10; i++) {
          const x = -inner + (2 * inner * i) / 10;
          shape.lineTo(x, archBottom + rise * (1 - (x / inner) * (x / inner)));
        }
        shape.lineTo(halfW, archBottom);
        shape.lineTo(halfW, archTop);
        shape.closePath();
        const depth = 15.5;
        const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1 });
        geo.translate(0, 0, -depth / 2);
        b.add(geo, material, [gx, 0, gz], [0, -gate - Math.PI / 2, 0]);
        geo.dispose();
        // Tapered coping across the gatehouse.
        addFrustum(b, cap, gx, gz, gate, 0, 0, 2 * halfW + 1.2, depth + 2.2, archTop, 2.2, 0.93);
        const parapetBase = archTop + 2.15;
        const merlonCount = gate === gates[0] ? 6 : 5;
        for (const side of [-1, 1]) {
          const rad = side * (depth / 2 - 1.3);
          addFrustum(b, cap, gx, gz, gate, 0, rad, 2 * halfW + 0.4, 2.5, parapetBase, 3.0, 0.94);
          for (let i = 0; i < merlonCount; i++) {
            const along = -halfW + ((i + 0.5) / merlonCount) * 2 * halfW;
            addFrustum(
              b,
              cap,
              gx,
              gz,
              gate,
              along,
              rad,
              ((2 * halfW) / merlonCount) * 0.56,
              2.2,
              parapetBase + 2.95,
              4.1,
              FRUSTUM_MERLON,
            );
          }
        }
      } else {
        const bottom = gateH + 2.5;
        const r1 = 4.4;
        const r2 = 3.0;
        const y1 = bottom + r1;
        const y2 = y1 + r1 + r2 + 0.6;
        const len = 2 * gateWidth + 17;
        const log1 = new THREE.CylinderGeometry(r1, r1, len, 9).rotateZ(Math.PI / 2).rotateY(-gate - Math.PI / 2);
        b.add(log1, material, [gx, y1, gz]);
        log1.dispose();
        const log2 = new THREE.CylinderGeometry(r2, r2, len - 3, 8).rotateZ(Math.PI / 2).rotateY(-gate - Math.PI / 2);
        b.add(log2, capWood, [gx, y2, gz]);
        log2.dispose();
        const roofBase = y2 + r2 - 0.6;
        b.gable(16, 4.9, len + 2, thatchDark, [gx, roofBase, gz], -gate);
        const ridge = new THREE.CylinderGeometry(1.6, 1.6, len + 4, 7).rotateZ(Math.PI / 2).rotateY(-gate - Math.PI / 2);
        b.add(ridge, capWood, [gx, roofBase + 4.9, gz]);
        ridge.dispose();
      }
      // Raised portcullis parked under the arch, well above the hero's head.
      const barBottom = gateH + 2.7;
      const bars = 5;
      for (let i = 0; i < bars; i++) {
        const off = (i / (bars - 1) - 0.5) * (2 * gateWidth - 16);
        b.box(1.5, 10.2, 1.6, MAT.ironDark, [gx + tx * off, barBottom + 5.1, gz + tz * off], [0, -gate - Math.PI / 2, 0]);
      }
      for (const yy of [barBottom + 1.8, barBottom + 8.4]) {
        b.box(2 * gateWidth - 15, 1.4, 1.8, MAT.ironDark, [gx, yy, gz], [0, -gate - Math.PI / 2, 0]);
      }
    }

    if (lvl >= 3 && state !== 'ruin') {
      const cloth = gate === gates[0] ? MAT.clothRed : MAT.clothBlue;
      const flagPiers = gate === gates[0] ? [-1, 1] : [1];
      for (const side of flagPiers) {
        const x = gx + tx * side * gateWidth;
        const z = gz + tz * side * gateWidth;
        const y0 = stone
          ? gateH + (walkway ? 7.6 : 7.5)
          : gateH + 5.9;
        const poleH = lvl >= 6 ? 10 : 8.5;
        b.cylinder(0.55, 0.8, poleH, MAT.woodDark, [x, y0 + poleH / 2, z], 5);
        b.box(10.5, 6.2, 0.7, cloth, [x + tx * side * 5.6, y0 + poleH - 4.4, z + tz * side * 5.6], [0, -gate - Math.PI / 2, 0]);
        b.cone(1.2, 2.0, MAT.gold, [x, y0 + poleH + 0.8, z], 5);
      }
    }
  }

  // ------------------------------------------------------------------
  // Oversized north-west bastion: anchored on the outline, overlapping the
  // wall so the two volumes read as one fortress.
  // ------------------------------------------------------------------
  {
    const br = wallRadius(bastionA);
    const bx = cx + Math.cos(bastionA) * br;
    const bz = cz + Math.sin(bastionA) * br;
    const bastionR = 16.4 + (rampart - 1) * 0.55;
    const bastionH = wallH + 4.6 - (state === 'ruin' ? 22 : state === 'critical' ? 2 : 0);
    b.add(new THREE.CylinderGeometry(bastionR * 0.88, bastionR * 1.16, 9.5, 12, 1, true), MAT.stoneDark, [bx, 4.75, bz]);
    b.add(new THREE.CylinderGeometry(bastionR * 0.82, bastionR * 0.94, bastionH - 9, 12, 1, true), material, [bx, 9 + (bastionH - 9) / 2, bz]);
    b.add(new THREE.CylinderGeometry(bastionR * 0.9, bastionR * 0.9, 1.7, 12, 1, false), cap, [bx, wallH * 0.55, bz]);
    if (state !== 'ruin') {
      b.add(new THREE.CylinderGeometry(bastionR * 1.1, bastionR * 0.82, 3.2, 12, 1, false), cap, [bx, bastionH + 1.6, bz]);
      for (let k = 0; k < 12; k++) {
        const ka = (k / 12) * TWO_PI;
        addFrustum(b, cap, bx, bz, ka, 0, bastionR * 0.98, 4.0, 2.6, bastionH + 3.15, 4.6, FRUSTUM_MERLON);
      }
      if (walkway) {
        const roofMat = fortress ? MAT.ironDark : MAT.tile;
        b.cone(bastionR * 0.86, 5.6, roofMat, [bx, bastionH + 8.6, bz], 12);
        b.cylinder(0.6, 1.0, 1.8, MAT.gold, [bx, bastionH + 12.2, bz], 6);
      }
    }
  }

  // Torches flank every gate from Donjon 3; on both stone and moat levels.
  if (lvl >= 3) {
    for (const spot of gateTorchSpots(cx, cz, worldSize, lvl, gates)) {
      addGateTorch(b, spot.x, spot.z, spot.ground);
    }
  }

  if (lvl >= 5) {
    // Moat follows the outline with a wider inner margin: the wall base,
    // its batter and its earth bank stay clear of the water. Dry causeways
    // are kept at every gate.
    const outline = (a: number): number => wallRadius(a);
    const wobble = (a: number): number => Math.sin(a * 7 + 0.9) * 2.6 + Math.sin(a * 13 - 1.4) * 1.2;
    const dryGap = (gate: number, i: number): number =>
      Math.asin(Math.min(0.42, (gateWidths[i] + 8) / Math.max(1, outline(gate))));
    const dryAt = (a: number): boolean =>
      gates.some((gate, i) => angleGap(a, gate) < dryGap(gate, i));
    const bankMat = MAT.dirt.clone();
    bankMat.color.setHex(0xffffff);
    bankMat.vertexColors = true;
    const bank = new THREE.Mesh(
      waterRing(cx, cz, (a) => outline(a) + 12, (a) => outline(a) + 82 + wobble(a), {
        y: 0.18,
        deep: 0x6a5b41,
        shallow: 0x6a5b41,
        segments: 192,
        rings: 2,
      }),
      bankMat,
    );
    bank.receiveShadow = true;
    const moat = new THREE.Mesh(
      waterRing(cx, cz, (a) => outline(a) + 28 + wobble(a), (a) => outline(a) + 68 + wobble(a), {
        y: 0.7,
        deep: WATER_DEEP,
        shallow: WATER_SHALLOW,
        segments: 192,
        rings: 6,
        skip: dryAt,
      }),
      waterSurface(),
    );
    moat.receiveShadow = true;
    const group = b.build();
    markShadows(group);
    group.add(bank);
    group.add(moat);
    group.userData.towerHeights = towerHeights;
    group.userData.rampart = rampart;
    return group;
  }

  void segment;
  const group = b.build();
  markShadows(group);
  group.userData.towerHeights = towerHeights;
  group.userData.rampart = rampart;
  return group;
}

/**
 * The rampart yard: a builder's camp set against the wall.
 *
 * It is the visible place where the city barriers are improved, so the model
 * shows the material of the current level: logs, dressed stone blocks, a
 * scaffold, a ladder and a sample of the wall being built. Its own height
 * stays around 1.6 H, well under the wall towers it serves.
 */
export function rampartYardModel(level: number): THREE.Group {
  const lv = clampRampart(level);
  const b = new GeoBuilder();
  // Gravel pad, so the yard reads as a work site on the grass. The whole site
  // stays inside 2.2 H of footprint: it must not outgrow the keep it serves.
  b.cylinder(34, 38, 2.4, MAT.dirt, [0, 1.2, 0], 12);
  b.cylinder(31, 34, 1, MAT.stoneDark, [0, 2.5, 0], 12);
  // Four scaffold posts with cross braces and a plank deck.
  for (const [x, z] of [
    [-23, -20],
    [23, -20],
    [-23, 20],
    [23, 20],
  ] as const) {
    b.box(4.6, 34, 4.6, MAT.woodDark, [x, 19, z]);
    b.box(3, 26, 3, MAT.wood, [x, 17, z], [0, 0.3, 0.3]);
  }
  b.box(52, 3.2, 7, MAT.wood, [0, 34, -20]);
  b.box(52, 3.2, 7, MAT.wood, [0, 34, 20]);
  b.box(7, 3.2, 44, MAT.wood, [-23, 34, 0]);
  b.box(7, 3.2, 44, MAT.wood, [23, 34, 0]);
  // Ladder up the north side.
  for (const x of [-4, 4]) b.box(2.2, 32, 2.2, MAT.wood, [x, 17, -23], [0.18, 0, 0]);
  for (let i = 0; i < 8; i++) b.box(11, 1.5, 1.5, MAT.wood, [0, 5 + i * 3.8, -23 - i * 0.45], [0.18, 0, 0]);
  // Material pile: stacked logs for the wooden levels, cut stone afterwards.
  if (lv >= 3) {
    for (let i = 0; i < 6; i++) {
      const x = -12 + (i % 3) * 10;
      const z = 4 + Math.floor(i / 3) * 9;
      b.box(10, 6, 8, MAT.stone, [x + 22, 6 + Math.floor(i / 3) * 5, z - 16], [0, 0.1 * i, 0]);
    }
    b.box(15, 5, 10, MAT.stoneLight, [-13, 6, 13]);
  } else {
    for (let i = 0; i < 9; i++) {
      const row = Math.floor(i / 3);
      b.cylinder(2.4, 2.6, 22, MAT.wood, [-14 + (i % 3) * 8, 4 + row * 4.4, 13], 7);
    }
  }
  // A sample of the current wall: palisade stub, or masonry with a merlon.
  if (lv >= 3) {
    b.box(24, 18 + lv * 2, 9, MAT.stone, [14, 13 + lv, -2], [0, 0.2, 0]);
    b.box(26, 2.6, 12, MAT.stoneLight, [14, 23 + lv * 2, -2], [0, 0.2, 0]);
    for (const x of [-8, 0, 8]) b.box(5, 5, 8, MAT.stoneLight, [14 + x, 26 + lv * 2.4, -2], [0, 0.2, 0]);
  } else {
    for (let i = 0; i < 4; i++) b.cylinder(2.6, 3.2, 18 + lv * 3, MAT.wood, [5 + i * 6, (18 + lv * 3) / 2, -4], 7);
    b.box(27, 2.6, 2.6, MAT.woodDark, [12, 11 + lv * 2.4, -4], [0, 0.2, 0]);
  }
  // A cart wheel and a barrel give the camp a human scale.
  b.cylinder(7, 7, 2.4, MAT.woodDark, [28, 9, 14], 12);
  b.cylinder(7, 7, 2.4, MAT.wood, [28, 9, 17], 12);
  b.cylinder(4.4, 4, 10, MAT.woodDark, [-30, 7, 14], 8);
  addFlag(b, -27, -23, 44, lv >= 3 ? MAT.clothBlue : MAT.clothRed);
  const group = b.build();
  markShadows(group);
  group.userData.rampartLevel = lv;
  return group;
}
