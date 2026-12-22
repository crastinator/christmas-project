import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { M, MEMORY_I } from './memoryForest';
import { CutscenePlayer, FADE, type CameraFrame } from './timeline';

describe('memory I', () => {
  it('glides in from the room without going black, unless motion is reduced', () => {
    expect(new CutscenePlayer(MEMORY_I).blackout()).toBe(0);
    expect(new CutscenePlayer(MEMORY_I, true).blackout()).toBe(1);
  });

  it('glides back to the room without going black, unless motion is reduced', () => {
    for (const reduced of [false, true]) {
      const player = new CutscenePlayer(MEMORY_I, reduced);
      player.seek(M.end);
      expect(player.blackout()).toBe(reduced ? 1 : 0);
    }
  });

  it('is fully black at both cuts between the study and the past', () => {
    for (const at of [M.past, M.present]) {
      const player = new CutscenePlayer(MEMORY_I);
      player.seek(at);
      expect(player.blackout()).toBe(1);
      player.advance(FADE + 0.01);
      expect(player.blackout()).toBe(0);
    }
  });

  it('never moves the camera between the room and the past, which have their own coordinates', () => {
    for (const at of [M.past, M.present]) {
      expect(MEMORY_I.shots.find((s) => s.at === at)?.move).toBe(0);
    }
  });

  it('films the child only from behind (docs/ISTORIJA.md K14)', () => {
    const out: CameraFrame = { position: new Vector3(), target: new Vector3(), fov: 50 };
    for (const aspect of [16 / 9, 412 / 915]) {
      for (let t: number = M.past; t < M.present; t += 0.1) {
        const player = new CutscenePlayer(MEMORY_I);
        player.seek(t);
        // He sits at the origin looking along -z.
        expect(player.camera(aspect, out).position.z).toBeGreaterThan(1.5);
      }
    }
  });

  it('shows its lines one at a time, clear of the cuts and inside the scene', () => {
    MEMORY_I.lines.forEach((line, i) => {
      expect(line.until - line.at).toBeGreaterThan(4);
      expect(line.until).toBeLessThanOrEqual(MEMORY_I.lines[i + 1]?.at ?? M.end);
      for (const cut of [M.past, M.present]) expect(line.at < cut && line.until > cut).toBe(false);
    });
  });
});
