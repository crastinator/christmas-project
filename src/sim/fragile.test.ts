import { describe, expect, it } from 'vitest';
import { createFlatWorld } from '../world/flatWorld';
import { TileFlag } from '../world/grid';
import { FRAGILE_SAFE_TAG, FRAGILE_TAG } from './fragile';
import { Simulation } from './simulation';

/** A flat world with a fragile strip of ice from x = 3 to 7 along the row z = 5 (tiles). */
function fragileSim(): { sim: Simulation; strip: number[] } {
  const world = createFlatWorld(3);
  const { grid } = world;
  const strip: number[] = [];
  for (let x = 3; x <= 7; x++) {
    const i = grid.worldToIndex(x, 5);
    grid.setFlag(i, TileFlag.Fragile, true);
    strip.push(i);
  }
  return { sim: new Simulation({ seed: 3, world }), strip };
}

const IDLE = { moveX: 0, moveZ: 0 };

describe('fragile ice (core)', () => {
  it('cracks after exactly 0.8 s of standing, breaks at 1.2 s, freezes over after 6 s', () => {
    const { sim, strip } = fragileSim();
    const tile = strip[2] as number;
    const log: string[] = [];
    sim.events.on('fragile:crack', (e) => log.push(`crack:${e.tile}@${sim.clock.tick}`));
    sim.events.on('fragile:break', (e) => log.push(`break:${e.tile}@${sim.clock.tick}`));
    sim.events.on('fragile:regrow', (e) => log.push(`regrow:${e.tile}@${sim.clock.tick}`));
    sim.events.on('player:fall', () => log.push(`fall@${sim.clock.tick}`));
    sim.events.on('player:respawn', (e) => log.push(`respawn:${e.reason}@${sim.clock.tick}`));
    sim.teleport(5, 5);
    const start = sim.clock.tick;
    sim.advance(47, IDLE);
    expect(sim.fragile.stage(tile)).toBeNull();
    sim.advance(1, IDLE);
    expect(sim.fragile.stage(tile)).toBe('cracked');
    // Events are delivered at the end of the tick, after the clock moved on.
    expect(log).toEqual([`crack:${tile}@${start + 48}`]);
    sim.advance(23, IDLE);
    expect(sim.fragile.stage(tile)).toBe('cracked');
    sim.advance(1, IDLE);
    expect(sim.fragile.isBroken(tile)).toBe(true);
    // Still standing there: he drops right through and is back on safe snow 1.2 s later.
    expect(sim.fall).not.toBeNull();
    sim.advance(72, IDLE);
    expect(sim.fall).toBeNull();
    const back = sim.world.grid.worldToIndex(sim.player.x, sim.player.z);
    expect(strip).not.toContain(back);
    expect(sim.fragile.isFragile(back)).toBe(false);
    sim.advance(360, IDLE);
    expect(sim.fragile.stage(tile)).toBeNull();
    const broke = start + 72;
    expect(log).toEqual([
      `crack:${tile}@${start + 48}`,
      `break:${tile}@${broke}`,
      `fall@${broke}`,
      `respawn:fell@${broke + 72}`,
      `regrow:${tile}@${broke + 360}`,
    ]);
  });

  it('walking across without stopping is safe, even at half speed in a drift', () => {
    const { sim, strip } = fragileSim();
    sim.stats.addModifier({
      id: 'test:drift',
      stat: 'player.moveSpeed',
      phase: 'final',
      op: 'mul',
      value: 0.5,
      source: 'test',
    });
    let cracks = 0;
    sim.events.on('fragile:crack', () => cracks++);
    sim.teleport(1.5, 5);
    for (let i = 0; i < 240 && sim.player.x < 9; i++) sim.tick({ moveX: 1, moveZ: 0 });
    expect(sim.player.x).toBeGreaterThan(8);
    expect(cracks).toBe(0);
    expect(strip.every((i) => sim.fragile.stage(i) === null)).toBe(true);
  });

  it('the timings are stats: a rule can make the ice thinner', () => {
    const { sim, strip } = fragileSim();
    sim.stats.addModifier({
      id: 'test:thin',
      stat: 'fragile.crackTime',
      phase: 'mul',
      op: 'mul',
      value: 0.5,
      source: 'test',
    });
    sim.teleport(5, 5);
    sim.advance(24, IDLE);
    expect(sim.fragile.stage(strip[2] as number)).toBe('cracked');
  });

  it("zones tagged 'fragile' make any ice fragile; 'fragile-safe' keeps a spot safe", () => {
    const world = createFlatWorld(4);
    const sim = new Simulation({ seed: 4, world });
    const { grid } = world;
    const ice = grid.worldToIndex(-4, -4);
    const prints = grid.worldToIndex(-3, -4);
    sim.zones.add({
      tags: [FRAGILE_TAG],
      shape: { kind: 'rect', x: -3.5, z: -4, hw: 1, hd: 0.5 },
      source: 'test',
    });
    const safe = sim.zones.add({
      tags: [FRAGILE_SAFE_TAG],
      shape: { kind: 'tiles', tiles: [prints] },
      source: 'test',
    });
    expect(sim.fragile.isFragile(ice)).toBe(true);
    expect(sim.fragile.isFragile(prints)).toBe(false);
    sim.teleport(-3, -4);
    sim.advance(120, IDLE);
    expect(sim.fragile.stage(prints)).toBeNull();
    sim.zones.remove(safe.id);
    expect(sim.fragile.isFragile(prints)).toBe(true);
  });

  it('removing a fragile zone clears a hole it made', () => {
    const sim = new Simulation({ seed: 4, world: createFlatWorld(4) });
    const i = sim.world.grid.worldToIndex(-3, -4);
    const zone = sim.zones.add({
      tags: [FRAGILE_TAG],
      shape: { kind: 'tiles', tiles: [i] },
      source: 'test',
    });
    sim.teleport(-3, -4);
    sim.advance(72);
    expect(sim.isHole(i)).toBe(true);
    sim.zones.remove(zone.id);
    expect(sim.isHole(i)).toBe(false);
    sim.advance(1);
    expect(sim.fragile.tiles.has(i)).toBe(false);
  });

  it('a collapse breaks tiles at once and they freeze over after 6 s', () => {
    const { sim, strip } = fragileSim();
    sim.fragile.collapse(strip.slice(0, 2));
    expect(strip.slice(0, 2).every((i) => sim.isHole(i))).toBe(true);
    // Open for 360 ticks; it freezes over on the tick after.
    sim.advance(360, IDLE);
    expect(sim.isHole(strip[0] as number)).toBe(true);
    sim.advance(1, IDLE);
    expect(sim.isHole(strip[0] as number)).toBe(false);
  });

  it('a push from firm ground stops at fragile ice; on the ice it still slides', () => {
    const { sim, strip } = fragileSim();
    sim.teleport(2, 5);
    sim.knockback(11, 0);
    sim.advance(60, IDLE);
    expect(sim.fragile.isFragile(sim.world.grid.worldToIndex(sim.player.x, sim.player.z))).toBe(
      false,
    );
    expect(sim.player.x).toBeLessThan(2.5);
    // Already on the ice, a push carries him along it as before.
    const first = sim.world.grid.pos(strip[0] as number);
    const c = sim.world.grid.tileCenter(first.x, first.z);
    sim.teleport(c.x, c.z);
    sim.knockback(4, 0);
    sim.advance(2, IDLE);
    expect(sim.player.x).toBeGreaterThan(c.x);
  });

  it('a push never throws the elf into a broken hole', () => {
    const { sim, strip } = fragileSim();
    sim.fragile.collapse(strip);
    sim.teleport(2, 5);
    sim.knockback(11, 0);
    sim.advance(60, IDLE);
    expect(sim.fall).toBeNull();
    expect(sim.player.x).toBeLessThan(2.5);
  });
});
