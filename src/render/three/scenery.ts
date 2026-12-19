import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { prepareForMerge } from './merge';
import { GeoBuilder, MAT, addPine, addRock, addRoundTree } from './materials';
import { approachLanes, distanceToLanes, gateRadius, laneBridge, laneTangentAt, pointToSegment, type ApproachLane } from '../../data/lanes';
import { FOREST_TREE_CLEAR, forestInnerRadius, forestLanes, forestOuterRadius } from '../../data/forest';
import { terrainHalfExtent } from '../../data/spawn-visibility';
import { riverPlan } from '../../data/river';
import { WATER_DEEP, WATER_SHALLOW, waterDisc, waterRibbon, waterSurface } from './water';
import { SLOTS } from '../../data/buildings';
import { makeGrassDetailTexture, makeMeadowTexture, makeSplatTexture } from './groundTexture';
import { ASSETS } from './assets';
import { bakeCrowd } from './actors';
import { villagerPlans, villagerPose, type VillagerPlan } from './villagers';
import { zoneAnchors } from '../../data/zone-anchors';
import { seasonDef, type SeasonId } from '../environment';
import { baileyWallRadius } from '../../data/bailey';
import { HERO_HEIGHT } from '../../data/balance';

type ModelName = 'tree_default' | 'tree_detailed' | 'tree_cone' | 'tree_oak' | 'rock_largeA' | 'rock_largeC' | 'rock_smallA' | 'plant_bushDetailed' | 'grass' | 'stump_round';
type LoadedModel = { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] };

const MODELS: ModelName[] = [
  'tree_default',
  'tree_detailed',
  'tree_cone',
  'tree_oak',
  'rock_largeA',
  'rock_largeC',
  'rock_smallA',
  'plant_bushDetailed',
  'grass',
  'stump_round',
];

/**
 * Flat ground decals share almost the same height, so they need an explicit
 * layer ladder and a depth bias. Without it the road, the plaza, the pond and
 * the snow disc z-fight and flicker against each other at camera distance.
 */
function groundLayer(material: THREE.Material, layer: number): THREE.MeshStandardMaterial {
  const clone = material.clone() as THREE.MeshStandardMaterial;
  clone.polygonOffset = true;
  clone.polygonOffsetFactor = -layer;
  clone.polygonOffsetUnits = -layer * 2;
  return clone;
}

function hash(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

function prepareModel(object: THREE.Object3D): LoadedModel {
  object.updateMatrixWorld(true);
  const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const geometry = prepareForMerge(child.geometry, child.matrixWorld);
    const material = Array.isArray(child.material) ? child.material[0] : child.material;
    const list = groups.get(material) ?? [];
    list.push(geometry);
    groups.set(material, list);
  });
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  for (const [material, list] of groups) {
    const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
    if (!merged) continue;
    merged.computeBoundingBox();
    geometries.push(merged);
    materials.push(material);
    list.forEach((g) => {
      if (g !== merged) g.dispose();
    });
  }
  return { geometries, materials };
}

