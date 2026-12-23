import { expect, test } from '@playwright/test';
import { needleHit } from './trukdis-11';

test('#11 Ledo kerai: a spruce freezes as the elf passes and its needle stuns him', async ({
  page,
}) => {
  await needleHit(page, (button) => button.click());
});

test('#11 Ledo kerai: its shaders are ready before the globe is played', async ({ page }) => {
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.evaluate(() => {
    const sample = () => {
      const game = window.__game;
      if (game?.renderInfo().programs.some((key) => key.includes('ice-spell'))) {
        document.body.dataset.iceShaders = game.state;
      } else requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.getByRole('button', { name: 'Grinčo trukdžiai' }).click();
  await page.getByRole('button', { name: 'Išbandyti „Ledo kerai“ 1-ajame gaublyje' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-ice-shaders', 'TransitionIn');
});
