import type { Page } from '@playwright/test';

/** Opens the room with the forest done. */
export async function openRoom(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      'supurtytos-kaledos.save.v1',
      JSON.stringify({ version: 1, completed: ['forest'] }),
    );
  });
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  return errors;
}

export async function playMemory(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Istorija' }).click();
  await page.getByRole('button', { name: 'Žiūrėti: Prisiminimas I · Prieš 50 metų' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Memory');
}

export async function openMemory(page: Page): Promise<string[]> {
  const errors = await openRoom(page);
  await playMemory(page);
  return errors;
}
