import { test } from '@playwright/test';
import { intoTheFog } from './trukdis-09';

test('#9 Žalias rūkas: a fog cloud sends the elf back to the start', async ({ page }) => {
  await intoTheFog(page, (button) => button.click());
});
