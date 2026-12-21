import { expect, type Locator, type Page } from '@playwright/test';

/**
 * The catalogue trial of #8 on one device: the storm comes, a mound rises, the elf stands at it
 * and jumps it with the device's own action, and lands on its far side.
 */
export async function jumpMound(
  page: Page,
  tap: (button: Locator) => Promise<void>,
  interact: () => Promise<void>,
): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?seed=12345&debug=1');
  await tap(page.getByRole('button', { name: 'Grinčo trukdžiai' }));
  await tap(page.getByRole('button', { name: 'Išbandyti „Pūga“ 1-ajame gaublyje' }));
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.rules.activeIds())).toEqual(['trukdis-08']);
  const hud = page.getByText('Pūga! Kauburius peršok');
  await expect(hud).toBeHidden();
  // Stepping the sim directly keeps this independent of how fast software WebGL renders on CI.
  await page.evaluate(() => window.__game?.sim.advance(8 * 60 + 100));
  await expect(hud).toBeVisible();
  const side = await page.evaluate(() => {
    const game = window.__game;
    // A mound with nothing else to use beside it (a lamp's „Uždegti“ would be nearer).
    const lone = () => {
      const all = [...(game?.sim.interactions.all() ?? [])].filter((i) => i.enabled());
      return all.find(
        (i) =>
          i.id.startsWith('trukdis-08/mound:') &&
          all.every((o) => o === i || Math.hypot(o.x - i.x, o.z - i.z) > 2.6),
      );
    };
    let it = lone();
    for (let i = 0; i < 60 * 90 && !it; i++) {
      game?.sim.advance(1);
      it = lone();
    }
    if (!game || !it) throw new Error('no mound');
    // Stand on the mound's side towards the middle of the globe, just inside jumping reach.
    const d = Math.hypot(it.x, it.z) || 1;
    const x = it.x - (it.x / d) * 1.15;
    const z = it.z - (it.z / d) * 1.15;
    game.teleport(x, z);
    return { mx: it.x, mz: it.z, x, z };
  });
  await expect(page.locator('.touch-action, .hud-prompt').first()).toContainText(/Peršokti/);
  await interact();
  await expect
    .poll(() => page.evaluate(() => window.__game?.sim.hop === null && window.__game.sim.player))
    .toBeTruthy();
  const landed = await page.evaluate(() => {
    const p = window.__game?.sim.player;
    return p ? { x: p.x, z: p.z } : null;
  });
  if (!landed) throw new Error('no player');
  // The far side: before and after point away from the mound in opposite directions.
  const dot = (landed.x - side.mx) * (side.x - side.mx) + (landed.z - side.mz) * (side.z - side.mz);
  expect(dot).toBeLessThan(0);
  await page.evaluate(() => window.__game?.sim.rules.deactivate('trukdis-08'));
  await expect(hud).toHaveCount(0);
  expect(errors).toEqual([]);
}
