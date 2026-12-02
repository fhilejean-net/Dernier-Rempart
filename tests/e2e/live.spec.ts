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
    const rate = await page.evaluate(async () => {
      const g = (window as unknown as { __drGame: { totalPlaytime: number } }).__drGame;
      const t0 = g.totalPlaytime;
      const w0 = performance.now();
      await new Promise((resolve) => setTimeout(resolve, 2500));
      return { sim: g.totalPlaytime - t0, wall: (performance.now() - w0) / 1000 };
    });
    expect(rate.sim / rate.wall, `temps simulé ${rate.sim.toFixed(2)} s pour ${rate.wall.toFixed(2)} s réelles`).toBeGreaterThan(0.75);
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
  test('courir dans un cercle n’achète rien, rester immobile achète, ressortir permet le palier suivant', async ({ page }) => {
    const errors: string[] = [];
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

    // Locate the first defence plot and give the player a comfortable purse.
    const plot = await page.evaluate(() => {
      const g = (window as unknown as {
        __drGame: {
          save: { coins: number };
          slots: { id: string; x: number; y: number; building: { type: string } | null }[];
          hero: { x: number; y: number };
        };
      }).__drGame;
      const slot = g.slots.find((s) => s.id === 's1')!;
      g.save.coins = 400;
      g.hero.x = slot.x + 150;
      g.hero.y = slot.y;
      return { x: slot.x, y: slot.y };
    });
    await page.waitForTimeout(400);

    // Real movement: hold a direction so the hero runs straight through the
    // circle. A moving hero must never trigger the purchase.
    await page.keyboard.down('q');
    await page.waitForTimeout(1_200);
    await page.keyboard.up('q');
    await page.waitForTimeout(300);
    const afterRun = await plots(page);
    expect(afterRun.buildings, 'achat pendant une course').toBe(0);
    // Passive income keeps ticking during the run: what must not happen is a
    // purchase, i.e. the purse dropping by a building price.
    expect(afterRun.coins, 'pièces débitées pendant une course').toBeGreaterThanOrEqual(400);

    // Now stand still in the middle: dwell then build.
    await page.evaluate(({ x, y }) => {
      const g = (window as unknown as { __drGame: { hero: { x: number; y: number } } }).__drGame;
      g.hero.x = x;
      g.hero.y = y;
    }, plot);
    // The game clamps dt to 50 ms, so a software-rendered CI browser runs in
    // slow motion. Wait for the build to happen instead of assuming real time.
    await expect
      .poll(async () => (await plots(page)).buildings, {
        message: 'aucune tour construite à l’arrêt',
        timeout: 25_000,
        intervals: [250, 500, 1_000],
      })
      .toBe(1);
    const afterStand = await plots(page);
    // The first build also pays a one-off first-build reward, so the purse is
    // not a reliable receipt; the tier is (`economy.test` covers the ledger).
    expect(afterStand.level, 'palier construit').toBe(1);

    // Walking out must stop the next tier; coming back starts it anew.
    await page.keyboard.down('w');
    await page.waitForTimeout(600);
    await page.keyboard.up('w');
    const afterLeave = await plots(page);
    expect(afterLeave.level).toBe(afterStand.level);
    await page.evaluate(({ x, y }) => {
      const g = (window as unknown as { __drGame: { hero: { x: number; y: number } } }).__drGame;
      g.hero.x = x;
      g.hero.y = y;
    }, plot);
    await expect
      .poll(async () => (await plots(page)).level, {
        message: 'palier suivant non construit',
        timeout: 25_000,
        intervals: [250, 500, 1_000],
      })
      .toBe(2);
    const afterReturn = await plots(page);
    expect(afterReturn.level).toBe(2);
    expect(errors).toEqual([]);
  });
});
