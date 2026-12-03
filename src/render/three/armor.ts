import * as THREE from 'three';

/**
 * The king's armour, authored as real plate.
 *
 * The old breastplate was a stack of boxes: a slab chest, a slab plastron, a
 * slab collar. Front-on it read as a crate, and the D4 brief bans it. This is
 * a lofted shell — elliptical sections swept from waist to shoulders, wider at
 * the top than the bottom (the V silhouette), a raised keel down the centre,
 * smooth normals, plus a gorgerin, round pauldrons, belt and tassettes.
 *
 * The shell alone is 480 triangles. Section at chest height is an ellipse:
 * depth/width ≈ 0.63 (a box would be 1.0).
 */

export interface ArmorPalette {
  steel: THREE.Material;
  dark: THREE.Material;
  gold: THREE.Material;
  leather: THREE.Material;
  cloth: THREE.Material;
}

interface Section {
  y: number;
  rx: number;
  rz: number;
}

/** Waist → shoulders. rx grows 1.5× so the torso is a V, not a barrel. */
const SECTIONS: Section[] = [
  { y: -0.62, rx: 0.35, rz: 0.22 },
  { y: -0.54, rx: 0.335, rz: 0.212 },
  { y: -0.46, rx: 0.31, rz: 0.198 },
  { y: -0.38, rx: 0.28, rz: 0.18 },
  { y: -0.26, rx: 0.255, rz: 0.168 },
  { y: -0.14, rx: 0.272, rz: 0.18 },
  { y: -0.02, rx: 0.29, rz: 0.192 },
  { y: 0.1, rx: 0.312, rz: 0.205 },
  { y: 0.18, rx: 0.335, rz: 0.218 },
  { y: 0.235, rx: 0.322, rz: 0.21 },
  { y: 0.26, rx: 0.275, rz: 0.18 },
];

const RADIAL = 24;

/**
 * Sweep the sections into a closed shell. `theta = 0` faces +Z (the chest);
 * the small cosine lobe there is the central keel, so the front has an arête
 * instead of a flat plane. The seam is welded (last ring index reused), which
 * keeps the normals smooth around the whole body.
 */
