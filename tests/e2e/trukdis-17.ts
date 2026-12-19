import { expect, type Locator, type Page } from '@playwright/test';

/** The catalogue trial of #17: the slope rumbles, baubles roll, one breaks on the elf. */
export async function baubleHit(
  page: Page,
  tap: (button: Locator) => Promise<void>,
): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?seed=12345&debug=1');
  await tap(page.getByRole('button', { name: 'Grinčo trukdžiai' }));
  await tap(page.getByRole('button', { name: 'Išbandyti „Lavina“ 1-ajame gaublyje' }));
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.rules.activeIds())).toEqual(['trukdis-17']);
  const hearts = page.getByRole('img', { name: /^Gyvybės/ });
  await expect(hearts).toHaveAccessibleName('Gyvybės: 3 iš 3');
  // Stepping the sim directly keeps this independent of how fast software WebGL renders on CI.
  await page.evaluate(() => window.__game?.sim.advance(8 * 60 + 2));
  await expect(page.getByText('Lavina! Nuo šlaito rieda žaisliukai')).toBeVisible();
  await page.evaluate(() => window.__game?.sim.advance(100));
  await expect.poll(() => page.evaluate(baubleAt)).not.toBeNull();
  // Onto the drawn bauble: it rolls a few cm until the next tick, well within its reach.
  const at = await page.evaluate(baubleAt);
  await page.evaluate((p) => {
    if (!p) return;
    window.__game?.teleport(p.x, p.z);
    window.__game?.sim.advance(1);
  }, at);
  await expect(hearts).toHaveAccessibleName('Gyvybės: 2 iš 3');
  await expect(page.getByText('Dzin! Žaisliukas sudužo – −1 gyvybė')).toBeVisible();
  await page.evaluate(() => window.__game?.sim.rules.deactivate('trukdis-17'));
  await expect(page.getByText(/Dzin!|Lavina!/)).toHaveCount(0);
  expect(await page.evaluate(baubleAt)).toBeNull();
  expect(errors).toEqual([]);
}

/** Where the first rolling bauble is drawn, or null while none rolls. */
function baubleAt(): { x: number; z: number } | null {
  const scene = window.__game?.gameScene() as {
    getObjectByName(
      n: string,
    ): { count: number; instanceMatrix: { array: ArrayLike<number> } } | undefined;
  };
  const balls = scene.getObjectByName('Avalanche_Baubles');
  if (!balls || balls.count === 0) return null;
  const e = balls.instanceMatrix.array;
  return { x: e[12] ?? 0, z: e[14] ?? 0 };
}
