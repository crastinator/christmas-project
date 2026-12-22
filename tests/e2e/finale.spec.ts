import { expect, test, type Page } from '@playwright/test';
import { openMemory } from './memory';

const FINALE = 4;
const line = (page: Page) => page.locator('.cutscene-line');
const seek = (page: Page, time: number) =>
  page.evaluate((t) => {
    window.__game?.seekMemory(t);
  }, time);

test('the finale plays through the past, the study and the mountain to the room', async ({
  page,
}) => {
  const errors = await openMemory(page, FINALE);
  for (const [time, text] of [
    [6, 'padengė stalą dviem'],
    [12, 'ir nesustojo'],
    [19, 'Dvylika šukių vėl tapo viena žvaigžde'],
    [28, 'pasiekė Ledinį kalną'],
    [41, 'Atleisk, kad vėluoju'],
    [46, 'pristūmė antrą kėdę'],
  ] as const) {
    await seek(page, time);
    await expect(line(page)).toContainText(text);
    // PLAN §9: the heaviest scene still keeps to a globe's budget.
    const info = await page.evaluate(() => window.__game?.renderInfo());
    expect(info?.calls).toBeLessThanOrEqual(150);
    expect(info?.triangles).toBeLessThanOrEqual(300_000);
  }
  await seek(page, 57.5);
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  await expect(page.locator('.cutscene')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Žaisti' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Esc on the mountain goes straight back to the room, and it can be watched again', async ({
  page,
}) => {
  test.slow();
  // The room shot at rest: once the scene opens, the camera is already gliding away from it.
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  const room = await page.evaluate(() => window.__game?.roomCamera());
  const errors = await openMemory(page, FINALE);
  for (const time of [17, 45]) {
    await seek(page, time);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__game?.state === 'Menu');
    await expect
      .poll(async () => {
        const now = await page.evaluate(() => window.__game?.roomCamera());
        return Math.hypot((now?.x ?? 99) - (room?.x ?? 0), (now?.z ?? 99) - (room?.z ?? 0));
      })
      .toBeLessThan(0.5);
    // The star is whole and the clock at midnight again, wherever the scene was left.
    expect(await page.evaluate(() => window.__game?.roomNight())).toEqual({ star: 1, hour: 24 });
    await page.getByRole('button', { name: 'Istorija' }).click();
    await page.getByRole('button', { name: 'Žiūrėti: Finalas ·' }).click();
    await page.waitForFunction(() => window.__game?.state === 'Memory');
  }
  expect(errors).toEqual([]);
});

test('the first time, the star waits for the finale; then the room keeps it whole', async ({
  page,
}) => {
  test.slow();
  await page.addInitScript(() => {
    if (localStorage.getItem('supurtytos-kaledos.save.v1')) return;
    localStorage.setItem(
      'supurtytos-kaledos.save.v1',
      JSON.stringify({ version: 1, completed: ['forest', 'lakes', 'bridges'] }),
    );
  });
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await page.evaluate(() => {
    window.__game?.debug.solveAll();
  });
  await page.waitForFunction(() => window.__game?.state === 'Memory', null, { timeout: 60_000 });
  const before = await page.evaluate(() => window.__game?.roomNight());
  expect(before?.star).toBeLessThan(1);
  expect(before?.hour).toBe(23);
  await seek(page, 57.5);
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  expect(await page.evaluate(() => window.__game?.roomNight())).toEqual({ star: 1, hour: 24 });
});

test('with reduced motion the finale still plays to its end', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await openMemory(page, FINALE);
  await seek(page, 46);
  await expect(line(page)).toContainText('Man tas pats');
  await seek(page, 57.5);
  await page.waitForFunction(() => window.__game?.state === 'Menu');
  expect(errors).toEqual([]);
});
