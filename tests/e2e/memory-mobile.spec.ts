import { expect, test } from '@playwright/test';
import { openMemory } from './memory';

for (const [name, size] of [
  ['portrait', { width: 412, height: 915 }],
  ['landscape', { width: 915, height: 412 }],
] as const) {
  test(`phone ${name}: memory I fits, a tap on the picture does not skip it`, async ({ page }) => {
    await page.setViewportSize(size);
    const errors = await openMemory(page);
    const skip = page.getByRole('button', { name: 'Praleisti sceną' });
    await expect(skip).toBeInViewport({ ratio: 1 });
    for (const time of [5, 10.5, 18.3]) {
      await page.evaluate((t) => {
        window.__game?.seekMemory(t);
      }, time);
      await expect(page.locator('.cutscene-line')).not.toBeEmpty();
      await expect(page.locator('.cutscene-line')).toBeInViewport({ ratio: 1 });
    }
    await page.touchscreen.tap(size.width / 2, size.height / 2);
    expect(await page.evaluate(() => window.__game?.state)).toBe('Memory');
    await skip.tap();
    await page.waitForFunction(() => window.__game?.state === 'Menu');
    expect(errors).toEqual([]);
  });
}
