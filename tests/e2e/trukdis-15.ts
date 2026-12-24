import { expect, type Locator, type Page } from '@playwright/test';

declare global {
  interface Window {
    __lit?: number[];
  }
}

/** The device's own ways to press things. */
export interface Device {
  tap(target: Locator): Promise<void>;
  /** The game's action: Space, or the round button. */
  act(): Promise<void>;
  /** Watching again: the R key, or the button. */
  replay(): Promise<void>;
  /** Leaving a scene or the puzzle: Esc, or the button. */
  leave(name: string): Promise<void>;
}

const stage = (page: Page) => page.evaluate(() => window.__game?.sim.stage?.mode ?? null);
/** The camera's heading in the first frame drawn without a stage. */
const firstFreeAzimuth = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((done) => {
        const watch = (): void => {
          if (window.__game?.sim.stage) requestAnimationFrame(watch);
          else done(window.__game?.cameraAzimuth ?? NaN);
        };
        watch();
      }),
  );
const wayShut = (page: Page) =>
  page.evaluate(() => {
    const sim = window.__game?.sim;
    const glade = sim?.world.sites?.glade;
    if (!sim || !glade) throw new Error('no glade');
    return sim.world.obstacles.some(
      (o) => Math.hypot(o.x - glade.x, o.z - glade.z) < 1e-6 && o.r === glade.barrier[0]?.r,
    );
  });

/**
 * The catalogue trial of #15 on one device: the glade shows itself, the scene is skipped, the
 * puzzle is left and begun again, the shows are read off the drawn light as a player sees it,
 * one is watched twice, a mistake starts over, and three right rounds open the way.
 */
export async function solveGlade(page: Page, device: Device): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?seed=12345&debug=1');
  await device.tap(page.getByRole('button', { name: 'Grinčo trukdžiai' }));
  await device.tap(
    page.getByRole('button', { name: 'Išbandyti „Užburtos eglės“ 1-ajame gaublyje' }),
  );
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.rules.activeIds())).toEqual(['trukdis-15']);
  expect(await stage(page)).toBeNull();
  await page.evaluate(() => {
    const game = window.__game;
    const centre = game?.sim.world.sites?.glade.centre;
    if (!game || !centre) throw new Error('no glade');
    game.teleport(centre.x, centre.z);
  });

  // The scene: nobody starts the puzzle by walking in, and the scene can be skipped.
  await expect.poll(() => stage(page)).toBe('scene');
  await expect(page.locator('.hud-goal-box')).toBeHidden();
  // A curse card that was up runs out of sight, and does not come back after the scene.
  const card = page.locator('.curse-card');
  await card.evaluate((node: HTMLElement) => {
    node.hidden = false;
    node.classList.add('show');
    for (const a of node.getAnimations()) a.finish();
  });
  await expect(card).toBeHidden();
  await device.leave('Praleisti');
  await expect.poll(() => stage(page)).toBeNull();
  expect(await card.evaluate((node) => getComputedStyle(node).opacity)).toBe('0');
  await expect(page.locator('.hud-goal-box')).toBeVisible();
  const action = page.locator('.touch-action, .hud-prompt').filter({ visible: true }).first();
  await expect(action).toContainText('Nuimti kerus');
  const azimuth = await page.evaluate(() => window.__game?.cameraAzimuth ?? NaN);
  await device.act();
  await expect(page.getByText('Įsimink seką!')).toBeVisible();
  const cutBack = firstFreeAzimuth(page);
  await device.leave('Išeiti');
  // Reduced motion: the camera cuts back too, it does not swing.
  expect(await cutBack).toBeCloseTo(azimuth, 5);
  await expect(action).toContainText('Nuimti kerus');

  await readLights(page);
  await device.act();
  await answerAppears(page, 0, 2);
  const first = await lights(page);
  expect(first).toHaveLength(2);

  // Watching again shows the same two and starts this answer over.
  await standBy(page, first[0] ?? -1);
  await expect(action).toContainText('Paliesti');
  await device.act();
  await expect(page.getByText('Pakartok seką · 1/2')).toBeVisible();
  // The touch's own flash goes out first.
  await waitTicks(page, 40);
  await readLights(page);
  await device.replay();
  await answerAppears(page, 0, 2);
  expect(await lights(page)).toEqual(first);

  // The second spruce first: a mistake. The same two come again.
  await standBy(page, first[1] ?? -1);
  await expect(action).toContainText('Paliesti');
  // The chosen spruce is ringed and hulled in white: no surfaces fight in the whole scene.
  expect(await page.evaluate(() => window.__game?.zFighting())).toEqual([]);
  await readLights(page);
  await device.act();
  await expect(page.getByText('Suklydai! Bandyk dar kartą.')).toBeVisible();
  await answerAppears(page, 0, 2);
  expect((await lights(page)).slice(-2)).toEqual(first);

  for (let length = 2; length <= 4; length++) {
    // The last show; before it the list may hold the mistake's.
    const show = (await lights(page)).slice(-length);
    expect(show.slice(0, 2)).toEqual(first);
    expect(new Set(show).size).toBe(length);
    expect(await wayShut(page)).toBe(true);
    await readLights(page);
    for (const [k, tree] of show.entries()) {
      await standBy(page, tree);
      await expect(action).toContainText('Paliesti');
      await device.act();
      if (k < length - 1) {
        await expect(page.getByText(`Pakartok seką · ${k + 1}/${length}`)).toBeVisible();
        // The short lock against double presses.
        await waitTicks(page, 20);
      }
    }
    if (length < 4) await answerAppears(page, 0, length + 1);
  }
  await expect.poll(() => stage(page)).toBe('scene');
  expect(await wayShut(page)).toBe(false);
  await device.leave('Praleisti');
  await expect(page.getByText('Kelias per mišką atrakintas!')).toBeVisible();
  await expect.poll(() => stage(page)).toBeNull();

  await page.evaluate(() => window.__game?.sim.rules.deactivate('trukdis-15'));
  await expect(page.getByText('Kelias per mišką atrakintas!')).toHaveCount(0);
  expect(await page.evaluate(() => window.__game?.ruleObjects())).toBe(0);
  expect(errors).toEqual([]);
}

