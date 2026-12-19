import { test } from '@playwright/test';
import { needleHit } from './trukdis-11';

test('#11 Ledo kerai on a phone: the needle hit shows', async ({ page }) => {
  await needleHit(page, (button) => button.tap());
});
