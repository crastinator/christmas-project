import { expect, type Page } from '@playwright/test';

import type { Locator } from '@playwright/test';

type Press = (page: Page) => Promise<void>;
/** Presses a button (default: „Žaisti“) the way the device does: click or tap. */
type Tap = (page: Page, target?: Locator) => Promise<void>;

/** Stands the elf on an interactable (by its full id, e.g. 'lights/lamp:0'). */
export async function standAt(page: Page, id: string): Promise<void> {
  await page.evaluate((target) => {
    const api = window.__game;
    const it = api?.sim.interactions.get(target);
    if (!api || !it) throw new Error(`no interactable ${target}`);
    api.teleport(it.x, it.z);
  }, id);
}

const state = (page: Page) => page.evaluate(() => window.__game?.state);

/**
 * The whole loop on one device: room → fly-in → the first lamp lit with the real interact
 * control → the rest solved through the debug API → fly-out → shards to the sky → memory →
 * the room with the globe saved as done → a second run starts fresh.
 */
export async function playWholeGlobe(page: Page, press: Press, tapPlay: Tap): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  // Short transitions; the animated ones have their own tests.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?seed=12345&debug=1');
  await page.evaluate(() => {
    localStorage.removeItem('supurtytos-kaledos.save.v1');
  });
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await tapPlay(page);
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await expect(page.locator('.hud-shards')).toHaveText(/Šukės 0\/3/);
  await expect(page.locator('.hud-goals li[data-goal="lights"]')).toBeVisible();

  // The interact action lights a lamp.
  await standAt(page, 'lights/lamp:0');
  await press(page);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const st = window.__game?.sim.goals?.get('lights')?.runtime.state;
        return st?.kind === 'light' ? st.lit.filter(Boolean).length : -1;
      }),
    )
    .toBe(1);
  await expect(page.locator('.hud-goals li[data-goal="lights"] .hud-goal-count')).toHaveText('1/4');

  await page.evaluate(() => {
    window.__game?.debug.solve('lights');
  });
  await expect(page.locator('.hud-shards')).toHaveText(/Šukės 1\/3/);
  await expect(page.locator('.hud-goals li[data-goal="presents"]')).toBeVisible();

  await page.evaluate(() => {
    window.__game?.debug.solveAll();
  });
  await expect(page.locator('.hud-shards')).toHaveText(/Šukės 3\/3/);
  // The fly-out can be over between two polls: any state on the way to the memory counts.
  await expect.poll(() => state(page), { timeout: 30_000 }).toMatch(/TransitionOut|Sill|Memory/);
  await expect.poll(() => state(page), { timeout: 30_000 }).toMatch(/Sill|Memory/);
  // Every memory is a cutscene (tests/e2e/memory*.spec.ts watch them whole).
  await expect.poll(() => state(page), { timeout: 30_000 }).toBe('Memory');
  await tapPlay(page, page.getByRole('button', { name: 'Praleisti sceną' }));
  await expect.poll(() => state(page)).toBe('Menu');
  await expect(page.getByRole('button', { name: 'Žaisti' })).toBeVisible();
  const save = await page.evaluate(() => localStorage.getItem('supurtytos-kaledos.save.v1'));
  expect(JSON.parse(save ?? '{}')).toEqual({ version: 1, completed: ['forest'] });

  // The only globe that pulses is the one „Žaisti“ will open.
  expect(await page.evaluate(() => window.__game?.pulsingGlobes())).toEqual([1]);
  await tapPlay(page);
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.world.theme)).toBe('lakes');
  await expect(page.locator('.hud-shards')).toHaveText(/Šukės 0\/3/);
  await expect(page.locator('.hud-goals li[data-goal="blocks"]')).toBeVisible();
  // The first block is broken by really sliding into it on the ice.
  expect(await page.evaluate(() => window.__game?.debug.breakBlock(0))).toBe(true);
  await expect(page.locator('.hud-goals li[data-goal="blocks"] .hud-goal-count')).toHaveText('1/3');
  await page.evaluate(() => {
    window.__game?.debug.solveAll();
  });
  await expect(page.locator('.hud-shards')).toHaveText(/Šukės 3\/3/);
  await expect.poll(() => state(page), { timeout: 60_000 }).toBe('Memory');
  await tapPlay(page, page.getByRole('button', { name: 'Praleisti sceną' }));
  await expect.poll(() => state(page)).toBe('Menu');
  const save2 = await page.evaluate(() => localStorage.getItem('supurtytos-kaledos.save.v1'));
  expect(JSON.parse(save2 ?? '{}')).toEqual({ version: 1, completed: ['forest', 'lakes'] });

  expect(await page.evaluate(() => window.__game?.pulsingGlobes())).toEqual([2]);
  await tapPlay(page);
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.world.theme)).toBe('bridges');
  await expect(page.locator('.hud-goals li[data-goal="bridge"]')).toBeVisible();
  // He starts with the Grinch's gift (#16) in his hands: a plank needs them empty.
  await press(page);
  await expect
    .poll(() =>
      page.evaluate(() => window.__game?.sim.interactions.get('trukdis-16/gift:take')?.enabled()),
    )
    .toBe(true);
  await standAt(page, 'bridge/plank:0');
  await press(page);
  await expect.poll(() => page.evaluate(() => window.__game?.sim.goals?.carrying())).toBe(true);
  await standAt(page, 'bridge/gap');
  await press(page);
  await expect(page.locator('.hud-goals li[data-goal="bridge"] .hud-goal-count')).toHaveText('1/3');
  await page.evaluate(() => window.__game?.debug.solveAll());
  await expect(page.locator('.hud-shards')).toHaveText(/Šukės 3\/3/);
  await expect.poll(() => state(page), { timeout: 60_000 }).toBe('Memory');
  await tapPlay(page, page.getByRole('button', { name: 'Praleisti sceną' }));
  await expect.poll(() => state(page)).toBe('Menu');
  const save3 = await page.evaluate(() => localStorage.getItem('supurtytos-kaledos.save.v1'));
  expect(JSON.parse(save3 ?? '{}')).toEqual({
    version: 1,
    completed: ['forest', 'lakes', 'bridges'],
  });

  // The cave opens after the bridges; the finale follows it.
  expect(await page.evaluate(() => window.__game?.pulsingGlobes())).toEqual([3]);
  await tapPlay(page);
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.world.theme)).toBe('cave');
  await expect(page.locator('.hud-goals li[data-goal="lantern"]')).toBeVisible();
  await page.evaluate(() => window.__game?.debug.solveAll());
  await expect(page.locator('.hud-shards')).toHaveText(/Šukės 3\/3/);
  await expect.poll(() => state(page), { timeout: 60_000 }).toBe('Memory');
  await tapPlay(page, page.getByRole('button', { name: 'Praleisti sceną' }));
  await expect.poll(() => state(page)).toBe('Menu');
  const save4 = await page.evaluate(() => localStorage.getItem('supurtytos-kaledos.save.v1'));
  expect(JSON.parse(save4 ?? '{}')).toEqual({
    version: 1,
    completed: ['forest', 'lakes', 'bridges', 'cave'],
  });

  // All four done: the forest pulses and „Žaisti“ starts it again.
  expect(await page.evaluate(() => window.__game?.pulsingGlobes())).toEqual([0]);
  await tapPlay(page);
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.world.theme)).toBe('forest');
  await expect(page.locator('.hud-shards')).toHaveText(/Šukės 0\/3/);
  expect(errors).toEqual([]);
}
