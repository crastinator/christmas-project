import { expect, test, type Page } from '@playwright/test';
import { openMemory, openMenu, openRoom, playMemory, recordBlack } from './memory';

const state = (page: Page) => page.evaluate(() => window.__game?.state);
const seek = (page: Page, time: number) =>
  page.evaluate((t) => {
    window.__game?.seekMemory(t);
  }, time);

/** Where a sill globe is on screen once the camera, back from a scene, has come to rest. */
async function settledGlobe(page: Page, index: number): Promise<{ x: number; y: number }> {
  return page.evaluate(async (i) => {
    let still = 0;
    let last = { x: NaN, y: NaN };
    while (still < 3) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const now = window.__game?.globeScreenPos(i);
      if (!now) throw new Error('no such globe');
      still = Math.hypot(now.x - last.x, now.y - last.y) < 0.5 ? still + 1 : 0;
      last = now;
    }
    return last;
  }, index);
}

/** From the room into the forest globe, solved, and out until the shards have flown. */
async function finishForest(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await page.evaluate(() => {
    window.__game?.debug.solveAll();
  });
  await page.waitForFunction(() => window.__game?.state === 'Sill', null, { timeout: 60_000 });
}

test('memory I plays through its three places and glides back to the room', async ({ page }) => {
  const errors = await openMemory(page);
  const line = page.locator('.cutscene-line');
  await expect(page.locator('.menu-card')).toBeHidden();
  await seek(page, 5);
  await expect(line).toContainText('gyveno mažas žalias vaikas');
  await seek(page, 10.5);
  await expect(line).toContainText('Jos šviesa į kalną niekada neatkeliaudavo');
  await seek(page, 18.3);
  await expect(line).toContainText('Kalėdų Senelis ilgai žiūrėjo pro langą');
  await seek(page, 24.1);
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  await expect(page.locator('.cutscene')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Žaisti' })).toBeVisible();
  // The next globe is the one that pulses.
  expect(await page.evaluate(() => window.__game?.pulsingGlobes())).toEqual([1]);
  expect(errors).toEqual([]);
});

test('Esc in the past goes straight back to the room; a click on the picture does not', async ({
  page,
}) => {
  await openRoom(page);
  // Before the memory starts: its camera glides away at once.
  const room = await page.evaluate(() => window.__game?.roomCamera());
  await playMemory(page);
  await seek(page, 7);
  await page.mouse.click(300, 300);
  expect(await state(page)).toBe('Memory');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  // Not left hanging in the past's coordinates.
  await expect
    .poll(async () => {
      const now = await page.evaluate(() => window.__game?.roomCamera());
      return Math.hypot((now?.x ?? 99) - (room?.x ?? 0), (now?.z ?? 99) - (room?.z ?? 0));
    })
    .toBeLessThan(0.5);
});

test('memory I plays by itself only the first time the forest is finished', async ({ page }) => {
  test.slow();
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await finishForest(page);
  const black = await recordBlack(page);
  await page.waitForFunction(() => window.__game?.state === 'Memory', null, { timeout: 30_000 });
  await expect.poll(async () => (await black()).length).toBeGreaterThan(2);
  // It glides in from the room: not one black frame on the way.
  expect(Math.max(...(await black()))).toBe(0);
  await page.getByRole('button', { name: 'Praleisti sceną' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Menu');

  // The forest again: from the sill straight to the room.
  const spot = await settledGlobe(page, 0);
  await page.mouse.click(spot.x, spot.y);
  await finishForest(page);
  await page.waitForFunction(() => window.__game?.state !== 'Sill', null, { timeout: 30_000 });
  expect(await state(page)).toBe('Menu');
});

test('with reduced motion the memory still plays to its end', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await openMemory(page);
  await seek(page, 7);
  await expect(page.locator('.cutscene-line')).toContainText('Ledinio kalno');
  const black = await recordBlack(page);
  await seek(page, 24.1);
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  // Cut to the room through black: the overlay lifts only once it is fully dark.
  expect((await black()).at(-1)).toBe(1);
  expect(errors).toEqual([]);
});

test('„Žiūrėti“ before the room has loaded plays the memory once it has', async ({ page }) => {
  let deliver = () => {};
  const held = new Promise<void>((resolve) => (deliver = resolve));
  await page.route('**/models/room.glb*', async (route) => {
    await held;
    await route.continue();
  });
  await openMenu(page);
  await page.getByRole('button', { name: 'Istorija' }).click();
  await page.getByRole('button', { name: /Žiūrėti: Prisiminimas I ·/ }).click();
  expect(await state(page)).toBe('Menu');
  deliver();
  await page.waitForFunction(() => window.__game?.state === 'Memory');
});

test('„Istorija“ says so when the room failed to load', async ({ page }) => {
  await page.route('**/models/room.glb*', (route) => route.abort());
  const failed = page.waitForEvent('console', (m) => m.text().includes('Room model failed'));
  await openMenu(page);
  await failed;
  await page.getByRole('button', { name: 'Istorija' }).click();
  await expect(page.locator('.story-list li').nth(1)).toContainText('Nepavyko įkelti');
  await expect(page.getByRole('button', { name: /Žiūrėti: Prisiminimas I ·/ })).toHaveCount(0);
});

test('memory II plays through the letter, the wind and the drawer', async ({ page }) => {
  const errors = await openMemory(page, 2);
  const line = page.locator('.cutscene-line');
  await seek(page, 5);
  await expect(line).toContainText('parašė laišką');
  await seek(page, 11);
  await expect(line).toContainText('laišką jis atidavė vėjui');
  await seek(page, 19.1);
  await expect(line).toContainText('atitraukė stalčių');
  await seek(page, 26.5);
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  await expect(page.getByRole('button', { name: 'Žaisti' })).toBeVisible();
  expect(await page.evaluate(() => window.__game?.pulsingGlobes())).toEqual([2]);
  expect(errors).toEqual([]);
});

test('memory II leaves the study as it was, played out or skipped', async ({ page }) => {
  test.slow();
  const calls = () => page.evaluate(() => window.__game?.renderInfo().calls ?? 0);
  // Otherwise the FPS probe may change the quality, and the draw calls with it, half-way.
  await page.addInitScript(() => {
    localStorage.setItem('kaledos.menu.quality', 'medium');
  });
  // The study before any memory was played in it.
  await openRoom(page, 2);
  await expect.poll(calls).toBeGreaterThan(20);
  await page.waitForTimeout(1500);
  const untouched = await calls();

  await playMemory(page, 2);
  await seek(page, 21.2);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  await expect.poll(calls).toBe(untouched);
  await playMemory(page, 2);
  await seek(page, 26.55);
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  // Once the camera is back at the room shot, nothing extra is drawn.
  await expect.poll(calls).toBe(untouched);
});

test('with reduced motion memory II still plays to its end', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await openMemory(page, 2);
  await seek(page, 14);
  await expect(page.locator('.cutscene-line')).toContainText('užšalusius ežerus');
  await seek(page, 26.5);
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  expect(errors).toEqual([]);
});
