import { expect, test } from '@playwright/test';
import { riddleGuard } from './trukdis-12';

test('#12 Sniego seniai sargai: touch – the action button asks, a tap answers', async ({
  page,
}) => {
  const action = page.locator('.touch-action');
  await riddleGuard(
    page,
    (button) => button.tap(),
    async () => {
      await expect(action).toBeEnabled();
      await action.tap();
    },
    (index, card) => card.getByRole('button').nth(index).tap(),
  );
});
