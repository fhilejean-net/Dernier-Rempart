import { expect, test } from '@playwright/test';

type Runtime = {
  game: {
    phase: string;
    wave: number;
    enemies: unknown[];
    startWave: () => void;
    update: (dt: number) => void;
    save: {
      coins: number;
      stats: { kills: number };
      buildings: Record<string, { type: string; tier: number }>;
    };
    slots: { id: string; kind: string; unlock: number; building: unknown; x: number; y: number }[];
    hero: { x: number; y: number };
    plan: { total: number };
  };
  ui: { modalKind: string; syncHud: (force?: boolean) => void };
  renderer: { zoom: number };
};

declare global {
  interface Window {
    dernierRempart: Runtime;
  }
}

const viewports = [
  { name: 'mobile 390×844', width: 390, height: 844 },
  { name: 'desktop 1280×720', width: 1280, height: 720 },
];

for (const viewport of viewports) {
  test(`chargement et vague — ${viewport.name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/');
    await expect(page.locator('#game')).toBeVisible();
    await page.waitForFunction(() => !!window.dernierRempart);
    await expect(page.locator('#btn-launch')).toBeVisible();
    await expect(page.locator('#btn-kingdom')).toBeVisible();

    // Build deliberately: walking near the plot must not spend coins, then the
    // player taps the world context button to start construction.
    const first = await page.evaluate(() => {
      const g = window.dernierRempart.game;
      const slot = g.slots.find((s) => !s.building && s.kind !== 'free' && s.unlock <= 1 && g.visibleSlots.has(s.id));
      if (!slot) return null;
      g.save.coins = Math.max(g.save.coins, 500);
      g.hero.x = slot.x;
      g.hero.y = slot.y;
      g.update(0.05);
      window.dernierRempart.ui.syncHud(true);
      // Read the ledger in the same synchronous step: a software-rendered
      // browser keeps ticking between two evaluates, which would let the
      // 0.55 s dwell finish and make this assertion meaningless.
      return {
        id: slot.id,
        built: !!g.save.buildings[slot.id],
        tip: document.getElementById('build-tip')?.textContent ?? '',
      };
    });
    expect(first).not.toBeNull();
    const slotId = first!.id;
    // One frame of standing is not a purchase: the ad gesture needs its dwell.
    expect(first!.built, 'un seul pas ne doit pas acheter').toBe(false);
    expect(first!.tip, 'le conseil invite à rester immobile').toMatch(/immobile|still/i);
    // Standing still inside the circle builds; no tap, no menu.
    const build = await page.evaluate((id) => {
      const g = window.dernierRempart.game;
      for (let i = 0; i < 260; i++) {
        g.update(0.05);
        if (g.save.buildings[id]) break;
      }
      return { id, built: !!g.save.buildings[id], tier: g.save.buildings[id]?.tier ?? 0 };
    }, slotId);
    expect(build.built, 'rester immobile doit construire').toBe(true);
    expect(build.tier).toBe(1);

    // Launch the wave through the real button, then advance the simulation faster
    // than real time until the field is clear. The loop keeps running waves
    // afterwards, so the wave number is only checked to have advanced.
    await page.locator('#btn-launch').click();
    const wave = await page.evaluate(() => {
      const g = window.dernierRempart.game;
      const started = g.wave;
      // I2 moved the spawn ring to ~2 420 u: wave 1 now walks ~27 s before it
      // is in tower range, so 45 s of simulation (900 ticks) ended with two
      // raiders still on the road. 120 s leaves the same margin the old
      // window had against the old 20 s walk.
      let ticks = 0;
      while (ticks < 2400 && (g.enemies.length > 0 || g.save.stats.kills === 0)) {
        g.update(0.05);
        ticks += 1;
      }
      return {
        phase: g.phase,
        kills: g.save.stats.kills,
        wave: g.wave,
        started,
        enemies: g.enemies.length,
        modal: window.dernierRempart.ui.modalKind,
      };
    });
    expect(wave.started).toBeGreaterThanOrEqual(1);
    expect(wave.enemies, 'la vague doit se terminer').toBe(0);
    expect(wave.kills).toBeGreaterThan(0);
    expect(['reward', 'summary', 'wave', 'prep']).toContain(wave.phase);

    // HUD layout must stay above the bottom safe area on both viewports.
    const layout = await page.evaluate(() => {
      const launch = document.getElementById('btn-launch')!.getBoundingClientRect();
      const hud = document.getElementById('hud-bottom')!.getBoundingClientRect();
      return { launchBottom: launch.bottom, launchHeight: launch.height, hudBottom: hud.bottom, viewport: innerHeight };
    });
    expect(layout.launchHeight).toBeGreaterThanOrEqual(44);
    expect(layout.hudBottom).toBeLessThanOrEqual(viewport.height + 1);
    expect(layout.launchBottom).toBeLessThanOrEqual(viewport.height + 1);

    expect(errors).toEqual([]);
  });
}
