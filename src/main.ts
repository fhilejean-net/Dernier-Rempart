import './style.css';
import { Game } from './game/game';
import { updateWorld } from './game/world';
import { Renderer } from './render/renderer';
import { UI } from './ui/ui';
import { clearSave, hasStoredSave, loadSave, persistSave } from './core/save';
import { offlineEarnings, touchDailyQuests } from './game/progress';
import { dailySeed } from './data/balance';
import { setLang, t } from './data/i18n';
import { audio } from './core/audio';
import { installGlobalErrorHandlers, reportRuntimeError } from './core/fatal';
import { shouldPowerSave } from './game/power';
import { createResizeGate } from './render/canvas-size';
import { measurePenumbra, runStabilityProbe } from './render/stability-probe';
import { BUILD_HASH, BUILD_LABEL, BUILD_TIME } from './core/build-info';
import { loadAssets } from './render/three/assets';
import { approachLanes, gateAngles, gateRadius, laneBridge } from './data/lanes';
import { baileyGates, baileyGateClear, baileyWallRadius } from './data/bailey';
import { HERO_HEIGHT } from './data/balance';
import { STYLES, TRACKS } from './audio/manifest';
import { mountTitle, type TitleScreen } from './ui/title';
import { loadFonts } from './ui/fonts';
import type { SeasonId } from './render/environment';

// Install before anything else so startup and loop failures are readable.
installGlobalErrorHandlers();

// A3 — écran titre. `?skiptitle=1` and `navigator.webdriver` keep every
// existing e2e on its old, immediate start; `?title=1` forces the screen in
// the title tests. The title is mounted BEFORE the assets land, so its bar is
// the real loader rather than a decorative animation.
const params = new URLSearchParams(location.search);
const forceTitle = params.get('title') === '1';
const skipTitle = !forceTitle && (params.get('skiptitle') === '1' || navigator.webdriver);
const save = loadSave();
setLang(save.settings.lang);

type StartGame = () => void;
let beginGame: StartGame | null = null;
let title: TitleScreen | null = null;
if (!skipTitle) {
  document.getElementById('boot')?.remove();
  title = mountTitle({
    hasSave: hasStoredSave(),
    onContinue: () => beginGame?.(),
    // A fresh game needs a clean save; a reload with `?skiptitle=1` rebuilds
    // the whole Game instead of half-resetting a live one.
    onNewGame: () => {
      clearSave();
      window.location.href = `${location.pathname}?skiptitle=1`;
    },
    onSettings: () => {
      if (!title) return;
      const panel = title.panel(`<h2>Réglages</h2>
        <p class="muted">Les réglages s’appliquent à la partie qui commence.</p>
        <button type="button" class="btn" data-setting="sound">Son : ${save.settings.sound ? 'activé' : 'coupé'}</button>
        <button type="button" class="btn" data-setting="quality">Qualité : ${save.settings.quality}</button>
        <button type="button" class="btn" data-setting="lang">Langue : ${save.settings.lang === 'fr' ? 'français' : 'English'}</button>`);
      panel.querySelectorAll<HTMLButtonElement>('[data-setting]').forEach((button) => {
        button.addEventListener('click', () => {
          if (button.dataset.setting === 'sound') save.settings.sound = !save.settings.sound;
          if (button.dataset.setting === 'quality') {
            const order = ['auto', 'high', 'medium', 'low'] as const;
            const i = order.indexOf(save.settings.quality);
            save.settings.quality = order[(i + 1) % order.length];
          }
          if (button.dataset.setting === 'lang') {
            save.settings.lang = save.settings.lang === 'fr' ? 'en' : 'fr';
            setLang(save.settings.lang);
          }
          audio.setMuted(!save.settings.sound);
          persistSave(save);
          title?.closePanel();
        });
      });
    },
    onCredits: () => {
      title?.panel(`<h2>Crédits</h2>
        <p><strong>Dernier Rempart</strong> — jeu médiéval de tycoon et de défense de vagues.</p>
        <p>Direction, simulation, rendu et interface : projet Dernier Rempart.</p>
        <p>Modèles 3D : kit KayKit, adapté et recomposé. Textures procédurales et peintes en jeu.</p>
        <p>Musiques et ambiances : pistes libres de droits listées dans <code>docs/AUDIO.md</code>.</p>
        <p>Merci à tous les testeurs de la garde.</p>`);
    },
  });
}

// The real glTF kit and cast load before the first frame: the old code-built
// models are gone, so there is nothing to show until the assets are in memory.
const boot = document.getElementById('boot');
const bootBar = document.getElementById('boot-bar');
const bootText = document.getElementById('boot-text');
try {
  await loadAssets((ratio) => {
    title?.setProgress(ratio);
    if (bootBar) bootBar.style.width = `${Math.round(ratio * 100)}%`;
    if (bootText) bootText.textContent = ratio < 0.35 ? 'Ouverture des coffres…' : ratio < 0.8 ? 'Armement de la garde…' : 'Dressement du camp…';
  });
} catch (error) {
  reportRuntimeError('assets', error);
  if (bootText) bootText.textContent = 'Chargement impossible — recharge la page.';
  throw error;
}
boot?.classList.add('done');
window.setTimeout(() => boot?.remove(), 600);

const canvas = document.getElementById('game') as HTMLCanvasElement;
const app = document.getElementById('app') as HTMLElement;
touchDailyQuests(save, dailySeed());

