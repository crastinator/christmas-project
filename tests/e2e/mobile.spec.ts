import { expect, test, type Page } from '@playwright/test';
import { isoAzimuth, screenToWorld } from '../../src/input/iso';
import { expectFlyInSkip, openFlyInMenu } from './flyIn';

/** A one-finger drag through CDP touch events (Playwright's touchscreen can only tap). */
async function drag(
  page: Page,
  from: [number, number],
  to: [number, number],
  hold: number | (() => Promise<unknown>),
) {
  const cdp = await page.context().newCDPSession(page);
  const point = (x: number, y: number) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(...from) });
  for (let i = 1; i <= 5; i++) {
    const x = from[0] + ((to[0] - from[0]) * i) / 5;
    const y = from[1] + ((to[1] - from[1]) * i) / 5;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(x, y) });
  }
  await (typeof hold === 'number' ? page.waitForTimeout(hold) : hold());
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

/** Swipes right on open ground until the elf has walked a little; returns the way he went. */
async function swipeRight(page: Page): Promise<{ x: number; z: number }> {
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  // Nothing to bump into for 4 m either way this test walks, however slow the machine.
  const open = { x: -4, z: 5.5 };
  await page.evaluate(({ x, z }) => {
    window.__game?.sim.teleport(x, z);
  }, open);
  await drag(page, [width / 2, height / 2], [width / 2 + 80, height / 2], () =>
    page.waitForFunction(({ x, z }) => {
      const p = window.__game?.sim.player;
      return p && Math.hypot(p.x - x, p.z - z) > 0.5;
    }, open),
  );
  const p = await playerPos(page);
  return { x: p.x - open.x, z: p.z - open.z };
}

async function expectMenuToFit(page: Page): Promise<void> {
  const viewport = page.viewportSize();
  const card = page.locator('.menu-card');
  await expect(card).toBeVisible();
  const bounds = await card.boundingBox();
  if (!viewport || !bounds) throw new Error('Missing viewport or menu bounds');
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
  expect(await card.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);

  const heights = await card
    .getByRole('button')
    .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().height));
  expect(heights.length).toBeGreaterThan(0);
  for (const height of heights) expect(height).toBeGreaterThanOrEqual(44);
}

test('phone: the menu fits, touch controls appear in play and the stick walks the elf', async ({
  page,
}) => {
  // The longest flow in the suite; with several workers sharing software WebGL it nears 30 s.
  test.slow();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  // The animated entrance has dedicated coverage; this test is about touch controls.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);

  await expectMenuToFit(page);
  const settings = page.getByRole('button', { name: 'Nustatymai' });
  await settings.tap();
  await expect(page.locator('.room-options').getByText('Vilk pirštu bet kur')).toBeVisible();
  await settings.tap();
  await expect(page.locator('.touch-controls')).toBeHidden();

  await page.getByRole('button', { name: 'Žaisti' }).tap();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await expect(page.locator('.touch-controls')).toBeVisible();

  const goals = page.getByRole('button', { name: 'Užduotys' });
  const hint = page.locator('.hud-goals li[data-status="active"] p').first();
  await expect(hint).toBeHidden();
  await goals.tap();
  await expect(hint).toBeVisible();
  await goals.tap();
  await expect(hint).toBeHidden();

  const first = await swipeRight(page);

  // Released stick: the elf stops.
  await page.waitForTimeout(200);
  const rest = await playerPos(page);
  await page.waitForTimeout(300);
  const still = await playerPos(page);
  expect(Math.hypot(still.x - rest.x, still.z - rest.z)).toBeLessThan(0.05);

  // After a camera turn the same swipe walks a different world direction.
  const rotate = page.getByRole('button', { name: 'Sukti kamerą į dešinę' });
  const azimuth = () => page.evaluate(() => window.__game?.cameraAzimuth ?? NaN);
  await rotate.tap();
  await expect.poll(azimuth).toBeCloseTo(isoAzimuth(1), 1);
  const second = await swipeRight(page);
  const cos =
    (first.x * second.x + first.z * second.z) /
    (Math.hypot(first.x, first.z) * Math.hypot(second.x, second.z));
  expect(cos).toBeLessThan(0.5);
  expect(await azimuth()).toBeCloseTo(isoAzimuth(1), 1);

  const rotateLeft = page.getByRole('button', { name: 'Sukti kamerą į kairę' });
  await rotateLeft.press('Enter');
  await expect.poll(azimuth).toBeCloseTo(isoAzimuth(0), 1);
  await rotateLeft.press('Space');
  await expect.poll(azimuth).toBeCloseTo(isoAzimuth(-1), 1);

  // The stamps open the curse sheet on tap and close it from the keyboard.
  const title = page.getByRole('button', { name: 'Grinčo prakeiksmai' });
  const desc = page.locator('.hud-curses li > span').first();
  await expect(title).toHaveAttribute('aria-expanded', 'false');
  await expect(desc).toBeHidden();
  await page.locator('.hud-sigil').first().tap();
  await expect(title).toHaveAttribute('aria-expanded', 'true');
  await expect(desc).toBeVisible();
  await title.press('Space');
  await expect(title).toHaveAttribute('aria-expanded', 'false');
  await expect(desc).toBeHidden();

  expect(errors).toEqual([]);
});

