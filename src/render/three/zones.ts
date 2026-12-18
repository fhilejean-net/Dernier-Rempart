import * as THREE from 'three';
import { PIT_GATE_HALF, PIT_PORTAL_HALF, pitTrapSpots } from '../../data/pit';
import { TRAINING_STATIONS } from '../../data/training-circuit';
import { trainingHallHalf } from '../../data/training-hall';
import { HERO_HEIGHT } from '../../data/balance';
import { GeoBuilder, MAT } from './materials';

/**
 * E6/E7 — the two off-castle zones, reworked around their new games.
 *
 * - Training ground: Circuit des Trois Maîtres. A readable yard with a stone
 *   hall, a three-lane oval track and three coloured workshop pads (Force,
 *   Endurance, Vitesse) that match `TRAINING_STATIONS`.
 * - Enemy pit: Fosse des Dalles. A warm sand arena with a continuous log
 *   palisade, timber-and-thatch gatehouse, loges and three ember tiles set
 *   into the sand at `pitTrapSpots()`.
 *
 * Static geometry is merged per material so each zone stays near ten draw
 * calls; the few moving pieces (dummy, winch, gate wheel) are exposed in
 * `animated` with `userData.spin` (rad/s around Y).
 */
export interface ZoneArt {
  group: THREE.Group;
  animated: THREE.Object3D[];
}

const H = HERO_HEIGHT;

export interface ZoneTorchSpot {
  x: number;
  z: number;
  y: number;
}

/** Local torch positions of the training ground (planted from level 4). Shared with the halo anchors. */
export function trainingTorchSpots(): ZoneTorchSpot[] {
  return [
    { x: -3.25 * H, z: 1.55 * H, y: 26 },
    { x: 3.25 * H, z: 1.55 * H, y: 26 },
  ];
}

/** Local torch positions flanking the pit gate. Shared with the halo anchors. */
export function pitTorchSpots(): ZoneTorchSpot[] {
  const rz = 3.4 * H;
  return [
    { x: -38, z: rz + 4, y: 26 },
    { x: 38, z: rz + 4, y: 26 },
  ];
}

/** Local torch: two materials only, so the zone stays inside its draw budget. */
function torch(b: GeoBuilder, x: number, z: number, ground = 0): void {
  b.cylinder(1.1, 1.5, 18, MAT.woodDark, [x, ground + 9, z], 6);
  b.cylinder(2.4, 1.6, 2.8, MAT.ironDark, [x, ground + 19.2, z], 8);
  b.add(new THREE.TorusGeometry(2.5, 0.35, 4, 9), MAT.ironDark, [x, ground + 20.6, z], [Math.PI / 2, 0, 0]);
  b.add(new THREE.ConeGeometry(2.1, 6.8, 8), MAT.fire, [x, ground + 25, z], [0, 0, 0.08]);
  b.add(new THREE.ConeGeometry(1.0, 4.2, 6), MAT.fire, [x + 0.3, ground + 26.4, z], [0, 0, -0.12]);
}

/** Banner without gold finial: keeps the zone palette compact. */
function banner(b: GeoBuilder, x: number, z: number, h: number, cloth: THREE.Material = MAT.clothRed, rot = 0): void {
  b.cylinder(0.7, 1, h, MAT.woodDark, [x, h / 2, z], 6);
  const dx = Math.cos(rot) * 8.5;
  const dz = Math.sin(rot) * 8.5;
  b.box(17, 10, 0.8, cloth, [x + dx, h - 7, z + dz], [0, -rot, 0]);
  b.box(3, 3, 1.2, MAT.ironDark, [x, h + 1, z]);
}

/** Flat disc lying on the ground, scaled to an ellipse. */
function groundDisc(b: GeoBuilder, rx: number, rz: number, material: THREE.Material, y = 0.06, x = 0, z = 0): void {
  const geometry = new THREE.CircleGeometry(1, 48);
  b.add(geometry, material, [x, y, z], [-Math.PI / 2, 0, 0], [rx, rz, 1]);
}

function groundRing(b: GeoBuilder, inner: number, outer: number, rx: number, rz: number, material: THREE.Material, y = 0.09, x = 0, z = 0): void {
  b.add(new THREE.RingGeometry(inner, outer, 54), material, [x, y, z], [-Math.PI / 2, 0, 0], [rx, rz, 1]);
}

/** Perimeter of an ellipse, used to space touching palisade logs. */
function ellipsePerimeter(rx: number, rz: number): number {
  return Math.PI * (3 * (rx + rz) - Math.sqrt((3 * rx + rz) * (rx + 3 * rz)));
}

/**
 * Palisade of touching round logs with pointed caps, following an ellipse and
 * leaving a gate gap on +Z. A continuous curb of stone grounds it, two rails
 * tie the inner side, and `returns` joins the last logs to the gatehouse or to
 * the hall walls so no fence stops in mid-air.
 */
