import { expect, it, vi } from 'vitest';
import { MenuSound } from './menuSound';

const stops = vi.hoisted(() => new Map<string, () => void>());
const plays = vi.hoisted(() => new Map<string, () => void>());
const volumes = vi.hoisted(() => new Map<string, (v?: number) => number>());
const loading = vi.hoisted(() => new Set<string>());
const onLoad = vi.hoisted(() => new Map<string, () => void>());

/** The file arrives: from now on it can play. */
function finishLoading(src: string): void {
  loading.delete(src);
  onLoad.get(src)?.();
}

vi.mock('howler', () => ({
  Howler: { volume: vi.fn() },
  Howl: class {
    readonly stop = vi.fn();
    readonly fade = vi.fn();
    readonly play = vi.fn();
    readonly rate = vi.fn();
    readonly volume = vi.fn(() => 0.3);
    readonly state = () => (loading.has(this.src) ? 'loading' : 'loaded');
    readonly playing = () => false;

    private readonly src: string;

    constructor(options: { src: string[] }) {
      this.src = options.src[0] ?? '';
      stops.set(this.src, this.stop);
      plays.set(this.src, this.play);
      volumes.set(this.src, this.volume);
    }

    on(_event: 'load', fn: () => void): void {
      onLoad.set(this.src, fn);
    }
  },
}));

it('stops the room but lets the globe chime finish, unless audio is muted or hidden', () => {
  const menu = new MenuSound('/', 25, true);
  menu.activate();
  menu.enterGlobe();
  const globe = stops.get('/audio/globe-enter.mp3');
  const music = stops.get('/audio/music-box.mp3');
  expect(globe).toHaveBeenCalledTimes(1); // The prior instance is stopped before playing.
  expect(music).toHaveBeenCalledTimes(1);
  menu.finishFlyIn();
  expect(music).toHaveBeenCalledTimes(2);
  expect(globe).toHaveBeenCalledTimes(1);
  menu.setVisible(false);
  expect(globe).toHaveBeenCalledTimes(2);
});

it('a skipped memory takes its wind and music box with it and wakes the study again', () => {
  const menu = new MenuSound('/', 25, true);
  menu.activate();
  menu.memory('enter');
  menu.memory('past');
  menu.memory('musicBox');
  expect(plays.get('/audio/abyss-wind.mp3')).toHaveBeenCalledTimes(1);
  expect(plays.get('/audio/memory-box.mp3')).toHaveBeenCalledTimes(1);
  menu.endMemory(true);
  expect(stops.get('/audio/abyss-wind.mp3')).toHaveBeenCalledTimes(1);
  // Hidden and shown again, the wind must not come back into the menu.
  menu.setVisible(false);
  menu.setVisible(true);
  expect(plays.get('/audio/abyss-wind.mp3')).toHaveBeenCalledTimes(1);
});

it('skipping the finale silences the clock, the bells and the tune', () => {
  const menu = new MenuSound('/', 25, true);
  menu.activate();
  menu.memory('midnight');
  menu.memory('sleighLands');
  menu.memory('tuneWhole');
  menu.endMemory(true);
  for (const name of ['midnight', 'sleigh-lands', 'memory-tune']) {
    expect(plays.get(`/audio/${name}.mp3`)).toHaveBeenCalledTimes(1);
    expect(stops.get(`/audio/${name}.mp3`)).toHaveBeenCalledTimes(2);
  }
});

it('skipping memory II silences its tune and its drawer', () => {
  const menu = new MenuSound('/', 25, true);
  menu.activate();
  menu.memory('musicBoxAway');
  menu.memory('drawerOpen');
  menu.endMemory(true);
  for (const name of ['memory-box-2', 'drawer-open']) {
    expect(plays.get(`/audio/${name}.mp3`)).toHaveBeenCalledTimes(1);
    // Once before it plays, once on the skip.
    expect(stops.get(`/audio/${name}.mp3`)).toHaveBeenCalledTimes(2);
  }
});

it('music that finishes loading during a memory stays silent until it ends', () => {
  const src = '/audio/music-box.mp3';
  loading.add(src);
  const menu = new MenuSound('/', 25, true);
  menu.activate();
  menu.memory('enter');
  finishLoading(src);
  expect(plays.get(src)).toHaveBeenCalledTimes(1);
  expect(volumes.get(src)).toHaveBeenLastCalledWith(0);
});

it('wind that finishes loading late still blows in the past, but not after it', () => {
  const src = '/audio/abyss-wind.mp3';
  for (const over of [false, true]) {
    loading.add(src);
    const menu = new MenuSound('/', 25, true);
    menu.activate();
    menu.memory('past');
    if (over) menu.memory('present');
    finishLoading(src);
    expect(plays.get(src)).toHaveBeenCalledTimes(over ? 0 : 1);
  }
});

it("wind that finishes loading under the finale's tune starts at the sheltered level", () => {
  const src = '/audio/abyss-wind.mp3';
  loading.add(src);
  const menu = new MenuSound('/', 25, true);
  menu.activate();
  menu.memory('past');
  menu.memory('tuneWhole');
  finishLoading(src);
  expect(volumes.get(src)).toHaveBeenLastCalledWith(0.1);
  menu.memory('home');
  menu.memory('past');
  expect(volumes.get(src)).toHaveBeenLastCalledWith(0.3);
});

it.each([
  [
    'hiding the tab',
    (menu: MenuSound) => {
      menu.setVisible(false);
    },
  ],
  [
    'skipping',
    (menu: MenuSound) => {
      menu.silencePrologue();
    },
  ],
])('%s stops the star still shattering in the prologue', (_name, stop) => {
  const menu = new MenuSound('/', 25, true);
  menu.activate();
  menu.prologue('starShatter');
  const shatter = stops.get('/audio/star-shatter.mp3');
  expect(shatter).toHaveBeenCalledTimes(1);
  stop(menu);
  expect(shatter).toHaveBeenCalledTimes(2);
});

it('memory III: the tune starts with the letter and is gone after the drawer', () => {
  const menu = new MenuSound('/', 25, true);
  menu.activate();
  menu.memory('letterTaken');
  expect(plays.get('/audio/memory-study.mp3')).toHaveBeenCalledTimes(1);
  menu.memory('drawerShut');
  expect(plays.get('/audio/drawer-shut.mp3')).toHaveBeenCalledTimes(1);
  // Once before it plays, once at the cut to the study now.
  menu.memory('present');
  expect(stops.get('/audio/memory-study.mp3')).toHaveBeenCalledTimes(2);
});

it("the finale's tune rings out when the scene ends, and stops when it is skipped or hidden", () => {
  const menu = new MenuSound('/', 25, true);
  menu.activate();
  menu.memory('tuneWhole');
  const tune = stops.get('/audio/memory-tune.mp3');
  // Once before it plays.
  expect(tune).toHaveBeenCalledTimes(1);
  menu.memory('home');
  menu.endMemory(false);
  expect(tune).toHaveBeenCalledTimes(1);
  menu.setVisible(false);
  expect(tune).toHaveBeenCalledTimes(2);
  menu.endMemory(true);
  expect(tune).toHaveBeenCalledTimes(3);
});
