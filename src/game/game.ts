import type {
  ActiveBuff,
  BuildingType,
  CardId,
  LevelCard,
  Coin,
  Enemy,
  FloatText,
  Particle,
  Phase,
  Projectile,
  RuntimeHero,
  SaveData,
  Shockwave,
  SlotRuntime,
  Soldier,
  WavePlan,
} from '../types';
import { BALANCE, HERO_HEIGHT, clamp, courtRadius, donjonFootprint, dungeonCost, dungeonForTier, dungeonHp, dungeonName, fmt, prepSecondsFor, tierCap } from '../data/balance';
import { BUILDINGS, buildingStats, canUpgrade, nextTierCost, SLOTS } from '../data/buildings';
import { buildRadiusFor } from '../data/building-scale';
import { CHAPTERS, chapterOf } from '../data/chapters';
import { HEROES } from '../data/heroes';
import { ENEMIES, enemyScale } from '../data/enemies';
import { approachLanes, distanceToLanes, GATE_GUARD_KIND, gateAngles, gateGuardPoints, gateRadius } from '../data/lanes';
import { FOREST_DEPTH, forestInnerRadius } from '../data/forest';
import { RAMPART_YARD_RADIUS, clampRampart, rampartHpMult, rampartName, rampartUpgradeCost } from '../data/rampart';
import { CARD_BY_ID, dealCards } from '../data/level-cards';
import { castSkill, updateSkillEffects } from './skills';
import { pick, t } from '../data/i18n';
import { audio } from '../core/audio';
import { InputManager } from '../core/input';
import { persistSave } from '../core/save';
import { addHeroXp, addQuestProgress, buildingAuras, computeHero, costForBuild, costForUpgrade, productionPerSecond, randomRelic, unlockedSkills, checkAchievements } from './progress';
import { buildSpawnQueue, generateWave, openingPace } from './waves';
import { SpatialHash } from './spatial';
import { makeGround } from '../render/ground';
import type { DerivedHero } from './progress';
import { damageEnemy, updateWorld } from './world';
import { spawnAmbientCoin, spawnCoinBurst, spawnParticle, spawnShock, spawnText } from './world';
import { addPitFerveur, createFieldZones, endPitRound, pitLootMultiplier, trainingBonus, updatePit, updateTraining, type FieldZones } from './field-zones';
import { zoneAnchors } from '../data/zone-anchors';
import { PIT_FERVEUR_CHAMPION, PIT_FERVEUR_KILL } from '../data/pit';

export interface WaveResult {
  wave: number;
  kills: number;
  record: boolean;
  reward: number;
  bonus: number;
  coinsCollected: number;
  boss: boolean;
  chest: boolean;
  relic: string | null;
  crowns: number;
  firstClear: boolean;
  totalCoins: number;
}

export interface GameHost {
  syncHud(): void;
  toast(message: string, kind?: 'info' | 'good' | 'bad' | 'gold'): void;
  showReward(result: WaveResult): void;
  showWaveSummary(result: WaveResult): void;
  showCards(cards: LevelCard[], pick: (id: CardId) => void): void;
  showDefeat(tip: string): void;
  showLevelUp(levels: number): void;
  showRelic(id: string): void;
  showBuildMenu(slot: SlotRuntime | null): void;
  showSlotInfo(slot: SlotRuntime): void;
  showBranchMenu(slot: SlotRuntime | null): void;
  closeModal(): void;
  showPause(): void;
  /** E6: open the Force/Endurance/Speed picker on first training. */
  showTrainingChoice(domain: 'force' | 'endurance' | 'speed'): void;
  onTutorial(step: number): void;
  refreshAll(): void;
}

export class Game {
  canvas: HTMLCanvasElement;
  host: GameHost;
  save: SaveData;
  derived: DerivedHero;
  input: InputManager;

  slots: SlotRuntime[] = [];
  enemies: Enemy[] = [];
  coins: Coin[] = [];
  projectiles: Projectile[] = [];
  soldiers: Soldier[] = [];
  particles: Particle[] = [];
  texts: FloatText[] = [];
  shocks: Shockwave[] = [];
  enemyById = new Map<number, Enemy>();
  poolEnemies: Enemy[] = [];
  poolCoins: Coin[] = [];
  poolProjectiles: Projectile[] = [];
  poolParticles: Particle[] = [];
  spatial = new SpatialHash(90);

  hero: RuntimeHero;
  /** G7: a discreet +25 % help after three defeats in a row, one wave only. */
  helpBonus = 0;
  /** C2: shared cadence of the smoke emitters over damaged buildings. */
  smokeTimer = 0;
  donjonHp = 1;
  donjonMax = 1;
  wave = 1;
  plan: WavePlan;
  phase: Phase = 'prep';
  prepLeft: number = BALANCE.prepSeconds;
  spawnQueue: { enemyId: string; direction: number; elite: boolean; delay: number; waveIndex: number }[] = [];
  spawnIndex = 0;
  spawnTimer = 0;
  time = 0;
  timeScale = 1;
  /**
   * I2 — furthest ground the current camera sees, written by the frame loop
   * from the renderer. The horde marches at 2.5× beyond it and eases back to
   * its real speed as it crosses the edge of the screen.
   */
  visibleRadius = 1200;
  slowTimer = 0;
  shake = 0;
  shakeX = 0;
  shakeY = 0;
  hitstop = 0;
  combo = 0;
  comboTimer = 0;
  /** Seconds of frenzy left: the reward for a long kill streak. */
  frenzy = 0;
  coinsAtWaveStart = 0;
  coinsEarnedWave = 0;
  killsWave = 0;
  bossEnemy: Enemy | null = null;
  bossKilled = false;
  activeSlot: SlotRuntime | null = null;
  /** Circle the hero is currently standing in, if any. */
  circling: SlotRuntime | null = null;
  /** Set once the first building finishes, to release wave 1. */
  firstBuildDone = false;
  /** Optional confirmation (settings) for the circle the hero stands in. */
  circleConfirmed = false;
  radialSlot: SlotRuntime | null = null;
  lastRadialSlot: SlotRuntime | null = null;
  radialWasOpen = false;
  freeDismissed: SlotRuntime | null = null;
  ground: HTMLCanvasElement | null = null;
  groundKey = '';
  paused = false;
  /** E5: 3-second countdown after unpausing, world still frozen. */
  resumeIn = 0;
  /** E6/E7: training ground and enemy pit, outside the walls. */
  zones!: FieldZones;
  tutorialStep = 0;
  /** Cards chosen this chapter: they last until the chapter ends. */
  cards: CardId[] = [];
  /** Shuffled deck: every power comes up once before any repeats. */
  cardBag: CardId[] = [];
  pendingCards: LevelCard[] | null = null;
  cardDelay = 0;
  summaryTimer = 0;
  summary: WaveResult | null = null;
  visibleSlots = new Set<string>();
  dripTimer = 0;
  auraTimer = 0;
  autosaveTimer = 0;
  achTimer = 0;
  spawnedTotal = 0;
  killedTotal = 0;
  buffs: ActiveBuff[] = [];
  shield = 0;
  shieldTimer = 0;
  downTimer = 0;
  whirlTimer = 0;
  whirlTick = 0;
  rainTimer = 0;
  rainTick = 0;
  dashTimer = 0;
  dashX = 0;
  dashY = 0;
  /** Only the charge skill damages on contact; a dodge must stay defensive. */
  dashHit = false;
  dodgeCd = 0;
  invuln = 0;
  skillFx: { id: string; x: number; y: number; time: number; max: number }[] = [];
  worldSize = 900;
  /** The keep is deliberately off-centre: a lived-in fortress, not a grid. */
  keepX = 495;
  keepY = 442;
  fps = 60;
  quality = 1;
  /** Auto quality only changes after 3 s of consistent FPS samples. */
  private autoQualityWant = 0;
  private autoQualityHold = 0;
  reducedFx = false;
  pausedAt = 0;
  offlineSeconds = 0;
  offlineCoins = 0;
  nextEnemyId = 1;
  debug = false;
  dustTimer = 0;
  /** A1 — seconds the hero has pushed against the bailey without moving. */
  gateBlocked = 0;
  totalPlaytime = 0;
  /** Monotonic world clock for seasons and hours; unlike totalPlaytime it survives saveNow(). */
  envClock = 0;
  lastFrame = 0;

  constructor(canvas: HTMLCanvasElement, save: SaveData, host: GameHost) {
    this.canvas = canvas;
    this.save = save;
    this.host = host;
    if (!Array.isArray(this.save.pendingBuilds)) this.save.pendingBuilds = [];
    this.derived = computeHero(save);
    this.reducedFx = save.settings.reducedFx;
    this.hero = this.makeHero();
    this.input = new InputManager(canvas);
    this.input.onGesture = () => audio.init();
    this.input.onLaunch = () => this.onLaunchPressed();
    this.input.onDodge = () => this.tryDodge();
    this.input.onPause = () => this.host.showPause();
    this.input.onSkill = (i) => this.useSkill(i);
    this.input.onAnyKey = () => this.onFirstInteraction();
    this.wave = Math.max(1, save.currentWave);
    this.plan = generateWave(this.wave);
    this.tutorialStep = save.tutorial;
    this.initSlots();
    this.zones = createFieldZones(this);
    this.placeHeroAtGate();
    this.refundPendingBuilds();
    this.refreshDonjonMax(true);
    this.rebuildGround();
    this.applySettings();
    const calm = this.wave === 1 && !this.firstBuildDone;
    this.enterPrep(calm ? BALANCE.initialPrepSeconds : prepSecondsFor(this.wave), true);
    this.debug = new URLSearchParams(location.search).get('debug') === '1';
    this.refreshHud();
  }

  /**
   * South-gate spawn, clear of the Donjon's terrace.
   *
   * The terrace grows with the Donjon (4.3 H wide at level 1). A fixed 96 u
   * offset put the king 23 u from the plinth: he spawned in its shadow, and
   * the shadow measurement could no longer read his own outline.
   */
  gateSpawnY(): number {
    return this.keepY + Math.max(96, donjonFootprint(this.save.dungeon) / 2 + 72);
  }

  /**
   * One owner for the Donjon pool: Donjon level × prestige × bought ramparts.
   * A rampart level adds 4 % max HP; the current damage is kept, and the new
   * stone only adds the difference, it never heals the keep for free.
   */
  private refreshDonjonMax(fill = false): void {
    const vigor = 1 + (this.save.prestige.bonuses.vigor ?? 0) * 0.1;
    const next = Math.round(dungeonHp(this.save.dungeon) * vigor * rampartHpMult(this.save.rampart));
    const gain = Math.max(0, next - this.donjonMax);
    this.donjonMax = next;
    if (fill) this.donjonHp = next;
    else this.donjonHp = Math.min(next, this.donjonHp + gain);
  }

  /** Hero starts (and respawns) just outside the south gate. */
  placeHeroAtGate(): void {
    this.hero.x = this.keepX;
    this.hero.y = this.gateSpawnY();
  }

