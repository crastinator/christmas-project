import { expect, test, type Page } from '@playwright/test';

/** A one-finger drag through CDP touch events (Playwright's touchscreen can only tap). */
async function drag(page: Page, from: [number, number], to: [number, number], holdMs: number) {
  const cdp = await page.context().newCDPSession(page);
  const point = (x: number, y: number) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(...from) });
  for (let i = 1; i <= 5; i++) {
    const x = from[0] + ((to[0] - from[0]) * i) / 5;
    const y = from[1] + ((to[1] - from[1]) * i) / 5;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(x, y) });
  }
  await page.waitForTimeout(holdMs);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

async function playerPos(page: Page): Promise<{ x: number; z: number }> {
  return page.evaluate(() => {
    const p = window.__game?.sim.player;
    if (!p) throw new Error('no test api');
    return { x: p.x, z: p.z };
  });
}

test('phone: the menu fits, touch controls appear in play and the stick walks the elf', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.goto('./?seed=12345&debug=1');

  const viewport = page.viewportSize() ?? { width: 0, height: 0 };
  const card = await page.locator('.menu-card').boundingBox();
  expect(card).not.toBeNull();
  expect((card?.y ?? 0) + (card?.height ?? 0)).toBeLessThanOrEqual(viewport.height);
  await expect(page.getByText('Vilk pirštu bet kur')).toBeVisible();
  await expect(page.locator('.touch-controls')).toBeHidden();

  await page.getByRole('button', { name: 'Žaisti' }).tap();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await expect(page.locator('.touch-controls')).toBeVisible();

  const start = await playerPos(page);
  const cx = viewport.width / 2;
  const cy = viewport.height / 2;
  await drag(page, [cx, cy], [cx + 80, cy], 500);
  const afterRight = await playerPos(page);
  const first = { x: afterRight.x - start.x, z: afterRight.z - start.z };
  expect(Math.hypot(first.x, first.z)).toBeGreaterThan(0.5);

  // Released stick: the elf stops.
  await page.waitForTimeout(200);
  const rest = await playerPos(page);
  await page.waitForTimeout(300);
  const still = await playerPos(page);
  expect(Math.hypot(still.x - rest.x, still.z - rest.z)).toBeLessThan(0.05);

  // After a camera turn the same swipe walks a different world direction.
  await page.getByRole('button', { name: 'Sukti kamerą į dešinę' }).tap();
  await page.waitForTimeout(800);
  const before = await playerPos(page);
  await drag(page, [cx, cy], [cx + 80, cy], 500);
  const after = await playerPos(page);
  const second = { x: after.x - before.x, z: after.z - before.z };
  const cos =
    (first.x * second.x + first.z * second.z) /
    (Math.hypot(first.x, first.z) * Math.hypot(second.x, second.z));
  expect(cos).toBeLessThan(0.5);

  // The curse box opens its descriptions on tap.
  const desc = page.locator('.hud-curses li span').first();
  await expect(desc).toBeHidden();
  await page.locator('.hud-curses').tap();
  await expect(desc).toBeVisible();

  expect(errors).toEqual([]);
});

test('phone: the fly-in can be skipped with a tap', async ({ page }) => {
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  const globe = await page.evaluate(() => window.__game?.globeScreenPos(0) ?? null);
  expect(globe).not.toBeNull();
  await page.touchscreen.tap(globe?.x ?? 0, globe?.y ?? 0);
  await page.waitForFunction(() => window.__game?.state === 'TransitionIn');
  await page.touchscreen.tap(10, 10);
  await page.waitForFunction(() => window.__game?.state === 'Playing', null, { timeout: 3000 });
});

test('phone: the fullscreen button enters and leaves fullscreen', async ({ page }) => {
  await page.goto('./?seed=12345&debug=1');
  const enter = page.getByRole('button', { name: 'Visu ekranu' });
  await expect(enter).toBeVisible();
  await enter.tap();
  await page.waitForFunction(() => document.fullscreenElement !== null);
  const exit = page.getByRole('button', { name: 'Išeiti iš viso ekrano' });
  await expect(exit).toBeVisible();
  await exit.tap();
  await page.waitForFunction(() => document.fullscreenElement === null);
  // The tap on the button must not start the game behind it.
  expect(await page.evaluate(() => window.__game?.state)).toBe('Menu');
});
