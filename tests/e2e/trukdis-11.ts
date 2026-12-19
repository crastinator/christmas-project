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
  // The ice sits where its spruce stands, also up on a wooded terrace.
  await expect.poll(() => page.evaluate(shellOffsets)).toEqual([0]);
  await page.evaluate(() => window.__game?.sim.rules.deactivate('trukdis-11'));
  await expect(note).toHaveCount(0);
  expect(errors).toEqual([]);
}

/** For every iced spruce, how far (cm) its shell's base is from the spruce's own base. */
function shellOffsets(): number[] {
  type Inst = {
    name: string;
    count: number;
    isInstancedMesh?: boolean;
    instanceMatrix: { array: ArrayLike<number> };
  };
  const scene = window.__game?.gameScene() as {
    getObjectByName(n: string): Inst | undefined;
    traverse(fn: (o: Inst) => void): void;
  };
  const shells = scene.getObjectByName('Ice_Spell_Shells');
  if (!shells) return [];
  /** Instance i's position and x scale, read straight from the matrix buffer. */
  const at = (o: Inst, i: number) => {
    const e = o.instanceMatrix.array;
    return {
      s: e[i * 16] ?? 0,
      x: e[i * 16 + 12] ?? 0,
      y: e[i * 16 + 13] ?? 0,
      z: e[i * 16 + 14] ?? 0,
    };
  };
  const others: { x: number; y: number; z: number }[] = [];
  scene.traverse((o) => {
    if (!o.isInstancedMesh || o.name.startsWith('Ice_Spell')) return;
    for (let i = 0; i < o.count; i++) others.push(at(o, i));
  });
  const out = new Set<number>();
  for (let i = 0; i < shells.count; i++) {
    const shell = at(shells, i);
    if (shell.s === 0) continue;
    const tree = others.find(
      (o) => Math.abs(o.x - shell.x) < 1e-3 && Math.abs(o.z - shell.z) < 1e-3,
    );
    // The level view sinks each spruce 5 cm into the snow.
    if (tree) out.add(Math.round((shell.y - tree.y - 0.05) * 100));
  }
  return [...out];
}
