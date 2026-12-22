import { expect, type Locator, type Page } from '@playwright/test';

/** The catalogue trial of #11: standing by an enchanted spruce, it freezes and a needle hits. */
export async function needleHit(
  page: Page,
  tap: (button: Locator) => Promise<void>,
): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?seed=12345&debug=1');
  await tap(page.getByRole('button', { name: 'Grinčo trukdžiai' }));
  await tap(page.getByRole('button', { name: 'Išbandyti „Ledo kerai“ 1-ajame gaublyje' }));
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.rules.activeIds())).toEqual(['trukdis-11']);
  const note = page.getByText('Ai! Ledo adata');
  await expect(note).toBeHidden();
  // Stepping the sim directly keeps this independent of how fast software WebGL renders on CI.
  const stunned = await page.evaluate(() => {
    const game = window.__game;
    if (!game) throw new Error('no test api');
    const zone = game.sim.zones.all('ice-spell')[0];
    if (zone?.shape.kind !== 'circle') throw new Error('no enchanted tree');
    const { x, z } = zone.shape;
    const d = Math.hypot(x, z) || 1;
    game.teleport(x - (x / d) * 1.5, z - (z / d) * 1.5);
    for (let i = 0; i < 90; i++) {
      game.sim.advance(1);
      if (game.sim.stats.get('player.moveSpeed', 1) === 0) return true;
    }
    return false;
  });
  expect(stunned).toBe(true);
  await expect(note).toBeVisible();
  // The spruce itself is ice now: the forest's own tree is hidden and the ice stands in its place.
  await expect.poll(() => page.evaluate(iceSpell)).toMatchObject({ iced: 1, hidden: true });
  await page.evaluate(() => window.__game?.sim.rules.deactivate('trukdis-11'));
  await expect(note).toHaveCount(0);
  // Switched off, nothing of the spell is left and every tree is back.
  await expect.poll(() => page.evaluate(iceSpell)).toEqual({ iced: 0, hidden: false, meshes: 0 });
  expect(errors).toEqual([]);
}

/** The spell's meshes, how many spruces are drawn as ice, and whether the forest hides trees. */
function iceSpell(): { iced: number; hidden: boolean; meshes: number } {
  type Mesh = {
    name: string;
    count: number;
    isInstancedMesh?: boolean;
    parent: { name: string } | null;
    instanceMatrix: { array: ArrayLike<number> };
  };
  const scene = window.__game?.gameScene() as { traverse(fn: (o: Mesh) => void): void };
  const out = { iced: 0, hidden: false, meshes: 0 };
  scene.traverse((o) => {
    if (!o.isInstancedMesh) return;
    if (o.name.startsWith('Ice_Spell')) out.meshes++;
    if (o.name.startsWith('Ice_Spell_Ice_Fir')) out.iced += o.count;
    if (!o.parent?.name.startsWith('Fir_')) return;
    for (let i = 0; i < o.count; i++)
      if (o.instanceMatrix.array[i * 16 + 5] === 0) out.hidden = true;
  });
  return out;
}