  makeHero(): RuntimeHero {
    const d = this.derived;
    return {
      id: d.id,
      x: this.keepX,
      y: this.gateSpawnY(),
      vx: 0,
      vy: 0,
      dir: 1,
      hp: d.maxHp,
      maxHp: d.maxHp,
      level: this.save.hero.level,
      damage: d.damage,
      rate: d.rate,
      range: d.range,
      speed: d.speed,
      magnet: d.magnet,
      coinBonus: d.coinMult,
      regen: d.regen,
      crit: d.crit,
      attackCd: 0,
      skillCd: {},
      buffs: {},
      anim: 0,
      swing: 0,
      moving: false,
      hitFlash: 0,
      downCount: 0,
      facing: 0,
    };
  }

  initSlots(): void {
    // A wider realm than before: build circles need real breathing room, and
    // the four approach roads need a long, readable outside stretch.
    // E6/E7 need real land outside the wall for two 8–10 H zones. The old
    // 1220-unit island left a 245-unit strip, less than the pit's diameter.
    const size = 1600 + 70 * (this.save.dungeon - 1);
    this.worldSize = size;
    const half = size / 2;
    this.keepX = half + size * 0.07;
    this.keepY = half - size * 0.025;
    // Keep paid construction that is running when the Donjon replots the
    // bailey: the plot moves, the task must not vanish with the old slot.
    const tasks = new Map(this.slots.map((slot) => [slot.id, slot.task] as const));
    this.slots = [];
    // Normalized slot coordinates map to this radius around the keep. The
    // courtyard follows the Donjon footprint, so a taller keep pushes the
    // plots out instead of being shrunk to avoid them.
    const spread = half * 0.82;
    // Every plot lives inside the bailey, clear of the irregular invasion
    // roads: the old spiral pushed tier-3 plots through the wall and onto the
    // crossroads.
    const maxRadius = gateRadius(size, this.save.dungeon) - 86;
    const court = courtRadius(this.save.dungeon);
    const lanes = approachLanes(size, this.keepX, this.keepY, this.save.dungeon);
    for (const def of SLOTS) {
      let rawX = def.nx * spread;
      let rawY = def.ny * spread;
      const rawRadius = Math.max(0.001, Math.hypot(rawX, rawY));
      const radius = Math.min(maxRadius, Math.max(court, rawRadius));
      if (radius !== rawRadius) {
        rawX = (rawX / rawRadius) * radius;
        rawY = (rawY / rawRadius) * radius;
      }
      let px = this.keepX + rawX;
      let py = this.keepY + rawY;
      // Nudge a plot that landed on a road outwards until it clears the lane.
      for (let attempt = 0; attempt < 8 && distanceToLanes(px, py, lanes) < 72; attempt++) {
        const dx = px - this.keepX;
        const dy = py - this.keepY;
        const len = Math.max(1, Math.hypot(dx, dy));
        px += (dx / len) * 26;
        py += (dy / len) * 26;
      }
      this.slots.push({
        ...def,
        x: px,
        y: py,
        building: this.save.buildings[def.id] ?? null,
        task: tasks.get(def.id) ?? null,
        pulse: Math.random() * Math.PI * 2,
        touched: 0,
        dwell: 0,
        buildProgress: 0,
        armed: true,
      });
    }
    // One guard plot per gate enemies can reach: every arrival point gets a
    // build circle for a watchpost, independent of the three-circle rotation
    // of the ad below. Clearance is measured against the plots already laid
    // out, so no guard circle overlaps a normal one.
    let guardIndex = 0;
    for (const guard of gateGuardPoints(size, this.keepX, this.keepY, this.save.dungeon, this.slots.map((s) => ({ x: s.x, y: s.y })))) {
      const guardId = `gate${guardIndex++}`;
      this.slots.push({
        id: guardId,
        nx: 0,
        ny: 0,
        unlock: 1,
        kind: GATE_GUARD_KIND,
        guard: true,
        x: guard.x,
        y: guard.y,
        // A gate tower is a real investment: keep it when the Donjon level
        // replots the bailey. The old fixed `null` erased every guard tower
        // on upgrade, which is why the player had to rebuild them each time.
        building: this.save.buildings[guardId] ?? null,
        task: tasks.get(guardId) ?? null,
        pulse: Math.random() * Math.PI * 2,
        touched: 0,
        dwell: 0,
        buildProgress: 0,
        armed: true,
      });
    }
    // The rampart yard: one fixed site against the wall, beside the main gate.
    // It is not part of the three-circle rotation: the city wall must always
    // have a visible place to be improved.
    const yard = this.rampartYardPoint(lanes);
    this.slots.push({
      id: 'rampart',
      nx: 0,
      ny: 0,
      unlock: 1,
      kind: 'wall',
      rampart: true,
      x: yard.x,
      y: yard.y,
      building: null,
      task: tasks.get('rampart') ?? null,
      pulse: Math.random() * Math.PI * 2,
      touched: 0,
      dwell: 0,
      buildProgress: 0,
      armed: true,
    });
    // F1e: a 2 H-wide corridor from the keep to every gate must stay free for
    // the whole campaign, so no plot may sit on a gate approach.
    this.clearGateApproaches(lanes, court);
    // E2.7: separate the circles before anything reads their positions.
    this.relaxSlots(maxRadius, court, lanes);
    // Relaxation can push a ring back into a corridor: clear them again.
    this.clearGateApproaches(lanes, court);
    // The gate clearance can also push a guard tower back onto the yard. Every
    // other plot is settled now, so pick the yard's final spot last (visible
    // rings never overlap).
    this.settleYard(lanes);
    this.firstBuildDone = !!this.save.flags.firstBuild || Object.keys(this.save.buildings ?? {}).length > 0;
    this.refreshVisibleSlots();
    this.repositionZones();
  }

  /**
   * One site against the wall, clear of the roads, the gate corridor and the
   * other build circles. It scans a little around the main gate and keeps the
   * spot with the most room, so every chapter has its builder's yard.
   */
  private rampartYardPoint(lanes: ReturnType<typeof approachLanes>): { x: number; y: number } {
    const gate = gateRadius(this.worldSize, this.save.dungeon);
    const base = gateAngles(lanes)[0] ?? 0;
    let best = { x: this.keepX + Math.cos(base + 0.3) * (gate - 135), y: this.keepY + Math.sin(base + 0.3) * (gate - 135) };
    let bestScore = -Infinity;
    // Stay close to the wall: the yard is a work site against the rampart, not
    // a second market in the middle of the village.
    for (const radius of [gate - 95, gate - 125, gate - 155, gate - 185, gate - 215]) {
      for (const offset of [0.3, -0.3, 0.24, -0.24, 0.38, -0.38, 0.18, -0.18, 0.46, -0.46, 0.6, -0.6]) {
        const angle = base + offset;
        const x = this.keepX + Math.cos(angle) * radius;
        const y = this.keepY + Math.sin(angle) * radius;
        if (distanceToLanes(x, y, lanes) < 82) continue;
        let clear = Infinity;
        for (const slot of this.slots) {
          if (slot.rampart) continue;
          clear = Math.min(clear, Math.hypot(x - slot.x, y - slot.y) - (this.slotRadius(slot) + RAMPART_YARD_RADIUS));
        }
        // The gate corridor is 2 H wide; keep the yard's full circle beside it.
        const lateral = Math.abs((x - this.keepX) * -Math.sin(base) + (y - this.keepY) * Math.cos(base));
        clear = Math.min(clear, lateral - (RAMPART_YARD_RADIUS + HERO_HEIGHT * 2));
        // A real overlap is never a trade-off: only a positive clearance can
        // win, even if it sits farther from the wall.
        const score = clear < 0
          ? clear * 8 - Math.abs(offset) * 18 - (gate - radius) * 0.2
          : Math.min(clear, 160) - Math.abs(offset) * 18 - (gate - radius) * 1.2;
        if (score > bestScore) {
          bestScore = score;
          best = { x, y };
        }
      }
    }
    return best;
  }

  /**
   * Final placement of the yard, after every other plot has stopped moving.
   * The ordinary relax pass runs before the gate clearance, so a guard tower
   * pushed clear of a doorway could land on the yard. Re-scanning here keeps
   * the two rings apart without touching the plots again.
   */
  private settleYard(lanes: ReturnType<typeof approachLanes>): void {
    const yard = this.slots.find((slot) => slot.rampart);
    if (!yard) return;
    const spot = this.rampartYardPoint(lanes);
    yard.x = spot.x;
    yard.y = spot.y;
    // The scan grid is discrete: a circle can end a fraction of a unit inside
    // a neighbour. Nudge the yard out of any placed ring, then let it settle.
    const neighbours = this.slots.filter((slot) => slot !== yard && this.isSlotPlaced(slot));
    for (let pass = 0; pass < 10; pass++) {
      let moved = false;
      for (const slot of neighbours) {
        const min = this.slotRadius(slot) + RAMPART_YARD_RADIUS + 2;
        let dx = yard.x - slot.x;
        let dy = yard.y - slot.y;
        let d = Math.hypot(dx, dy);
        if (d >= min) continue;
        if (d < 0.01) {
          dx = 1;
          dy = 0;
          d = 1;
        }
        const need = min - d;
        yard.x += (dx / d) * need;
        yard.y += (dy / d) * need;
        moved = true;
      }
      if (!moved) break;
    }
  }

  /**
   * G — the training ground and the pit belong OUTSIDE the bailey. The island
   * grows by 70 units per Donjon level, so their construction-time anchors
   * end up inside the new wall after an upgrade and the two zones read as two
   * arenas inside the village. Re-anchor them on every replot, keeping their
   * progress (level, streak, rooms).
   */
  repositionZones(): void {
    if (!this.zones) return;
    const spots = zoneAnchors(this.worldSize, this.keepX, this.keepY, this.save.dungeon);
    const training = this.zones.training;
    training.x = spots.training.x;
    training.y = spots.training.y;
    training.radius = spots.training.radius;
    const pit = this.zones.pit;
    pit.x = spots.pit.x;
    pit.y = spots.pit.y;
    pit.rx = spots.pit.rx;
    pit.ry = spots.pit.ry;
  }

  /**
   * Plot availability. The Donjon opens the later rings; the first two extra
   * plots are saved for the ad-like opening (second circle after wave 1,
   * barracks after wave 2) instead of showing 31 rings at once.
   */
  /** E2: a build circle is sized to its plot's footprint, plus a margin. */
  slotRadius(slot: Pick<SlotRuntime, 'kind' | 'rampart'>): number {
    if (slot.rampart) return RAMPART_YARD_RADIUS;
    return slot.kind === 'free' ? BALANCE.buildRadius : buildRadiusFor(slot.kind);
  }

