import { test } from '@playwright/test';
import { solveGlade } from './trukdis-15';

test('#15 Užburtos eglės: the glade is found, left, watched twice and solved with the keyboard', async ({
  page,
}) => {
  test.slow();
  await solveGlade(page, {
    tap: (target) => target.click(),
    act: () => page.keyboard.press('Space'),
    replay: () => page.keyboard.press('KeyR'),
    leave: () => page.keyboard.press('Escape'),
  });
});
