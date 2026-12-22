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

/** Memory I (src/room/forestMemory.ts): the past from its cameras, then Santa in the study. */
export async function expectMemoryWithoutZFighting(page: Page): Promise<void> {
  await openMemory(page);
  await page.evaluate(() => {
    window.__game?.seekMemory(6);
  });
  await page.waitForFunction(() => (window.__game?.memoryTime ?? 0) > 6);
  expect(await page.evaluate(() => window.__game?.zFighting())).toEqual([]);
  expect(await page.evaluate(() => window.__game?.roomNearCuts())).toEqual([]);
  // Santa and his reflection at the study's window.
  await page.evaluate(() => {
    window.__game?.seekMemory(19);
  });
  await page.waitForFunction(() => (window.__game?.memoryTime ?? 0) > 19);
  expect(await page.evaluate(() => window.__game?.zFighting())).toEqual([]);
}
