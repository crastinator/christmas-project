import { expect, test, type Page } from '@playwright/test';
import { openMemory } from './memory';

const state = (page: Page) => page.evaluate(() => window.__game?.state);
const seek = (page: Page, time: number) =>
  page.evaluate((t) => {
    window.__game?.seekMemory(t);
  }, time);

/** From the menu into the bridges globe with a real click, solved, and out to the sill. */
async function finishBridges(page: Page): Promise<void> {
  // The picture shifts while the menu card comes in: click once the globe stands still.
  let spot = { x: 0, y: 0 };
  await expect
    .poll(async () => {
      const last = spot;
      spot = (await page.evaluate(() => window.__game?.globeScreenPos(2))) ?? last;
      return Math.hypot(spot.x - last.x, spot.y - last.y);
    })
    .toBeLessThan(0.5);
  await page.mouse.click(spot.x, spot.y);
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await page.evaluate(() => {
    window.__game?.debug.solveAll();
  });
  await page.waitForFunction(() => window.__game?.state === 'Sill', null, { timeout: 60_000 });
}

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`memory III plays through its places and returns to the room (motion: ${motion})`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: motion });
    const errors = await openMemory(page, 3);
    const line = page.locator('.cutscene-line');
    await seek(page, 6);
    await expect(line).toContainText('laiškas nutūpė ant Kalėdų Senelio stalo');
    await seek(page, 18);
    await expect(line).toContainText('Ledinio kalno jame nebuvo');
    await seek(page, 26);
    await expect(line).toContainText('kyšojo pageltęs laiško kampelis');
    await seek(page, 28.9);
    await page.waitForFunction(() => window.__game?.state === 'Menu');
    await expect(page.locator('.cutscene')).toBeHidden();
    // The cave is the next globe.
    expect(await page.evaluate(() => window.__game?.pulsingGlobes())).toEqual([3]);
    expect(errors).toEqual([]);
  });
}

test('Esc in the study fifty years ago goes straight back to the room', async ({ page }) => {
  await openMemory(page, 3);
  await seek(page, 17);
  await page.mouse.click(300, 300);
  expect(await state(page)).toBe('Memory');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  await expect(page.getByRole('button', { name: 'Žaisti' })).toBeVisible();
});

test('memory III plays by itself only the first time the bridges are finished', async ({
  page,
}) => {
  test.slow();
  await page.goto('./?seed=12345&debug=1');
  await page.evaluate(() => {
    localStorage.setItem(
      'supurtytos-kaledos.save.v1',
      JSON.stringify({ version: 1, completed: ['forest', 'lakes'] }),
    );
  });
  await page.reload();
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await finishBridges(page);
  await page.waitForFunction(() => window.__game?.state === 'Memory', null, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Praleisti sceną' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Menu');

  await finishBridges(page);
  await page.waitForFunction(() => window.__game?.state !== 'Sill', null, { timeout: 30_000 });
  expect(await state(page)).toBe('Menu');
});
