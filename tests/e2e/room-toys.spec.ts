import { expect, test, type Page } from '@playwright/test';
import type { ToyId } from '../../src/room/toys';

async function openRoom(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  return errors;
}

async function toyPos(page: Page, toy: ToyId): Promise<{ x: number; y: number }> {
  const pos = await page.evaluate((t) => window.__game?.toyScreenPos(t) ?? null, toy);
  if (!pos) throw new Error(`${toy} cannot be clicked on screen`);
  return pos;
}

async function toys(page: Page) {
  return page.evaluate(() => window.__game?.roomToys() ?? null);
}

test.describe('menu room toys', () => {
  test.use({ viewport: { width: 1600, height: 900 } });

  test('clicks put out the fire, draw the curtains, light the tree differently', async ({
    page,
  }) => {
    const errors = await openRoom(page);
    expect(await toys(page)).toMatchObject({
      fireOn: true,
      curtainsClosed: false,
      tree: 'steady',
    });

    const fire = await toyPos(page, 'fire');
    await page.mouse.move(fire.x, fire.y);
    await expect
      .poll(() => page.evaluate(() => document.querySelector('canvas')?.style.cursor))
      .toBe('pointer');
    await page.mouse.click(fire.x, fire.y);
    const curtains = await toyPos(page, 'curtains');
    await page.mouse.click(curtains.x, curtains.y);
    const tree = await toyPos(page, 'tree');
    await page.mouse.click(tree.x, tree.y);
    const present = await toyPos(page, 'present1');
    await page.mouse.click(present.x, present.y);

    expect(await toys(page)).toMatchObject({
      fireOn: false,
      curtainsClosed: true,
      tree: 'twinkle',
      presentHops: 1,
    });
    // A toy is not a menu item: nothing opened, still in the menu.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await page.evaluate(() => window.__game?.state)).toBe('Menu');
    expect(errors).toEqual([]);
  });

  test('drawn curtains hide the globes; Play opens them on the way in', async ({ page }) => {
    await openRoom(page);
    const curtains = await toyPos(page, 'curtains');
    await page.mouse.click(curtains.x, curtains.y);
    await page.waitForTimeout(1500);
    const globe = await page.evaluate(() => window.__game?.globeScreenPos(0) ?? null);
    if (!globe) throw new Error('globe 0 is not on screen');
    // While the cloth still covers the globe, repeated clicks can only open the curtains.
    await page.mouse.dblclick(globe.x, globe.y);
    expect(await page.evaluate(() => window.__game?.state)).toBe('Menu');
    expect((await toys(page))?.curtainsClosed).toBe(false);

    const openCurtains = await toyPos(page, 'curtains');
    await page.mouse.click(openCurtains.x, openCurtains.y);
    expect((await toys(page))?.curtainsClosed).toBe(true);
    await page.getByRole('button', { name: 'Žaisti' }).click();
    expect((await toys(page))?.curtainsClosed).toBe(false);
    await page.waitForFunction(() => window.__game?.state === 'Playing');
  });

  test('three quick knocks on the window bring the Grinch to look in', async ({ page }) => {
    await openRoom(page);
    const glass = await toyPos(page, 'window');
    for (let i = 0; i < 3; i++) await page.mouse.click(glass.x, glass.y);
    expect((await toys(page))?.eyesShown).toBe(1);
  });

  test('toys do not react during the fly-in', async ({ page }) => {
    await openRoom(page);
    const fire = await toyPos(page, 'fire');
    await page.getByRole('button', { name: 'Žaisti' }).click();
    await page.waitForFunction(() => window.__game?.state === 'TransitionIn');
    await page.mouse.click(fire.x, fire.y);
    // The click skips the fly-in; it must not toggle the fire behind the snow.
    expect((await toys(page))?.fireOn).toBe(true);
  });
});

test.describe('menu room toys on a phone', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('a tap plays with a toy', async ({ page }) => {
    const errors = await openRoom(page);
    const tree = await toyPos(page, 'tree');
    await page.touchscreen.tap(tree.x, tree.y);
    await expect.poll(async () => (await toys(page))?.tree).toBe('twinkle');
    expect(errors).toEqual([]);
  });
});
