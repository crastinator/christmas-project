import { describe, expect, it } from 'vitest';
import { Simulation } from '../sim/simulation';
import { heightAt } from '../world/height';
import { HIT_RADIUS as LETTER_HIT } from './14-grinco-juokas/logic';
import { HIT_RADIUS as BAUBLE_HIT } from './17-lavina/logic';
import { sameStorey } from './target';

describe('sameStorey', () => {
  const { world } = new Simulation({ seed: 12345, globeIndex: 4 });
  const { x, z } = world.spawn;
  const y = heightAt(world, x, z);

  it('reaches whatever touches the elf on a 45° ramp, up or down', () => {
    for (const d of [LETTER_HIT, BAUBLE_HIT]) {
      expect(sameStorey(world, { x, z, y: y + d }, { x, z })).toBe(true);
      expect(sameStorey(world, { x, z, y: y - d }, { x, z })).toBe(true);
    }
  });

  it('never reaches the next ledge, a metre up or down', () => {
    expect(sameStorey(world, { x, z, y: y + 1 }, { x, z })).toBe(false);
    expect(sameStorey(world, { x, z, y: y - 1 }, { x, z })).toBe(false);
  });
});
