import * as THREE from 'three';
import type { BuildingType } from '../../types';
import {
  GeoBuilder,
  MAT,
  addBarrel,
  addCrate,
  addCrenellations,
  addEave,
  addFlag,
  addPine,
  addRock,
  addRoundTree,
  addTimberFrame,
  addTorch,
  addWindow,
  markShadows,
} from './materials';

const prototypes = new Map<string, THREE.Group>();

// Cream foundation instead of mud: every building in the references sits on a
// pale sand patch, which is half of why their camps read as clean and bright.
const plotBase = new THREE.MeshStandardMaterial({ color: 0xdcc79c, roughness: 1 });
function base(b: GeoBuilder, radius = 43, material: THREE.Material = plotBase): void {
  b.cylinder(radius, radius * 1.06, 1.4, material, [0, 0.7, 0], 24);
}

function towerBody(b: GeoBuilder, radius: number, height: number, stone = true, top = true): void {
  const mat = stone ? MAT.stone : MAT.wood;
  b.cylinder(radius, radius * 1.12, height, mat, [0, height / 2 + 2, 0], stone ? 12 : 8);
  if (top) {
    b.cylinder(radius * 1.25, radius * 1.1, 4, stone ? MAT.stoneLight : MAT.woodDark, [0, height + 3, 0], 12);
    addCrenellations(b, 0, height + 8, 0, radius * 2.5, radius * 0.5, stone ? MAT.stone : MAT.woodDark, 4);
  }
}

function addTowerRoof(b: GeoBuilder, radius: number, y: number, material = MAT.tile): void {
  b.cone(radius * 1.55, radius * 1.3, material, [0, y, 0], 12);
  b.cylinder(0.6, 0.8, 12, MAT.ironDark, [0, y + radius * 0.85, 0], 6);
  b.box(12, 7, 0.8, MAT.clothRed, [6, y + radius * 1.12, 0]);
}

function addFieldRows(b: GeoBuilder, count: number, width: number): void {
  for (let i = 0; i < count; i++) {
    const z = -width / 2 + i * (width / Math.max(1, count - 1));
    b.box(width, 1.2, 4.4, MAT.dirt, [0, 1.4, z]);
    for (let j = -2; j <= 2; j++) {
      b.box(2.2, 3.2, 1.2, MAT.leaves, [j * (width / 6), 3.4, z]);
    }
  }
}

function addWindmill(b: GeoBuilder, x: number, y: number, z: number, size = 1): void {
  b.cylinder(5 * size, 8 * size, 32 * size, MAT.plaster, [x, y + 16 * size, z], 10);
  b.cone(10 * size, 12 * size, MAT.thatch, [x, y + 38 * size, z], 10);
  // Four sails, permanently visible in the silhouette.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    b.box(2 * size, 20 * size, 1.5 * size, MAT.woodDark, [x + Math.sin(a) * 8 * size, y + 30 * size + Math.cos(a) * 8 * size, z + 9 * size], [0, 0, a]);
  }
}

