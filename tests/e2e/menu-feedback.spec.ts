import { expect, test, type Page } from '@playwright/test';
import type { Howl } from 'howler';

declare global {
  interface Window {
    testSoundSources: { loop: boolean; duration: number }[];
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.testSoundSources = [];
    const proto = AudioBufferSourceNode.prototype;
    // eslint-disable-next-line @typescript-eslint/unbound-method -- the proxy forwards the source as this.
    proto.start = new Proxy(proto.start, {
      apply(
        target,
        source: AudioBufferSourceNode,
        args: Parameters<AudioBufferSourceNode['start']>,
      ) {
        const duration = source.buffer?.duration ?? 0;
        if (duration > 0.02) window.testSoundSources.push({ loop: source.loop, duration });
        Reflect.apply(target, source, args);
      },
    });
  });
});

function started(page: Page, loopsOnly = false) {
  return page.evaluate(
    (loops) => window.testSoundSources.filter((source) => !loops || source.loop).length,
    loopsOnly,
  );
}

test('the room unlocks at low volume and the slider adjusts the live mix', async ({ page }) => {
  await page.goto('./?seed=12345&debug=1');
  await page.waitForFunction(() => window.__game?.roomReady === true);
  const sound = page.getByRole('slider', { name: 'Garsas' });
  const gain = () => page.evaluate(() => Howler.masterGain.gain.value);
  await expect(sound).toHaveValue('25');
  expect(await started(page)).toBe(0);
  await page.mouse.click(10, 10);
  await expect.poll(() => started(page, true)).toBe(2);
  await expect.poll(gain).toBeCloseTo(0.25);

  await sound.press('ArrowLeft');
  await expect(sound).toHaveValue('24');
  await expect(sound).toHaveAttribute('aria-valuetext', '24 %');
  await expect.poll(gain).toBeCloseTo(0.24);
  expect(await started(page, true)).toBe(2);

  const fire = await page.evaluate(() => window.__game?.toyScreenPos('fire'));
  if (!fire) throw new Error('Fireplace is not on screen');
  await page.mouse.click(fire.x, fire.y);
  await expect.poll(() => page.evaluate(() => window.__game?.roomToys()?.fireOn)).toBe(false);
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.testSoundSources.some(
          ({ loop, duration }) => !loop && duration > 0.3 && duration < 0.45,
        ),
      ),
    )
    .toBe(true);

  const glass = await page.evaluate(() => window.__game?.toyScreenPos('window'));
  if (!glass) throw new Error('Window is not on screen');
  for (let i = 0; i < 3; i++) await page.mouse.click(glass.x, glass.y);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.testSoundSources.filter(({ duration }) => Math.abs(duration - 0.34) < 0.015)
            .length,
      ),
    )
    .toBe(3);
  await expect.poll(() => page.evaluate(() => window.__game?.roomToys()?.eyesShown)).toBe(1);

  await sound.press('Home');
  await expect.poll(gain).toBe(0);
  const stopped = await started(page);
  await page.mouse.click(fire.x, fire.y);
  await expect.poll(() => page.evaluate(() => window.__game?.roomToys()?.fireOn)).toBe(true);
  expect(await started(page)).toBe(stopped);
});

test('mute survives a reload and keeps the globe entrance silent', async ({ page }) => {
  // The full camera fly-in is covered in menu.spec.ts; here only the audio matters.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?seed=12345&debug=1');
  const sound = page.getByRole('slider', { name: 'Garsas' });
  await sound.press('Home');
  await expect(sound).toHaveValue('0');

  await page.reload();
  await expect(sound).toHaveValue('0');
  // An unloaded chime would be skipped even if mute were broken.
  await page.waitForFunction(() => {
    const { _howls } = Howler as typeof Howler & { _howls: (Howl & { _src: string })[] };
    return _howls.some(
      (clip) => clip.state() === 'loaded' && clip._src.endsWith('/audio/globe-enter.mp3'),
    );
  });
  await page.getByRole('button', { name: 'Žaisti' }).click();
  await page.waitForFunction(() => window.__game?.state === 'Playing');
  expect(await started(page)).toBe(0);
});
