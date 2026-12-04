import { expect, test } from '@playwright/test';

test('#2 Varvekliai: an icicle trembles, falls after a second and stuns the elf', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('./?seed=12345&debug=1');
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await expect(page.locator('.hud-curses')).toContainText('Varvekliai');
  await expect(page.getByText('Bum! Varveklis')).toBeHidden();

  const startTick = await page.evaluate(() => {
    const game = window.__game;
    if (!game) throw new Error('no test api');
    const zone = game.sim.zones.all('icicle')[0];
    if (zone?.shape.kind !== 'circle') throw new Error('no icicle');
    game.teleport(zone.shape.x, zone.shape.z);
    return game.sim.clock.tick;
  });

  await page.waitForFunction(() => window.__game?.sim.stats.get('player.moveSpeed', 1) === 0);
  const hitTick = await page.evaluate(() => window.__game?.sim.clock.tick ?? 0);
  // Trigger on the next step, 60 steps of trembling, then a short fall.
  expect(hitTick - startTick).toBeGreaterThanOrEqual(60);
  await expect(page.getByText('Bum! Varveklis')).toBeVisible();

  await page.evaluate(() => {
    window.__game?.sim.rules.deactivate('trukdis-02');
  });
  await expect(page.locator('[data-id="trukdis-02:hit"]')).toHaveCount(0);
  const left = await page.evaluate(() => ({
    zones: window.__game?.sim.zones.all('icicle').length,
    speed: window.__game?.sim.stats.get('player.moveSpeed', 1),
  }));
  expect(left).toEqual({ zones: 0, speed: 4 });
  expect(errors).toEqual([]);
});
