import { test } from '@playwright/test';
import { hearts } from './hearts';

test('hearts: three in the goal card, the last hit sends the elf home with all three', async ({
  page,
}) => {
  await hearts(page, (button) => button.click());
});
