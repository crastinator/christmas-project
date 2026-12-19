import { expect, type Locator, type Page } from '@playwright/test';

/** Three hearts in the goal card; hits take them, the last sends the elf home with all three. */
export async function hearts(page: Page, tap: (button: Locator) => Promise<void>): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?seed=12345&debug=1');
  await tap(page.getByRole('button', { name: 'Žaisti' }));
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  const row = page.getByRole('img', { name: /^Gyvybės/ });
  await expect(row).toHaveAccessibleName('Gyvybės: 3 iš 3');
  await expect(row.locator('.hud-heart:not(.lost)')).toHaveCount(3);
  const hit = () =>
    page.evaluate(() => {
      const sim = window.__game?.sim;
      sim?.hurt();
      sim?.advance(60);
    });
  await hit();
  await expect(row).toHaveAccessibleName('Gyvybės: 2 iš 3');
  await expect(row.locator('.hud-heart.lost')).toHaveCount(1);
  await page.evaluate(() => {
    const g = window.__game;
    if (g) g.teleport(g.sim.world.spawn.x + 2, g.sim.world.spawn.z);
  });
  await hit();
  await hit();
  await expect(row).toHaveAccessibleName('Gyvybės: 3 iš 3');
  const home = await page.evaluate(() => {
    const g = window.__game;
    if (!g) return Infinity;
    return Math.hypot(g.sim.player.x - g.sim.world.spawn.x, g.sim.player.z - g.sim.world.spawn.z);
  });
  expect(home).toBeLessThan(0.5);
  expect(errors).toEqual([]);
}
