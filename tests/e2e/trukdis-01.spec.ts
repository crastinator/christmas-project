import { expect, test } from '@playwright/test';

test('#1 Klampios pusnys: drift shows the indicator and halves speed', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('./?seed=12345&debug=1&curse=trukdis-01');
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');

  const curses = page.locator('.hud-curses');
  const curseToggle = page.getByRole('button', { name: 'Grinčo prakeiksmai' });
  const curseDesc = curses.locator('li span').first();
  await expect(curses).toContainText('Klampios pusnys');
  await expect(curseToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(curseDesc).toBeHidden();
  await page.keyboard.press('Tab');
  await expect(curseToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(curseDesc).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(curseToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(curseDesc).toBeHidden();
  await expect(page.getByText('Klampu! ×0,5')).toBeHidden();

  await page.evaluate(() => {
    const game = window.__game;
    if (!game) throw new Error('no test api');
    const zone = game.sim.zones.all('drift')[0];
    if (zone?.shape.kind !== 'tiles') throw new Error('no tile drift');
    const tile = zone.shape.tiles[0] ?? -1;
    const p = game.sim.world.grid.pos(tile);
    const c = game.sim.world.grid.tileCenter(p.x, p.z);
    game.teleport(c.x, c.z);
  });

  await expect(page.getByText('Klampu! ×0,5')).toBeVisible();
  await page.waitForTimeout(300);
  const speed = await page.evaluate(() => window.__game?.sim.stats.get('player.moveSpeed', 1));
  expect(speed).toBe(2);
  expect(errors).toEqual([]);
});

test('#1 Klampios pusnys: walking through a drift and switching the curse off stay clean', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('./?seed=12345&debug=1&curse=trukdis-01');
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');

  await page.evaluate(() => {
    const game = window.__game;
    if (!game) throw new Error('no test api');
    const zone = game.sim.zones.all('drift')[0];
    if (zone?.shape.kind !== 'tiles') throw new Error('no tile drift');
    const p = game.sim.world.grid.pos(zone.shape.tiles[0] ?? -1);
    const c = game.sim.world.grid.tileCenter(p.x, p.z);
    game.teleport(c.x, c.z);
  });
  for (const key of ['KeyD', 'KeyW', 'KeyA', 'KeyS']) {
    await page.keyboard.down(key);
    await page.waitForTimeout(250);
    await page.keyboard.up(key);
  }

  await page.evaluate(() => {
    window.__game?.sim.rules.deactivate('trukdis-01');
  });
  await expect(page.locator('[data-id="trukdis-01:drift"]')).toHaveCount(0);
  const zones = await page.evaluate(() => window.__game?.sim.zones.all('drift').length);
  expect(zones).toBe(0);
  await page.waitForTimeout(200);
  expect(errors).toEqual([]);
});
