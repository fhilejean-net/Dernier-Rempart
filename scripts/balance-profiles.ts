/**
 * G7 — long-term balance harness.
 *
 * Unlike the old spreadsheet model in `scripts/balance-bot.ts`, this runs the
 * **real `Game` class** headlessly: movement, dwell-builds, waves, coins,
 * Donjon upgrades, pit rounds and training sessions all go through the code
 * the player runs. Only the DOM, the renderer and the audio device are stubbed.
 *
 * Three deterministic profiles share the same clock and the same rules:
 *   - `actif`   builds, upgrades, trains (capped) and fights pit rounds;
 *   - `passif`  builds and upgrades, never enters a field zone;
 *   - `exploit` loops the pit as fast as its cooldown allows.
 *
 * Usage: npx vite-node scripts/balance-bot.ts [--json] [--check] [--hours=3]
 */
import { createSave } from '../src/core/save';
import { approachLanes, gateRadius } from '../src/data/lanes';
import { baileyWallRadius } from '../src/data/bailey';
import type { GameHost, WaveResult } from '../src/game/game';
import type { CardId, LevelCard, SaveData, SlotRuntime } from '../src/types';
import type { TrainingDomain } from '../src/game/field-zones';

// ——— Minimal DOM: the simulation needs a 2D canvas for the baked ground and
// event listeners that never fire headlessly. ———
const noop = (): void => {};
const ctxStub: Record<string, unknown> = new Proxy(
  {},
  {
    get(_target, prop) {
      if (prop === 'canvas') return { width: 1, height: 1 };
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient' || prop === 'createPattern') {
        return () => ({ addColorStop: noop });
      }
      if (prop === 'measureText') return () => ({ width: 6 });
      if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      return noop;
    },
    set() {
      return true;
    },
  },
);
const makeStubCanvas = (): unknown => ({
  width: 1,
  height: 1,
  style: {},
  getContext: () => ctxStub,
  addEventListener: noop,
  removeEventListener: noop,
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }),
  setPointerCapture: noop,
  releasePointerCapture: noop,
});
const store = new Map<string, string>();

export function installHeadlessDom(): void {
  (globalThis as unknown as Record<string, unknown>).document = {
    createElement: () => makeStubCanvas(),
    getElementById: () => null,
    querySelector: () => null,
    body: { appendChild: noop, classList: { add: noop, remove: noop, toggle: noop } },
    documentElement: { style: {} },
  };
  (globalThis as unknown as Record<string, unknown>).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
    addEventListener: noop,
    removeEventListener: noop,
    setTimeout,
    clearTimeout,
    innerWidth: 390,
    innerHeight: 844,
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false, addEventListener: noop }),
    location: { search: '', pathname: '/' },
  };
  (globalThis as unknown as Record<string, unknown>).location = { search: '', pathname: '/' };
}

/** Mulberry32: same seed, same campaign, on every machine. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export type ProfileId = 'actif' | 'passif' | 'exploit';
export const PROFILES: ProfileId[] = ['actif', 'passif', 'exploit'];
const SEEDS: Record<ProfileId, number> = { actif: 20261204, passif: 20261205, exploit: 20261206 };

export interface PowerSnapshot {
  seconds: number;
  minutes: number;
  dungeon: number;
  heroLevel: number;
  damage: number;
  rate: number;
  maxHp: number;
  /** damage x attacks per second x max HP: the conventional power product. */
  power: number;
  /** Same product weighted by effective HP and crit: one readable score. */
  score: number;
}

