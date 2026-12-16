import * as THREE from 'three';
import { PIT_GATE_HALF, PIT_PORTAL_HALF } from '../../data/pit';
import { trainingHallHalf } from '../../data/training-hall';
import { GeoBuilder, MAT } from './materials';

/**
 * E6/E7 — the two off-castle zones.
 *
 * Training ground (≈ 8 H across) and enemy pit (≈ 10 H across) are built from
 * primitives with the same material palette as the rest of the world. Static
 * geometry is merged per material (one draw call each); the few moving pieces
 * (straw dummy, gate wheel, banner cloth) stay separate and are exposed in
 * `animated` with `userData.spin` (rad/s around Y) or `userData.bob`
 * (vertical amplitude, in world units).
 *
 * Everything is centred on the origin and sits on y = 0, so the renderer only
 * has to position the group.
 */

export interface ZoneArt {
  group: THREE.Group;
  animated: THREE.Object3D[];
}

const H = 34;

export interface ZoneTorchSpot {
  x: number;
  z: number;
  y: number;
}

/** Local torch positions of the training ground (planted from level 4). Shared with the halo anchors. */
export function trainingTorchSpots(): ZoneTorchSpot[] {
  return [
    { x: -3.1 * H, z: 1.9 * H, y: 26 },
    { x: 3.1 * H, z: 1.9 * H, y: 26 },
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

/** Banner without gold finial: keeps the zone palette to seven materials. */
function banner(b: GeoBuilder, x: number, z: number, h: number): void {
  b.cylinder(0.7, 1, h, MAT.woodDark, [x, h / 2, z], 6);
  b.box(17, 10, 0.8, MAT.clothRed, [x + 8.5, h - 7, z]);
  b.box(3, 3, 1.2, MAT.ironDark, [x, h + 1, z]);
}

/** Flat disc lying on the ground, scaled to an ellipse. */
function groundDisc(b: GeoBuilder, rx: number, rz: number, material: THREE.Material, y = 0.06): void {
  const geometry = new THREE.CircleGeometry(1, 48);
  b.add(geometry, material, [0, y, 0], [-Math.PI / 2, 0, 0], [rx, rz, 1]);
}

function groundRing(b: GeoBuilder, inner: number, outer: number, rx: number, rz: number, material: THREE.Material, y = 0.09): void {
  b.add(new THREE.RingGeometry(inner, outer, 54), material, [0, y, 0], [-Math.PI / 2, 0, 0], [rx, rz, 1]);
}

/**
 * Palisade around an ellipse, with rails connecting every post and a gate on
 * +Z. `returns` joins the last post on each side of the gate to the gatehouse:
 * before H the wall ended in mid-air beside the doorway, which read as a
 * broken fence rather than a camp wall.
 */
function palisade(
  b: GeoBuilder,
  rx: number,
  rz: number,
  count: number,
  height: number,
  gapHalf = 0.42,
  material: THREE.Material = MAT.woodDark,
  returns?: { x: number; z: number }[],
  skip?: (x: number, z: number) => boolean,
): void {
  const step = (Math.PI * 2) / count;
  const posts: ({ x: number; z: number; a: number } | null)[] = [];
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
    // A building on the wall line owns that stretch: cut the posts (and the
    // rails that would span them) so the palisade joins the building instead
    // of running through its walls.
    if (skip?.(x, z)) {
      posts.push(null);
      continue;
    }
    const lean = Math.sin(a * 3.1 + i) * 0.05;
    b.cylinder(1.5, 2.1, height * (0.86 + (i % 3) * 0.07), material, [x, height * 0.45, z], 5);
    b.add(new THREE.ConeGeometry(2.3, height * 0.2, 4), MAT.woodDark, [x, height * 0.92, z], [lean, a, 0]);
    posts.push({ x, z, a });
  }
  // Two rails between each pair of neighbouring posts. A pair that straddles
  // the gate spans more than one step and is skipped: the doorway stays open.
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
    for (const ratio of [0.4, 0.7]) {
      b.box(len + 1.6, 1.3, 2.2, material, [(p.x + q.x) / 2, height * ratio, (p.z + q.z) / 2], [0, angle, 0]);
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
      if (!best || bestD > 140) continue;
      const dx = target.x - best.x;
      const dz = target.z - best.z;
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(-dz, dx);
      for (const ratio of [0.4, 0.7]) {
        b.box(len + 1.6, 1.3, 2.2, material, [(best.x + target.x) / 2, height * ratio, (best.z + target.z) / 2], [0, angle, 0]);
      }
    }
  }
}