const ui = new UI(app, save);
const game = new Game(canvas, save, ui);
const renderer = new Renderer(canvas, save.settings.quality !== 'low');
ui.attach(game, renderer);
if (title) {
  // The world exists behind the menu: paused simulation, live orbit camera.
  game.paused = true;
  renderer.titleMode = true;
  title.setProgress(1);
  title.ready();
  beginGame = () => {
    title?.destroy();
    title = null;
    renderer.titleMode = false;
    game.paused = false;
  };
} else {
  beginGame = () => {};
}
// G2 — a tap during the Donjon survey skips it, exactly like the wave launch.
canvas.addEventListener('pointerdown', () => {
  if (renderer.cinematicRunning()) renderer.skipCinematic();
  // The deterministic-capture freeze is a debug mode: the first real input
  // gives the player back idle animation and smooth camera easing.
  renderer.visualFrozen = false;
  document.documentElement.classList.remove('visual-frozen');
});
// G8 — a lost WebGL context must not leave a frozen black screen. The game
// pauses, explains itself, and resumes when the browser hands the context back
// (three re-uploads its textures on the restored event).
const contextLost = document.createElement('div');
contextLost.className = 'context-lost';
contextLost.hidden = true;
contextLost.innerHTML = `<strong>Contexte graphique perdu</strong><span>La partie est en pause. Le navigateur restaure le rendu…</span><button type="button" id="context-reload">Recharger la page</button>`;
app.appendChild(contextLost);
document.getElementById('context-reload')?.addEventListener('click', () => window.location.reload());
let pausedBeforeContextLoss = false;
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  pausedBeforeContextLoss = game.paused;
  game.paused = true;
  contextLost.hidden = false;
});
canvas.addEventListener('webglcontextrestored', () => {
  contextLost.hidden = true;
  // A player who was already in the pause menu stays there; only an active
  // game resumes by itself.
  if (!pausedBeforeContextLoss) game.paused = false;
  renderer.resize(true);
});
// G8 — Battery API, when present: below 20 % and unplugged the renderer drops
// to 72 % of its pixels. A hidden tab counts as power saving too.
let batteryLevel: number | null = null;
let batteryCharging = false;
const applyPower = (): void => renderer.setPowerSave(shouldPowerSave(batteryLevel, batteryCharging, document.hidden));
const batteryApi = (navigator as unknown as { getBattery?: () => Promise<{ level: number; charging: boolean; addEventListener: (name: string, fn: () => void) => void }> }).getBattery;
if (batteryApi) {
  batteryApi.call(navigator).then((battery) => {
    batteryLevel = battery.level;
    batteryCharging = battery.charging;
    applyPower();
    battery.addEventListener('levelchange', () => { batteryLevel = battery.level; applyPower(); });
    battery.addEventListener('chargingchange', () => { batteryCharging = battery.charging; applyPower(); });
  }).catch(() => undefined);
}
document.addEventListener('visibilitychange', applyPower);
// A tap on a plot opens its card; it never spends coins.
game.input.onTap = (clientX, clientY) => {
  const slot = renderer.pickSlot(game, clientX, clientY);
  if (slot) ui.showSlotInfo(slot);
};
// Exposed for the deployed-browser regression test and support diagnostics.
(window as unknown as { __drGame?: Game; __drRenderer?: Renderer; __THREE?: typeof import('three') }).__drGame = game;
(window as unknown as { __drGame?: Game; __drRenderer?: Renderer }).__drRenderer = renderer;
// Map/audit captures need Vector3 for projection; import once, expose here.
import('three').then((three) => {
  (window as unknown as { __THREE?: typeof three }).__THREE = three;
});
// The generated road network, for the annotated map capture.
(game as unknown as { __lanesForMap?: () => unknown }).__lanesForMap = () => approachLanes(game.worldSize, game.keepX, game.keepY, game.save.dungeon);
// F1c — gatehouses and the bridge, in world coordinates, for the proof shots.
(window as unknown as { __drPlaces?: () => unknown }).__drPlaces = () => {
  const lanes = approachLanes(game.worldSize, game.keepX, game.keepY, game.save.dungeon);
  const gate = gateRadius(game.worldSize, game.save.dungeon);
  const gates = gateAngles(lanes).map((angle) => ({
    angle,
    x: game.keepX + Math.cos(angle) * gate,
    y: game.keepY + Math.sin(angle) * gate,
  }));
  const bridgeLane = lanes.find((lane) => laneBridge(lane));
  const bridge = bridgeLane ? laneBridge(bridgeLane) : null;
  return { gates, bridge: bridge ? { x: bridge.x, y: bridge.y } : null };
};
// A1 — every doorway the player can walk through, with a point just inside
// and just outside it. The keyboard e2e walks out and back through each one
// at three viewports; the unit test measures the same geometry.
(window as unknown as { __drDoors?: () => unknown }).__drDoors = () => {
  // Every way out of the bailey: the three attack gates first, then one
  // postern facing the training ground and one facing the arena.
  const gates = baileyGates({ worldSize: game.worldSize, keepX: game.keepX, keepY: game.keepY, dungeon: game.save.dungeon });
  const towardKeep = (zone: { x: number; y: number }, distance: number) => {
    const angle = Math.atan2(game.keepX - zone.x, game.keepY - zone.y);
    return { x: zone.x + Math.sin(angle) * distance, y: zone.y + Math.cos(angle) * distance, angle };
  };
  const training = game.zones.training;
  const pit = game.zones.pit;
  return {
    bailey: gates.map((angle, i) => {
      const wall = baileyWallRadius(angle, game.worldSize, game.save.dungeon);
      return {
        angle,
        wall,
        clear: baileyGateClear(i),
        inside: { x: game.keepX + Math.cos(angle) * (wall - 56), y: game.keepY + Math.sin(angle) * (wall - 56) },
        outside: { x: game.keepX + Math.cos(angle) * (wall + 56), y: game.keepY + Math.sin(angle) * (wall + 56) },
      };
    }),
    training: {
      gate: towardKeep(training, 2.82 * HERO_HEIGHT),
      inside: towardKeep(training, training.radius * 0.55),
      outside: towardKeep(training, training.radius + 60),
    },
    pit: {
      gate: towardKeep(pit, pit.ry),
      inside: towardKeep(pit, pit.ry * 0.55),
      outside: towardKeep(pit, pit.ry + 60),
    },
  };
};
// A1 — the e2e places the king at a doorway without playing the walk there.
(window as unknown as { __drHeroAt?: (x: number, y: number) => void }).__drHeroAt = (x: number, y: number) => {
  game.paused = false;
  game.downTimer = 0;
  game.hero.x = x;
  game.hero.y = y;
  game.hero.vx = 0;
  game.hero.vy = 0;
  game.hero.hp = game.hero.maxHp;
  game.gateBlocked = 0;
};
// C2: the damage gallery and a live plot, read by tests/e2e/damage.spec.ts.
(window as unknown as { __drDamage?: (slotId?: string) => unknown }).__drDamage = (slotId?: string) => renderer.damageInfo(slotId);
(window as unknown as { __drSync?: () => void }).__drSync = () => renderer.forceSync(game);
// The perf budget test reads real renderer.info counters through this.
(window as unknown as { __drStats?: () => ReturnType<Renderer['stats']>; __drMeasure?: () => ReturnType<Renderer['stats']> }).__drStats = () => renderer.stats();
// G1 — the e2e gate places the hero and twenty fighters behind the Donjon.
(window as unknown as { __drVisibilityAudit?: () => ReturnType<Renderer['visibilityAudit']> }).__drVisibilityAudit = () => renderer.visibilityAudit();
(window as unknown as { __drVisibilityScene?: () => { enemies: number; hero: [number, number] } }).__drVisibilityScene = () => {
  game.paused = true;
  game.enemies.length = 0;
  // The hero stands just north of the keep, behind the Donjon from the game
  // camera; the twenty fighters stand south of it, in plain view. So the gate
  // checks one genuinely occluded hero plus twenty readable targets.
  game.hero.x = game.keepX;
  game.hero.y = game.keepY - 90;
  for (let i = 0; i < 20; i++) {
    game.spawnEnemy('bandit', 0, false);
    const enemy = game.enemies[game.enemies.length - 1];
    if (enemy) {
      enemy.x = game.keepX + ((i % 5) - 2) * 34;
      enemy.y = game.keepY - 30 + Math.floor(i / 5) * 28;
      enemy.spawnT = 0;
      enemy.lane = -1;
    }
  }
  renderer.forceSync(game);
  return { enemies: game.enemies.length, hero: [game.hero.x, game.hero.y] };
};
(window as unknown as { __drPowerSave?: () => boolean }).__drPowerSave = () => renderer.powerSave;
// F2.1 — how many mechanical nodes the built world actually kept, and where
// the first one points; the e2e asserts the wheel turns between two frames.
(window as unknown as { __drMachines?: () => { count: number; angle: number } }).__drMachines = () => renderer.machineState();
(window as unknown as { __drMeasure?: () => ReturnType<Renderer['stats']> }).__drMeasure = () => renderer.measure();
(window as unknown as { __drHero?: () => ReturnType<Renderer['heroMetrics']> }).__drHero = () => renderer.heroMetrics();
(window as unknown as { __drHeroSheet?: (armorOnly?: boolean) => string }).__drHeroSheet = (armorOnly?: boolean) => renderer.heroSheet(armorOnly);
(window as unknown as { __drMusic?: () => unknown }).__drMusic = () => audio.musicStatus();
// Seasons and hours: `__drEnv('winter', 22)` freezes the environment for a
// capture or a check; `__drEnv(null, null)` returns to the live clock.
(window as unknown as { __drEnv?: (season?: SeasonId | null, hour?: number | null) => ReturnType<Renderer['environmentState']> }).__drEnv = (season = null, hour = null) => {
  renderer.setEnvOverride(season, hour);
  return renderer.environmentState();
};
// D2: every category in the live scene, measured in hero heights, and the
// occlusion fade state. `npm run check:scale` drives these in a real browser.
(window as unknown as { __sceneAudit?: () => ReturnType<Renderer['sceneAudit']> }).__sceneAudit = () => renderer.sceneAudit();
(window as unknown as { __drOccluders?: () => ReturnType<Renderer['occluders']> }).__drOccluders = () => renderer.occluders();
(window as unknown as { __modelAudit?: () => ReturnType<Renderer['modelAudit']> }).__modelAudit = () => renderer.modelAudit();
(window as unknown as { __scaleOverlay?: () => ReturnType<Renderer['scaleOverlay']> }).__scaleOverlay = () => renderer.scaleOverlay();
// F0.3/F1 — deterministic states for the screenshot baselines and the proof
// captures. Everything is fixed (positions, levels, enemies) and the world is
// paused, so two runs of the same build render the same frame.
(window as unknown as { __drVisual?: (name: string) => unknown }).__drVisual = (name: string) => {
  // F0.3 — a baseline must not depend on where an idle or CSS animation was
  // when the screenshot fired. Freeze both for these deterministic states.
  document.documentElement.classList.add('visual-frozen');
  renderer.visualFrozen = true;
  const clear = (): void => {
    ui.closeModal();
    game.paused = false;
    game.resumeIn = 0;
    game.phase = 'prep';
    game.enemies.length = 0;
    game.coins.length = 0;
    game.particles.length = 0;
    game.texts.length = 0;
    game.spawnQueue = [];
    game.spawnIndex = 0;
    game.plan.total = 0;
    game.spawnedTotal = 0;
    game.killedTotal = 0;
    game.bossEnemy = null;
    game.save.buildings = {};
    game.slots.forEach((slot) => {
      slot.building = null;
      slot.task = null;
      slot.dwell = 0;
    });
    game.save.tutorial = 5;
    game.tutorialStep = 5;
    game.zones.training.active = false;
    game.zones.training.station = 0;
    game.zones.training.stationTime = 0;
    game.zones.training.laps = 0;
    game.zones.training.streak = 0;
    game.zones.training.fatigue = 0;
    game.zones.pit.active = false;
    game.zones.pit.countdown = 0;
    game.zones.pit.ferveur = 0;
    game.zones.pit.trapArmed = 0;
    game.zones.pit.trapCooldown = 0;
    game.zones.pit.trapFlash = 0;
    game.zones.pit.trial = 'melee';
    game.reducedFx = true;
    game.save.settings.reducedFx = true;
  };
  const village = (dungeon: number, tier = 3): void => {
    game.save.dungeon = dungeon;
    game.save.coins = 1e9;
    game.initSlots();
    for (const slot of game.slots) {
      // The rampart yard is not a normal plot: it upgrades the city wall, it
      // never holds a kit building.
      if (slot.guard || slot.rampart || slot.unlock > dungeon) continue;
      const state = {
        type: slot.kind === 'free' ? 'farm' : slot.kind,
        tier,
        branch: 0,
        hp: 100,
        maxHp: 100,
        cooldown: 0,
        prodTimer: 0,
        flash: 0,
        soldiers: 0,
        soldierHp: 0,
        soldierMaxHp: 0,
        buffTimer: 0,
      } as NonNullable<typeof slot.building>;
      slot.building = state;
      game.save.buildings[slot.id] = state;
    }
    game.refreshAll();
    renderer.forceSync(game);
  };
  const face = (x: number, y: number): void => {
    game.hero.x = x;
    game.hero.y = y;
    game.hero.moving = false;
    game.hero.hp = game.hero.maxHp;
    renderer.camX = x;
    renderer.camY = y;
  };
  const fixedEnemies = (count: number): void => {
    game.phase = 'wave';
    game.enemies.length = 0;
    game.plan.total = count;
    game.spawnedTotal = count;
    game.spawnIndex = count;
    for (let i = 0; i < count; i++) {
      game.spawnEnemy(i % 9 === 0 ? 'loup' : 'bandit', i % 4, i % 11 === 0);
      const e = game.enemies[game.enemies.length - 1];
      const a = (i / count) * Math.PI * 2;
      const r = 120 + (i % 5) * 34;
      e.x = game.keepX + Math.cos(a) * r;
      e.y = game.keepY + Math.sin(a) * r;
      e.facing = a + Math.PI;
      e.anim = i * 0.37;
      // Posed scene: a real spawn would still be a 0.05-scale mist ghost.
      e.spawnT = 0;
      e.hp = e.maxHp * (i % 4 === 0 ? 0.55 : 1);
    }
    face(game.keepX, game.keepY + 150);
  };

  clear();
  switch (name) {
    case 'start':
      game.save.dungeon = 1;
      game.save.coins = 75;
      game.wave = 1;
      game.firstBuildDone = false;
      game.initSlots();
      face(game.keepX, game.gateSpawnY());
      break;
    case 'village5':
      village(5);
      face(game.keepX, game.keepY + 160);
      break;
    case 'wave40':
      village(5);
      fixedEnemies(40);
      break;
    case 'pit': {
      village(5);
      const p = game.zones.pit;
      p.level = 3;
      p.active = true;
      p.round = 2;
      p.roundTime = 40;
      p.streak = 2;
      p.ferveur = 64;
      p.ovations = 1;
      p.trial = 'melee';
      p.activeTrap = 1;
      p.trapArmed = 0.55;
      p.trapCooldown = 0;
      game.phase = 'prep';
      game.prepLeft = 7;
      face(p.x, p.y);
      for (let i = 0; i < 5; i++) {
        game.spawnEnemy(i % 3 === 0 ? 'pillard' : 'bandit', 0, false);
        const e = game.enemies[game.enemies.length - 1];
        const a = (i / 5) * Math.PI * 2;
        e.pit = true;
        e.x = p.x + Math.cos(a) * 62;
        e.y = p.y + Math.sin(a) * 48;
        e.facing = a + Math.PI;
        e.anim = i * 0.5;
        e.spawnT = 0;
      }
      break;
    }
    case 'training': {
      village(5);
      // The visual state must show the yard: training unlocks at wave 2.
      game.save.maxWave = Math.max(5, game.save.maxWave);
      game.refreshAll();
      const t = game.zones.training;
      t.level = 3;
      t.active = true;
      t.time = 6.5;
      t.station = 1;
      t.stationTime = 1.4;
      t.laps = 2;
      t.streak = 1;
      t.fatigue = 44;
      t.exercise = 2;
      face(t.x, t.y);
      break;
    }
    case 'pause':
      village(5);
      face(game.keepX, game.keepY + 160);
      ui.showPause();
      break;
    default:
      break;
  }
  game.refreshAll();
  renderer.forceSync(game);
  game.paused = true;
  return { state: name, wave: game.wave, dungeon: game.save.dungeon, enemies: game.enemies.length };
};

