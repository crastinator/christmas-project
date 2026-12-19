import { expect, test } from '@playwright/test';
import { repeatTrees } from './trukdis-15';

test('#15 Užburtos eglės: touch – the action button touches the spruces', async ({ page }) => {
  const action = page.locator('.touch-action');
  await repeatTrees(
    page,
    (name) => page.getByRole('button', { name }).tap(),
    async () => {
      await expect(action).toBeEnabled();
      await action.tap();
    },
  );
});
