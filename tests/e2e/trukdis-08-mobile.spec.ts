import { expect, test } from '@playwright/test';
import { jumpMound } from './trukdis-08';

test('#8 Pūga: touch – the action button jumps the mound', async ({ page }) => {
  const action = page.locator('.touch-action');
  await jumpMound(
    page,
    (button) => button.tap(),
    async () => {
      await expect(action).toBeEnabled();
      await action.tap();
    },
  );
});