// Drives the states `npm run check:scale` audits: donjon 1/5/10, full village,
// and a wave with 60 enemies already on the field.
(window as unknown as { __drScenario?: (name: string) => string }).__drScenario = (name: string) => {
  if (name === 'donjon1' || name === 'donjon5' || name === 'donjon10') {
    game.save.dungeon = name === 'donjon1' ? 1 : name === 'donjon5' ? 5 : 10;
    game.save.coins = 1e12;
    game.refreshAll();
    return name;
  }
  if (name === 'wave60') {
    game.enemies.length = 0;
    for (let i = 0; i < 60; i++) {
      game.spawnEnemy(i % 7 === 0 ? 'loup' : 'bandit', i % 4, false);
      const enemy = game.enemies[game.enemies.length - 1];
      if (enemy) enemy.spawnT = 0;
    }
    game.phase = 'wave';
    return name;
  }
  return 'default';
};
audio.setMuted(!save.settings.sound);

// Offline production, capped at 8 h. Credited once on load.
const offline = offlineEarnings(save, Date.now());
save.lastSeen = Date.now();
if (offline.coins > 0) {
  save.coins += offline.coins;
  save.stats.coinsEarned += offline.coins;
  ui.showOffline(offline.seconds, offline.coins);
}
persistSave(save);

