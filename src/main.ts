import './style.css';
import { Game } from './game/game';
import { Renderer } from './render/renderer';
import { UI } from './ui/ui';
import { loadSave, persistSave } from './core/save';
import { offlineEarnings, touchDailyQuests } from './game/progress';
import { dailySeed } from './data/balance';
import { setLang } from './data/i18n';
import { audio } from './core/audio';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const app = document.getElementById('app') as HTMLElement;
const save = loadSave();
setLang(save.settings.lang);
touchDailyQuests(save, dailySeed());

const ui = new UI(app, save);
const game = new Game(canvas, save, ui);
const renderer = new Renderer(canvas);
ui.attach(game, renderer);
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

if (game.debug) {
  const fps = document.createElement('div');
  fps.id = 'debug-fps';
  fps.className = 'debug-fps';
  document.body.appendChild(fps);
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

let last = performance.now();
let fpsFrames = 0;
let fpsElapsed = 0;
let lastSave = performance.now();
const STEP = 1 / 60;
let accumulator = 0;

function frame(now: number): void {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  // Fixed simulation step (60 Hz), capped catch-up, while rendering stays smooth.
  if (!game.paused) {
    accumulator += dt;
    let steps = 0;
    while (accumulator >= STEP && steps < 5) {
      game.update(STEP);
      accumulator -= STEP;
      steps += 1;
    }
    if (steps === 5) accumulator = 0;
  } else {
    accumulator = 0;
  }
  renderer.draw(game, dt);
  ui.tick(dt);
  audio.update(dt);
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
        el.textContent = `${fps.toFixed(0)} FPS · ${game.enemies.length} ennemis · ${game.coins.length} pièces · ${game.particles.length} particules · zoom ${renderer.zoom.toFixed(2)} · vague ${game.wave} · ${game.phase}`;
      }
    }
    if (game.save.settings.quality === 'auto') game.applySettings();
  }
  if (now - lastSave > 8000) {
    lastSave = now;
    persistSave(save);
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame((t) => {
  last = t;
  frame(t);
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}

// Exposed for debugging and the smoke tests.
(window as unknown as { dernierRempart: { game: Game; renderer: Renderer; ui: UI } }).dernierRempart = { game, renderer, ui };