function palisade(
  b: GeoBuilder,
  rx: number,
  rz: number,
  gapHalf: number,
  height: number,
  material: THREE.Material = MAT.woodDark,
  returns?: { x: number; z: number }[],
  skip?: (x: number, z: number) => boolean,
  postR = 3.0,
): void {
  // Touching logs: spacing ~ 1.85 × radius along the curve.
  const count = Math.max(24, Math.round(ellipsePerimeter(rx, rz) / (postR * 1.86)));
  const step = (Math.PI * 2) / count;
  const posts: ({ x: number; z: number; a: number } | null)[] = [];
  // Stone curb under the fence, flat on the ground.
  b.add(new THREE.RingGeometry(0.955, 1.03, 72), MAT.stoneDark, [0, 0.11, 0], [-Math.PI / 2, 0, 0], [rx, rz, 1]);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    // +Z is the gate: leave a readable opening there.
    const toGate = Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2));
    if (Math.abs(toGate) < gapHalf) {
      posts.push(null);
      continue;
    }
    const x = Math.cos(a) * rx;
    const z = Math.sin(a) * rz;
    if (skip?.(x, z)) {
      posts.push(null);
      continue;
    }
    const lean = Math.sin(a * 3.1 + i) * 0.035;
    const h = height * (0.9 + (i % 3) * 0.055);
    const r = postR * (0.94 + (i % 4) * 0.025);
    // Round log body (open ended: the base is buried and the tip hides the top).
    b.add(
      new THREE.CylinderGeometry(r * 0.82, r, h, 6, 1, true),
      material,
      [x, h / 2 - 1, z],
      [lean, a * 0.3, -lean * 0.6],
    );
    // Pointed cap, a real cone instead of a block.
    b.add(
      new THREE.ConeGeometry(r * 0.95, r * 2.2, 6, 1, true),
      material,
      [x, h - 1 + r * 0.95, z],
      [lean, a, -lean * 0.6],
    );
    posts.push({ x, z, a });
  }
  // Two rails between neighbouring logs, slightly inside the fence.
  for (let i = 0; i < count; i++) {
    const p = posts[i];
    const q = posts[(i + 1) % count];
    if (!p || !q) continue;
    let span = q.a - p.a;
    if (span < 0) span += Math.PI * 2;
    if (span > step * 1.5) continue;
    const dx = q.x - p.x;
    const dz = q.z - p.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) continue;
    const angle = Math.atan2(-dz, dx);
    for (const ratio of [0.34, 0.68]) {
      b.box(len + 1.4, 1.5, 2.4, material, [(p.x + q.x) / 2, height * ratio, (p.z + q.z) / 2], [0, angle, 0]);
    }
  }
  if (returns) {
    for (const target of returns) {
      let best: { x: number; z: number; a: number } | null = null;
      let bestD = Infinity;
      for (const post of posts) {
        if (!post) continue;
        const d = Math.hypot(post.x - target.x, post.z - target.z);
        if (d < bestD) {
          bestD = d;
          best = post;
        }
      }
      if (!best || bestD > 150) continue;
      const dx = target.x - best.x;
      const dz = target.z - best.z;
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(-dz, dx);
      for (const ratio of [0.34, 0.68]) {
        b.box(len + 1.6, 1.5, 2.4, material, [(best.x + target.x) / 2, height * ratio, (best.z + target.z) / 2], [0, angle, 0]);
      }
    }
  }
}

/** Thick corner pylon with a pointed cap; 4–6 per palisade give it rhythm. */
function pylon(b: GeoBuilder, x: number, z: number, height = 44, r = 4.6, cloth?: THREE.Material): void {
  b.add(new THREE.CylinderGeometry(r * 0.78, r, height, 6, 1, true), MAT.woodDark, [x, height / 2 - 1, z]);
  b.add(new THREE.ConeGeometry(r * 0.95, r * 2.4, 6, 1, true), MAT.woodDark, [x, height - 1 + r * 1.2, z]);
  b.cylinder(r * 1.02, r * 1.02, 2.2, MAT.stoneDark, [x, 1.6, z], 6);
  if (cloth) {
    b.cylinder(0.6, 0.9, height * 0.34, MAT.woodDark, [x, height + r * 2.1, z], 5);
    b.box(8, 5.4, 0.7, cloth, [x + 4, height + r * 2.1 + 8, z], [0, 0.2, 0]);
  }
}

/** Training dummy: post, cross arms, straw head. */
function dummy(): THREE.Group {
  const b = new GeoBuilder();
  b.cylinder(2.1, 2.6, 26, MAT.woodDark, [0, 13, 0], 6);
  b.box(26, 2.2, 2.2, MAT.woodDark, [0, 20, 0]);
  b.box(9, 11, 8, MAT.woodDark, [0, 25, 0]);
  b.add(new THREE.TorusGeometry(3.2, 0.6, 4, 8), MAT.woodDark, [0, 17.5, 0], [Math.PI / 2, 0, 0]);
  const group = b.build();
  group.userData.spin = 0.9;
  return group;
}

/** Weapon rack: two uprights and a rack of shafts. */
function weaponRack(b: GeoBuilder, x: number, z: number, rot = 0): void {
  b.box(2, 22, 2, MAT.woodDark, [x - 8, 11, z], [0, rot, 0]);
  b.box(2, 22, 2, MAT.woodDark, [x + 8, 11, z], [0, rot, 0]);
  b.box(20, 1.8, 2, MAT.woodDark, [x, 18, z], [0, rot, 0]);
  for (let i = -3; i <= 3; i++) {
    b.box(0.7, 24, 0.7, MAT.ironDark, [x + i * 2.4, 12, z], [0.06, rot, 0.08]);
    b.add(new THREE.ConeGeometry(1.4, 3, 4), MAT.ironDark, [x + i * 2.4, 25, z]);
  }
}

