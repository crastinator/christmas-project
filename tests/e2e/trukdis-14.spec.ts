import { test } from '@playwright/test';
import { letterRain } from './trukdis-14';

test('#14 Grinčo juokas: the laugh drops „CHA“ on the still elf', async ({ page }) => {
  await letterRain(page, (button) => button.click());
});
