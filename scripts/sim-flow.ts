/**
 * Headless flow bot: plays the real Game class for ten minutes, without a
 * renderer, and audits the advertising loop.
 *
 *   npm run sim:flow
 *
 * It uses the actual simulation (movement, dwell-builds, waves, kills, coins,
 * cards, Donjon) rather than a spreadsheet, so a balance regression in the
 * game shows up here. Exit code 1 when a target is missed; CI runs it.
 */
import { createSave } from '../src/core/save';

// ——— Deterministic run ———
// A release gate must not swing with Math.random: the same seed replays the
// same ten minutes. `SIM_SEED=<n>` documents another run when tuning.
let rngState = Number(process.env.SIM_SEED ?? 20261204) >>> 0 || 1;
Math.random = () => {
  rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
  return rngState / 4294967296;
};

// ——— Minimal DOM: the game only needs a 2D canvas for the baked ground and
// event listeners that never fire in a headless run. ———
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

const { Game } = await import('../src/game/game');
const { canUpgradeDungeon, upgradeDungeon } = await import('../src/game/progress');
const { BALANCE } = await import('../src/data/balance');
const { baileyGates, baileyWallRadius } = await import('../src/data/bailey');
import type { CardId, LevelCard } from '../src/types';
import type { GameHost, WaveResult } from '../src/game/game';
import type { SlotRuntime } from '../src/types';

// ——— Recording host ———
interface Mark {
  t: number;
  kind: string;
  text: string;
}
const marks: Mark[] = [];
let t = 0;
const summaryTimes: number[] = [];
const cardsPicked: { t: number; id: CardId }[] = [];
const waveSpans: { wave: number; start: number; end: number; kills: number }[] = [];
let waveStart = 0;
let waveKillsAtStart = 0;

const host: GameHost = {
  syncHud: noop,
  toast: noop,
  showReward: noop,
  showWaveSummary: (r: WaveResult) => {
    marks.push({ t, kind: 'summary', text: `bilan vague ${r.wave} · ${r.kills} tués · +${r.reward}` });
    summaryTimes.push(t);
  },
  showCards: (cards: LevelCard[], pick: (id: CardId) => void) => {
    const order: CardId[] = ['damage', 'rate', 'crit', 'lightning', 'cleave', 'aura', 'execution', 'frost', 'armor', 'regen', 'lifesteal', 'ward', 'thorns', 'killHeal', 'magnet', 'greed', 'scholar', 'range', 'dash', 'frenzy', 'speed'];
    const choice = order.find((id) => cards.some((c) => c.id === id)) ?? cards[0].id;
    cardsPicked.push({ t, id: choice });
    pick(choice);
  },
  showDefeat: () => marks.push({ t, kind: 'defeat', text: 'défaite du Donjon' }),
  showLevelUp: noop,
  showRelic: noop,
  showBuildMenu: noop,
  showSlotInfo: noop,
  showBranchMenu: noop,
  closeModal: noop,
  showPause: noop,
  onTutorial: noop,
  refreshAll: noop,
};

// ——— Real game, clean save, tutorial skipped ———
const save = createSave();
save.tutorial = 5;
save.settings.reducedFx = true;
save.settings.vibration = false;
const game = new Game(makeStubCanvas() as HTMLCanvasElement, save, host);
const g = game;
g.tutorialStep = 5;

let ax = 0;
let ay = 0;
g.input.axis = () => ({ x: ax, y: ay });

const DT = 1 / 60;
const DURATION = Number(process.env.SIM_SECONDS ?? 600);
const events: { t: number; type: string }[] = [];
let prevKills = 0;
let prevCoins = 0;
let prevUpgrades = 0;
let firstPurchase = -1;
let firstWave = -1;
let firstKill = -1;
let donjon2 = -1;
let prepSeen = false;
let launchTapped = false;
let prevWave = g.wave;
let prevPhase = g.phase;
let lastAffordable = -1;
let maxAffordableGap = 0;
let lastPositive = 0;
let maxPositiveGap = 0;
let coinlessSince = 0;
let maxCoinless = 0;
let purchases = 0;
let donjonBought = false;
const killTimes: number[] = [];

function moveToward(x: number, y: number, stop = 10): void {
  const dx = x - g.hero.x;
  const dy = y - g.hero.y;
  const d = Math.hypot(dx, dy);
  if (d <= stop) {
    ax = 0;
    ay = 0;
    return;
  }
  ax = dx / d;
  ay = dy / d;
}

