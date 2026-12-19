import { expect, test } from '@playwright/test';
import { heavyGift } from './trukdis-16';

test('#16 Sugadintos dovanos: touch – the action button carries the gift to the sleigh', async ({
  page,
}) => {
  const action = page.locator('.touch-action');
  await heavyGift(
    page,
    (button) => button.tap(),
    async () => {
      await expect(action).toBeEnabled();
      await action.tap();
    },
  );
});