  /**
   * E2.7 — circles never overlap. The hand-authored slots keep their character,
   * then unlocked circles are separated by a few relaxation passes (and pushed
   * off the roads again), so a new scale never leaves two rings on top of each
   * other. Locked plots still overlap at low Donjon levels, where they are not
   * drawn; they separate as the bailey grows.
   */
  private relaxSlots(maxRadius: number, court: number, lanes: ReturnType<typeof approachLanes>): void {
    const active = this.slots.filter((slot) => slot.guard || slot.unlock <= this.save.dungeon);
    for (let pass = 0; pass < 60; pass++) {
      let moved = false;
      for (let i = 0; i < active.length; i++) {
        for (let j = i + 1; j < active.length; j++) {
          const a = active[i];
          const b = active[j];
          const min = this.slotRadius(a) + this.slotRadius(b) + 10;
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let d = Math.hypot(dx, dy);
          if (d >= min) continue;
          if (d < 0.01) {
            dx = 1;
            dy = 0;
            d = 1;
          }
          const push = (min - d) / 2;
          a.x -= (dx / d) * push;
          a.y -= (dy / d) * push;
          b.x += (dx / d) * push;
          b.y += (dy / d) * push;
          moved = true;
        }
      }
      for (const slot of active) {
        if (slot.guard || slot.rampart) continue;
        const dx = slot.x - this.keepX;
        const dy = slot.y - this.keepY;
        const d = Math.hypot(dx, dy) || 1;
        const room = Math.max(court + 12, Math.min(maxRadius, d));
        slot.x = this.keepX + (dx / d) * room;
        slot.y = this.keepY + (dy / d) * room;
      }
      if (!moved) break;
    }
    // Any circle pushed back onto a road is nudged outwards, as before.
    for (const slot of active) {
      if (slot.guard || slot.rampart) continue;
      for (let attempt = 0; attempt < 10 && distanceToLanes(slot.x, slot.y, lanes) < 72; attempt++) {
        const dx = slot.x - this.keepX;
        const dy = slot.y - this.keepY;
        const len = Math.max(1, Math.hypot(dx, dy));
        slot.x += (dx / len) * 22;
        slot.y += (dy / len) * 22;
      }
    }
  }

  /**
   * F1e — keep every gate approach clear. A plot whose centre lies within
   * (2 H + its own radius) of the straight line from the courtyard to a gate
   * is pushed sideways, tangentially, instead of growing the buildings or the
   * walls. This is what keeps every circle reachable by a 2 H corridor.
   */
  private clearGateApproaches(lanes: ReturnType<typeof approachLanes>, court: number): void {
    const gate = gateRadius(this.worldSize, this.save.dungeon);
    const angles = gateAngles(lanes);
    for (const slot of this.slots) {
      // The yard is pinned against the wall and settled separately: pushing it
      // here would drag it back onto a road.
      if (!this.isSlotPlaced(slot) || slot.rampart) continue;
      for (const angle of angles) {
        const ux = Math.cos(angle);
        const uy = Math.sin(angle);
        const px = slot.x - this.keepX;
        const py = slot.y - this.keepY;
        const along = px * ux + py * uy;
        const lateral = px * -uy + py * ux;
        if (along < court * 0.55 || along > gate + 20) continue;
        const need = this.slotRadius(slot) + HERO_HEIGHT * 2;
        if (Math.abs(lateral) >= need) continue;
        const side = lateral >= 0 ? 1 : -1;
        // Guards are meant to stand beside the door: a full sideways push would
        // drop one onto the rampart yard. A short nudge clears the 2 H mouth
        // without sending the ring across the bailey.
        const push = slot.guard ? Math.min(need - Math.abs(lateral) + 2, 24) : need - Math.abs(lateral) + 2;
        slot.x += -uy * side * push;
        slot.y += ux * side * push;
      }
    }
  }

  /** Plots still on this Donjon level take part in placement. */
  private isSlotPlaced(slot: SlotRuntime): boolean {
    return slot.guard || slot.unlock <= this.save.dungeon;
  }

  isSlotUnlocked(slot: SlotRuntime): boolean {
    // A gate guard is always offered: it defends the walls and never competes
    // with the three cheapest circles the ad reveals. The rampart yard is a
    // permanent fixture of the city for the same reason.
    if (slot.guard || slot.rampart) return true;
    if (slot.unlock > this.save.dungeon) return false;
    if (slot.id === 's2' && this.save.stats.waves < 1) return false;
    if (slot.id === 's3' && this.save.stats.waves < 2) return false;
    return this.visibleSlots.has(slot.id);
  }

  /**
   * Progressive reveal: one new build circle per purchase, three at most.
   * The ad never shows the whole base at once; every purchase uncovers the
   * next opportunity, which is what keeps the thumb moving.
   */
  refreshVisibleSlots(): void {
    const candidates: { slot: SlotRuntime; cost: number }[] = [];
    for (const slot of this.slots) {
      // Gate guards and the rampart yard stay unlocked on their own; keep the
      // rotating three circles for farms, mines and the rest of the bailey.
      if (slot.guard || slot.rampart) continue;
      if (slot.task) {
        // A site under construction keeps its ring: leaving must never erase
        // the one action the player already paid for.
        candidates.push({ slot, cost: 0 });
        continue;
      }
      if (slot.unlock > this.save.dungeon) continue;
      if (!slot.building && slot.id === 's2' && this.save.stats.waves < 1) continue;
      if (!slot.building && slot.id === 's3' && this.save.stats.waves < 2) continue;
      const action = this.circleAction(slot);
      if (!action) continue;
      candidates.push({ slot, cost: action.cost });
    }
    // The three cheapest actions stay on the map, so there is always a circle
    // within reach of the current purse; buying one slides the next one in.
    candidates.sort((a, b) => a.cost - b.cost);
    this.visibleSlots = new Set(candidates.slice(0, 3).map((c) => c.slot.id));
  }

  /** Cheapest circle the player can pay for right now (nearest on a tie). */
  guideTarget(): SlotRuntime | null {
    let best: SlotRuntime | null = null;
    let bestCost = Infinity;
    let bestDist = Infinity;
    for (const slot of this.slots) {
      if (!this.isSlotUnlocked(slot)) continue;
      if (slot.task) return slot;
      const action = this.circleAction(slot);
      if (!action || this.save.coins < action.cost) continue;
      const d = Math.hypot(slot.x - this.hero.x, slot.y - this.hero.y);
      if (action.cost < bestCost || (action.cost === bestCost && d < bestDist)) {
        bestCost = action.cost;
        bestDist = d;
        best = slot;
      }
    }
    return best;
  }

  cardPower(kind: CardId): number {
    let n = 0;
    for (const card of this.cards) if (card === kind) n += 1;
    return n;
  }

  /** Cost and effect of the action offered by a plot, if any. */
  circleAction(slot: SlotRuntime): { type: BuildingType; upgrade: boolean; repair: boolean; cost: number } | null {
    if (slot.task) return null;
    if (slot.rampart) {
      const cost = rampartUpgradeCost(this.save.rampart, this.save.dungeon);
      if (cost <= 0) return null;
      return { type: 'wall', upgrade: true, repair: false, cost };
    }
    const b = slot.building;
    if (b && b.hp <= 0) {
      // A ruin is rebuilt at half price and keeps its tier (C2).
      return { type: b.type, upgrade: true, repair: true, cost: Math.round(costForBuild(b.type, this.save.dungeon) * 0.5) };
    }
    if (b) {
      if (!canUpgrade(b.type, b.tier, this.save.dungeon)) return null;
      return { type: b.type, upgrade: true, repair: false, cost: costForUpgrade(this.save, b.type, b.tier) };
    }
    if (slot.kind === 'free') return null;
    return { type: slot.kind, upgrade: false, repair: false, cost: costForBuild(slot.kind, this.save.dungeon) };
  }

  rebuildGround(force = false): void {
    const key = `${this.worldSize}|${chapterOf(this.wave)}|${this.save.dungeon}`;
    if (!force && key === this.groundKey && this.ground) return;
    this.groundKey = key;
    this.ground = makeGround(
      this.worldSize,
      chapterOf(this.wave),
      this.save.dungeon,
      this.slots.map((s) => ({ x: s.x, y: s.y })),
      this.wave * 31 + this.save.dungeon,
    );
  }

  refreshDerived(): void {
    this.derived = computeHero(this.save);
    const h = this.hero;
    // E6: permanent, small training gains (never a replacement for levels).
    const trained = trainingBonus(this);
    const help = 1 + this.helpBonus;
    h.maxHp = this.derived.maxHp * trained.hp * help;
    h.damage = this.derived.damage * trained.damage * help;
    h.rate = this.derived.rate;
    h.range = this.derived.range;
    h.speed = this.derived.speed * trained.speed;
    h.hp = Math.min(h.hp, h.maxHp);
    h.magnet = this.derived.magnet;
    h.coinBonus = this.derived.coinMult;
    h.regen = this.derived.regen;
    h.crit = this.derived.crit;
  }

  refreshHud(): void {
    this.host.syncHud();
  }

  applySettings(): void {
    audio.setMuted(!this.save.settings.sound);
    audio.setMusicStyle(this.save.settings.musicStyle);
    this.reducedFx = this.save.settings.reducedFx;
    const preset = this.save.settings.quality;
    if (preset === 'auto') {
      this.applyAutoQuality();
      return;
    }
    // A manual choice is applied at once and clears the automatic hold.
    this.autoQualityWant = 0;
    this.autoQualityHold = 0;
    this.quality = preset === 'high' ? 1 : preset === 'medium' ? 0.75 : 0.55;
  }

  /**
   * Quality the current FPS asks for, with a gap around every threshold.
   * The old 42/56 cut-offs had no hysteresis: a machine sitting on one of them
   * changed quality every 0.5 s, and each change rebuilds the shadow map, the
   * bloom pass and the drawing buffer — a permanent flash on slower browsers.
   */
  private autoQualityTarget(): number {
    const fps = this.fps;
    if (this.quality >= 0.9) return fps < 48 ? 0.75 : 1;
    if (this.quality >= 0.7) return fps < 36 ? 0.55 : fps > 62 ? 1 : 0.75;
    return fps > 54 ? 0.75 : 0.55;
  }

  /** Only step after six consecutive 0.5 s samples agree (3 s). */
  private applyAutoQuality(): void {
    const want = this.autoQualityTarget();
    if (want === this.quality) {
      this.autoQualityWant = want;
      this.autoQualityHold = 0;
      return;
    }
    if (want !== this.autoQualityWant) {
      this.autoQualityWant = want;
      this.autoQualityHold = 1;
      return;
    }
    this.autoQualityHold++;
    if (this.autoQualityHold < 6) return;
    this.quality = want;
    this.autoQualityHold = 0;
  }

  vibrate(ms: number | number[]): void {
    if (!this.save.settings.vibration) return;
    audio.vibrate(ms);
  }

  onFirstInteraction(): void {
    audio.init();
  }

  onLaunchPressed(): void {
    if (this.phase === 'prep') this.startWave();
  }