for (const viewport of [
  { width: 360, height: 640 },
  { width: 915, height: 412 },
]) {
  test(`story and catalog scroll inside the envelope at ${viewport.width}×${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto('./?seed=12345&debug=1');
    for (const name of ['Istorija', 'Grinčo trukdžiai']) {
      await page.getByRole('button', { name }).tap();
      const panel = page.getByRole('dialog', { name });
      const body = panel.locator('.letter-body');
      if (name === 'Istorija') await expect(body.locator('.story-stamp')).toHaveCount(5);
      else await expect(body.getByRole('heading').first()).toBeInViewport();
      await body.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await expect(body.locator('li').last()).toBeInViewport();
      const close = panel.getByRole('button', { name: 'Uždaryti' });
      await expect(close).toBeInViewport({ ratio: 1 });
      await close.tap();
      await expect(panel).toBeHidden();
    }
  });
}

test('phone in landscape: the whole menu fits without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 915, height: 412 });
  await page.goto('./?seed=12345&debug=1');
  await expectMenuToFit(page);
});

for (const viewport of [
  { width: 360, height: 640 },
  { width: 768, height: 1024 },
]) {
  test(`portrait ${viewport.width}×${viewport.height}: the sound controls and clock are reachable`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto('./?seed=12345&debug=1');
    await expectMenuToFit(page);
    const settings = page.getByRole('button', { name: 'Nustatymai' });
    await settings.tap();
    const volume = page.getByRole('slider', { name: 'Garsas' });
    expect((await volume.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await expect(volume).toBeInViewport({ ratio: 1 });
    await settings.tap();
    await page.waitForFunction(() => window.__game?.roomReady === true);
    const clock = await page.evaluate(() => window.__game?.toyScreenPos('clock'));
    if (!clock) throw new Error('Missing clock target');
    if (viewport.width >= 700) expect(clock.x).toBeLessThan(viewport.width - 44);
    await page.touchscreen.tap(clock.x, clock.y);
    await expect(page.locator('.room-tooltip')).toContainText('Iki vidurnakčio liko');
  });
}

test('phone: a slider drag changes the volume without restarting the room mix', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const proto = AudioBufferSourceNode.prototype;
    // eslint-disable-next-line @typescript-eslint/unbound-method -- forward the source as this.
    proto.start = new Proxy(proto.start, {
      apply(
        target,
        source: AudioBufferSourceNode,
        args: Parameters<AudioBufferSourceNode['start']>,
      ) {
        if (source.loop) {
          const data = document.documentElement.dataset;
          data.roomLoops = String(Number(data.roomLoops ?? 0) + 1);
        }
        Reflect.apply(target, source, args);
      },
    });
  });
  await page.goto('./?seed=12345&debug=1');
  await page.getByRole('button', { name: 'Nustatymai' }).tap();
  const volume = page.getByRole('slider', { name: 'Garsas' });
  const box = await volume.boundingBox();
  if (!box) throw new Error('Missing volume slider');
  const y = box.y + box.height / 2;
  await drag(page, [box.x + box.width * 0.25, y], [box.x + box.width * 0.7, y], 0);
  await expect(volume).not.toHaveValue('25');
  await expect(page.locator('html')).toHaveAttribute('data-room-loops', '2');
});

test('phone: the fly-in can be skipped with a tap', async ({ page }) => {
  await openFlyInMenu(page);
  const globe = await page.evaluate(() => window.__game?.globeScreenPos(0) ?? null);
  expect(globe).not.toBeNull();
  await page.touchscreen.tap(globe?.x ?? 0, globe?.y ?? 0);
  await expectFlyInSkip(page, () => page.touchscreen.tap(10, 10));
});

test('touch: a tap on the clock tells how much of the night is left', async ({ page }) => {
  // Smaller screens hide the clock behind the menu card or off-screen.
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  const clock = await page.evaluate(() => window.__game?.toyScreenPos('clock') ?? null);
  expect(clock).not.toBeNull();
  await page.touchscreen.tap(clock?.x ?? 0, clock?.y ?? 0);
  await expect(page.locator('.room-tooltip')).toContainText('Iki vidurnakčio liko');
});

test('touch: after the first globe the clock says 21:00, like its hands', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.addInitScript(() => {
    localStorage.setItem(
      'supurtytos-kaledos.save.v1',
      JSON.stringify({ version: 1, completed: ['forest'] }),
    );
  });
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  const clock = await page.evaluate(() => window.__game?.toyScreenPos('clock') ?? null);
  await page.touchscreen.tap(clock?.x ?? 0, clock?.y ?? 0);
  await expect(page.locator('.room-tooltip')).toContainText(
    'Kūčių naktis, 21:00. Iki vidurnakčio liko 3 val.',
  );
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

test('phone: coal smoke darkens the screen but the stick still walks the elf', async ({ page }) => {
  await page.goto('./?seed=12345&debug=1&curse=trukdis-03');
  await page.getByRole('button', { name: 'Žaisti' }).tap();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await page.waitForFunction(
    () => (window.__game?.sim.stats.get('view.visibility') ?? 1) < 0.6,
    null,
    { timeout: 30_000 },
  );
  await expect(page.getByText('Anglių dūmai!')).toBeVisible();

  const viewport = page.viewportSize() ?? { width: 0, height: 0 };
  const cx = viewport.width / 2;
  const cy = viewport.height / 2;
  const top = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x ?? 0, y ?? 0)?.className ?? '',
    [cx, cy],
  );
  expect(top).not.toContain('screen-dim');
  const start = await playerPos(page);
  await drag(page, [cx, cy], [cx - 80, cy], 400);
  const end = await playerPos(page);
  expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeGreaterThan(0.3);
});

test('phone: a reversed sign turns a stick drag right into a walk left', async ({ page }) => {
  await page.goto('./?seed=12345&debug=1&curse=trukdis-04');
  await page.getByRole('button', { name: 'Žaisti' }).tap();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await page.evaluate(() => {
    const game = window.__game;
    if (!game) throw new Error('no test api');
    const zone = game.sim.zones.all('reversed-sign')[0];
    if (zone?.shape.kind !== 'tiles') throw new Error('no sign');
    const p = game.sim.world.grid.pos(zone.shape.tiles[0] ?? -1);
    const c = game.sim.world.grid.tileCenter(p.x, p.z);
    game.teleport(c.x, c.z);
    game.sim.advance(1);
  });
  await expect(page.getByText(/Kairė ↔ dešinė!/)).toBeVisible();

  const viewport = page.viewportSize() ?? { width: 0, height: 0 };
  const cx = viewport.width / 2;
  const cy = viewport.height / 2;
  const a = await page.evaluate(() => window.__game?.cameraAzimuth ?? 0);
  const start = await playerPos(page);
  await drag(page, [cx, cy], [cx + 80, cy], 300);
  const end = await playerPos(page);
  const r = screenToWorld(1, 0, a);
  expect((end.x - start.x) * r.x + (end.z - start.z) * r.z).toBeLessThan(-0.2);
});

test('phone: the pause button pauses, sits beside fullscreen and resumes without moving', async ({
  page,
}) => {
  await page.goto('./?seed=12345&debug=1');
  await page.getByRole('button', { name: 'Žaisti' }).tap();
  await page.waitForFunction(() => window.__game?.state === 'Playing');

  const pauseButton = page.getByRole('button', { name: 'Pauzė' });
  const full = await page.getByRole('button', { name: 'Visu ekranu' }).boundingBox();
  const box = await pauseButton.boundingBox();
  if (!full || !box) throw new Error('Missing button bounds');
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.x).toBeGreaterThanOrEqual(full.x + full.width);

  const start = await playerPos(page);
  await pauseButton.tap();
  await page.waitForFunction(() => window.__game?.state === 'Paused');
  await expect(page.locator('.touch-controls')).toBeHidden();
  await page.getByRole('button', { name: 'Tęsti' }).tap();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await expect(page.locator('.touch-controls')).toBeVisible();
  // The taps on the pause card must not have started a stick drag.
  await page.waitForTimeout(200);
  const end = await playerPos(page);
  expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeLessThan(0.05);
});
