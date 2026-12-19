import { expect, type Locator, type Page } from '@playwright/test';

/**
 * The catalogue trial of #18 on one device: the dog sniffs up to the standing elf, runs off with
 * his boot, and he puts it back on with the device's own action.
 */
export async function dogBoot(
  page: Page,
  tap: (button: Locator) => Promise<void>,
  interact: () => Promise<void>,
): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?seed=12345&debug=1');
  await tap(page.getByRole('button', { name: 'Grinčo trukdžiai' }));
  await tap(page.getByRole('button', { name: 'Išbandyti „Grinčo šuo“ 1-ajame gaublyje' }));
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.rules.activeIds())).toEqual(['trukdis-18']);
  const speed = () => page.evaluate(() => window.__game?.sim.stats.get('player.moveSpeed', 1));
  const base = await speed();
  // Stepping the sim directly keeps this independent of how fast software WebGL renders on CI.
  await page.evaluate(() => window.__game?.sim.advance(5 * 60 + 60));
  await expect.poll(() => page.evaluate(dogShown)).toBe(true);
  await page.evaluate(() => {
    const sim = window.__game?.sim;
    for (let i = 0; i < 60 * 10 && sim?.stats.get('player.moveSpeed', 1) === 4; i++) sim.advance(1);
  });
  await expect(page.getByText('Šuo pagriebė batą ir nubėgo!')).toBeVisible();
  expect(await speed()).toBeCloseTo((base ?? 0) * 0.6, 6);

  await page.evaluate(() => {
    const game = window.__game;
    const boot = game?.sim.interactions.get('trukdis-18/boot');
    for (let i = 0; i < 60 * 10 && !boot?.enabled(); i++) game?.sim.advance(1);
    if (!game || !boot?.enabled()) throw new Error('no boot on the ground');
    game.teleport(boot.x, boot.z);
  });
  await expect(page.getByText('Be bato – eini lėčiau (60 %). Susirask jį!')).toBeVisible();
  const action = page.locator('.touch-action, .hud-prompt').first();
  await expect(action).toContainText(/Apsiauti batą/);
  await interact();
  await expect.poll(speed).toBe(base);
  await expect(page.getByText('Be bato – eini lėčiau (60 %). Susirask jį!')).toBeHidden();

  await page.evaluate(() => window.__game?.sim.rules.deactivate('trukdis-18'));
  expect(await page.evaluate(dogShown)).toBe(false);
  expect(errors).toEqual([]);
}

function dogShown(): boolean {
  const scene = window.__game?.gameScene() as {
    getObjectByName(n: string): { visible: boolean } | undefined;
  };
  return scene.getObjectByName('Grinch_Dog')?.visible === true;
}
