import { expect, test, type Page } from '@playwright/test';

/** Steps the sim until the screen is dark or clear again; returns the ticks taken, or -1. */
function advanceUntil(page: Page, want: 'dark' | 'clear', maxTicks: number): Promise<number> {
  return page.evaluate(
    ([w, max]) => {
      const sim = window.__game?.sim;
      if (!sim) return -1;
      for (let i = 1; i <= max; i++) {
        sim.advance(1);
        const v = sim.stats.get('view.visibility');
        if (w === 'dark' ? v < 1 : v === 1) return i;
      }
      return -1;
    },
    [want, maxTicks] as const,
  );
}

test('#3 Anglių lietus: coal shatters nearby and the screen darkens, never fully', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  // #3 now falls in the bridges globe: the pinned trial runs it alone in globe 1.
  await page.goto('./?seed=12345&debug=1&curse=trukdis-03');
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await expect(page.locator('.hud-curses')).toContainText('Anglių lietus');
  const dim = page.locator('.screen-dim');
  await expect(dim).toHaveCSS('opacity', '0');

  // The first volley comes 6 s in and its first lump lands near the standing elf 1.5 s later.
  // Stepping the sim directly keeps this independent of how fast software WebGL renders on CI.
  const darkAfter = await advanceUntil(page, 'dark', 600);
  expect(darkAfter).toBeGreaterThan(0);
  await expect(page.getByText('Anglių dūmai!')).toBeVisible();
  await expect
    .poll(async () => Number(await dim.evaluate((el) => getComputedStyle(el).opacity)))
    .toBeGreaterThan(0.3);
  const opacity = Number(await dim.evaluate((el) => getComputedStyle(el).opacity));
  expect(opacity).toBeLessThan(1);
  // The HUD stays above the smoke.
  const z = await page.evaluate(() => ({
    dim: Number(getComputedStyle(document.querySelector('.screen-dim') as Element).zIndex),
    hud: Number(getComputedStyle(document.querySelector('.hud') as Element).zIndex),
  }));
  expect(z.hud).toBeGreaterThan(z.dim);

  // About 3 s after the hit the screen is clear again.
  const clearAfter = await advanceUntil(page, 'clear', 240);
  expect(clearAfter).toBeGreaterThan(0);
  await expect(page.getByText('Anglių dūmai!')).toBeHidden();

  await page.evaluate(() => {
    window.__game?.sim.rules.deactivate('trukdis-03');
  });
  await expect(page.locator('[data-id="trukdis-03:smoke"]')).toHaveCount(0);
  await expect(dim).toHaveCSS('opacity', '0');
  expect(errors).toEqual([]);
});

test('#3 Anglių lietus: leaving the globe in the smoke does not keep the menu dark', async ({
  page,
}) => {
  await page.goto('./?seed=12345&debug=1&curse=trukdis-03');
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  const dim = page.locator('.screen-dim');
  expect(await advanceUntil(page, 'dark', 600)).toBeGreaterThan(0);
  // Into the full-darkness hold (75 more ticks, 1.25 s) and pause at once: the sim then stands
  // still, so the smoke cannot clear on its own before leaving.
  await page.evaluate(() => window.__game?.sim.advance(14));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.__game?.state === 'Paused');
  await expect
    .poll(async () => Number(await dim.evaluate((el) => getComputedStyle(el).opacity)))
    .toBeGreaterThan(0.3);
  await page
    .getByRole('dialog', { name: 'Pauzė' })
    .getByRole('button', { name: 'Į meniu' })
    .click();
  await expect(dim).toHaveCSS('opacity', '0');
  await page.waitForFunction(() => window.__game?.state === 'Menu', undefined, { timeout: 30_000 });
  await expect(dim).toHaveCSS('opacity', '0');
});
