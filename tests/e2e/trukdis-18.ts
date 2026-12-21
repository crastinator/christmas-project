import { expect, type Locator, type Page } from '@playwright/test';

/**
 * The catalogue trial of #18 on one device: the dog sniffs up to the standing elf, runs off with
 * his boot, and he puts it back on by approaching.
 */
export async function dogBoot(page: Page, tap: (button: Locator) => Promise<void>): Promise<void> {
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
  await page.evaluate(() => window.__game?.sim.advance(20 * 60 + 60));
  await expect.poll(() => page.evaluate(dogShown)).toBe(true);
  await page.evaluate(() => {
    const sim = window.__game?.sim;
    for (let i = 0; i < 60 * 10 && sim?.stats.get('player.moveSpeed', 1) === 4; i++) sim.advance(1);
  });
  await expect(page.getByText('Šuo pagriebė batą ir nubėgo!')).toBeVisible();
  expect(await speed()).toBeCloseTo((base ?? 0) * 0.8, 6);

  await expect.poll(() => page.evaluate(bootScale)).toBeLessThan(0.01);
  await page.evaluate(() => {
    const game = window.__game;
    if (!game) throw Error('missing run');
    game.sim.advance(240);
  });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const scene = window.__game?.gameScene() as {
          getObjectByName(name: string): { visible: boolean } | undefined;
        };
        return scene.getObjectByName('Grinch_Dog_Boot')?.visible;
      }),
    )
    .toBe(true);
  await page.evaluate(() => {
    const game = window.__game;
    const scene = game?.gameScene() as {
      getObjectByName(name: string): { position: { x: number; z: number } } | undefined;
    };
    const p = scene.getObjectByName('Grinch_Dog')?.position;
    if (!game || !p) throw Error('missing dog');
    game.teleport(p.x, p.z);
    game.sim.advance(1);
  });
  await expect.poll(speed).toBe(base);
  await expect.poll(() => page.evaluate(bootScale)).toBe(1);
  await expect(page.getByText('Batą atgavai!')).toBeVisible();
  await page.evaluate(() => window.__game?.sim.advance(80 * 60));
  expect(await speed()).toBe(base);

  await page.evaluate(() => window.__game?.sim.rules.deactivate('trukdis-18'));
  expect(await page.evaluate(dogShown)).toBe(false);
  expect(errors).toEqual([]);
}

function bootScale() {
  const scene = window.__game?.gameScene() as {
    getObjectByName(name: string): { scale: { x: number } } | undefined;
  };
  return scene.getObjectByName('LeftBoot')?.scale.x;
}

function dogShown(): boolean {
  const scene = window.__game?.gameScene() as {
    getObjectByName(n: string): { visible: boolean } | undefined;
  };
  return scene.getObjectByName('Grinch_Dog')?.visible === true;
}
