import { test } from '@playwright/test';
import { repeatTrees } from './trukdis-15';

test('#15 Užburtos eglės: watch the spruces, touch them in order with Space', async ({ page }) => {
  await repeatTrees(
    page,
    (name) => page.getByRole('button', { name }).click(),
    () => page.keyboard.press('Space'),
  );
});
