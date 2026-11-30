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
  ui: { modalKind: string };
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

    // Build by presence: teleporting the hero is the deterministic part of the gesture.
    const build = await page.evaluate(() => {
      const g = window.dernierRempart.game;
      const slot = g.slots.find((s) => !s.building && s.kind !== 'free' && s.unlock <= 1);
      if (!slot) return null;
      g.hero.x = slot.x;
      g.hero.y = slot.y;
      for (let i = 0; i < 220; i++) g.update(0.05);
      return { id: slot.id, built: !!g.save.buildings[slot.id], tier: g.save.buildings[slot.id]?.tier ?? 0 };
    });
    expect(build).not.toBeNull();
    expect(build?.built).toBe(true);

    // Launch the wave through the real button, then advance the simulation faster than real time.
    await page.locator('#btn-launch').click();
    const wave = await page.evaluate(() => {
      const g = window.dernierRempart.game;
      for (let i = 0; i < 600; i++) g.update(0.05);
      return {
        phase: g.phase,
        kills: g.save.stats.kills,
        wave: g.wave,
        donjonHp: g.save.coins,
        enemies: g.enemies.length,
        modal: window.dernierRempart.ui.modalKind,
      };
    });
    expect(wave.wave).toBe(1);
    expect(wave.enemies).toBe(0);
    expect(wave.kills).toBeGreaterThan(0);
    expect(['reward', 'wave']).toContain(wave.phase);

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
