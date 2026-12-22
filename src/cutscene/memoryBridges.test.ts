import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { B, FLIGHT, MEMORY_III } from './memoryBridges';
import { CutscenePlayer, FADE, type CameraFrame } from './timeline';

const CUTS = [B.past, B.study, B.present];
const frame = (): CameraFrame => ({ position: new Vector3(), target: new Vector3(), fov: 50 });

describe('memory III', () => {
  it('glides in from the room without going black, unless motion is reduced', () => {
    expect(new CutscenePlayer(MEMORY_III).blackout()).toBe(0);
    expect(new CutscenePlayer(MEMORY_III, true).blackout()).toBe(1);
  });

  it('is fully black at every change of place, and never moves the camera across one', () => {
    for (const at of CUTS) {
      expect(MEMORY_III.shots.find((s) => s.at === at)?.move).toBe(0);
      const player = new CutscenePlayer(MEMORY_III);
      player.seek(at);
      expect(player.blackout()).toBe(1);
      player.advance(FADE + 0.01);
      expect(player.blackout()).toBe(0);
    }
  });

  it('cuts from the drawer fifty years ago to the same framing now, on any screen', () => {
    for (const aspect of [16 / 9, 915 / 412, 412 / 915]) {
      const player = new CutscenePlayer(MEMORY_III);
      player.seek(B.present - 0.001);
      const then = player.camera(aspect, frame());
      player.advance(0.001);
      const now = player.camera(aspect, frame());
      expect(now.position.distanceTo(then.position)).toBeLessThan(0.01);
      expect(now.target.distanceTo(then.target)).toBeLessThan(0.01);
      expect(now.fov).toBeCloseTo(then.fov, 1);
    }
  });

  it('films Santa only from behind (docs/ISTORIJA.md)', () => {
    for (const aspect of [16 / 9, 412 / 915]) {
      for (let t: number = B.study; t < B.end; t += 0.1) {
        const player = new CutscenePlayer(MEMORY_III);
        player.seek(t);
        // He faces the desk, along -z, and his head is never further back than this.
        expect(player.camera(aspect, frame()).position.z).toBeGreaterThan(-0.6);
      }
    }
  });

  it('flies steadily with the letter towards the star', () => {
    const player = new CutscenePlayer(MEMORY_III);
    player.seek(B.past);
    const from = player.camera(16 / 9, frame()).position.z;
    player.seek(B.study - 0.001);
    expect(from - player.camera(16 / 9, frame()).position.z).toBeCloseTo(FLIGHT, 1);
  });

  it('shows its lines one at a time, clear of the cuts and inside the scene', () => {
    MEMORY_III.lines.forEach((line, i) => {
      expect(line.until - line.at).toBeGreaterThan(3.7);
      expect(line.until).toBeLessThanOrEqual(MEMORY_III.lines[i + 1]?.at ?? B.end);
      for (const cut of CUTS) expect(line.at < cut && line.until > cut).toBe(false);
    });
  });
});
