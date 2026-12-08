import * as THREE from 'three';
import { GeoBuilder, MAT, addCrenellations, addFlag, addTorch, markShadows } from './materials';
import { baileyTowerHeight, baileyWallRadius } from '../../data/bailey';

/**
 * Outer bailey around the keep. It starts as a wooden palisade at Dungeon 2
 * and becomes a stone fortress with a moat, gatehouses and bastions later.
 * The tower/camp itself is untouched: this is the visible settlement wall.
 */
export type FortState = 'intact' | 'damaged' | 'critical' | 'ruin';

export function rampartModel(
  level: number,
  worldSize: number,
  cx: number,
  cz: number,
  gateBearings?: number[],
  state: FortState = 'intact',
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

  const stone = lvl >= 4;
  const walkway = lvl >= 7;
  // A low chunky fence, not a 44-unit dam: the references enclose the camp
  // with round posts you can see through, and the bright field shows between.
  // 1.5–2.1 H including towers and crenellations (D2). The old 62–80 unit
  // wall was 2.3 H before a single tower was added.
  // E2: walls 1.3–1.6 H. Wood starts at 1.32 H and stone tops out at 1.59 H.
  const wallH = stone ? 42 + Math.min(4, lvl) : 42 + lvl * 0.6;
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
        b.box(chord, h, 13, material, [x, h / 2, z], [0, -a - Math.PI / 2, 0]);
        b.box(chord + 2, 2.4, 16, cap, [x, h + 1, z], [0, -a - Math.PI / 2, 0]);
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
        b.box(chord * 0.99, h, 7, material, [x, h / 2, z], [0, -a - Math.PI / 2, 0]);
        b.box(chord, 3.2, 2.8, cap, [x, h * 0.36, z], [0, -a - Math.PI / 2, 0]);
        b.box(chord, 3.2, 2.8, cap, [x, h * 0.7, z], [0, -a - Math.PI / 2, 0]);
        if (segment % 3 === 0) {
          const postH = h * 1.12;
          b.cylinder(3.8, 4.6, postH, material, [x, postH / 2, z], 7);
          b.sphere(4.8, material, [x, postH, z], [1, 0.5, 1]);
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
        const towerH = h + (stone ? 4 : 3);
        // Total silhouette: shaft + cap/crenellations (or the thatch cone).
        towerHeights.push(baileyTowerHeight(lvl, h - wallH));
        b.cylinder(7, 9, towerH, material, [x, towerH / 2, z], 10);
        b.cylinder(10, 8, 3, cap, [x, towerH + 1, z], 10);
        if (stone) {
          addCrenellations(b, x, towerH + 3, z, 20, 5, cap, 3);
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
        addCrenellations(b, x, gateH + 6, z, pierW + 2, pierD + 2, cap, 3);
        if (lvl >= 7) b.cone(pierW * 0.52, 7, MAT.tile, [x, gateH + 10, z], 8);
      } else {
        b.cone(pierW * 0.5, 7, thatchDark, [x, gateH + 10, z], 8);
      }
    }
    // Lintel + walkway. Bottom of the beam sits at gateH (≥ 56 u of free
    // passage, above the hero and the guard), top stays at 69 u = 2,03 H.
    if (state !== 'ruin') {
      b.box(gateWidth * 2 + pierW, 7, pierD, material, [gx, gateH + 6.5, gz], [0, -gate - Math.PI / 2, 0]);
      b.box(gateWidth * 2 + pierW + 4, 2.4, pierD + 4, cap, [gx, gateH + 11.2, gz], [0, -gate - Math.PI / 2, 0]);
      b.box(gateWidth * 2 + pierW - 4, 4, 5, cap, [gx, gateH + 12.8, gz], [0, -gate - Math.PI / 2, 0]);
      addCrenellations(b, gx, gateH + 14, gz, gateWidth * 1.3, pierD + 2, cap, 4);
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
  b.cylinder(13, 16, bastionH, material, [bx, bastionH / 2, bz], 12);
  b.cylinder(17, 13, 4, cap, [bx, bastionH + 2, bz], 12);
  addCrenellations(b, bx, bastionH + 6, bz, 31, 7, cap, 5);
  if (lvl >= 5) {
    b.cone(18, 8, MAT.tile, [bx, bastionH + 9, bz], 10);
  }

  if (lvl >= 5) {
    // Bank and moat overlap by ~28 units: 5 cm of height was not enough and
    // the water flickered against the earth. Separate them clearly and bias
    // the water forward in depth.
    const bankMat = MAT.dirt.clone();
    bankMat.polygonOffset = true;
    bankMat.polygonOffsetFactor = -1;
    bankMat.polygonOffsetUnits = -2;
    const bank = new THREE.Mesh(new THREE.RingGeometry(radius + 4, radius + 50, 48), bankMat);
    bank.rotation.x = -Math.PI / 2;
    bank.position.set(cx, 0.2, cz);
    bank.receiveShadow = true;
    const moatMat = MAT.water.clone();
    moatMat.color.setHex(0x2e667c);
    moatMat.opacity = 0.72;
    moatMat.polygonOffset = true;
    moatMat.polygonOffsetFactor = -1;
    moatMat.polygonOffsetUnits = -4;
    const moat = new THREE.Mesh(new THREE.RingGeometry(radius + 13, radius + 41, 48), moatMat);
    moat.rotation.x = -Math.PI / 2;
    moat.position.set(cx, 0.42, cz);
    moat.receiveShadow = true;
    // Wooden bridges keep the gates readable over the water.
    for (const gate of gates) {
      const bx = cx + Math.cos(gate) * (radius + 27);
      const bz = cz + Math.sin(gate) * (radius + 27);
      b.box(34, 2.4, 56, MAT.wood, [bx, 2.6, bz], [0, -gate - Math.PI / 2, 0]);
      for (let i = -2; i <= 2; i++) {
        b.box(2, 3, 56, MAT.woodDark, [bx + Math.cos(gate + Math.PI / 2) * i * 7, 4.3, bz + Math.sin(gate + Math.PI / 2) * i * 7], [0, -gate - Math.PI / 2, 0]);
      }
    }
    // The moat is separate from the merged geometry so it can stay transparent.
    const group = b.build();
    markShadows(group);
    group.add(bank);
    group.add(moat);
    group.userData.towerHeights = towerHeights;
    return group;
  }

  if (lvl >= 3) {
    for (const gate of gates) {
      const gx = cx + Math.cos(gate) * (radius + 4);
      const gz = cz + Math.sin(gate) * (radius + 4);
      addTorch(b, gx + Math.cos(gate + Math.PI / 2) * 30, gz + Math.sin(gate + Math.PI / 2) * 30, 2);
    }
  }
  const group = b.build();
  markShadows(group);
  group.userData.towerHeights = towerHeights;
  return group;
}
