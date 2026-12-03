import { expect, type Page } from '@playwright/test';
import { FLY_IN_DURATION } from '../../src/room/flyIn';

export async function openFlyInMenu(page: Page): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.clock.pauseAt(60_000);
}

export async function expectFlyInSkip(page: Page, skip: () => Promise<void>): Promise<void> {
  const frameWindowMs = (FLY_IN_DURATION * 1000) / 20;
  const state = () => page.evaluate(() => window.__game?.state);
  await page.clock.runFor(frameWindowMs);
  expect(await state()).toBe('TransitionIn');
  await skip();
  await page.clock.runFor(frameWindowMs);
  expect(await state()).toBe('Playing');
}
