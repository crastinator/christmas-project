import { test } from '@playwright/test';
import {
  expectGlobeWithoutZFighting,
  expectMemoryWithoutZFighting,
  expectPrologueWithoutZFighting,
  expectRoomWithoutZFighting,
} from './z-fighting';

test('the menu room has no z-fighting', async ({ page }) => {
  await expectRoomWithoutZFighting(page);
});

test('the prologue has no z-fighting: the hand, the shards, the note, the elf', async ({
  page,
}) => {
  test.slow();
  await expectPrologueWithoutZFighting(page, [7, 13.5, 20, 34]);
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

test('memory III has no z-fighting, over the bridges or in either study', async ({ page }) => {
  test.slow();
  await expectMemoryWithoutZFighting(page, 3, { past: [6, 14, 18.6, 22.2], study: [26] });
});

test('the finale has no z-fighting, on the mountain or in the study', async ({ page }) => {
  test.slow();
  await expectMemoryWithoutZFighting(page, 4, { past: [6, 30, 38, 42, 47, 51], study: [24] });
});

for (const globe of [1, 2, 3, 4]) {
  test(`globe ${globe} has no z-fighting`, async ({ page }) => {
    test.slow();
    await expectGlobeWithoutZFighting(page, globe);
  });
}
