import type { Page } from '@playwright/test';

const GLOBES = ['forest', 'lakes', 'bridges', 'cave'];
const TITLES = ['Prisiminimas I ·', 'Prisiminimas II ·', 'Prisiminimas III ·', 'Finalas ·'];

/** Opens the menu with the first `globe` globes done, without waiting for the room to load. */
export async function openMenu(page: Page, globe = 1): Promise<void> {
  await page.addInitScript(
    (completed) => {
      localStorage.setItem('supurtytos-kaledos.save.v1', JSON.stringify({ version: 1, completed }));
    },
    GLOBES.slice(0, globe),
  );
  await page.goto('./?seed=12345&debug=1');
}

/** Opens the room with the first `globe` globes done. */
export async function openRoom(page: Page, globe = 1): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await openMenu(page, globe);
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

/** Plays the memory of globe `globe` (1 = the forest) from „Istorija“. */
export async function playMemory(page: Page, globe = 1): Promise<void> {
  await page.getByRole('button', { name: 'Istorija' }).click();
  await page.getByRole('button', { name: `Žiūrėti: ${TITLES[globe - 1] ?? ''}` }).click();
  await page.waitForFunction(() => window.__game?.state === 'Memory');
}

/** Opens the room with the first `globe` globes done and plays the last one's memory. */
export async function openMemory(page: Page, globe = 1): Promise<string[]> {
  const errors = await openRoom(page, globe);
  await playMemory(page, globe);
  return errors;
}