  startWave(): void {
    // No dead beat at the bell: a coin is already on the grass.
    this.dripTimer = Math.min(this.dripTimer, 0.4);
    if (this.phase !== 'prep') return;
    const bonus = Math.round(Math.max(0, this.prepLeft) * BALANCE.launchBonusPerSecond);
    if (bonus > 0) {
      this.save.coins += bonus;
      this.save.stats.coinsEarned += bonus;
      spawnText(this, this.hero.x, this.hero.y - 40, `+${fmt(bonus)}`, '#ffe58a', 18);
      audio.play('coinBig');
    }
    this.coinsAtWaveStart = this.save.coins - bonus;
    this.coinsEarnedWave = 0;
    this.killsWave = 0;
    this.spawnedTotal = 0;
    this.killedTotal = 0;
    this.plan = generateWave(this.wave);
    // Announce a newly opened road with a war horn before the first enemy.
    if (this.wave === 6 || this.wave === 16 || this.wave === 21) {
      this.host.toast(t('toast.newRoad'), 'bad');
      audio.play('boss', { volume: 0.5 });
    }
    this.spawnQueue = buildSpawnQueue(this.plan);
    this.spawnIndex = 0;
    this.spawnTimer = 0;
    this.phase = 'wave';
    // A2 — a short coin trail toward the gate the horde will use: something
    // to pick up while the king walks out, and a visible line that points at
    // the next fight. Opening waves only, so the economy stays untouched.
    if (this.wave <= 3) {
      const angles = gateAngles(approachLanes(this.worldSize, this.keepX, this.keepY, this.save.dungeon));
      const heroAngle = Math.atan2(this.hero.y - this.keepY, this.hero.x - this.keepX);
      let gate = angles[0];
      let best = Infinity;
      for (const angle of angles) {
        const delta = Math.abs(Math.atan2(Math.sin(angle - heroAngle), Math.cos(angle - heroAngle)));
        if (delta < best) {
          best = delta;
          gate = angle;
        }
      }
      const radius = gateRadius(this.worldSize, this.save.dungeon);
      const target = { x: this.keepX + Math.cos(gate) * (radius + 120), y: this.keepY + Math.sin(gate) * (radius + 120) };
      for (const f of [0.35, 0.62, 0.88]) {
        spawnCoinBurst(this, this.hero.x + (target.x - this.hero.x) * f, this.hero.y + (target.y - this.hero.y) * f, 1, 1);
      }
    }
    audio.setMusicState(this.plan.isBoss ? 'boss' : 'wave');
    this.prepLeft = 0;
    if (this.zones?.pit.active) endPitRound(this, 'wave');
    if (this.zones) {
      this.zones.training.active = false;
      this.zones.training.dwell = 0;
    }
    this.bossKilled = false;
    this.bossEnemy = null;
    this.radialSlot = null;
    this.host.closeModal();
    this.host.syncHud();
    // Tavern buffs at the start of each wave.
    for (const slot of this.slots) {
      if (slot.building?.type === 'tavern' && slot.building.hp > 0) {
        this.applyTavernBuff(buildingStats('tavern', slot.building.tier).aura);
      }
    }
    if (this.plan.isBoss) {
      audio.play('boss');
      this.shake = 14;
      const bossName = ENEMIES[CHAPTERS[this.plan.chapter - 1].boss]?.name;
      this.host.toast(t('toast.bossIncoming', { name: bossName ? pick(bossName) : 'Boss' }), 'bad');
    } else if (this.plan.special === 'horde') {
      this.host.toast(t('toast.horde'), 'bad');
      audio.play('boss');
    } else if (this.plan.title) {
      this.host.toast(pick(this.plan.title), 'info');
    }
    this.updateTutorialForLaunch();
  }

  applyTavernBuff(powerTier: number): void {
    const kinds: ActiveBuff['kind'][] = ['damage', 'coin', 'speed', 'magnet'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const power = 0.15 + powerTier * 0.6;
    this.buffs = this.buffs.filter((b) => b.kind !== kind);
    this.buffs.push({ kind, time: 35, power });
    const labels: Record<ActiveBuff['kind'], { fr: string; en: string }> = {
      damage: { fr: 'Dégâts', en: 'Damage' },
      coin: { fr: 'Butin', en: 'Loot' },
      speed: { fr: 'Vitesse', en: 'Speed' },
      magnet: { fr: 'Aimant', en: 'Magnet' },
    };
    this.host.toast(t('toast.tavern', { stat: pick(labels[kind]), p: Math.round(power * 100) }), 'good');
  }

  buffPower(kind: ActiveBuff['kind']): number {
    let total = 0;
    for (const b of this.buffs) if (b.kind === kind) total += b.power;
    return total;
  }

  completeWave(): void {
    if (this.phase !== 'wave') return;
    const wave = this.wave;
    const firstClear = wave >= this.save.maxWave;
    const baseReward = this.plan.reward;
    const collected = this.coinsEarnedWave;
    const chest = this.plan.isBoss || Math.random() < 0.3 + this.derived.luck;
    let relic: string | null = null;
    let crowns = 0;
    if (this.plan.isBoss) {
      crowns = 1;
      this.save.crowns += crowns;
      this.save.stats.bosses += 1;
    }
    this.save.coins += baseReward;
    this.save.stats.coinsEarned += baseReward;
    this.save.stats.waves += 1;
    this.save.stats.bestWave = Math.max(this.save.stats.bestWave, wave);
    this.save.flags.defeatStreak = 0;
    this.helpBonus = 0;
    this.save.maxWave = Math.max(this.save.maxWave, wave + 1);
    if (wave >= this.save.currentWave) this.save.currentWave = wave + 1;
    addQuestProgress(this.save, 'waves', 1);
    if (this.plan.isBoss) addQuestProgress(this.save, 'bosses', 1);

    if (chest) {
      // G3 — a boss always pays a relic, never a coin-flip disappointment.
      relic = this.rollRelic(this.plan.isBoss ? 1.25 : 0.45 + this.derived.luck);
      if (relic) this.host.showRelic(relic);
    }
    const nextChapter = chapterOf(wave + 1);
    if (nextChapter !== chapterOf(wave)) this.cards = [];
    const unlocked = this.checkLevelAndUnlocks();
    if (unlocked) this.refreshDerived();
    this.checkAchievementsNow();
    this.save.flags.chests = Number(this.save.flags.chests ?? 0) + (chest ? 1 : 0);
    audio.play(this.plan.isBoss ? 'victory' : 'levelup');
    // Coin shower and fanfare at the end of every wave.
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 30 + Math.random() * 150;
      spawnParticle(this, this.keepX + Math.cos(a) * r, this.keepY + Math.sin(a) * r, 0, -60 - Math.random() * 90, i % 2 ? '#ffe58a' : '#ffd166', 'star', 0.8 + Math.random() * 0.6, 5, 60);
    }
    this.vibrate(40);
    this.saveNow();
    const result: WaveResult = {
      wave,
      kills: this.killsWave,
      record: this.killsWave > (this.save.flags.bestKills ?? 0),
      reward: baseReward,
      bonus: 0,
      coinsCollected: collected,
      boss: this.plan.isBoss,
      chest,
      relic,
      crowns,
      firstClear,
      totalCoins: this.save.coins,
    };
    this.save.flags.bestKills = Math.max(Number(this.save.flags.bestKills ?? 0), this.killsWave);
    // Three-second mini report, then the next prep opens on its own: no click
    // between the player and the next purchase.
    this.phase = 'summary';
    this.summaryTimer = BALANCE.summarySeconds;
    this.summary = result;
    this.saveNow();
    this.host.showWaveSummary(result);
    this.host.syncHud();
  }

  pickCard(id: CardId): void {
    this.cards.push(id);
    this.pendingCards = null;
    this.paused = false;
    const card = CARD_BY_ID[id];
    const label = card ? pick(card.name) : id;
    this.host.toast(label, 'good');
    spawnText(this, this.hero.x, this.hero.y - 52, label, '#9fe3ff', 18);
    this.burst(this.hero.x, this.hero.y - 12, '#9fe3ff', 24);
    audio.play('levelup');
    this.host.syncHud();
  }

  openLevelCards(): void {
    if (this.pendingCards) return;
    // Deal from a shuffled bag, not a random pick out of five: three real
    // choices, and no card comes back before the whole deck has been shown.
    this.pendingCards = dealCards(this.cardBag, 3).map((id) => CARD_BY_ID[id]);
    this.paused = true;
    this.host.showCards(this.pendingCards, (id) => this.pickCard(id));
  }

  gainHeroLevels(levels: number): void {
    if (levels <= 0) return;
    if (this.phase === 'wave' || this.phase === 'prep') {
      this.cardDelay = BALANCE.cardPauseSeconds;
      return;
    }
    this.host.showLevelUp(levels);
  }

  rollRelic(chance: number): string | null {
    if (Math.random() > chance) return null;
    return randomRelic(() => Math.random());
  }

  checkLevelAndUnlocks(): boolean {
    const before = this.hero.level;
    const unlocks = this.unlockedHeroes();
    if (unlocks.length) {
      for (const id of unlocks) {
        this.host.toast(t('toast.heroUnlocked', { name: pick(HEROES[id as keyof typeof HEROES].name) }), 'good');
      }
    }
    if (this.hero.level > before) this.host.showLevelUp(this.hero.level - before);
    return unlocks.length > 0;
  }

  unlockedHeroes(): string[] {
    const out: string[] = [];
    for (const h of Object.values(HEROES)) {
      if (h.unlockWave > 0 && this.save.stats.bestWave >= h.unlockWave && !this.save.hero.unlocked.includes(h.id)) {
        this.save.hero.unlocked.push(h.id);
        out.push(h.id);
      }
    }
    this.save.stats.heroesUnlocked = this.save.hero.unlocked.length;
    return out;
  }

  checkAchievementsNow(): void {
    const unlocked = checkAchievements(this.save);
    for (const a of unlocked) {
      this.host.toast(t('toast.achievement', { n: fmt(a.reward) }), 'gold');
    }
  }

  defeat(): void {
    if (this.phase === 'defeat') return;
    this.phase = 'defeat';
    this.timeScale = 1;
    const kept = Math.floor(this.coinsEarnedWave * BALANCE.defeatKeep);
    this.save.coins = this.coinsAtWaveStart + kept;
    this.coinsEarnedWave = kept;
    // Repair the whole realm after a defeat, as promised by the design.
    for (const slot of this.slots) {
      if (!slot.building) continue;
      const st = buildingStats(slot.building.type, slot.building.tier, slot.building.branch);
      slot.building.maxHp = st.hp * this.derived.buildingHpMult;
      slot.building.hp = slot.building.maxHp;
    }
    this.donjonHp = this.donjonMax;
    this.hero.hp = this.hero.maxHp;
    this.hero.x = this.keepX;
    this.hero.y = this.gateSpawnY();
    this.enemies.length = 0;
    this.spawnQueue = [];
    this.projectiles.length = 0;
    this.combo = 0;
    this.frenzy = 0;
    this.invuln = 0;
    this.dodgeCd = 0;
    this.dashTimer = 0;
    this.dashHit = false;
    this.shake = 22;
    // G7: three defeats in a row earn a discreet one-wave boost, never a
    // permanent crutch and never a nerf of the horde.
    this.save.flags.defeatStreak = Number(this.save.flags.defeatStreak ?? 0) + 1;
    audio.play('defeat');
    this.vibrate([30, 40, 60]);
    this.saveNow();
    this.host.showDefeat(this.tipForWave());
    this.host.syncHud();
  }

  tipForWave(): string {
    const idx = (this.wave + this.save.dungeon) % 9;
    return t(`tip.${idx}`);
  }