function addBuilding(type: BuildingType, tier: number, branch: number): GeoBuilder {
  const b = new GeoBuilder();
  const t = Math.max(1, Math.min(5, tier));
  switch (type) {
    case 'archers': {
      base(b, 38);
      if (t === 1) {
        // A tall, narrow stone watchtower with a red conical roof: reads as a
        // tower from any angle, unlike the squat shed of the first pass.
        b.cylinder(13.5, 16, 5, MAT.stoneDark, [0, 2.5, 0], 12);
        b.cylinder(10.5, 12.5, 38, MAT.stone, [0, 24, 0], 12);
        b.cylinder(14, 14, 3, MAT.stoneLight, [0, 43, 0], 12);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          b.box(4.6, 6, 1.3, MAT.wood, [Math.cos(a) * 13, 47, Math.sin(a) * 13], [0, -a, 0]);
        }
        b.cone(15.5, 18, MAT.tile, [0, 58, 0], 12);
        b.cylinder(1.4, 1.4, 9, MAT.woodDark, [0, 70, 0], 6);
        addFlag(b, 0, 0, 76, MAT.clothRed);
        b.box(6, 12, 1.4, MAT.woodDark, [0, 9, 12.4]);
        addWindow(b, 0, 28, 11.6, 4, 6);
        addTorch(b, -14, 15);
      } else if (t === 2) {
        towerBody(b, 15, 40);
        b.cylinder(19, 16, 3, MAT.woodDark, [0, 39, 0], 12);
        b.box(18, 3, 18, MAT.wood, [0, 42, 0]);
        addFlag(b, -12, -10, 32, MAT.clothRed);
      } else if (t === 3) {
        towerBody(b, 17, 56);
        b.cylinder(22, 19, 5, MAT.stoneLight, [0, 52, 0], 12);
        addCrenellations(b, 0, 59, 0, 42, 7, MAT.stoneLight, 6);
        b.box(20, 2.4, 20, MAT.wood, [0, 58, 0]);
        addFlag(b, 15, -15, 40, MAT.clothBlue);
        addTorch(b, -18, 8);
      } else if (t === 4) {
        towerBody(b, 20, 68);
        for (const [x, z] of [[-17, -17], [17, 17]]) {
          b.cylinder(7, 8, 30, MAT.stone, [x, 17, z], 10);
          b.cone(9, 10, MAT.tile, [x, 37, z], 10);
        }
        addTowerRoof(b, 21, 76);
        addFlag(b, -18, 14, 56, MAT.clothRed);
        addFlag(b, 18, -14, 56, MAT.clothBlue);
      } else {
        towerBody(b, 22, 82);
        b.cylinder(29, 24, 5, MAT.stoneLight, [0, 80, 0], 16);
        addCrenellations(b, 0, 88, 0, 52, 8, MAT.stoneLight, 7);
        for (const [x, z] of [[-22, -15], [22, -15], [-22, 17], [22, 17]]) {
          b.cylinder(6, 7, 38, MAT.stone, [x, 21, z], 10);
          b.cone(9, 12, MAT.tileGold, [x, 46, z], 10);
        }
        addTowerRoof(b, 23, 94, MAT.tileGold);
        addFlag(b, -25, -20, 66, MAT.clothBlue);
        addFlag(b, 25, -20, 66, MAT.clothRed);
        addTorch(b, -27, 14);
        addTorch(b, 27, 14);
      }
      if (branch === 1) {
        b.box(24, 3, 8, MAT.woodDark, [0, 41, 17]);
        b.box(16, 2, 3, MAT.ironDark, [0, 44, 17]);
        b.cylinder(1.2, 1.2, 25, MAT.woodDark, [0, 44, 17], 8);
        b.box(3, 3, 20, MAT.ironDark, [0, 45, 26]);
      } else if (branch === 2) {
        b.cylinder(7, 8, 4, MAT.ironDark, [0, 44, 12], 12);
        b.sphere(4.5, MAT.fire, [0, 48, 12], [1, 1.6, 1]);
      }
      break;
    }
    case 'siege': {
      base(b, 44);
      const size = 0.72 + t * 0.2;
      b.box(38 * size, 4, 20, MAT.woodDark, [0, 9, 0]);
      for (const [x, z] of [[-15, -9], [15, -9], [-15, 9], [15, 9]]) {
        b.add(new THREE.CylinderGeometry(7, 7, 3, 12), MAT.woodDark, [x * size, 7, z], [Math.PI / 2, 0, 0]);
        b.cylinder(2.3, 2.3, 2, MAT.ironDark, [x * size, 7, z + 5], 10);
      }
      b.box(4, 28, 4, MAT.wood, [-12, 15, 0]);
      b.box(4, 28, 4, MAT.wood, [12, 15, 0]);
      b.box(30, 3, 5, MAT.wood, [0, 26, 0], [0, 0, t > 3 ? -0.3 : -0.45]);
      b.box(5, 20, 5, MAT.woodDark, [16, 33, 0], [0, 0, 0.65]);
      b.box(16, 5, 16, MAT.woodDark, [-18, 14, 0]);
      if (t >= 3) {
        b.box(11, 11, 11, MAT.stone, [6, 18, 0], [0, 0.3, 0]);
        b.box(4, 22, 2, MAT.woodDark, [18, 28, 0], [0, 0, 0.65]);
      }
      if (t >= 4) {
        b.cylinder(5, 5, 4, MAT.metal, [-17, 24, 0], 12);
        b.add(new THREE.TorusGeometry(8, 1.1, 5, 14), MAT.ironDark, [-17, 24, 0], [Math.PI / 2, 0, 0]);
        b.box(10, 3, 9, MAT.gold, [15, 8, 0]);
      }
      if (t === 5) {
        b.box(45, 3, 24, MAT.woodDark, [0, 2, 0]);
        addFlag(b, -22, 12, 36, MAT.clothRed);
        addFlag(b, 22, -12, 36, MAT.clothBlue);
        b.cone(4, 12, MAT.tileGold, [0, 46, 0], 10);
      }
      break;
    }
    case 'wall': {
      const width = 66;
      if (t <= 2) {
        const h = 18 + t * 5;
        for (let i = -4; i <= 4; i++) {
          b.cylinder(2.2, 2.8, h, MAT.woodDark, [i * 7.3, h / 2 + 1, 0], 6);
          b.cone(3, 5, MAT.woodDark, [i * 7.3, h + 3, 0], 6);
        }
        b.box(width, 3, 3, MAT.wood, [0, h * 0.55, 0]);
        b.box(width, 3, 3, MAT.wood, [0, h * 0.82, 0]);
      } else {
        const h = 25 + t * 5;
        b.box(width, h, 9, MAT.stone, [0, h / 2, 0]);
        addCrenellations(b, 0, h + 2, -2.5, width, 4.5, MAT.stoneLight, 7);
        b.box(width + 3, 3, 12, MAT.stoneLight, [0, h, 0]);
        for (let i = -2; i <= 2; i++) addWindow(b, i * 15, h * 0.55, 4.8, 3, 5);
        if (t >= 4) {
          b.box(15, h + 12, 13, MAT.stone, [0, (h + 12) / 2, 0]);
          addCrenellations(b, 0, h + 13, -3, 15, 4, MAT.stoneLight, 3);
          addFlag(b, 0, 0, h + 18, MAT.clothRed);
        }
        if (t === 5) {
          for (const x of [-24, 24]) {
            b.cylinder(5, 6, h + 12, MAT.stone, [x, (h + 12) / 2, 0], 8);
            b.cone(7, 8, MAT.tileGold, [x, h + 20, 0], 8);
          }
        }
      }
      break;
    }
    case 'barracks': {
      base(b, 45);
      if (t === 1) {
        b.box(26, 6, 20, MAT.woodDark, [0, 3, 0]);
        b.box(29, 10, 23, MAT.clothCream, [0, 12, 0]);
        b.pyramid(33, 12, 27, MAT.clothCream, [0, 22, 0]);
        addFlag(b, 15, -12, 34, MAT.clothRed);
        b.box(3, 12, 3, MAT.woodDark, [0, 6, 11]);
      } else if (t === 2) {
        b.box(34, 16, 22, MAT.wood, [0, 8, 0]);
        b.gable(33, 13, 24, MAT.thatch, [0, 22, 0]);
        addWindow(b, -10, 9, 11.2, 4, 5);
        addWindow(b, 0, 9, 11.2, 4, 5);
        addFlag(b, 19, -11, 32, MAT.clothRed);
        addCrate(b, -22, 12);
      } else if (t === 3) {
        b.box(36, 24, 24, MAT.stone, [0, 12, 0]);
        addEave(b, 36, 24, 24.4);
        b.gable(35, 18, 26, MAT.tile, [0, 33, 0]);
        addCrenellations(b, 0, 26, -11, 36, 5, MAT.stoneLight, 4);
        for (const x of [-11, 0, 11]) addWindow(b, x, 14, 12.2, 4, 6);
        addFlag(b, 21, -10, 44, MAT.clothBlue);
        addTorch(b, -21, 12);
      } else if (t === 4) {
        b.box(40, 28, 28, MAT.stone, [0, 14, 0]);
        b.box(20, 18, 22, MAT.stoneLight, [0, 37, 0]);
        b.gable(21, 13, 24, MAT.tile, [0, 53, 0]);
        addCrenellations(b, 0, 30, -13.5, 40, 5, MAT.stoneLight, 5);
        for (const x of [-15, 15]) {
          b.cylinder(5, 6, 34, MAT.stone, [x, 17, 12], 8);
          b.cone(7, 8, MAT.tile, [x, 39, 12], 8);
        }
        addFlag(b, 22, -13, 56, MAT.clothRed);
        addFlag(b, -22, -13, 56, MAT.clothBlue);
        addCrate(b, 24, 15, 0, 8);
      } else {
        b.box(46, 34, 32, MAT.stone, [0, 17, 0]);
        b.box(26, 22, 26, MAT.stoneLight, [0, 45, 0]);
        b.gable(27, 16, 28, MAT.tileGold, [0, 64, 0]);
        addCrenellations(b, 0, 36, -15.5, 46, 5, MAT.stoneLight, 6);
        for (const [x, z] of [[-20, 14], [20, 14], [-20, -14], [20, -14]]) {
          b.cylinder(5, 7, 42, MAT.stone, [x, 21, z], 10);
          addCrenellations(b, x, 44, z, 12, 5, MAT.stoneLight, 3);
          b.cone(8, 9, MAT.tileGold, [x, 51, z], 10);
        }
        addFlag(b, 25, -15, 72, MAT.clothBlue);
        addFlag(b, -25, 15, 72, MAT.clothRed);
        addTorch(b, -24, 18);
        addTorch(b, 24, 18);
      }
      // Training yard always tells the barracks story.
      b.box(12, 1, 2, MAT.woodDark, [-25, 12, 24], [0, 0, Math.PI / 2]);
      b.box(12, 1, 2, MAT.woodDark, [-25, 12, 24], [0, 0, 0]);
      b.cylinder(5, 7, 8, MAT.thatch, [-25, 16, 24], 8);
      break;
    }
    case 'trap': {
      base(b, 40, MAT.dirt);
      if (t === 1) {
        for (let i = -3; i <= 3; i++) {
          b.cone(1.8, 13, MAT.woodDark, [i * 7, 7, i % 2 === 0 ? -6 : 6], 5);
          b.cone(1.8, 13, MAT.woodDark, [i * 7, 7, i % 2 === 0 ? 8 : -8], 5);
        }
      } else if (t === 2) {
        b.cylinder(27, 30, 2, MAT.dirt, [0, 1, 0], 20);
        b.cylinder(23, 23, 1, MAT.ironDark, [0, 2, 0], 20);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          b.cone(1.5, 9, MAT.ironDark, [Math.cos(a) * 18, 4, Math.sin(a) * 18], 4);
        }
      } else if (t === 3) {
        b.box(46, 4, 34, MAT.ironDark, [0, 3, 0]);
        b.add(new THREE.TorusGeometry(15, 4, 6, 16), MAT.ironDark, [0, 7, 0], [Math.PI / 2, 0, 0]);
        b.sphere(7, MAT.fire, [0, 9, 0], [1.2, 0.6, 1.2]);
        addTorch(b, -22, -14);
        addTorch(b, 22, 14);
      }
      if (t >= 4) {
        b.box(50, 2, 3, MAT.woodDark, [0, 8, -17]);
        b.box(3, 20, 3, MAT.woodDark, [-24, 8, -17]);
        b.box(3, 20, 3, MAT.woodDark, [24, 8, -17]);
        b.sphere(8, MAT.fire, [0, 13, 0], [1.2, 0.8, 1.2]);
        b.cylinder(10, 12, 5, MAT.ironDark, [0, 5, 0], 12);
      }
      if (t === 5) {
        b.add(new THREE.TorusGeometry(24, 1.1, 5, 24), MAT.gold, [0, 12, 0], [Math.PI / 2, 0, 0]);
        b.sphere(5, MAT.fire, [0, 18, 0], [1, 1.8, 1]);
      }
      break;
    }
    case 'mage': {
      base(b, 40);
      const height = 38 + t * 9;
      b.cylinder(13 + t, 16 + t, height, t >= 3 ? MAT.stone : MAT.wood, [0, height / 2 + 2, 0], 12);
      b.cylinder(18 + t, 14 + t, 4, MAT.stoneLight, [0, height + 3, 0], 12);
      b.cone(20 + t, 12 + t * 1.4, t >= 4 ? MAT.tileBlue : MAT.clothPurple, [0, height + 12, 0], 10);
      for (let i = 0; i < Math.min(4, t); i++) {
        const a = (i / 4) * Math.PI * 2 + t;
        b.add(new THREE.OctahedronGeometry(3.4 + t * 0.3, 0), MAT.fire, [Math.cos(a) * (20 + t), height - 7 + i * 5, Math.sin(a) * (20 + t)]);
      }
      if (t >= 2) {
        b.add(new THREE.TorusGeometry(22 + t, 1.2, 4, 20), MAT.window, [0, height + 5, 0], [Math.PI / 2.2, 0, 0]);
        addWindow(b, 0, 17, 13 + t, 4, 7);
      }
      if (t >= 3) {
        for (const x of [-20, 20]) {
          b.cylinder(5, 6, 22, MAT.stone, [x, 11, 5], 8);
          b.sphere(2.5, MAT.window, [x, 24, 5]);
        }
      }
      if (t >= 4) addFlag(b, 0, -22, 52 + t * 4, MAT.clothPurple);
      if (t === 5) {
        b.add(new THREE.TorusGeometry(30, 1.4, 5, 26), MAT.gold, [0, height + 15, 0], [Math.PI / 2, 0, 0]);
        b.sphere(4, MAT.fire, [0, height + 26, 0], [1, 1.8, 1]);
      }
      break;
    }
    case 'forge': {
      base(b, 42);
      if (t === 1) {
        b.box(24, 16, 18, MAT.woodDark, [0, 8, 0]);
        b.gable(25, 10, 20, MAT.thatch, [0, 21, 0]);
        b.box(5, 18, 5, MAT.stoneDark, [9, 25, -4]);
        b.box(10, 4, 7, MAT.ironDark, [-6, 7, 11]);
      } else {
        b.box(28 + t * 2, 20 + t * 2, 20 + t, MAT.wood, [0, 10 + t, 0]);
        addEave(b, 28 + t * 2, 20 + t, 20 + t * 2);
        b.gable(29 + t * 2, 13, 22 + t, t >= 4 ? MAT.tile : MAT.thatch, [0, 20 + t * 2, 0]);
        b.box(7, 26 + t * 5, 7, MAT.stone, [11, 18 + t * 2, -5]);
        addWindow(b, -7, 10 + t, 11 + t, 4, 5);
        b.box(12, 4, 8, MAT.ironDark, [-8, 7, 12]);
        b.sphere(3.4, MAT.fire, [-8, 10, 12], [1.4, 0.7, 1]);
        addCrate(b, 20, 12);
        addBarrel(b, -21, -7);
      }
      if (t >= 3) {
        b.box(22, 3, 12, MAT.woodDark, [0, 6, 20]);
        b.cylinder(5, 6, 14, MAT.stoneDark, [18, 7, -15], 10);
        b.sphere(8, MAT.fire, [18, 16, -15], [1.2, 0.8, 1.2]);
      }
      if (t >= 4) {
        b.box(8, 18, 8, MAT.stone, [-18, 9, -13]);
        b.gable(12, 7, 12, MAT.tile, [-18, 20, -13]);
        addFlag(b, 18, 16, 34, MAT.clothRed);
      }
      if (t === 5) {
        b.add(new THREE.TorusGeometry(11, 1, 4, 16), MAT.gold, [0, 13, 14], [Math.PI / 2, 0, 0]);
        b.sphere(4, MAT.fire, [0, 38, -5], [1, 1.8, 1]);
      }
      break;
    }
    case 'chapel': {
      base(b, 40);
      const stone = t >= 3 ? MAT.stone : MAT.wood;
      b.box(26 + t * 2, 20 + t * 3, 32 + t * 2, stone, [0, 10 + t * 1.5, 0]);
      b.gable(27 + t * 2, 16 + t * 2, 34 + t * 2, t >= 4 ? MAT.tileBlue : MAT.tile, [0, 20 + t * 3, 0]);
      b.box(10, 46 + t * 5, 10, stone, [0, 23 + t * 2.5, -16]);
      b.cone(10, 18 + t * 2, t >= 4 ? MAT.tileGold : MAT.tile, [0, 46 + t * 5, -16], 8);
      b.box(1.2, 8 + t, 1.2, MAT.gold, [0, 58 + t * 5, -16]);
      b.box(5, 1.2, 1.2, MAT.gold, [0, 60 + t * 5, -16]);
      addWindow(b, 0, 16 + t, 16.2 + t, 3, 8);
      addWindow(b, -9, 16 + t, 16.2 + t, 2.5, 6);
      addWindow(b, 9, 16 + t, 16.2 + t, 2.5, 6);
      if (t >= 3) {
        for (const x of [-16, 16]) {
          b.cylinder(4, 5, 24, stone, [x, 12, 2], 8);
          b.cone(6, 8, MAT.tile, [x, 28, 2], 8);
        }
      }
      if (t >= 4) addFlag(b, 14, 12, 44, MAT.clothCream);
      if (t === 5) {
        b.add(new THREE.TorusGeometry(22, 0.8, 4, 24), MAT.gold, [0, 9, 0], [Math.PI / 2, 0, 0]);
        b.sphere(3, MAT.window, [0, 52, 20]);
      }
      break;
    }
    case 'farm': {
      base(b, 46, MAT.dirt);
      addFieldRows(b, 3 + t, 66);
      b.box(20 + t * 2, 14 + t * 2, 18 + t, MAT.plaster, [20, 7 + t, -20]);
      addTimberFrame(b, 20 + t * 2, 14 + t * 2, 18 + t, 0, 20, -20);
      addEave(b, 20 + t * 2, 18 + t, 14 + t * 2, MAT.woodDark, 20, -20);
      b.gable(21 + t * 2, 10, 20 + t, MAT.thatch, [20, 17 + t * 2, -20]);
      b.box(4, 10, 4, MAT.stoneDark, [27, 24 + t * 2, -23]);
      if (t >= 2) addWindmill(b, -22, 0, -20, 0.72 + t * 0.09);
      if (t >= 3) {
        b.box(12, 12, 10, MAT.wood, [31, 6, 17]);
        b.gable(13, 8, 11, MAT.thatch, [31, 15, 17]);
        addBarrel(b, 24, 20, 0, 6);
      }
      if (t >= 4) {
        for (let i = 0; i < 3; i++) {
          b.sphere(5, MAT.thatch, [-25 + i * 9, 4, 23], [1, 0.65, 1]);
          b.cylinder(0.6, 0.6, 8, MAT.woodDark, [-25 + i * 9, 7, 23], 4);
        }
        addFlag(b, -32, -28, 32, MAT.clothGreen);
      }
      if (t === 5) {
        b.box(24, 18, 20, MAT.stone, [-26, 9, -12]);
        b.gable(25, 12, 22, MAT.tileGold, [-26, 23, -12]);
        addTorch(b, 32, 2);
      }
      break;
    }
    case 'mine': {
      base(b, 46);
      b.box(50 + t * 2, 22 + t * 3, 25 + t, MAT.woodDark, [0, 10, 0]);
      b.box(20, 24 + t * 3, 42 + t * 2, MAT.woodDark, [0, 12, 6]);
      b.box(14 + t, 15 + t, 24, MAT.ironDark, [0, 8, 11]);
      b.box(2, 26 + t * 3, 45 + t * 2, MAT.wood, [-14, 16, 4]);
      b.box(2, 26 + t * 3, 45 + t * 2, MAT.wood, [14, 16, 4]);
      b.box(30, 2, 2, MAT.wood, [0, 28 + t * 3, 4]);
      for (let i = 0; i < 3 + t; i++) {
        b.box(6, 4, 6, MAT.gold, [-18 + i * 7, 3, 24]);
        b.box(4, 3, 5, MAT.gold, [-17 + i * 7, 6.5, 25]);
      }
      b.box(16, 8, 20, MAT.ironDark, [26, 5, 17]);
      b.box(10, 3, 12, MAT.woodDark, [26, 10, 17]);
      if (t >= 2) {
        b.box(2, 2, 50, MAT.ironDark, [-7, 1.5, 18]);
        b.box(2, 2, 50, MAT.ironDark, [7, 1.5, 18]);
      }
      if (t >= 3) {
        b.cylinder(8, 10, 12, MAT.woodDark, [27, 12, -16], 8);
        b.gable(13, 8, 13, MAT.thatch, [27, 20, -16]);
      }
      if (t >= 4) addFlag(b, -25, -12, 42, MAT.clothRed);
      if (t === 5) {
        b.cylinder(6, 8, 30, MAT.stone, [34, 15, -4], 8);
        b.cone(8, 10, MAT.tileGold, [34, 34, -4], 8);
        b.sphere(4, MAT.window, [34, 12, 8]);
        addTorch(b, -34, 4);
      }
      break;
    }
    case 'market': {
      base(b, 48, MAT.path);
      const stalls = Math.min(3, 1 + t);
      for (let i = 0; i < stalls; i++) {
        const x = (i - (stalls - 1) / 2) * 27;
        b.box(23, 3, 16, MAT.wood, [x, 9, 4]);
        for (const dx of [-10, 10]) {
          for (const dz of [-7, 7]) b.cylinder(1.1, 1.3, 10, MAT.woodDark, [x + dx, 5, 4 + dz], 5);
        }
        b.box(27, 2, 3, MAT.clothRed, [x, 15, -4]);
        b.box(27, 2, 3, MAT.clothCream, [x, 15, 0]);
        b.box(27, 2, 3, MAT.clothRed, [x, 15, 4]);
        addCrate(b, x - 7, 13);
        addBarrel(b, x + 8, 13);
        b.sphere(2.5, i % 2 ? MAT.leaves : MAT.gold, [x, 11, 4]);
      }
      if (t >= 2) {
        b.box(22, 16, 15, MAT.plaster, [0, 8, -27]);
        addTimberFrame(b, 22, 16, 15, 0, 0, -27);
        addEave(b, 22, 15, 16, MAT.woodDark, 0, -27);
        b.gable(23, 10, 16, MAT.tile, [0, 18, -27]);
        addFlag(b, 0, 0, 42, MAT.clothBlue);
      }
      if (t >= 4) {
        addFlag(b, -34, 14, 38, MAT.clothRed);
        addFlag(b, 34, 14, 38, MAT.clothBlue);
        b.cylinder(8, 10, 4, MAT.stone, [0, 2, 28], 12);
        b.add(new THREE.TorusGeometry(6, 1, 4, 12), MAT.gold, [0, 5, 28], [Math.PI / 2, 0, 0]);
      }
      if (t === 5) {
        b.box(70, 3, 5, MAT.clothRed, [0, 9, 28]);
        b.box(5, 18, 5, MAT.woodDark, [-34, 9, 28]);
        b.box(5, 18, 5, MAT.woodDark, [34, 9, 28]);
        b.sphere(3, MAT.fire, [0, 38, 0], [1, 2, 1]);
      }
      break;
    }
    case 'tavern': {
      base(b, 44);
      b.box(34 + t * 2, 22 + t * 2, 26 + t, MAT.plaster, [0, 11 + t, 0]);
      addTimberFrame(b, 34 + t * 2, 22 + t * 2, 26 + t, 0);
      addEave(b, 34 + t * 2, 26 + t, 22 + t * 2);
      b.gable(35 + t * 2, 15 + t, 28 + t, t >= 4 ? MAT.tile : MAT.thatch, [0, 22 + t * 2, 0]);
      b.box(30, 3, 3, MAT.woodDark, [0, 9, 14]);
      addWindow(b, -10, 13, 14.1, 4, 6);
      addWindow(b, 10, 13, 14.1, 4, 6);
      b.box(13, 8, 3, MAT.wood, [0, 6, 14]);
      b.box(16, 2, 4, MAT.woodDark, [0, 12, 15]);
      b.cylinder(0.6, 0.8, 16, MAT.ironDark, [-17, 26, 13], 5);
      b.box(12, 8, 1, MAT.clothCream, [-22, 25, 13]);
      addBarrel(b, 23, 13);
      addBarrel(b, 30, 8);
      addCrate(b, -24, -12);
      if (t >= 2) b.box(8, 14, 8, MAT.stone, [18, 18, -10]);
      if (t >= 3) {
        b.gable(20, 12, 28, MAT.tile, [-10, 15, -16]);
        b.box(17, 10, 18, MAT.plaster, [-10, 8, -16]);
        addWindow(b, -10, 11, -7.1, 3, 4);
      }
      if (t >= 4) addFlag(b, 22, 16, 40, MAT.clothRed);
      if (t === 5) {
        b.cylinder(9, 11, 24, MAT.stone, [0, 12, -24], 10);
        b.cone(11, 12, MAT.tileGold, [0, 30, -24], 10);
        addTorch(b, -24, 14);
        addTorch(b, 24, 14);
      }
      break;
    }
    case 'stable': {
      base(b, 48, MAT.dirt);
      const fences = [24, 33, 46];
      for (let i = 0; i < fences.length; i++) {
        const r = fences[i];
        const count = 8 + i * 2;
        for (let j = 0; j < count; j++) {
          const a = (j / count) * Math.PI * 2;
          b.cylinder(0.9, 1.2, 10, MAT.woodDark, [Math.cos(a) * r, 5, Math.sin(a) * r], 5);
        }
        b.add(new THREE.TorusGeometry(r, 0.7, 3, 20), MAT.wood, [0, 7, 0], [Math.PI / 2, 0, 0]);
      }
      b.box(22 + t * 2, 15 + t, 18, MAT.wood, [-23, 7 + t, -22]);
      b.gable(23 + t * 2, 11, 19, MAT.thatch, [-23, 17 + t, -22]);
      b.box(4, 9, 22, MAT.plaster, [20, 8, -18]);
      if (t >= 2) {
        // A simple horse silhouette makes the stable legible from above.
        b.box(16, 7, 6, MAT.woodDark, [0, 9, 6]);
        b.box(3, 10, 4, MAT.woodDark, [8, 15, 6], [0, 0, -0.3]);
        b.box(2, 8, 2, MAT.woodDark, [-6, 4, 4]);
        b.box(2, 8, 2, MAT.woodDark, [-6, 4, 8]);
        b.box(2, 8, 2, MAT.woodDark, [5, 4, 4]);
        b.box(2, 8, 2, MAT.woodDark, [5, 4, 8]);
      }
      if (t >= 3) addRoundTree(b, 30, 20, 0.55);
      if (t >= 4) {
        b.box(34, 3, 3, MAT.clothCream, [0, 16, -22]);
        addFlag(b, -33, -22, 34, MAT.clothGreen);
      }
      if (t === 5) {
        b.cylinder(8, 10, 20, MAT.stone, [28, 10, 24], 8);
        b.cone(10, 10, MAT.tileGold, [28, 25, 24], 8);
        addTorch(b, -30, 20);
      }
      break;
    }
    case 'flag': {
      base(b, 26);
      const count = 1 + Math.min(4, t - 1);
      for (let i = 0; i < count; i++) {
        const x = (i - (count - 1) / 2) * 17;
        addFlag(b, x, 0, 28 + t * 4, i % 2 ? MAT.clothBlue : MAT.clothRed);
        if (i > 0) b.cylinder(3, 4, 4, MAT.stoneLight, [x, 2, 0], 8);
      }
      if (t >= 4) {
        b.cylinder(6, 8, 6, MAT.stone, [0, 3, 0], 10);
        b.sphere(2.5, MAT.gold, [0, 34, 0], [1, 1, 1]);
      }
      if (t === 5) b.add(new THREE.TorusGeometry(13, 1, 4, 16), MAT.gold, [0, 8, 0], [Math.PI / 2, 0, 0]);
      break;
    }
    case 'torch': {
      base(b, 24);
      b.cylinder(3, 4, 8, MAT.stone, [0, 4, 0], 8);
      b.cylinder(1.2, 2, 22 + t * 2, MAT.woodDark, [0, 14 + t, 0], 6);
      b.add(new THREE.TorusGeometry(4.5, 0.8, 4, 10), MAT.ironDark, [0, 18 + t * 2, 0], [Math.PI / 2, 0, 0]);
      b.sphere(4 + t * 0.4, MAT.fire, [0, 24 + t * 2.4, 0], [1, 1.9, 1]);
      if (t >= 3) {
        b.box(2, 6, 2, MAT.ironDark, [-5, 24 + t, 0], [0, 0, -0.5]);
        b.box(2, 6, 2, MAT.ironDark, [5, 24 + t, 0], [0, 0, 0.5]);
      }
      if (t >= 4) b.add(new THREE.TorusGeometry(8, 0.7, 4, 14), MAT.gold, [0, 28 + t, 0], [Math.PI / 2, 0, 0]);
      if (t === 5) b.sphere(3, MAT.window, [0, 38, 0], [1, 1.6, 1]);
      break;
    }
    case 'garden': {
      base(b, 48, MAT.leavesDark);
      for (let i = 0; i < 5 + t; i++) {
        const a = (i / (5 + t)) * Math.PI * 2;
        const r = 25 + (i % 2) * 10;
        b.sphere(4 + (i % 3), i % 2 ? MAT.leaves : MAT.clothRed, [Math.cos(a) * r, 5, Math.sin(a) * r], [1, 0.65, 1]);
      }
      b.box(4, 2, 40, MAT.dirt, [0, 1.5, 0]);
      b.box(40, 2, 4, MAT.dirt, [0, 1.5, 0]);
      if (t >= 2) addRoundTree(b, -18, -18, 0.65);
      if (t >= 3) {
        b.cylinder(8, 9, 7, MAT.stoneLight, [20, 4, 18], 12);
        b.cylinder(6.3, 6.3, 1, MAT.water, [20, 8, 18], 16);
      }
      if (t >= 4) {
        b.box(3, 14, 3, MAT.stoneLight, [-20, 7, 18]);
        b.sphere(4, MAT.leaves, [-20, 15, 18], [1, 0.8, 1]);
        for (const x of [-32, 32]) b.sphere(3, MAT.clothBlue, [x, 4, 0], [1, 0.6, 1]);
      }
      if (t === 5) {
        b.add(new THREE.TorusGeometry(37, 0.8, 4, 32), MAT.gold, [0, 3, 0], [Math.PI / 2, 0, 0]);
        b.sphere(4, MAT.window, [0, 32, 0]);
      }
      break;
    }
    case 'fountain': {
      base(b, 38, MAT.path);
      const r = 18 + t * 2;
      b.cylinder(r, r + 3, 7, MAT.stoneLight, [0, 3.5, 0], 20);
      b.cylinder(r - 3, r - 3, 1, MAT.water, [0, 7.2, 0], 20);
      b.cylinder(4, 5, 10 + t * 2, MAT.stone, [0, 11 + t, 0], 12);
      b.cylinder(9, 7, 2, MAT.stoneLight, [0, 16 + t * 2, 0], 16);
      b.cylinder(2, 3, 8, MAT.water, [0, 21 + t * 2, 0], 12);
      b.sphere(2.2, MAT.water, [0, 25 + t * 2, 0], [1, 1.6, 1]);
      if (t >= 3) {
        for (const x of [-r, r]) {
          b.cylinder(3, 4, 10, MAT.stone, [x, 5, 0], 8);
          b.sphere(3, MAT.water, [x, 11, 0]);
        }
      }
      if (t >= 4) b.add(new THREE.TorusGeometry(r + 5, 0.7, 4, 28), MAT.gold, [0, 8, 0], [Math.PI / 2, 0, 0]);
      if (t === 5) {
        b.sphere(3, MAT.window, [0, 30, 0]);
        b.add(new THREE.TorusGeometry(8, 0.8, 4, 16), MAT.gold, [0, 26, 0], [Math.PI / 2, 0, 0]);
      }
      break;
    }
    case 'statue': {
      base(b, 30, MAT.path);
      b.box(20 + t * 3, 8 + t * 2, 20 + t * 3, MAT.stoneLight, [0, 4 + t, 0]);
      b.box(14 + t * 2, 3, 14 + t * 2, MAT.stone, [0, 10 + t * 2, 0]);
      const color = t >= 4 ? MAT.gold : t >= 3 ? MAT.stoneLight : MAT.stone;
      b.cylinder(4, 5, 18 + t * 4, color, [0, 19 + t * 3, 0], 10);
      b.sphere(5, color, [0, 31 + t * 4, 0]);
      b.box(2 + t * 0.4, 18 + t * 3, 3, color, [6, 23 + t * 3, 0], [0, 0, -0.2]);
      b.box(10 + t * 2, 2, 2, color, [0, 36 + t * 4, 0]);
      if (t >= 2) b.add(new THREE.TorusGeometry(14, 1, 4, 20), MAT.gold, [0, 12 + t * 2, 0], [Math.PI / 2, 0, 0]);
      if (t >= 4) {
        b.add(new THREE.TorusGeometry(9, 0.7, 4, 14), MAT.gold, [0, 28 + t * 3, 0], [0, 0, Math.PI / 2]);
        b.sphere(2.6, MAT.window, [0, 41 + t * 4, 0]);
      }
      if (t === 5) addFlag(b, -18, 12, 42, MAT.clothPurple);
      break;
    }
  }
  return b;
}

