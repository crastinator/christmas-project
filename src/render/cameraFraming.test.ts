import { describe, expect, it } from 'vitest';
import { DT } from '../core/loop';
import { isoAzimuth } from '../input/iso';
import { Simulation } from '../sim/simulation';
import { CameraFraming } from './cameraFraming';
import { ElfMotion, LANDING_TIME } from './elfMotion';

function setup(reducedMotion = false): {
  sim: Simulation;
  elf: ElfMotion;
  cam: CameraFraming;
  run: (n: number, each?: () => void) => number[];
} {
  const sim = new Simulation({ seed: 3 });
  const elf = new ElfMotion();
  elf.attach(sim, () => -100);
  const cam = new CameraFraming();
  cam.setReducedMotion(reducedMotion);
  /** Frames at 60 fps; returns zoomOut after each. */
  const run = (n: number, each?: () => void): number[] => {
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      sim.tick({ moveX: 0, moveZ: 0 });
      cam.advance(DT, sim, elf.advance(DT, 1));
      out.push(cam.zoomOut);
      each?.();
    }
    return out;
  };
  return { sim, elf, cam, run };
}

describe('CameraFraming', () => {
  it('holds the whole globe after the fly-in, then glides in to the elf', () => {
    const { elf, cam, run } = setup();
    elf.beginLanding();
    cam.beginLanding();
    expect(cam.zoomOut).toBe(1);
    const zoom = run(Math.ceil(LANDING_TIME / DT) + 3);
    expect(zoom[Math.floor(0.3 / DT)]).toBe(1);
    expect(zoom[Math.floor(1 / DT)]).toBeGreaterThan(0);
    expect(zoom[Math.floor(1 / DT)]).toBeLessThan(1);
    // The last landing frame still lands the glide on the elf exactly.
    expect(zoom.at(-1)).toBe(0);
  });

  it('frames the elf from the first frame with reduced motion', () => {
    const { elf, cam, run } = setup(true);
    elf.beginLanding();
    cam.beginLanding();
    expect(cam.zoomOut).toBe(0);
    expect(Math.max(...run(Math.ceil(LANDING_TIME / DT)))).toBe(0);
  });

  it("adds the player's own zoom, kept within the globe", () => {
    const { cam, run } = setup();
    cam.zoomBy(0.4);
    cam.zoomBy(Number.NaN);
    expect(run(120).at(-1)).toBeCloseTo(0.4, 5);
    cam.zoomBy(5);
    expect(run(120).at(-1)).toBeCloseTo(1, 5);
    cam.reset();
    expect(run(1)[0]).toBe(0);
  });

  it('pulls back for a shake, but stays on a knocked-over elf until the shake ends', () => {
    const { sim, run } = setup();
    sim.shake.force(null);
    let zoom = 0;
    for (let i = 0; i < 600 && sim.shake.grinch < 0.6; i++) zoom = run(1)[0] ?? 0;
    expect(zoom).toBeCloseTo(sim.shake.grinch * 0.9, 5);
    sim.events.emit('player:tumble', { dirX: 0, dirZ: 1, time: 0.5 });
    const frames: { zoom: number; wide: number }[] = [];
    while (sim.shake.phase !== 'idle' && frames.length < 900) {
      frames.push({ zoom: run(1)[0] ?? 0, wide: sim.shake.grinch * 0.9 });
    }
    // The tumble is over after 0.6 s; the camera stays on the elf for the rest of the shake.
    const later = frames.slice(Math.ceil(0.75 / DT));
    expect(later.length).toBeGreaterThan(0);
    for (const f of later) expect(f.zoom).toBeLessThanOrEqual(f.wide * 0.1 + 1e-9);
  });

  it('eases round when the view is turned', () => {
    const { cam, run } = setup();
    cam.rotate(1);
    run(120);
    expect(cam.azimuth).toBeCloseTo(isoAzimuth(1), 5);
  });

  it('follows the elf', () => {
    const { sim, cam, run } = setup();
    sim.teleport(3, 1);
    run(240);
    expect(cam.target.x).toBeCloseTo(sim.player.x, 2);
    expect(cam.target.z).toBeCloseTo(sim.player.z, 2);
  });
});
