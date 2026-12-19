import { describe, expect, it } from 'vitest';
import { TileGrid } from '../world/grid';
import { ZoneSystem } from './zones';

describe('ZoneSystem', () => {
  const grid = new TileGrid(5);

  it('tests containment for each shape', () => {
    const zs = new ZoneSystem(grid);
    zs.add({ tags: ['a'], shape: { kind: 'circle', x: 0, z: 0, r: 1 }, source: 't' });
    zs.add({ tags: ['b'], shape: { kind: 'rect', x: 3, z: 0, hw: 0.5, hd: 1 }, source: 't' });
    zs.add({ tags: ['c'], shape: { kind: 'tiles', tiles: [grid.idx(5, 8)] }, source: 't' });
    expect(zs.any(0.5, 0.5, 'a')).toBe(true);
    expect(zs.any(1, 1, 'a')).toBe(false);
    expect(zs.any(3.4, -0.9, 'b')).toBe(true);
    expect(zs.any(0, 3, 'c')).toBe(true);
    expect(zs.any(0, 3.6, 'c')).toBe(false);
    expect(zs.at(0, 0).map((z) => z.tags[0])).toEqual(['a']);
  });

  it('removes zones and bumps the version', () => {
    const zs = new ZoneSystem(grid);
    const z = zs.add({ tags: ['a'], shape: { kind: 'circle', x: 0, z: 0, r: 1 }, source: 's' });
    const v = zs.version;
    expect(zs.remove(z.id)).toBe(true);
    expect(zs.version).toBe(v + 1);
    expect(zs.any(0, 0, 'a')).toBe(false);
    zs.add({ tags: ['a'], shape: { kind: 'circle', x: 0, z: 0, r: 1 }, source: 's' });
    zs.add({ tags: ['b'], shape: { kind: 'circle', x: 0, z: 0, r: 1 }, source: 'q' });
    expect(zs.removeWhere((zone) => zone.source === 's')).toBe(1);
    expect(zs.all().length).toBe(1);
  });

  it('moves circle and rect zones, bumping the version only on a real move', () => {
    const zs = new ZoneSystem(grid);
    const c = zs.add({ tags: ['a'], shape: { kind: 'circle', x: 0, z: 0, r: 1 }, source: 's' });
    const r = zs.add({
      tags: ['b'],
      shape: { kind: 'rect', x: 0, z: 0, hw: 1, hd: 1 },
      source: 's',
    });
    const t = zs.add({ tags: ['c'], shape: { kind: 'tiles', tiles: [0] }, source: 's' });
    const v = zs.version;
    zs.move(c.id, 3, 0);
    zs.move(r.id, -3, 0);
    expect(zs.version).toBe(v + 2);
    zs.move(c.id, 3, 0);
    expect(zs.version).toBe(v + 2);
    expect(zs.any(0, 0, 'a')).toBe(false);
    expect(zs.any(3.5, 0, 'a')).toBe(true);
    expect(zs.any(-3.5, 0.5, 'b')).toBe(true);
    expect(zs.all('a')[0]?.shape).toEqual({ kind: 'circle', x: 3, z: 0, r: 1 });
    expect(() => {
      zs.move(t.id, 1, 1);
    }).toThrow(/cannot move/);
    expect(() => {
      zs.move('nope', 1, 1);
    }).toThrow(/Unknown zone/);
  });
});