async function answerAppears(page: Page, entered: number, length: number): Promise<void> {
  await expect(page.getByText(`Pakartok seką · ${entered}/${length}`)).toBeVisible({
    timeout: 30_000,
  });
}

async function waitTicks(page: Page, ticks: number): Promise<void> {
  const from = await page.evaluate(() => window.__game?.sim.clock.tick ?? 0);
  await page.waitForFunction((t) => (window.__game?.sim.clock.tick ?? 0) >= t, from + ticks);
}

/** Stands the elf beside a spruce, on the side of the open glade. */
async function standBy(page: Page, tree: number): Promise<void> {
  await page.evaluate((i) => {
    const game = window.__game;
    const glade = game?.sim.world.sites?.glade;
    const t = glade?.trees[i];
    if (!game || !glade || !t) throw new Error(`no spruce ${i}`);
    const d = Math.hypot(glade.centre.x - t.x, glade.centre.z - t.z);
    game.teleport(t.x + (glade.centre.x - t.x) / d, t.z + (glade.centre.z - t.z) / d);
  }, tree);
}

const lights = (page: Page) => page.evaluate(() => window.__lit ?? []);

/** From now on, notes which spruce's pool of light is drawn bright on the snow. */
async function readLights(page: Page): Promise<void> {
  await page.evaluate(() => {
    const log: number[] = [];
    window.__lit = log;
    let last = -1;
    const look = () => {
      if (window.__lit !== log) return;
      const scene = window.__game?.gameScene() as {
        getObjectByName(n: string): { instanceColor: { array: ArrayLike<number> } } | undefined;
      };
      const pools = scene.getObjectByName('Charm_Pools')?.instanceColor.array;
      // Only during the show: an answer's flash is not part of it.
      const showing = window.__game?.sim.stage?.mode === 'watch';
      let now = -1;
      for (let i = 0; pools && showing && i < 4; i++) {
        const light = Math.max(pools[i * 3] ?? 0, pools[i * 3 + 1] ?? 0, pools[i * 3 + 2] ?? 0);
        if (light > 0.5) now = i;
      }
      if (now !== last && now >= 0) log.push(now);
      last = now;
      requestAnimationFrame(look);
    };
    look();
  });
}