// The build identity is always reachable for diagnostics and the deployed
// smoke test; it is only *shown* in the debug overlay and the settings.
(window as unknown as { __drVersion?: { hash: string; time: string } }).__drVersion = {
  hash: BUILD_HASH,
  time: BUILD_TIME,
};
// `?debug=village`: the whole village at once, built before the first frame so
// the perf budget test measures it deterministically.
if (new URLSearchParams(location.search).get('debug') === 'village') {
  game.save.coins = 1e12;
  game.save.dungeon = 10;
  for (const slot of game.slots) {
    if (slot.kind === 'free') continue;
    const state = {
      type: slot.kind,
      tier: 3,
      branch: 0,
      hp: 100,
      maxHp: 100,
      cooldown: 0,
      prodTimer: 0,
      flash: 0,
      soldiers: 0,
      soldierHp: 0,
      soldierMaxHp: 0,
      buffTimer: 0,
    } as NonNullable<typeof slot.building>;
    slot.building = state;
    game.save.buildings[slot.id] = state;
  }
  game.refreshAll();
  // Put the hero at the keep's gate, not 360 units off-axis: the default
  // camera follows the hero, and the scale captures must actually frame the
  // Donjon the audit is measuring.
  game.hero.x = game.keepX - 120;
  game.hero.y = game.keepY + 96;
}