/** Stone weight / barbell used by the strength drills. */
function stoneWeight(b: GeoBuilder, x: number, z: number, size = 5): void {
  b.cylinder(size * 0.7, size * 0.9, size, MAT.stoneDark, [x, size / 2, z], 8);
  b.add(new THREE.TorusGeometry(size * 0.35, size * 0.12, 4, 8), MAT.ironDark, [x, size * 1.12, z], [Math.PI / 2, 0, 0]);
}

/** Pull-up bar: two posts and an iron bar. */
function pullUpBar(b: GeoBuilder, x: number, z: number, width = 30, rot = 0): void {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  for (const side of [-1, 1]) {
    const px = x + side * width * 0.5 * c;
    const pz = z + side * width * 0.5 * s;
    b.cylinder(1.5, 2, 34, MAT.woodDark, [px, 17, pz], 6);
    b.add(new THREE.ConeGeometry(2, 4, 4), MAT.woodDark, [px, 36, pz]);
  }
  b.add(new THREE.CylinderGeometry(1, 1, width, 8), MAT.ironDark, [x, 31, z], [Math.PI / 2, rot, 0]);
}

/** Large wooden log for carries and squats. */
function carryLog(b: GeoBuilder, x: number, z: number, rot = 0.4): void {
  b.add(new THREE.CylinderGeometry(4.6, 5, 42, 9), MAT.woodDark, [x, 5, z], [Math.PI / 2, rot, 0]);
  b.add(new THREE.TorusGeometry(5.1, 0.7, 4, 10), MAT.ironDark, [x - Math.cos(rot) * 12, 5, z - Math.sin(rot) * 12], [Math.PI / 2, rot, 0]);
  b.add(new THREE.TorusGeometry(5.1, 0.7, 4, 10), MAT.ironDark, [x + Math.cos(rot) * 12, 5, z + Math.sin(rot) * 12], [Math.PI / 2, rot, 0]);
}

/**
 * Training ground, level 1–5, with the three-workshop circuit. The pads sit
 * exactly where the simulation expects them (`TRAINING_STATIONS`), and the
 * hall keeps the `trainingHallHalf` footprint so the palisade cut still lines
 * up with every earned room.
 */
