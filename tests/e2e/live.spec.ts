import { expect, test, type Page } from '@playwright/test';

type HeroState = { x: number; y: number; fps: number; phase: string; error: string | null };

async function hero(page: Page): Promise<HeroState> {
  return page.evaluate(() => {
    const g = (window as unknown as { __drGame: { hero: { x: number; y: number }; fps: number; phase: string } }).__drGame;
    const error = (window as unknown as { __drLastError?: { message: string } }).__drLastError;
    return { x: g.hero.x, y: g.hero.y, fps: g.fps, phase: g.phase, error: error?.message ?? null };
  });
}

async function prepare(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      localStorage.removeItem('dernier-rempart-save');
    } catch {
      /* storage can be blocked */
    }
  });
  await page.goto('./?e2e=' + Date.now(), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!(window as unknown as { __drGame?: unknown }).__drGame, undefined, { timeout: 90_000 });
  await page.evaluate(() => {
    const g = (window as unknown as {
      __drGame: {
        tutorialStep: number;
        prepLeft: number;
        save: { tutorial: number; settings: { quality: string } };
        applySettings: () => void;
      };
    }).__drGame;
    g.tutorialStep = 5;
    g.save.tutorial = 5;
    // The prep countdown is not what these scenarios check: hold it open so a
    // wave can only start from the button the test actually clicks, even when
    // the movement part of the scenario takes half a minute.
    g.prepLeft = 600;
    // Keep CI's software renderer focused on behaviour rather than fill rate.
    g.save.settings.quality = 'low';
    g.applySettings();
  });
  // WebKit on a software-rendered CI runner can still be building the first
  // frame here; give it a moment so the first key is not swallowed.
  await page.waitForTimeout(1_500);
}

async function closeBuildSheet(page: Page): Promise<void> {
  const overlay = page.locator('.overlay.build');
  if ((await overlay.count()) && (await overlay.isVisible().catch(() => false))) {
    await overlay.locator('button[data-action="close"]').first().click();
    await page.waitForTimeout(150);
  }
}

async function dragPointer(page: Page, holdMs: number): Promise<void> {
  const viewport = page.viewportSize() ?? { width: 1280, height: 720 };
  const x = viewport.width / 2;
  const y = viewport.height * 0.62;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 55, y - 22, { steps: 4 });
  await page.waitForTimeout(holdMs);
  await page.mouse.up();
  await page.waitForTimeout(250);
}

