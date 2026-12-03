import './style.css';
import { Game } from './game/game';
import { Renderer } from './render/renderer';
import { UI } from './ui/ui';
import { loadSave, persistSave } from './core/save';
import { offlineEarnings, touchDailyQuests } from './game/progress';
import { dailySeed } from './data/balance';
import { setLang, t } from './data/i18n';
import { audio } from './core/audio';
import { installGlobalErrorHandlers, reportRuntimeError } from './core/fatal';
import { BUILD_HASH, BUILD_LABEL, BUILD_TIME } from './core/build-info';
import { loadAssets } from './render/three/assets';
import { approachLanes } from './data/lanes';
import { STYLES, TRACKS } from './audio/manifest';

// Install before anything else so startup and loop failures are readable.
installGlobalErrorHandlers();

// The real glTF kit and cast load before the first frame: the old code-built
// models are gone, so there is nothing to show until the assets are in memory.
const boot = document.getElementById('boot');
const bootBar = document.getElementById('boot-bar');
const bootText = document.getElementById('boot-text');
try {
  await loadAssets((ratio) => {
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
const save = loadSave();
setLang(save.settings.lang);
touchDailyQuests(save, dailySeed());

const ui = new UI(app, save);
const game = new Game(canvas, save, ui);
const renderer = new Renderer(canvas, save.settings.quality !== 'low');
ui.attach(game, renderer);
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
// C2: the damage gallery and a live plot, read by tests/e2e/damage.spec.ts.
(window as unknown as { __drDamage?: (slotId?: string) => unknown }).__drDamage = (slotId?: string) => renderer.damageInfo(slotId);
(window as unknown as { __drSync?: () => void }).__drSync = () => renderer.forceSync(game);
// The perf budget test reads real renderer.info counters through this.
(window as unknown as { __drStats?: () => ReturnType<Renderer['stats']>; __drMeasure?: () => ReturnType<Renderer['stats']> }).__drStats = () => renderer.stats();
(window as unknown as { __drMeasure?: () => ReturnType<Renderer['stats']> }).__drMeasure = () => renderer.measure();
(window as unknown as { __drHero?: () => ReturnType<Renderer['heroMetrics']> }).__drHero = () => renderer.heroMetrics();
(window as unknown as { __drHeroSheet?: (armorOnly?: boolean) => string }).__drHeroSheet = (armorOnly?: boolean) => renderer.heroSheet(armorOnly);
(window as unknown as { __drMusic?: () => unknown }).__drMusic = () => audio.musicStatus();
// D2: every category in the live scene, measured in hero heights, and the
// occlusion fade state. `npm run check:scale` drives these in a real browser.
(window as unknown as { __sceneAudit?: () => ReturnType<Renderer['sceneAudit']> }).__sceneAudit = () => renderer.sceneAudit();
(window as unknown as { __drOccluders?: () => ReturnType<Renderer['occluders']> }).__drOccluders = () => renderer.occluders();
(window as unknown as { __modelAudit?: () => ReturnType<Renderer['modelAudit']> }).__modelAudit = () => renderer.modelAudit();
(window as unknown as { __scaleOverlay?: () => ReturnType<Renderer['scaleOverlay']> }).__scaleOverlay = () => renderer.scaleOverlay();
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
    for (let i = 0; i < 60; i++) game.spawnEnemy(i % 7 === 0 ? 'loup' : 'bandit', i % 4, false);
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

if (game.debug) {
  const fps = document.createElement('div');
  fps.id = 'debug-fps';
  fps.className = 'debug-fps';
  document.body.appendChild(fps);
  const version = document.createElement('div');
  version.id = 'debug-version';
  version.className = 'debug-version';
  version.textContent = `v1.0.0 · ${BUILD_LABEL}`;
  document.body.appendChild(version);
}

const onResize = () => {
  renderer.resize();
  ui.syncHud(true);
};
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 150));
window.visualViewport?.addEventListener('resize', onResize);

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
let accumulator = 0;

function frame(now: number): void {
  // Schedule first: one bad frame must never stop the animation loop.
  requestAnimationFrame(frame);
  let dt = 0;
  try {
    dt = Math.min(1.2, Math.max(0, (now - last) / 1000));
    last = now;
    if (!game.paused) {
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
      renderer.draw(game, Math.min(0.1, dt));
    } catch (error) {
      reportRuntimeError('rendu', error);
    }
    try {
      ui.tick(dt);
    } catch (error) {
      reportRuntimeError('interface', error);
    }
    try {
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
