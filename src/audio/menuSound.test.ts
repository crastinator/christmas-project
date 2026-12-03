import { expect, it, vi } from 'vitest';
import { MenuSound } from './menuSound';

const stops = vi.hoisted(() => new Map<string, () => void>());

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
