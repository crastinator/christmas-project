import { expect, test, type Page } from '@playwright/test';
import { expectFlyInSkip, openFlyInMenu } from './flyIn';

async function openMenu(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  return errors;
}

async function globePos(page: Page, index: number): Promise<{ x: number; y: number }> {
  const pos = await page.evaluate((i) => window.__game?.globeScreenPos(i) ?? null, index);
  if (!pos) throw new Error(`globe ${index} is not on screen`);
  return pos;
}

test('menu room: buttons, curse catalog and About; HUD hidden until play', async ({ page }) => {
  const errors = await openMenu(page);
  await expect(page.getByRole('button', { name: 'Žaisti' })).toBeFocused();
  await expect(page.locator('.hud')).toBeHidden();

  await page.getByRole('button', { name: 'Grinčo trukdžiai' }).click();
  const catalog = page.getByRole('dialog', { name: 'Grinčo trukdžiai' });
  await expect(catalog).toContainText('#1 Klampios pusnys');
  await page.keyboard.press('Escape');
  await expect(catalog).toBeHidden();

  await page.getByRole('button', { name: 'Apie' }).click();
  const about = page.getByRole('dialog', { name: 'Apie' });
  await expect(about).toContainText('Šiaudinukas');
  await about.getByRole('button', { name: 'Uždaryti' }).click();
  await expect(about).toBeHidden();
  expect(errors).toEqual([]);
});

test('the letter uses a local font and settings return focus after a dialog', async ({ page }) => {
  const errors = await openMenu(page);
  await expect(page.getByRole('heading', { name: 'Supurtytos Kalėdos' })).toBeVisible();
  const faces = await page.evaluate(async () => {
    const loaded = await document.fonts.load('700 28px "Šiaurės paštas"', 'ĄČĘĖĮŠŲŪŽ');
    return loaded.map((face) => face.status);
  });
  expect(faces).toEqual(['loaded']);
  const settings = page.getByRole('button', { name: 'Nustatymai' });
  await settings.press('Enter');
  await expect(settings).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('button', { name: 'Grafika' }).click();
  const panel = page.getByRole('dialog', { name: 'Grafika' });
  await expect(panel.getByRole('radio')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(settings).toBeFocused();
  await expect(settings).toHaveAttribute('aria-expanded', 'false');
  await settings.press('Space');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('slider')).toBeHidden();
  expect(errors).toEqual([]);
});

test('a click that closes the settings does not start the globe behind them', async ({ page }) => {
  await openMenu(page);
  const settings = page.getByRole('button', { name: 'Nustatymai' });
  const globe = await globePos(page, 0);
  await settings.click();
  const free = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y) instanceof HTMLCanvasElement,
    globe,
  );
  expect(free).toBe(true);
  await page.mouse.click(globe.x, globe.y);
  await expect(settings).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => window.__game?.state)).toBe('Menu');
  await page.mouse.click(globe.x, globe.y);
  await page.waitForFunction(() => window.__game?.state !== 'Menu');
});

for (const [width, height] of [
  [1280, 720],
  [1366, 768],
  [1600, 900],
  [1920, 1080],
] as const) {
  test(`${width}×${height}: the menu letter fits and leaves the clock clickable`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openMenu(page);
    await page.waitForFunction(() => window.__game?.roomReady === true);
    const card = await page.locator('.menu-card').boundingBox();
    if (!card) throw new Error('Missing menu card');
    expect(card.y + card.height).toBeLessThanOrEqual(height);
    const clock = await page.evaluate(() => window.__game?.toyScreenPos('clock') ?? null);
    if (!clock) throw new Error('Missing clock');
    await page.mouse.move(clock.x, clock.y);
    await expect(page.locator('.room-tooltip')).toContainText('Iki vidurnakčio liko');
  });
}

