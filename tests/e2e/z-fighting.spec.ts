import { test } from '@playwright/test';
import { expectGlobeWithoutZFighting, expectRoomWithoutZFighting } from './z-fighting';

test('the menu room has no z-fighting', async ({ page }) => {
  await expectRoomWithoutZFighting(page);
});

for (const globe of [1, 2, 3, 4]) {
  test(`globe ${globe} has no z-fighting`, async ({ page }) => {
    test.slow();
    await expectGlobeWithoutZFighting(page, globe);
  });
}
