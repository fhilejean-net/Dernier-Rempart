import * as THREE from 'three';
import { GeoBuilder, MAT, addCrenellations, addCrown, addFlag, markShadows } from './materials';
import { baileyTowerHeight, baileyWallRadius } from '../../data/bailey';
import { clampRampart, rampartDesign } from '../../data/rampart';
import { WATER_DEEP, WATER_SHALLOW, waterRing, waterSurface } from './water';

/**
 * Outer bailey around the keep. It starts as a wooden palisade at Dungeon 2
 * and becomes a stone fortress with a moat, gatehouses and bastions later.
 * The tower/camp itself is untouched: this is the visible settlement wall.
 */
export type FortState = 'intact' | 'damaged' | 'critical' | 'ruin';

export interface GateTorchSpot {
  x: number;
  z: number;
  ground: number;
}

/**
 * World positions of the gate torches planted by `rampartModel` from Donjon 3
 * on. Shared with the warm-light anchors so the two can never drift apart.
 */
export function gateTorchSpots(cx: number, cz: number, radius: number, gates: number[]): GateTorchSpot[] {
  return gates.map((gate) => ({
    x: cx + Math.cos(gate) * (radius + 4) + Math.cos(gate + Math.PI / 2) * 30,
    z: cz + Math.sin(gate) * (radius + 4) + Math.sin(gate + Math.PI / 2) * 30,
    ground: 2,
  }));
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
  const half = worldSize / 2;
  // The bailey is an irregular octagon that grows with the Donjon. A perfect
  // circle around a point read as a circus ring, not a village wall.
  const radius = half * (0.585 + lvl * 0.0125);
  const woodBase = MAT.wood.clone();
  woodBase.color.setHex(0x9a6238);
  woodBase.roughness = 0.88;
  const capWood = MAT.woodDark.clone();
  capWood.color.setHex(0x603b24);
  const thatchDark = MAT.thatchDark;
  const earthMat = MAT.dirt.clone();
  earthMat.color.setHex(0x5a4934);
  // Even the first camp has a low wooden perimeter: it is the only way every
  // road can end at a real gate while still leaving the inner fort its own
  // second line of defence.

  // The rampart yard owns the solidity of the wall. Before it, stone appeared
  // automatically at Donjon 4 and the player could never invest in the wall
  // itself. Each bought level changes the material, mass and silhouette.
  const design = rampartDesign(rampartLevel);
  const rampart = design.level;
  const stone = design.stone;
  const reinforced = design.reinforced;
  const walkway = design.walkway;
  const fortress = design.fortress;
  // A low chunky fence, not a 44-unit dam: the references enclose the camp
  // with round posts you can see through, and the bright field shows between.
  // 1.5–2.1 H including towers and crenellations (D2). The old 62–80 unit
  // wall was 2.3 H before a single tower was added.
  // E2: walls 1.3–1.6 H. Wood starts at 1.32 H and stone tops out at 1.59 H.
  // Stone must never be shorter than the pointed wood towers of level 2:
  // buying the first masonry course has to read as a gain, not a downgrade.
  const wallH = stone ? 45 + Math.min(4, lvl) : 42 + lvl * 0.6;
  const wallD = (stone ? 13 : 7) + design.depthBonus;
  // Every level must read from the game camera: darker iron, more mass, more
  // towers. The five names are on the yard label.
  const stoneBase = MAT.stone.clone();
  stoneBase.color.setHex(0xc6baa4);
  stoneBase.roughness = 0.92;
  const capBase = MAT.stoneLight.clone();
  capBase.color.setHex(0xd8ccb6);
  const material = stone ? stoneBase : woodBase;
  const cap = stone ? capBase : capWood;
  // Gates face the arrival tangent of their road (D3), never the cardinal
  // axes. The fallback keeps the model usable on its own in tests.
  const gates = gateBearings && gateBearings.length ? gateBearings : [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
  // B1 — the towers keep their world size as the Donjon grows. The heights
  // are recorded here, from the same numbers that build the mesh, so the test
  // measures the model instead of re-deriving the formula.
  const towerHeights: number[] = [];
  const pierW = 13;
  // The bailey breathes: a few percent of radial variation stops the outer
  // wall reading as a perfect circus ring. Gates stay pinned to the roads.
  // `baileyWallRadius` is the SINGLE wall outline: the collision uses the
  // same function, so what the player sees is what stops the fighters.
  const wallRadius = (a: number): number => baileyWallRadius(a, worldSize, lvl);
  // Openings are measured from the real pier footprint, not from a fixed
  // angular wedge. The wall now ends just behind each pier: no stump sticks
  // out into a doorway and no stretch of wall stops in the middle of a field.
  const gateWidthFor = (gate: number): number => (gate === gates[0] ? 46 : 38);
  const gateSpan = (gate: number): number => {
    const reach = gateWidthFor(gate) + pierW / 2 + 0.8;
    return Math.asin(Math.min(0.45, reach / Math.max(1, wallRadius(gate))));
  };
  const ordered = gates.map((angle) => angle).sort((a, b) => a - b);
  const spans: { start: number; end: number }[] = [];
  for (let i = 0; i < ordered.length; i++) {
    const next = ordered[(i + 1) % ordered.length];
    const start = ordered[i] + gateSpan(ordered[i]);
    const end = next + (i + 1 >= ordered.length ? Math.PI * 2 : 0) - gateSpan(next);
    if (end > start + 0.001) spans.push({ start, end });
  }
  let segment = 0;
  for (const span of spans) {
    const length = span.end - span.start;
    // Short chords follow the octagon closely; the small overlap hides the
    // wedge between two straight boxes at the corners.
    const count = Math.max(2, Math.ceil(length / 0.045));
    for (let i = 0; i < count; i++) {
      const a0 = span.start + (i / count) * length;
      const a1 = span.start + ((i + 1) / count) * length;
      const a = (a0 + a1) / 2;
      const segmentRadius = wallRadius(a);
      const x = cx + Math.cos(a) * segmentRadius;
      const z = cz + Math.sin(a) * segmentRadius;
      const chord = 2 * segmentRadius * Math.sin((a1 - a0) / 2) + 3.2;
      // A little height variation keeps the ring from looking machined.
      const h = wallH + (segment % 5 === 0 ? 3 : segment % 3 === 0 ? -2 : 0);
      b.box(chord + 4, 2, stone ? 18 : 15, earthMat, [x, 1, z], [0, -a - Math.PI / 2, 0]);
      if (stone) {
        b.box(chord, h, wallD, material, [x, h / 2, z], [0, -a - Math.PI / 2, 0]);
        b.box(chord + 2, 2.4, wallD + 3, cap, [x, h + 1, z], [0, -a - Math.PI / 2, 0]);
        // Level 4 adds a real walkway on the inner face; level 5 hangs
        // machicolations over the field. Both must sit OUTSIDE the wall
        // volume, or the wall hides them: the old boxes were centred on the
        // segment and stayed invisible inside 13–20 units of masonry.
        if (walkway) {
          const wx = Math.cos(a + Math.PI / 2);
          const wz = Math.sin(a + Math.PI / 2);
          const inner = wallD / 2 + 1.6;
          b.box(chord * 0.98, 1.8, 4.4, MAT.woodDark, [x - Math.cos(a) * inner, h + 2.2, z - Math.sin(a) * inner], [0, -a - Math.PI / 2, 0]);
          if (fortress && segment % 2 === 0) {
            const outer = wallD / 2 + 1.6;
            for (const off of [-0.28, 0, 0.28]) {
              b.box(4.2, 3.2, 5, MAT.stoneDark, [x + Math.cos(a) * outer + wx * chord * off, h - 3.4, z + Math.sin(a) * outer + wz * chord * off], [0, -a - Math.PI / 2, 0]);
            }
          }
        }
        if (segment % 4 === 0) {
          const tx = Math.cos(a + Math.PI / 2);
          const tz = Math.sin(a + Math.PI / 2);
          for (const o of [-0.27, 0, 0.27]) {
            b.box(4.6, 4, 6, cap, [x + tx * chord * o, h + 3.4, z + tz * chord * o], [0, -a - Math.PI / 2, 0]);
          }
        }
      } else {
        // A solid low palisade with continuous rails: the old posts were built
        // per coarse segment and left real gaps where two segments met.
        b.box(chord * 0.99, h, wallD, material, [x, h / 2, z], [0, -a - Math.PI / 2, 0]);
        b.box(chord, 3.2, 2.8, cap, [x, h * 0.36, z], [0, -a - Math.PI / 2, 0]);
        b.box(chord, 3.2, 2.8, cap, [x, h * 0.7, z], [0, -a - Math.PI / 2, 0]);
        // Level 2: stone footings, a third rail and pointed log tips. The wall
        // stops looking like a fence and starts looking like a barrier.
        if (reinforced) {
          b.box(chord + 2, 5, 12, MAT.stoneDark, [x, 2.5, z], [0, -a - Math.PI / 2, 0]);
          b.box(chord, 2.6, 3.4, cap, [x, h * 0.9, z], [0, -a - Math.PI / 2, 0]);
        }
        if (segment % 3 === 0) {
          // Square timber, not a lathed cylinder with a sphere on top: the
          // palisade keeps the same silhouette but stops eating the triangle
          // budget when the whole Donjon-10 ring is wood (rampart level 1).
          const postH = h * (reinforced ? 1.14 : 1.12);
          b.box(7, postH, 7, material, [x, postH / 2, z], [0, -a, 0]);
          if (reinforced) b.cone(4.4, 5, capWood, [x, postH + 2, z], 6);
          else b.cone(4.6, 3.6, capWood, [x, postH + 1.4, z], 4);
        }
      }
      // Cloth banners on the inner face add colour and scale to the long wall.
      if (segment % 22 === 5 && state !== 'ruin' && !(state !== 'intact' && segment % 44 === 5)) {
        const bx = cx + Math.cos(a) * (segmentRadius - (stone ? 7 : 6.5));
        const bz = cz + Math.sin(a) * (segmentRadius - (stone ? 7 : 6.5));
        b.box(8, h * 0.3, 0.8, segment % 2 ? MAT.clothRed : MAT.clothBlue, [bx, h * 0.63, bz], [0, -a - Math.PI / 2, 0]);
        b.cylinder(0.5, 0.6, h * 0.45, MAT.woodDark, [bx, h * 0.55, bz], 5);
      }
      // C1 — the wall keeps a real silhouette change, not a tint: half the
      // towers fall at critical, all of them at ruin.
      if (segment % 26 === 7 && state !== 'ruin' && !(state === 'critical' && segment % 52 === 7)) {
        // Stone towers are taller than the pointed wood posts of level 2, so
        // buying the first stone course never reads as a downgrade.
        const towerH = h + (stone ? 8 : 3);
        // Total silhouette: shaft + cap/crenellations (or the thatch cone).
        towerHeights.push(baileyTowerHeight(lvl, h - wallH));
        const towerR = 9 + (rampart - 1) * 0.5;
        b.cylinder(7 + (rampart - 1) * 0.3, towerR, towerH, material, [x, towerH / 2, z], 10);
        b.cylinder(towerR + 1, towerR - 1, 3, cap, [x, towerH + 1, z], 10);
        if (stone) {
          // A ring, not a straight row: loose boxes across a round tower top
          // floated above the masonry from the game camera.
          addCrown(b, x, towerH + 5, z, towerR + 0.4, cap, 9, 4.4);
          // A forged crest, not a spire: the height cap belongs to the keep.
          if (fortress) b.box(6, 2.2, 6, MAT.ironDark, [x, towerH + 5.5, z]);
        } else {
          b.cone(9, 9, thatchDark, [x, towerH + 5, z], 8);
          b.cylinder(0.5, 0.8, 4, MAT.ironDark, [x, towerH + 10, z], 5);
        }
      }
      segment++;
    }
  }

  // Four gates line up with the four attack roads. The southern one is the
  // main gate; the others are smaller posterns. E8: each arrival is framed by
  // a real châtelet — two masonry piers, a lintel, a walkway and a raised
  // portcullis — instead of two round posts. The passage stays clear at the
  // centre so the guard plot and the hero can use it.
  const pierD = 16;
  for (const gate of gates) {
    // The gatehouse sits on the wall outline itself, not on the octagon's
    // circumradius: a gate pushed 40 units out left a visible lawn between the
    // wall end and its piers.
    const gateR = wallRadius(gate);
    const gx = cx + Math.cos(gate) * gateR;
    const gz = cz + Math.sin(gate) * gateR;
    const tx = Math.cos(gate + Math.PI / 2);
    const tz = Math.sin(gate + Math.PI / 2);
    const gateWidth = gateWidthFor(gate);
    // E2: 1,65–1,85 H for the pier, 2,0–2,2 H with the lintel: always under
    // the 2,3 H tower cap and under 0.7 × the level-1 Donjon (2,38 H).
    // E2 caps the whole gate at 2 H (68 u): keep the piers lower and let the
    // crenellations, not a tower, finish the silhouette.
    const gateH = state === 'ruin' ? Math.min(20, wallH * 0.42) : Math.min(42, wallH - 2);
    for (const side of [-1, 1]) {
      const x = gx + tx * side * gateWidth;
      const z = gz + tz * side * gateWidth;
      // Dressed stone footing under every pier, even the wooden camp: the
      // gate reads as built, not as two tents poles.
      b.box(pierW + 5, 7, pierD + 5, MAT.stoneDark, [x, 3.5, z], [0, -gate - Math.PI / 2, 0]);
      b.box(pierW, gateH, pierD, material, [x, gateH / 2 + 3, z], [0, -gate - Math.PI / 2, 0]);
      b.box(pierW + 4, 2.6, pierD + 4, cap, [x, gateH + 4.4, z], [0, -gate - Math.PI / 2, 0]);
      if (stone) {
        // The pier keeps a clean cap. Its crenellations used to be 18-unit
        // deep slabs laid across the top, which read as loose rectangles.
        if (walkway) b.cone(pierW * 0.52, 7, fortress ? MAT.ironDark : MAT.tile, [x, gateH + 10, z], 8);
      } else {
        b.cone(pierW * 0.5, 7, thatchDark, [x, gateH + 10, z], 8);
      }
    }
    // Lintel + walkway. Bottom of the beam sits at gateH (≥ 56 u of free
    // passage, above the hero and the guard), top stays at 69 u = 2,03 H.
    if (state !== 'ruin') {
      b.box(gateWidth * 2 + pierW, 7, pierD, material, [gx, gateH + 6.5, gz], [0, -gate - Math.PI / 2, 0]);
      b.box(gateWidth * 2 + pierW + 4, 2.4, pierD + 4, cap, [gx, gateH + 11.2, gz], [0, -gate - Math.PI / 2, 0]);
      // A real parapet on both long edges of the walkway, merlons turned with
      // the gate. The old single axis-aligned row of four deep boxes sat over
      // the passage and read as four loose rectangles above the posts.
      const parapetW = gateWidth * 2 + pierW + 2;
      for (const side of [-1, 1]) {
        const px = gx + Math.cos(gate) * side * (pierD / 2 + 1.4);
        const pz = gz + Math.sin(gate) * side * (pierD / 2 + 1.4);
        b.box(parapetW, 5, 3, cap, [px, gateH + 14.9, pz], [0, -gate - Math.PI / 2, 0]);
        addCrenellations(b, px, gateH + 19.9, pz, parapetW, 3, cap, 8, gate + Math.PI / 2);
      }
    }
    // Raised portcullis: a visible iron grid parked in the lintel, so the
    // passage below is open and the mechanism above is readable.
    const bars = 7;
    for (let i = 0; i < bars; i++) {
      const off = (i / (bars - 1) - 0.5) * (gateWidth * 2 - 14);
      b.box(1.8, 24, 2.2, MAT.ironDark, [gx + tx * off, gateH - 18, gz + tz * off], [0, -gate - Math.PI / 2, 0]);
    }
    for (const y of [gateH - 28, gateH - 19, gateH - 10]) {
      b.box(gateWidth * 2 - 12, 1.6, 2.4, MAT.ironDark, [gx, y, gz], [0, -gate - Math.PI / 2, 0]);
    }
    if (lvl >= 3) addFlag(b, gx + tx * gateWidth * 0.7, gz + tz * gateWidth * 0.7, gateH + 2, gate === Math.PI * 0.5 ? MAT.clothRed : MAT.clothBlue);
  }

  // A deliberately oversized bastion on the north-west makes the silhouette
  // asymmetrical instead of a perfect circle.
  const ba = Math.PI * 1.18;
  const bx = cx + Math.cos(ba) * radius;
  const bz = cz + Math.sin(ba) * radius;
  const bastionH = wallH + 4;
  const bastionR = 16 + (rampart - 1) * 0.6;
  b.cylinder(13 + (rampart - 1) * 0.6, bastionR, bastionH, material, [bx, bastionH / 2, bz], 12);
  b.cylinder(bastionR + 1, bastionR - 3, 4, cap, [bx, bastionH + 2, bz], 12);
  addCrown(b, bx, bastionH + 6.5, bz, bastionR + 0.4, cap, 13, 4.6);
  if (walkway) {
    b.cone(18, 6, fortress ? MAT.ironDark : MAT.tile, [bx, bastionH + 10, bz], 10);
  }

  if (lvl >= 5) {
    // The moat follows the bailey outline. A circle drawn around the octagon
    // crossed the wall on the flats: the water ran under the stones and into
    // the courtyard. Both edges are now measured from `baileyWallRadius`, the
    // same function the collision uses, so the water stays outside every wall
    // segment. The wobble can take 4 units off the 18-unit inner margin; 14
    // units is the true minimum, still clear of the thickest wall cap.
    const outline = (a: number): number => baileyWallRadius(a, worldSize, lvl);
    // A few units of slow wobble on the waterline: a perfectly parallel
    // ribbon read as a blue painted gutter, not as dug earth.
    const wobble = (a: number): number => Math.sin(a * 7 + 0.9) * 2.6 + Math.sin(a * 13 - 1.4) * 1.2;
    // The water stops at every gate opening and the road crosses on a dry
    // causeway. A continuous ring had to be bridged right in the doorway, and
    // any water left beside the planks read as the moat entering the base.
    const gateGap = (gate: number): number =>
      Math.asin(Math.min(0.4, (gateWidthFor(gate) - 5) / Math.max(1, outline(gate))));
    const dryAt = (a: number): boolean =>
      gates.some((gate) => Math.abs(Math.atan2(Math.sin(a - gate), Math.cos(a - gate))) < gateGap(gate));
    const bankMat = MAT.dirt.clone();
    bankMat.color.setHex(0xffffff);
    bankMat.vertexColors = true;
    const bank = new THREE.Mesh(
      waterRing(cx, cz, (a) => outline(a) + 6, (a) => outline(a) + 70 + wobble(a), {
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
      waterRing(cx, cz, (a) => outline(a) + 18 + wobble(a), (a) => outline(a) + 58 + wobble(a), {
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
    // The moat is separate from the merged geometry so it can stay transparent.
    const group = b.build();
    markShadows(group);
    group.add(bank);
    group.add(moat);
    group.userData.towerHeights = towerHeights;
    group.userData.rampart = rampart;
    return group;
  }

  if (lvl >= 3) {
    for (const spot of gateTorchSpots(cx, cz, radius, gates)) addGateTorch(b, spot.x, spot.z, spot.ground);
  }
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
