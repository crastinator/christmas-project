import { expect, test } from '@playwright/test';
import { playWholeGlobe } from './playthrough';

test('desktop: three globes and memories, then a fresh run', async ({ page }) => {
  test.slow();
  await playWholeGlobe(
    page,
    (p) => p.keyboard.press('Space'),
    (p, target) => (target ?? p.getByRole('button', { name: 'Žaisti' })).click(),
  );
});

test('desktop: Esc pauses; „Grįžti prie eglės“ returns the elf to the start', async ({ page }) => {
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await page.evaluate(() => {
    window.__game?.teleport(4, 4);
  });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__game?.state === 'Paused');
  await page.getByRole('button', { name: 'Grįžti prie eglės' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  const pos = await page.evaluate(() => window.__game?.sim.player);
  const spawn = await page.evaluate(() => window.__game?.sim.world.spawn);
  test.expect(pos?.x).toBeCloseTo(spawn?.x ?? NaN, 3);
  test.expect(pos?.z).toBeCloseTo(spawn?.z ?? NaN, 3);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Į meniu' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Menu', null, { timeout: 30_000 });
  // Leaving early saves nothing.
  test
    .expect(await page.evaluate(() => localStorage.getItem('supurtytos-kaledos.save.v1')))
    .toBeNull();
});

test('desktop: the curses’ objects are in the level on the first run and on a new run', async ({
  page,
}) => {
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  for (let run = 0; run < 2; run++) {
    await page.getByRole('button', { name: 'Žaisti' }).click();
    await page.waitForFunction(() => window.__game?.state === 'Playing');
    // The forest's curses (#11 ice, #15 lights, #18 dog) are drawn, not just simulated.
    expect(await page.evaluate(() => window.__game?.ruleObjects())).toBeGreaterThanOrEqual(4);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Į meniu' }).click();
    await page.waitForFunction(() => window.__game?.state === 'Menu', null, { timeout: 30_000 });
  }
});

test('desktop: quitting from pause right after the 3rd shard still counts the globe', async ({
  page,
}) => {
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await page.evaluate(() => {
    window.__game?.debug.solveAll();
  });
  await expect(page.locator('.hud-shards')).toHaveText(/Šukės 3\/3/);
  // Within the short wait before the fly-out.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Į meniu' }).click();
  await expect(page.getByRole('dialog', { name: /Prisiminimas I/ })).toBeVisible({
    timeout: 30_000,
  });
  expect(
    JSON.parse(
      (await page.evaluate(() => localStorage.getItem('supurtytos-kaledos.save.v1'))) ?? '{}',
    ),
  ).toEqual({ version: 1, completed: ['forest'] });
});

test('desktop: a catalogue trial is practice and does not complete globe 1', async ({ page }) => {
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Grinčo trukdžiai' }).click();
  await page.getByRole('button', { name: 'Išbandyti „Klampios pusnys“ 1-ajame gaublyje' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await page.evaluate(() => {
    window.__game?.debug.solveAll();
  });
  await expect(page.locator('.hud-shards')).toHaveText(/Šukės 3\/3/);
  await page.waitForFunction(() => window.__game?.state === 'Menu', null, { timeout: 30_000 });
  expect(await page.evaluate(() => localStorage.getItem('supurtytos-kaledos.save.v1'))).toBeNull();
});

test('desktop: a key held from play does not skip the fly-out; a fresh press does', async ({
  page,
}) => {
  test.slow();
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await page.evaluate(() => {
    window.__game?.debug.solveAll();
  });
  await page.waitForFunction(() => window.__game?.state === 'TransitionOut', null, {
    timeout: 30_000,
  });
  // Past the first moment (2.6 s flight, p from 1 down to 0): auto-repeat of an arrow key the
  // player kept holding while walking onto the last shard must not jump the flight to its end.
  await page.waitForFunction(() => (window.__game?.flyProgress ?? 1) < 0.7, null, {
    timeout: 30_000,
  });
  const after = await page.evaluate(() => {
    for (let i = 0; i < 8; i++) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', repeat: true }));
    }
    return window.__game?.flyProgress ?? null;
  });
  expect(after).toBeGreaterThan(0.3);
  // A fresh press skips to the windowsill.
  await page.keyboard.press('KeyX');
  await page.waitForFunction(() => window.__game?.state === 'Sill', null, { timeout: 30_000 });
});
