import { expect, type Locator, type Page } from '@playwright/test';

/** Puts the elf by the first guard still barring the way, on the side of the start. */
async function standByGuard(page: Page): Promise<void> {
  await page.evaluate(() => {
    const game = window.__game;
    const it = [...(game?.sim.interactions.all() ?? [])].find(
      (i) => i.id.startsWith('trukdis-12/guard:') && i.enabled(),
    );
    if (!game || !it) throw new Error('no guard');
    const { spawn } = game.sim.world;
    const d = Math.hypot(spawn.x - it.x, spawn.z - it.z) || 1;
    const reach = it.radius - 0.2;
    game.teleport(it.x + ((spawn.x - it.x) / d) * reach, it.z + ((spawn.z - it.z) / d) * reach);
  });
}

/** The card's answer index for the right (`true`) or a wrong answer: the right key ends in „a“. */
async function answerIndex(page: Page, right: boolean): Promise<number> {
  return page.evaluate((right) => {
    const p = window.__game?.sim.prompt;
    if (!p) throw new Error('no question');
    return p.answers.findIndex((k) => (k === `${p.question}a`) === right);
  }, right);
}

/**
 * The catalogue trial of #12 on one device: talk to a snowman with the device's own action, answer
 * wrong (back to the start), talk again and answer right (he steps aside).
 */
export async function riddleGuard(
  page: Page,
  tap: (button: Locator) => Promise<void>,
  interact: () => Promise<void>,
  answer: (index: number, card: Locator) => Promise<void>,
): Promise<void> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?seed=12345&debug=1');
  await tap(page.getByRole('button', { name: 'Grinčo trukdžiai' }));
  await tap(
    page.getByRole('button', { name: 'Išbandyti „Sniego seniai sargai“ 1-ajame gaublyje' }),
  );
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await page.evaluate(() => window.__game?.sim.rules.activeIds())).toEqual(['trukdis-12']);
  const card = page.getByRole('dialog', { name: /\?$/ });
  const guards = () =>
    page.evaluate(
      () =>
        [...(window.__game?.sim.interactions.all() ?? [])].filter(
          (i) => i.id.startsWith('trukdis-12/guard:') && i.enabled(),
        ).length,
    );
  const before = await guards();
  expect(before).toBeGreaterThan(0);

  await standByGuard(page);
  await expect(page.locator('.touch-action, .hud-prompt').first()).toContainText(/Kalbinti/);
  await interact();
  await expect(card).toBeVisible();
  await expect(card.getByText('Sniego senis klausia')).toBeVisible();
  await expect(card.getByRole('button')).toHaveCount(3);
  await answer(await answerIndex(page, false), card);
  await expect(card).toBeHidden();
  await expect(page.getByText('Neteisingai! Atgal į pradžią')).toBeVisible();
  const home = await page.evaluate(() => {
    const g = window.__game;
    return !!g && g.sim.player.x === g.sim.world.spawn.x && g.sim.player.z === g.sim.world.spawn.z;
  });
  expect(home).toBe(true);
  expect(await guards()).toBe(before);

  await standByGuard(page);
  await expect(page.locator('.touch-action, .hud-prompt').first()).toContainText(/Kalbinti/);
  await interact();
  await expect(card).toBeVisible();
  await answer(await answerIndex(page, true), card);
  await expect(card).toBeHidden();
  await expect(page.getByText('Teisingai! Sargas pasitraukė')).toBeVisible();
  expect(await guards()).toBe(before - 1);

  await page.evaluate(() => window.__game?.sim.rules.deactivate('trukdis-12'));
  await expect(page.getByText('Teisingai! Sargas pasitraukė')).toHaveCount(0);
  expect(errors).toEqual([]);
}