function nearestSlot(action: 'buy' | 'coin'): SlotRuntime | null {
  let best: SlotRuntime | null = null;
  let bestD = Infinity;
  for (const slot of g.slots) {
    // The rampart yard is a permanent coin sink, not a village plot; the
    // flow bot measures the opening, not wall prestige.
    if (slot.rampart || !g.isSlotUnlocked(slot)) continue;
    const a = g.circleAction(slot);
    if (!a) continue;
    if (action === 'buy' && g.save.coins < a.cost) continue;
    const d = Math.hypot(slot.x - g.hero.x, slot.y - g.hero.y);
    if (d < bestD) {
      bestD = d;
      best = slot;
    }
  }
  return best;
}

for (let step = 0; step < DURATION / DT; step++) {
  t = step * DT;
  const phaseBefore = g.phase;
  const waveBefore = g.wave;

  // ——— Bot decision, once per frame, before the simulation tick. ———
  const enemiesAlive = g.enemies.filter((e) => e.alive);
  const nearest = enemiesAlive.reduce<{ d: number; e: (typeof enemiesAlive)[number] | null }>(
    (acc, e) => {
      const d = Math.hypot(e.x - g.hero.x, e.y - g.hero.y);
      return d < acc.d ? { d, e } : acc;
    },
    { d: Infinity, e: null },
  );
  const unfinished = g.slots.find((slot) => slot.task);
  if (unfinished) {
    const d = Math.hypot(unfinished.x - g.hero.x, unfinished.y - g.hero.y);
    if (d > 8) moveToward(unfinished.x, unfinished.y, 8);
    else {
      ax = 0;
      ay = 0;
    }
  } else if (g.phase === 'wave' && nearest.e && g.hero.hp > g.hero.maxHp * 0.3) {
    // A2 — the king goes OUT to meet the horde, through a real gate. The
    // bot only writes the stick direction: movement, collision, the gate
    // slide and the passage assist are the same code a player drives.
    const world = { worldSize: g.worldSize, keepX: g.keepX, keepY: g.keepY, dungeon: g.save.dungeon };
    const hdx = g.hero.x - g.keepX;
    const hdy = g.hero.y - g.keepY;
    const heroR = Math.hypot(hdx, hdy);
    const wall = baileyWallRadius(Math.atan2(hdy, hdx), g.worldSize, g.save.dungeon);
    const edx = nearest.e.x - g.keepX;
    const edy = nearest.e.y - g.keepY;
    const enemyR = Math.hypot(edx, edy);
    if (heroR < wall - 6 && enemyR > wall + 12) {
      const enemyAngle = Math.atan2(edy, edx);
      let gate = baileyGates(world)[0];
      let best = Infinity;
      for (const angle of baileyGates(world)) {
        const delta = Math.abs(Math.atan2(Math.sin(angle - enemyAngle), Math.cos(angle - enemyAngle)));
        if (delta < best) {
          best = delta;
          gate = angle;
        }
      }
      const gateWall = baileyWallRadius(gate, g.worldSize, g.save.dungeon);
      // Aim BEYOND the wall, not at a point inside: a waypoint inside the
      // bailey is reached before the doorway, and the bot then oscillates
      // around it instead of stepping through.
      moveToward(g.keepX + Math.cos(gate) * (gateWall + 90), g.keepY + Math.sin(gate) * (gateWall + 90), 10);
    } else {
      // Out of the bailey: walk straight at the scouts. With the wave-1 pace
      // at 0.55 they are still far out on the road, so the meeting happens
      // around 24 s — inside the 30 s gate, and the king visibly goes to them.
      moveToward(nearest.e.x, nearest.e.y, 12);
    }
  } else {
    const affordable = g.guideTarget();
    if (affordable) {
      moveToward(affordable.x, affordable.y, 8);
    } else if (g.coins.length) {
      let c = g.coins[0];
      let cd = Infinity;
      for (const coin of g.coins) {
        if (!coin.alive) continue;
        const d = Math.hypot(coin.x - g.hero.x, coin.y - g.hero.y);
        if (d < cd) {
          cd = d;
          c = coin;
        }
      }
      moveToward(c.x, c.y, 6);
    } else if (g.phase === 'wave' && nearest.e) {
      moveToward(nearest.e.x, nearest.e.y, 12);
    } else if (g.wave <= 1) {
      // A2 — wait for the first bell at the gate the scouts use, not in the
      // middle of the bailey: the king is already on his way out when the
      // wave starts, and the no-tap first kill fits in 45 s.
      const gate = baileyGates({ worldSize: g.worldSize, keepX: g.keepX, keepY: g.keepY, dungeon: g.save.dungeon })[0];
      const wall = baileyWallRadius(gate, g.worldSize, g.save.dungeon);
      moveToward(g.keepX + Math.cos(gate) * (wall + 320), g.keepY + Math.sin(gate) * (wall + 320), 18);
    } else {
      moveToward(g.keepX, g.keepY + 90, 20);
    }
  }

  // A2 — the king walks out before the first bell: a player who has bought his
  // first plot and presses "Lancer maintenant" is already on the road. This is
  // the same stick path; it only starts the sortie during preparation.
  if (g.phase === 'prep' && g.wave === 1 && g.firstBuildDone && g.prepLeft > 1) {
    const gate = baileyGates({ worldSize: g.worldSize, keepX: g.keepX, keepY: g.keepY, dungeon: g.save.dungeon })[0];
    const wall = baileyWallRadius(gate, g.worldSize, g.save.dungeon);
    moveToward(g.keepX + Math.cos(gate) * (wall + 320), g.keepY + Math.sin(gate) * (wall + 320), 18);
  }

  // F2.3/F2.4 — the first prep window is a real 30 s timer with a "Lancer
  // maintenant" button. The bot checks the window, then taps launch once,
  // exactly like a player; later waves keep their normal countdown.
  if (g.phase === 'prep' && g.firstBuildDone && !launchTapped) {
    if (!prepSeen) {
      prepSeen = true;
      marks.push({ t, kind: 'prep', text: `Préparation ${Math.round(g.prepLeft)} s` });
      if (g.prepLeft < 28 || g.prepLeft > 30) throw new Error(`préparation initiale ${g.prepLeft} s, attendu 30 s`);
    }
    // The scripted king taps as soon as the wave can be called: a player who
    // has just bought something and wants to see the fight does exactly that.
    // The patient case (no tap, automatic start at 30 s) is measured below
    // from the same walk, not assumed.
    if (g.prepLeft <= 26) {
      launchTapped = true;
      marks.push({ t, kind: 'launch', text: 'Lancer maintenant' });
      g.startWave();
    }
  }
  // The Donjon is part of the loop: buy it the moment the requirement is met.
  if (canUpgradeDungeon(g.save).ok && (g.save.dungeon === 1 || !g.guideTarget())) {
    if (upgradeDungeon(g.save)) {
      if (!donjonBought) donjon2 = t;
      donjonBought = true;
      g.afterDungeonUpgrade();
      marks.push({ t, kind: 'donjon', text: `Donjon niveau ${g.save.dungeon}` });
    }
  }

  g.update(DT);

  // ——— Telemetry ———
  if (g.wave !== prevWave || g.phase === 'wave') {
    if (g.phase === 'wave' && phaseBefore !== 'wave') {
      waveStart = t;
      waveKillsAtStart = g.save.stats.kills;
      if (firstWave < 0) firstWave = t;
      // The gate measures the beat *inside* a wave. Counting the hand-over
      // from prep (its last coin can be 3.2 s old by design) would fail a
      // wave whose own first coin lands 0.4 s after the bell.
      lastPositive = t;
      marks.push({ t, kind: 'wave', text: `vague ${g.wave} · ${g.plan?.total ?? '?'} ennemis` });
    }
  }
  if (g.phase !== 'wave' && prevPhase === 'wave') {
    waveSpans.push({ wave: g.wave, start: waveStart, end: t, kills: g.save.stats.kills - waveKillsAtStart });
  }
  const kills = g.save.stats.kills;
  if (kills > prevKills) {
    for (let i = prevKills; i < kills; i++) killTimes.push(t);
    if (firstKill < 0) {
      firstKill = t;
      marks.push({ t, kind: 'kill', text: 'premier ennemi tué' });
    }
  }
  const upgrades = Number(g.save.flags.upgrades ?? 0);
  if (upgrades > prevUpgrades) {
    purchases += upgrades - prevUpgrades;
    if (firstPurchase < 0) {
      firstPurchase = t;
      marks.push({ t, kind: 'buy', text: 'premier achat' });
    }
    lastPositive = t;
    events.push({ t, type: 'buy' });
  }
  if (kills > prevKills) {
    lastPositive = t;
    events.push({ t, type: 'kill' });
  }
  if (g.save.coins > prevCoins) {
    lastPositive = t;
    events.push({ t, type: 'coin' });
  }
  if (cardsPicked.length && t - cardsPicked[cardsPicked.length - 1].t < DT * 1.5) {
    lastPositive = t;
    events.push({ t, type: 'card' });
  }

  if (g.phase === 'wave') {
    const gap = t - lastPositive;
    if (process.env.SIM_GAPS && gap > 2.5 && gap > maxPositiveGap) {
      console.log(`positive gap ${lastPositive.toFixed(1)}→${t.toFixed(1)} (${gap.toFixed(1)} s) wave=${g.wave} alive=${g.enemies.filter((e) => e.alive).length} coins=${g.coins.length} drip=${g.dripTimer.toFixed(2)} phase=${g.phase} hp=${Math.round(g.hero.hp)} save=${g.save.coins.toFixed(1)} hero=(${g.hero.x.toFixed(0)},${g.hero.y.toFixed(0)})`);
    }
    maxPositiveGap = Math.max(maxPositiveGap, gap);
  }

  const affordableNow = !!g.guideTarget() || canUpgradeDungeon(g.save).ok;
  if (process.env.SIM_GAPS && !affordableNow && lastAffordable > 0 && t - lastAffordable > 15 && step % 120 === 0) {
    const costs = [...g.visibleSlots].map((id) => {
      const slot = g.slots.find((s2) => s2.id === id);
      return `${id}:${slot ? (g.circleAction(slot)?.cost ?? 'task') : '?'}`;
    });
    console.log(`gap t=${t.toFixed(0)} coins=${Math.round(g.save.coins)} vis=${costs.join(' ')} phase=${g.phase}`);
  }
  if (affordableNow) {
    if (lastAffordable >= 0) maxAffordableGap = Math.max(maxAffordableGap, t - lastAffordable);
    lastAffordable = t;
  }
  const hasCoins = g.coins.length > 0;
  if (!hasCoins) {
    maxCoinless = Math.max(maxCoinless, t - coinlessSince);
  } else {
    coinlessSince = t;
  }

  prevKills = kills;
  prevCoins = g.save.coins;
  prevUpgrades = upgrades;
  prevWave = g.wave;
  prevPhase = g.phase;

  if (process.env.SIM_DEBUG && step % 60 === 0) {
    console.log(`t=${t.toFixed(0)} ${g.phase} coins=${Math.round(g.save.coins)} hero=(${g.hero.x.toFixed(0)},${g.hero.y.toFixed(0)}) guide=${g.guideTarget()?.id ?? '-'} vis=${[...g.visibleSlots].join(',')} alive=${g.enemies.filter((e) => e.alive).length}`);
  }
}

