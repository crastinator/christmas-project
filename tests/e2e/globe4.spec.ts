import { expect, test } from '@playwright/test';

const SAVE = 'supurtytos-kaledos.save.v1';

test('the cave opens after the bridges, renders and the lantern melts its curtain', async ({
  page,
}) => {
  test.slow();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((key) => {
    localStorage.setItem(
      key,
      JSON.stringify({ version: 1, completed: ['forest', 'lakes', 'bridges'] }),
    );
  }, SAVE);
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  expect(await page.evaluate(() => window.__game?.pulsingGlobes())).toEqual([3]);
  const globe = await page.evaluate(() => window.__game?.globeScreenPos(3));
  if (!globe) throw new Error('No cave globe');
  await page.mouse.click(globe.x, globe.y);
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.world.theme)).toBe('cave');
  const visible = (name: string) =>
    page.evaluate((n) => {
      const scene = window.__game?.gameScene() as
        { getObjectByName(name: string): { visible: boolean } | undefined } | undefined;
      return scene?.getObjectByName(n)?.visible;
    }, name);
  for (const name of [
    'Cave_Outside',
    'Cave_Mountain',
    'Cave_Peak',
    'Summit_Crown',
    'Old_Campfire',
    'Wall_Torch_0',
    'Big_Lantern',
  ]) {
    expect(await visible(name), name).toBe(true);
  }
  expect(await visible('Cave_Curtain')).toBe(true);
  // The hall is a place of its own: not drawn while the elf is outside.
  expect(await visible('Cave_Inside')).toBe(false);
  await page.evaluate(() => {
    window.__game?.debug.solve('lantern');
  });
  await expect(page.locator('.hud-goals li[data-goal="table"]')).toBeVisible();
  await expect.poll(() => visible('Cave_Curtain'), { timeout: 10_000 }).toBe(false);

  // Into the hall: dark for a moment, then the hall alone, without the mountain or the glass.
  await page.evaluate(() => {
    const s = window.__game?.sim.world.cave;
    if (s) window.__game?.teleport(s.shards.table.x, s.shards.table.z);
  });
  await expect.poll(() => visible('Cave_Inside'), { timeout: 10_000 }).toBe(true);
  expect(await visible('Cave_Outside')).toBe(false);
  expect(await visible('Grinch_Eyes')).toBe(true);
  const veil = page.locator('.screen-veil');
  await expect.poll(() => veil.evaluate((el) => getComputedStyle(el).opacity)).toBe('0');
  // And out again onto the ledge: the mountain is back.
  await page.evaluate(() => {
    const s = window.__game?.sim.world.cave;
    if (s) window.__game?.teleport(s.mouth.x, s.mouth.z);
  });
  await expect.poll(() => visible('Cave_Outside'), { timeout: 10_000 }).toBe(true);
  expect(await visible('Cave_Inside')).toBe(false);
  expect(errors).toEqual([]);
});
