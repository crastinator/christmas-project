import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { F, FINALE } from './finale';
import { CutscenePlayer, FADE, type CameraFrame } from './timeline';

/** Between places with coordinates of their own the camera must cut, never travel. */
const PLACE_CUTS = [F.past, F.present, F.mountain, F.home];
const ASPECTS = [16 / 9, 412 / 915, 915 / 412];

function cameraAt(t: number, aspect: number): CameraFrame {
  const player = new CutscenePlayer(FINALE);
  player.seek(t);
  return player.camera(aspect, { position: new Vector3(), target: new Vector3(), fov: 50 });
}

describe('the finale', () => {
  it('glides in from the room without going black, unless motion is reduced', () => {
    expect(new CutscenePlayer(FINALE).blackout()).toBe(0);
    expect(new CutscenePlayer(FINALE, true).blackout()).toBe(1);
  });

  it('is fully black at every cut between the study and the mountain', () => {
    for (const at of PLACE_CUTS) {
      expect(FINALE.shots.find((s) => s.at === at)?.move).toBe(0);
      const player = new CutscenePlayer(FINALE);
      player.seek(at);
      expect(player.blackout()).toBe(1);
      player.advance(FADE + 0.01);
      expect(player.blackout()).toBe(0);
    }
  });

  it('films the child only from behind (docs/ISTORIJA.md K14)', () => {
    for (const aspect of ASPECTS) {
      for (let t: number = F.past; t < F.present; t += 0.1) {
        // He stands at z = 0.1 looking out over the valley, along -z.
        expect(cameraAt(t, aspect).position.z).toBeGreaterThan(1.5);
      }
    }
  });

  it('keeps the Grinch a shape from behind until his face is shown', () => {
    // At the mouth of the cave he looks towards -z; the camera is in the dark behind him.
    for (const aspect of ASPECTS) {
      expect(cameraAt(F.face - 0.1, aspect).position.z).toBeGreaterThan(4);
      expect(cameraAt(F.face + 0.1, aspect).position.z).toBeLessThan(1.5);
    }
  });

  it('shows its lines one at a time, clear of the cuts and inside the scene', () => {
    const cuts = FINALE.shots.filter((s) => s.move === 0 && s.at > 0).map((s) => s.at);
    FINALE.lines.forEach((line, i) => {
      expect(line.until - line.at).toBeGreaterThan(3.5);
      expect(line.until).toBeLessThanOrEqual(FINALE.lines[i + 1]?.at ?? F.end);
      for (const cut of cuts) expect(line.at < cut && line.until > cut).toBe(false);
    });
  });

  it('pushes the stool over while the line about it is up', () => {
    const last = FINALE.lines.at(-1);
    expect(last?.at).toBeLessThan(F.push);
    expect(last?.until).toBeGreaterThan(F.pushed);
  });

  it('has the landing sleigh in the picture, with reduced motion too', () => {
    // Where it comes down (LAND_AT in src/room/finaleStage.ts).
    const landed = new Vector3(4.4, 0.6, -0.6);
    for (const reduced of [false, true]) {
      for (const aspect of ASPECTS) {
        const player = new CutscenePlayer(FINALE, reduced);
        player.seek(F.meet - 0.5);
        const shot = player.camera(aspect, {
          position: new Vector3(),
          target: new Vector3(),
          fov: 50,
        });
        const camera = new PerspectiveCamera(shot.fov, aspect, 0.01, 100);
        camera.position.copy(shot.position);
        camera.lookAt(shot.target);
        camera.updateMatrixWorld(true);
        const at = landed.clone().project(camera);
        expect(Math.abs(at.x), `reduced ${reduced}, ${aspect.toFixed(2)}`).toBeLessThan(0.8);
        expect(Math.abs(at.y), `reduced ${reduced}, ${aspect.toFixed(2)}`).toBeLessThan(0.78);
      }
    }
  });
});
