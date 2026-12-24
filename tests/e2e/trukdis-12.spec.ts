import { expect, test } from '@playwright/test';
import { riddleGuard } from './trukdis-12';

test('#12 Sniego seniai sargai: Space asks, number keys answer', async ({ page }) => {
  await riddleGuard(
    page,
    (button) => button.click(),
    () => page.keyboard.press('Space'),
    async (index) => {
      const asked = () => page.evaluate(() => window.__game?.sim.prompt?.question ?? null);
      const question = await asked();
      expect(question).not.toBeNull();
      // The browser's own shortcuts (Alt+1 switches tabs) are not an answer.
      for (const modifier of ['Alt', 'Control', 'Meta']) {
        await page.keyboard.press(`${modifier}+Digit${index + 1}`);
        expect(await asked()).toBe(question);
      }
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