export interface ProfileResult {
  profile: ProfileId;
  seed: number;
  simulatedSeconds: number;
  steps: number;
  stoppedAtWaveCap: boolean;
  wavesCleared: number;
  finalWave: number;
  dungeon: number;
  heroLevel: number;
  coinsAtEnd: number;
  coinsEarned: number;
  pitCoins: number;
  trainingCoins: number;
  otherCoins: number;
  dungeonTimes: Record<number, number | null>;
  defeats: number;
  waveStarts: number;
  defeatByWave: Record<number, number>;
  startsByWave: Record<number, number>;
  maxDefeatStreak: number;
  /** Wave of the longest consecutive-defeat streak. */
  defeatStreakWave: number;
  safetyNet: { mechanismPresent: boolean; triggered: boolean; offered: boolean };
  training: { points: number; maxCap: number; capHeld: boolean; minutes: number; pointsPerHour: number };
  pit: { rounds: number; bestStreak: number; level: number; minutes: number };
  power: PowerSnapshot[];
  /** Wave fighters that inherited a stale `pit` flag from the enemy pool. */
  pooledPitLeak: number;
  /** Wall-clock milliseconds spent simulating this profile. */
  runtimeMs: number;
}

interface HostExtras {
  toasts: string[];
  defeats: number;
  summaries: WaveResult[];
  helpOffered: boolean;
}

function makeHost(getGame: () => import('../src/game/game').Game | null): GameHost & HostExtras {
  const extras: HostExtras = { toasts: [], defeats: 0, summaries: [], helpOffered: false };
  return {
    ...extras,
    syncHud: noop,
    toast: (message: string) => extras.toasts.push(message),
    showReward: noop,
    showWaveSummary: (result: WaveResult) => extras.summaries.push(result),
    showCards: (cards: LevelCard[], pick: (id: CardId) => void) => {
      // A real player picks the damage card when it is offered; otherwise the
      // first card. Deterministic, and the same choice for the three profiles.
      const order: CardId[] = ['damage', 'rate', 'crit', 'lightning', 'cleave', 'aura', 'execution', 'frost', 'armor', 'regen', 'lifesteal', 'ward', 'thorns', 'killHeal', 'magnet', 'greed', 'scholar', 'range', 'dash', 'frenzy', 'speed'];
      const choice = order.find((id) => cards.some((card) => card.id === id)) ?? cards[0].id;
      pick(choice);
    },
    showDefeat: () => {
      extras.defeats += 1;
    },
    showLevelUp: noop,
    showRelic: noop,
    showBuildMenu: noop,
    showSlotInfo: noop,
    showBranchMenu: noop,
    closeModal: noop,
    showPause: noop,
    showTrainingChoice: (domain: TrainingDomain) => {
      const game = getGame();
      if (game) void import('../src/game/field-zones').then((m) => m.setTrainingDomain(game, domain));
    },
    onTutorial: noop,
    refreshAll: noop,
  } as unknown as GameHost & HostExtras;
}

function freshSave(): SaveData {
  const save = createSave();
  save.tutorial = 5;
  save.settings.sound = false;
  save.settings.reducedFx = true;
  save.settings.vibration = false;
  save.settings.confirmBuy = false;
  save.settings.quality = 'low';
  save.settings.lang = 'fr';
  return save;
}

/**
 * Straight-line movement with a wall-slide fallback.
 *
 * The hero has no pathfinder: walking straight at an enemy outside the bailey
 * leaves him pinned against the wall, which the first version of this harness
 * mistook for an unwinnable wave. A real player slides along the rampart; the
 * bot now does the same when its progress stalls.
 */
class Nav {
  private lastX = 0;
  private lastY = 0;
  private lastDist = Infinity;
  private checkAt = 0;
  private detourUntil = 0;
  private detourAngle = 0;
  private sign = 1;
  nearX = 0;
  nearY = 0;
  private nearUntil = 0;
  private t = 0;
  private gateKey = '';
  private gates: { x: number; y: number }[] = [];
  private viaGate: { x: number; y: number } | null = null;
  private viaExit: { x: number; y: number } | null = null;

  tick(t: number): void {
    this.t = t;
  }

  reset(): void {
    this.lastX = 0;
    this.lastY = 0;
    this.lastDist = Infinity;
    this.checkAt = 0;
    this.detourUntil = 0;
    this.sign = 1;
    this.nearUntil = 0;
    this.viaGate = null;
    this.viaExit = null;
    this.t = 0;
  }

