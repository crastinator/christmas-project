import { expect, type Locator, type Page } from '@playwright/test';

/** The catalogue trial of #14: the Grinch laughs, „CHA“ falls on the still elf and stuns him. */
export async function letterRain(
  page: Page,
  tap: (button: Locator) => Promise<void>,
): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?seed=12345&debug=1');
  await tap(page.getByRole('button', { name: 'Grinčo trukdžiai' }));
  await tap(page.getByRole('button', { name: 'Išbandyti „Grinčo juokas“ 1-ajame gaublyje' }));
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.rules.activeIds())).toEqual(['trukdis-14']);
  const laugh = page.getByText('CHA CHA CHA! Saugokis raidžių');
  await expect(laugh).toBeHidden();
  // Stepping the sim directly keeps this independent of how fast software WebGL renders on CI.
  const stunned = await page.evaluate(() => {
    const game = window.__game;
    if (!game) throw new Error('no test api');
    game.sim.advance(6 * 60);
    for (let i = 0; i < 90; i++) {
      game.sim.advance(1);
      if (game.sim.stats.get('player.moveSpeed', 1) === 0) return true;
    }
    return false;
  });
  expect(stunned).toBe(true);
  await expect(laugh).toBeVisible();
  await page.evaluate(() => window.__game?.sim.rules.deactivate('trukdis-14'));
  await expect(laugh).toHaveCount(0);
  expect(errors).toEqual([]);
}
