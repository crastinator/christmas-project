import { expect, test } from '@playwright/test';
import { solveGlade } from './trukdis-15';

test('#15 Užburtos eglės: the glade is found, left, watched twice and solved with the keyboard', async ({
  page,
}) => {
  test.slow();
  await solveGlade(page, {
    tap: (target) => target.click(),
    act: () => page.keyboard.press('Space'),
    replay: () => page.keyboard.press('KeyR'),
    leave: () => page.keyboard.press('Escape'),
  });
});

test('#15 Užburtos eglės: only the main mouse button presses the buttons of a scene', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?seed=12345&debug=1');
  await page.getByRole('button', { name: 'Grinčo trukdžiai' }).click();
  await page.getByRole('button', { name: 'Išbandyti „Užburtos eglės“ 1-ajame gaublyje' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  const stage = () => page.evaluate(() => window.__game?.sim.stage?.mode ?? null);
  await page.evaluate(() => {
    const centre = window.__game?.sim.world.sites?.glade.centre;
    if (centre) window.__game?.teleport(centre.x, centre.z);
  });
  await expect.poll(stage).toBe('scene');
  const skip = page.getByRole('button', { name: 'Praleisti' });
  await skip.click({ button: 'right' });
  const tick = await page.evaluate(() => window.__game?.sim.clock.tick ?? 0);
  await page.waitForFunction((t) => (window.__game?.sim.clock.tick ?? 0) > t + 2, tick);
  expect(await stage()).toBe('scene');
  await skip.click();
  await expect.poll(stage).toBeNull();
});
