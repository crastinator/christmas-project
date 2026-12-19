import { test } from '@playwright/test';
import { heavyGift } from './trukdis-16';

test('#16 Sugadintos dovanos: carry, put down, pick up and deliver with Space', async ({
  page,
}) => {
  await heavyGift(
    page,
    (button) => button.click(),
    () => page.keyboard.press('Space'),
  );
});
