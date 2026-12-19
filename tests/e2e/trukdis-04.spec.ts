import { expect, test, type Page } from '@playwright/test';
import { screenToWorld } from '../../src/input/iso';

/** Stands the elf on the first reversed sign and lets the sim see it step on. */
async function stepOnSign(page: Page): Promise<void> {
  await page.evaluate(() => {
    const game = window.__game;
    if (!game) throw new Error('no test api');
    const zone = game.sim.zones.all('reversed-sign')[0];
    if (zone?.shape.kind !== 'tiles') throw new Error('no sign');
    const p = game.sim.world.grid.pos(zone.shape.tiles[0] ?? -1);
    const c = game.sim.world.grid.tileCenter(p.x, p.z);
    game.teleport(c.x, c.z);
    game.sim.advance(1);
  });
}

/** Holds D and returns how far the elf went along screen right (negative = went left). */
async function walkRight(page: Page): Promise<number> {
  const before = await page.evaluate(() => {
    const g = window.__game;
    if (!g) throw new Error('no test api');
    return { x: g.sim.player.x, z: g.sim.player.z, a: g.cameraAzimuth };
  });
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(300);
  await page.keyboard.up('KeyD');
  const after = await page.evaluate(() => {
    const p = window.__game?.sim.player;
    if (!p) throw new Error('no test api');
    return { x: p.x, z: p.z };
  });
  const r = screenToWorld(1, 0, before.a);
  return (after.x - before.x) * r.x + (after.z - before.z) * r.z;
}

test('#4 Apversti ženklai: a sign swaps left and right for 5 s, then it all comes back', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  // Not in the forest since #11 took its slot: the pinned trial runs it alone in globe 1.
  await page.goto('./?seed=12345&debug=1&curse=trukdis-04');
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await expect(page.locator('.hud-curses')).toContainText('Apversti ženklai');
  const hud = page.getByText(/Kairė ↔ dešinė!/);
  await expect(hud).toBeHidden();

  await stepOnSign(page);
  await expect(hud).toBeVisible();
  expect(await walkRight(page)).toBeLessThan(-0.2);

  // Stepping the sim directly keeps this independent of how fast software WebGL renders on CI.
  await page.evaluate(() => window.__game?.sim.advance(300));
  await expect(hud).toBeHidden();
  expect(await walkRight(page)).toBeGreaterThan(0.2);

  await page.evaluate(() => {
    window.__game?.sim.rules.deactivate('trukdis-04');
  });
  expect(await page.evaluate(() => window.__game?.sim.zones.all('reversed-sign').length)).toBe(0);
  expect(errors).toEqual([]);
});