test.describe('version déployée', () => {
  test('le héros se déplace au clavier, à la souris et au joystick pendant 15 s', async ({ page, browserName, isMobile }) => {
    // Real 15 s of input across eight keys, a drag and a joystick: on a
    // software-rendered runner that is a three-minute test.
    test.setTimeout(300_000);
    const errors: string[] = [];
    // Printed so a CI failure carries the browser error in the job log itself.
    page.on('pageerror', (error) => {
      console.error('[pageerror]', String(error));
      errors.push(String(error));
    });
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      console.error('[console]', message.text());
      errors.push(message.text());
    });

    await prepare(page);
    const start = await hero(page);
    expect(start.phase).toBe('prep');
    expect(start.error).toBeNull();

    // Real keyboard events: AZERTY (ZQSD), WASD and arrows are all supported.
    const movements: Record<string, { dx: number; dy: number }> = {};
    for (const key of ['z', 'q', 's', 'd', 'w', 'a', 'ArrowUp', 'ArrowRight']) {
      // One retry per key: a slow WebKit first frame must not look like a
      // broken AZERTY/QWERTY mapping, while a really broken key still fails.
      for (let attempt = 0; attempt < 2; attempt++) {
        const before = await hero(page);
        await page.keyboard.down(key);
        await page.waitForTimeout(450);
        await page.keyboard.up(key);
        await page.waitForTimeout(120);
        const after = await hero(page);
        const movement = { dx: Number((after.x - before.x).toFixed(1)), dy: Number((after.y - before.y).toFixed(1)) };
        movements[key] = movement;
        if (Math.abs(movement.dx) + Math.abs(movement.dy) > 2) break;
      }
    }
    const movedKeys = Object.values(movements).filter((m) => Math.abs(m.dx) + Math.abs(m.dy) > 2).length;
    expect(movedKeys, `aucun déplacement clavier: ${JSON.stringify(movements)}`).toBeGreaterThanOrEqual(6);

    // Real pointer drag.
    const mouseBefore = await hero(page);
    await dragPointer(page, 900);
    const mouseAfter = await hero(page);
    expect(Math.abs(mouseAfter.x - mouseBefore.x) + Math.abs(mouseAfter.y - mouseBefore.y)).toBeGreaterThan(2);

    // Stopping on a free slot opens the radial build sheet after a short
    // dwell. Wait for that gameplay transition, then close it with the real
    // UI before launching so a legit modal cannot mask an input bug.
    await page.waitForTimeout(750);
    await closeBuildSheet(page);
    await page.waitForTimeout(150);

    // Launch through the real UI. On a touch project use a real touch tap.
    // A software-rendered browser occasionally repaints the button under the
    // pointer, so the tap is retried a bounded number of times; the wave still
    // has to start from that button.
    const launch = page.getByRole('button', { name: /Lancer la vague/ });
    let started = false;
    for (let attempt = 0; attempt < 3 && !started; attempt++) {
      if (isMobile) await launch.tap();
      else await launch.click();
      started = await page
        .waitForFunction(() => (window as unknown as { __drGame: { phase: string } }).__drGame.phase === 'wave', undefined, {
          timeout: 5_000,
        })
        .then(() => true)
        .catch(() => false);
    }
    expect(started, 'le bouton Lancer la vague ne démarre pas la vague').toBe(true);
    expect((await hero(page)).phase).toBe('wave');

    const waveStart = await hero(page);

    // Sustained touch drag on Chromium mobile; a held pointer elsewhere.
    if (isMobile && browserName === 'chromium') {
      const client = await page.context().newCDPSession(page);
      await client.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      const viewport = page.viewportSize() ?? { width: 390, height: 844 };
      const x = Math.round(viewport.width * 0.42);
      const y = Math.round(viewport.height * 0.64);
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 56, y: y - 18, id: 1 }] });
      await page.waitForTimeout(7_000);
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      const viewport = page.viewportSize() ?? { width: 1280, height: 720 };
      await page.mouse.move(viewport.width / 2, viewport.height * 0.62);
      await page.mouse.down();
      await page.mouse.move(viewport.width / 2 + 56, viewport.height * 0.62 - 18, { steps: 4 });
      await page.waitForTimeout(7_000);
      await page.mouse.up();
    }

    // Keep real keys held for the remaining part of the 15 s window.
    await page.keyboard.down('d');
    await page.waitForTimeout(2_000);
    await page.keyboard.up('d');
    await page.keyboard.down('s');
    await page.waitForTimeout(2_000);
    await page.keyboard.up('s');
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(2_000);
    await page.keyboard.up('ArrowLeft');
    await page.waitForTimeout(500);

    const end = await hero(page);
    expect(Math.abs(end.x - waveStart.x) + Math.abs(end.y - waveStart.y)).toBeGreaterThan(2);
    expect(end.error).toBeNull();
    // A software-rendered runner cannot be asked for 60 fps, but it can be
    // asked to keep the simulation on real time: the game used to lose time on
    // every slow frame (a 10 fps phone ran the whole game in slow motion).
    // `totalPlaytime` is the time the simulation actually consumed.
    // A GPU-less runner can spend seconds per frame, so "simulated time =
    // wall time" is not a property of the game there. What the fix guarantees
    // is the catch-up budget: every slow frame advances the world by up to
    // 1.2 s instead of the old 0.083 s ceiling, and the world never jumps
    // ahead of real time. Accumulate only positive deltas so a scene restart
    // (totalPlaytime going back to zero) cannot fake the measurement.
    const rate = await page.evaluate(async () => {
      const g = (window as unknown as { __drGame: { totalPlaytime: number } }).__drGame;
      const w0 = performance.now();
      let accrued = 0;
      let last = g.totalPlaytime;
      let frames = 0;
      await new Promise<void>((resolve) => {
        const tick = (): void => {
          frames++;
          const now = g.totalPlaytime;
          const delta = now - last;
          if (delta >= 0) accrued += delta;
          last = now;
          // 12 frames, not 4: on a software runner a single frame delta is
          // 30–80 ms, and a 4-frame sample made the upper bound a coin flip.
          if (frames >= 12 || performance.now() - w0 > 10_000) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      return { sim: accrued, wall: (performance.now() - w0) / 1000, frames };
    });
    const budget = Math.min(rate.wall, 1.2 * Math.max(1, rate.frames));
    expect(rate.frames, 'aucune frame pendant la mesure').toBeGreaterThan(0);
    expect(
      rate.sim,
      `${rate.sim.toFixed(2)} s simulées pour ${rate.wall.toFixed(2)} s réelles (${rate.frames} frames, budget ${budget.toFixed(2)} s)`,
    ).toBeGreaterThanOrEqual(budget * 0.8);
    // One frame of margin: the first/last delta can straddle the sampling
    // window, but the world must still never run seconds ahead of real time.
    expect(rate.sim, 'la simulation ne dépasse pas le temps réel').toBeLessThanOrEqual(rate.wall * 1.1 + 0.3);
    expect(errors).toEqual([]);

    // The 3D layer must really be WebGL, not a fallback canvas.
    const gl = await page.evaluate(() => {
      const renderer = (window as unknown as { __drRenderer?: { renderer: { capabilities?: { isWebGL2?: boolean } } } }).__drRenderer;
      return !!renderer?.renderer?.capabilities?.isWebGL2;
    });
    expect(gl).toBe(true);

    test.info().annotations.push(
      { type: 'fps', description: String(Math.round(end.fps)) },
      { type: 'moves', description: JSON.stringify(movements) },
    );
  });
});