// Mow-down: best 20 s window of kills.
killTimes.sort((a, b) => a - b);
let mow = 0;
let mowAt = 0;
for (let i = 0; i < killTimes.length; i++) {
  let n = 0;
  for (let j = i; j < killTimes.length && killTimes[j] - killTimes[i] <= 20; j++) n++;
  if (n > mow) {
    mow = n;
    mowAt = killTimes[i];
  }
}

interface Gate {
  name: string;
  value: number | string;
  ok: boolean;
  /** Design target still being tuned: reported loudly, never hides a regression. */
  soft?: boolean;
  /** Hard ratchet for a soft target: the release gate fails above this. */
  ratchet?: boolean;
}

// E4 changed the rhythm on purpose: preparation is now 90/100/120 s, so the
// old "wave 8 before 6 min" pace is physically impossible (8 × 90 s = 12 min)
// and a 5-minute Donjon 2 was tuned for the short prep. These gates follow the
// new design while still catching a dead opening or an idle economy.
const targets: Gate[] = [
  { name: '1er achat ≤ 8 s', value: firstPurchase, ok: firstPurchase >= 0 && firstPurchase <= 8 },
  { name: '1re vague lancée ≤ 25 s', value: firstWave, ok: firstWave >= 0 && firstWave <= 25 },
  // Accroche, blocking: a player who taps "Lancer maintenant" right after the
  // first purchase must see a kill inside 30 s. The spawn ring stays outside
  // the field; the wave-1 scouts charge it (openingPace), which is what makes
  // this reachable without popping an enemy into view.
  { name: '1er kill ≤ 30 s (appui après le 1er achat)', value: firstKill, ok: firstKill >= 0 && firstKill <= 30 },
  // The patient player never taps: prep is clamped to 30 s after the first
  // build, so wave 1 starts at 30 s. The same walk is added to that 30 s — a
  // measured number, not a second run.
  {
    name: '1er kill ≤ 45 s sans appui (vague auto à 30 s)',
    value: firstWave >= 0 && firstKill > firstWave ? 30 + (firstKill - firstWave) : firstKill,
    ok: firstWave >= 0 && firstKill > firstWave && 30 + (firstKill - firstWave) <= 45,
  },
  { name: 'événement positif ≤ 2 s en vague', value: maxPositiveGap, ok: maxPositiveGap <= 2.001 },
  // I3 — blocking now: the brief asks ≤ 25 s over the first ten minutes.
  {
    name: 'achat abordable toujours ≤ 25 s',
    value: maxAffordableGap,
    ok: maxAffordableGap <= 25.001 && firstPurchase >= 0,
  },
  { name: 'pièces à ramasser ≤ 15 s hors vague', value: maxCoinless, ok: maxCoinless <= 15.001 },
  // I2 slowed the walk-in: the 30-kill burst now peaks at 20–22. Tracked as
  // SOFT with a ratchet at 15 so a collapse is still caught.
  { name: 'fauche 30+ en 20 s', value: `${mow} @ ${mowAt.toFixed(0)} s`, ok: mow >= 30, soft: true },
  { name: 'fauche ratchet 15+ en 20 s', value: mow, ok: mow >= 15, ratchet: true },
  { name: 'Donjon 2 avant 7 min', value: donjon2, ok: donjon2 >= 0 && donjon2 <= 420 },
  // Waves *completed*: the 90 s preparation plus I2's longer walk-in puts the
  // fifth completion at ~10–11 min. SOFT, with the ratchet at four.
  { name: 'vague 5 avant 10 min', value: g.save.stats.waves, ok: g.save.stats.waves >= 5, soft: true },
  { name: 'vague 4 avant 10 min', value: g.save.stats.waves, ok: g.save.stats.waves >= 4, ratchet: true },
  { name: 'achats sur 10 min', value: purchases, ok: purchases >= 8 },
];

