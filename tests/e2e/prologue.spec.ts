import { expect, test, type Page } from '@playwright/test';

// A fresh player: the prologue has not been seen (playwright.config.ts marks it seen elsewhere).
test.use({ storageState: { cookies: [], origins: [] } });

async function openRoom(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  return errors;
}

const state = (page: Page) => page.evaluate(() => window.__game?.state);

test('the first „Žaisti“ plays the prologue, which flies into the first globe', async ({
  page,
}) => {
  const errors = await openRoom(page);
  await page.getByRole('button', { name: 'Žaisti' }).click();
  expect(await state(page)).toBe('Prologue');
  await expect(page.getByRole('button', { name: 'Praleisti sceną' })).toBeFocused();
  await expect(page.locator('.menu-card')).toBeHidden();
  await expect(page.locator('.cutscene-line')).toContainText('Kelrodė žvaigždė', {
    timeout: 8_000,
  });

  // The note on the desk, then on to the end: the last shot hands over to the fly-in.
  await page.evaluate(() => {
    window.__game?.seekPrologue(21);
  });
  await expect(page.locator('.cutscene-note')).toHaveClass(/shown/);
  await expect(page.locator('.cutscene-note')).toContainText('– G.');
  await page.evaluate(() => {
    window.__game?.seekPrologue(37.9);
  });
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await expect(page.locator('.cutscene')).toBeHidden();
  expect(await page.evaluate(() => window.__game?.sim.world.theme)).toBe('forest');
  expect(await page.evaluate(() => localStorage.getItem('supurtytos-kaledos.prologue.v1'))).toBe(
    'seen',
  );
  expect(errors).toEqual([]);
});

test('„Praleisti“ skips into the globe, and after that „Žaisti“ goes straight in', async ({
  page,
}) => {
  const errors = await openRoom(page);
  await page.getByRole('button', { name: 'Žaisti' }).click();
  // A click on the picture does not skip it: only the button or Esc does.
  await page.mouse.click(200, 300);
  expect(await state(page)).toBe('Prologue');
  await page.getByRole('button', { name: 'Praleisti sceną' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');

  await page.reload();
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Žaisti' }).click();
  expect(await state(page)).toBe('TransitionIn');
  expect(errors).toEqual([]);
});

test('Esc skips the prologue, but not the fly-in after it', async ({ page }) => {
  await openRoom(page);
  await page.getByRole('button', { name: 'Žaisti' }).click();
  expect(await state(page)).toBe('Prologue');
  // Read in the same task as the press: a frame later a skipped flight would already be over.
  const after = await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    return { state: window.__game?.state, fly: window.__game?.flyProgress };
  });
  expect(after).toEqual({ state: 'TransitionIn', fly: 0 });
  await page.waitForFunction(() => window.__game?.state === 'Playing');
});

test('the Enter held from „Žaisti“ does not skip the prologue, a new one does', async ({
  page,
}) => {
  await openRoom(page);
  await page.getByRole('button', { name: 'Žaisti' }).focus();
  await page.keyboard.down('Enter');
  expect(await state(page)).toBe('Prologue');
  await expect(page.getByRole('button', { name: 'Praleisti sceną' })).toBeFocused();
  // Pressed again without a release: the browser marks it as a repeat.
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  expect(await state(page)).toBe('Prologue');
  await page.keyboard.up('Enter');
  await page.keyboard.press('Enter');
  expect(await state(page)).not.toBe('Prologue');
});

test('a game with progress from before the prologue is not held up by it', async ({ page }) => {
  await openRoom(page);
  await page.evaluate(() => {
    localStorage.setItem(
      'supurtytos-kaledos.save.v1',
      JSON.stringify({ version: 1, completed: ['forest'] }),
    );
  });
  await page.reload();
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Žaisti' }).click();
  expect(await state(page)).toBe('TransitionIn');
});

test('„Istorija“ lists the scenes and replays the prologue back to the room', async ({ page }) => {
  test.slow();
  const errors = await openRoom(page);
  await page.getByRole('button', { name: 'Istorija' }).click();
  const story = page.getByRole('dialog', { name: 'Istorija' });
  // Nothing seen yet: every scene is listed, none can be watched.
  await expect(story.getByText('Dar neatrasta')).toHaveCount(5);
  await story.getByRole('button', { name: 'Uždaryti' }).click();

  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.getByRole('button', { name: 'Praleisti sceną' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  await page.reload();
  await page.waitForFunction(() => window.__game?.roomReady === true);

  await page.getByRole('button', { name: 'Istorija' }).click();
  await expect(story.getByText('Dar neatrasta')).toHaveCount(4);
  await story.getByRole('button', { name: 'Žiūrėti: Prologas · Pavogta žvaigždė' }).click();
  expect(await state(page)).toBe('Prologue');
  await page.keyboard.press('Escape');
  expect(await state(page)).toBe('Menu');
  await expect(page.getByRole('button', { name: 'Žaisti' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('„Istorija“ replays a memory of a globe already done', async ({ page }) => {
  await openRoom(page);
  await page.evaluate(() => {
    localStorage.setItem(
      'supurtytos-kaledos.save.v1',
      JSON.stringify({ version: 1, completed: ['forest'] }),
    );
  });
  await page.reload();
  await page.waitForFunction(() => window.__game?.roomReady === true);
  await page.getByRole('button', { name: 'Istorija' }).click();
  // This save predates the prologue: it must not stay locked forever.
  await expect(
    page.getByRole('button', { name: 'Žiūrėti: Prologas · Pavogta žvaigždė' }),
  ).toBeVisible();
  await page
    .getByRole('dialog', { name: 'Istorija' })
    .getByRole('button', { name: 'Žiūrėti: Prisiminimas I · Prieš 50 metų' })
    .click();
  expect(await state(page)).toBe('Memory');
  await page.getByRole('button', { name: 'Praleisti sceną' }).click();
  expect(await state(page)).toBe('Menu');
});
