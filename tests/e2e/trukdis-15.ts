import { expect, type Page } from '@playwright/test';

declare global {
  interface Window {
    __lit?: number[];
    __stopLit?: boolean;
  }
}

/**
 * The catalogue trial of #15 on one device: walk up to the enchanted spruces, watch which light up
 * (read off the lit bulbs, as the player sees them), touch them in that order with the device's own
 * action, and the next, longer show begins.
 */
export async function repeatTrees(
  page: Page,
  tap: (name: string) => Promise<void>,
  interact: () => Promise<void>,
): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?seed=12345&debug=1');
  await tap('Grinčo trukdžiai');
  await tap('Išbandyti „Užburtos eglės“ 1-ajame gaublyje');
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.rules.activeIds())).toEqual(['trukdis-15']);
  await expect(page.locator('.hud-indicator', { hasText: 'Įsimink' })).toHaveCount(0);

  await page.evaluate(() => {
    const game = window.__game;
    if (!game) throw new Error('no test api');
    const scene = game.gameScene() as {
      getObjectByName(n: string): { material: { emissiveIntensity: number } } | undefined;
    };
    window.__lit = [];
    window.__stopLit = false;
    let last = -1;
    const loop = () => {
      let now = -1;
      for (let i = 0; i < 4; i++) {
        const m = scene.getObjectByName(`Enchanted_Tree_Lights_${i}`);
        if (m && m.material.emissiveIntensity > 1) now = i;
      }
      if (now !== last && now >= 0) window.__lit?.push(now);
      last = now;
      if (!window.__stopLit) requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    const tree = [...game.sim.interactions.all()].find((i) => i.id === 'trukdis-15/tree:0');
    if (!tree) throw new Error('no enchanted tree');
    game.teleport(tree.x, tree.z);
  });
  await expect(page.getByText('Įsimink, kaip mirksi eglės (2)')).toBeVisible();
  await expect(page.getByText('Paliesk egles ta pačia tvarka: 0/2')).toBeVisible({
    timeout: 10_000,
  });
  const order = await page.evaluate(() => {
    window.__stopLit = true;
    return window.__lit ?? [];
  });
  expect(order).toHaveLength(2);

  for (const [k, i] of order.entries()) {
    await page.evaluate((i) => {
      const game = window.__game;
      const tree = [...(game?.sim.interactions.all() ?? [])].find(
        (it) => it.id === `trukdis-15/tree:${i}`,
      );
      if (!game || !tree) throw new Error('no tree');
      game.teleport(tree.x, tree.z);
    }, i);
    await expect(page.locator('.touch-action, .hud-prompt').first()).toContainText(/Paliesti/);
    await interact();
    if (k === 0) await expect(page.getByText('Paliesk egles ta pačia tvarka: 1/2')).toBeVisible();
  }
  await expect(page.getByText('Įsimink, kaip mirksi eglės (3)')).toBeVisible();

  await page.evaluate(() => window.__game?.sim.rules.deactivate('trukdis-15'));
  await expect(page.getByText('Įsimink, kaip mirksi eglės (3)')).toHaveCount(0);
  expect(errors).toEqual([]);
}
