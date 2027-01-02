import { expect, test, type Page } from '@playwright/test';
import type { ToyId } from '../../src/room/toys';

declare global {
  interface Window {
    testVibrations: (number | number[])[];
  }
}

async function tapToy(page: Page, toy: ToyId, times = 1): Promise<void> {
  const pos = await page.evaluate((id) => window.__game?.toyScreenPos(id), toy);
  if (!pos) throw new Error(`${toy} is not on screen`);
  // One lookup, then the taps back to back: a slow runner must not stretch a knock series.
  for (let i = 0; i < times; i++) await page.touchscreen.tap(pos.x, pos.y);
}

async function mockVibration(page: Page, accepts = true): Promise<void> {
  await page.addInitScript((allowed) => {
    window.testVibrations = [];
    Object.defineProperty(navigator, 'vibrate', {
      value: (pattern: number | number[]) => {
        window.testVibrations.push(pattern);
        return allowed;
      },
    });
  }, accepts);
}

async function openVibration(page: Page) {
  await page.getByRole('button', { name: 'Nustatymai' }).tap();
  await page.getByRole('button', { name: 'Vibracija', exact: true }).tap();
  return page.getByRole('dialog', { name: 'Vibracija' });
}

test('clock and window taps pulse even when audio is muted', async ({ page }) => {
  await page.setViewportSize({ width: 915, height: 412 });
  await mockVibration(page);
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);

  const settings = page.getByRole('button', { name: 'Nustatymai' });
  await settings.tap();
  const sound = page.getByRole('slider', { name: 'Garsas' });
  await sound.tap({ position: { x: 2, y: 22 } });
  await expect(sound).toHaveValue('0');
  await settings.tap();
  expect(await page.evaluate(() => window.testVibrations)).toEqual([]);

  await tapToy(page, 'clock');
  await tapToy(page, 'window', 3);
  expect(await page.evaluate(() => window.testVibrations)).toEqual([65, 55, 55, [70, 75, 90]]);
  expect(await page.evaluate(() => window.__game?.roomToys()?.eyesShown)).toBe(1);
});

test('the mobile vibration test respects a persistent switch', async ({ page }) => {
  await mockVibration(page);
  await page.goto('./?seed=12345&debug=1');
  const panel = await openVibration(page);
  const close = panel.getByRole('button', { name: 'Uždaryti' });
  const vibration = panel.getByRole('checkbox', { name: 'Vibracija' });
  const testPulse = panel.getByRole('button', { name: 'Išbandyti vibraciją' });
  const pulses = () => page.evaluate(() => window.testVibrations);
  await expect(vibration).toBeChecked();
  await expect(panel.getByText('Haptic feedback', { exact: false })).toBeVisible();
  await testPulse.tap();
  expect(await pulses()).toEqual([300]);
  await expect(panel.getByRole('status')).toHaveText(
    'Naršyklė priėmė komandą. Ar pajutai vibraciją?',
  );
  await vibration.tap();
  await expect(vibration).not.toBeChecked();
  await testPulse.tap();
  await expect(panel.getByRole('status')).toContainText('pirma įjunk vibraciją');
  expect(await pulses()).toEqual([300, 0]);

  await page.reload();
  await openVibration(page);
  await expect(vibration).not.toBeChecked();
  await vibration.tap();
  await close.tap();
  await page.getByRole('button', { name: 'Žaisti' }).tap();
  await expect.poll(pulses).toEqual([85]);
});

test('with no Vibration API, the help panel explains why and the room still reacts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 839 });
  await page.addInitScript(() => Object.defineProperty(navigator, 'vibrate', { value: undefined }));
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  const panel = await openVibration(page);
  await expect(
    panel.getByText('Ši naršyklė nepalaiko svetainių vibracijos.', { exact: false }),
  ).toBeVisible();
  await expect(panel.getByRole('checkbox')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Uždaryti' }).tap();
  await tapToy(page, 'fire');
  expect(await page.evaluate(() => window.__game?.roomToys()?.fireOn)).toBe(false);
  await tapToy(page, 'clock');
  expect(errors).toEqual([]);
});

test('Android Firefox shows the fallback even when its API returns true', async ({ page }) => {
  await mockVibration(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0',
    });
  });
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  const panel = await openVibration(page);
  await expect(
    panel.getByText('„Firefox“ sistemoje „Android“ svetainių vibracija neveikia.', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Išbandyti vibraciją' })).toHaveCount(0);
  await panel.getByRole('button', { name: 'Uždaryti' }).tap();
  await tapToy(page, 'clock');
  expect(await page.evaluate(() => window.testVibrations)).toEqual([]);
});

test('browser rejection is shown separately from command acceptance', async ({ page }) => {
  await mockVibration(page, false);
  await page.goto('./?seed=12345&debug=1');
  const panel = await openVibration(page);
  await panel.getByRole('button', { name: 'Išbandyti vibraciją' }).tap();
  await expect(panel.getByRole('status')).toContainText('Naršyklė atmetė komandą');
});
