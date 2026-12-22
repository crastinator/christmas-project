import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { M, MEMORY_II } from './memoryLakes';
import { CutscenePlayer, FADE, type CameraFrame } from './timeline';

const frame = (): CameraFrame => ({ position: new Vector3(), target: new Vector3(), fov: 50 });
const SCREENS = [16 / 9, 915 / 412, 412 / 915];

describe('memory II', () => {
  it('glides in from the room without going black, unless motion is reduced', () => {
    expect(new CutscenePlayer(MEMORY_II).blackout()).toBe(0);
    expect(new CutscenePlayer(MEMORY_II, true).blackout()).toBe(1);
  });

  it('is fully black at both cuts between the study and the past, which never join by a move', () => {
    for (const at of [M.past, M.present]) {
      const player = new CutscenePlayer(MEMORY_II);
      player.seek(at);
      expect(player.blackout()).toBe(1);
      player.advance(FADE + 0.01);
      expect(player.blackout()).toBe(0);
      expect(MEMORY_II.shots.find((s) => s.at === at)?.move).toBe(0);
    }
  });

  it('films the child only from behind (docs/ISTORIJA.md K14)', () => {
    for (const aspect of SCREENS) {
      for (let t: number = M.past; t < M.present; t += 0.1) {
        const player = new CutscenePlayer(MEMORY_II);
        player.seek(t);
        const { position } = player.camera(aspect, frame());
        // He sits at the origin looking along -z: never further round than his shoulder.
        expect(position.z).toBeGreaterThan(Math.abs(position.x));
      }
    }
  });

  it('keeps him in the picture all the way from the stone to the last look back', () => {
    const child = new Vector3(0, 0.4, 0);
    for (const aspect of SCREENS) {
      for (let t: number = M.past; t < M.present; t += 0.1) {
        const player = new CutscenePlayer(MEMORY_II);
        player.seek(t);
        const cam = player.camera(aspect, frame());
        const view = cam.target.clone().sub(cam.position).normalize();
        const to = child.clone().sub(cam.position).normalize();
        const right = view
          .clone()
          .cross(new Vector3(0, 1, 0))
          .normalize();
        const halfWidth = Math.tan((cam.fov * Math.PI) / 360) * aspect;
        expect(Math.abs(to.dot(right) / to.dot(view)), `${aspect} at ${t}`).toBeLessThan(halfWidth);
      }
    }
  });

  it('films Santa from behind his shoulder', () => {
    for (const aspect of SCREENS) {
      for (let t: number = M.present; t < M.leave; t += 0.1) {
        const player = new CutscenePlayer(MEMORY_II);
        player.seek(t);
        // He sits facing the desk along -z at about z = 0 (src/room/lakesMemory.ts).
        expect(player.camera(aspect, frame()).position.z).toBeGreaterThan(0.3);
      }
    }
  });

  it('shows its lines one at a time, clear of the cuts and inside the scene', () => {
    MEMORY_II.lines.forEach((line, i) => {
      expect(line.until - line.at).toBeGreaterThan(4);
      expect(line.until).toBeLessThanOrEqual(MEMORY_II.lines[i + 1]?.at ?? M.end);
      for (const cut of [M.past, M.present]) expect(line.at < cut && line.until > cut).toBe(false);
    });
  });
});