/** Training dummy: post, cross arms, straw head. */
function dummy(): THREE.Group {
  // One material: the pivoting dummy must stay a single draw call.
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
function pullUpBar(b: GeoBuilder, x: number, z: number, width = 30): void {
  for (const side of [-1, 1]) {
    b.cylinder(1.5, 2, 34, MAT.woodDark, [x + side * width * 0.5, 17, z], 6);
    b.add(new THREE.ConeGeometry(2, 4, 4), MAT.woodDark, [x + side * width * 0.5, 36, z]);
  }
  b.add(new THREE.CylinderGeometry(1, 1, width, 8), MAT.ironDark, [x, 31, z], [0, 0, Math.PI / 2]);
}

/** Large wooden log for carries and squats. */
function carryLog(b: GeoBuilder, x: number, z: number, rot = 0.4): void {
  b.add(new THREE.CylinderGeometry(4.6, 5, 42, 9), MAT.woodDark, [x, 5, z], [Math.PI / 2, rot, 0]);
  b.add(new THREE.TorusGeometry(5.1, 0.7, 4, 10), MAT.ironDark, [x - Math.cos(rot) * 12, 5, z - Math.sin(rot) * 12], [Math.PI / 2, rot, 0]);
  b.add(new THREE.TorusGeometry(5.1, 0.7, 4, 10), MAT.ironDark, [x + Math.cos(rot) * 12, 5, z + Math.sin(rot) * 12], [Math.PI / 2, rot, 0]);
}

/**
 * Training ground, level 1–5. Higher levels add stations and iron: more
 * dummies, weights, a pull-up bar, a rotor and steel plates around the track.
 */
export function buildTrainingGround(level: number, rooms = 0): ZoneArt {
  const lv = Math.max(1, Math.min(5, Math.round(level)));
  const earned = Math.max(0, Math.min(4, Math.round(rooms)));
  const group = new THREE.Group();
  const b = new GeoBuilder();
  const animated: THREE.Object3D[] = [];

  // Packed-earth yard and an oval running track.
  groundDisc(b, 4 * H, 3.1 * H, MAT.dirt);
  groundRing(b, 0.62, 0.94, 3.55 * H, 2.55 * H, MAT.thatchDark);
  // The hall and its earned rooms sit on the -Z wall. Derive the wall cut
  // from the building footprint: the base hall is ±1.3 H, each earned room
  // adds a 0.95 H wing at ±(1.9 + rank × 0.95) H. Hard-coding the cut wider
  // than the hall left a visible gap at levels 1–2.
  const hallZ = -2.4 * H;
  const wallH = 0.95 * H;
  const hallFront = hallZ + 0.725 * H;
  const hallExtent = trainingHallHalf(earned);
  const hallLeft = hallExtent.left * H;
  const hallRight = hallExtent.right * H;
  // H — a continuous palisade, not a ring of loose posts: two rails run from
  // post to post and the gate on +Z (the keep side, after the group is turned
  // to face the castle) gets a real gatehouse. The back stretch is cut around
  // the hall and its last posts return to the hall's side walls.
  const gateHalf = 0.14;
  const gateX = 3.78 * H * Math.sin(gateHalf);
  const gateZ = 2.82 * H * Math.cos(gateHalf);
  palisade(
    b,
    3.78 * H,
    2.82 * H,
    44,
    14,
    gateHalf,
    MAT.woodDark,
    [
      { x: gateX + 2.6, z: gateZ },
      { x: -(gateX + 2.6), z: gateZ },
      { x: hallRight, z: hallZ },
      { x: -hallLeft, z: hallZ },
    ],
    (x, z) => z < hallFront && x > -hallLeft && x < hallRight,
  );
  // Training camp sortie: two framed posts, a lintel, a thatched cap and a
  // packed-earth approach that lines up with the castle.
  for (const side of [-1, 1]) {
    const x = side * (gateX + 2.6);
    // Clear a 1 H body including the crown: the lintel underside is 1.29 H.
    // The old 0.85 H crossbar was a second barrier under this lintel.
    b.box(2.8, 48, 2.8, MAT.woodDark, [x, 24, gateZ]);
    b.add(new THREE.ConeGeometry(3.6, 6, 4), MAT.woodDark, [x, 51, gateZ], [0, Math.PI / 4, 0]);
  }
  b.box(gateX * 2 + 9.2, 2.6, 3.6, MAT.woodDark, [0, 45, gateZ]);
  b.box(gateX * 2 + 11, 1.4, 5, MAT.thatchDark, [0, 47.5, gateZ], [0.06, 0, 0]);
  b.box(gateX * 2 + 2, 0.7, 38, MAT.dirt, [0, 0.35, gateZ + 19]);
  for (let k = 0; k < 5; k++) {
    for (const side of [-1, 1]) {
      b.box(1.8, 1.1, 2.4, MAT.stoneDark, [side * (gateX + 2.8), 0.55, gateZ + 5 + k * 7]);
    }
  }

  // Banner at the north edge.
  banner(b, 0, -2.9 * H, 1.55 * H);

  // G — the training compound is a HALL OF ROOMS, not a second arena. Every
  // room below was won in the pit; the arena itself is a sand oval behind a
  // palisade, so the two places no longer read as the same circle. The base
  // hall exists from the start, the earned chambers attach two by two.
  b.box(2.6 * H, wallH, 1.45 * H, MAT.stone, [0, wallH / 2, hallZ]);
  b.box(2.9 * H, 6, 1.75 * H, MAT.stoneDark, [0, wallH + 3, hallZ]);
  b.add(new THREE.ConeGeometry(1.95 * H, 0.72 * H, 4), MAT.thatchDark, [0, wallH + 0.38 * H, hallZ], [0, Math.PI / 4, 0], [1, 1, 1.25]);
  b.box(0.34 * H, wallH * 0.62, 2.2, MAT.window, [0, wallH * 0.31, hallZ + 0.73 * H]);
  for (let i = 0; i < earned; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const rank = Math.floor(i / 2);
    const x = side * (1.9 + rank * 0.95) * H;
    b.box(0.95 * H, wallH * 0.92, 1.3 * H, MAT.stone, [x, wallH * 0.46, hallZ]);
    b.box(1.1 * H, 5, 1.55 * H, MAT.stoneDark, [x, wallH * 0.92 + 2.5, hallZ]);
    b.add(new THREE.ConeGeometry(0.78 * H, 0.5 * H, 4), MAT.thatchDark, [x, wallH * 0.92 + 0.25 * H, hallZ], [0, Math.PI / 4, 0], [1, 1, 1.2]);
    b.box(0.26 * H, wallH * 0.55, 2.2, MAT.window, [x, wallH * 0.28, hallZ + 0.66 * H]);
  }

  // Weapon rack always present; the drill grows with the level.
  weaponRack(b, -2.6 * H, -1.1 * H, 0.18);
  if (lv >= 2) {
    weaponRack(b, 2.5 * H, -1.35 * H, -0.24);
    stoneWeight(b, -1.5 * H, 0.9 * H, 5);
    stoneWeight(b, -1.15 * H, 1.3 * H, 4);
  }
  if (lv >= 3) {
    pullUpBar(b, 1.6 * H, 1.5 * H, 28);
    carryLog(b, -0.4 * H, 1.8 * H, 0.35);
    b.add(new THREE.CylinderGeometry(0.9, 0.9, 16, 8), MAT.ironDark, [-2.2 * H, 6, 1.5 * H], [0, 0, Math.PI / 2]);
    stoneWeight(b, -2.5 * H, 1.5 * H, 6);
  }
  if (lv >= 4) {
    // Iron plates and braziers: the yard has become a real drill square.
    for (const angle of [0.5, 2.1, 3.9, 5.3]) {
      b.box(9, 1.2, 5, MAT.ironDark, [Math.cos(angle) * 2.9 * H, 0.8, Math.sin(angle) * 2.1 * H], [0, -angle, 0]);
    }
    for (const spot of trainingTorchSpots()) torch(b, spot.x, spot.z, 0);
    b.box(26, 2, 8, MAT.ironDark, [0, 1, 2.3 * H]);
    b.box(20, 6, 4, MAT.ironDark, [0, 4, 2.3 * H]);
  }

  // Dummies: one at level 1, two more as the yard improves. One pivots.
  const dummySpots: [number, number][] = [
    [1.9 * H, -0.15 * H],
    [-2.35 * H, 0.45 * H],
    [0.9 * H, 2.1 * H],
  ];
  const dummyCount = lv >= 5 ? 3 : lv >= 2 ? 2 : 1;
  for (let i = 0; i < dummyCount; i++) {
    const [x, z] = dummySpots[i];
    if (i === 0) {
      const pivot = dummy();
      pivot.position.set(x, 0, z);
      group.add(pivot);
      animated.push(pivot);
    } else {
      const b2 = new GeoBuilder();
      b2.cylinder(2.1, 2.6, 24, MAT.woodDark, [x, 12, z], 6);
      b2.box(24, 2, 2, MAT.woodDark, [x, 18, z]);
      b2.box(9, 10, 8, MAT.woodDark, [x, 23, z]);
      b2.add(new THREE.TorusGeometry(3, 0.5, 4, 8), MAT.woodDark, [x, 16, z], [Math.PI / 2, 0, 0]);
      if (lv >= 4) b2.box(11, 1.2, 6, MAT.woodDark, [x, 21, z]);
      const built = b2.build();
      group.add(built);
    }
  }

  if (lv >= 5) {
    // A geared winch and a steel hauberk rack: the top-tier yard is a machine.
    const wheel = new GeoBuilder();
    wheel.add(new THREE.TorusGeometry(13, 1.6, 6, 20), MAT.ironDark, [0, 14, 0]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      wheel.box(1.4, 12, 1.4, MAT.ironDark, [Math.cos(a) * 6.5, 14 + Math.sin(a) * 6.5, 0], [0, 0, -a]);
    }
    wheel.cylinder(3.4, 3.4, 3.4, MAT.ironDark, [0, 14, 0], 10);
    const wheelMesh = wheel.build();
    wheelMesh.position.set(2.7 * H, 0, -1.9 * H);
    wheelMesh.rotation.y = Math.PI / 2;
    wheelMesh.userData.spin = 0.55;
    group.add(wheelMesh);
    animated.push(wheelMesh);
    b.box(3, 26, 3, MAT.woodDark, [2.7 * H, 13, -1.9 * H - 16]);
    b.box(3, 26, 3, MAT.woodDark, [2.7 * H, 13, -1.9 * H + 16]);
    b.add(new THREE.DodecahedronGeometry(6, 0), MAT.ironDark, [-3.2 * H, 3.3, -2.2 * H], [0.2, 1.1, 0.15], [1.4, 0.75, 1]);
  }

  group.add(b.build());
  group.userData.scaleAudit = 'zone:training';
  return { group, animated };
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
 * Enemy pit, level 1–5. A sunken sand oval ringed by a palisade, a portcullis
 * on the +Z side, torches and a war banner. Higher levels add spikes, cages,
 * iron plates and a heavier gate mechanism.
 */
export function buildPit(level: number): ZoneArt {
  const lv = Math.max(1, Math.min(5, Math.round(level)));
  const group = new THREE.Group();
  const b = new GeoBuilder();
  const animated: THREE.Object3D[] = [];
  const rx = 4.6 * H;
  const rz = 3.4 * H;

  // Blood-dark sand, a raised lip of packed earth, and the ring of the arena.
  groundDisc(b, rx + 6, rz + 6, MAT.dirt, 0.05);
  groundDisc(b, rx, rz, MAT.thatchDark, 0.09);
  groundRing(b, 0.82, 1, rx, rz, MAT.woodDark, 0.12);
  groundRing(b, 0.68, 0.72, rx, rz, MAT.ironDark, 0.14);

  // Palisade with the gate gap on +Z, its last posts tied into the gatehouse.
  palisade(b, rx + 8, rz + 8, 46, 1.15 * H, PIT_GATE_HALF, MAT.woodDark, [
    { x: PIT_PORTAL_HALF + 9, z: rz + 10 },
    { x: -(PIT_PORTAL_HALF + 9), z: rz + 10 },
  ]);

  // Gate frame: two masonry pillars, a lintel and a raised portcullis.
  for (const side of [-1, 1]) {
    b.box(9, 1.65 * H, 9, MAT.stoneDark, [side * (PIT_PORTAL_HALF + 4.5), 1.65 * H * 0.5, rz + 10]);
    b.box(7, 8, 7, MAT.stoneDark, [side * (PIT_PORTAL_HALF + 4.5), 1.65 * H + 4, rz + 10]);
  }
  b.box(62, 10, 9, MAT.stoneDark, [0, 1.4 * H, rz + 10]);
  // Gate beam above the lintel: at 1.1 H its underside (0.92 H) met the
  // hero's crown, so the open portcullis still looked blocked.
  b.box(56, 12, 4, MAT.woodDark, [0, 1.55 * H, rz + 12]);
  // The portcullis is drawn RAISED: the bottom of its bars is 1.37 H above
  // the sand, so a 1 H hero and his crown pass under the iron. The old bars
  // reached down to 1.10 H, which still clipped the crown on the way in.
  for (let i = -5; i <= 5; i++) {
    b.box(1.6, 12, 1.6, MAT.ironDark, [i * 4.8, 1.55 * H, rz + 12]);
    b.add(new THREE.ConeGeometry(1.4, 3, 4), MAT.ironDark, [i * 4.8, 1.33 * H, rz + 12], [Math.PI, 0, 0]);
  }
  b.box(20, 2, 2, MAT.ironDark, [0, 1.42 * H, rz + 12]);
  // Arena sortie: a packed-earth approach outside the portcullis, so the gate
  // reads as a way in from the field instead of a door onto the void.
  // A short approach, not a runway: the zone's audit footprint is a square
  // around a 9.2 H palisade, and the old 46-unit slab reached 5.7 H outward.
  b.box(PIT_PORTAL_HALF * 2 + 2, 0.7, 26, MAT.dirt, [0, 0.35, rz + 10 + 13]);
  for (const side of [-1, 1]) {
    b.box(3, 1.4, 3, MAT.stoneDark, [side * (PIT_PORTAL_HALF + 4), 0.7, rz + 16]);
  }

  // Torches and the FOSSE banner.
  for (const spot of pitTorchSpots()) torch(b, spot.x, spot.z, 0);
  banner(b, 0, -rz - 10, 1.7 * H);

  // Spikes, cages and plates as the pit is improved.
  if (lv >= 2) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.2;
      const x = Math.cos(a) * (rx - 10);
      const z = Math.sin(a) * (rz - 10);
      for (let s = -1; s <= 1; s++) {
        b.add(new THREE.ConeGeometry(1.5, 11, 4), MAT.ironDark, [x + s * 3.2, 5, z], [0.08, a, 0]);
      }
    }
    b.box(20, 22, 14, MAT.ironDark, [-rx + 6, 11, -rz + 8]);
    for (let i = 0; i < 4; i++) b.box(1, 22, 1, MAT.ironDark, [-rx + 6 + i * 5 - 7, 11, -rz + 1]);
  }
  if (lv >= 3) {
    b.box(24, 26, 16, MAT.ironDark, [rx - 8, 13, -rz + 10]);
    for (let i = 0; i < 5; i++) b.box(1.2, 26, 1.2, MAT.ironDark, [rx - 18 + i * 5, 13, -rz + 2]);
    for (const side of [-1, 1]) {
      b.box(8, 1.4 * H, 8, MAT.stoneDark, [side * (rx - 4), 0.7 * H, rz - 8]);
      b.add(new THREE.TorusGeometry(3.2, 0.7, 4, 10), MAT.ironDark, [side * (rx - 4), 1.5 * H, rz - 8], [Math.PI / 2, 0, 0]);
    }
  }
  if (lv >= 4) {
    // Heavier gate mechanism: a chain, a winch drum and iron plates.
    b.add(new THREE.TorusGeometry(10, 1.2, 6, 18), MAT.ironDark, [0, 1.75 * H, rz + 10], [0, 0, 0], [1, 0.5, 1]);
    b.box(3, 30, 3, MAT.ironDark, [0, 1.1 * H, rz + 10]);
    for (let i = 0; i < 6; i++) {
      b.box(3.6, 1, 3.6, MAT.ironDark, [0, 1.6 * H - i * 6, rz + 10]);
    }
    for (const angle of [0.6, 1.8, 4.4, 5.6]) {
      b.box(11, 1.5, 6, MAT.ironDark, [Math.cos(angle) * (rx - 16), 0.9, Math.sin(angle) * (rz - 16)], [0, -angle, 0]);
    }
    const wheel = gateWheel();
    wheel.position.set(20, 1.35 * H, rz + 18);
    wheel.rotation.y = Math.PI / 2;
    group.add(wheel);
    animated.push(wheel);
  }
  if (lv >= 5) {
    // Cages and a second row of spikes: the pit is now a fortress of its own.
    for (const side of [-1, 1]) {
      b.box(18, 1.2 * H, 14, MAT.ironDark, [side * 2.8 * H, 0.6 * H, -2.25 * H]);
      for (let i = 0; i < 4; i++) {
        b.box(1.4, 1.2 * H, 1.4, MAT.ironDark, [side * 2.8 * H - 8 + i * 5.4, 0.6 * H, -2.25 * H - 7]);
      }
      b.add(new THREE.TorusGeometry(6, 1, 4, 10), MAT.ironDark, [side * 2.8 * H, 1.25 * H, -2.25 * H], [Math.PI / 2, 0, 0]);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      b.add(new THREE.ConeGeometry(2, 16, 4), MAT.ironDark, [Math.cos(a) * (rx - 4), 8, Math.sin(a) * (rz - 4)], [0.1, a, 0]);
    }
    b.box(70, 12, 12, MAT.stoneDark, [0, 1.7 * H, rz + 20]);
    for (let i = -4; i <= 4; i++) b.box(2, 18, 2, MAT.ironDark, [i * 8, 1.55 * H, rz + 20]);
    b.add(new THREE.DodecahedronGeometry(8, 0), MAT.stoneDark, [-rx + 20, 4.4, -rz + 26], [0.2, 1.1, 0.15], [1.4, 0.75, 1]);
  }
  // Loose crates near the entrance keep the arena lived-in.
  for (const [cx, cz, size] of [
    [-rx + 18, rz + 14, 8],
    [rx - 20, rz + 12, 7],
  ] as [number, number, number][]) {
    b.box(size, size, size, MAT.woodDark, [cx, size / 2, cz], [0, 0.18, 0]);
    b.box(size * 0.12, size, size * 0.12, MAT.woodDark, [cx + size * 0.35, size / 2, cz + size * 0.35]);
  }

  group.add(b.build());


  group.userData.scaleAudit = 'zone:pit';
  return { group, animated };
}