  enterPrep(seconds: number, first = false): void {
    this.phase = 'prep';
    audio.setMusicState('prep');
    this.prepLeft = seconds;
    this.prepWarn15 = false;
    this.prepWarn5 = false;
    if (this.zones) {
      this.zones.training.active = false;
      this.zones.training.dwell = 0;
      this.zones.training.fatigue = 0;
      this.zones.pit.active = false;
      this.zones.pit.dwell = 0;
      this.zones.pit.gateOpen = true;
      this.zones.pit.cooldown = 0;
      this.zones.pit.countdown = 0;
      this.zones.pit.ferveur = 0;
      this.zones.pit.trapArmed = 0;
      this.zones.pit.trapCooldown = 0;
      this.zones.training.station = 0;
      this.zones.training.stationTime = 0;
      this.zones.training.streak = 0;
    }
    this.plan = generateWave(this.wave);
    this.rebuildGround();
    this.donjonHp = this.donjonMax;
    // C5: damage stays visible into the preparation. Villagers repair the
    // walls over the first seconds (see updateBuildings); a ruin is not
    // repaired for free and must be rebuilt at half price.
    for (const slot of this.slots) {
      slot.dwell = 0;
      slot.buildProgress = 0;
      slot.armed = true;
    }
    // G7: the help bonus is offered after three consecutive defeats.
    const streak = Number(this.save.flags.defeatStreak ?? 0);
    this.helpBonus = streak >= 3 ? 0.25 : 0;
    if (this.helpBonus > 0) this.host.toast(t('toast.helpBonus'), 'good');
    this.hero.hp = Math.max(this.hero.hp, this.hero.maxHp * 0.6);
    // Stay where the player left the hero between waves: the old reset to the
    // keep was read as a teleport bug. Only a brand-new run (or the explicit
    // respawn in `defeat`) puts the hero back at the south gate.
    if (first) {
      this.hero.hp = this.hero.maxHp;
      this.hero.x = this.keepX;
      this.hero.y = this.gateSpawnY();
    }
    this.downTimer = 0;
    this.activeSlot = null;
    this.spawnQueue = [];
    this.spawnIndex = 0;
    this.enemies.length = 0;
    this.projectiles.length = 0;
    this.enemyById.clear();
    this.buffs = [];
    this.combo = 0;
    this.frenzy = 0;
    this.timeScale = 1;
    this.refreshDerived();
    if (this.save.auto) this.prepLeft = Math.min(this.prepLeft, 3);
    this.host.syncHud();
  }

  nextWave(): void {
    if (this.phase !== 'reward' && this.phase !== 'summary' && this.phase !== 'defeat') return;
    this.wave = Math.max(1, this.save.currentWave);
    this.plan = generateWave(this.wave);
    this.host.closeModal();
    this.enterPrep(prepSecondsFor(this.wave));
    this.host.refreshAll();
  }

  retryWave(): void {
    this.phase = 'prep';
    this.donjonHp = this.donjonMax;
    this.host.closeModal();
    this.enterPrep(prepSecondsFor(this.wave));
    this.host.refreshAll();
  }

  setWave(wave: number): void {
    this.wave = clamp(Math.floor(wave), 1, Math.max(1, this.save.maxWave));
    this.phase = 'prep';
    this.host.closeModal();
    this.enterPrep(prepSecondsFor(this.wave), true);
    this.host.refreshAll();
  }

  /** Called by the UI when the player picks a building in the radial menu. */
  chooseBuild(type: BuildingType): void {
    const slot = this.radialSlot;
    this.radialSlot = null;
    this.host.showBuildMenu(null);
    if (!slot || slot.rampart) return;
    const dist = Math.hypot(this.hero.x - slot.x, this.hero.y - slot.y);
    if (dist > 90) return;
    this.startBuildTask(slot, type, 0, false);
  }

  chooseBranch(slotId: string, branch: number): void {
    const slot = this.slots.find((s) => s.id === slotId);
    this.host.showBranchMenu(null);
    if (!slot?.building) return;
    const tier = slot.building.tier;
    const cost = costForUpgrade(this.save, slot.building.type, tier);
    if (this.save.coins < cost) return;
    this.save.coins -= cost;
    slot.building.branch = branch;
    slot.building.tier += 1;
    const def = BUILDINGS[slot.building.type];
    const st = buildingStats(slot.building.type, slot.building.tier, branch);
    slot.building.maxHp = st.hp * this.derived.buildingHpMult;
    slot.building.hp = slot.building.maxHp;
    slot.building.flash = 1;
    this.save.stats.builds += 1;
    this.save.flags.upgrades = Number(this.save.flags.upgrades ?? 0) + 1;
    addQuestProgress(this.save, 'upgrades', 1);
    this.save.buildings[slot.id] = slot.building;
    spawnText(this, slot.x, slot.y - 50, `Niveau ${slot.building.tier} !`, def.branches?.[branch]?.mods ? '#ffe58a' : '#9fe3ff', 20);
    this.burst(slot.x, slot.y - 20, '#ffd166', 26);
    audio.play('upgrade');
    this.refreshDerived();
    this.saveNow();
    this.host.syncHud();
    this.host.refreshAll();
  }

  startBuildTask(slot: SlotRuntime, type: BuildingType, branch: number, upgrade: boolean): boolean {
    if (slot.rampart) return false;
    const def = BUILDINGS[type];
    if (!def) return false;
    const existing = slot.building;
    const repair = !!existing && existing.hp <= 0;
    if (upgrade && !existing) return false;
    const cost = repair
      ? Math.round(costForBuild(type, this.save.dungeon) * 0.5)
      : upgrade
        ? costForUpgrade(this.save, type, existing ? existing.tier : 1)
        : costForBuild(type, this.save.dungeon);
    if (this.save.coins < cost) {
      audio.play('error');
      this.host.toast(t('toast.missingCoins', { n: fmt(cost - this.save.coins) }), 'bad');
      return false;
    }
    if (slot.task) return false;
    this.save.coins -= cost;
    this.save.pendingBuilds.push({ slotId: slot.id, cost });
    this.saveNow();
    slot.task = {
      type,
      branch,
      upgrade: upgrade || repair,
      progress: 0,
      duration: repair ? 1.3 : upgrade ? 2.1 : 1.7,
      cost,
    };
    audio.play('build');
    this.vibrate(10);
    this.host.syncHud();
    return true;
  }

  completeBuildTask(slot: SlotRuntime): void {
    const task = slot.task;
    if (!task) return;
    if (slot.rampart) {
      slot.task = null;
      slot.buildProgress = 0;
      this.save.rampart = clampRampart(this.save.rampart + 1);
      this.refreshDonjonMax(false);
      const name = pick(rampartName(this.save.rampart));
      spawnText(this, slot.x, slot.y - 48, `${name} !`, '#ffe58a', 20);
      this.burst(slot.x, slot.y - 16, '#d9c9a8', 24);
      audio.play('upgrade');
      this.vibrate([10, 18, 22]);
      this.shake = Math.max(this.shake, 3);
      this.save.flags.upgrades = Number(this.save.flags.upgrades ?? 0) + 1;
      addQuestProgress(this.save, 'upgrades', 1);
      this.saveNow();
      this.host.syncHud();
      this.host.refreshAll();
      return;
    }
    const def = BUILDINGS[task.type];
    const wasRepair = !!slot.building && slot.building.hp <= 0;
    const prevTier = slot.building?.tier ?? 0;
    const nextTier = wasRepair ? (slot.building?.tier ?? 1) : prevTier + 1;
    const branch = slot.building ? slot.building.branch : task.branch;
    const st = buildingStats(task.type, nextTier, branch);
    if (slot.building && wasRepair) {
      slot.building.hp = slot.building.maxHp;
    } else if (slot.building) {
      slot.building.tier = nextTier;
      slot.building.maxHp = st.hp * this.derived.buildingHpMult;
      slot.building.hp = slot.building.maxHp;
      slot.building.type = task.type;
    } else {
      slot.building = {
        type: task.type,
        // Observation 5 — a tower raised while the Donjon is level 9 must not
        // start at level 1: new buildings follow the keep, half its level.
        tier: Math.max(1, Math.floor(this.save.dungeon / 2)),
        branch: task.branch,
        hp: st.hp * this.derived.buildingHpMult,
        maxHp: st.hp * this.derived.buildingHpMult,
        cooldown: 0,
        prodTimer: 0,
        flash: 1,
        soldiers: 0,
        soldierHp: 0,
        soldierMaxHp: 0,
        buffTimer: 0,
      };
    }
    if (slot.building) this.save.buildings[slot.id] = slot.building;
    this.save.pendingBuilds = this.save.pendingBuilds.filter((p) => p.slotId !== slot.id);
    slot.task = null;
    slot.building.flash = 1;
    this.save.stats.builds += 1;
    if (!wasRepair) {
      this.save.flags.upgrades = Number(this.save.flags.upgrades ?? 0) + 1;
      addQuestProgress(this.save, 'upgrades', 1);
    }
    this.save.flags.builds = Number(this.save.flags.builds ?? 0) + 1;
    addQuestProgress(this.save, 'builds', 1);
    spawnText(this, slot.x, slot.y - 48, wasRepair ? 'Réparé !' : !prevTier ? `${def.names.fr[0]}` : `Niveau ${nextTier} !`, '#ffe58a', 20);
    this.burst(slot.x, slot.y - 16, '#d9c9a8', 20);
    this.burst(slot.x, slot.y - 10, '#ffe58a', 10);
    audio.play('upgrade');
    this.vibrate(15);
    this.shake = Math.max(this.shake, 3);
    this.refreshDerived();
    this.refreshVisibleSlots();
    this.saveNow();
    this.advanceTutorial(5);
    if (!this.firstBuildDone) {
      this.firstBuildDone = true;
      this.save.flags.firstBuild = 1;
      // F2.3: the very first wave keeps a short, visible 30 s countdown with
      // its "Lancer maintenant" button. Every later preparation keeps its
      // full 90/100/120 s: the shortcut must never trigger again.
      if (this.phase === 'prep' && this.wave === 1) this.prepLeft = Math.min(this.prepLeft, 30);
    }
    this.host.syncHud();
    this.host.refreshAll();
  }