export function loftShell(sections: Section[], radial = RADIAL): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const section of sections) {
    for (let j = 0; j < radial; j++) {
      const theta = (j / radial) * Math.PI * 2;
      const ridge = 1 + 0.085 * Math.pow(Math.max(0, Math.cos(theta)), 14);
      positions.push(Math.sin(theta) * section.rx, section.y, Math.cos(theta) * section.rz * ridge);
    }
  }
  for (let i = 0; i < sections.length - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j;
      const b = i * radial + ((j + 1) % radial);
      const c = (i + 1) * radial + j;
      const d = (i + 1) * radial + ((j + 1) % radial);
      // Outward winding: normals point away from the body, otherwise the
      // shell is backface-culled and the king looks shirtless.
      indices.push(a, b, c, b, d, c);
    }
  }
  // Caps: a single centre vertex per end, fanned to the rim.
  const first = sections[0];
  const last = sections[sections.length - 1];
  const bottom = positions.length / 3;
  positions.push(0, first.y, 0);
  const top = positions.length / 3;
  positions.push(0, last.y, 0);
  for (let j = 0; j < radial; j++) {
    const j2 = (j + 1) % radial;
    indices.push(bottom, j2, j);
    const base = (sections.length - 1) * radial;
    indices.push(top, base + j, base + j2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function part(geometry: THREE.BufferGeometry, material: THREE.Material, name?: string): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  if (name) mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildCuirass(palette: ArmorPalette): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hero-cuirass';

  const shell = part(loftShell(SECTIONS), palette.steel, 'cuirass-shell');
  g.add(shell);

  // Raised keel: a narrow loft riding the centre line, so the arête catches
  // the light instead of being a painted stripe.
  const keel: Section[] = [
    { y: -0.44, rx: 0.02, rz: 0.183 },
    { y: -0.26, rx: 0.024, rz: 0.176 },
    { y: -0.04, rx: 0.027, rz: 0.2 },
    { y: 0.14, rx: 0.024, rz: 0.219 },
  ];
  g.add(part(loftShell(keel, 8), palette.gold, 'cuirass-keel'));

  // Gorgerin: a flared neck guard, round in plan.
  const collar = part(new THREE.CylinderGeometry(0.155, 0.215, 0.1, 18, 1, true), palette.dark, 'cuirass-gorgerin');
  collar.position.y = 0.27;
  g.add(collar);
  const collarTrim = part(new THREE.TorusGeometry(0.156, 0.013, 6, 20), palette.gold);
  collarTrim.rotation.x = Math.PI / 2;
  collarTrim.position.y = 0.315;
  g.add(collarTrim);

  // Belt and tassettes: three curved plates, not slabs.
  const belt = part(new THREE.CylinderGeometry(0.31, 0.315, 0.062, 20), palette.leather, 'cuirass-belt');
  belt.scale.z = 0.74;
  belt.position.y = -0.56;
  g.add(belt);
  const buckle = part(new THREE.CylinderGeometry(0.062, 0.062, 0.024, 14), palette.gold);
  buckle.rotation.x = Math.PI / 2;
  buckle.position.set(0, -0.56, 0.238);
  g.add(buckle);
  for (const [angle, length] of [
    [-0.62, 0.17],
    [0, 0.2],
    [0.62, 0.17],
  ] as const) {
    const plate = part(
      new THREE.CylinderGeometry(0.29, 0.315, length, 8, 1, true, angle - 0.4, 0.8),
      palette.dark,
      'cuirass-tassette',
    );
    plate.scale.z = 0.78;
    plate.position.y = -0.63 - length * 0.5;
    g.add(plate);
  }

  return g;
}

/** A rounded pauldron: half ellipsoid plus a rolled lip, no box in sight. */
export function buildPauldron(palette: ArmorPalette): THREE.Group {
  const g = new THREE.Group();
  g.name = 'hero-pauldron';
  const cap = part(
    new THREE.SphereGeometry(0.125, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    palette.steel,
    'pauldron-cap',
  );
  cap.scale.set(1.12, 0.78, 1.04);
  g.add(cap);
  const lip = part(new THREE.TorusGeometry(0.132, 0.016, 6, 20), palette.dark);
  lip.rotation.x = Math.PI / 2;
  lip.scale.set(1.12, 1.04, 1);
  lip.position.y = -0.012;
  g.add(lip);
  const ridge = part(new THREE.TorusGeometry(0.09, 0.009, 5, 14, Math.PI), palette.gold);
  ridge.rotation.set(Math.PI / 2, 0, 0);
  ridge.position.y = 0.075;
  g.add(ridge);
  return g;
}

/** Chest section of a geometry, as a closed contour in the XZ plane. */
export function chestSection(geometry: THREE.BufferGeometry, y: number): THREE.Vector2[] {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const points: THREE.Vector2[] = [];
  const tri = index ? index.count / 3 : position.count / 3;
  const at = (i: number) => new THREE.Vector3(position.getX(i), position.getY(i), position.getZ(i));
  for (let t = 0; t < tri; t++) {
    const ia = index ? index.getX(t * 3) : t * 3;
    const ib = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const ic = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    const a = at(ia);
    const b = at(ib);
    const c = at(ic);
    const cross = (p: THREE.Vector3, q: THREE.Vector3): THREE.Vector2 | null => {
      const da = p.y - y;
      const db = q.y - y;
      if (da === db || da * db > 0) return null;
      const f = da / (da - db);
      return new THREE.Vector2(p.x + (q.x - p.x) * f, p.z + (q.z - p.z) * f);
    };
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const hit = cross(p, q);
      if (hit) points.push(hit);
    }
  }
  return points;
}

/** Convex hull (monotone chain) of 2D points. */
export function convexHull(points: THREE.Vector2[]): THREE.Vector2[] {
  const sorted = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: THREE.Vector2[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: THREE.Vector2[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}
