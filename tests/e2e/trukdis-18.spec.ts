import { test } from '@playwright/test';
import { dogBoot } from './trukdis-18';

test('#18 Grinčo šuo: the dog takes the boot; Space puts it back on', async ({ page }) => {
  await dogBoot(
    page,
    (button) => button.click(),
    () => page.keyboard.press('Space'),
  );
});
