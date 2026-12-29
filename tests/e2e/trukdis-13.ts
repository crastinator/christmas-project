import { expect, type Locator, type Page } from '@playwright/test';

/**
 * The catalogue trial of #13 on one device: two lamps bring the penguins, one pecks a heart away,
 * and the gift, handed over with the device's own action, makes them friends.
 */
export async function penguinGift(
  page: Page,
  tap: (button: Locator) => Promise<void>,
  interact: () => Promise<void>,
): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?seed=12345&debug=1');
  await tap(page.getByRole('button', { name: 'Grinčo trukdžiai' }));
  await tap(page.getByRole('button', { name: 'Išbandyti „Pikti pingvinai“ 1-ajame gaublyje' }));
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.rules.activeIds())).toEqual(['trukdis-13']);
  const hearts = page.getByRole('img', { name: /^Gyvybės/ });
  await page.evaluate(() => {
    window.__game?.debug.use('lights/lamp:0');
    window.__game?.sim.advance(1);
  });
  await expect(page.getByText('Džiaugsmo taškai: 6')).toBeVisible();
  await page.evaluate(() => {
    window.__game?.debug.use('lights/lamp:1');
    window.__game?.sim.advance(61);
  });
  const attack = page.getByText('Pikti pingvinai! Dovanok 3 iš 12 taškų');
  await expect(attack).toBeInViewport({ ratio: 1 });
  for (const name of ['Penguin_Leader', 'Penguin_Middle', 'Penguin_Chick', 'Penguin_Sign']) {
    await expect.poll(() => page.evaluate(shown, name)).toBe(true);
  }
  expect(await page.evaluate(shown, 'Penguin_Gift')).toBe(false);
  // Stepping the sim directly keeps this independent of how fast software WebGL renders on CI.
  await page.evaluate(() => {
    const sim = window.__game?.sim;
    for (let i = 0; i < 60 * 30 && sim?.hearts === 3; i++) sim.advance(1);
  });
  await expect(hearts).toHaveAccessibleName('Gyvybės: 2 iš 3');
  await expect(page.getByText('Kapt! Pingvinas kirto – −1 gyvybė')).toBeVisible();

  await page.waitForFunction(() => window.__game?.sim.focus?.id === 'trukdis-13/gift');
  await expect(page.locator('.touch-action, .hud-prompt').first()).toContainText('Dovanoti');
  await interact();
  await expect(page.getByText('Pingvinai nebepyksta! Džiaugsmo taškai: 12 → 9')).toBeInViewport({
    ratio: 1,
  });
  await expect(attack).toBeHidden();
  await expect.poll(() => page.evaluate(shown, 'Penguin_Gift')).toBe(true);
  const left = await page.evaluate(() => window.__game?.sim.hearts);
  await page.evaluate(() => window.__game?.sim.advance(60 * 20));
  await expect(page.getByText('Džiaugsmo taškai: 9')).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.__game?.sim.hearts)).toBe(left);
  expect(await page.evaluate(() => window.__game?.zFighting())).toEqual([]);

  await page.evaluate(() => window.__game?.sim.rules.deactivate('trukdis-13'));
  await expect(page.getByText('Džiaugsmo taškai: 9')).toHaveCount(0);
  expect(await page.evaluate(shown, 'Angry_Penguins')).toBe(false);
  expect(errors).toEqual([]);
}

/** In globe 2 a penguin aims along the ice, slides into the elf and costs him no heart. */
export async function penguinSlide(page: Page): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?seed=12345&debug=1&globe=2&curse=trukdis-13');
  const play = page.getByRole('button', { name: 'Žaisti' });
  await play.click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await page.evaluate(() => {
    const game = window.__game;
    if (!game) return;
    const { sim } = game;
    for (const i of [0, 1]) game.debug.breakBlock(i);
    for (let i = 0; i < 900 && !sim.interactions.get('trukdis-13/gift')?.enabled(); i++)
      sim.advance(1);
    const { grid } = sim.world;
    const centre = (i: number) => {
      const p = grid.pos(i);
      return grid.tileCenter(p.x, p.z);
    };
    const ice = grid.indices((i) => sim.onIce(centre(i).x, centre(i).z));
    const c = centre(ice[Math.floor(ice.length / 2)] ?? 0);
    sim.teleport(c.x, c.z);
    for (let i = 0; i < 60 * 40 && !sim.held; i++) sim.advance(1);
  });
  await expect(page.getByText('Bumpt! Pingvinas parvertė elfą')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('img', { name: /^Gyvybės/ })).toHaveAccessibleName('Gyvybės: 3 iš 3');
  expect(await page.evaluate(() => window.__game?.zFighting())).toEqual([]);
  expect(errors).toEqual([]);
}

function shown(name: string): boolean {
  const scene = window.__game?.gameScene() as {
    getObjectByName(n: string): { visible: boolean } | undefined;
  };
  return scene.getObjectByName(name)?.visible === true;
}
