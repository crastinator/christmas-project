import { expect, test } from '@playwright/test';
import { riddleGuard } from './trukdis-12';

test('#12 Sniego seniai sargai: Space asks, number keys answer', async ({ page }) => {
  await riddleGuard(
    page,
    (button) => button.click(),
    () => page.keyboard.press('Space'),
    async (index, card) => {
      // The browser's own shortcuts (Alt+1 switches tabs) are not an answer.
      await page.keyboard.press(`Alt+Digit${index + 1}`);
      await page.keyboard.press(`Control+Digit${index + 1}`);
      await expect(card).toBeVisible();
      await page.keyboard.press(`Digit${index + 1}`);
    },
  );
});

test('#12 Sniego seniai sargai: the mouse answers too', async ({ page }) => {
  await riddleGuard(
    page,
    (button) => button.click(),
    () => page.keyboard.press('Enter'),
    (index, card) => card.getByRole('button').nth(index).click(),
  );
});
