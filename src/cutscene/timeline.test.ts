import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CutscenePlayer, FADE, fitToAspect, type CameraFrame, type CutsceneDef } from './timeline';

const frame = (): CameraFrame => ({ position: new Vector3(), target: new Vector3(), fov: 50 });

const DEF: CutsceneDef<'a' | 'b' | 'c'> = {
  id: 'test',
  duration: 10,
  shots: [
    { at: 0, move: 0, pose: { position: [0, 0, 0], target: [0, 0, -1], fov: 40 } },
    {
      at: 4,
      move: 2,
      pose: { position: [10, 0, 0], target: [10, 0, -1], fov: 40 },
      drift: { position: [10, 0, -4], target: [10, 0, -5], fov: 40 },
    },
    { at: 8, move: 0, pose: { position: [0, 5, 0], target: [0, 5, -1], fov: 30 } },
  ],
  lines: [
    { at: 1, until: 3, key: 'menu.play' },
    { at: 5, until: 7, key: 'menu.about' },
  ],
  cues: [
    { at: 0, id: 'a' },
    { at: 2, id: 'b' },
    { at: 2.5, id: 'c' },
  ],
};

describe('CutscenePlayer', () => {
  it('fires every cue once, in order, including one at the very start', () => {
    const p = new CutscenePlayer(DEF);
    expect(p.advance(0.1)).toEqual(['a']);
    expect(p.advance(1)).toEqual([]);
    expect(p.advance(2)).toEqual(['b', 'c']);
    expect(p.advance(2)).toEqual([]);
  });

  it('a first advance(0) fires the start cue, and the next frame does not repeat it', () => {
    const p = new CutscenePlayer(DEF);
    expect(p.advance(0)).toEqual(['a']);
    expect(p.advance(0)).toEqual([]);
    expect(p.advance(0.1)).toEqual([]);
  });

  it('a long frame or a seek fires all the cues it jumps over', () => {
    const p = new CutscenePlayer(DEF);
    expect(p.seek(9)).toEqual(['a', 'b', 'c']);
    expect(p.time).toBe(9);
  });

  it('ends at its duration and then stays quiet', () => {
    const p = new CutscenePlayer(DEF);
    p.advance(20);
    expect(p.done).toBe(true);
    expect(p.time).toBe(10);
    expect(p.advance(1)).toEqual([]);
  });

  it('skipping ends it at once and fires nothing more', () => {
    const p = new CutscenePlayer(DEF);
    p.advance(0.5);
    p.skip();
    expect(p.done).toBe(true);
    expect(p.wasSkipped).toBe(true);
    expect(p.advance(5)).toEqual([]);
  });

  it('shows the subtitle up at the current time', () => {
    const p = new CutscenePlayer(DEF);
    expect(p.line()).toBeNull();
    p.seek(2);
    expect(p.line()).toBe('menu.play');
    expect(p.lineProgress()).toBeCloseTo(0.5);
    p.seek(3.5);
    expect(p.line()).toBeNull();
    p.seek(6);
    expect(p.line()).toBe('menu.about');
  });

  it('moves the camera between shots and then drifts', () => {
    const p = new CutscenePlayer(DEF);
    const f = frame();
    p.seek(3);
    expect(p.camera(16 / 9, f).position.x).toBe(0);
    p.seek(5);
    const mid = p.camera(16 / 9, f).position.x;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(10);
    p.seek(6);
    expect(p.camera(16 / 9, f).position.toArray()).toEqual([10, 0, 0]);
    p.seek(7);
    expect(p.camera(16 / 9, f).position.z).toBeCloseTo(-2);
  });

  it('cuts through black, and fades in at the start and out at the end', () => {
    const p = new CutscenePlayer(DEF);
    expect(p.blackout()).toBe(1);
    p.seek(2);
    expect(p.blackout()).toBe(0);
    p.seek(8);
    expect(p.blackout()).toBe(1);
    p.seek(8 + FADE + 0.01);
    expect(p.blackout()).toBe(0);
    p.seek(10);
    expect(p.blackout()).toBe(1);
  });

  it('no fade at the end when the scene hands over to another transition', () => {
    const p = new CutscenePlayer({ ...DEF, fadeOut: false });
    p.seek(10);
    expect(p.blackout()).toBe(0);
  });

  it('reduced motion: moves become cuts through black and the camera does not drift', () => {
    const p = new CutscenePlayer(DEF, true);
    const f = frame();
    p.seek(4);
    expect(p.blackout()).toBe(1);
    p.seek(5);
    expect(p.camera(16 / 9, f).position.toArray()).toEqual([10, 0, 0]);
    p.seek(7.5);
    expect(p.camera(16 / 9, f).position.toArray()).toEqual([10, 0, 0]);
  });

  it('uses the portrait framing on tall screens', () => {
    const def: CutsceneDef = {
      ...DEF,
      shots: [
        {
          at: 0,
          move: 0,
          pose: { position: [0, 0, 0], target: [0, 0, -1], fov: 40 },
          portrait: { position: [0, 0, 3], target: [0, 0, -1], fov: 70 },
        },
      ],
    };
    const p = new CutscenePlayer(def);
    const f = p.camera(0.45, frame());
    expect(f.position.z).toBe(3);
    expect(f.fov).toBe(70);
  });
});

describe('fitToAspect', () => {
  it('keeps the 16:9 frame as it is', () => {
    const f = fitToAspect({ ...frame(), fov: 40 }, 16 / 9);
    expect(f.fov).toBe(40);
  });

  it('widens the view on narrower screens to keep the same width in view', () => {
    const f = fitToAspect({ ...frame(), fov: 40 }, 4 / 3);
    expect(f.fov).toBeGreaterThan(40);
    expect(f.fov).toBeLessThan(92);
  });

  it('backs the camera off once the view would get too wide', () => {
    const f = fitToAspect(
      { position: new Vector3(0, 0, 1), target: new Vector3(0, 0, 0), fov: 50 },
      0.45,
    );
    expect(f.fov).toBe(92);
    expect(f.position.z).toBeGreaterThan(1);
  });
});