  /**
   * The ad gesture: stand still inside a circle to build.
   *
   * Running through never spends a coin (the dwell timer resets), starting a
   * purchase only arms after half a second of stillness, and leaving the circle
   * pauses the ring instead of losing progress. Coins are only deducted when
   * the ring completes.
   */
  interactBuildings(dt: number): void {
    let target: SlotRuntime | null = null;
    let best = Infinity;
    for (const slot of this.slots) {
      if (!this.isSlotUnlocked(slot)) continue;
      const radius = this.slotRadius(slot);
      const d = Math.hypot(this.hero.x - slot.x, this.hero.y - slot.y);
      if (d > radius * 1.2) {
        slot.armed = true;
        slot.dwell = 0;
        // Leaving pauses the site: progress and coins are kept, nothing is
        // lost, and coming back resumes exactly where it stopped.
      }
      if (d <= radius && d < best) {
        best = d;
        target = slot;
      }
    }
    if (target !== this.circling) this.circleConfirmed = false;
    this.activeSlot = target;
    this.circling = target;
    if (!target) return;
    target.touched += dt;
    if (!target.armed) return;
    if (this.downTimer > 0) return;
    const axis = this.input.axis();
    const still = Math.abs(axis.x) < 0.08 && Math.abs(axis.y) < 0.08;
    if (!target.task) {
      if (!still) {
        target.dwell = 0;
        return;
      }
      target.dwell += dt;
      if (target.dwell < BALANCE.buildDwell) return;
      if (this.save.settings.confirmBuy && !this.circleConfirmed) return;
      const action = this.circleAction(target);
      if (!action) return;
      if (this.save.coins < action.cost) {
        // Not enough coins: wait here, the ring stays empty and red.
        target.dwell = BALANCE.buildDwell;
        return;
      }
      target.task = {
        type: action.type,
        branch: target.building?.branch ?? 0,
        upgrade: action.upgrade,
        progress: 0,
        duration: action.cost >= 250 ? BALANCE.buildSecondsBig : action.repair ? 1.1 : action.upgrade ? 1.4 : 1.7,
        cost: action.cost,
      };
      target.buildProgress = 0;
      target.dwell = BALANCE.buildDwell;
      audio.play('build');
      this.vibrate(6);
    } else {
      // An existing site only advances while the king stands in it.
      if (!still) return;
      if (this.save.settings.confirmBuy && !this.circleConfirmed) return;
    }
    const task = target.task;
    if (!task) return;
    if (this.save.coins < task.cost) return;
    target.buildProgress = Math.min(1, target.buildProgress + dt / Math.max(0.3, task.duration));
    task.progress = target.buildProgress;
    if (Math.random() < dt * 16) this.coinFly(this.hero.x, this.hero.y - 26, target.x, target.y - 12);
    if (target.buildProgress < 1) return;
    this.save.coins -= task.cost;
    this.completeBuildTask(target);
    // The finished building rises under the king: step him out of the footprint
    // so the new silhouette is visible instead of hidden by the horse.
    const dx = this.hero.x - target.x;
    const dy = this.hero.y - target.y;
    const dist = Math.hypot(dx, dy);
    const out = this.slotRadius(target) + 12;
    if (dist < out) {
      const nx = dist > 0.01 ? dx / dist : 0;
      const ny = dist > 0.01 ? dy / dist : 1;
      this.hero.x = target.x + nx * out;
      this.hero.y = target.y + ny * out;
    }
    target.armed = false;
    target.dwell = 0;
    target.buildProgress = 0;
    target.touched = 0;
    this.circleConfirmed = false;
    this.vibrate(task.cost >= 250 ? [12, 20, 24] : 12);
  }

  /** Tapping a building or a circle only opens its card. Never buys. */
  activateActiveSlot(): void {
    const slot = this.activeSlot ?? this.circling;
    if (!slot || this.paused) return;
    const offer = this.circleAction(slot);
    // With the optional confirmation enabled, a tap inside the circle is the
    // "Confirmer" button instead of opening the card.
    if (this.save.settings.confirmBuy && offer && !slot.task) {
      this.circleConfirmed = true;
      this.vibrate(8);
      return;
    }
    this.host.showSlotInfo(slot);
  }

  coinFly(x: number, y: number, tx: number, ty: number): void {
    if (this.reducedFx && this.particles.length > 40) return;
    const p = this.getParticle();
    p.alive = true;
    p.x = x + (Math.random() - 0.5) * 18;
    p.y = y - Math.random() * 20;
    p.vx = (tx - p.x) * 2.2;
    p.vy = (ty - p.y) * 2.2;
    p.life = 0.4;
    p.maxLife = 0.4;
    p.size = 3 + Math.random() * 2;
    p.color = Math.random() < 0.5 ? '#ffe58a' : '#e8c35a';
    p.kind = 'star';
    p.rot = 0;
    p.vr = 4;
    p.grav = 0;
    this.particles.push(p);
  }

