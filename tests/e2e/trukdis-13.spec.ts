import { test } from '@playwright/test';
import { penguinGift, penguinSlide } from './trukdis-13';

test('#13 Pikti pingvinai: they peck until Space hands them the gift', async ({ page }) => {
  await penguinGift(
    page,
    (button) => button.click(),
    () => page.keyboard.press('Space'),
  );
});

test('#13 Pikti pingvinai: on the lakes one slides into the elf', async ({ page }) => {
  await penguinSlide(page);
});
