import { test } from '@playwright/test';
import { riddleGuard } from './trukdis-12';

test('#12 Sniego seniai sargai: Space asks, number keys answer', async ({ page }) => {
  await riddleGuard(
    page,
    (button) => button.click(),
    () => page.keyboard.press('Space'),
    (index) => page.keyboard.press(`Digit${index + 1}`),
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
