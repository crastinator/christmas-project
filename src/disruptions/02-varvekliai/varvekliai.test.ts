import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { PLAYER_ID, Simulation } from '../../sim/simulation';
import { createFlatWorld } from '../../world/flatWorld';
import klampiosPusnys, { DRIFT_TAG } from '../01-klampios-pusnys';
import { EASE_TICKS } from '../01-klampios-pusnys/logic';
import rule, { ICICLE_TAG } from '.';
import {
  FALL_TICKS,
  HIT_RADIUS,
  OVERHANG,
  REGROW_TICKS,
  STUN_TICKS,
  TREMBLE_TICKS,
  TRIGGER_RADIUS,
  placeIcicles,
  stepIcicles,
  type Icicle,
} from './logic';

function icicle(): Icicle {
  return { id: 0, x: 0, z: 0, y: 1, length: 0.5, nx: 1, nz: 0, state: 'hanging', t: 0 };
}

const NEAR = new Set([0]);
const FAR = new Set<number>();

/** A globe whose first icicle hangs over open ground; the elf is put on its drop point. */
function simUnderIcicle(seed = 7, rules = [rule]): { sim: Simulation; x: number; z: number } {
  const sim = new Simulation({ seed, rules });
  const zone = sim.zones.all(ICICLE_TAG)[0];
  if (zone?.shape.kind !== 'circle') throw new Error('expected an icicle');
  const { x, z } = zone.shape;
  sim.teleport(x, z);
  return { sim, x, z };
}

