import { expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

for (const [name, size] of [
  ['portrait', { width: 412, height: 915 }],
  ['landscape', { width: 915, height: 412 }],
] as const) {
  test(`phone ${name}: the prologue fits, a tap on the picture does not skip it`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize(size);
    await page.goto('./?seed=12345&debug=1');
    await page.waitForFunction(() => window.__game?.roomReady === true);
    await page.getByRole('button', { name: 'Žaisti' }).tap();
    expect(await page.evaluate(() => window.__game?.state)).toBe('Prologue');

    const skip = page.getByRole('button', { name: 'Praleisti sceną' });
    await expect(skip).toBeInViewport({ ratio: 1 });
    expect((await skip.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await expect(page.locator('.cutscene-line')).toContainText('Kelrodė žvaigždė', {
      timeout: 8_000,
    });
    await expect(page.locator('.cutscene-line')).toBeInViewport({ ratio: 1 });

    await page.evaluate(() => {
      window.__game?.seekPrologue(21);
    });
    await expect(page.locator('.cutscene-note')).toHaveClass(/shown/);
    await expect(page.locator('.cutscene-note-sign')).toBeInViewport({ ratio: 1 });

    await page.touchscreen.tap(size.width / 2, size.height / 2);
    expect(await page.evaluate(() => window.__game?.state)).toBe('Prologue');
    await skip.tap();
    await page.waitForFunction(() => window.__game?.state === 'Playing');
    expect(errors).toEqual([]);
  });
}