const fmtT = (v: number): string => (v < 0 ? 'jamais' : `${v.toFixed(1)} s`);

console.log('\n=== DERNIER REMPART · SIM:FLOW (10 min, bot réel) ===\n');
console.log('Timeline');
for (const m of marks.slice(0, 80)) console.log(`  ${m.t.toFixed(1).padStart(6)} s  ${m.kind.padEnd(8)} ${m.text}`);
if (marks.length > 80) console.log(`  … ${marks.length - 80} autres événements`);
console.log('\nVagues');
for (const w of waveSpans) console.log(`  vague ${w.wave}: ${(w.end - w.start).toFixed(1)} s, ${w.kills} tués`);
console.log('\nCartes');
console.log('  ' + (cardsPicked.map((c) => `${c.id}@${c.t.toFixed(0)}s`).join(' · ') || 'aucune'));
console.log('\nCibles');
let failed = 0;
let softMisses = 0;
for (const target of targets) {
  const label = target.ok ? 'PASS' : target.soft ? 'SOFT' : 'FAIL';
  console.log(`  ${label}  ${target.name.padEnd(38)} ${typeof target.value === 'number' ? fmtT(target.value) : target.value}`);
  if (!target.ok && target.soft) softMisses++;
  if (!target.ok && !target.soft) failed++;
}
if (softMisses > 0) {
  console.log(`\n${softMisses} cible(s) de rythme encore hors barre (SOFT) : suivies, non bloquantes.`);
}
console.log(`\nRésultat: ${failed === 0 ? 'TOUT PASSE' : `${failed} cible(s) manquée(s)`}`);
console.log(`Temps simulé: ${t.toFixed(1)} s · niveau héros ${g.save.hero.level} · donjon ${g.save.dungeon} · pièces ${Math.round(g.save.coins)}`);
process.exit(failed === 0 ? 0 : 1);