describe('trukdis-02 Varvekliai', () => {
  it('hangs icicles on every rock, off protected tiles and inside the globe', () => {
    let total = 0;
    for (let seed = 0; seed < 200; seed++) {
      const world = createFlatWorld(seed);
      const icicles = placeIcicles(world, createRng(seed));
      total += icicles.length;
      for (const c of icicles) {
        const rock = world.rocks.find(
          (r) => Math.abs(Math.hypot(c.x - r.x, c.z - r.z) - r.r * OVERHANG) < 1e-9,
        );
        expect(rock).toBeDefined();
        expect(world.protectedTiles.has(world.grid.worldToIndex(c.x, c.z))).toBe(false);
        expect(Math.hypot(c.x, c.z)).toBeLessThanOrEqual(world.grid.radius - 0.85);
        expect(c.y - c.length).toBeGreaterThan(0.2);
      }
    }
    expect(total / 200).toBeGreaterThan(5);
  });

  it('trembles when the elf comes within 1.6 m and not from farther away', () => {
    const { sim, x, z } = simUnderIcicle();
    const zone = sim.zones.all(ICICLE_TAG)[0];
    expect(zone?.shape).toMatchObject({ kind: 'circle', r: TRIGGER_RADIUS });
    expect(sim.zones.any(x + 1.59, z, ICICLE_TAG)).toBe(true);
    expect(sim.zones.at(x + 1.61, z, ICICLE_TAG).map((zz) => zz.id)).not.toContain(zone?.id);
  });

  it('falls exactly 1.0 s (60 ticks) after it starts trembling', () => {
    const c = icicle();
    stepIcicles([c], NEAR, 5, 5);
    expect(c.state).toBe('trembling');
    for (let i = 1; i < TREMBLE_TICKS; i++) {
      stepIcicles([c], FAR, 5, 5);
      expect(c.state).toBe('trembling');
    }
    stepIcicles([c], FAR, 5, 5);
    expect(TREMBLE_TICKS).toBe(60);
    expect(c.state).toBe('falling');
  });

  it('fires once: walking away does not stop it and it cannot re-trigger until it grows back', () => {
    const c = icicle();
    stepIcicles([c], NEAR, 0, 0);
    for (let i = 0; i < 10; i++) stepIcicles([c], FAR, 9, 9);
    expect(c.state).toBe('trembling');
    for (let i = 10; i < TREMBLE_TICKS + FALL_TICKS; i++) stepIcicles([c], NEAR, 9, 9);
    expect(c.state).toBe('shattered');
    for (let i = 1; i < REGROW_TICKS; i++) stepIcicles([c], NEAR, 9, 9);
    expect(c.state).toBe('shattered');
    stepIcicles([c], NEAR, 9, 9);
    expect(c.state).toBe('hanging');
  });

  it('hits only an elf within the hit radius when it lands', () => {
    const land = (px: number): ReturnType<typeof stepIcicles> => {
      const c = icicle();
      stepIcicles([c], NEAR, px, 0);
      let hit = null;
      for (let i = 0; i < TREMBLE_TICKS + FALL_TICKS; i++) hit ??= stepIcicles([c], FAR, px, 0);
      expect(c.state).toBe('shattered');
      return hit;
    };
    expect(land(HIT_RADIUS - 0.01)).not.toBeNull();
    expect(land(HIT_RADIUS + 0.01)).toBeNull();
    const hit = land(0.3);
    expect(hit?.vx).toBeGreaterThan(0);
    expect(land(0)?.vx).toBeGreaterThan(0);
  });

  it('stuns the elf for 0.5 s and knocks it away, then lets it walk again', () => {
    const { sim, x, z } = simUnderIcicle();
    sim.advance(1);
    sim.advance(TREMBLE_TICKS - 1);
    expect(sim.stats.get('player.moveSpeed', PLAYER_ID)).toBe(4);
    sim.advance(FALL_TICKS + 1);
    expect(sim.stats.get('player.moveSpeed', PLAYER_ID)).toBe(0);
    sim.advance(STUN_TICKS - 1);
    expect(sim.stats.get('player.moveSpeed', PLAYER_ID)).toBe(0);
    expect(Math.hypot(sim.player.x - x, sim.player.z - z)).toBeGreaterThan(0.4);
    sim.advance(1);
    expect(sim.stats.get('player.moveSpeed', PLAYER_ID)).toBe(4);
  });

  it('can be dodged: walking out right after it trembles takes no hit', () => {
    const { sim, x, z } = simUnderIcicle();
    sim.advance(1);
    const rock = sim.world.rocks.find(
      (r) => Math.abs(Math.hypot(x - r.x, z - r.z) - r.r * OVERHANG) < 1e-9,
    );
    if (!rock) throw new Error('icicle without a rock');
    const len = Math.hypot(x - rock.x, z - rock.z);
    sim.advance(TREMBLE_TICKS + FALL_TICKS, {
      moveX: (x - rock.x) / len,
      moveZ: (z - rock.z) / len,
    });
    expect(sim.stats.get('player.moveSpeed', PLAYER_ID)).toBe(4);
  });

  it('keeps #1 drifts exactly at 0.5x when no icicle is falling', () => {
    for (let seed = 0; seed < 30; seed++) {
      const sim = new Simulation({ seed, rules: [klampiosPusnys, rule] });
      const zone = sim.zones.all(DRIFT_TAG)[0];
      if (zone?.shape.kind !== 'tiles') continue;
      const tile = zone.shape.tiles.find((t) => {
        const p = sim.world.grid.pos(t);
        const c = sim.world.grid.tileCenter(p.x, p.z);
        return !sim.zones.any(c.x, c.z, ICICLE_TAG);
      });
      if (tile === undefined) continue;
      const p = sim.world.grid.pos(tile);
      const c = sim.world.grid.tileCenter(p.x, p.z);
      sim.teleport(c.x, c.z);
      sim.advance(EASE_TICKS);
      expect(sim.stats.get('player.moveSpeed', PLAYER_ID)).toBe(2);
    }
  });

  it('is deterministic per seed', () => {
    const run = (): string => {
      const { sim } = simUnderIcicle(11);
      sim.advance(200, { moveX: 0.3, moveZ: -0.2 });
      return `${sim.stateHash()}`;
    };
    expect(run()).toBe(run());
  });

  it('leaves nothing behind when switched off, even mid-stun', () => {
    const { sim } = simUnderIcicle();
    sim.advance(TREMBLE_TICKS + FALL_TICKS + 2);
    expect(sim.stats.get('player.moveSpeed', PLAYER_ID)).toBe(0);
    sim.rules.deactivate('trukdis-02');
    expect(sim.zones.all().length).toBe(0);
    expect(sim.stats.modifierCount()).toBe(0);
    expect(sim.tickHookCount()).toBe(0);
    expect(sim.stats.get('player.moveSpeed', PLAYER_ID)).toBe(4);
  });
});
