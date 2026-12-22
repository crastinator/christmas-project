import type { Page } from '@playwright/test';

/** Opens the menu with the forest done, without waiting for the room to load. */
export async function openMenu(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem(
      'supurtytos-kaledos.save.v1',
      JSON.stringify({ version: 1, completed: ['forest'] }),
    );
  });
  await page.goto('./?seed=12345&debug=1');
}

/** Opens the room with the forest done. */
export async function openRoom(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await openMenu(page);
  await page.waitForFunction(() => window.__game?.roomReady === true);
  return errors;
}

/** Records how black the scene's overlay is in every painted frame it is up. */
export async function recordBlack(page: Page): Promise<() => Promise<number[]>> {
  await page.evaluate(() => {
    const seen: number[] = [];
    Object.assign(window, { __black: seen });
    const sample = () => {
      requestAnimationFrame(sample);
      const root = document.querySelector<HTMLElement>('.cutscene');
      const black = document.querySelector<HTMLElement>('.cutscene-black');
      if (root && !root.hidden) seen.push(Number(black?.style.opacity));
    };
    requestAnimationFrame(sample);
  });
  return () => page.evaluate(() => (window as unknown as { __black: number[] }).__black);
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
