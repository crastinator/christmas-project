import { expect, test } from '@playwright/test';

test('#3 Anglių lietus: coal shatters nearby and the screen darkens, never fully', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('./?seed=12345&debug=1');
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await expect(page.locator('.hud-curses')).toContainText('Anglių lietus');
  const dim = page.locator('.screen-dim');
  await expect(dim).toHaveCSS('opacity', '0');

  // The first volley comes 6 s in and its first lump lands near the standing elf 1.5 s later.
  await page.waitForFunction(
    () => (window.__game?.sim.stats.get('view.visibility') ?? 1) < 1,
    null,
    { timeout: 15_000 },
  );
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
  await page.waitForFunction(() => window.__game?.sim.stats.get('view.visibility') === 1, null, {
    timeout: 6_000,
  });
  await expect(page.getByText('Anglių dūmai!')).toBeHidden();

  await page.evaluate(() => {
    window.__game?.sim.rules.deactivate('trukdis-03');
  });
  await expect(page.locator('[data-id="trukdis-03:smoke"]')).toHaveCount(0);
  await expect(dim).toHaveCSS('opacity', '0');
  expect(errors).toEqual([]);
});
