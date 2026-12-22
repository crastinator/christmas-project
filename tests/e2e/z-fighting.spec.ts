import { test } from '@playwright/test';
import {
  expectGlobeWithoutZFighting,
  expectMemoryWithoutZFighting,
  expectRoomWithoutZFighting,
} from './z-fighting';

test('the menu room has no z-fighting', async ({ page }) => {
  await expectRoomWithoutZFighting(page);
});

test('memory I has no z-fighting, in the past or in the study', async ({ page }) => {
  await expectMemoryWithoutZFighting(page, 1, { past: [6], study: [19] });
});

test('memory II has no z-fighting: writing, letter aloft, on the wind, drawer shut and open', async ({
  page,
}) => {
  test.slow();
  await expectMemoryWithoutZFighting(page, 2, { past: [7, 11.6, 15], study: [19, 21.4, 22.4] });
});

for (const globe of [1, 2, 3, 4]) {
  test(`globe ${globe} has no z-fighting`, async ({ page }) => {
    test.slow();
    await expectGlobeWithoutZFighting(page, globe);
  });
}
