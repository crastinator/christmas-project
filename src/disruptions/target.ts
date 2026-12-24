import { heightAt } from '../world/height';
import type { Point, WorldData } from '../world/types';

/** The elf as something a curse hits; without a height he stands on the same ground as it. */
export interface Target extends Point {
  readonly y?: number;
  readonly airborne?: boolean;
}

/**
 * Metres up or down a thing on the ground still reaches him: more than the 0.8 m of touching, for
 * the 45° ramps, and less than the 1 m to the next ledge.
 */
const REACH_Y = 0.9;

export function sameStorey(world: WorldData, elf: Target, at: Point): boolean {
  return elf.y === undefined || Math.abs(elf.y - heightAt(world, at.x, at.z)) < REACH_Y;
}