// `?debug=audio`: every candidate track with a player, its licence and the
// measurements from scripts/audio-tools.py, so the soundtrack can be chosen by
// ear. The style buttons change the in-game playlist immediately.
if (new URLSearchParams(location.search).get('debug') === 'audio') {
  const panel = document.createElement('div');
  panel.id = 'audio-debug';
  panel.style.cssText =
    'position:fixed;inset:0;z-index:9999;overflow:auto;background:#14110d;color:#efe3c8;font:14px/1.45 system-ui,sans-serif;padding:24px 28px 64px';
  const groups: { slot: string; title: string }[] = [
    { slot: 'prep', title: 'Préparation (chaleureux, 70-100 BPM)' },
    { slot: 'wave', title: 'Vague (tension, percussions)' },
    { slot: 'boss', title: 'Boss (épique)' },
    { slot: 'ambience', title: 'Ambiances (jour / nuit)' },
    { slot: 'stinger', title: 'Stinger (fin de vague, montée)' },
  ];
  const base = import.meta.env.BASE_URL;
  panel.innerHTML = `<h1 style="margin:0 0 4px;font-size:22px">Bande-son — écoute et choisis</h1>
    <p style="margin:0 0 14px;color:#b9ab8d">Pistes enregistrées, libres de droits. Le choix « Style de musique » des Réglages décide de la playlist en jeu ; chaque bouton ci-dessous l'applique tout de suite.</p>
    <div id="audio-styles" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px"></div>
    ${groups
      .map((group) => {
        const rows = TRACKS.filter((track) => track.slot === group.slot)
          .map(
            (track) => `<div style="border:1px solid #3b3327;border-radius:8px;padding:10px 12px;margin:8px 0;background:#1b1712">
              <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap">
                <strong>${track.title}</strong>
                <span style="color:#b9ab8d">${track.author} · ${track.licence} · ${track.duration.toFixed(1)} s${track.bpm ? ` · ~${track.bpm} BPM` : ''}</span>
              </div>
              ${track.note ? `<div style="color:#c9a86a;font-size:12px;margin:2px 0 4px">${track.note}</div>` : ''}
              <audio controls preload="none" style="width:100%;margin-top:6px" src="${base}audio/music/${track.file}"></audio>
              <div style="font-size:11px;color:#8d816b;margin-top:4px">${track.licenceUrl} · <a style="color:#d9b36a" href="${track.source}" target="_blank" rel="noreferrer">source</a></div>
            </div>`,
          )
          .join('');
        return `<h2 style="font-size:15px;margin:18px 0 4px;color:#d9b36a">${group.title}</h2>${rows}`;
      })
      .join('')}
    <p style="color:#8d816b;font-size:12px;margin-top:22px">Analyse : durée, RMS, silence, BPM (autocorrélation d'attaques) et couture de boucle — voir docs/AUDIO.md. Aucun fichier n'est chargé avant que tu appuies sur play.</p>`;
  document.body.appendChild(panel);
  const styles = panel.querySelector('#audio-styles') as HTMLElement;
  for (const style of STYLES) {
    const button = document.createElement('button');
    button.textContent = `${style.label} — ${style.description}`;
    button.style.cssText =
      'padding:8px 12px;border-radius:8px;border:1px solid #5a4a33;background:#241d15;color:#efe3c8;cursor:pointer';
    const paint = () => {
      const on = game.save.settings.musicStyle === style.id;
      button.style.borderColor = on ? '#d9b36a' : '#5a4a33';
      button.style.background = on ? '#3a2d1c' : '#241d15';
    };
    button.onclick = () => {
      game.save.settings.musicStyle = style.id;
      audio.setMusicStyle(style.id);
      styles.querySelectorAll('button').forEach((node) => {
        (node as HTMLButtonElement).style.borderColor = '#5a4a33';
        (node as HTMLButtonElement).style.background = '#241d15';
      });
      paint();
    };
    paint();
    styles.appendChild(button);
  }
}

