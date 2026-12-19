import { test } from '@playwright/test';
import { hearts } from './hearts';

test('phone: the hearts show in the goal card and refill after fainting', async ({ page }) => {
  await hearts(page, (button) => button.tap());
});