export function buildTrainingGround(level: number, rooms = 0): ZoneArt {
  const lv = Math.max(1, Math.min(5, Math.round(level)));
  const earned = Math.max(0, Math.min(4, Math.round(rooms)));
  const group = new THREE.Group();
  const b = new GeoBuilder();
  const animated: THREE.Object3D[] = [];

  // Packed-earth yard inside the palisade.
  groundDisc(b, 3.68 * H, 2.74 * H, MAT.dirt, 0.05);
  // Three-lane oval track with a stone curb.
  const trx = 3.5 * H;
  const trz = 2.5 * H;
  groundRing(b, 0.885, 0.94, trx, trz, MAT.thatchDark, 0.09);
  groundRing(b, 0.765, 0.82, trx, trz, MAT.thatchDark, 0.09);
  groundRing(b, 0.645, 0.70, trx, trz, MAT.thatchDark, 0.09);
  groundRing(b, 0.945, 1.0, trx, trz, MAT.stoneDark, 0.12);
  // Central start pad (the hero begins the session here).
  groundRing(b, 27, 35, 1, 1, MAT.stoneDark, 0.14);
  groundDisc(b, 26, 26, MAT.dirt, 0.13);
  groundRing(b, 13, 16, 1, 1, MAT.thatchDark, 0.15);

  // The three workshop pads, coloured like their station.
  const stationCloth: THREE.Material[] = [MAT.clothRed, MAT.clothGreen, MAT.clothBlue];
  const stationPoints = TRAINING_STATIONS.map((station) => ({ x: station.localX, z: station.localY }));
  stationPoints.forEach((p, i) => {
    groundRing(b, 24, 27, 1, 1, MAT.stoneDark, 0.15, p.x, p.z);
    groundRing(b, 27, 32, 1, 1, stationCloth[i], 0.16, p.x, p.z);
    groundDisc(b, 23.5, 23.5, MAT.dirt, 0.15, p.x, p.z);
    // Beacon column with a burning brazier and the station pennant.
    const dirX = p.x === 0 ? 0 : Math.sign(p.x);
    const dirZ = p.z > 20 ? 1 : 0;
    const bx = p.x + dirX * 25 + dirZ * 0;
    const bz = p.z + (dirZ ? 26 : -22);
    b.add(new THREE.CylinderGeometry(2.4, 3.2, 44, 6, 1, true), MAT.woodDark, [bx, 21, bz]);
    b.add(new THREE.ConeGeometry(3.6, 7, 6, 1, true), MAT.woodDark, [bx, 46, bz]);
    b.box(14, 7, 0.8, stationCloth[i], [bx + (dirX >= 0 ? 7 : -7), 35, bz], [0, 0, 0]);
    b.cylinder(4.2, 2.6, 3.4, MAT.stoneDark, [bx, 49.5, bz], 6);
    b.add(new THREE.ConeGeometry(2.8, 7, 6), MAT.fire, [bx, 54, bz]);
  });

  // Hall footprint and palisade cut (trainingHallHalf drives both).
  const hallZ = -2.4 * H;
  const wallH = 0.95 * H;
  const hallFront = hallZ + 0.725 * H;
  const hallExtent = trainingHallHalf(earned);
  const hallLeft = hallExtent.left * H;
  const hallRight = hallExtent.right * H;
  const gateHalf = 0.14;
  const gateX = 3.78 * H * Math.sin(gateHalf);
  const gateZ = 2.82 * H * Math.cos(gateHalf);
  palisade(
    b,
    3.78 * H,
    2.82 * H,
    gateHalf,
    21,
    MAT.woodDark,
    [
      { x: gateX + 2.6, z: gateZ },
      { x: -(gateX + 2.6), z: gateZ },
      { x: hallRight, z: hallZ },
      { x: -hallLeft, z: hallZ },
    ],
    (x, z) => z < hallFront && x > -hallLeft && x < hallRight,
    2.9,
  );
  // Corner pylons with pennants (kept clear of the gate and the hall cut).
  for (const a of [0.62, 2.52, 3.62, 5.62]) {
    const x = Math.cos(a) * 3.78 * H;
    const z = Math.sin(a) * 2.82 * H;
    if (z < hallFront && x > -hallLeft && x < hallRight) continue;
    pylon(b, x, z, 40, 4.4, MAT.clothRed);
  }
  // Gatehouse: round timber posts, log lintel, thatch gable roof, dirt approach.
  for (const side of [-1, 1]) {
    const x = side * (gateX + 2.6);
    b.cylinder(3.6, 4.4, 52, MAT.woodDark, [x, 25, gateZ], 8);
    b.add(new THREE.ConeGeometry(5.2, 8, 8, 1, false), MAT.thatchDark, [x, 55, gateZ]);
    b.box(8, 1.8, 8, MAT.stoneDark, [x, 0.9, gateZ]);
  }
  b.add(new THREE.CylinderGeometry(3.4, 3.4, gateX * 2 + 14, 8), MAT.woodDark, [0, 48.2, gateZ], [0, 0, Math.PI / 2]);
  b.add(new THREE.CylinderGeometry(2.1, 2.1, gateX * 2 + 10, 7), MAT.woodDark, [0, 53.2, gateZ], [0, 0, Math.PI / 2]);
  b.gable(19, 7.2, gateX * 2 + 16, MAT.thatch, [0, 54.2, gateZ], Math.PI / 2);
  b.add(new THREE.CylinderGeometry(1.3, 1.3, gateX * 2 + 17, 6), MAT.woodDark, [0, 61.7, gateZ], [0, 0, Math.PI / 2]);
  b.box(gateX * 2 + 2, 0.7, 40, MAT.dirt, [0, 0.35, gateZ + 19]);
  for (let k = 0; k < 5; k++) {
    for (const side of [-1, 1]) {
      b.box(1.8, 1.1, 2.4, MAT.stoneDark, [side * (gateX + 2.8), 0.55, gateZ + 5 + k * 7]);
    }
  }

  // Stone hall and its earned rooms: plinths, gable roofs, timber frame and
  // lit windows. The base body stays ±1.3 H, each wing adds 0.95 H.
  {
    const front = hallZ + 0.725 * H + 0.7;
    // Main hall.
    b.box(2.6 * H, wallH, 1.45 * H, MAT.stone, [0, wallH / 2, hallZ]);
    b.box(2.74 * H, 5.5, 1.6 * H, MAT.stoneDark, [0, 2.75, hallZ]);
    b.box(2.86 * H, 2.6, 1.72 * H, MAT.woodDark, [0, wallH * 0.72, hallZ]);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        b.box(3.6, wallH, 3.6, MAT.woodDark, [sx * 1.27 * H, wallH / 2, hallZ + sz * 0.7 * H]);
      }
    }
    b.gable(2.92 * H, 0.64 * H, 1.72 * H, MAT.thatch, [0, wallH, hallZ], 0);
    b.add(new THREE.CylinderGeometry(1.8, 1.8, 1.8 * H, 6), MAT.woodDark, [0, wallH + 0.64 * H + 0.6, hallZ], [Math.PI / 2, 0, 0]);
    // Timber gable trim and a small ridge cupola give the roof scale from above.
    for (const sz of [-1, 1]) {
      b.box(3.6, wallH * 0.98, 3.6, MAT.woodDark, [0, wallH / 2, hallZ + sz * 0.73 * H]);
    }
    b.box(30, 10, 22, MAT.stone, [0, wallH + 0.64 * H + 1, hallZ - 0.15 * H]);
    b.gable(36, 9, 28, MAT.thatch, [0, wallH + 0.64 * H + 6, hallZ - 0.15 * H], 0);
    b.box(3.6, 4.2, 3.6, MAT.woodDark, [0, wallH + 0.64 * H + 8, hallZ - 0.15 * H]);
    for (const sz of [-0.725, 0.725]) {
      b.box(1.4, 1.8, 1.72 * H, MAT.woodDark, [0, wallH + 0.64 * H + 0.2, hallZ + sz * H]);
    }
    // Door surround and door.
    b.box(34, 40, 3, MAT.stoneDark, [0, 20, front - 0.4]);
    b.box(22, 31, 2.2, MAT.woodDark, [0, 15.5, front + 0.2]);
    b.box(46, 4, 3.4, MAT.stoneDark, [0, 42, front]);
    b.box(74, 4, 12, MAT.stoneDark, [0, 2, front + 3]);
    // Lit windows either side of the door with dark shutters.
    for (const sx of [-1, 1]) {
      b.box(15, 17, 1.6, MAT.window, [sx * 28, wallH * 0.55, front - 0.1]);
      b.box(19, 2.2, 2.6, MAT.woodDark, [sx * 28, wallH * 0.55 + 9.6, front]);
      b.box(4.2, 17, 1.6, MAT.woodDark, [sx * 28 + sx * 8.8, wallH * 0.55, front]);
    }
    // Earned rooms: exact same wing placement as before (trainingHallHalf).
    for (let i = 0; i < earned; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const rank = Math.floor(i / 2);
      const x = side * (1.9 + rank * 0.95) * H;
      const wingH = wallH * 0.92;
      b.box(0.95 * H, wingH, 1.3 * H, MAT.stone, [x, wingH / 2, hallZ]);
      b.box(1.05 * H, 4.2, 1.44 * H, MAT.stoneDark, [x, 2.1, hallZ]);
      b.gable(0.95 * H, 0.42 * H, 1.56 * H, MAT.thatch, [x, wingH, hallZ], 0);
      b.add(new THREE.CylinderGeometry(1.1, 1.1, 1.6 * H, 5), MAT.woodDark, [x, wingH + 0.42 * H + 0.4, hallZ], [Math.PI / 2, 0, 0]);
      b.box(0.3 * H, 2.2, 2.2, MAT.woodDark, [x, wingH * 0.72, hallZ + 0.65 * H + 0.6]);
      b.box(0.2 * H, wingH * 0.4, 1.6, MAT.window, [x - side * 0.3 * H, wingH * 0.56, hallZ + 0.66 * H]);
    }
  }

  // ——— Workshop props, placed around their pads ———
  // Force: pivoting dummy + weapon racks.
  const force = stationPoints[0];
  const pivot = dummy();
  pivot.position.set(force.x + 8, 0, force.z - 18);
  group.add(pivot);
  animated.push(pivot);
  weaponRack(b, force.x + 22, force.z + 14, -0.25);
  if (lv >= 2) weaponRack(b, force.x + 26, force.z - 8, 0.18);
  if (lv >= 3) {
    // Extra static dummies grow the workshop with the yard's level.
    const b2 = new GeoBuilder();
    b2.cylinder(2.1, 2.6, 24, MAT.woodDark, [force.x + 28, 12, force.z - 26], 6);
    b2.box(24, 2, 2, MAT.woodDark, [force.x + 28, 18, force.z - 26]);
    b2.box(9, 10, 8, MAT.woodDark, [force.x + 28, 23, force.z - 26]);
    const built = b2.build();
    group.add(built);
  }
  if (lv >= 5) {
    const b3 = new GeoBuilder();
    b3.cylinder(2.1, 2.6, 24, MAT.woodDark, [force.x + 12, 12, force.z - 34], 6);
    b3.box(24, 2, 2, MAT.woodDark, [force.x + 12, 18, force.z - 34]);
    b3.box(9, 10, 8, MAT.woodDark, [force.x + 12, 23, force.z - 34]);
    group.add(b3.build());
  }

  // Endurance: weights, carry log, pull-up bar.
  const endu = stationPoints[1];
  stoneWeight(b, endu.x - 18, endu.z + 6, 5);
  if (lv >= 2) {
    stoneWeight(b, endu.x - 10, endu.z + 17, 4);
    stoneWeight(b, endu.x - 25, endu.z - 6, 4.5);
  }
  if (lv >= 3) {
    carryLog(b, endu.x - 2, endu.z - 18, 0.35);
    pullUpBar(b, endu.x - 8, endu.z + 24, 28, 0.12);
  }
  if (lv >= 4) {
    stoneWeight(b, endu.x - 27, endu.z + 17, 6);
    b.add(new THREE.CylinderGeometry(0.9, 0.9, 16, 8), MAT.ironDark, [endu.x + 4, 6, endu.z + 22], [0, 0, Math.PI / 2]);
  }

  // Speed: finish gantry across the track at the +Z pad.
  const speed = stationPoints[2];
  for (const side of [-1, 1]) {
    const x = speed.x + side * 24;
    b.cylinder(1.8, 2.4, 48, MAT.woodDark, [x, 24, speed.z + 6], 6);
    b.box(11, 6.2, 0.7, stationCloth[2], [x + (side > 0 ? 5.5 : -5.5), 38, speed.z + 6], [0, 0, 0]);
    b.box(3, 1.4, 3, MAT.stoneDark, [x, 0.7, speed.z + 6]);
  }
  b.add(new THREE.CylinderGeometry(1.2, 1.2, 56, 6), MAT.woodDark, [speed.x, 45, speed.z + 6], [0, 0, Math.PI / 2]);
  // Small hurdles along the lane.
  for (const side of [-1, 1]) {
    for (const zOff of [-14, -30]) {
      b.box(11, 1.2, 1.8, MAT.woodDark, [speed.x + side * 12, 5, speed.z + zOff]);
      b.box(1.6, 5, 1.6, MAT.woodDark, [speed.x + side * 12 - 4, 2.5, speed.z + zOff]);
      b.box(1.6, 5, 1.6, MAT.woodDark, [speed.x + side * 12 + 4, 2.5, speed.z + zOff]);
    }
  }

  // ——— Level extras ———
  if (lv >= 4) {
    // Iron lifting plates and the two yard torches.
    for (const [x, z] of [
      [-46, 84],
      [46, 84],
    ] as const) {
      b.box(10, 1.3, 5.5, MAT.ironDark, [x, 0.85, z], [0, 0.3, 0]);
    }
    for (const spot of trainingTorchSpots()) torch(b, spot.x, spot.z, 0);
  }
  if (lv >= 5) {
    // Geared winch near the right corner of the yard.
    const wheel = new GeoBuilder();
    wheel.add(new THREE.TorusGeometry(13, 1.6, 6, 20), MAT.ironDark, [0, 14, 0]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      wheel.box(1.4, 12, 1.4, MAT.ironDark, [Math.cos(a) * 6.5, 14 + Math.sin(a) * 6.5, 0], [0, 0, -a]);
    }
    wheel.cylinder(3.4, 3.4, 3.4, MAT.ironDark, [0, 14, 0], 10);
    const wheelMesh = wheel.build();
    wheelMesh.position.set(2.55 * H, 0, -1.45 * H);
    wheelMesh.rotation.y = Math.PI / 2;
    wheelMesh.userData.spin = 0.55;
    group.add(wheelMesh);
    animated.push(wheelMesh);
    b.box(3, 26, 3, MAT.woodDark, [2.55 * H, 13, -1.45 * H - 16]);
    b.box(3, 26, 3, MAT.woodDark, [2.55 * H, 13, -1.45 * H + 16]);
    b.add(new THREE.DodecahedronGeometry(6, 0), MAT.ironDark, [-2.5 * H, 3.3, -1.25 * H], [0.2, 1.1, 0.15], [1.4, 0.75, 1]);
    // Paving slabs around the central pad.
    for (const a of [0, 1.57, 3.14, 4.71]) {
      b.box(12, 1.2, 7, MAT.stoneDark, [Math.cos(a) * 44, 0.7, Math.sin(a) * 44], [0, -a + Math.PI / 2, 0]);
    }
  }
  // Fixed hall banner between the rooms and the yard.
  banner(b, 0, hallFront + 10, 1.35 * H);

  group.add(b.build());
  group.userData.scaleAudit = 'zone:training';
  return { group, animated };
}

