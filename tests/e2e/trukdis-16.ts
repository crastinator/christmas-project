import { expect, type Locator, type Page } from '@playwright/test';

/**
 * The catalogue trial of #16 on one device: the elf starts with the gift, it gets heavier, he puts
 * it down and picks it up with the device's own action, and gives it to the sleigh.
 */
export async function heavyGift(
  page: Page,
  tap: (button: Locator) => Promise<void>,
  interact: () => Promise<void>,
): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?seed=12345&debug=1');
  await tap(page.getByRole('button', { name: 'Grinčo trukdžiai' }));
  await tap(page.getByRole('button', { name: 'Išbandyti „Sugadintos dovanos“ 1-ajame gaublyje' }));
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.rules.activeIds())).toEqual(['trukdis-16']);
  const action = page.locator('.touch-action, .hud-prompt').first();
  await expect(page.getByText('Dovana sunkėja: greitis 100 %')).toBeVisible();
  // Stepping the sim directly keeps this independent of how fast software WebGL renders on CI.
  await page.evaluate(() => window.__game?.sim.advance(4 * 60));
  await expect(page.getByText('Dovana sunkėja: greitis 92 %')).toBeVisible();

  await expect(action).toContainText(/Padėti/);
  await interact();
  await expect(page.getByText(/Dovana sunkėja/)).toBeHidden();
  await expect(action).toContainText(/Paimti/);
  await interact();
  await expect(page.getByText('Dovana sunkėja: greitis 92 %')).toBeVisible();

  await page.evaluate(() => {
    const game = window.__game;
    const sleigh = [...(game?.sim.interactions.all() ?? [])].find(
      (i) => i.id === 'trukdis-16/gift:deliver',
    );
    if (!game || !sleigh) throw new Error('no sleigh');
    const d = Math.hypot(sleigh.x, sleigh.z) || 1;
    game.teleport(sleigh.x - (sleigh.x / d) * 1.1, sleigh.z - (sleigh.z / d) * 1.1);
  });
  await expect(action).toContainText(/Įteikti/);
  await interact();
  await expect(page.getByText('Dovana rogėse – prakeiksmas nuimtas!')).toBeVisible();
  await expect(page.getByText(/Dovana sunkėja/)).toBeHidden();

  await page.evaluate(() => window.__game?.sim.rules.deactivate('trukdis-16'));
  await expect(page.getByText('Dovana rogėse – prakeiksmas nuimtas!')).toHaveCount(0);
  expect(errors).toEqual([]);
}