  burst(x: number, y: number, color: string, count: number): void {
    const n = this.reducedFx ? Math.ceil(count * 0.4) : count;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 30 + Math.random() * 130;
      spawnParticle(this, x, y, Math.cos(a) * s, Math.sin(a) * s - 40, color, 'dust', 0.5 + Math.random() * 0.4, 3 + Math.random() * 4);
    }
  }

  getParticle(): Particle {
    const p = this.poolParticles.pop();
    if (p) return p;
    return {
      alive: true,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 3,
      color: '#fff',
      kind: 'dust',
      rot: 0,
      vr: 0,
      grav: 0,
    };
  }

  /**
   * Universal dodge (Shift, double-tap or the HUD button). A short burst with
   * i-frames on a 1.35 s cooldown: it gives every hero an answer to a pack
   * closing in, which the auto-attack alone never provided.
   */
  tryDodge(): void {
    if (this.phase === 'defeat' || this.phase === 'reward') return;
    if (this.dodgeCd > 0 || this.downTimer > 0 || this.hero.hp <= 0) return;
    const axis = this.input.axis();
    let dx = axis.x;
    let dy = axis.y;
    if (Math.hypot(dx, dy) < 0.12) {
      dx = Math.sin(this.hero.facing);
      dy = Math.cos(this.hero.facing);
    }
    const len = Math.hypot(dx, dy) || 1;
    this.dashTimer = 0.2;
    this.dashHit = false;
    this.dashX = (dx / len) * 760;
    this.dashY = (dy / len) * 760;
    this.dodgeCd = 1.35 * Math.max(0.45, 1 - 0.25 * this.cardPower('dash'));
    this.invuln = 0.28;
    this.hero.vx = (dx / len) * this.hero.speed;
    this.hero.vy = (dy / len) * this.hero.speed;
    this.burst(this.hero.x, this.hero.y, '#e8d9b6', 8);
    spawnShock(this, this.hero.x, this.hero.y, 54, '#cfe8ff', 3, 0.3);
    audio.play('skill', { pitch: 1.5, volume: 0.5 });
    this.vibrate(10);
  }

  useSkill(index: number): void {
    if (this.phase !== 'wave' && this.phase !== 'prep') return;
    const skills = unlockedSkills(this.save);
    const skill = skills[index];
    if (!skill) return;
    const cd = this.hero.skillCd[skill.id] ?? 0;
    if (cd > 0) {
      audio.play('error');
      return;
    }
    if (this.hero.hp <= 0) return;
    this.hero.skillCd[skill.id] = skill.cooldown * this.derived.cooldownMult;
    castSkill(this, skill.kind);
    audio.play('skill');
    this.vibrate(12);
    this.host.syncHud();
  }

  /** Damage labels, cumulated per enemy in a 150 ms window. */
  private dmgBuckets = new Map<string, { x: number; y: number; amount: number; crit: boolean; color: string; left: number }>();

  doDamage(amount: number, x: number, y: number, crit = false, color = '#fff3c4'): void {
    if (this.reducedFx) return;
    // Twelve hits on one enemy in a frame used to print twelve overlapping
    // numbers ("128!" over a stray "6"). One cumulative label per enemy per
    // 150 ms reads as a single hit, which is what the references do.
    const key = `${Math.round(x / 16)}:${Math.round(y / 16)}`;
    const bucket = this.dmgBuckets.get(key);
    if (bucket) {
      bucket.amount += amount;
      bucket.crit = bucket.crit || crit;
      return;
    }
    this.dmgBuckets.set(key, { x, y: y - 8, amount, crit, color, left: 0.15 });
  }

  private flushDamageTexts(dt: number): void {
    for (const [key, bucket] of this.dmgBuckets) {
      bucket.left -= dt;
      if (bucket.left > 0) continue;
      spawnText(this, bucket.x, bucket.y, fmt(Math.round(bucket.amount)), bucket.crit ? '#ffe08a' : bucket.color, bucket.crit ? 17 : 14);
      this.dmgBuckets.delete(key);
    }
  }

  addCoins(value: number, x: number, y: number, fromWave = false): void {
    // A live combo pays: up to +50 % loot. This is the reason to keep moving
    // and keep swinging instead of waiting for the horde at the gate.
    const comboMult = 1 + Math.min(0.5, Math.max(0, this.combo - 4) * 0.01);
    const v = value * this.hero.coinBonus * comboMult;
    this.save.coins += v;
    this.save.stats.coinsEarned += v;
    if (fromWave) this.coinsEarnedWave += v;
    addQuestProgress(this.save, 'coins', v);
    if (!this.reducedFx) spawnText(this, x, y - 14, `+${fmt(v)}`, '#ffe58a', 13);
  }

  downHero(): void {
    if (this.downTimer > 0) return;
    // The hero never dies for good. The ad king is never out of the fight for
    // long: a short last stand, then he erupts where he fell.
    this.downTimer = BALANCE.heroReviveSeconds;
    this.whirlTimer = 0;
    this.shield = 0;
    audio.play('defeat');
    this.shake = 8;
    this.host.toast(t('toast.heroDown'), 'bad');
    this.vibrate(40);
  }

  reviveHero(): void {
    // Last stand: back on his feet in place, at full health, with a shockwave
    // that clears the pack. Death costs a beat, never the loop.
    this.hero.hp = this.hero.maxHp;
    this.invuln = Math.max(this.invuln, 2.2);
    this.downTimer = 0;
    const radius = 170;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.x - this.hero.x, e.y - this.hero.y) > radius) continue;
      damageEnemy(this, e, this.hero.damage * 3.4, true, 'skill');
    }
    spawnShock(this, this.hero.x, this.hero.y, radius, '#9fe3ff', 8, 0.5);
    spawnCoinBurst(this, this.hero.x, this.hero.y, 6 + this.wave, 4);
    spawnText(this, this.hero.x, this.hero.y - 40, 'RELEVÉ !', '#9fe3ff', 22);
    this.burst(this.hero.x, this.hero.y, '#9fe3ff', 32);
    this.shake = Math.max(this.shake, 8);
    audio.play('victory');
  }

  update(dtRaw: number): void {
    if (this.paused) return;
    if (!Number.isFinite(dtRaw) || dtRaw <= 0) return;
    const dt0 = Math.min(0.05, Math.max(0, dtRaw));
    // E5: resuming runs a real 3 s countdown before the world moves again.
    // The frame loop in main.ts counts it once per frame, in wall time, and
    // skips the fixed-step loop meanwhile; this branch keeps direct callers
    // (unit tests, tools) working.
    if (this.resumeIn > 0) {
      this.resumeIn = Math.max(0, this.resumeIn - dt0);
      return;
    }
    this.totalPlaytime += dt0;
    this.envClock += dt0;
    if (this.cardDelay > 0) {
      // A real 0.5 s beat: the world stops, then three cards slide in.
      this.cardDelay -= dt0;
      if (this.cardDelay <= 0) this.openLevelCards();
      return;
    }
    if (this.hitstop > 0) {
      this.hitstop -= dt0;
      this.shake *= 0.9;
      return;
    }
    let dt = dt0 * this.timeScale;
    if (this.slowTimer > 0) {
      this.slowTimer -= dt0;
      if (this.slowTimer <= 0) this.timeScale = 1;
    }
    this.time += dt;
    this.flushDamageTexts(dt0);
    this.shake = Math.max(0, this.shake - dt * 40);
    this.shakeX = (Math.random() - 0.5) * this.shake;
    this.shakeY = (Math.random() - 0.5) * this.shake;
    this.comboTimer -= dt;
    if (this.comboTimer <= 0 && this.combo > 0) this.combo = 0;
    this.frenzy = Math.max(0, this.frenzy - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    for (const b of this.buffs) b.time -= dt;
    this.buffs = this.buffs.filter((b) => b.time > 0);
    if (this.shieldTimer > 0) {
      this.shieldTimer -= dt;
      if (this.shieldTimer <= 0) this.shield = 0;
    }
    if (this.wave === 0) this.wave = 1;
    this.plan = this.phase === 'prep' || this.phase === 'wave' ? this.plan : this.plan;
    if (this.phase === 'prep') {
      // E4.2: a purchase in progress freezes the countdown, like a pause.
      const busy = this.slots.some((slot) => !!slot.task);
      if (!busy) this.prepLeft -= dt;
      this.checkPrepWarnings();
      if (this.prepLeft <= 0) this.startWave();
    }
    if (this.phase === 'defeat') {
      this.updateParticlesOnly(dt);
      return;
    }
    if (this.phase === 'summary') {
      this.summaryTimer -= dt;
      this.updateParticlesOnly(dt);
      if (this.summaryTimer <= 0) this.nextWave();
      return;
    }
    if (this.phase === 'reward') {
      this.updateParticlesOnly(dt);
      return;
    }
    if (this.phase === 'wave') this.updateSpawner(dt);
    this.spatial.clear();
    updateTraining(this, dt);
    updatePit(this, dt);
    for (const e of this.enemies) if (e.alive) this.spatial.insert(e);
    updateWorld(this, dt);
    updateSkillEffects(this, dt);
    this.interactBuildings(dt);
    this.updateCoinDrip(dt);
    this.updateEffects(dt);
    this.updateAutosave(dt);
    if (this.phase === 'wave') {
      const alive = this.enemies.length > 0;
      const doneSpawning = this.spawnIndex >= this.spawnQueue.length;
      if (doneSpawning && !alive && this.spawnedTotal > 0) this.completeWave();
    }
    if (this.hero.level !== this.save.hero.level) {
      this.hero.level = this.save.hero.level;
      this.refreshDerived();
    }
    const g = this.groundKey.split('|');
    if (Number(g[2]) !== this.save.dungeon) {
      this.initSlots();
      this.rebuildGround(true);
    }
    // A single corrupted frame must not poison the camera or spatial hash forever.
    if (!Number.isFinite(this.hero.x) || !Number.isFinite(this.hero.y)) {
      this.hero.x = this.keepX;
      this.hero.y = this.gateSpawnY();
    }
    if (!Number.isFinite(this.hero.hp)) this.hero.hp = this.hero.maxHp;
    if (!Number.isFinite(this.donjonHp)) this.donjonHp = this.donjonMax;
  }

  /** E4.3: two sober warnings, once each, at T-15 and T-5. */
  prepWarn15 = false;
  prepWarn5 = false;
  checkPrepWarnings(): void {
    if (this.phase !== 'prep') return;
    if (!this.prepWarn15 && this.prepLeft <= BALANCE.prepWarnEarly) {
      this.prepWarn15 = true;
      this.host.toast(t('toast.waveSoon', { n: '15' }), 'info');
      audio.play('click', { volume: 0.45 });
    }
    if (!this.prepWarn5 && this.prepLeft <= BALANCE.prepWarnLate) {
      this.prepWarn5 = true;
      this.host.toast(t('toast.waveSoon', { n: '5' }), 'bad');
      audio.play('click', { volume: 0.7, pitch: 0.8 });
    }
  }

  /** E5: pause is a real freeze; music and ambience fade under the menu. */
  pauseGame(): void {
    if (this.paused) return;
    this.paused = true;
    this.resumeIn = 0;
    audio.setPaused(true);
  }

  resumeGame(): void {
    if (!this.paused && this.resumeIn <= 0) return;
    this.paused = false;
    this.resumeIn = BALANCE.resumeCountdown;
    audio.setPaused(false);
    this.host.toast(t('toast.resume', { n: String(BALANCE.resumeCountdown) }), 'info');
  }

  /**
   * Ambient loot. The ad always has a coin within a step, in prep as well as
   * in a wave; a small pile near the king is the cheapest way to keep the
   * hand busy without touching the economy curve.
   */
  updateCoinDrip(dt: number): void {
    if (this.phase !== 'prep' && this.phase !== 'wave') return;
    this.dripTimer -= dt;
    if (this.dripTimer > 0) return;
    this.dripTimer = this.phase === 'wave' ? BALANCE.coinDripSeconds : BALANCE.coinDripPrepSeconds;
    const a = Math.random() * Math.PI * 2;
    const r = 8 + Math.random() * 16;
    const value = 2.8 + Math.random() * 4.4 + this.wave * 0.6;
    spawnAmbientCoin(this, this.hero.x + Math.cos(a) * r, this.hero.y + Math.sin(a) * r, value);
  }

  updateSpawner(dt: number): void {
    // The horde never leaves a dead lull in the middle of a wave: with no
    // enemy left on the field, the next group's delay runs 2.5× faster, so a
    // three-second walk-in pause becomes ~1.2 s. The wave keeps breathing
    // instead of freezing between two spawn groups.
    const idleField = !this.enemies.some((enemy) => enemy.alive);
    this.spawnTimer += dt * (idleField ? 2.5 : 1);
    const hurry = this.spawnIndex > 0 && this.spawnTimer > 8 + this.spawnIndex * 0.02;
    while (this.spawnIndex < this.spawnQueue.length) {
      const item = this.spawnQueue[this.spawnIndex];
      if (item.delay > this.spawnTimer + (hurry ? 4 : 0)) break;
      this.spawnEnemy(item.enemyId, item.direction, item.elite);
      this.spawnIndex += 1;
      this.spawnedTotal += 1;
    }
  }

  spawnEnemy(enemyId: string, direction: number, elite: boolean): void {
    if (this.enemies.length >= BALANCE.maxEnemies) return;
    const def = ENEMIES[enemyId];
    if (!def) return;
    const e = this.poolEnemies.pop() ?? ({} as Enemy);
    const size = this.worldSize;
    const laneId = Math.max(0, Math.min(3, direction));
    const lane = approachLanes(size, this.keepX, this.keepY, this.save.dungeon)[laneId];
    // The opening scouts are already deep in the trees: wave 1 steps out of
    // the outer belt, beyond the reference view, and charges the tree line.
    // The king can meet it without crossing the belt (which is now a hard
    // wall), so the first kill does not wait for a 1 200-unit hidden walk he
    // is not allowed to shorten. Every later column musters at the far camp
    // and walks the road in through the trees.
    let entry = 1;
    let start = lane.points[0];
    let next = lane.points[1];
    if (this.wave <= 1) {
      const inner = forestInnerRadius({
        worldSize: size,
        keepX: this.keepX,
        keepY: this.keepY,
        dungeon: this.save.dungeon,
      });
      for (let i = 0; i < lane.points.length - 1; i++) {
        const d = Math.hypot(lane.points[i].x - size / 2, lane.points[i].y - size / 2);
        if (d <= inner + FOREST_DEPTH - 40) {
          entry = Math.max(1, i);
          break;
        }
      }
      start = lane.points[entry];
      next = lane.points[Math.min(lane.points.length - 1, entry + 1)];
    }
    const lateral = (Math.random() - 0.5) * lane.width * 0.72;
    const nx = -(next.y - start.y);
    const ny = next.x - start.x;
    const nl = Math.hypot(nx, ny) || 1;
    const ux = (next.x - start.x) / nl;
    const uy = (next.y - start.y) / nl;
    // Later columns still emerge from behind their camp: 60 units outward,
    // under the mist. The opening scouts start already in the trees.
    const back = this.wave <= 1 ? 0 : Math.min(60, lane.width * 1.4);
    const x = start.x - ux * back + (nx / nl) * lateral;
    const y = start.y - uy * back + (ny / nl) * lateral;
    const scale = enemyScale(this.wave, this.plan.chapter);
    const pace = openingPace(this.wave);
    // Hordes are a wall of bodies, not a wall of HP: many weak attackers keep
    // the mode spectacular without making late horde waves a 10-minute slog.
    const hordeMult = this.plan.special === 'horde' ? 0.35 : 1;
    const hp = def.hp * scale.hp * (elite ? 2.2 : 1) * hordeMult;
    Object.assign(e, {
      alive: true,
      id: this.nextEnemyId++,
      def,
      x,
      y,
      hp,
      maxHp: hp,
      speed: def.speed * pace * (elite ? 1.05 : 1) * (0.95 + Math.random() * 0.12),
      damage: def.damage * scale.dmg * (elite ? 1.5 : 1) * (hordeMult < 1 ? 0.75 : 1),
      radius: def.radius * (def.boss ? 1.7 : 1),
      elite,
      attackCd: 0,
      attackFlash: 0,
      hitFlash: 0,
      slowT: 0,
      slowPct: 0,
      burnT: 0,
      burnDps: 0,
      kbx: 0,
      kby: 0,
      anim: Math.random() * 10,
      targetSlot: -1,
      boss: !!def.boss,
      spawnT: BALANCE.spawnEmergeSeconds,
      pitEnter: 0,
      // Pooled enemies kept the previous `pit` flag, so a wave could inherit
      // arena fighters glued inside a closed pit. Reset every run flag here.
      pit: false,
      bossPhase: 0,
      telegraph: 0,
      telegraphKind: 'circle',
      telegraphAngle: 0,
      vulnerable: 0,
      bossAttackCd: 4,
      summonCd: 3,
      scale: def.boss ? 2.1 : elite ? 1.25 : 1,
      lane: laneId,
      laneStep: entry,
      // The opening scouts charge the tree line: 7 s of sprint cover the hidden
      // outer belt, so the first kill still lands inside the 30 s gate.
      chargeT: this.wave <= 1 ? 7 : 0,
      dir: 1,
      facing: Math.atan2(next.x - x, next.y - y),
    } as Enemy);
    this.enemies.push(e);
    this.enemyById.set(e.id, e);
    // Two soft puffs of camp dust at the spawn point: bodies emerge from the
    // mist, never from thin air.
    spawnParticle(this, x, y - 10, 0, -16, '#cdc7ba', 'smoke', 0.9, 11);
    spawnParticle(this, x + 12, y - 4, 4, -8, '#b8b2a6', 'smoke', 0.7, 8);
    if (def.boss) {
      this.bossEnemy = e;
      this.shake = 10;
    }
  }

  killEnemy(e: Enemy): void {
    if (!e.alive) return;
    e.alive = false;
    this.enemyById.delete(e.id);
    this.killedTotal += 1;
    this.killsWave += 1;
    this.combo += 1;
    this.comboTimer = 2.8;
    // Small hit-stop keeps big swings meaty without stuttering the horde.
    if (!this.reducedFx && this.combo % 10 === 0) this.hitstop = Math.max(this.hitstop, 0.05);
    this.shake = Math.max(this.shake, 1.6);
    this.save.stats.kills += 1;
    this.save.stats.maxCombo = Math.max(this.save.stats.maxCombo, this.combo);
    addQuestProgress(this.save, 'kills', 1);
    // Pit fighters carry inflated HP for a readable fight; their loot must not
    // inflate with it, or a maxed hero would farm the arena far above its
    // intended one-third share of a wave.
    if (e.pit) addPitFerveur(this, PIT_FERVEUR_KILL);
    if (e.pit && e.elite) {
      // Felling the champion whips the crowd into a frenzy.
      addPitFerveur(this, PIT_FERVEUR_CHAMPION);
      this.shake = Math.max(this.shake, 8);
      spawnText(this, e.x, e.y - 58, t('zone.pitChampionDown'), '#ffcf5e', 24);
    }
    const scale = e.pit ? 1 : Math.max(1, Math.sqrt(e.maxHp / 30));
    // E7: pit loot is a capped share of a wave, shrinking with the streak.
    const loot = e.pit ? pitLootMultiplier(this) : 1;
    const coinValue = e.def.coins * (1 + this.wave * 0.05) * (e.elite ? 2.5 : 1) * Math.max(1, scale * 0.35) * loot * (1 + 0.15 * this.cardPower('greed'));
    const killHeal = this.cardPower('killHeal');
    if (killHeal > 0 && this.hero.hp > 0) {
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 4 * killHeal);
    }
    const pieces = 2 + Math.floor(Math.random() * 3) + (e.boss ? 8 : 0);
    spawnCoinBurst(this, e.x, e.y, coinValue, pieces);
    if (e.boss) {
      this.bossKilled = true;
      this.timeScale = 0.35;
      this.slowTimer = 1.4;
      this.hitstop = 0.09;
      this.shake = 20;
      spawnText(this, e.x, e.y - 60, 'BOSS VAINCU !', '#ffd166', 26);
      audio.play('victory');
      this.vibrate([40, 30, 80]);
    }
    const xpGain = e.def.xp * (1 + this.wave * 0.06) * this.derived.xpMult * (e.elite ? 2 : 1) * 0.35 * (1 + 0.15 * this.cardPower('scholar'));
    const res = addHeroXp(this.save, xpGain);
    if (res.levels > 0) {
      this.refreshDerived();
      this.hero.maxHp = this.derived.maxHp;
      this.hero.hp = this.hero.maxHp;
      audio.play('levelup');
      spawnText(this, this.hero.x, this.hero.y - 52, `NIVEAU ${this.save.hero.level} !`, '#9fe3ff', 22);
      this.gainHeroLevels(res.levels);
      this.host.refreshAll();
    }
    if (!this.reducedFx) {
      for (let i = 0; i < 5; i++) {
        spawnParticle(this, e.x, e.y - 6, (Math.random() - 0.5) * 90, -40 - Math.random() * 80, '#8a2f3a', 'spark', 0.35, 3);
      }
    }
    audio.play('coin', { pitch: 0.8 + Math.min(1.8, this.combo * 0.02), volume: 0.6 });
    const frenzyEvery = Math.max(10, 25 - 3 * this.cardPower('frenzy'));
    if (this.combo > 0 && this.combo % frenzyEvery === 0) {
      audio.play('crit');
      spawnText(this, this.hero.x, this.hero.y - 60, `${this.combo} COMBO !`, '#ffd166', 22);
      // Every 25 kills the horde drops a bonus pile at the hero's feet, and the
      // king enters a short frenzy: faster swings and a visible gold aura. The
      // combo now changes how the fight plays, not only how much loot drops.
      spawnCoinBurst(this, this.hero.x, this.hero.y, 12 + this.wave * 2, 6);
      this.frenzy = 8 + 2 * this.cardPower('frenzy');
      spawnShock(this, this.hero.x, this.hero.y, 92, '#ffcf5e', 5, 0.5);
      spawnText(this, this.hero.x, this.hero.y - 86, pick({ fr: 'FRÉNÉSIE !', en: 'FRENZY!' }), '#ffcf5e', 20);
      audio.play('levelup');
      this.shake = Math.max(this.shake, 4);
    }
    this.poolEnemies.push(e);
  }

  updateEffects(dt: number): void {
    for (const p of this.particles) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        this.poolParticles.push(p);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.grav * dt;
      p.rot += p.vr * dt;
      p.vx *= 1 - dt * 1.6;
      p.vy *= 1 - dt * 1.6;
    }
    this.compact(this.particles);
    for (const t of this.texts) {
      if (!t.alive) continue;
      t.life -= dt;
      t.y -= t.vy * dt;
      if (t.life <= 0) t.alive = false;
    }
    this.compact(this.texts);
    for (const s of this.shocks) {
      if (!s.alive) continue;
      s.life -= dt;
      s.r = s.maxR * (1 - s.life / s.maxLife);
      if (s.life <= 0) s.alive = false;
    }
    this.compact(this.shocks);
  }

  updateParticlesOnly(dt: number): void {
    this.updateEffects(dt);
  }

  compact<T extends { alive: boolean }>(arr: T[]): void {
    let w = 0;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i].alive) arr[w++] = arr[i];
    }
    arr.length = w;
  }

  updateAutosave(dt: number): void {
    this.autosaveTimer += dt;
    this.achTimer += dt;
    if (this.achTimer > 3) {
      this.achTimer = 0;
      this.checkAchievementsNow();
    }
    if (this.autosaveTimer > BALANCE.autosaveSeconds) {
      this.autosaveTimer = 0;
      this.saveNow();
    }
  }

  saveNow(): void {
    this.save.lastSeen = Date.now();
    this.save.hero.level = this.save.hero.level;
    this.save.stats.playtime = Math.floor((this.save.stats.playtime ?? 0) + this.totalPlaytime);
    this.totalPlaytime = 0;
    persistSave(this.save);
  }

  refreshAll(): void {
    this.refreshDerived();
    this.refreshHud();
    this.host.refreshAll();
  }

  // ——— tutorial ———
  advanceTutorial(step: number): void {
    if (this.tutorialStep >= step) return;
    this.tutorialStep = step;
    this.save.tutorial = step;
    this.host.onTutorial(step);
  }

  updateTutorialForLaunch(): void {
    if (this.tutorialStep === 1) this.advanceTutorial(2);
  }

  tutorialMovement(): void {
    if (this.tutorialStep === 0) this.advanceTutorial(1);
  }

  tutorialCoin(): void {
    if (this.tutorialStep === 3) this.advanceTutorial(4);
  }

  tutorialKill(): void {
    if (this.tutorialStep === 2) this.advanceTutorial(3);
  }

  getObjective(): { label: string; current: number; target: number; kind: string } {
    let best: { label: string; current: number; target: number; kind: string } | null = null;
    if (this.save.dungeon < 10) {
      const cost = dungeonUpgradeCost(this.save.dungeon);
      best = {
        label: t('objective.dungeon', { n: this.save.dungeon + 1 }),
        current: Math.min(this.save.coins, cost),
        target: cost,
        kind: 'dungeon',
      };
    }
    for (const slot of this.slots) {
      if (!this.isSlotUnlocked(slot)) continue;
      if (slot.rampart) continue;
      const b = slot.building;
      if (!b) {
        if (slot.kind !== 'free' && slot.kind) {
          const def = BUILDINGS[slot.kind as BuildingType];
          const c = costForBuild(slot.kind as BuildingType, this.save.dungeon);
          if (!best || c < best.target) {
            best = {
              label: t('objective.build', { name: pick({ fr: def.names.fr[0], en: def.names.en[0] }) }),
              current: Math.min(this.save.coins, c),
              target: c,
              kind: 'build',
            };
          }
        }
        continue;
      }
      if (!canUpgrade(b.type, b.tier, this.save.dungeon)) continue;
      const c = costForUpgrade(this.save, b.type, b.tier);
      if (!best || c < best.target) {
        const def = BUILDINGS[b.type];
        const index = Math.min(b.tier, def.names.fr.length - 1);
        best = {
          label: t('objective.upgrade', { name: pick({ fr: def.names.fr[index], en: def.names.en[index] }) }),
          current: Math.min(this.save.coins, c),
          target: c,
          kind: 'upgrade',
        };
      }
    }
    return best ?? { label: t('objective.done'), current: 1, target: 1, kind: 'done' };
  }

  nextTierOf(slot: SlotRuntime): number {
    return this.save.dungeon;
  }

  private refundPendingBuilds(): void {
    const pending = this.save.pendingBuilds ?? [];
    if (!pending.length) return;
    this.save.coins += pending.reduce((sum, p) => sum + Math.max(0, p.cost), 0);
    this.save.pendingBuilds = [];
    this.saveNow();
  }

  afterDungeonUpgrade(): void {
    this.refreshDonjonMax(true);
    this.initSlots();
    this.rebuildGround(true);
    this.refreshDerived();
    this.saveNow();
    this.host.syncHud();
  }

  afterPrestige(): void {
    this.save.buildings = {};
    this.save.pendingBuilds = [];
    // A new realm starts with empty plots: no paid task may follow the old
    // slots through `initSlots`.
    this.slots = [];
    this.wave = Math.max(1, this.save.currentWave);
    this.plan = generateWave(this.wave);
    this.initSlots();
    this.refreshDonjonMax(true);
    this.refreshDerived();
    this.hero = this.makeHero();
    this.rebuildGround(true);
    this.enterPrep(BALANCE.prepSeconds, true);
    this.saveNow();
    this.host.refreshAll();
  }
}


