import { test } from '@playwright/test';
import { intoTheFog } from './trukdis-09';

test('#9 Žalias rūkas on a phone: the fog sends the elf back and the note shows', async ({
  page,
}) => {
  await intoTheFog(page, (button) => button.tap());
});
