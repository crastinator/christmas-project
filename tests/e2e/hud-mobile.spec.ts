import { expect, test, type Page } from '@playwright/test';

/** Visible boxes with these selectors, as they are painted (rotation included). */
async function overlaps(page: Page, a: string, b: string): Promise<string[]> {
  return page.evaluate(
    ([a, b]) => {
      const boxes = (selector: string) =>
        [...document.querySelectorAll<HTMLElement>(selector)]
          .filter((e) => e.checkVisibility({ visibilityProperty: true }))
          .map((e) => ({ name: e.className, r: e.getBoundingClientRect() }));
      return boxes(a).flatMap((p) =>
        boxes(b)
          .filter(
            (q) =>
              p.r.left < q.r.right &&
              q.r.left < p.r.right &&
              p.r.top < q.r.bottom &&
              q.r.top < p.r.bottom,
          )
          .map((q) => `${p.name} × ${q.name}`),
      );
    },
    [a, b] as const,
  );
}

for (const viewport of [
  { width: 360, height: 640 },
  { width: 412, height: 915 },
  { width: 640, height: 360 },
  { width: 915, height: 412 },
]) {
  test(`${viewport.width}×${viewport.height}: status tags, messages and goal scraps keep apart`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    // The bridges show two tags from the start: the key parts and the heavy gift.
    await page.goto('./?seed=12345&debug=1&globe=3');
    await page.getByRole('button', { name: 'Žaisti' }).tap();
    await page.waitForFunction(() => window.__game?.state === 'Playing');
    await expect(page.locator('.hud-indicator:visible')).toHaveCount(2);
    await page.evaluate(() => {
      window.__game?.sim.events.emit('lamp:lit', { index: 0, lit: 1, total: 3 });
    });
    await expect(page.locator('.hud-toast').last()).toBeVisible();

    const neighbors = '.hud-vitals, .hud-quest, .hud-toast, .hud-curses-toggle';
    expect(await overlaps(page, '.hud-indicator', neighbors)).toEqual([]);
    expect(await overlaps(page, '.hud-toast', '.hud-vitals, .hud-quest')).toEqual([]);

    // Reproduce wider glyph metrics without depending on the runner's installed fonts.
    if (viewport.width === 640) {
      await page.addStyleTag({ content: '.hud-indicators { letter-spacing: 0.06em; }' });
      expect(await overlaps(page, '.hud-indicator', neighbors)).toEqual([]);
    }
  });
}

for (const viewport of [
  { width: 360, height: 640 },
  { width: 412, height: 915 },
  { width: 640, height: 360 },
]) {
  test(`${viewport.width}×${viewport.height}: two open goals stay clear of the tags and let the stick through`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto('./?seed=12345&debug=1&globe=3');
    await page.getByRole('button', { name: 'Žaisti' }).tap();
    await page.waitForFunction(() => window.__game?.state === 'Playing');
    await page.evaluate(() => window.__game?.debug.solve('bridge'));
    await page.waitForFunction(() => {
      const goals = window.__game?.sim.goals;
      const shard = goals?.shards.find((s) => s.state === 'waiting');
      if (shard) window.__game?.teleport(shard.x, shard.z);
      return goals && goals.collected() > 0;
    });
    await expect(page.locator('.hud-goals li[data-status="active"]')).toHaveCount(2);
    await expect
      .poll(() => overlaps(page, '.hud-indicator', '.hud-vitals, .hud-quest'))
      .toEqual([]);

    // Only the lamp takes the tap: a thumb on the text reaches the stick behind it.
    const under = await page.evaluate(() => {
      const box = document.querySelector('.hud-goals')?.getBoundingClientRect();
      const lamp = document.querySelector('.hud-goals-toggle')?.getBoundingClientRect();
      if (!box || !lamp) throw new Error('no goals');
      const at = (r: DOMRect) => document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return {
        text: at(box)?.closest('.hud-goal-box') === null,
        lamp: at(lamp)?.closest('.hud-goals-toggle') !== null,
      };
    });
    expect(under).toEqual({ text: true, lamp: true });
  });
}
