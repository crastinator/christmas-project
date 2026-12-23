import { expect, test } from '@playwright/test';
import { openMemory, playMemory } from './memory';

for (const [name, size] of [
  ['portrait', { width: 412, height: 915 }],
  ['landscape', { width: 915, height: 412 }],
] as const) {
  for (const [globe, title, times] of [
    [1, 'I', [5, 10.5, 18.3]],
    [2, 'II', [5, 11, 19.1]],
    [3, 'III', [5, 15, 25]],
    [4, 'IV with the finale', [6, 12, 19, 28, 41, 46]],
  ] as const) {
    test(`phone ${name}: memory ${title} fits, a tap on the picture does not skip it`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      const errors = await openMemory(page, globe);
      const skip = page.getByRole('button', { name: 'Praleisti sceną' });
      await expect(skip).toBeInViewport({ ratio: 1 });
      for (const time of times) {
        await page.evaluate((t) => {
          window.__game?.seekMemory(t);
        }, time);
        await expect(page.locator('.cutscene-line')).not.toBeEmpty();
        await expect(page.locator('.cutscene-line')).toBeInViewport({ ratio: 1 });
      }
      // Watched again from the start: the last line is too near the end for a slow machine's taps.
      await page.evaluate(() => {
        window.__game?.seekMemory(60);
      });
      await page.waitForFunction(() => window.__game?.state === 'Menu');
      await playMemory(page, globe);
      await page.touchscreen.tap(size.width / 2, size.height / 2);
      expect(await page.evaluate(() => window.__game?.state)).toBe('Memory');
      await skip.tap();
      await page.waitForFunction(() => window.__game?.state === 'Menu');
      expect(errors).toEqual([]);
    });
  }
}