/** Iron cage made of bars, with a ring top and a low plinth. */
function cage(b: GeoBuilder, cx: number, cz: number, scale = 1): void {
  const w = 20 * scale;
  const h = 24 * scale;
  const d = 14 * scale;
  b.box(w + 3, 2.2, d + 3, MAT.stoneDark, [cx, 1.1, cz]);
  b.box(w, 1.6, d, MAT.ironDark, [cx, h + 1.4, cz]);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.box(1.8, h, 1.8, MAT.ironDark, [cx + (sx * w) / 2, h / 2, cz + (sz * d) / 2]);
    }
  }
  for (let i = 1; i < 4; i++) {
    b.box(1.1, h, 1.4, MAT.ironDark, [cx - w / 2 + (i * w) / 4, h / 2, cz + d / 2]);
    b.box(1.1, h, 1.4, MAT.ironDark, [cx - w / 2 + (i * w) / 4, h / 2, cz - d / 2]);
    b.box(1.4, h, 1.1, MAT.ironDark, [cx + w / 2, h / 2, cz - d / 2 + (i * d) / 4]);
    b.box(1.4, h, 1.1, MAT.ironDark, [cx - w / 2, h / 2, cz - d / 2 + (i * d) / 4]);
  }
  for (const t of [0.32, 0.66]) {
    b.box(w + 1.2, 1.4, 1.4, MAT.ironDark, [cx, h * t, cz + d / 2]);
    b.box(1.4, 1.4, d + 1.2, MAT.ironDark, [cx + w / 2, h * t, cz]);
  }
}