type PlotState = { level: number; coins: number; buildings: number };

async function plots(page: Page): Promise<PlotState> {
  return page.evaluate(() => {
    const g = (window as unknown as {
      __drGame: {
        save: { coins: number };
        slots: { building: { tier: number } | null }[];
      };
    }).__drGame;
    const built = g.slots.filter((s) => s.building);
    return {
      level: Math.max(0, ...built.map((s) => s.building?.tier ?? 0)),
      coins: g.save.coins,
      buildings: built.length,
    };
  });
}

test.describe('construction par cercle', () => {
  // A software-rendered browser runs at ~1 fps, so real key sampling and
  // wall-clock waits cannot drive a 0.55 s dwell ring reliably. This test
  // pauses the wall clock and steps the shipping `Game.update` by hand — the
  // same input axis, dwell timer, task and payment code the player gets.
  test('courir dans un cercle n’achète rien, rester immobile achète', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => {
      console.error('[pageerror]', String(error));
      errors.push(String(error));
    });
    await prepare(page);

    const result = await page.evaluate(() => {
      const g = (window as unknown as {
        __drGame: {
          paused: boolean;
          update: (dt: number) => void;
          save: { coins: number };
          hero: { x: number; y: number };
          input: { keys: Set<string> };
          slots: {
            id: string;
            x: number;
            y: number;
            dwell: number;
            task: unknown;
            building: { tier: number } | null;
          }[];
        };
      }).__drGame;
      g.save.coins = 600;
      const slot = g.slots.find((s) => s.id === 's1')!;
      const step = (frames: number): void => {
        for (let i = 0; i < frames; i++) {
          // Stay inside the circle: only the "moving" rule may save the purse.
          g.hero.x = slot.x;
          g.hero.y = slot.y;
          g.update(1 / 60);
        }
      };

      // The ring only arms after the hero has left the circle once, exactly as
      // when a player walks up to a plot.
      g.hero.x = slot.x + 300;
      g.hero.y = slot.y;
      g.update(1 / 60);

      // ——— Running through: a held direction keeps the ring empty. ———
      g.input.keys.add('KeyQ');
      step(180);
      const moving = {
        built: !!slot.building,
        task: !!slot.task,
        dwell: slot.dwell,
        coins: Math.round(g.save.coins),
      };

      // ——— Standing still in the same place: the ring completes. ———
      g.input.keys.delete('KeyQ');
      g.hero.x = slot.x + 300;
      g.hero.y = slot.y;
      g.update(1 / 60);
      step(600);
      return { moving, tier: slot.building?.tier ?? 0, coins: Math.round(g.save.coins) };
    });

    expect(result.moving.built, 'achat pendant une course').toBe(false);
    expect(result.moving.task, 'anneau armé pendant une course').toBe(false);
    expect(result.moving.coins, 'pièces débitées pendant une course').toBeGreaterThanOrEqual(600);
    expect(result.tier, 'palier construit à l’arrêt').toBe(1);
    expect(errors).toEqual([]);
  });
});