// B2 — the three shipped faces, their real load status, and one function the
// CI can call from a real Chromium. `document.fonts.ready` alone is not
// enough: a face that failed to parse is "resolved" but never `loaded`.
const FONT_FACES = [
  { label: 'Cinzel 400', family: 'Cinzel', weight: '400' },
  { label: 'Noto Sans 400', family: 'Noto Sans', weight: '400' },
  { label: 'Noto Sans 700', family: 'Noto Sans', weight: '700' },
] as const;
type FontStatus = { label: string; family: string; status: string; loaded: boolean };
function fontStatuses(): FontStatus[] {
  return FONT_FACES.map((face) => {
    // A range declaration (`400 900`) reports that whole string as its weight,
    // so compare the first number: Cinzel is one variable face, Noto Sans two
    // static faces at 400 and 700.
    const entries = [...document.fonts].filter(
      (font) => font.family.replace(/["']/g, '') === face.family && Math.round(Number.parseFloat(String(font.weight))) === Number(face.weight),
    );
    const status = entries.length ? entries.map((font) => font.status).join('+') : 'missing';
    return {
      label: face.label,
      family: face.family,
      status,
      loaded: entries.length > 0 && entries.every((font) => font.status === 'loaded'),
    };
  });
}
(window as unknown as { __drFonts?: () => FontStatus[] }).__drFonts = fontStatuses;
function publishFontStatus(): void {
  const statuses = fontStatuses();
  document.documentElement.dataset.fontsLoaded = String(statuses.every((font) => font.loaded));
  const box = document.getElementById('debug-fonts');
  if (box) {
    box.textContent = statuses.map((font) => `${font.label} : ${font.status}`).join(' · ');
    box.dataset.status = statuses.map((font) => (font.loaded ? 'loaded' : font.status)).join(',');
  }
  const summary = statuses.map((font) => `${font.label} ${font.status}`).join(' · ');
  (window as unknown as { __drFontsSummary?: string }).__drFontsSummary = summary;
}
void loadFonts()
  .then(() => document.fonts.ready)
  .then(() => publishFontStatus());

if (game.debug) {
  const fps = document.createElement('div');
  fps.id = 'debug-fps';
  fps.className = 'debug-fps';

  // B2 — visible font status in `?debug=1`.
  const fonts = document.createElement('div');
  fonts.id = 'debug-fonts';
  fonts.className = 'debug-fonts';
  fonts.textContent = 'Polices : chargement…';
  document.body.appendChild(fonts);
  publishFontStatus();
  document.body.appendChild(fps);
  const version = document.createElement('div');
  version.id = 'debug-version';
  version.className = 'debug-version';
  version.textContent = `v1.0.0 · ${BUILD_LABEL}`;
  document.body.appendChild(version);
}

// I1a — a burst of resize events (iOS toolbar, rotate, pinch) is coalesced
// into one resize 160 ms after the last event, and the renderer itself
// ignores requests that would allocate the same device-pixel buffer. Ten
// events at the same size therefore reallocate exactly zero times.
const resizeGate = createResizeGate(() => {
  renderer.resize();
  ui.syncHud(true);
}, 160);
const onResize = (): void => resizeGate.request();
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', onResize);
window.visualViewport?.addEventListener('resize', onResize);
window.visualViewport?.addEventListener('scroll', onResize);
(window as unknown as { __drResizeAudit?: () => ReturnType<Renderer['resizeAudit']> }).__drResizeAudit = () => renderer.resizeAudit();
// I1a/I1d — stability and shadow-penumbra measurements, run in the page so the
// back buffer is read in the same task as the draw that filled it.
(window as unknown as { __drStabilityProbe?: (options?: Parameters<typeof runStabilityProbe>[2]) => ReturnType<typeof runStabilityProbe> }).__drStabilityProbe = (options) =>
  runStabilityProbe(renderer, game, options);
(window as unknown as { __drPenumbra?: (radiusPx?: number) => ReturnType<typeof measurePenumbra> }).__drPenumbra = (radiusPx) =>
  measurePenumbra(renderer, game, radiusPx);
// I1 — pin the quality preset so the e2e measurements do not race the
// automatic FPS sampler (which legitimately resizes the buffer).
(window as unknown as { __drPinQuality?: (preset: 'high' | 'medium' | 'low') => void }).__drPinQuality = (preset) => {
  game.save.settings.quality = preset;
  game.applySettings();
};
// I1 — the shadow target the renderer is about to use.
(window as unknown as { __drShadowState?: () => { x: number; z: number; lx: number; ly: number; half: number; texel: number } }).__drShadowState = () => renderer.shadowState();
// I1 — move the camera by sub-texel steps and report the shadow target it
// picks: a snapped target stays put, a target that follows the camera moves
// at every step and makes every shadow edge shimmer.
(window as unknown as { __drShadowQuantisation?: (steps?: number, stepUnits?: number) => { states: { x: number; z: number; lx: number; ly: number; texel: number; onGrid: boolean }[]; distinct: number; onGrid: number } }).__drShadowQuantisation = (steps = 12, stepUnits = 0.5) => {
  const x0 = game.hero.x;
  const states: { x: number; z: number; lx: number; ly: number; texel: number; onGrid: boolean }[] = [];
  for (let i = 0; i < steps; i++) {
    game.hero.x = x0 + i * stepUnits;
    renderer.draw(game, 0);
    const state = renderer.shadowState();
    const onGrid = Math.abs(state.lx / state.texel - Math.round(state.lx / state.texel)) < 0.01 && Math.abs(state.ly / state.texel - Math.round(state.ly / state.texel)) < 0.01;
    states.push({ x: Math.round(state.x * 1000) / 1000, z: Math.round(state.z * 1000) / 1000, lx: Math.round(state.lx * 1000) / 1000, ly: Math.round(state.ly * 1000) / 1000, texel: Math.round(state.texel * 10000) / 10000, onGrid });
  }
  game.hero.x = x0;
  renderer.draw(game, 0);
  return { states, distinct: new Set(states.map((s) => `${s.lx}|${s.ly}`)).size, onGrid: states.filter((s) => s.onGrid).length };
};
// I2 — one real enemy per road, created exactly like a wave does, with its
// world and screen position. The proof capture annotates them.
(window as unknown as { __drSpawnProof?: () => { x: number; y: number; screenX: number; screenY: number; inside: boolean }[] }).__drSpawnProof = () => {
  document.documentElement.classList.add('visual-frozen');
  renderer.visualFrozen = true;
  game.paused = true;
  game.enemies.length = 0;
  game.phase = 'wave';
  game.plan.total = 4;
  game.spawnedTotal = 4;
  game.spawnIndex = 4;
  for (let lane = 0; lane < 4; lane++) {
    game.spawnEnemy('bandit', lane, false);
    const enemy = game.enemies[game.enemies.length - 1];
    if (enemy) enemy.spawnT = 0;
  }
  // The spawn point alone is not the truth: one simulation step runs the
  // clamp, crowd separation and lane steering, i.e. exactly what the player
  // sees one frame after a wave spawns. I2's first capture reported the raw
  // spawn and missed that the village clamp was dragging every body back to
  // the map's corner; this hook no longer can.
  updateWorld(game, 1 / 60);
  renderer.forceSync(game);
  return game.enemies.map((enemy) => {
    const screen = renderer.projectPoint(enemy.x, 0, enemy.y);
    const inside = Math.abs((screen.x / screen.width) * 2 - 1) <= 1 && Math.abs((screen.y / screen.height) * 2 - 1) <= 1;
    return { x: enemy.x, y: enemy.y, screenX: screen.x, screenY: screen.height - screen.y, inside };
  });
};
// I2 — the ground footprint of the current frustum, for the annotated proof.
(window as unknown as { __drFrameFootprint?: () => { points: { x: number; y: number }[]; cam: { x: number; y: number } } }).__drFrameFootprint = () => ({
  points: renderer.visibleGroundFootprint(),
  cam: { x: game.hero.x, y: game.hero.y },
});

document.addEventListener('contextmenu', (e) => {
  if ((e.target as HTMLElement).closest('#app')) e.preventDefault();
});
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

let hiddenPause = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (!game.paused) {
      hiddenPause = true;
      game.paused = true;
    }
    audio.suspend();
    persistSave(save);
  } else {
    audio.resume();
    if (hiddenPause && ui.modalKind === 'none') {
      game.paused = false;
      hiddenPause = false;
    }
  }
});

