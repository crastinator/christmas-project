import { expect, test, type Page } from '@playwright/test';

const SAVE = 'supurtytos-kaledos.save.v1';

async function openRoom(page: Page, completed: string[]): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?seed=12345&debug=1');
  await page.evaluate(
    ([key, done]) => {
      if (done.length === 0) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify({ version: 1, completed: done }));
    },
    [SAVE, completed] as const,
  );
  await page.reload();
  await page.waitForFunction(() => window.__game?.roomReady === true);
  return errors;
}

test('desktop: the lakes stay enchanted until the forest is done', async ({ page }) => {
  await openRoom(page, []);
  const pos = await page.evaluate(() => window.__game?.globeScreenPos(1));
  if (!pos) throw new Error('no globe 2 on the sill');
  await page.mouse.move(pos.x, pos.y);
  await expect(page.locator('.room-tooltip')).toHaveText('Užšalę ežerai – dar užburta');
  await page.mouse.click(pos.x, pos.y);
  expect(await page.evaluate(() => window.__game?.state)).toBe('Menu');
});

test('desktop: after the forest a click on the lakes globe flies into it', async ({ page }) => {
  const errors = await openRoom(page, ['forest']);
  const pos = await page.evaluate(() => window.__game?.globeScreenPos(1));
  if (!pos) throw new Error('no globe 2 on the sill');
  await page.mouse.click(pos.x, pos.y);
  await page.waitForFunction(() => window.__game?.state === 'Playing', null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__game?.sim.world.theme)).toBe('lakes');
  expect(await page.evaluate(() => window.__game?.sim.globeIndex)).toBe(2);
  // The pause card's way back leads to the campfire here.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Grįžti prie laužo' })).toBeVisible();
  await page.getByRole('button', { name: 'Grįžti prie laužo' }).click();
  expect(errors).toEqual([]);
});

test('desktop: the boat is drawn and a slow hit reveals only the first crack', async ({ page }) => {
  const errors = await openRoom(page, ['forest']);
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  const names = await page.evaluate(() => {
    const scene = window.__game?.gameScene() as { getObjectByName(n: string): unknown } | undefined;
    return ['Shelter', 'Campfire', 'Ice_Sheet', 'Aurora', 'Ice_Block', 'Letter', 'Boat'].filter(
      (n) => scene?.getObjectByName(n) !== undefined,
    );
  });
  expect(names).toEqual([
    'Shelter',
    'Campfire',
    'Ice_Sheet',
    'Aurora',
    'Ice_Block',
    'Letter',
    'Boat',
  ]);
  const cracks = () =>
    page.evaluate(() => {
      const scene = window.__game?.gameScene() as
        { getObjectByName(name: string): { visible: boolean } | undefined } | undefined;
      return ['Ice_Crack_1', 'Ice_Crack_2'].map((name) => scene?.getObjectByName(name)?.visible);
    });
  expect(await cracks()).toEqual([false, false]);
  // A slow bump only cracks a block; the toast says to speed up.
  await page.evaluate(() => {
    const g = window.__game;
    const b = g?.sim.goals?.runtime('break')?.state.blocks[0];
    if (!g || !b) return;
    for (const a of [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (k / 8) * Math.PI * 2)) {
      g.teleport(b.x + Math.cos(a) * 1.3, b.z + Math.sin(a) * 1.3);
      for (let t = 0; t < 60 && b.cracks === 0; t++) {
        g.sim.tick({ moveX: -Math.cos(a) * 0.3, moveZ: -Math.sin(a) * 0.3 });
      }
      if (b.cracks > 0) break;
    }
  });
  await expect(page.locator('.hud-toasts')).toContainText('Tuk!');
  await expect.poll(cracks).toEqual([true, false]);
  expect(errors).toEqual([]);
});
