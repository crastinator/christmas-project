import { expect, test } from '@playwright/test';
import { playWholeGlobe } from './playthrough';

test('phone: three globes and memories with the touch action button', async ({ page }) => {
  test.slow();
  await playWholeGlobe(
    page,
    async (p) => {
      const action = p.locator('.touch-action');
      await expect(action).toHaveText(/Uždegti|Padėti|Paimti|Pakloti/);
      await expect(action).toBeEnabled();
      const box = await action.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      await action.tap();
    },
    (p, target) => (target ?? p.getByRole('button', { name: 'Žaisti' })).tap(),
  );
});