export class Scenery {
  group = new THREE.Group();
  private props = new THREE.Group();
  private ground: THREE.Group | null = null;
  private groundMap: THREE.Texture | null = null;
  private groundDetail: THREE.Texture | null = null;
  private groundSplat: THREE.Texture | null = null;
  private models = new Map<ModelName, LoadedModel>();
  private ready = false;
  private worldSize = 900;
  // A tiny crowd of villagers circles the fort: one instanced mesh, one draw
  // call, and the camp stops looking like an empty diorama.
  private villagers: THREE.InstancedMesh | null = null;
  private villagerPlanList: VillagerPlan[] | null = null;
  private villagerMatrix = new THREE.Matrix4();
  private villagerQuat = new THREE.Quaternion();
  private villagerPos = new THREE.Vector3();
  private villagerScale = new THREE.Vector3(1, 1, 1);
  private villagerScaleBase = 1;
  /** World positions of the crowd, for the speech bubbles. */
  villagerSpots: { x: number; z: number }[] = [];
  /** F1c — bridge debris, toggled by the keep's damage state. */
  private bridgeAnchor: { x: number; y: number; angle: number } | null = null;
  private bridgeDebris: THREE.Group | null = null;
  /** River centreline, so the tree line never grows in the water. */
  private riverPoints: { x: number; y: number }[] | null = null;
  private dungeon = 1;
  private chapter = 1;
  private season: SeasonId = 'spring';
  private keepX = 450;
  private keepY = 450;
  private loadPromise: Promise<void>;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.group.add(this.props);
    this.loadPromise = this.loadModels();
  }

  private async loadModels(): Promise<void> {
    const loader = new GLTFLoader();
    const base = new URL('models/nature/', document.baseURI).href;
    await Promise.all(
      MODELS.map(async (name) => {
        try {
          const gltf = await loader.loadAsync(`${base}${name}.glb`);
          this.models.set(name, prepareModel(gltf.scene));
        } catch {
          // The procedural fallback still gives a complete scene.
        }
      }),
    );
    this.ready = true;
    this.rebuild(this.worldSize, this.dungeon, this.chapter, this.keepX, this.keepY, this.season);
  }

  private disposeGroup(group: THREE.Group): void {
    group.traverse((child) => {
      if (child instanceof THREE.InstancedMesh) {
        child.geometry.dispose();
        child.dispose();
      } else if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    });
    group.clear();
  }

  rebuild(worldSize: number, dungeon: number, chapter: number, keepX = worldSize / 2, keepY = worldSize / 2, season: SeasonId = 'spring'): void {
    const changed =
      worldSize !== this.worldSize ||
      dungeon !== this.dungeon ||
      chapter !== this.chapter ||
      season !== this.season ||
      Math.abs(keepX - this.keepX) > 0.5 ||
      Math.abs(keepY - this.keepY) > 0.5;
    this.worldSize = worldSize;
    this.dungeon = dungeon;
    this.chapter = chapter;
    this.season = season;
    this.keepX = keepX;
    this.keepY = keepY;
    // Shared foliage materials follow the season (forest belt, reeds, stems).
    const look = seasonDef(season, chapter);
    MAT.leavesDark.color.setHex(look.leavesDark);
    MAT.leaves.color.setHex(look.leaves);
    if (!changed && this.ground) return;
    if (this.ground) {
      this.group.remove(this.ground);
      this.disposeGroup(this.ground);
    }
    if (this.props.children.length) this.disposeGroup(this.props);
    const g = new THREE.Group();
    this.ground = g;
    this.group.add(g);
    this.buildGround(g, worldSize, dungeon, chapter, season);
    this.buildProps(worldSize, dungeon, chapter, season);
    this.buildTufts(worldSize, dungeon, chapter, season);
    this.buildFlowers(worldSize, dungeon, chapter, season);
  }

  /** Hide the baked crowd until a clean villager rig is integrated. */
  hideVillagers(): void {
    if (this.villagers) this.villagers.visible = false;
  }

  /**
   * F1c — broken deck and fallen stones on the bridge when the keep is
   * failing. The bridge itself is merged into the ground mesh, so the damage
   * is new geometry rather than a repaint: a torn rail, two missing planks and
   * rubble on the bank.
   */
  setBridgeDamage(state: 'intact' | 'damaged' | 'ruin'): void {
    const anchor = this.bridgeAnchor;
    if (!anchor) return;
    if (!this.bridgeDebris) {
      const b = new GeoBuilder();
      const { x, y, angle } = anchor;
      const dx = Math.cos(angle);
      const dz = Math.sin(angle);
      const nx = -Math.sin(angle);
      const ny = Math.cos(angle);
      // Readable from the game camera: a torn rail hanging over the deck,
      // missing-plank gap (two long beams), and masonry fallen on the bank.
      b.box(30, 3.4, 5.2, MAT.woodDark, [x + dx * 26, 4.2, y + dz * 26], [0.28, -angle + 0.3, 0.42]);
      b.box(26, 2.8, 4.4, MAT.woodDark, [x - dx * 34, 2.0, y - dz * 34], [0, -angle - 0.5, -0.22]);
      b.box(24, 8, 16, MAT.stoneDark, [x + nx * 42, 4, y + ny * 42], [0.2, -angle, 0.1]);
      b.box(16, 6, 12, MAT.stoneDark, [x - nx * 38, 3, y - ny * 38], [0, -angle + 0.4, -0.15]);
      b.box(4.2, 14, 4.2, MAT.woodDark, [x + dx * 38, 7, y + dz * 38], [0.5, -angle, 0.5]);
      b.box(12, 4, 30, MAT.woodDark, [x + nx * 18, 1.2, y + ny * 18], [0.2, -angle + 0.9, 0.1]);
      this.bridgeDebris = b.build(false, true);
      this.bridgeDebris.userData.scaleAudit = 'debris';
      this.props.add(this.bridgeDebris);
    }
    this.bridgeDebris.visible = state !== 'intact';
  }

  /** Villagers looping the fort: pure costume, no gameplay weight. */
  updateVillagers(time: number, cx: number, cz: number): void {
    if (!this.villagers) {
      // Real cooked-pose peasants instead of blue boxes with straw hats: the
      // crowd is one baked skinned geometry, so it stays at one draw call.
      const crowd = bakeCrowd('rogue_hooded') ?? bakeCrowd('rogue');
      let mesh: THREE.InstancedMesh | null = null;
      if (crowd) {
        mesh = new THREE.InstancedMesh(crowd.geometry, crowd.material, 14);
        this.villagerScaleBase = 27 / Math.max(0.1, crowd.height);
      } else {
        const geo = new THREE.BoxGeometry(7, 16, 5).translate(0, 8, 0);
        const mat = new THREE.MeshStandardMaterial({ color: 0x4a4438, roughness: 0.95 });
        mesh = new THREE.InstancedMesh(geo, mat, 14);
        this.villagerScaleBase = 1;
      }
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      // C3 — four trades at work, one instanced crowd: woodcutters west,
      // farmers east, miners south, smiths north, each on its own closed
      // waypoint loop with a pause at the job.
      this.villagerPlanList = villagerPlans(cx, cz, this.worldSize);
      mesh.count = this.villagerPlanList.length;
      this.villagers = mesh;
    }
    const mesh = this.villagers;
    const plans = this.villagerPlanList ?? (this.villagerPlanList = villagerPlans(cx, cz, this.worldSize));
    for (let i = 0; i < plans.length; i++) {
      const plan = plans[i];
      const pose = villagerPose(plan, time);
      const spot = this.villagerSpots[i] ?? (this.villagerSpots[i] = { x: pose.x, z: pose.z });
      spot.x = pose.x;
      spot.z = pose.z;
      this.villagerPos.set(pose.x, pose.bob, pose.z);
      this.villagerQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -pose.heading);
      // Adults, not dolls: at 0.64 a villager stood knee-high to the fence and
      // read as a toy next to the king. 1.25 keeps them clearly smaller than a
      // raider while still reading as people at the gate.
      const scale = this.villagerScaleBase * (0.94 + (i % 4) * 0.03);
      this.villagerScale.set(scale, scale, scale);
      this.villagerMatrix.compose(this.villagerPos, this.villagerQuat, this.villagerScale);
      mesh.setMatrixAt(i, this.villagerMatrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * Flat ribbon following a polyline; used for every invasion road.
   *
   * `taperWorld` narrows the ribbon over its first metres (0 = no taper), so
   * the road melts into its mustering clearing instead of ending on a hard,
   * square cut across the grass.
   */
  private roadGeometry(points: { x: number; y: number }[], width: number, y: number, taperWorld = 0): THREE.BufferGeometry {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let distance = 0;
    for (let i = 0; i < points.length; i++) {
      const point = points[i];
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      let dx = next.x - prev.x;
      let dz = next.y - prev.y;
      const length = Math.hypot(dx, dz) || 1;
      dx /= length;
      dz /= length;
      const nx = -dz;
      const nz = dx;
      if (i > 0) distance += Math.hypot(point.x - prev.x, point.y - prev.y);
      // A little width variation stops the shoulders looking extruded. The
      // taper starts at 62 % of the width and reaches it over `taperWorld`
      // units, which the clearing disc then hides completely.
      const taper = taperWorld > 0 ? 0.62 + 0.38 * Math.min(1, distance / taperWorld) : 1;
      const half = (width * taper * (0.94 + ((i * 37) % 7) / 100)) / 2;
      positions.push(point.x + nx * half, y, point.y + nz * half);
      positions.push(point.x - nx * half, y, point.y - nz * half);
      const v = distance / 44;
      uvs.push(0, v, half / 22, v);
      if (i < points.length - 1) {
        const a = i * 2;
        indices.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  private buildGround(g: THREE.Group, size: number, dungeon: number, chapter: number, season: SeasonId): void {
    this.riverPoints = null;
    const look = seasonDef(season, chapter);
    // One painted field per chapter instead of a tile repeated eighty times.
    this.groundMap?.dispose();
    const meadow = makeMeadowTexture(chapter, size * 13 + dungeon * 37 + chapter * 7);
    this.groundMap = meadow;
    this.groundDetail?.dispose();
    const detail = makeGrassDetailTexture();
    this.groundDetail = detail;
    const splat = makeSplatTexture(size * 13 + dungeon * 37 + chapter * 7);
    this.groundSplat?.dispose();
    this.groundSplat = splat;
    const ground = ASSETS.ground;
    // PBR detail over the painted macro map: real grass blades, mud and rock
    // sampled in world space, so the field has actual material at the hero's
    // feet instead of one flat painted carpet.
    const grassMat = new THREE.MeshStandardMaterial({
      map: meadow,
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0,
      normalMap: ground.grassNormal ?? undefined,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: ground.grassRough ?? undefined,
    });
    if (ground.grassNormal) ground.grassNormal.repeat.set(34, 34);
    if (ground.grassRough) ground.grassRough.repeat.set(34, 34);
    if (ground.grass) ground.grass.repeat.set(1, 1);
    if (ground.dirt) ground.dirt.repeat.set(1, 1);
    if (ground.rock) ground.rock.repeat.set(1, 1);
    // Multiply a tiny tiling grass grain over the painted field: blade detail
    // at the hero's feet without repeating the large shapes. Two coprime
    // scales hide the tile, and a distance fade stops the grain from aliasing
    // into shimmer on the far meadow.
    grassMat.onBeforeCompile = (shader) => {
      shader.uniforms.grassDetail = { value: detail };
      shader.uniforms.uGrass = { value: ground.grass ?? detail };
      shader.uniforms.uMud = { value: ground.dirt ?? detail };
      shader.uniforms.uRock = { value: ground.rock ?? detail };
      shader.uniforms.uSplat = { value: splat };
      // Season look as uniforms: switching season reuses the same shader
      // program instead of triggering a fresh compile every three waves.
      shader.uniforms.uGrassTint = { value: new THREE.Vector3(look.groundTint[0], look.groundTint[1], look.groundTint[2]) };
      shader.uniforms.uSnow = { value: look.snow };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vGroundDist;\nvarying vec2 vGroundXZ;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\nvGroundDist = - mvPosition.z;\nvGroundXZ = (modelMatrix * vec4(position, 1.0)).xz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D grassDetail;\nuniform sampler2D uGrass;\nuniform sampler2D uMud;\nuniform sampler2D uRock;\nuniform sampler2D uSplat;\nuniform vec3 uGrassTint;\nuniform float uSnow;\nvarying float vGroundDist;\nvarying vec2 vGroundXZ;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec2 worldUv = vGroundXZ;
          // Two coprime scales: blade-level detail up close, no readable tile.
          vec3 grassA = texture2D(uGrass, worldUv / 37.0).rgb;
          vec3 grassB = texture2D(uGrass, worldUv / 12.5).rgb;
          vec3 grass = mix(grassA, grassB, 0.34);
          // Seasonal tint. Spring keeps the shipped golden-hour tint: the
          // same albedo read H 107° on the CI renderer and H 103° here, which
          // keeps the hue inside the 80–105° band without touching exposure.
          grass *= uGrassTint;
          // The macro map is now only a tonal mask: the PBR grass carries the
          // colour, otherwise the painted carpet wins and the field stays flat.
          float macro = dot(diffuseColor.rgb, vec3(0.3333));
          diffuseColor.rgb = grass * (0.72 + macro * 0.6);
          // Worn earth only where the splat mask says so, and never strong
          // enough to turn the whole meadow into a dirt lot.
          float dirt = smoothstep(0.58, 0.95, texture2D(uSplat, vMapUv).r);
          vec3 mud = texture2D(uMud, worldUv / 61.0).rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb, mud * 0.62, dirt * 0.4);
          // Snow settles over the grass and thins on the darker patches.
          float snowCover = uSnow;
          if (snowCover > 0.001) {
            vec3 snow = vec3(0.52, 0.61, 0.69) * (0.80 + macro * 0.42);
            float mask = clamp(snowCover * (0.66 + macro * 0.58), 0.0, 0.9);
            diffuseColor.rgb = mix(diffuseColor.rgb, snow, mask);
          }
          float grainFade = 1.0 - smoothstep(600.0, 1500.0, vGroundDist);
          diffuseColor.rgb *= 1.0 + (texture2D(grassDetail, vMapUv * 53.0).r - 0.5) * 0.12 * grainFade;`,
        );
    };
    grassMat.customProgramCacheKey = () => 'pbr-meadow';
    // I2 — the grass reaches the spawn ring in every direction, so an enemy
    // being created is standing on the field, not floating past its edge. The
    // ring is beyond the widest camera frustum, so this extra meadow is never
    // in view; it only stops the far spawns from reading as silhouettes over
    // the void. Two triangles either way.
    const half = terrainHalfExtent(gateRadius(size, dungeon));
    const terrain = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, half * 2, 1, 1), grassMat);
    terrain.rotation.x = -Math.PI / 2;
    terrain.position.set(this.keepX, -0.25, this.keepY);
    terrain.receiveShadow = true;
    g.add(terrain);

    const lanes = approachLanes(size, this.keepX, this.keepY, this.dungeon);
    // Earth shoulder + worn track, with UVs in world units so the cobbles stay
    // square instead of stretching across the road width.
    // Pale sand, not cobblestone: both references paint their roads as a
    // smooth cream ribbon with a soft edge, which is what makes the green
    // field pop instead of reading as a brown-grey military map.
    // Dusty sand, not cream: the cream paths were the brightest thing on the
    // field and pushed the whole frame towards the storybook palette.
    // Pale sand, not brown earth. Multiplying a cream tint by the dark dirt
    // map still gave a near-black ribbon; the roads are flat albedo with the
    // dirt normal map for grain, so they read as the bright paths of the ads.
    const earthMat = groundLayer(new THREE.MeshStandardMaterial({ color: 0xb9a079, roughness: 1, metalness: 0 }), 5);
    const roadMat = groundLayer(
      new THREE.MeshStandardMaterial({
        color: 0xdcc69b,
        roughness: 0.95,
        metalness: 0,
        normalMap: ground.dirtNormal ?? undefined,
        normalScale: new THREE.Vector2(0.75, 0.75),
      }),
      6,
    );
    if (roadMat.map) roadMat.map.repeat.set(0.055, 0.055);
    if (roadMat.normalMap) roadMat.normalMap.repeat.set(0.055, 0.055);
    // Every lane is baked into two meshes (earth shoulder + sand track) instead
    // of one mesh per ribbon, pad and apron: four lanes used to cost 24 draw
    // calls for the same pixels, which pushed the full village over the
    // 150-call budget once the gate plots were added. All lanes share the two
    // meshes below so the postern tracks never add a call either.
    const addMerged = (parts: THREE.BufferGeometry[], material: THREE.Material): void => {
      const merged = mergeGeometries(parts, false);
      if (merged) {
        const mesh = new THREE.Mesh(merged, material);
        mesh.receiveShadow = true;
        g.add(mesh);
        for (const part of parts) part.dispose();
      } else {
        for (const part of parts) {
          const mesh = new THREE.Mesh(part, material);
          mesh.receiveShadow = true;
          g.add(mesh);
        }
      }
    };
    const disc = (
      radius: number,
      segments: number,
      uvScale: number,
      layerY: number,
      scaleX: number,
      scaleZ: number,
      x: number,
      z: number,
    ): THREE.BufferGeometry => {
      const geo = this.scaleUv(new THREE.CircleGeometry(radius, segments), uvScale);
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(x, layerY, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)),
        new THREE.Vector3(scaleX, 1, scaleZ),
      );
      return prepareForMerge(geo, matrix);
    };
    // E8 — the bridge crossing is needed before the road ribbons are baked,
    // because the sand must stop at the abutments instead of running into the
    // river. The river/deck geometry itself is built further below.
    const bridgeLane = lanes.find((lane) => laneBridge(lane));
    const bridgeAnchor = bridgeLane ? laneBridge(bridgeLane) : null;
    // The deck runs along the road, and its length follows the skew between
    // that road and the river. A deck built on the gate radial met the road at
    // a corner: the sand stopped at the water and started again beside the far
    // end of the bridge.
    const deckAngle = bridgeLane && bridgeAnchor ? laneTangentAt(bridgeLane, bridgeAnchor) : 0;
    // A deck is a line, not an arrow: a tangent that points back to the spawn
    // is the same bridge as one that points at the gate. Fold the bearing into
    // [0, 90°] before sizing the deck against the water.
    const deckRaw =
      bridgeLane && bridgeAnchor
        ? Math.abs(Math.atan2(Math.sin(deckAngle - bridgeLane.gateAngle), Math.cos(deckAngle - bridgeLane.gateAngle)))
        : 0;
    const deckSkew = deckRaw > Math.PI / 2 ? Math.PI - deckRaw : deckRaw;
    const BRIDGE_HALF = Math.min(64, Math.max(44, 44 / Math.max(0.7, Math.cos(deckSkew))));
    // Two roads share the final radial stretch (the west column merges into
    // the north one). Both ribbons must be cut at the bridge, or the second
    // one paints sand over the water under the deck.
    const crossesBridge = (candidate: ApproachLane): boolean => {
      if (!bridgeAnchor) return false;
      let best = Infinity;
      for (const point of candidate.points) {
        best = Math.min(best, Math.hypot(point.x - bridgeAnchor.x, point.y - bridgeAnchor.y));
      }
      return best < 90;
    };
    /** Cut a polyline at `gap` units on both sides of the crossing point. */
    const splitAtBridge = (
      points: { x: number; y: number }[],
      anchor: { x: number; y: number },
      gap: number,
    ): { before: { x: number; y: number }[]; after: { x: number; y: number }[] } => {
      let index = 0;
      let best = Infinity;
      points.forEach((point, i) => {
        const d = (point.x - anchor.x) ** 2 + (point.y - anchor.y) ** 2;
        if (d < best) {
          best = d;
          index = i;
        }
      });
      const walk = (dir: -1 | 1): { x: number; y: number } => {
        let left = gap;
        let from = points[index];
        for (let i = index + dir; i >= 0 && i < points.length; i += dir) {
          const to = points[i];
          const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
          if (len >= left) {
            const t = left / len;
            return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
          }
          left -= len;
          from = to;
        }
        return from;
      };
      // `before` runs spawn → gate: it must stop `gap` units SHORT of the
      // anchor (walk backwards, toward the spawn). `after` restarts `gap`
      // units past it, toward the gate. The old directions were swapped:
      // both ribbons reached across the water and painted sand over the river
      // under the deck.
      return {
        before: [...points.slice(0, index), walk(-1)],
        after: [walk(1), ...points.slice(index + 1)],
      };
    };
    // Secondary exits: a dirt track links each zone postern to the training
    // ground or arena gate, so the camps outside the wall have their own
    // visible way out of the village. Both strips are folded into the shared
    // lane meshes below, so they cost no extra draw call.
    const zonePosternParts = (wide: boolean): THREE.BufferGeometry[] => {
      const zones = zoneAnchors(size, this.keepX, this.keepY, dungeon);
      const camps: [{ x: number; y: number }, number][] = [
        [zones.training, 2.82 * HERO_HEIGHT - 40],
        [zones.pit, 3.4 * HERO_HEIGHT + 10 - 26],
      ];
      const out: THREE.BufferGeometry[] = [];
      for (const [zone, gateOffset] of camps) {
        const angle = Math.atan2(zone.y - this.keepY, zone.x - this.keepX);
        const dx = Math.cos(angle);
        const dz = Math.sin(angle);
        const wall = baileyWallRadius(angle, size, dungeon);
        // Start at the inner face of the wall: the path emerges from the
        // gatehouse onto the camp road and leaves no dead-end stub in the
        // courtyard grass.
        const innerR = Math.max(40, wall - 12);
        const inner = { x: this.keepX + dx * innerR, y: this.keepY + dz * innerR };
        const outer = { x: zone.x - dx * gateOffset, y: zone.y - dz * gateOffset };
        if (Math.hypot(outer.x - inner.x, outer.y - inner.y) < 70) continue;
        out.push(prepareForMerge(this.roadGeometry([inner, outer], wide ? 34 : 24, wide ? 0.5 : 0.58, 60)));
      }
      return out;
    };
    const posternEarth = zonePosternParts(true);
    const posternRoad = zonePosternParts(false);
    // All four approach roads share one earth mesh and one road mesh: merged
    // per lane they cost up to eight draw calls, and a lane outside the camera
    // frustum used to hide the postern tracks with it.
    const earthParts: THREE.BufferGeometry[] = [...posternEarth];
    const roadParts: THREE.BufferGeometry[] = [...posternRoad];
    for (const lane of lanes) {
      // The roads used to stop dead on a square edge at the far spawn. They
      // now taper over their last metres into a mustering clearing: a pale
      // earth ring with the track unfolding in the middle, exactly like the
      // camp at the gate, so neither end of a road reads as a cut ribbon.
      const start = lane.points[0];
      const gate = lane.points[lane.points.length - 1];
      // The bridge lane is drawn in two ribbons. The gap is filled by the
      // timber deck and its stone abutments, so no sand is painted on water.
      const segments =
        bridgeAnchor && crossesBridge(lane)
          ? (() => {
              const split = splitAtBridge(lane.points, bridgeAnchor, BRIDGE_HALF);
              return [split.before, split.after];
            })()
          : [lane.points];
      earthParts.push(
        ...segments.map((segment) => prepareForMerge(this.roadGeometry(segment, lane.width + 22, 0.5, lane.width * 2.4))),
        disc(lane.width * 1.35, 22, (lane.width * 2.7) / 44, 0.56, 1.18, 0.92, start.x, start.y),
      );
      roadParts.push(
        ...segments.map((segment) => prepareForMerge(this.roadGeometry(segment, lane.width, 0.58, lane.width * 2))),
        disc(lane.width * 1.02, 20, (lane.width * 2.04) / 44, 0.62, 1.15, 0.88, start.x, start.y),
        disc(lane.width * 0.72, 18, (lane.width * 1.44) / 44, 0.66, 1.12, 1, gate.x, gate.y),
      );
      // Rubble along the shoulders breaks the clean extruded edge. Five
      // stones per segment keep the edge irregular while trimming the dodeca
      // count that made the four rope shoulders the biggest static triangle
      // cost on the map.
      const rubble = new GeoBuilder();
      for (let i = 0; i < lane.points.length - 1; i++) {
        for (let k = 0; k < 5; k++) {
          const t = (k + 0.5) / 5;
          const a = lane.points[i];
          const b = lane.points[i + 1];
          const x = a.x + (b.x - a.x) * t;
          const z = a.y + (b.y - a.y) * t;
          const side = k % 2 === 0 ? 1 : -1;
          const off = lane.width / 2 + 4 + (i % 3) * 3;
          const nx = -(b.y - a.y);
          const nz = b.x - a.x;
          const len = Math.hypot(nx, nz) || 1;
          rubble.add(
            new THREE.DodecahedronGeometry(1.6 + ((i + k) % 3) * 0.8, 0),
            MAT.rock,
            [x + (nx / len) * off * side, 0.8, z + (nz / len) * off * side],
            [0.2, (i + k) * 1.7, 0.1],
            [1.3, 0.6, 1],
          );
        }
      }
      g.add(rubble.build());
    }
    addMerged(earthParts, earthMat);
    addMerged(roadParts, roadMat);

    // A river crosses the bridge road: a real water ribbon under a timber
    // deck, so the fourth column visibly comes over a bridge instead of
    // walking on grass.
    const anchor = bridgeAnchor;
    if (bridgeLane && anchor) {
      // The river stays perpendicular to the gate axis (it must not cut the
      // bailey), while the deck follows the road that crosses it. The two
      // lines meet under the planks at the skew `deckSkew`.
      const angle = bridgeLane.gateAngle;
      // G — the river crosses the whole map and ends in a pond at each
      // border. The old ribbon stopped dead 460 units out, in the open
      // meadow; it now runs to the fog and the tree line, so no cut edge can
      // ever be seen from the game camera.
      const plan = riverPlan(anchor, angle, size);
      const riverPoints = plan.points;
      this.riverPoints = riverPoints;
      // Three ribbons instead of one flat stripe: damp silt, a pale gravel
      // shore, then the water itself. The shore is what makes the waterline
      // read as a bank instead of a painted edge. The old single brown ribbon
      // was as wide as the road and read as a second path.
      const siltMat = new THREE.MeshStandardMaterial({ color: 0x5f5f47, roughness: 1 });
      const shoreMat = new THREE.MeshStandardMaterial({ color: 0x9a8a68, roughness: 1 });
      const waterMat = waterSurface();
      const silt = new THREE.Mesh(this.roadGeometry(riverPoints, 88, 0.14), siltMat);
      silt.receiveShadow = true;
      g.add(silt);
      const shore = new THREE.Mesh(this.roadGeometry(riverPoints, 66, 0.2), shoreMat);
      shore.receiveShadow = true;
      g.add(shore);
      // Reeds and sedges follow both banks. One merged builder for the whole
      // river, skipped in front of the bridge so no stalk grows through the
      // deck.
      const banks = new GeoBuilder();
      const bankRand = hash(size * 29 + dungeon * 7 + chapter * 3 + 11);
      for (let i = 1; i < riverPoints.length - 1; i += 2) {
        const p = riverPoints[i];
        if (Math.hypot(p.x - anchor.x, p.y - anchor.y) < 110) continue;
        const next = riverPoints[i + 1];
        let dx = next.x - p.x;
        let dz = next.y - p.y;
        const length = Math.hypot(dx, dz) || 1;
        dx /= length;
        dz /= length;
        for (const side of [-1, 1]) {
          const clumps = 1 + (bankRand() < 0.45 ? 1 : 0);
          for (let n = 0; n < clumps; n++) {
            const off = 36 + bankRand() * 12;
            const along = (bankRand() - 0.5) * 16;
            const x = p.x - dz * off * side + dx * along;
            const z = p.y + dx * off * side + dz * along;
            const h = 7 + bankRand() * 8;
            banks.box(1, h, 1, MAT.leavesDark, [x, h / 2, z], [0.08, bankRand() * 6.3, 0.12]);
            banks.box(0.8, h * 0.64, 0.8, MAT.leaves, [x + 1.6, h * 0.32, z + 0.8], [0.1, bankRand() * 6.3, -0.2]);
          }
        }
      }
      g.add(banks.build(false, true));
      // Source / marsh pools: an irregular basin with a pale rim hides the
      // ribbon's end without a fake fade.
      const poolBankMat = new THREE.MeshStandardMaterial({ color: 0x5d5942, roughness: 1 });
      for (let e = 0; e < plan.ends.length; e++) {
        const end = plan.ends[e];
        const bankPool = new THREE.Mesh(
          waterDisc(end.x, end.y, 112, { y: 0.16, deep: 0x5d5942, shallow: 0x5d5942, seed: size + e, irregular: 0.14 }),
          poolBankMat,
        );
        bankPool.receiveShadow = true;
        g.add(bankPool);
        const pool = new THREE.Mesh(
          waterDisc(end.x, end.y, 86, { y: 0.3, deep: WATER_DEEP, shallow: WATER_SHALLOW, seed: size * 3 + e, irregular: 0.12 }),
          waterMat,
        );
        pool.receiveShadow = true;
        g.add(pool);
        const reeds = new GeoBuilder();
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2 + (i % 3) * 0.09;
          const rx = end.x + Math.cos(a) * 102;
          const rz = end.y + Math.sin(a) * 102;
          const h = 9 + (i % 4) * 4;
          reeds.box(1, h, 1, MAT.leavesDark, [rx, h / 2, rz], [0.1, a, 0.12]);
          reeds.box(0.8, h * 0.7, 0.8, MAT.leaves, [rx + 2, h * 0.35, rz + 1], [0.1, a, -0.2]);
        }
        g.add(reeds.build(false, true));
      }
      // River channel: pale shallow banks, dark channel, tiling ripples. The
      // water stays under the deck: its 0.32 height is below the 0.45 plank
      // top, so no water is painted over the bridge.
      const river = new THREE.Mesh(
        waterRibbon(riverPoints, { width: 58, y: 0.32, deep: WATER_DEEP, shallow: WATER_SHALLOW, seed: size + dungeon }),
        waterMat,
      );
      river.receiveShadow = true;
      g.add(river);
      // E8 — a readable timber bridge: individual deck planks, two long
      // stringers underneath, a post-and-rail guard on both sides, and stone
      // abutments at the banks. Three materials → three draw calls.
      const bridge = new GeoBuilder();
      // The deck now runs along the road, so it only needs to be a little
      // wider than the track itself. The old 72-unit slab read as a platform.
      // 68 units: the water is 58 wide with its slow wobble, so the deck
      // clears both banks without becoming a platform beside the road.
      const span = Math.max(bridgeLane.width + 18, 68);
      const deckLength = BRIDGE_HALF * 2;
      // A warm, light timber: the shared wood texture in full shade is the
      // same blue-grey as the water, and the deck vanished into the river.
      const deckMat = MAT.wood.clone();
      deckMat.color.setHex(0xffe0b4);
      const deckX = Math.cos(deckAngle);
      const deckZ = Math.sin(deckAngle);
      // Cross axis of the deck, used by the stringers and the rails.
      const crossX = -deckZ;
      const crossZ = deckX;
      // The deck is centred on the river crossing. The moat is dry at this
      // gate, so these planks only have to span the river itself.
      const deckCx = anchor.x;
      const deckCz = anchor.y;
      const plankCount = Math.max(13, Math.round(deckLength / 7));
      for (let i = 0; i < plankCount; i++) {
        const along = (i / (plankCount - 1) - 0.5) * (deckLength - 4);
        // Road-flush deck. At the old y 3.1 the horde walked UNDER the planks:
        // only their heads showed above the timber. The deck top is 0.8 here,
        // just above the water (0.3) and level with the road surface.
        bridge.box(5.6, 0.7, span, deckMat, [deckCx + deckX * along, 0.45, deckCz + deckZ * along], [0, -deckAngle, 0]);
      }
      for (const side of [-1, 1]) {
        // Stringers run the whole span; they are what makes the deck read as
        // a bridge rather than a raft of floating boards. They sit UNDER the
        // planks now, not above the walkers.
        bridge.box(deckLength, 0.9, 3.2, MAT.woodDark, [deckCx + crossX * side * (span * 0.34), 0.05, deckCz + crossZ * side * (span * 0.34)], [0, -deckAngle, 0]);
        // Top rail + posts on both edges, lowered with the deck.
        bridge.box(deckLength + 2, 2.2, 2.8, MAT.woodDark, [deckCx + crossX * side * (span / 2), 8.4, deckCz + crossZ * side * (span / 2)], [0, -deckAngle, 0]);
        bridge.box(deckLength + 2, 1.6, 2.2, MAT.woodDark, [deckCx + crossX * side * (span / 2), 4.4, deckCz + crossZ * side * (span / 2)], [0, -deckAngle, 0]);
        for (let p = -4; p <= 4; p++) {
          bridge.box(2.2, 8, 2.2, MAT.woodDark, [deckCx + deckX * p * 10 + crossX * side * (span / 2), 4.4, deckCz + deckZ * p * 10 + crossZ * side * (span / 2)], [0, -deckAngle, 0]);
        }
      }
      // Culée: a low stone block under each end, wider than the deck, plus a
      // wing wall so the bank does not look cut by a knife. Kept under the
      // deck top so it cannot hide a walker at the bridge mouth.
      for (const end of [-1, 1]) {
        const ax = deckCx + deckX * end * (BRIDGE_HALF - 3);
        const az = deckCz + deckZ * end * (BRIDGE_HALF - 3);
        bridge.box(10, 0.8, span + 6, MAT.stone, [ax, 0.3, az], [0, -deckAngle, 0]);
        bridge.box(4, 0.6, span + 10, MAT.stoneDark, [ax + deckX * end * 6, 0.3, az + deckZ * end * 6], [0, -deckAngle, 0]);
      }
      g.add(bridge.build());
      this.bridgeAnchor = { x: anchor.x, y: anchor.y, angle: deckAngle };
    }

    // No camp roads across the bailey: four spurs meeting at the keep drew a
    // second, cardinal crossroads inside the village — the exact cross the
    // brief asks to remove. The courtyard is the plaza plus the buildings.

    // Tight gravel yard under the keep only: a wide disc read as a black
    // crater at the game camera and hid the grass that gives the camp scale.
    const plazaR = 42 + dungeon * 1.5;
    const plazaGeo = this.scaleUv(new THREE.CircleGeometry(plazaR, 32), (plazaR * 2) / 44);
    const yardMat = new THREE.MeshStandardMaterial({
      color: 0xa8916c,
      roughness: 1,
      metalness: 0,
      map: ground.dirt ?? undefined,
      normalMap: ground.dirtNormal ?? undefined,
      roughnessMap: ground.dirtRough ?? undefined,
    });
    if (yardMat.map) yardMat.map.repeat.set(0.09, 0.09);
    const plaza = new THREE.Mesh(plazaGeo, groundLayer(yardMat, 5));
    plaza.rotation.x = -Math.PI / 2;
    plaza.scale.set(1.05, 0.9, 1);
    plaza.position.set(this.keepX, 0.12, this.keepY);
    plaza.receiveShadow = true;
    g.add(plaza);

    // A small irregular pond on the west bank, now with a sand shore, reeds
    // and rocks instead of a flat blue disc floating on the grass.
    if (chapter !== 5) {
      const px = size * 0.13;
      const pz = size * 0.72;
      const bank = new THREE.Mesh(new THREE.CircleGeometry(80, 24), groundLayer(new THREE.MeshStandardMaterial({ color: 0x7a6244, roughness: 1 }), 2));
      bank.rotation.x = -Math.PI / 2;
      bank.scale.set(1.35, 0.72, 1);
      bank.position.set(px, 0.18, pz);
      bank.receiveShadow = true;
      g.add(bank);
      const shore = new THREE.Mesh(new THREE.RingGeometry(51, 64, 26), groundLayer(new THREE.MeshStandardMaterial({ color: 0xb39a6f, roughness: 1 }), 3));
      shore.rotation.x = -Math.PI / 2;
      shore.scale.set(1.4, 0.78, 1);
      shore.position.set(px, 0.34, pz);
      g.add(shore);
      // A pond, not a blue coin: organic rim, pale shallow edge, dark middle
      // and the same ripples as the river.
      const pond = new THREE.Mesh(
        waterDisc(px, pz, 54, { y: 0.42, deep: WATER_DEEP, shallow: WATER_SHALLOW, seed: size + chapter, scaleX: 1.4, scaleZ: 0.78 }),
        waterSurface(),
      );
      pond.receiveShadow = true;
      g.add(pond);
      const reeds = new GeoBuilder();
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + (i % 3) * 0.07;
        const rx = px + Math.cos(a) * 74 * 1.4;
        const rz = pz + Math.sin(a) * 74 * 0.78;
        const h = 8 + (i % 4) * 4;
        reeds.box(1, h, 1, MAT.leavesDark, [rx, h / 2, rz], [0.1, a, 0.12]);
        reeds.box(0.8, h * 0.7, 0.8, MAT.leaves, [rx + 2, h * 0.35, rz + 1], [0.1, a, -0.2]);
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.4;
        addRock(reeds, px + Math.cos(a) * 96 * 1.35, pz + Math.sin(a) * 96 * 0.75, 5 + (i % 3) * 2, 0);
      }
      g.add(reeds.build(false, true));
    }

    if (chapter === 3) {
      const water = new THREE.Mesh(
        waterDisc(size * 0.23, size * 0.76, 68, { y: 0.28, deep: WATER_DEEP, shallow: WATER_SHALLOW, seed: size * 7 + dungeon }),
        waterSurface(),
      );
      water.receiveShadow = true;
      g.add(water);
    }
    if (chapter === 5) {
      const snow = new THREE.Mesh(new THREE.CircleGeometry(plazaR + 30, 48), groundLayer(MAT.snow, 1));
      snow.rotation.x = -Math.PI / 2;
      snow.position.set(this.keepX, 0.06, this.keepY);
      g.add(snow);
    }

    // No far hills: the smooth domes read as green balls, and angular peaks
    // read as loose polygons. The tree belt already closes the horizon, and
    // the fog dissolves the rest.

  }

  /** CircleGeometry UVs run 0..1 over the disc; scale them to world units. */
  private scaleUv(geometry: THREE.BufferGeometry, factor: number): THREE.BufferGeometry {
    const uv = geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
    if (uv) {
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * factor, uv.getY(i) * factor);
      uv.needsUpdate = true;
    }
    return geometry;
  }

  private buildProps(size: number, dungeon: number, chapter: number, season: SeasonId): void {
    const look = seasonDef(season, chapter);
    const rand = hash(size * 17 + dungeon * 31 + chapter * 101);
    const center = this.keepX;
    const centerZ = this.keepY;
    const lanes = approachLanes(size, center, centerZ, this.dungeon);
    const isNearPath = (x: number, z: number): boolean => {
      // Keep trees, rocks and bushes off every visible road, using the same
      // lane export as the path meshes and enemy waypoints, plus the four
      // camp roads that now run from the keep gates to the bailey gates.
      if (distanceToLanes(x, z, lanes) < 62) return true;
      const dx = x - center;
      const dz = z - centerZ;
      if (Math.hypot(dx, dz) > 74 && Math.min(Math.abs(dx), Math.abs(dz)) < 34) return true;
      return false;
    };
    // Nothing grows inside the bailey: the courtyard belongs to the garrison,
    // its buildings and its drills.
    // Props used to be excluded from a radius of 0.36×worldSize + 38, which
    // (at 1220) swallowed the entire bailey: no bushes, no grass clumps, no
    // rocks were ever placed where the player actually stands. Keep only the
    // courtyard clear and dodge the build plots instead.
    const spread = size * 0.41;
    const maxRadius = size * 0.36 - 78;
    const slotPoints = SLOTS.map((def) => {
      let rx = def.nx * spread;
      let ry = def.ny * spread;
      const r = Math.hypot(rx, ry);
      if (r > maxRadius) {
        rx = (rx / r) * maxRadius;
        ry = (ry / r) * maxRadius;
      }
      return { x: center + rx, z: centerZ + ry };
    });
    // F1b/G1 — the pit and the training ground need a clear apron: no tall
    // vegetation within 1.5 × the arena, so every fighter reads against the
    // ground instead of disappearing behind a tree line.
    const zones = zoneAnchors(size, center, centerZ, this.dungeon);
    const isNearZone = (x: number, z: number): boolean => {
      if (Math.hypot(x - zones.training.x, z - zones.training.y) < zones.training.radius * 1.5 + 40) return true;
      const dx = (x - zones.pit.x) / (zones.pit.rx * 1.5 + 40);
      const dz = (z - zones.pit.y) / (zones.pit.ry * 1.5 + 40);
      return dx * dx + dz * dz < 1;
    };
    // Keep trunks, bushes and rocks out of the wall band and the moat: a
    // tree growing through the rampart reads as a hole in the wall.
    const isNearWall = (x: number, z: number): boolean => {
      const dx = x - center;
      const dz = z - centerZ;
      const dist = Math.hypot(dx, dz);
      if (dist < 40) return false;
      const wallR = baileyWallRadius(Math.atan2(dz, dx), size, this.dungeon);
      return Math.abs(dist - wallR) < 64;
    };
    const isNearBase = (x: number, z: number): boolean => {
      if (Math.hypot(x - center, z - centerZ) < 104) return true;
      if (isNearWall(x, z)) return true;
      if (isNearZone(x, z)) return true;
      for (const p of slotPoints) {
        if (Math.hypot(x - p.x, z - p.z) < 68) return true;
      }
      return false;
    };
    const points = (count: number, margin: number, minBase: number): { x: number; z: number; rot: number; scale: number }[] => {
      const out: { x: number; z: number; rot: number; scale: number }[] = [];
      let guard = 0;
      while (out.length < count && guard < count * 25) {
        guard++;
        const x = margin + rand() * (size - margin * 2);
        const z = margin + rand() * (size - margin * 2);
        if (isNearPath(x, z) || Math.hypot(x - center, z - center) < minBase || isNearBase(x, z)) continue;
        out.push({ x, z, rot: rand() * Math.PI * 2, scale: 0.82 + rand() * 0.3 });
      }
      return out;
    };

    if (!this.ready || !this.models.size) {
      const b = new GeoBuilder();
      const treeCount = chapter === 2 ? 46 : chapter === 4 ? 25 : chapter === 1 ? 22 : 36;
      for (const p of points(treeCount, 120, 108)) {
        if (chapter === 4 || chapter === 5) addPine(b, p.x, p.z, p.scale * 1.2);
        else addRoundTree(b, p.x, p.z, p.scale * 0.88);
      }
      for (const p of points(24, 100, 108)) addRock(b, p.x, p.z, 4 + p.scale * 5);
      const group = b.build();
      this.props.add(group);
      return;
    }

    const addInstances = (name: ModelName, places: { x: number; z: number; rot: number; scale: number }[], targetHeight: number) => {
      const model = this.models.get(name);
      if (!model) return;
      // Scale every material part by the height of the WHOLE model, not its
      // own: a two-material tree used to have trunk and foliage each blown up
      // to the target height, which read as a mismatched totem.
      const union = new THREE.Box3();
      for (const part of model.geometries) {
        part.computeBoundingBox();
        if (part.boundingBox) union.union(part.boundingBox);
      }
      const modelHeight = Math.max(1, union.max.y - union.min.y);
      for (let i = 0; i < model.geometries.length; i++) {
        const geometry = model.geometries[i].clone();
        geometry.computeBoundingBox();
        const box = geometry.boundingBox;
        if (!box) continue;
        const baseY = -union.min.y;
        const matrix = new THREE.Matrix4();
        const material = model.materials[i].clone() as THREE.MeshStandardMaterial;
        if (material.color) {
          // The GLB foliage is a very saturated teal. Pull it toward olive and
          // darken it so the forest frames the fortress instead of shouting.
          const foliage = name.startsWith('tree') || name === 'plant_bushDetailed' || name === 'grass';
          if (foliage) {
            const hex = name === 'tree_cone' ? look.conifer : name === 'plant_bushDetailed' ? look.bush : name === 'grass' ? look.meadowGrass : look.broadleaf;
            material.color.setHex(hex);
          } else {
            material.color.lerp(new THREE.Color(0x6d6658), 0.55).multiplyScalar(0.75);
          }
          if (chapter === 3) material.color.lerp(new THREE.Color(0x6c8050), 0.2);
          if (chapter === 4) material.color.lerp(new THREE.Color(0x968a74), 0.2);
        }
        material.roughness = Math.max(0.6, material.roughness ?? 0.9);
        const inst = new THREE.InstancedMesh(geometry, material, places.length);
        places.forEach((p, n) => {
          const s = (targetHeight / modelHeight) * p.scale;
          matrix.compose(new THREE.Vector3(p.x, baseY * s, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot), new THREE.Vector3(s, s, s));
          inst.setMatrixAt(n, matrix);
        });
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.instanceMatrix.needsUpdate = true;
        // Real-scene audit category, read on every instance. Every part
        // reports the whole model's height (union), not its own slice.
        inst.userData.scaleAudit = name.startsWith('tree') ? 'tree' : name === 'plant_bushDetailed' ? 'bush' : 'grass';
        inst.userData.auditHeight = modelHeight;
        this.props.add(inst);
      }
    };

    const treeCount = chapter === 2 ? 58 : chapter === 4 ? 34 : chapter === 1 ? 38 : 46;
    // E2: 2–3 H. The previous 118–132 unit trees were 3.5–3.9 H, taller than
    // the watchtowers and as tall as the Donjon's lower levels.
    const trees = points(treeCount, 100, 200);
    addInstances('tree_default', trees.slice(0, Math.ceil(trees.length * 0.45)), 84);
    addInstances('tree_detailed', trees.slice(Math.ceil(trees.length * 0.45)), 84);
    const pines = points(Math.floor(treeCount * 0.3), 120, 230);
    addInstances('tree_cone', pines, 94);
    const oaks = points(Math.floor(treeCount * 0.22), 100, 190);
    addInstances('tree_oak', oaks, 84);

    // The GLBs already ship a detailed bush and a grass clump; placing them
    // breaks up the big empty meadows without another texture or draw call.
    // The meadow cover pays for the forest belt: the real tree line costs
    // more triangles than the old green domes, and a slightly thinner scatter
    // of tufts is invisible at the game camera while a bare horizon is not.
    const bushes = points(chapter === 3 ? 50 : 70, 90, 104);
    addInstances('plant_bushDetailed', bushes, 12);
    const grass = points(180, 80, 96);
    addInstances('grass', grass, 9);
    const rocks = points(54, 90, 104);
    const rockBuilder = new GeoBuilder();
    for (const rock of rocks) addRock(rockBuilder, rock.x, rock.z, 3 + rock.scale * 3.4);
    const rockGroup = rockBuilder.build(false, true);
    rockGroup.userData.scaleAudit = 'rock';
    this.props.add(rockGroup);

    // The ring between the fort and the tents was a bare lawn. Log piles,
    // crates, barrels, stumps and short fences turn it into a working camp —
    // the clutter the reference ads use to fill every corner of the frame.
    const clutter = new GeoBuilder();
    const campSpots = (count: number, rMin: number, rMax: number): { x: number; z: number; a: number }[] => {
      const out: { x: number; z: number; a: number }[] = [];
      let guard = 0;
      while (out.length < count && guard < count * 40) {
        guard++;
        const a = rand() * Math.PI * 2;
        const r = rMin + rand() * (rMax - rMin);
        const x = center + Math.cos(a) * r;
        const z = centerZ + Math.sin(a) * r;
        if (isNearPath(x, z) || isNearBase(x, z)) continue;
        out.push({ x, z, a });
      }
      return out;
    };
    const logGeo = (a: number): THREE.BufferGeometry => new THREE.CylinderGeometry(3.1, 3.4, 22, 7).rotateZ(Math.PI / 2).rotateY(-a);
    for (const p of campSpots(7, 110, 176)) {
      const px = Math.cos(p.a + Math.PI / 2);
      const pz = Math.sin(p.a + Math.PI / 2);
      for (let i = -1; i <= 1; i++) clutter.add(logGeo(p.a), MAT.wood, [p.x + px * i * 7.2, 3.4, p.z + pz * i * 7.2]);
      for (let i = 0; i < 2; i++) clutter.add(logGeo(p.a), MAT.wood, [p.x + px * (i - 0.5) * 7.2, 9.6, p.z + pz * (i - 0.5) * 7.2]);
    }
    for (const p of campSpots(9, 108, 168)) {
      const s = 0.9 + rand() * 0.5;
      clutter.box(8.5 * s, 8.5 * s, 8.5 * s, MAT.wood, [p.x, 4.2 * s, p.z], [0, p.a, 0]);
      clutter.box(9.2 * s, 1.2, 9.2 * s, MAT.woodDark, [p.x, 8.6 * s, p.z], [0, p.a, 0]);
    }
    for (const p of campSpots(7, 108, 168)) {
      clutter.cylinder(4.6, 5.2, 12, MAT.wood, [p.x, 6, p.z], 8);
      for (const y of [2.6, 9.4]) clutter.cylinder(5.3, 5.3, 1.3, MAT.woodDark, [p.x, y, p.z], 8);
    }
    for (const p of campSpots(6, 112, 180)) {
      clutter.cylinder(4.6, 5.6, 6.4, MAT.woodDark, [p.x, 3.2, p.z], 9);
      clutter.cylinder(4.3, 4.3, 1.2, MAT.thatch, [p.x, 6.9, p.z], 9);
    }
    const fences = campSpots(8, 126, 205);
    fences.forEach((p, i) => {
      const tx = Math.cos(p.a + Math.PI / 2);
      const tz = Math.sin(p.a + Math.PI / 2);
      for (const s of [-1, 1]) clutter.cylinder(2.3, 2.9, 19, MAT.wood, [p.x + tx * s * 14, 9.5, p.z + tz * s * 14], 6);
      for (const y of [7, 14]) clutter.box(32, 2.2, 2.2, MAT.woodDark, [p.x, y, p.z], [0, -p.a - Math.PI / 2, 0]);
      // A red pennant on every other fence: the warm accent that keeps the
      // camp from reading as an all-brown prop dump.
      if (i % 2 === 0) {
        clutter.cylinder(0.9, 1.1, 15, MAT.woodDark, [p.x + tx * 14, 20, p.z + tz * 14], 5);
        clutter.box(7, 4.5, 0.5, MAT.clothRed, [p.x + tx * 17.5, 24, p.z + tz * 17.5], [0, -p.a - Math.PI / 2, 0]);
      }
    });
    this.props.add(clutter.build());

    // A small mill and bridge give the camp a lived-in silhouette.
    const b = new GeoBuilder();
    if (dungeon >= 3) {
      b.cylinder(10, 14, 38, MAT.plaster, [center - 210, 19, centerZ + 170], 10);
      b.cone(21, 18, MAT.thatch, [center - 210, 47, centerZ + 170], 10);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        b.box(2, 36, 3, MAT.woodDark, [center - 210 + Math.sin(a) * 12, 38, centerZ + 170], [0, 0, a]);
      }
    }
    b.box(78, 4, 26, MAT.woodDark, [center + 220, 2, centerZ - 130]);
    for (let i = -3; i <= 3; i++) b.cylinder(2, 2, 12, MAT.wood, [center + 220 + i * 12, 4, centerZ - 130], 6);

    // Before the outer bailey fills with permanent buildings, the free ring
    // between the fort and the palisade is a living war camp: tents, fires,
    // crates and a wagon. It keeps the level-1 courtyard from reading as an
    // empty circus ring and disappears once the stone fortress arrives.
    if (dungeon <= 3) {
      // Merged into the props builder as well: its tents, fires and crates use
      // materials the props already draw, so the war camp costs no draw call
      // of its own.
      const camp = b;
      const tents = [0.5, 2.15, 3.9, 5.45];
      for (let i = 0; i < tents.length; i++) {
        const a = tents[i];
        const r = 218;
        const x = center + Math.cos(a) * r;
        const z = centerZ + Math.sin(a) * r;
        const canvas = i % 2 === 0 ? MAT.clothCream : MAT.clothRed;
        const trim = i % 2 === 0 ? MAT.clothRed : MAT.clothCream;
        // A tall conical pavilion with a pennant: the silhouette reads as a
        // military camp even when the whole wall is on screen at once.
        camp.cylinder(19, 21, 5, trim, [x, 2.5, z], 10);
        camp.cone(19, 34, canvas, [x, 19, z], 12);
        camp.cylinder(0.8, 1, 13, MAT.woodDark, [x, 38.5, z], 5);
        camp.box(7, 9, 1.2, MAT.woodDark, [x - Math.cos(a) * 15.5, 5, z - Math.sin(a) * 15.5], [0, -a + Math.PI / 2, 0]);
        camp.box(1, 8, 6, i % 2 ? MAT.clothBlue : MAT.clothRed, [x + Math.cos(a + Math.PI / 2) * 2.8, 35, z + Math.sin(a + Math.PI / 2) * 2.8], [0, -a, 0]);
        for (let c = 0; c < 3; c++) {
          const ca = a + 0.2 + c * 0.28;
          camp.box(6, 6, 6, MAT.wood, [x + Math.cos(ca) * 23, 3, z + Math.sin(ca) * 23], [0, ca, 0]);
        }
      }
      // Cook fires between the tents.
      for (const a of [1.25, 2.9, 4.65, 5.95]) {
        const x = center + Math.cos(a) * 205;
        const z = centerZ + Math.sin(a) * 205;
        for (let i = 0; i < 6; i++) {
          const sa = (i / 6) * Math.PI * 2;
          camp.box(5, 3, 3, MAT.stoneDark, [x + Math.cos(sa) * 9, 1.5, z + Math.sin(sa) * 9], [0, -sa, 0]);
        }
        camp.cone(4.5, 10, MAT.fire, [x, 5, z], 6);
        camp.cylinder(1.2, 1.2, 16, MAT.woodDark, [x + 11, 1.3, z + 4], 5);
      }
      // Training dummies and a parked wagon near the main gate. A bare post
      // and a pale ball read as a lollipop from the game camera; the straw
      // torso, arms and painted target make them legible as dummies.
      const straw = new THREE.MeshStandardMaterial({ color: 0xd8b675, roughness: 0.95 });
      for (const [x, z] of [[center - 70, centerZ + 242], [center + 76, centerZ + 250]]) {
        camp.cylinder(1.3, 1.8, 24, MAT.woodDark, [x, 12, z], 6);
        camp.box(26, 2.4, 2.4, MAT.woodDark, [x, 20, z], [0, 0, 0.05]);
        camp.cylinder(6.4, 5.2, 13, straw, [x, 17, z], 8);
        camp.add(new THREE.TorusGeometry(5.2, 0.9, 4, 12), MAT.woodDark, [x, 20, z], [Math.PI / 2, 0, 0]);
        camp.sphere(4.6, MAT.clothCream, [x, 27.5, z], [1, 1.15, 1]);
        camp.add(new THREE.TorusGeometry(3.1, 0.45, 4, 12), MAT.clothRed, [x, 17, z + 5.9]);
        camp.add(new THREE.TorusGeometry(1.5, 0.4, 4, 10), MAT.clothRed, [x, 17, z + 6]);
      }
      const wx = center + 166;
      const wz = centerZ + 204;
      camp.box(38, 5, 18, MAT.wood, [wx, 8, wz], [0, 0.3, 0]);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          camp.add(new THREE.CylinderGeometry(6, 6, 2.4, 12), MAT.woodDark, [wx + sx * 13, 6, wz + sz * 9], [Math.PI / 2, 0, 0.3]);
        }
      }
      camp.cylinder(1, 1, 30, MAT.wood, [wx - 18, 12, wz], 5);
    }

    this.buildForest(b, size, dungeon, chapter);

    const details = b.build();
    this.props.add(details);
  }

  /**
   * The forest belt the invasion roads cut through.
   *
   * Overlapping bands of low-poly trees, a canopy-only back belt and a thicket
   * along the inner edge: enough depth to read as woods from the game camera,
   * cheap enough for the triangle budget (the front band is the only one with
   * full trees; the rest are single low-poly canopies). The belt is added to the
   * props builder, so its trunks, leaves and rocks merge into the meshes the
   * props already draw; only the forest floor is a mesh of its own, and the
   * full village stays under the 150 draw-call budget. The roads keep a clear
   * corridor (the same one the collision uses), and the training ground, the
   * arena and the river stay tree-free.
   */
  private buildForest(b: GeoBuilder, size: number, dungeon: number, chapter: number): void {
    // The belt follows the map rim, not the keep: the keep is off-centre on
    // most layouts, so a keep-centred ring left one flank without any trees.
    const center = size / 2;
    const centerZ = size / 2;
    const world = { worldSize: size, keepX: this.keepX, keepY: this.keepY, dungeon: this.dungeon };
    const inner = forestInnerRadius(world);
    const outer = forestOuterRadius(world);
    const lanes = forestLanes(world);
    const zones = zoneAnchors(size, center, centerZ, this.dungeon);
    const rand = hash(size * 41 + dungeon * 97 + chapter * 13 + 5);
    // One builder for the whole belt: the parts land in the meshes the props
    // already draw (trunk, leaves, stone), instead of five new draw calls.
    const trunk = b;
    const leafDark = b;
    const undergrowth = b;
    const clearOf = (x: number, z: number): boolean => {
      // The belt runs past the map rim into the fog; only the far terrain edge
      // is out of bounds.
      if (Math.hypot(x - center, z - centerZ) > outer + 220) return true;
      if (distanceToLanes(x, z, lanes) < FOREST_TREE_CLEAR) return true;
      if (this.riverPoints) {
        for (let i = 0; i < this.riverPoints.length - 1; i++) {
          // The wet band is wider than the water: trunks stay off the silt
          // and the gravel shore as well as the channel.
          if (pointToSegment(x, z, this.riverPoints[i], this.riverPoints[i + 1]) < 96) return true;
        }
      }
      if (Math.hypot(x - zones.training.x, z - zones.training.y) < zones.training.radius * 1.6 + 50) return true;
      const pdx = (x - zones.pit.x) / (zones.pit.rx * 1.7 + 50);
      const pdz = (z - zones.pit.y) / (zones.pit.ry * 1.7 + 50);
      if (pdx * pdx + pdz * pdz < 1) return true;
      // The forest belt also stops short of the rampart and its moat.
      const fdx = x - this.keepX;
      const fdz = z - this.keepY;
      const fdist = Math.hypot(fdx, fdz);
      if (fdist > 40) {
        const fwall = baileyWallRadius(Math.atan2(fdz, fdx), size, this.dungeon);
        if (Math.abs(fdist - fwall) < 96) return true;
      }
      return false;
    };
    // Two levels of detail. Only the front band is read as individual trees:
    // it keeps a trunk and a shaped canopy. Everything behind it is seen
    // through the first line, so one low-poly blob and no trunk looks the same
    // from the game camera and costs a quarter of the triangles. The belt stays
    // denser than the 193594a rows, without their triangle weight.
    const pine = (x: number, z: number, scale: number, lean: number, far = false): void => {
      const s = scale;
      if (far) {
        leafDark.add(
          new THREE.ConeGeometry(24 * s, 66 * s, 5),
          MAT.leavesDark,
          [x, 33 * s, z],
          [0, lean, 0],
        );
        return;
      }
      trunk.cylinder(1.35 * s, 2.15 * s, 28 * s, MAT.woodDark, [x, 14 * s, z], 4);
      const layers = [
        { y: 31, r: 19, h: 34 },
        { y: 58, r: 13.5, h: 28 },
      ];
      for (let i = 0; i < layers.length; i++) {
        const layer = layers[i];
        leafDark.add(
          new THREE.ConeGeometry(layer.r * s, layer.h * s, 6),
          MAT.leavesDark,
          [x + Math.cos(lean + i) * 1.6 * s, layer.y * s, z + Math.sin(lean + i * 1.7) * 1.6 * s],
          [0, lean + i * 0.8, 0],
        );
      }
    };
    const broadleaf = (x: number, z: number, scale: number, lean: number, far = false): void => {
      const s = scale;
      if (far) {
        leafDark.add(
          new THREE.OctahedronGeometry(1, 0),
          MAT.leavesDark,
          [x, 33 * s, z],
          [0, lean, 0],
          [27 * s, 33 * s, 25 * s],
        );
        return;
      }
      trunk.cylinder(1.9 * s, 2.8 * s, 34 * s, MAT.woodDark, [x, 17 * s, z], 4);
      const blobs = [
        { dx: 0, dy: 55, dz: 0, r: 22, sy: 0.85 },
        { dx: 12, dy: 62, dz: -4, r: 16, sy: 0.78 },
      ];
      for (let i = 0; i < blobs.length; i++) {
        const blob = blobs[i];
        // One leaf material for the whole belt: extra shades only cost draw
        // calls for a mass the player reads as one colour at this distance.
        leafDark.add(
          new THREE.IcosahedronGeometry(1, 0),
          MAT.leavesDark,
          [x + blob.dx * s, blob.dy * s, z + blob.dz * s],
          [lean * 0.2, lean + i, lean * 0.1],
          [blob.r * s, blob.r * s * blob.sy, blob.r * s * 0.92],
        );
      }
    };
    // The belt is planted as overlapping bands, not as rows. The old evenly
    // spaced rings read as an orchard: the player could see wide aisles and
    // rightly asked why the king could not walk between the trunks. Three
    // tighter bands plus a scattered fill close every gap, and the angular
    // jitter keeps the edge irregular.
    // The first band starts OUTSIDE the collision line (inner + 18): the old
    // first row at inner − 28 put trunks in the meadow the player could walk
    // through. The 18-unit margin holds the thicket, never a trunk you can cross.
    // Three front bands close the visible edge; the belt behind them is
    // filled by scatter, so a fourth hidden row would only cost triangles.
    const bands: { offset: number; step: number; scale: number; spread: number; lod: 'full' | 'far' }[] = [
      { offset: 18, step: 44, scale: 0.9, spread: 12, lod: 'full' },
      { offset: 56, step: 58, scale: 0.98, spread: 22, lod: 'far' },
      { offset: 98, step: 72, scale: 1.05, spread: 30, lod: 'far' },
    ];
    for (const band of bands) {
      const radius = inner + band.offset;
      const count = Math.max(30, Math.round((Math.PI * 2 * radius) / band.step));
      const slot = (Math.PI * 2) / count;
      for (let i = 0; i < count; i++) {
        // Up to 85 % of a slot of scatter: clumps and gaps instead of a
        // drilled row, while the mean spacing keeps the belt opaque.
        const angle = i * slot + (rand() - 0.5) * slot * 0.85;
        const tilt = radius + (rand() - 0.5) * band.spread;
        const x = center + Math.cos(angle) * tilt;
        const z = centerZ + Math.sin(angle) * tilt;
        if (clearOf(x, z)) continue;
        const scale = band.scale * (0.84 + rand() * 0.34);
        const far = band.lod === 'far';
        if (rand() < 0.46) pine(x, z, scale, rand() * 6.28, far);
        else broadleaf(x, z, scale, rand() * 6.28, far);
        // One companion in five positions: the canopies merge into a real
        // thicket and the eye finds no gap to slip through. It never gets a
        // trunk, because it always stands inside the mass, not on the edge.
        if (rand() < 0.2) {
          const ca = angle + (rand() - 0.5) * 0.05;
          const cr = tilt + (rand() - 0.5) * 26;
          const cx2 = center + Math.cos(ca) * cr;
          const cz2 = centerZ + Math.sin(ca) * cr;
          if (!clearOf(cx2, cz2)) {
            const s2 = band.scale * (0.72 + rand() * 0.3);
            if (rand() < 0.5) pine(cx2, cz2, s2, rand() * 6.28, true);
            else broadleaf(cx2, cz2, s2, rand() * 6.28, true);
          }
        }
      }
    }
    // Scattered fill through the whole belt: the inner bands make the wall,
    // this closes the aisles behind it.
    for (let i = 0; i < 45; i++) {
      const angle = rand() * Math.PI * 2;
      const radius = inner + 14 + rand() * (outer - inner - 24);
      const x = center + Math.cos(angle) * radius;
      const z = centerZ + Math.sin(angle) * radius;
      if (clearOf(x, z)) continue;
      const scale = 0.82 + rand() * 0.35;
      if (rand() < 0.42) pine(x, z, scale, rand() * 6.28, true);
      else broadleaf(x, z, scale, rand() * 6.28, true);
    }
    // One rooted front band and a canopy-only belt behind it: seen through the
    // first line, the bare canopies read as depth, and none of them floats past
    // the terrain edge the way the old trunks-less back row did.
    // Thicket along the inner edge: hides the trunk line and gives the forest
    // a soft, irregular border instead of a fence of bare poles. More clumps,
    // spread deeper into the belt, so the edge reads as impassable brush.
    const bushCount = 240;
    for (let i = 0; i < bushCount; i++) {
      const angle = rand() * Math.PI * 2;
      const radius = inner - 6 + rand() * 110;
      const x = center + Math.cos(angle) * radius;
      const z = centerZ + Math.sin(angle) * radius;
      if (clearOf(x, z)) continue;
      const h = 9 + rand() * 11;
      const w = 10 + rand() * 12;
      undergrowth.add(
        new THREE.OctahedronGeometry(1, 0),
        MAT.leavesDark,
        [x, h * 0.45, z],
        [0, rand() * 6.28, 0],
        [w, h, w * 0.8],
      );
    }
    // No dark floor ring under the belt. Its wavy outer edge drew a jagged
    // green mound above the trees, which is exactly the silhouette the player
    // kept reporting. The three tree rows and the thicket close the horizon on
    // their own; the meadow stays continuous under them.
  }

  /**
   * Instanced grass tufts give the foreground parallax. One draw call for the
   * whole field; they are deliberately shadowless.
   */
  private buildTufts(size: number, dungeon: number, chapter: number, season: SeasonId): void {
    const look = seasonDef(season, chapter);
    const tuft = new GeoBuilder();
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
    // Seven thin blades on two radii instead of five fat cones: from above the
    // old tuft read as a dark star, not as grass.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const h = 8 + (i % 4) * 1.6;
      const tilt = 0.2 + (i % 3) * 0.07;
      tuft.add(
        new THREE.ConeGeometry(0.5, h, 3),
        bladeMat,
        [Math.cos(a) * (1.3 + (i % 2) * 0.8), h / 2, Math.sin(a) * (1.3 + (i % 2) * 0.8)],
        [Math.sin(a) * tilt, a, -Math.cos(a) * tilt],
      );
    }
    const merged = tuft.build(false, false);
    const mesh = merged.children[0] as THREE.Mesh | undefined;
    if (!mesh) return;
    const rand = hash(size * 11 + dungeon * 7 + chapter * 3);
    const lanes = approachLanes(size, this.keepX, this.keepY, this.dungeon);
    const places: { x: number; z: number; rot: number; scale: number }[] = [];
    let guard = 0;
    while (places.length < 1150 && guard < 14000) {
      guard++;
      const x = 40 + rand() * (size - 80);
      const z = 40 + rand() * (size - 80);
      if (Math.hypot(x - this.keepX, z - this.keepY) < 84) continue;
      if (distanceToLanes(x, z, lanes) < 28) continue;
      // Keep the cardinal camp roads (keep gate → bailey gate) clear too.
      if (Math.hypot(x - this.keepX, z - this.keepY) > 58 && Math.min(Math.abs(x - this.keepX), Math.abs(z - this.keepY)) < 24) continue;
      places.push({ x, z, rot: rand() * Math.PI * 2, scale: 0.45 + rand() * 0.55 });
    }
    const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, Math.max(1, places.length));
    inst.frustumCulled = false;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const color = new THREE.Color();
    const dark = new THREE.Color(look.tuftDark);
    const light = new THREE.Color(look.tuftLight);
    places.forEach((p, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot);
      m.compose(new THREE.Vector3(p.x, 0, p.z), q, new THREE.Vector3(p.scale, p.scale, p.scale));
      inst.setMatrixAt(i, m);
      color.copy(dark).lerp(light, rand());
      inst.setColorAt(i, color);
    });
    inst.count = places.length;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.props.add(inst);
  }

  /**
   * Wildflower clumps: a real stem, two leaves and five round petals around a
   * heart. The old version was a flat six-sided disc lying 0.7 u above the
   * grass, which the game camera reduced to a coloured speck: it never read as
   * a flower. Two instanced meshes (stems, blossoms) keep the whole meadow at
   * two draw calls.
   */
  private buildFlowers(size: number, dungeon: number, chapter: number, season: SeasonId): void {
    const look = seasonDef(season, chapter);
    if (look.flowerDensity <= 0 || look.flowers.length === 0) return;
    const stems = new GeoBuilder();
    // A bare three-sided stem: 405 field flowers are on screen at once, and the
    // full village budget gate is 300 k triangles. The blossom is four flat
    // triangular petals and a small centre (16 triangles, not 48 per sphere).
    // Open-ended: the caps are hidden by the ground and the blossom.
    stems.add(new THREE.CylinderGeometry(0.12, 0.18, 3.2, 3, 1, true), MAT.leavesDark, [0, 1.6, 0]);
    const stemMesh = stems.build(false, false).children[0] as THREE.Mesh | undefined;

    const blossom = new GeoBuilder();
    const petal = new THREE.CircleGeometry(0.95, 3);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      blossom.add(petal, MAT.ghost, [Math.cos(a) * 1.05, 0.02, Math.sin(a) * 1.05], [-Math.PI / 2, 0, 0], [1.35, 0.7, 1]);
    }
    blossom.add(new THREE.CircleGeometry(0.5, 4), MAT.ghost, [0, 0.04, 0], [-Math.PI / 2, 0, 0]);
    const bloomMesh = blossom.build(false, false).children[0] as THREE.Mesh | undefined;
    if (!stemMesh || !bloomMesh) return;

    const petalMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, side: THREE.DoubleSide });
    const rand = hash(size * 5 + dungeon * 13 + chapter * 29);
    const lanes = approachLanes(size, this.keepX, this.keepY, this.dungeon);
    const centers: { x: number; z: number }[] = [];
    let guard = 0;
    const targetCenters = Math.round(64 * look.flowerDensity);
    while (centers.length < targetCenters && guard < 4000) {
      guard++;
      const x = 60 + rand() * (size - 120);
      const z = 60 + rand() * (size - 120);
      if (Math.hypot(x - this.keepX, z - this.keepY) < 92) continue;
      if (distanceToLanes(x, z, lanes) < 36) continue;
      centers.push({ x, z });
    }
    const places: { x: number; z: number; rot: number; scale: number; tilt: number; color: number }[] = [];
    const colors = look.flowers;
    for (const c of centers) {
      const count = 4 + Math.floor(rand() * 5);
      for (let i = 0; i < count; i++) {
        places.push({
          x: c.x + (rand() - 0.5) * 38,
          z: c.z + (rand() - 0.5) * 32,
          rot: rand() * Math.PI * 2,
          scale: 0.65 + rand() * 0.55,
          tilt: (rand() - 0.5) * 0.28,
          color: colors[Math.floor(rand() * colors.length)],
        });
      }
    }

    const stemInst = new THREE.InstancedMesh(stemMesh.geometry, MAT.leavesDark, Math.max(1, places.length));
    const bloomInst = new THREE.InstancedMesh(bloomMesh.geometry, petalMaterial, Math.max(1, places.length));
    for (const inst of [stemInst, bloomInst]) {
      inst.frustumCulled = false;
      inst.castShadow = false;
      this.props.add(inst);
    }
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const color = new THREE.Color();
    places.forEach((f, i) => {
      // Stem rooted in the grass.
      e.set(0, f.rot, 0);
      q.setFromEuler(e);
      m.compose(new THREE.Vector3(f.x, 0, f.z), q, new THREE.Vector3(f.scale, f.scale, f.scale));
      stemInst.setMatrixAt(i, m);
      // Blossom on top, tilted toward the sun.
      const height = (3.2 + 0.12) * f.scale;
      e.set(f.tilt, f.rot, f.tilt * 0.5);
      q.setFromEuler(e);
      m.compose(new THREE.Vector3(f.x, height, f.z), q, new THREE.Vector3(f.scale, f.scale, f.scale));
      bloomInst.setMatrixAt(i, m);
      color.setHex(f.color);
      bloomInst.setColorAt(i, color);
    });
    for (const inst of [stemInst, bloomInst]) {
      inst.count = places.length;
      inst.instanceMatrix.needsUpdate = true;
    }
    if (bloomInst.instanceColor) bloomInst.instanceColor.needsUpdate = true;
  }

  /** Called after assets finish loading so a first frame is never blocked. */
  whenReady(callback: () => void): void {
    void this.loadPromise.then(callback);
  }

  setQuality(high: boolean): void {
    this.props.traverse((child) => {
      if (child instanceof THREE.InstancedMesh) child.castShadow = high;
    });
  }
}