  /** The four gates, cached per realm size. */
  private gatesFor(game: import('../src/game/game').Game): { x: number; y: number }[] {
    const key = `${game.worldSize}|${game.keepX}|${game.keepY}|${game.save.dungeon}`;
    if (key !== this.gateKey) {
      this.gateKey = key;
      this.gates = approachLanes(game.worldSize, game.keepX, game.keepY, game.save.dungeon).map((lane) => {
        const point = lane.points[lane.points.length - 1];
        return { x: point.x, y: point.y };
      });
    }
    return this.gates;
  }

  to(game: import('../src/game/game').Game, x: number, y: number, stop: number): void {
    const dx = x - game.hero.x;
    const dy = y - game.hero.y;
    const d = Math.hypot(dx, dy);
    if (d <= stop) {
      game.input.axis = () => ({ x: 0, y: 0 });
      this.viaGate = null;
      return;
    }
    // Inside/outside transition: walk to the nearest gate first. The hero has
    // no pathfinder and a straight line through the rampart is a dead end.
    // The bailey is an irregular octagon, so the side test uses the same
    // `baileyWallRadius` as the collision instead of a round approximation.
    const insideOf = (px: number, py: number): boolean => {
      const rx = px - game.keepX;
      const ry = py - game.keepY;
      const r = Math.hypot(rx, ry);
      if (r < 1) return true;
      return r < baileyWallRadius(Math.atan2(ry, rx), game.worldSize, game.save.dungeon) - 3;
    };
    const heroInside = insideOf(game.hero.x, game.hero.y);
    const targetInside = insideOf(x, y);
    const moveTo = (tx: number, ty: number): void => {
      const gx = tx - game.hero.x;
      const gy = ty - game.hero.y;
      const gd = Math.hypot(gx, gy) || 1;
      game.input.axis = () => ({ x: gx / gd, y: gy / gd });
    };
    if (heroInside !== targetInside) {
      if (!this.viaGate) {
        let best: { x: number; y: number } | null = null;
        let bestD = Infinity;
        for (const gate of this.gatesFor(game)) {
          const gd = Math.hypot(gate.x - game.hero.x, gate.y - game.hero.y);
          if (gd < bestD) {
            bestD = gd;
            best = gate;
          }
        }
        this.viaGate = best;
        this.viaExit = best
          ? (() => {
              const nx = best.x - game.keepX;
              const ny = best.y - game.keepY;
              const nd = Math.hypot(nx, ny) || 1;
              return { x: best.x + (nx / nd) * 80, y: best.y + (ny / nd) * 80 };
            })()
          : null;
      }
      const gate = this.viaGate;
      if (gate && heroInside) {
        // Leaving the bailey: reach the gate, then step through it along its
        // radial before heading to the outside target.
        const target = Math.hypot(gate.x - game.hero.x, gate.y - game.hero.y) > 24 ? gate : this.viaExit;
        if (target) {
          moveTo(target.x, target.y);
          return;
        }
      } else if (gate && Math.hypot(gate.x - game.hero.x, gate.y - game.hero.y) > 30) {
        // Entering the bailey: walk to the gate first, then straight in.
        moveTo(gate.x, gate.y);
        return;
      }
    } else {
      this.viaGate = null;
      this.viaExit = null;
      if (!heroInside && !targetInside) {
        // Two points outside the bailey: a straight chord can cut through the
        // wall and glue the hero to the rampart. If the chord crosses the
        // octagon, orbit outside the wall toward the target bearing first.
        const hx = game.hero.x - game.keepX;
        const hy = game.hero.y - game.keepY;
        const tx = x - game.keepX;
        const ty = y - game.keepY;
        const hr = Math.hypot(hx, hy) || 1;
        const angHero = Math.atan2(hy, hx);
        const angTarget = Math.atan2(ty, tx);
        const delta = Math.atan2(Math.sin(angTarget - angHero), Math.cos(angTarget - angHero));
        const sx = x - game.hero.x;
        const sy = y - game.hero.y;
        const len2 = sx * sx + sy * sy || 1;
        const u = Math.max(0, Math.min(1, ((game.keepX - game.hero.x) * sx + (game.keepY - game.hero.y) * sy) / len2));
        const minR = Math.hypot(game.hero.x + sx * u - game.keepX, game.hero.y + sy * u - game.keepY);
        const clearance = gateRadius(game.worldSize, game.save.dungeon) * 1.13 + 8;
        if (minR < clearance && Math.abs(delta) > 0.12) {
          const step = Math.max(-0.32, Math.min(0.32, delta));
          const ang = angHero + step;
          const orbitR = Math.max(baileyWallRadius(ang, game.worldSize, game.save.dungeon) + 44, Math.min(hr, baileyWallRadius(ang, game.worldSize, game.save.dungeon) + 96));
          moveTo(game.keepX + Math.cos(ang) * orbitR, game.keepY + Math.sin(ang) * orbitR);
          return;
        }
      }
    }
    if (this.t < this.nearUntil) {
      const nx = this.nearX - game.hero.x;
      const ny = this.nearY - game.hero.y;
      const nd = Math.hypot(nx, ny) || 1;
      game.input.axis = () => ({ x: nx / nd, y: ny / nd });
      return;
    }
    if (this.t >= this.checkAt) {
      const moved = Math.hypot(game.hero.x - this.lastX, game.hero.y - this.lastY);
      if (d > stop + 6 && d > this.lastDist - 4 && moved < 26) {
        // Pinned: slide sideways for 0.8 s, alternating sides until progress.
        this.detourAngle = Math.atan2(dy, dx) + (this.sign * Math.PI) / 2;
        this.detourUntil = this.t + 0.8;
        this.sign *= -1;
      }
      this.lastX = game.hero.x;
      this.lastY = game.hero.y;
      this.lastDist = d;
      this.checkAt = this.t + 0.5;
    }
    const angle = this.t < this.detourUntil ? this.detourAngle : Math.atan2(dy, dx);
    game.input.axis = () => ({ x: Math.cos(angle), y: Math.sin(angle) });
  }
}

