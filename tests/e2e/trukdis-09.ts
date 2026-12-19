import { expect, type Locator, type Page } from '@playwright/test';

/** The catalogue trial of #9: once the fog is out, stepping into a cloud puts the elf at the start. */
export async function intoTheFog(
  page: Page,
  tap: (button: Locator) => Promise<void>,
): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?seed=12345&debug=1');
  await tap(page.getByRole('button', { name: 'Grinčo trukdžiai' }));
  await tap(page.getByRole('button', { name: 'Išbandyti „Žalias rūkas“ 1-ajame gaublyje' }));
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.rules.activeIds())).toEqual(['trukdis-09']);
  const note = page.getByText('Žalias rūkas! Atgal į pradžią');
  await expect(note).toBeHidden();
  // Stepping the sim directly keeps this independent of how fast software WebGL renders on CI.
  const where = await page.evaluate(() => {
    const game = window.__game;
    if (!game) throw new Error('no test api');
    game.sim.advance(7 * 60);
    const cloud = game.sim.zones.all('green-fog')[0];
    if (cloud?.shape.kind !== 'circle') throw new Error('no fog');
    game.teleport(cloud.shape.x, cloud.shape.z);
    game.sim.advance(1);
    const p = game.sim.player;
    return { x: p.x, z: p.z, spawn: game.sim.world.spawn };
  });
  expect(where.x).toBe(where.spawn.x);
  expect(where.z).toBe(where.spawn.z);
  await expect(note).toBeVisible();
  await page.evaluate(() => window.__game?.sim.rules.deactivate('trukdis-09'));
  await expect(note).toHaveCount(0);
  const fogInScene = await page.evaluate(() => {
    const scene = window.__game?.gameScene() as
      { getObjectByName(name: string): unknown } | undefined;
    return !!scene?.getObjectByName('Green_Fog');
  });
  expect(fogInScene).toBe(false);
  expect(errors).toEqual([]);
}
