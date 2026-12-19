import { expect, test } from '@playwright/test';
import { dogBoot } from './trukdis-18';

test('#18 Grinčo šuo: touch – the action button puts the boot back on', async ({ page }) => {
  const action = page.locator('.touch-action');
  await dogBoot(
    page,
    (button) => button.tap(),
    async () => {
      await expect(action).toBeEnabled();
      await action.tap();
    },
  );
});
