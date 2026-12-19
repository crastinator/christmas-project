import { test } from '@playwright/test';
import { needleHit } from './trukdis-11';

test('#11 Ledo kerai: a spruce freezes as the elf passes and its needle stuns him', async ({
  page,
}) => {
  await needleHit(page, (button) => button.click());
});