export function dungeonUpgradeCost(level: number): number {
  return dungeonCost(level);
}

export function slotDisplayName(slot: SlotRuntime): string {
  if (slot.rampart) return rampartName(1).fr;
  if (slot.building) {
    const def = BUILDINGS[slot.building.type];
    return def.names.fr[Math.min(def.names.fr.length - 1, slot.building.tier - 1)];
  }
  if (slot.kind !== 'free') {
    const def = BUILDINGS[slot.kind as BuildingType];
    return def.names.fr[0];
  }
  return 'Emplacement libre';
}

export function dungeonLabel(save: SaveData): string {
  return dungeonName(save.dungeon).fr;
}

export function waveProgress(game: Game): number {
  if (game.phase === 'prep') return 1 - clamp(game.prepLeft / BALANCE.prepSeconds, 0, 1);
  if (game.plan.total === 0) return 0;
  return clamp(game.killedTotal / Math.max(1, game.plan.total), 0, 1);
}

export function tierLabel(type: BuildingType, tier: number): string {
  const def = BUILDINGS[type];
  return def.names.fr[Math.min(def.names.fr.length - 1, Math.max(0, tier - 1))];
}

export function tierCapFor(type: BuildingType, dungeon: number): number {
  return tierCap(dungeon, BUILDINGS[type].maxTier);
}

export function nearbyUpgrade(game: Game): { slot: SlotRuntime; cost: number } | null {
  let best: { slot: SlotRuntime; cost: number } | null = null;
  for (const slot of game.slots) {
    if (!slot.building) continue;
    if (!canUpgrade(slot.building.type, slot.building.tier, game.save.dungeon)) continue;
    const cost = nextTierCost(slot.building.type, slot.building.tier) * Math.pow(1.7, game.save.dungeon - 1);
    if (!best || cost < best.cost) best = { slot, cost: Math.round(cost) };
  }
  return best;
}

export function chapterName(wave: number): string {
  return CHAPTERS[chapterOf(wave) - 1].name.fr;
}

export function productionLabel(save: SaveData): string {
  return `${fmt(productionPerSecond(save) * 60)}/min`;
}

export function auraSummary(save: SaveData): string {
  const a = buildingAuras(save);
  return `Dégâts +${Math.round(a.damage * 100)} %`;
}

void dungeonLabel;
void productionLabel;
void auraSummary;
