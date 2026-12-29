import { test } from '@playwright/test';
import { penguinGift } from './trukdis-13';

test('#13 Pikti pingvinai: on a phone the action button hands over the gift', async ({ page }) => {
  await penguinGift(
    page,
    (button) => button.tap(),
    () => page.locator('.touch-action').tap(),
  );
});
