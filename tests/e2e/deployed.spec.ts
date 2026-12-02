import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

/**
 * C1 — proof that the public URL serves the commit that was just built.
 *
 * `dist/version.json` is produced by the build; the same values are exposed in
 * the page as `window.__drVersion` and printed in `?debug=1`. A stale bundle
 * (old hash) or a boot failure both fail here, loudly.
 */
test('la version publiée est celle du build', async ({ page }) => {
  test.setTimeout(150_000);
  const expected = JSON.parse(readFileSync('dist/version.json', 'utf8')) as { hash: string; time: string };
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

  await page.goto(`./?smoke=${Date.now()}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!(window as unknown as { __drVersion?: unknown }).__drVersion, undefined, {
    timeout: 120_000,
  });
  const version = await page.evaluate(
    () => (window as unknown as { __drVersion: { hash: string; time: string } }).__drVersion,
  );
  expect(version.hash, `Pages sert ${version.hash}, build ${expected.hash}`).toBe(expected.hash);
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 120_000 });
  await expect(page.locator('#btn-launch')).toBeVisible();
  expect(errors, `erreurs console : ${errors.join(' | ')}`).toEqual([]);
});

test('`?debug=1` affiche le hash et la date de build', async ({ page }) => {
  test.setTimeout(150_000);
  const expected = JSON.parse(readFileSync('dist/version.json', 'utf8')) as { hash: string; time: string };
  await page.goto(`./?debug=1&smoke=${Date.now()}`, { waitUntil: 'domcontentloaded' });
  const label = page.locator('#debug-version');
  await expect(label).toBeVisible({ timeout: 120_000 });
  await expect(label).toContainText(expected.hash);
});
