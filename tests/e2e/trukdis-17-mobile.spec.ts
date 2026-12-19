import { test } from '@playwright/test';
import { baubleHit } from './trukdis-17';

test('#17 Lavina: on a phone the rumble, the baubles and the lost heart show', async ({ page }) => {
  await baubleHit(page, (button) => button.tap());
});