/** Iron gate wheel with spokes, animated. */
function gateWheel(): THREE.Group {
  const b = new GeoBuilder();
  b.add(new THREE.TorusGeometry(9, 1.4, 6, 18), MAT.ironDark, [0, 0, 0]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.box(1.2, 8.5, 1.2, MAT.ironDark, [Math.cos(a) * 4.4, Math.sin(a) * 4.4, 0], [0, 0, -a]);
  }
  b.cylinder(2.2, 2.2, 2.6, MAT.ironDark, [0, 0, 0], 8);
  const group = b.build();
  group.userData.spin = -0.7;
  return group;
}

/**
 * Enemy pit, level 1–5 — Fosse des Dalles. Sand, continuous palisade,
 * charpentered gatehouse, loges, ember tiles and level extras.
 */
export function buildPit(level: number): ZoneArt {
  const lv = Math.max(1, Math.min(5, Math.round(level)));
  const group = new THREE.Group();
  const b = new GeoBuilder();
  const animated: THREE.Object3D[] = [];
  const rx = 4.6 * H;
  const rz = 3.4 * H;
  const wallRx = rx + 8;
  const wallRz = rz + 8;
  const gateZ = rz + 10;

  // Ground, stone curb and warm sand.
  groundDisc(b, rx + 7, rz + 7, MAT.dirt, 0.05);
  groundDisc(b, rx, rz, MAT.plasterWarm, 0.09);
  groundRing(b, 0.975, 1.035, rx, rz, MAT.stoneDark, 0.13);
  groundRing(b, 0.86, 0.875, rx, rz, MAT.thatchDark, 0.1);
  groundRing(b, 14, 19, 1, 1, MAT.stoneDark, 0.15);
  groundDisc(b, 13, 13, MAT.dirt, 0.14);
  // Four radial stone slabs around the centre ring.
  for (const a of [0.4, 1.97, 3.54, 5.11]) {
    b.box(16, 1.1, 6, MAT.stoneDark, [Math.cos(a) * 27, 0.65, Math.sin(a) * 27], [0, -a + Math.PI / 2, 0]);
  }

  // Ember tiles (dalles ardentes): stone rim, iron grate, low embers.
  for (const spot of pitTrapSpots()) {
    groundRing(b, 26, 34, 1, 1, MAT.stoneDark, 0.17, spot.x, spot.y);
    b.cylinder(25, 25, 1.3, MAT.ironDark, [spot.x, 0.7, spot.y], 16);
    for (let k = -2; k <= 2; k++) {
      b.box(46, 1.2, 2.1, MAT.ironDark, [spot.x, 1.45, spot.y + k * 8.5]);
    }
    b.add(new THREE.TorusGeometry(24.4, 0.9, 4, 18), MAT.ironDark, [spot.x, 1.5, spot.y], [Math.PI / 2, 0, 0]);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.5;
      b.add(new THREE.ConeGeometry(2.4, 4.4, 5), MAT.fire, [spot.x + Math.cos(a) * 8, 2.6, spot.y + Math.sin(a) * 8], [0, 0, 0.08]);
    }
  }

  // Continuous log palisade around the sand, with the gate gap on +Z.
  const gateGap = Math.min(PIT_GATE_HALF, Math.asin((PIT_PORTAL_HALF + 9) / wallRx));
  palisade(
    b,
    wallRx,
    wallRz,
    gateGap,
    1.12 * H,
    MAT.woodDark,
    [
      { x: PIT_PORTAL_HALF + 9, z: gateZ },
      { x: -(PIT_PORTAL_HALF + 9), z: gateZ },
    ],
    undefined,
    3.4,
  );
  // Corner pylons with red mustering pennants, tucked just inside the fence
  // so the arena stays comfortably within its 10.2 H footprint budget.
  for (const a of [0.12, 0.95, 2.2, 3.05, 3.85, 4.6, 5.45, 6.15]) {
    pylon(b, Math.cos(a) * wallRx * 0.955, Math.sin(a) * wallRz * 0.955, 42, 4.9, MAT.clothRed);
  }

  // Loges (raised wooden boxes with red awnings) at the back corners.
  for (const side of [-1, 1]) {
    const lx = side * rx * 0.72;
    const lz = -rz * 0.6;
    b.box(52, 8, 26, MAT.woodDark, [lx, 4, lz]);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        b.box(3.4, 34, 3.4, MAT.woodDark, [lx + sx * 22, 17, lz + sz * 10]);
      }
    }
    b.box(60, 2.6, 34, MAT.clothRed, [lx, 34, lz], [0.08, 0, 0]);
    b.box(4, 5, 10, MAT.woodDark, [lx - side * 27, 9, lz]);
    banner(b, lx + side * 24, lz + 11, 1.35 * H, MAT.clothRed, side > 0 ? 2.6 : 0.5);
  }

  // Charpentered gatehouse: two round stone towers, timber lintel, thatch roof.
  for (const side of [-1, 1]) {
    const x = side * (PIT_PORTAL_HALF + 5.5);
    b.cylinder(5.6, 6.8, 48, MAT.stoneDark, [x, 24, gateZ], 10);
    b.cylinder(7.4, 6.0, 3.2, MAT.woodDark, [x, 49.4, gateZ], 10);
    b.add(new THREE.ConeGeometry(8.2, 10, 9), MAT.thatchDark, [x, 55.6, gateZ]);
    b.box(15, 4, 15, MAT.stoneDark, [x, 2, gateZ]);
  }
  b.box(PIT_PORTAL_HALF * 2 + 19, 9.0, 9, MAT.stoneDark, [0, 51, gateZ]);
  b.add(new THREE.CylinderGeometry(3.2, 3.2, PIT_PORTAL_HALF * 2 + 26, 8), MAT.woodDark, [0, 56.6, gateZ], [0, 0, Math.PI / 2]);
  b.gable(20, 8.6, PIT_PORTAL_HALF * 2 + 30, MAT.thatch, [0, 55.5, gateZ], Math.PI / 2);
  b.add(new THREE.CylinderGeometry(1.5, 1.5, PIT_PORTAL_HALF * 2 + 31, 6), MAT.woodDark, [0, 64.2, gateZ], [0, 0, Math.PI / 2]);
  // Raised portcullis: the bottom of the bars stays above the hero and the gate.
  for (let i = -5; i <= 5; i++) {
    b.box(1.6, 12, 1.6, MAT.ironDark, [i * 4.8, 1.55 * H, gateZ], [0, 0, 0]);
    b.add(new THREE.ConeGeometry(1.4, 3, 4), MAT.ironDark, [i * 4.8, 1.33 * H, gateZ], [Math.PI, 0, 0]);
  }
  b.box(2 * PIT_PORTAL_HALF + 16, 2, 2, MAT.ironDark, [0, 1.44 * H, gateZ]);
  // Arena sortie: short packed-earth approach outside the portcullis.
  b.box(PIT_PORTAL_HALF * 2 + 2, 0.7, 26, MAT.dirt, [0, 0.35, gateZ + 13]);
  for (const side of [-1, 1]) {
    b.box(3, 1.4, 3, MAT.stoneDark, [side * (PIT_PORTAL_HALF + 4), 0.7, gateZ + 6]);
  }

  // Torches and the FOSSE banner.
  for (const spot of pitTorchSpots()) torch(b, spot.x, spot.z, 0);
  banner(b, 0, -wallRz - 2, 1.55 * H, MAT.clothRed, 0.2);

  // ——— Level extras, kept inside the arena and clear of the ember tiles ———
  if (lv >= 2) {
    // Spike line along the back rim.
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * 1.04 + (i / 11) * Math.PI * 0.92;
      const x = Math.cos(a) * (rx - 12);
      const z = Math.sin(a) * (rz - 12);
      for (let s = -1; s <= 1; s++) {
        b.add(new THREE.ConeGeometry(1.5, 11, 4), MAT.ironDark, [x + s * 3.2, 5, z], [0.08, a, 0]);
      }
    }
    // First hanging cage, built from bars so it reads as a cage, not a slab.
    cage(b, -rx * 0.52, rz * 0.42);
  }
  if (lv >= 3) {
    cage(b, rx * 0.52, rz * 0.42);
    // Low stone braziers on the sand's front edge.
    for (const side of [-1, 1]) {
      const bx = side * rx * 0.62;
      const bz = rz * 0.5;
      b.cylinder(5.4, 6.2, 12, MAT.stoneDark, [bx, 6, bz], 8);
      b.cylinder(6.4, 4.2, 4.4, MAT.stoneDark, [bx, 14, bz], 8);
      b.add(new THREE.TorusGeometry(6.3, 0.6, 4, 10), MAT.ironDark, [bx, 16.2, bz], [Math.PI / 2, 0, 0]);
      b.add(new THREE.ConeGeometry(4.2, 10, 7), MAT.fire, [bx, 23, bz]);
    }
  }
  if (lv >= 4) {
    // Gate winch ring, drum and chain, plus four iron plates on the sand.
    b.add(new THREE.TorusGeometry(10, 1.2, 6, 18), MAT.ironDark, [0, 1.78 * H, gateZ + 1], [0, 0, 0], [1, 0.5, 1]);
    b.box(3, 30, 3, MAT.ironDark, [0, 1.1 * H, gateZ + 3]);
    for (let i = 0; i < 6; i++) {
      b.box(3.6, 1.1, 3.6, MAT.ironDark, [0, 1.7 * H - i * 6, gateZ + 3]);
    }
    for (const [x, z, rot] of [
      [-0.6 * rx, 0.32 * rz, 0.3],
      [0.6 * rx, 0.32 * rz, -0.3],
      [-0.42 * rx, -0.62 * rz, -0.5],
      [0.42 * rx, -0.62 * rz, 0.5],
    ] as const) {
      b.box(11, 1.5, 6, MAT.ironDark, [x, 0.95, z], [0, rot, 0]);
    }
    const wheel = gateWheel();
    wheel.position.set(26, 1.35 * H, gateZ + 17);
    wheel.rotation.y = Math.PI / 2;
    group.add(wheel);
    animated.push(wheel);
  }
  if (lv >= 5) {
    // Second row of spikes and two iron cages near the back centre.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      b.add(new THREE.ConeGeometry(2, 14, 4), MAT.ironDark, [Math.cos(a) * (rx - 6), 7.5, Math.sin(a) * (rz - 6)], [0.1, a, 0]);
    }
    for (const side of [-1, 1]) {
      cage(b, side * 2.7 * H, -2.0 * H, 0.85);
    }
    b.add(new THREE.DodecahedronGeometry(8, 0), MAT.stoneDark, [-rx * 0.62, 3.4, -rz * 0.58], [0.2, 1.1, 0.15], [1.4, 0.75, 1]);
  }

  // Loose crates inside the sand near the entrance keep the arena lived-in.
  for (const [cx, cz, size] of [
    [-64, 76, 8],
    [64, 74, 7],
  ] as [number, number, number][]) {
    b.box(size, size, size, MAT.woodDark, [cx, size / 2, cz], [0, 0.18, 0]);
    b.box(size * 0.12, size, size * 0.12, MAT.woodDark, [cx + size * 0.35, size / 2, cz + size * 0.35]);
  }

  group.add(b.build());
  group.userData.scaleAudit = 'zone:pit';
  return { group, animated };
}
