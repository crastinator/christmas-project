import { expect, test } from '@playwright/test';
import { solveGlade } from './trukdis-15';

test('#15 Užburtos eglės: the glade is found, left, watched twice and solved by touch', async ({
  page,
}) => {
  test.slow();
  const tapNamed = async (name: string) => {
    const button = page.getByRole('button', { name });
    await expect(button).toBeVisible();
    const box = await button.boundingBox();
    expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44);
    await button.tap();
  };
  await solveGlade(page, {
    tap: (target) => target.tap(),
    act: async () => {
      const action = page.locator('.touch-action');
      await expect(action).toBeEnabled();
      await action.tap();
    },
    replay: () => tapNamed('Rodyti dar kartą'),
    leave: tapNamed,
  });
});