/** Distance helper for the target the bot walks to this frame. */
function moveToward(game: import('../src/game/game').Game, x: number, y: number, stop: number): void {
  nav.to(game, x, y, stop);
}

const nav = new Nav();

function holdStill(game: import('../src/game/game').Game): void {
  game.input.axis = () => ({ x: 0, y: 0 });
}

/** Nearest live enemy, optionally outside the pit. */
function nearestEnemy(game: import('../src/game/game').Game): { d: number; x: number; y: number } | null {
  let best: { d: number; x: number; y: number } | null = null;
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - game.hero.x, e.y - game.hero.y);
    if (!best || d < best.d) best = { d, x: e.x, y: e.y };
  }
  return best;
}

/**
 * One profile, simulated on the real game loop.
 *
 * The bot is deliberately simple: it walks to unfinished sites, buys the
 * cheapest affordable action, uses the field zones according to its profile,
 * and calls the next wave as soon as it has nothing left to buy. That is a
 * competent human player's policy, not an optimiser.
 */
export async function runProfile(profile: ProfileId, hours = 3, stepSeconds = 0.05): Promise<ProfileResult> {
  installHeadlessDom();
  const random = seededRandom(SEEDS[profile]);
  const savedRandom = Math.random;
  // Load every module BEFORE seeding Math.random: three assigns object UUIDs
  // from Math.random at module scope, so a first-run import inside the seeded
  // region would consume the stream and make run 1 differ from run 2.
  const { Game } = await import('../src/game/game');
  const { buyEquip, buyStat, canUpgradeDungeon, upgradeDungeon } = await import('../src/game/progress');
  const { equipUpgradeCost, statUpgradeCost } = await import('../src/data/balance');
  const zones = await import('../src/game/field-zones');
  const { BALANCE } = await import('../src/data/balance');
  Math.random = random;

  let gameRef: import('../src/game/game').Game | null = null;
  const host = makeHost(() => gameRef);
  const save = freshSave();
  const game = new Game(makeStubCanvas() as HTMLCanvasElement, save, host);
  gameRef = game;
  game.tutorialStep = 5;
  game.paused = false;
  nav.reset();
  holdStill(game);

  const DT = Math.min(0.05, Math.max(1 / 60, stepSeconds));
  const maxSeconds = hours * 3600;
  const startWall = Date.now();

  const dungeonTimes: Record<number, number | null> = {};
  for (let level = 1; level <= 10; level++) dungeonTimes[level] = level === 1 ? 0 : null;
  const defeatByWave: Record<number, number> = {};
  const startsByWave: Record<number, number> = {};
  let defeats = 0;
  let waveStarts = 0;
  let consecutiveDefeats = 0;
  let maxDefeatStreak = 0;
  let defeatStreakWave = 0;
  let coinsEarned = 0;
  let pitCoins = 0;
  let trainingCoins = 0;
  let otherCoins = 0;
  let prevEarned = game.save.stats.coinsEarned;
  let prevDungeon = game.save.dungeon;
  let prevPhase = game.phase;
  let prevWave = game.wave;
  let prevWavesCleared = game.save.stats.waves;
  let trainingPoints = 0;
  let maxCap = 1;
  let capHeld = true;
  let trainingSeconds = 0;
  let pitSeconds = 0;
  let maxPitStreak = 0;
  const power: PowerSnapshot[] = [];
  let nextPowerAt = 600;
  let trainingRestUntil = 0;
  let stoppedAtWaveCap = false;
  let pooledPitLeak = 0;
  let step = 0;
  let t = 0;

  const inPitZone = (): boolean => {
    const p = game.zones.pit;
    return Math.hypot(game.hero.x - p.x, game.hero.y - p.y) <= Math.max(p.rx, p.ry) * 1.05;
  };

  /**
   * A competent player also spends in the hero shop. The old bot never did,
   * which made it lose waves a normal player clears easily. Purchases keep a
   * reserve so the build loop is never starved.
   */
  const spendHero = (): void => {
    if (game.phase !== 'prep') return;
    const statOrder = ['damage', 'rate', 'hp', 'coin', 'crit'] as const;
    for (const key of statOrder) {
      const cost = statUpgradeCost(key, save.hero.stats[key]);
      if (save.coins > cost * 2.4 && buyStat(save, key)) game.refreshDerived();
    }
    for (const slot of ['weapon', 'armor', 'offhand', 'helm', 'mount'] as const) {
      if (save.coins > equipUpgradeCost(slot, save.hero.equipment[slot]) * 2.8 && buyEquip(save, slot)) game.refreshDerived();
    }
  };

  /** Prefer a defensive upgrade over a brand-new tier-1 hut. */
  const pickBuildTarget = (): SlotRuntime | null => {
    let best: SlotRuntime | null = null;
    let bestScore = -Infinity;
    for (const slot of game.slots) {
      // Keep the balance bot on the village economy; the rampart yard is an
      // optional wall sink and would starve the defensive plots.
      if (slot.rampart || !game.isSlotUnlocked(slot) || slot.task) continue;
      const action = game.circleAction(slot);
      if (!action || save.coins < action.cost) continue;
      const defence = action.type === 'archers' || action.type === 'barracks' || action.type === 'mage' || action.type === 'siege';
      const score = (action.upgrade ? 4 : 0) + (defence ? 2 : 0) + Math.min(2, save.coins / Math.max(1, action.cost)) * 0.2;
      if (score > bestScore) {
        bestScore = score;
        best = slot;
      }
    }
    return best;
  };

  for (; t < maxSeconds && step < 4_000_000; step++) {
    nav.tick(t);
    const before = game.phase;
    const waveBefore = game.wave;

    // ——— Defeat: retry immediately, and count it per wave. ———
    if (game.phase === 'defeat') {
      defeats += 1;
      defeatByWave[game.wave] = (defeatByWave[game.wave] ?? 0) + 1;
      consecutiveDefeats += 1;
      if (consecutiveDefeats > maxDefeatStreak) {
        maxDefeatStreak = consecutiveDefeats;
        defeatStreakWave = game.wave;
      }
      // A defeat restarts the same wave after a full preparation window: the
      // bot uses it to rebuild, exactly like the retry flow the player sees.
      game.retryWave();
      game.update(DT);
      t += DT;
      continue;
    }

    // ——— Donjon: every profile takes the unlock when it is affordable. ———
    if (game.phase === 'prep' && canUpgradeDungeon(game.save).ok) {
      if (upgradeDungeon(game.save)) {
        game.afterDungeonUpgrade();
        dungeonTimes[game.save.dungeon] = t;
        host.toast(`Donjon ${game.save.dungeon}`);
      }
    }
    if (game.phase === 'prep' && step % 40 === 0) spendHero();

    // ——— Zone bookkeeping: points, cap, session time. ———
    const training = game.zones.training;
    const pit = game.zones.pit;
    if (training.active) {
      trainingSeconds += DT;
      const total =
        Number(save.flags.trainForce ?? 0) + Number(save.flags.trainEndurance ?? 0) + Number(save.flags.trainSpeed ?? 0);
      trainingPoints = Math.max(trainingPoints, total);
      const cap = zones.trainingCap(game);
      maxCap = Math.max(maxCap, cap);
      if (total > cap) capHeld = false;
    }
    if (pit.active) {
      pitSeconds += DT;
      maxPitStreak = Math.max(maxPitStreak, pit.streak);
    }

    // ——— Movement / action policy. ———
    const taskSlot = game.slots.find((slot) => !!slot.task);
    const guide = pickBuildTarget();
    const nearWave = game.phase === 'prep' && game.prepLeft <= BALANCE.prepWarnLate;
    let handled = false;

    if (game.phase === 'prep' || game.phase === 'wave') {
      if (taskSlot) {
        moveToward(game, taskSlot.x, taskSlot.y, 6);
        handled = true;
      } else if (game.phase === 'prep') {
        const points =
          Number(save.flags.trainForce ?? 0) + Number(save.flags.trainEndurance ?? 0) + Number(save.flags.trainSpeed ?? 0);
        const cap = zones.trainingCap(game);
        const canTrain =
          zones.trainingUnlocked(game) && points < cap && training.fatigue < 70 && t > trainingRestUntil && !nearWave;
        const canPit = zones.pitUnlocked(game) && pit.cooldown <= 0 && !nearWave;
        // The active player opens the preparation with a field session, then
        // spends the remainder improving the base. That is what the long
        // 90/100/120 s windows are for, and it exercises both zones.
        const zoneWindow = game.prepLeft > 35;
        if (profile === 'actif' && zoneWindow && !taskSlot) {
          if (training.active && training.fatigue >= 70) {
            trainingRestUntil = t + 40;
            moveToward(game, game.keepX, game.keepY + 90, 20);
            handled = true;
          } else if (canTrain) {
            // Circuit des Trois Maîtres: run to the lit workshop, not the centre.
            const pad = zones.trainingStationPoints(game)[training.station];
            moveToward(game, pad ? pad.x : training.x, pad ? pad.y : training.y, 8);
            handled = true;
          } else if (canPit) {
            moveToward(game, pit.x, pit.y, 10);
            handled = true;
          }
        }
        // The exploit loops the arena whenever it can: that is the behaviour
        // the 35 % cap is meant to contain.
        if (!handled && profile === 'exploit' && canPit) {
          if (pit.level < 5 && save.coins >= zones.pitUpgradeCost(pit.level) * 2) {
            const point = zones.pitUpgradePoint(game);
            moveToward(game, point.x, point.y, 10);
          } else {
            moveToward(game, pit.x, pit.y, 10);
          }
          handled = true;
        }
        // 1. A normal build or upgrade is the best use of the rest.
        if (!handled && guide) {
          moveToward(game, guide.x, guide.y, 6);
          handled = true;
        }
        if (!handled && profile === 'actif') {
          const trainingCost = zones.trainingUpgradeCost(training.level);
          const pitCost = zones.pitUpgradeCost(pit.level);
          if (training.level < 5 && save.coins >= trainingCost * 2 && t > trainingRestUntil && !nearWave) {
            const point = zones.trainingUpgradePoint(game);
            moveToward(game, point.x, point.y, 10);
            handled = true;
          } else if (pit.level < 5 && save.coins >= pitCost * 2 && !nearWave) {
            const point = zones.pitUpgradePoint(game);
            moveToward(game, point.x, point.y, 10);
            handled = true;
          } else if (canTrain) {
            const pad = zones.trainingStationPoints(game)[training.station];
            moveToward(game, pad ? pad.x : training.x, pad ? pad.y : training.y, 8);
            handled = true;
          } else if (canPit) {
            moveToward(game, pit.x, pit.y, 10);
            handled = true;
          }
        }
        if (!handled) {
          // 2. Nothing to buy: collect the nearest pile before calling the wave.
          const coin = nearestCoin(game);
          if (coin) {
            moveToward(game, coin.x, coin.y, 6);
            handled = true;
          }
        }
        // 3. Call the wave only in the last third of the preparation window.
        //    The 90/100/120 s windows exist so the player can improve the
        //    base: launching at t=0 starves every profile and turns the run
        //    into a defeat loop that measures the bot, not the game.
        const zoneBusy = training.active || pit.active;
        const hasZoneOption = profile === 'actif' && (canTrain || canPit);
        if (!zoneBusy && !hasZoneOption && !game.slots.some((slot) => slot.task) && game.prepLeft <= 30) {
          game.startWave();
        }
      } else {
        // ——— Wave: fight. Stay on the nearest enemy, retreat when badly hurt. ———
        const nearest = nearestEnemy(game);
        if (game.hero.hp < game.hero.maxHp * 0.28) {
          moveToward(game, game.keepX, game.keepY + 60, 24);
          if (game.dodgeCd <= 0) game.tryDodge();
        } else if (nearest) {
          moveToward(game, nearest.x, nearest.y, 14);
        } else {
          const coin = nearestCoin(game);
          if (coin) moveToward(game, coin.x, coin.y, 6);
          else holdStill(game);
        }
      }
    }

    game.update(DT);
    t += DT;

    // Known defect in the shipped `spawnEnemy`: enemies come from a pool and
    // the `pit` flag is never reset, so a wave fighter can inherit an arena
    // fighter's flag and be clamped inside an inactive pit — an unreachable
    // enemy that soft-locks the wave. The harness counts it (and reports the
    // exact fix) and keeps the run playable by clearing the stale flag once
    // the arena is closed. This is a harness guard, not a game change.
    if (!game.zones.pit.active) {
      for (const e of game.enemies) {
        if (e.alive && e.pit) {
          e.pit = false;
          pooledPitLeak += 1;
        }
      }
    }

    // ——— Telemetry. ———
    const earned = game.save.stats.coinsEarned;
    const delta = earned - prevEarned;
    if (delta > 0) {
      coinsEarned += delta;
      if (game.zones.pit.active || (inPitZone() && game.phase === 'prep')) pitCoins += delta;
      else if (game.zones.training.active) trainingCoins += delta;
      else otherCoins += delta;
    }
    prevEarned = earned;
    if (game.save.dungeon !== prevDungeon) {
      dungeonTimes[game.save.dungeon] ??= t;
      prevDungeon = game.save.dungeon;
    }
    if (game.phase === 'wave' && before !== 'wave') {
      waveStarts += 1;
      startsByWave[game.wave] = (startsByWave[game.wave] ?? 0) + 1;
    }
    if (game.save.stats.waves > prevWavesCleared) {
      // Only a wave actually cleared forgives the defeat streak.
      consecutiveDefeats = 0;
      prevWavesCleared = game.save.stats.waves;
    }
    void waveBefore;
    prevPhase = game.phase;
    prevWave = game.wave;
    void prevPhase;
    void prevWave;

    if (process.env.BALANCE_DEBUG && step % 400 === 0) {
      const alive = game.enemies.filter((e) => e.alive);
      const near = alive
        .map((e) => `${e.def.id}${e.pit ? 'P' : ''}:${Math.round(e.hp)}hp@${Math.round(e.x)},${Math.round(e.y)}:L${e.lane}/${e.laneStep}`)
        .slice(0, 6)
        .join(' ');
      process.stderr.write(
        `[${profile}] t=${t.toFixed(0)} ${game.phase} vague=${game.wave} coins=${Math.round(save.coins)} hero=(${game.hero.x.toFixed(0)},${game.hero.y.toFixed(0)}) hp=${Math.round(game.hero.hp)}/${Math.round(game.hero.maxHp)} dmg=${Math.round(game.hero.damage)} pit=${game.zones.pit.active ? 'on' : 'off'}/${game.zones.pit.round} train=${game.zones.training.active ? 'on' : 'off'} enemies=${alive.length} [${near}] guide=${game.guideTarget()?.id ?? '-'} task=${game.slots.find((s) => s.task)?.id ?? '-'}\n`,
      );
    }
    if (t >= nextPowerAt) {
      nextPowerAt += 600;
      const d = game.derived;
      const powerValue = d.damage * d.rate * d.maxHp;
      const scoreValue = powerValue * (1 + d.crit * (d.critDamage - 1)) * (0.6 + 0.4 * Math.min(1, d.buildingHpMult));
      power.push({
        seconds: Math.round(t),
        minutes: Math.round(t / 60),
        dungeon: game.save.dungeon,
        heroLevel: game.save.hero.level,
        damage: Math.round(d.damage),
        rate: Number(d.rate.toFixed(2)),
        maxHp: Math.round(d.maxHp),
        power: Math.round(powerValue),
        score: Math.round(scoreValue),
      });
    }

    if (game.wave > BALANCE.maxWave) {
      stoppedAtWaveCap = true;
      break;
    }
  }

  Math.random = savedRandom;
  const wavesCleared = game.save.stats.waves;
  return {
    profile,
    seed: SEEDS[profile],
    simulatedSeconds: Math.round(t),
    steps: step,
    stoppedAtWaveCap,
    wavesCleared,
    finalWave: game.wave,
    dungeon: game.save.dungeon,
    heroLevel: game.save.hero.level,
    coinsAtEnd: Math.round(game.save.coins),
    coinsEarned: Math.round(coinsEarned),
    pitCoins: Math.round(pitCoins),
    trainingCoins: Math.round(trainingCoins),
    otherCoins: Math.round(otherCoins),
    dungeonTimes,
    defeats,
    waveStarts,
    defeatByWave,
    startsByWave,
    maxDefeatStreak,
    defeatStreakWave,
    pooledPitLeak,
    safetyNet: {
      // There is no `defeatStreak` / help bonus in the game today; the harness
      // says so instead of pretending the safety net exists.
      mechanismPresent: 'defeatStreak' in game || 'helpBonus' in game,
      triggered: maxDefeatStreak >= 3,
      offered: host.helpOffered,
    },
    training: {
      points: trainingPoints,
      maxCap,
      capHeld,
      minutes: Math.round(trainingSeconds / 6) / 10,
      pointsPerHour: trainingSeconds > 0 ? Math.round((trainingPoints / trainingSeconds) * 3600 * 10) / 10 : 0,
    },
    pit: {
      rounds: Number(save.flags.pitRounds ?? 0),
      bestStreak: maxPitStreak,
      level: game.zones.pit.level,
      minutes: Math.round(pitSeconds / 6) / 10,
    },
    power,
    runtimeMs: Date.now() - startWall,
  };
}

function nearestCoin(game: import('../src/game/game').Game): { x: number; y: number } | null {
  let best: { d: number; x: number; y: number } | null = null;
  for (const coin of game.coins) {
    if (!coin.alive) continue;
    const d = Math.hypot(coin.x - game.hero.x, coin.y - game.hero.y);
    if (!best || d < best.d) best = { d, x: coin.x, y: coin.y };
  }
  return best;
}

export function formatMinutes(seconds: number | null): string {
  if (seconds === null) return 'n/a';
  if (seconds < 3600) return `${(seconds / 60).toFixed(1)} min`;
  return `${(seconds / 3600).toFixed(2)} h`;
}
