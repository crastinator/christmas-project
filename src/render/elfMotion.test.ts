import { describe, expect, it } from 'vitest';
import { DT } from '../core/loop';
import { solveGoal, useAt, waitForShake } from '../debug/autoplay';
import type { InputFrame } from '../input/actions';
import { Simulation } from '../sim/simulation';
import {
  ElfMotion,
  HOP_PUFF,
  LANDING_TIME,
  TOUCH_DOWN,
  TUMBLE_PITCH,
  type ElfPose,
  type ElfStep,
} from './elfMotion';

const IDLE: InputFrame = { moveX: 0, moveZ: 0 };

function setup(): { sim: Simulation; elf: ElfMotion } {
  const sim = new Simulation({ seed: 3 });
  const elf = new ElfMotion();
  elf.attach(sim, () => -100);
  return { sim, elf };
}

/** One drawn frame per simulation tick, as at 60 fps. */
function frames(sim: Simulation, elf: ElfMotion, n: number, input = IDLE): ElfStep[] {
  const out: ElfStep[] = [];
  for (let i = 0; i < n; i++) {
    sim.tick(input);
    out.push(elf.advance(DT, 1));
  }
  return out;
}

function poses(steps: readonly ElfStep[]): ElfPose[] {
  return steps.map((s) => {
    if (!s.pose) throw new Error('no pose while attached');
    return s.pose;
  });
}

describe('ElfMotion', () => {
  it('picks the clip from his speed and what he carries', () => {
    const { sim, elf } = setup();
    expect(poses(frames(sim, elf, 5)).at(-1)?.clip).toBe('idle');
    const walking = poses(frames(sim, elf, 20, { moveX: 1, moveZ: 0 })).at(-1);
    expect(walking?.clip).toBe('walk');
    expect(walking?.walkScale).toBe(Math.max(0.6, sim.player.speed / 2.6));

    solveGoal(sim, 'lights');
    waitForShake(sim);
    expect(useAt(sim, 'presents/present:0')).toBe(true);
    expect(sim.goals?.carrying()).toBe(true);
    // Carrying wins over the interact gesture of the pickup.
    expect(poses(frames(sim, elf, 1))[0]?.clip).toBe('carry_idle');
    expect(poses(frames(sim, elf, 20, { moveX: 1, moveZ: 0 })).at(-1)?.clip).toBe('carry');
  });

  it('plays the interact gesture for a moment after an action', () => {
    const { sim, elf } = setup();
    frames(sim, elf, 2);
    expect(useAt(sim, 'lights/lamp:0')).toBe(true);
    const clips = poses(frames(sim, elf, 40)).map((p) => p.clip);
    expect(clips[0]).toBe('interact');
    expect(clips.at(-1)).toBe('idle');
    const last = clips.lastIndexOf('interact');
    expect((last + 1) * DT).toBeCloseTo(0.45, 1);
  });

  it('lands once: hidden at first, one puff at touch-down, then the landing clip', () => {
    const { sim, elf } = setup();
    frames(sim, elf, 2);
    elf.beginLanding();
    const steps = frames(sim, elf, Math.ceil(LANDING_TIME / DT) + 5);
    const ps = poses(steps);
    expect(ps[0]?.visible).toBe(false);
    expect(ps[10]?.visible).toBe(true);
    const puffAt = ps.flatMap((p, i) => (p.puffs.length ? [i] : []));
    expect(puffAt).toHaveLength(1);
    const t = (puffAt[0] ?? 0) * DT;
    expect(t).toBeGreaterThan(TOUCH_DOWN - DT);
    expect(t).toBeLessThan(TOUCH_DOWN + DT);
    expect(ps[(puffAt[0] ?? 0) + 1]?.clip).toBe('land');
    // The elf drops from above until touch-down, then stands on the ground.
    expect(ps[1]?.y).toBeGreaterThan((ps[1]?.ground ?? 0) + 5);
    expect(ps.at(-1)?.y).toBe(ps.at(-1)?.ground);
    const ages = steps.map((s) => s.landingAge);
    expect(Math.max(...ages.filter((a) => a !== null))).toBeGreaterThanOrEqual(LANDING_TIME);
    expect(ages.at(-1)).toBeNull();
  });

  it('is knocked over onto his belly and gets back up', () => {
    const { sim, elf } = setup();
    frames(sim, elf, 2);
    sim.events.emit('player:tumble', { dirX: 1, dirZ: 0, time: 1 });
    const steps = frames(sim, elf, 90);
    const ps = poses(steps);
    expect(steps[0]?.tumbling).toBe(true);
    expect(Math.max(...ps.map((p) => p.pitch))).toBe(TUMBLE_PITCH);
    expect(ps.flatMap((p) => p.puffs)).toHaveLength(1);
    const up = steps.findIndex((s) => !s.tumbling);
    expect(up * DT).toBeGreaterThan(1);
    expect(up * DT).toBeLessThan(1.1 + 2 * DT);
    expect(ps[up - 2]?.clip).toBe('land');
    expect(ps[up]?.pitch).toBe(0);
    // He faces the way he slides.
    expect(ps[up - 1]?.yaw).toBeCloseTo(Math.PI / 2, 3);
  });

  it('hops down a ledge, but not after a teleport', () => {
    const { sim, elf } = setup();
    frames(sim, elf, 2);
    sim.tick(IDLE);
    const p = sim.player;
    p.prevY = p.y + 1;
    const hop = [elf.advance(DT, 1), ...frames(sim, elf, 60)];
    const hp = poses(hop);
    expect(hp[0]?.ground).toBeGreaterThan(p.y + 0.9);
    const puffs = hp.flatMap((x) => x.puffs);
    expect(puffs).toHaveLength(1);
    expect(puffs[0]?.size).toBe(HOP_PUFF);
    expect(hp.at(-1)?.ground).toBe(p.y);

    sim.tick(IDLE);
    p.prevY = p.y + 1;
    p.prevX = p.x - 5;
    const jump = poses([elf.advance(DT, 1)])[0];
    expect(jump?.ground).toBe(p.y);
    expect(jump?.puffs).toEqual([]);
  });

  it('has no pose once detached', () => {
    const { sim, elf } = setup();
    elf.beginLanding();
    elf.detach();
    sim.tick(IDLE);
    expect(elf.advance(DT, 1)).toEqual({ pose: null, landingAge: null, tumbling: false });
  });
});
