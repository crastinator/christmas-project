import { test } from '@playwright/test';
import { jumpMound } from './trukdis-08';

test('#8 Pūga: keyboard – the storm raises a mound and Space jumps it', async ({ page }) => {
  await jumpMound(
    page,
    (button) => button.click(),
    () => page.keyboard.press('Space'),
  );
});
