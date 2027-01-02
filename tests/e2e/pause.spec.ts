import { expect, test, type Page } from '@playwright/test';

const tick = (page: Page) => page.evaluate(() => window.__game?.sim.clock.tick ?? -1);
const playerPos = (page: Page) =>
  page.evaluate(() => {
    const p = window.__game?.sim.player;
    if (!p) throw new Error('no test api');
    return { x: p.x, z: p.z };
  });
const state = (page: Page) => page.evaluate(() => window.__game?.state);

test('Esc pauses and freezes the game; "Grįžti prie eglės" puts the elf back at the tree', async ({
  page,
}) => {
  // A long flow; with software WebGL on CI it nears the 30 s limit.
  test.slow();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.goto('./?seed=12345&debug=1');
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');

  await page.keyboard.down('KeyD');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyD');

  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__game?.state === 'Paused');
  const dialog = page.getByRole('dialog', { name: 'Pauzė' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Sėkla: 12345')).toBeVisible();
  const frozen = await tick(page);
  await page.waitForTimeout(300);
  expect(await tick(page)).toBe(frozen);
  // The frozen frame is drawn once and then the GPU idles.
  const pausedCalls = await page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    return window.__game?.renderInfo().calls;
  });
  expect(pausedCalls).toBe(0);

  // A movement key pressed during the pause and still held after resuming must not walk the elf.
  const before = await playerPos(page);
  await page.keyboard.down('KeyD');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await expect(dialog).toBeHidden();
  await page.waitForTimeout(300);
  const after = await playerPos(page);
  await page.keyboard.up('KeyD');
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(1e-9);

  await page.getByRole('button', { name: 'Pauzė' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Paused');
  await dialog.getByRole('button', { name: 'Grįžti prie eglės' }).click();
  expect(await state(page)).toBe('Playing');
  const back = await page.evaluate(() => {
    const sim = window.__game?.sim;
    if (!sim) throw new Error('no test api');
    return Math.hypot(sim.player.x - sim.world.spawn.x, sim.player.z - sim.world.spawn.z);
  });
  expect(back).toBeLessThan(1e-9);

  // Tab opens the compact curse drawer and closes it again, without moving focus off the game.
  const curses = page.locator('.hud-curses');
  const curseToggle = page.getByRole('button', { name: 'Grinčo prakeiksmai' });
  await expect(curses).not.toHaveClass(/open/);
  await expect(curseToggle).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Tab');
  await expect(curses).toHaveClass(/open/);
  await expect(curseToggle).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  await expect(curses).not.toHaveClass(/open/);
  await expect(curseToggle).toHaveAttribute('aria-expanded', 'false');

  expect(errors).toEqual([]);
});

test('right-click in a globe opens no browser menu, so a held key is released normally', async ({
  page,
}) => {
  await page.goto('./?seed=12345&debug=1');
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await page.evaluate(() => {
    const log: boolean[] = [];
    (window as unknown as { menuBlocked: boolean[] }).menuBlocked = log;
    window.addEventListener('contextmenu', (e) => log.push(e.defaultPrevented));
  });

  await page.keyboard.down('KeyD');
  await page.mouse.click(400, 300, { button: 'right' });
  const walking = await playerPos(page);
  await page.waitForTimeout(300);
  const further = await playerPos(page);
  // Still holding D: the elf keeps walking.
  expect(Math.hypot(further.x - walking.x, further.z - walking.z)).toBeGreaterThan(0.2);

  await page.keyboard.up('KeyD');
  const stopped = await playerPos(page);
  await page.waitForTimeout(300);
  const later = await playerPos(page);
  expect(Math.hypot(later.x - stopped.x, later.z - stopped.z)).toBeLessThan(0.05);
  expect(
    await page.evaluate(() => (window as unknown as { menuBlocked: boolean[] }).menuBlocked),
  ).toEqual([true]);
});