// Service worker updates are surfaced instead of silently keeping an old build.
function setupServiceWorkerUpdates(): void {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  const banner = document.getElementById('update-banner');
  const text = document.getElementById('update-text');
  const reload = document.getElementById('btn-update');
  const later = document.getElementById('btn-update-later');
  if (text) text.textContent = t('update.available');
  if (reload) reload.textContent = t('update.reload');
  if (later) later.setAttribute('aria-label', t('update.later'));
  let dismissed = false;
  const show = () => {
    if (!banner || dismissed) return;
    banner.hidden = false;
  };
  later?.addEventListener('click', () => {
    dismissed = true;
    if (banner) banner.hidden = true;
  });
  reload?.addEventListener('click', () => {
    void navigator.serviceWorker.getRegistration().then((registration) => {
      registration?.waiting?.postMessage('SKIP_WAITING');
      window.setTimeout(() => location.reload(), 200);
    });
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => show());
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((registration) => {
        if (registration.waiting) show();
        const watch = (worker: ServiceWorker | null) => {
          if (!worker) return;
          const observer = () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) show();
          };
          worker.addEventListener('statechange', observer);
          observer();
        };
        watch(registration.installing);
        registration.addEventListener('updatefound', () => watch(registration.installing));
        const check = () => registration.update().catch(() => undefined);
        window.addEventListener('online', check);
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) check();
        });
        window.setInterval(check, 5 * 60 * 1000);
      })
      .catch((error) => reportRuntimeError('service worker', error));
  });
}

