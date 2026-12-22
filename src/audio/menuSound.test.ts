import { expect, it, vi } from 'vitest';
import { MenuSound } from './menuSound';

const stops = vi.hoisted(() => new Map<string, () => void>());
const plays = vi.hoisted(() => new Map<string, () => void>());

vi.mock('howler', () => ({
  Howler: { volume: vi.fn() },
  Howl: class {
    readonly stop = vi.fn();
    readonly on = vi.fn();
    readonly fade = vi.fn();
    readonly play = vi.fn();
    readonly rate = vi.fn();
    readonly volume = vi.fn(() => 0.3);
    readonly state = () => 'loaded';
    readonly playing = () => false;

    constructor(options: { src: string[] }) {
      stops.set(options.src[0] ?? '', this.stop);
      plays.set(options.src[0] ?? '', this.play);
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
  menu.endMemory();
  expect(stops.get('/audio/abyss-wind.mp3')).toHaveBeenCalledTimes(1);
  // Hidden and shown again, the wind must not come back into the menu.
  menu.setVisible(false);
  menu.setVisible(true);
  expect(plays.get('/audio/abyss-wind.mp3')).toHaveBeenCalledTimes(1);
});

it('skipping memory II silences its tune and its drawer', () => {
  const menu = new MenuSound('/', 25, true);
  menu.activate();
  menu.memory('musicBoxAway');
  menu.memory('drawerOpen');
  menu.endMemory();
  for (const name of ['memory-box-2', 'drawer-open']) {
    expect(plays.get(`/audio/${name}.mp3`)).toHaveBeenCalledTimes(1);
    // Once before it plays, once on the skip.
    expect(stops.get(`/audio/${name}.mp3`)).toHaveBeenCalledTimes(2);
  }
});
