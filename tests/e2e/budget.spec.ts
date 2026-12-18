import { test, type Page } from '@playwright/test';

/** PLAN §9: at most 150 draw calls and 300k triangles per frame inside the globe. */
const MAX_CALLS = 150;
const MAX_TRIANGLES = 300_000;
/** The menu room with four sill globes, batched by surface and shadow settings. */
const MENU_MAX_CALLS = 125;

async function peak(page: Page, ms: number): Promise<{ calls: number; triangles: number }> {
  return page.evaluate(async (ms) => {
    let calls = 0;
    let triangles = 0;
    const end = performance.now() + ms;
    while (performance.now() < end) {
      await new Promise(requestAnimationFrame);
      const info = window.__game?.renderInfo();
      calls = Math.max(calls, info?.calls ?? 0);
      triangles = Math.max(triangles, info?.triangles ?? 0);
    }
    return { calls, triangles };
  }, ms);
}

for (const globe of [1, 3, 4]) {
  test(`high quality: globe ${globe} stays within the draw call and triangle budget`, async ({
    page,
  }) => {
    test.slow();
    await page.addInitScript(() => {
      localStorage.setItem('kaledos.menu.quality', 'high');
    });
    await page.goto(`./?seed=12345&debug=1&globe=${globe}`);
    await page.waitForFunction(() => window.__game?.roomReady === true);
    await page.getByRole('button', { name: 'Žaisti' }).click();
    await page.waitForFunction(() => window.__game?.state === 'Playing');
    test.expect(await page.evaluate(() => window.__game?.renderInfo().quality)).toBe('high');

    const play = await peak(page, 1500);
    test.expect(play.calls).toBeGreaterThan(20);
    test.expect(play.calls).toBeLessThanOrEqual(MAX_CALLS);
    test.expect(play.triangles).toBeLessThanOrEqual(MAX_TRIANGLES);

    await page.evaluate(
      (event) => {
        window.__game?.debug.forceShake(event);
      },
      globe === 3 ? 'span-collapse' : globe === 4 ? 'snow-slab' : 'elf-tumble',
    );
    const shake = await peak(page, 2000);
    test.expect(shake.calls).toBeLessThanOrEqual(MAX_CALLS);
    test.expect(shake.triangles).toBeLessThanOrEqual(MAX_TRIANGLES);
  });
}

test('medium quality: the menu room stays within its draw call budget', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('kaledos.menu.quality', 'medium');
  });
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  const menu = await peak(page, 1000);
  test.expect(menu.calls).toBeGreaterThan(20);
  test.expect(menu.calls).toBeLessThanOrEqual(MENU_MAX_CALLS);
});
