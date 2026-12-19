import { test } from '@playwright/test';
import { letterRain } from './trukdis-14';

test('#14 Grinčo juokas on a phone: the laugh shows and the letters stun', async ({ page }) => {
  await letterRain(page, (button) => button.tap());
});
