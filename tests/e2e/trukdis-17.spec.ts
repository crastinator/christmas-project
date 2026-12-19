import { test } from '@playwright/test';
import { baubleHit } from './trukdis-17';

test('#17 Lavina: baubles roll after the rumble; one breaks on the elf for a heart', async ({
  page,
}) => {
  await baubleHit(page, (button) => button.click());
});