setupServiceWorkerUpdates();

let last = performance.now();
let fpsFrames = 0;
let fpsElapsed = 0;
let lastSave = performance.now();
// The simulation advances in slices of at most 50 ms (the game clamps at that
// value anyway) and catches up with real time instead of losing it: a device
// rendering at 10 fps used to run the whole game in slow motion, which also
// made low-end phones and the software-rendered CI browser feel broken.
const MAX_STEP = 0.05;
const MAX_STEPS = 24; // at most 1.2 s of simulation in a single frame
// Collision and input e2e do not need pixels, and the software renderer in CI
// can drop to 1 fps. `?norender=1` keeps the real clock and the real keys but
// skips the draw call, so a doorway walk is not a frame-rate test.
const SKIP_RENDER = new URLSearchParams(location.search).has('norender');
let accumulator = 0;

/**
 * I4 — the three-second resume countdown, visible. `resumeIn` used to gate the
 * simulation with only a toast, so the player saw the world start again
 * without understanding why it had waited. The number lives in the DOM, not
 * in the canvas: it stays crisp at any DPR and costs no draw call.
 */
let resumeCountEl: HTMLElement | null = null;
function syncResumeCountdown(): void {
  const counting = game.resumeIn > 0 && !game.paused;
  if (!counting) {
    if (resumeCountEl) resumeCountEl.style.display = 'none';
    return;
  }
  if (!resumeCountEl) {
    resumeCountEl = document.createElement('div');
    resumeCountEl.className = 'resume-count';
    resumeCountEl.setAttribute('aria-live', 'polite');
    resumeCountEl.setAttribute('aria-label', 'reprise');
    document.getElementById('app')?.appendChild(resumeCountEl);
  }
  resumeCountEl.style.display = 'grid';
  const n = String(Math.max(1, Math.ceil(game.resumeIn)));
  if (resumeCountEl.textContent !== n) resumeCountEl.textContent = n;
}

function frame(now: number): void {
  // Schedule first: one bad frame must never stop the animation loop.
  requestAnimationFrame(frame);
  let dt = 0;
  try {
    dt = Math.min(1.2, Math.max(0, (now - last) / 1000));
    last = now;
    if (!game.paused && game.resumeIn > 0) {
      // Wall-clock resume countdown: three real seconds, whatever the frame
      // rate, and no simulation step at all while it runs. Counting it in the
      // fixed steps below made a slow device burn 1.2 s of it per frame.
      game.resumeIn = Math.max(0, game.resumeIn - dt);
      accumulator = 0;
    } else if (!game.paused) {
      // I2 — the horde's off-screen speed depends on how far the current
      // camera really sees; the renderer knows the viewport and the zoom.
      game.visibleRadius = renderer.visibleRadiusNow();
      accumulator += dt;
      let steps = 0;
      while (accumulator > 1e-5 && steps < MAX_STEPS) {
        const step = Math.min(MAX_STEP, accumulator);
        try {
          game.update(step);
        } catch (error) {
          reportRuntimeError('simulation', error);
          accumulator = 0;
          break;
        }
        accumulator -= step;
        steps += 1;
      }
      // Whatever a 1.2 s frame could not simulate is dropped rather than
      // replayed later: a tab coming back from the background must not
      // fast-forward minutes of gameplay at once.
      if (accumulator > 0) accumulator = 0;
    }
    try {
      if (!SKIP_RENDER) renderer.draw(game, Math.min(0.1, dt));
    } catch (error) {
      reportRuntimeError('rendu', error);
    }
    try {
      ui.tick(dt);
    } catch (error) {
      reportRuntimeError('interface', error);
    }
    syncResumeCountdown();
    try {
      audio.setNight(renderer.environmentNight());
      audio.update(dt);
    } catch (error) {
      reportRuntimeError('audio', error);
    }
    fpsFrames += 1;
    fpsElapsed += dt;
    if (fpsElapsed >= 0.5) {
      const fps = fpsFrames / fpsElapsed;
      game.fps = fps;
      fpsFrames = 0;
      fpsElapsed = 0;
      if (game.debug) {
        const el = document.getElementById('debug-fps');
        if (el) {
          const s = renderer.measure();
          el.textContent = `${fps.toFixed(0)} FPS · ${s.calls} appels · ${Math.round(s.triangles / 1000)}k tris · ${s.textures} tex · ${game.enemies.length} ennemis · vague ${game.wave} · ${game.phase}`;
        }
      }
      if (game.save.settings.quality === 'auto') game.applySettings();
    }
    if (now - lastSave > 8000) {
      lastSave = now;
      try {
        persistSave(save);
      } catch (error) {
        reportRuntimeError('sauvegarde', error);
      }
    }
  } catch (error) {
    reportRuntimeError('boucle', error);
  }
}

requestAnimationFrame((t) => {
  last = t;
  frame(t);
});

// Exposed for debugging and the live smoke tests.
(window as unknown as { dernierRempart: { game: Game; renderer: Renderer; ui: UI } }).dernierRempart = {
  game,
  renderer,
  ui,
};