export function buildingModel(type: BuildingType, tier: number, branch = 0): THREE.Group {
  const key = `${type}|${tier}|${branch}`;
  const cached = prototypes.get(key);
  if (cached) return cached.clone(true);
  const model = addBuilding(type, tier, branch).build();
  prototypes.set(key, model);
  return model.clone(true);
}

export function ghostModel(type: BuildingType): THREE.Group {
  const model = buildingModel(type, 1, 0);
  model.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.material = MAT.ghost;
      child.castShadow = false;
      child.receiveShadow = false;
    }
  });
  return model;
}

/** Ten distinct silhouettes, from a camp of tents to the royal fortress. */
export function donjonModel(level: number): THREE.Group {
  const b = new GeoBuilder();
  const lvl = Math.max(1, Math.min(10, level));
  // Keep the wood grain and normal maps, just warm the tint: flat brown
  // materials made the whole fort read as one plastic mass.
  const innerWood = MAT.wood.clone();
  innerWood.color.setHex(0xc79a6a);
  const innerDark = MAT.woodDark.clone();
  innerDark.color.setHex(0x9a6a42);
  // Slate without the clay-tile map: multiplying the dark tile texture by a
  // blue tint turned both keep roofs into black silhouettes at 55°.
  const slate = new THREE.MeshStandardMaterial({ color: 0x6f9bc9, roughness: 0.68, metalness: 0.04, flatShading: true });
  const slateTrim = new THREE.MeshStandardMaterial({ color: 0x4c7098, roughness: 0.7, flatShading: true });
  const innerThatch = MAT.thatch.clone();
  innerThatch.color.setHex(0xd8b98c);
  // A low kerb, not an 8-unit mound: the old platform buried the hero's legs
  // and its stretched cylinder-cap UVs turned the apron into a flat beige ring.
  // It now stops inside the palisade (r=76): the previous r=132 disk painted a
  // chocolate-coloured ring over a third of the screen and buried the grass.
  b.cylinder(66, 72, 1.0, MAT.thatch, [0, 0.5, 0], 32);

  // Three rings of settlement grow around the keep with the dungeon level.
  const houseCount = Math.min(12, Math.max(0, lvl - 2) * 2);
  for (let i = 0; i < houseCount; i++) {
    const a = (i / Math.max(1, houseCount)) * Math.PI * 2 + 0.3;
    const r = 82;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    b.box(22, 17, 16, lvl >= 4 ? MAT.plaster : MAT.wood, [x, 8, z], [0, -a, 0]);
    b.gable(23, 10, 17, lvl >= 6 ? MAT.tile : MAT.thatch, [x, 20, z], -a);
    addWindow(b, x + Math.cos(a) * 8.2, 10, z + Math.sin(a) * 8.2, 3, 4);
  }

  if (lvl === 1) {
    // The first camp is already a small wooden fort: a sharpened palisade, a
    // gatehouse, a watchtower and a proper hall around the central keep.
    const innerGates = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
    // Chunky round posts with real daylight between them, exactly the fence in
    // the Kingshot ad. The old solid log wall was a dark brown dam.
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const gateGap = innerGates.some((gate) => Math.abs(Math.atan2(Math.sin(a - gate), Math.cos(a - gate))) < 0.28);
      if (gateGap) continue;
      const x = Math.cos(a) * 76;
      const z = Math.sin(a) * 76;
      const chord = 2 * 76 * Math.sin(Math.PI / 24) * 1.12;
      const tx = Math.cos(a + Math.PI / 2);
      const tz = Math.sin(a + Math.PI / 2);
      for (const side of [-1, 1]) {
        const px = x + tx * side * chord * 0.28;
        const pz = z + tz * side * chord * 0.28;
        b.cylinder(2.9, 3.7, 24, MAT.wood, [px, 12, pz], 7);
        // Rounded tops, not spikes: the reference fence is friendly, not a
        // row of sharpened stakes.
        b.sphere(3.8, MAT.wood, [px, 24, pz], [1, 0.5, 1]);
      }
      b.box(chord * 0.98, 3, 3, MAT.woodDark, [x, 12, z], [0, -a - Math.PI / 2, 0]);
      b.box(chord * 0.98, 3, 3, MAT.woodDark, [x, 23, z], [0, -a - Math.PI / 2, 0]);
    }
    for (const side of [-1, 1]) {
      b.cylinder(3.4, 4.4, 38, MAT.woodDark, [side * 17, 19, 76], 7);
      b.cone(5.2, 8, MAT.thatch, [side * 17, 42, 76], 7);
    }
    b.box(38, 3.4, 5, MAT.woodDark, [0, 32, 76]);
    b.gable(42, 10, 7, MAT.thatch, [0, 34, 76]);
    // Gate leaves are thrown open, so the road visibly leads into the fort.
    b.box(14, 16, 1.7, MAT.wood, [-23, 8, 79], [0, 0.68, 0]);
    b.box(14, 16, 1.7, MAT.wood, [23, 8, 79], [0, -0.68, 0]);
    for (const gate of [0, Math.PI, Math.PI * 1.5]) {
      const gx = Math.cos(gate) * 76;
      const gz = Math.sin(gate) * 76;
      const tx = Math.cos(gate + Math.PI / 2);
      const tz = Math.sin(gate + Math.PI / 2);
      for (const side of [-1, 1]) {
        b.cylinder(2.8, 3.6, 25, MAT.woodDark, [gx + tx * side * 14, 12.5, gz + tz * side * 14], 6);
        b.cone(4, 7, MAT.thatch, [gx + tx * side * 14, 27.5, gz + tz * side * 14], 6);
      }
      b.box(32, 3, 4.5, MAT.woodDark, [gx, 22, gz], [0, -gate - Math.PI / 2, 0]);
      b.gable(35, 7, 5.5, MAT.thatch, [gx, 24, gz], -gate - Math.PI / 2);
    }
    addFlag(b, -18, 70, 43, MAT.clothRed);
    addFlag(b, 18, 70, 43, MAT.clothBlue);
    addTorch(b, -30, 78, 2);
    addTorch(b, 30, 78, 2);

    // A hall attached to the keep, with a real roof, windows and chimney.
    b.box(44, 4, 30, MAT.stoneDark, [0, 3, -30]);
    b.box(40, 16, 26, MAT.wood, [0, 11, -30]);
    b.gable(45, 14, 30, slate, [0, 19, -30]);
    b.box(12, 14, 2, MAT.woodDark, [0, 9, -16.6]);
    addWindow(b, -13, 11, -16.4, 4, 5);
    addWindow(b, 13, 11, -16.4, 4, 5);
    b.cylinder(4.2, 5.2, 17, MAT.stoneDark, [-15, 26, -38], 6);
    b.cylinder(2.8, 4.4, 3, MAT.stone, [-15, 35, -38], 6);
    for (const x of [-18, -6, 6, 18]) b.box(2.4, 18, 2, MAT.woodDark, [x, 12, -16.2]);

    // Central keep. The old round timber drum with a cone hat read as a
    // mushroom under the 55° camera; a square half-timbered tower with a steep
    // cross-gabled roof, a balcony and a banner reads as the seat of power.
    b.box(34, 10, 34, MAT.stoneDark, [0, 5, 0]);
    b.box(30, 56, 30, MAT.plaster, [0, 38, 0]);
    addTimberFrame(b, 30, 56, 30, 10);
    b.box(37, 3, 37, MAT.woodDark, [0, 67, 0]);
    addCrenellations(b, 0, 70, 0, 36, 3.2, MAT.woodDark, 6);
    b.gable(38, 24, 36, slate, [0, 69, 0]);
    b.gable(33, 20, 38, slate, [0, 69, 0], Math.PI / 2);
    // Shingle rows: a flat blue prism read as a plastic toy roof; three battens
    // per slope give it the crafted, banded look of the references.
    for (const t of [0.3, 0.56, 0.82]) {
      const y = 69 + 24 * t;
      const z = 18 * (1 - t);
      b.box(38, 1.4, 2.2, slateTrim, [0, y + 0.6, z + 0.9]);
      b.box(38, 1.4, 2.2, slateTrim, [0, y + 0.6, -z - 0.9]);
    }
    // A gold ridge line catches the light and separates the two slate slopes.
    b.box(42, 1.4, 2.4, MAT.gold, [0, 93, 0]);
    b.box(2.4, 1.4, 42, MAT.gold, [0, 89, 0]);
    b.box(11, 19, 2.4, MAT.woodDark, [0, 19, 15.6]);
    b.box(13, 2, 3, MAT.woodDark, [0, 29, 16.2]);
    addWindow(b, -9.5, 45, 15.4, 5, 8);
    addWindow(b, 9.5, 45, 15.4, 5, 8);
    addWindow(b, 0, 45, 15.4, 5, 8);
    for (const side of [-1, 1]) {
      b.box(0.8, 8, 5, MAT.window, [side * 15.2, 45, 0]);
      b.box(2.4, 1.2, 6.2, MAT.woodDark, [side * 15.4, 49.4, 0]);
      b.box(2.4, 1.2, 6.2, MAT.stoneLight, [side * 15.4, 40.4, 0]);
    }
    b.cylinder(4.2, 4.8, 26, MAT.stoneDark, [-10, 82, -9], 6);
    b.box(6.4, 2.4, 6.4, MAT.stone, [-10, 96, -9]);
    b.cylinder(0.7, 1, 28, MAT.woodDark, [0, 96, 0], 6);
    b.box(11, 7, 0.8, MAT.clothRed, [5.6, 108, 0]);
    b.box(2.4, 2.4, 1.2, MAT.gold, [0, 111, 0]);
    b.box(3.4, 3.4, 3.4, MAT.gold, [0, 70, 16]);

    // Courtyard life: a well with its little roof, a handcart and barrels.
    // The fort is a home, not an empty parade ground.
    b.cylinder(9, 10, 5, MAT.stoneLight, [-36, 2.5, 16], 12);
    b.cylinder(7.2, 7.2, 1, MAT.water, [-36, 4.7, 16], 12);
    for (const sx of [-1, 1]) b.box(2.2, 15, 2.2, MAT.woodDark, [-36 + sx * 8, 11.5, 16]);
    b.gable(22, 7, 10, MAT.thatchDark, [-36, 19, 16]);
    b.box(16, 3, 10, MAT.wood, [28, 7, 46], [0, 0.4, 0]);
    for (const sx of [-1, 1]) {
      b.add(new THREE.CylinderGeometry(4.4, 4.4, 1.8, 10), MAT.woodDark, [28 + sx * 6.4, 5, 46], [0, 0.4, Math.PI / 2]);
    }
    b.cylinder(0.7, 0.7, 16, MAT.woodDark, [34, 12, 40], 5);
    addBarrel(b, -22, 40, 0, 7);
    addBarrel(b, -30, 34, 0, 6);
    addCrate(b, 20, 38, 0, 8);

    // Watchtower, weapon rack, barrels and a working camp fire.
    b.cylinder(9, 12, 44, MAT.wood, [55, 22, -26], 8);
    b.box(24, 3, 22, MAT.wood, [55, 40, -26]);
    for (const x of [-10, 10]) for (const z of [-9, 9]) b.cylinder(2, 3, 20, MAT.wood, [55 + x, 30, -26 + z], 5);
    // tileBlue is a textured material that turns black at this angle; slate is
    // flat and keeps the watchtower roof readable.
    b.cone(16, 12, slate, [55, 49, -26], 8);
    b.cylinder(17, 17, 1.6, MAT.woodDark, [55, 41.5, -26], 10);
    addFlag(b, 55, -26, 59, MAT.clothGreen);
    for (const x of [-38, -34, -30]) b.box(2, 13, 2, MAT.woodDark, [x, 7, -8], [0, 0, x * 0.02]);
    for (const x of [-38, -34, -30]) b.add(new THREE.ConeGeometry(1.2, 4, 4), MAT.ironDark, [x, 15, -8]);
    addCrate(b, 31, 27, 1, 9);
    addCrate(b, 39, 22, 1, 7);
    addBarrel(b, -31, 27, 1, 7);
    addBarrel(b, -39, 23, 1, 6);
    b.cylinder(2.4, 3.4, 7, MAT.woodDark, [34, 3.5, -4], 6);
    b.sphere(6, MAT.fire, [34, 7, -4], [1.4, 0.8, 1.4]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.add(new THREE.DodecahedronGeometry(2.8, 0), MAT.stone, [34 + Math.cos(a) * 8, 2, -4 + Math.sin(a) * 8], [0.2, a, 0], [1.3, 0.7, 1]);
    }
    addFlag(b, 0, 0, 92, MAT.clothRed);
  } else {
    const stone = lvl >= 4;
    const wallR = 74;
    const wallH = stone ? 24 + lvl * 2 : 15;
    const material = stone ? MAT.stone : MAT.wood;
    const innerGates = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      // Four gate openings line up with the four invasion roads.
      if (innerGates.some((gate) => Math.abs(Math.atan2(Math.sin(a - gate), Math.cos(a - gate))) < 0.3)) continue;
      // Boxes must run tangentially, otherwise every wall panel points at the
      // keep like a spoke and the ring springs huge gaps.
      b.box(26, wallH, 6, material, [Math.cos(a) * wallR, wallH / 2, Math.sin(a) * wallR], [0, -a - Math.PI / 2, 0]);
      if (i % 3 === 0) b.box(11, wallH + 8, 12, stone ? MAT.stone : MAT.wood, [Math.cos(a) * wallR, (wallH + 8) / 2, Math.sin(a) * wallR], [0, -a - Math.PI / 2, 0]);
    }
    for (const gate of innerGates) {
      const gx = Math.cos(gate) * wallR;
      const gz = Math.sin(gate) * wallR;
      const tx = Math.cos(gate + Math.PI / 2);
      const tz = Math.sin(gate + Math.PI / 2);
      for (const side of [-1, 1]) {
        b.cylinder(4.4, 5.4, wallH + 14, material, [gx + tx * side * 13, (wallH + 14) / 2, gz + tz * side * 13], 8);
        b.cone(6.4, 8, stone ? MAT.tile : MAT.thatch, [gx + tx * side * 13, wallH + 18, gz + tz * side * 13], 8);
      }
      b.box(27, 3.4, 7, material, [gx, wallH + 3, gz], [0, -gate - Math.PI / 2, 0]);
    }
  }

  if (lvl >= 2) {
    const keepH = 48 + lvl * 9;
    const keepW = 44 + lvl * 3;
    b.box(keepW, keepH, keepW, lvl >= 4 ? MAT.stone : MAT.plaster, [0, keepH / 2 + 5, 0]);
    b.box(keepW + 8, 5, keepW + 8, lvl >= 4 ? MAT.stoneLight : MAT.wood, [0, keepH + 6, 0]);
    addCrenellations(b, 0, keepH + 10, 0, keepW + 8, 7, lvl >= 4 ? MAT.stoneLight : MAT.wood, 5);
    if (lvl < 4) {
      // Timber-framed lower floor keeps the early keep from reading as a dark
      // wooden box at the game camera angle.
      for (const x of [-keepW * 0.35, keepW * 0.35]) {
        b.box(3, keepH * 0.7, 2, MAT.woodDark, [x, keepH * 0.4, keepW / 2 + 1]);
      }
      b.box(keepW + 2, 3, 2.4, MAT.woodDark, [0, keepH * 0.3, keepW / 2 + 1]);
    }
    for (let i = 0; i < Math.min(3, lvl - 1); i++) {
      b.box(keepW - 10, keepH * 0.14, 1.4, MAT.window, [0, 18 + i * keepH * 0.22, keepW / 2 + 0.5]);
    }
    b.box(18, 20, 2.4, MAT.woodDark, [0, 15, keepW / 2 + 1.5]);
    b.gable(keepW + 8, 18, keepW + 2, lvl >= 8 ? MAT.tileGold : lvl >= 5 ? MAT.tile : MAT.thatch, [0, keepH + 8, 0]);
    b.cylinder(0.9, 1.2, 26, MAT.ironDark, [0, keepH + 26, keepW * 0.5], 6);
    addFlag(b, 0, keepW * 0.5, keepH + 26, lvl >= 8 ? MAT.clothBlue : MAT.clothRed);

    const towers = Math.min(8, Math.max(0, lvl - 3) * 2);
    for (let i = 0; i < towers; i++) {
      const a = (i / Math.max(1, towers)) * Math.PI * 2 + Math.PI / 4;
      const r = 56;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = 46 + lvl * 6 + (i % 2) * 12;
      b.cylinder(9, 12, h, MAT.stone, [x, h / 2 + 5, z], 10);
      b.cylinder(12, 10, 4, MAT.stoneLight, [x, h + 7, z], 10);
      addCrenellations(b, x, h + 12, z, 20, 4, MAT.stoneLight, 4);
      if (lvl >= 7) b.cone(12, 16, lvl >= 9 ? MAT.tileGold : MAT.tile, [x, h + 23, z], 10);
      if (lvl >= 8) addFlag(b, x, z, h + 18, i % 2 ? MAT.clothRed : MAT.clothBlue);
    }
  }

  // Level-specific crown details.
  if (lvl >= 6) {
    for (const [x, z] of [[-92, -60], [92, -60], [-92, 60], [92, 60]]) addTorch(b, x, z, 4);
  }
  if (lvl >= 7) {
    b.add(new THREE.TorusGeometry(58, 1.8, 5, 32), MAT.stoneLight, [0, 9, 0], [Math.PI / 2, 0, 0]);
  }
  if (lvl >= 9) {
    b.cylinder(7, 9, 24, MAT.stone, [-40, 17, 40], 8);
    b.cone(10, 13, MAT.tileGold, [-40, 35, 40], 8);
    b.cylinder(7, 9, 24, MAT.stone, [40, 17, 40], 8);
    b.cone(10, 13, MAT.tileGold, [40, 35, 40], 8);
  }
  if (lvl === 10) {
    for (const [x, z] of [[-104, 0], [104, 0], [0, -104]]) {
      b.cylinder(8, 10, 60, MAT.stone, [x, 30, z], 10);
      b.cone(12, 18, MAT.tileGold, [x, 69, z], 10);
      addFlag(b, x, z, 86, MAT.clothBlue);
    }
  }
  const group = markGroup(b.build());

  // Correctly-scaled paving on top of the kerb: CircleGeometry UVs are easy
  // to scale, unlike a cylinder cap. The ring around it is packed earth.
  // The paving and the earth ring used to sit 1 cm apart while overlapping:
  // at this camera distance they z-fought into a flickering striped courtyard.
  // Give each layer its own height (above the 1.1 kerb cap) and a depth bias.
  // Flat cream courtyard. Cloning the cobble texture and tinting it always
  // came out dark brown, because the map itself is nearly black.
  const pavingMat = new THREE.MeshStandardMaterial({ color: 0xe7d3a8, roughness: 0.98, metalness: 0 });
  pavingMat.polygonOffset = true;
  pavingMat.polygonOffsetFactor = -1;
  pavingMat.polygonOffsetUnits = -2;
  const paving = new THREE.Mesh(new THREE.CircleGeometry(66, 44), pavingMat);
  paving.rotation.x = -Math.PI / 2;
  paving.position.y = 1.16;
  paving.receiveShadow = true;
  group.add(paving);
  const apronMat = new THREE.MeshStandardMaterial({ color: 0xd4bb8f, roughness: 1, metalness: 0 });
  apronMat.polygonOffset = true;
  apronMat.polygonOffsetFactor = -1;
  apronMat.polygonOffsetUnits = -3;
  const apron = new THREE.Mesh(new THREE.RingGeometry(67, 80, 44), apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = 1.08;
  apron.receiveShadow = true;
  group.add(apron);

  if (lvl === 1) {
    // Warm the first fort's timber independently of the shared base materials.
    const swaps = new Map<THREE.Material, THREE.Material>([
      [MAT.wood, innerWood],
      [MAT.woodDark, innerDark],
      [MAT.thatch, innerThatch],
    ]);
    group.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const replacement = swaps.get(child.material as THREE.Material);
      if (replacement) child.material = replacement;
    });
  }
  return group;
}

function markGroup(group: THREE.Group): THREE.Group {
  markShadows(group, true, true);
  return group;
}
