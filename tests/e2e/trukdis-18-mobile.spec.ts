import { test } from '@playwright/test';
import { dogBoot } from './trukdis-18';

test('#18 Grinčo šuo: touch – the boot returns automatically', async ({ page }) => {
  await dogBoot(page, (button) => button.tap());
});