test('hovering the first globe names it; a locked globe does not start the game', async ({
  page,
}) => {
  await openMenu(page);
  const first = await globePos(page, 0);
  await page.mouse.move(first.x, first.y);
  await expect(page.locator('.room-tooltip')).toContainText('Užburtas eglių miškas');

  const locked = await globePos(page, 3);
  await page.mouse.click(locked.x, locked.y);
  await expect(page.locator('.room-tooltip')).toContainText('Grinčo ola – dar užburta');
  expect(await page.evaluate(() => window.__game?.state)).toBe('Menu');
});

test('clicking the first globe flies in through the snow and starts the game', async ({ page }) => {
  await openMenu(page);
  const first = await globePos(page, 0);
  await page.mouse.click(first.x, first.y);
  await page.waitForFunction(() => window.__game?.state === 'TransitionIn');
  await expect(page.locator('.menu')).toBeHidden();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await expect(page.locator('.hud')).toBeVisible();
  await expect(page.locator('.snow-curtain')).toBeHidden();
});

test('the fly-in can be skipped', async ({ page }) => {
  await openFlyInMenu(page);
  await page.getByRole('button', { name: 'Žaisti' }).click({ force: true });
  await expectFlyInSkip(page, () => page.keyboard.press('Space'));
});

test('reduced motion: the camera stays on the room shot while the snow covers it', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openMenu(page);
  // Sample every frame inside the page: the short transition can end before a test round-trip.
  await page.evaluate(() => {
    const w = window as unknown as { __heights: number[] };
    w.__heights = [];
    const sample = (): void => {
      const g = window.__game;
      if (g?.state === 'TransitionIn') w.__heights.push(g.roomCamera().y);
      if (g?.state !== 'Playing') requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  const heights = await page.evaluate(
    () => (window as unknown as { __heights: number[] }).__heights,
  );
  expect(heights.length).toBeGreaterThan(0);
  // Regression: it used to jump to the room origin (floor level).
  for (const y of heights) expect(y).toBeGreaterThan(1);
});

test('after a window resize the globes stay left of the menu card', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await openMenu(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(1500);
  const card = await page.locator('.menu-card').boundingBox();
  const last = await globePos(page, 3);
  expect(card).not.toBeNull();
  expect(last.x).toBeLessThan(card?.x ?? 0);
});

test('tall desktop keeps the fourth globe clear of the side card', async ({ page }) => {
  await page.setViewportSize({ width: 1080, height: 1920 });
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const card = document.querySelector('.menu-card');
        const globe = window.__game?.globeScreenPos(3);
        return card && globe ? card.getBoundingClientRect().left - globe.x : -1;
      }),
    )
    .toBeGreaterThan(20);
});

test('an open panel is modal: Shift+Tab cannot reach Play behind it', async ({ page }) => {
  await openMenu(page);
  await page.getByRole('button', { name: 'Apie' }).click();
  const about = page.getByRole('dialog', { name: 'Apie' });
  await expect(about).toBeVisible();
  // Without the fix, three steps back from „Uždaryti“ land on „Žaisti“ (Apie → trukdžiai → Žaisti).
  for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+Tab');
  const focusedInMenu = await page.evaluate(
    () => document.activeElement?.closest('.menu') !== null && document.activeElement !== null,
  );
  expect(focusedInMenu).toBe(false);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__game?.state)).toBe('Menu');
});

test('on a short window every menu button can be reached', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 350 });
  await openMenu(page);
  const card = page.locator('.menu-card');
  const box = await card.boundingBox();
  expect(box?.y ?? -1).toBeGreaterThanOrEqual(0);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(350);
  await page.getByRole('button', { name: 'Apie' }).click();
  await expect(page.getByRole('dialog', { name: 'Apie' })).toBeVisible();
});

test('desktop with a mouse has no fullscreen button (F11 exists)', async ({ page }) => {
  await page.goto('./?seed=12345&debug=1');
  await expect(page.locator('.fullscreen-toggle')).toBeHidden();
});
