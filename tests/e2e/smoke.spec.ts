import { expect, test } from '@playwright/test';

test('loads, starts and the elf walks', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('./?seed=12345&debug=1');
  await expect(page.getByRole('heading', { name: 'Supurtytos Kalėdos' })).toBeVisible();
  await expect(page.locator('canvas[data-engine]')).toBeVisible();
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');

  const before = await page.evaluate(() => window.__game?.sim.clock.tick ?? -1);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(600);
  await page.keyboard.up('KeyD');
  const moved = await page.evaluate(() => {
    const p = window.__game?.sim.player;
    return p ? Math.hypot(p.x - 0, p.z - 2) : 0;
  });
  const after = await page.evaluate(() => window.__game?.sim.clock.tick ?? -1);

  expect(after).toBeGreaterThan(before);
  expect(moved).toBeGreaterThan(0.5);
  expect(errors).toEqual([]);
});
