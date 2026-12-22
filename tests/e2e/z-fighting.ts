import { expect, type Page } from '@playwright/test';
import { openMemory } from './memory';

/**
 * The menu room with its sill globes: no surfaces z-fight from any camera position, and the
 * camera's near plane (kept far for depth precision) cuts nothing open.
 */
export async function expectRoomWithoutZFighting(page: Page): Promise<void> {
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  expect(await page.evaluate(() => window.__game?.zFighting())).toEqual([]);
  expect(await page.evaluate(() => window.__game?.roomNearCuts())).toEqual([]);
}

/** A globe as it is played: models on the terrain, code-built geometry, rule decals. */
export async function expectGlobeWithoutZFighting(page: Page, globe: number): Promise<void> {
  await page.goto(`./?seed=12345&debug=1&globe=${globe}`);
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.zFighting())).toEqual([]);
}

/** The prologue at its moments in the room, from the menu's cameras and its own. */
export async function expectPrologueWithoutZFighting(
  page: Page,
  times: readonly number[],
): Promise<void> {
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Istorija' }).click();
  await page.getByRole('button', { name: /^Žiūrėti: Prologas/ }).click();
  await page.waitForFunction(() => window.__game?.state === 'Prologue');
  for (const time of times) {
    await page.evaluate((t) => {
      window.__game?.seekPrologue(t);
    }, time);
    await page.waitForFunction((t) => (window.__game?.prologueTime ?? 0) > t, time);
    expect(await page.evaluate(() => window.__game?.zFighting()), `at ${time} s`).toEqual([]);
    expect(await page.evaluate(() => window.__game?.roomNearCuts()), `at ${time} s`).toEqual([]);
  }
}

/**
 * A memory at its moments in the past, seen from all its cameras there, and in the study. The near
 * plane is checked only in the past: in the study the check uses the menu's cameras, and their
 * flights into the globes pass where Santa stands.
 */
export async function expectMemoryWithoutZFighting(
  page: Page,
  globe: number,
  { past, study }: { past: readonly number[]; study: readonly number[] },
): Promise<void> {
  await openMemory(page, globe);
  for (const time of [...past, ...study].sort((a, b) => a - b)) {
    await page.evaluate((t) => {
      window.__game?.seekMemory(t);
    }, time);
    await page.waitForFunction((t) => (window.__game?.memoryTime ?? 0) > t, time);
    expect(await page.evaluate(() => window.__game?.zFighting()), `at ${time} s`).toEqual([]);
    if (study.includes(time)) continue;
    expect(await page.evaluate(() => window.__game?.roomNearCuts()), `at ${time} s`).toEqual([]);
  }
}
