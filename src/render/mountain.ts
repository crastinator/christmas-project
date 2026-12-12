import * as THREE from 'three';
import { hash32 } from '../core/rng';
import { bowlFloor, globeShape } from '../globe/gameGlobe';
import { TileFlag } from '../world/grid';
import type { CaveSites, WorldData } from '../world/types';
import { PALETTE } from './palette';

/**
 * Tile sides: the neighbour's offset, this tile's two corners along the shared edge (in the order
 * that makes a wall face out of the tile) and the neighbour's corners at the same two points.
 * Corners: 0 (−x −z), 1 (+x −z), 2 (−x +z), 3 (+x +z).
 */
const SIDES = [
  { dx: -1, dz: 0, a: 2, b: 0, opposite: [3, 1] },
  { dx: 1, dz: 0, a: 1, b: 3, opposite: [0, 2] },
  { dx: 0, dz: -1, a: 0, b: 1, opposite: [2, 3] },
  { dx: 0, dz: 1, a: 3, b: 2, opposite: [1, 0] },
] as const;

type Vertex = [number, number, number];

/** Height of one band of a cliff (metres): each band is a stratum of rock. */
const BAND = 0.8;
/** How far the rock of a cliff bulges in or out of its wall (metres, never onto a ledge). */
const BULGE = 0.16;
/** The same high up a cliff, over the elf's head. */
const BULGE_HIGH = 0.45;
/** The mouth of the cave: how high its opening is over the floor. */
export const MOUTH_HEIGHT = 2.3;

/** Deterministic noise in [-1, 1] at a point (rounded to the centimetre so shared edges agree). */
function noise(seed: number, x: number, y: number, z: number, salt = 0): number {
  const h = hash32(seed, salt, Math.round(x * 100), Math.round(y * 100), Math.round(z * 100));
  return ((h % 2001) - 1000) / 1000;
}

/** Height of the summit's rock at a point: over the hall's vault, rising to the summit. */
export function roofAt(world: WorldData, s: CaveSites, x: number, z: number): number {
  const d = Math.hypot(x - s.summit.x, z - s.summit.z);
  const crown = Math.min(3.2, Math.max(0, 6.5 - d) * 0.8);
  return s.floor + s.ceiling + 1.2 + crown + noise(world.seed, x, 0, z, 1) * 0.5;
}

class MeshBuilder {
  readonly pos: number[] = [];
  readonly col: number[] = [];

  tri(a: Vertex, b: Vertex, c: Vertex, color: THREE.Color): void {
    this.pos.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k++) this.col.push(color.r, color.g, color.b);
  }

  /** Quad a-b-c-d (counter-clockwise seen from its front). */
  quad(a: Vertex, b: Vertex, c: Vertex, d: Vertex, color: THREE.Color): void {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  mesh(
    name: string,
    side: THREE.Side = THREE.FrontSide,
  ): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side }),
    );
    mesh.name = name;
    mesh.receiveShadow = true;
    return mesh;
  }
}

export interface MountainMeshes {
  /** The ledge, its cliffs, the foot and the slopes along the glass. */
  ledges: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  /** The summit's rock over the last turn and the hall (it fades while it hides the elf). */
  peak: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  /** The darkness inside the open mouth, seen from outside. */
  mouth: THREE.Mesh;
  /** The Grinch's hall from inside: floor and walls facing in, no vault (it is cut away). */
  hall: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
}

/**
 * The Ice Mountain as meshes, from the world's tiles: flat snowy tops on the ledge, cliffs of
 * banded rock between its turns (bulging a little, snow along their lips), the foot and the
 * slopes along the glass as one rolling surface, the summit's rock as a jagged crown over the
 * hall. The hall is a separate mesh seen from inside.
 */
export function buildMountain(world: WorldData, s: CaveSites): MountainMeshes {
  const { grid, heights } = world;
  if (!heights) throw new Error('The mountain needs walkable heights');
  const shape = globeShape(grid.radius);
  const inside = new Set(s.interior);
  const hall = (i: number): boolean => inside.has(i);
  const walk = (i: number): boolean =>
    i >= 0 && (grid.has(i, TileFlag.Walkable) || hall(i)) && !grid.has(i, TileFlag.Chasm);
  const peakMin = s.floor + s.ceiling;
  /** The summit's rock: blocked tiles the generator raised over the hall's vault. */
  const isPeak = (i: number): boolean =>
    i >= 0 && grid.has(i, TileFlag.Blocked) && (heights.corners[i * 4] ?? 0) > peakMin - 0.01;
  const centre = (i: number): { x: number; z: number } => {
    const p = grid.pos(i);
    return grid.tileCenter(p.x, p.z);
  };

  // Corner heights. Rock and snow out of reach share their corners: one rolling surface.
  const roof = (x: number, z: number): number => roofAt(world, s, x, z);
  const apron = (x: number, z: number): number => {
    const r = Math.hypot(x, z);
    // Snow falling away from the mountain's foot, then drifts climbing the glass.
    const fall = -0.9 - Math.max(0, r - 10.5) * 0.35;
    const drift = Math.max(0, r - 13.2) * 1.4;
    return fall + drift + noise(world.seed, x, 0, z, 2) * 0.18;
  };
  const corner = (i: number, k: number, asRoof: boolean): number => {
    const c = centre(i);
    const x = c.x + (k & 1 ? 0.5 : -0.5);
    const z = c.z + (k & 2 ? 0.5 : -0.5);
    if (asRoof && hall(i)) return roof(x, z);
    if (walk(i)) return heights.corners[i * 4 + k] ?? 0;
    if (grid.has(i, TileFlag.Chasm)) return heights.corners[i * 4 + k] ?? 0;
    return isPeak(i) ? roof(x, z) : apron(x, z);
  };
  const quadOf = (i: number, asRoof: boolean): Vertex[] => {
    const c = centre(i);
    return [0, 1, 2, 3].map((k): Vertex => {
      const x = c.x + (k & 1 ? 0.5 : -0.5);
      const z = c.z + (k & 2 ? 0.5 : -0.5);
      return [x, corner(i, k, asRoof), z];
    });
  };
  const toe = (v: Vertex): number =>
    Math.min(v[1], Math.max(-heights.abyss, bowlFloor(shape, v[0], v[2])));

  const color = new THREE.Color();
  const rockAt = (y: number, x: number, z: number): THREE.Color => {
    // Horizontal strata, a little uneven.
    const band = Math.floor((y + noise(world.seed, x, 0, z, 3) * 0.15) / BAND);
    const h = hash32(world.seed, band) % 6;
    color.set(
      h < 2
        ? PALETTE.stone
        : h < 4
          ? PALETTE.rockColdLight
          : h < 5
            ? PALETTE.stoneLight
            : PALETTE.caveRockLight,
    );
    return color;
  };
  const onPath = new Set(s.path);
  const ramps = new Set(s.ramps);

  /**
   * A cliff from the edge a→b (its top) down to lowA / lowB, facing out of the tile: bands of
   * rock, snow along its lip. Only the middle of each band bulges: the cliff's ends stay
   * straight, so neighbouring cliffs meet without a crack.
   */
  const cliff = (out: MeshBuilder, a: Vertex, b: Vertex, lowA: number, lowB: number): void => {
    const drop = Math.max(a[1] - lowA, b[1] - lowB);
    if (drop < 0.02) return;
    const rows = Math.max(1, Math.ceil(drop / BAND));
    // Outwards, away from the tile (a→b runs with the tile on its left seen from outside).
    const nx = b[2] - a[2];
    const nz = -(b[0] - a[0]);
    const m: Vertex = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const lowM = (lowA + lowB) / 2;
    const row = (v: Vertex, low: number, k: number): Vertex => [
      v[0],
      v[1] - ((v[1] - low) * k) / rows,
      v[2],
    ];
    const mid = (k: number): Vertex => {
      const v = row(m, lowM, k);
      if (k === 0 || k === rows) return v;
      // Out of the elf's reach (well over the floor below) the rock juts out boldly.
      const amp = v[1] - lowM > 1.3 ? BULGE_HIGH : BULGE;
      const bulge = noise(world.seed, m[0], Math.round(v[1] * 4), m[2], 4) * amp;
      return [v[0] + nx * bulge, v[1], v[2] + nz * bulge];
    };
    for (let k = 0; k < rows; k++) {
      const ta = row(a, lowA, k);
      const tb = row(b, lowB, k);
      const ba = row(a, lowA, k + 1);
      const bb = row(b, lowB, k + 1);
      const tm = mid(k);
      const bm = mid(k + 1);
      const c =
        k === 0 && drop > 0.6
          ? color.set(PALETTE.snowAlt)
          : rockAt((ta[1] + ba[1]) / 2, m[0], m[2]);
      // Two strips, a→m and m→b, each two triangles.
      out.tri(ta, tm, ba, c);
      out.tri(tm, bm, ba, c);
      out.tri(tm, tb, bm, c);
      out.tri(tb, bb, bm, c);
    }
  };

  const ledges = new MeshBuilder();
  const peak = new MeshBuilder();
  for (const i of grid.indices()) {
    if (grid.has(i, TileFlag.Chasm)) continue;
    const isRock = isPeak(i) || hall(i);
    const out = isRock ? peak : ledges;
    const q = quadOf(i, true);
    const c = centre(i);
    // Top: snow on the ledge (the path a little trodden), rock showing through on the summit.
    const n = hash32(world.seed, i);
    if (isRock) {
      color.set(n % 4 === 0 ? PALETTE.caveRockLight : n % 3 === 0 ? PALETTE.snowAlt : PALETTE.snow);
    } else if (!walk(i)) {
      color.set(
        Math.hypot(c.x, c.z) > 13 ? PALETTE.iceDeep : n % 3 ? PALETTE.snow : PALETTE.snowAlt,
      );
    } else if (grid.has(i, TileFlag.Slippery)) {
      color.set(PALETTE.caveIce);
    } else if (ramps.has(i)) {
      color.set(PALETTE.stoneLight);
    } else {
      color.set(onPath.has(i) ? PALETTE.plaza : n % 3 === 0 ? PALETTE.snowAlt : PALETTE.snow);
    }
    const [q0, q1, q2, q3] = q as [Vertex, Vertex, Vertex, Vertex];
    // Fragile ice cracks, breaks and freezes again: the cave view draws its top on its own.
    if (!grid.has(i, TileFlag.Fragile) || !walk(i)) {
      out.tri(q0, q2, q3, color);
      out.tri(q0, q3, q1, color);
    }
    const p = grid.pos(i);
    for (const side of SIDES) {
      const x = p.x + side.dx;
      const z = p.z + side.dz;
      const j = grid.inGlobe(x, z) ? grid.idx(x, z) : -1;
      const a = q[side.a] as Vertex;
      const b = q[side.b] as Vertex;
      if (j < 0) {
        cliff(out, a, b, toe(a), toe(b));
        continue;
      }
      if (grid.has(j, TileFlag.Chasm)) {
        cliff(out, a, b, toe(a), toe(b));
        continue;
      }
      let lowA = Math.min(a[1], corner(j, side.opposite[0], true));
      let lowB = Math.min(b[1], corner(j, side.opposite[1], true));
      // The cave's mouth: the cliff over it stops at the lintel, a dark doorway below.
      if (s.curtain.includes(i) && walk(j) && !hall(j)) {
        lowA = lowB = s.floor + MOUTH_HEIGHT;
      }
      cliff(out, a, b, lowA, lowB);
    }
  }
  // The mouth opening: the cliff over the curtain's outer edge has a dark doorway in it.
  const mouthMesh = mouthDark(world, s);

  // The hall from inside: its floor, and walls up to the vault facing in.
  const hallB = new MeshBuilder();
  for (const i of s.interior) {
    const q = quadOf(i, false);
    const n = hash32(world.seed, i, 9);
    color.set(n % 3 === 0 ? PALETTE.stoneLight : PALETTE.caveRockLight);
    const [q0, q1, q2, q3] = q as [Vertex, Vertex, Vertex, Vertex];
    hallB.tri(q0, q2, q3, color);
    hallB.tri(q0, q3, q1, color);
    const p = grid.pos(i);
    for (const side of SIDES) {
      const j = grid.inGlobe(p.x + side.dx, p.z + side.dz)
        ? grid.idx(p.x + side.dx, p.z + side.dz)
        : -1;
      if (j >= 0 && inside.has(j)) continue;
      // The curtain's outer edge opens onto the ledge.
      if (j >= 0 && s.curtain.includes(i) && walk(j)) continue;
      const a = q[side.a] as Vertex;
      const b = q[side.b] as Vertex;
      // Facing into the hall: from outside (the camera's side) the near walls are culled.
      wallInward(hallB, world.seed, a, b, s.floor + s.ceiling);
    }
  }
  return {
    ledges: ledges.mesh('Cave_Mountain'),
    peak: peak.mesh('Cave_Peak'),
    mouth: mouthMesh,
    hall: hallB.mesh('Cave_Hall'),
  };
}

/** A hall wall from the floor edge (a→b) up to the vault at `top`, facing the hall, banded. */
function wallInward(out: MeshBuilder, seed: number, a: Vertex, b: Vertex, top: number): void {
  const rows = Math.max(1, Math.ceil((top - a[1]) / BAND));
  // Into the hall (the wall's front), towards which the middle of each band may bulge.
  const nx = -(b[2] - a[2]);
  const nz = b[0] - a[0];
  const m: Vertex = [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2];
  const row = (v: Vertex, k: number): Vertex => [v[0], v[1] + ((top - v[1]) * k) / rows, v[2]];
  const mid = (k: number): Vertex => {
    const v = row(m, k);
    if (k === 0 || k === rows) return v;
    // Only ever back into the rock, never over the floor.
    const bulge = -Math.abs(noise(seed, m[0], k, m[2], 5)) * BULGE;
    return [v[0] + nx * bulge, v[1], v[2] + nz * bulge];
  };
  const color = new THREE.Color();
  const warm = new THREE.Color(PALETTE.wood);
  for (let k = 0; k < rows; k++) {
    const la = row(a, k);
    const lb = row(b, k);
    const ua = row(a, k + 1);
    const ub = row(b, k + 1);
    const lm = mid(k);
    const um = mid(k + 1);
    const h = hash32(seed, 7, k) % 4;
    color.set(h === 0 ? PALETTE.stone : h === 1 ? PALETTE.caveRockLight : PALETTE.rockColdLight);
    // Warmer low down, where the Grinch's fire lit it for years.
    if (k === 0) color.lerp(warm, 0.2);
    out.tri(la, lm, um, color);
    out.tri(la, um, ua, color);
    out.tri(lm, lb, ub, color);
    out.tri(lm, ub, um, color);
  }
}

/**
 * The dark doorway in the cliff at the mouth, seen from outside: a black box filling the
 * curtain's tile under the lintel, its front a little in from the cliff. Only its inner faces
 * are drawn, so once the curtain melts the elf walking into the tile stays in front of the dark.
 */
function mouthDark(world: WorldData, s: CaveSites): THREE.Mesh {
  const geo = new THREE.BoxGeometry(0.96, MOUTH_HEIGHT - 0.03, 0.9);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color: 0x05070b, side: THREE.BackSide }),
  );
  const ci = s.curtain[0] ?? 0;
  const p = world.grid.pos(ci);
  const c = world.grid.tileCenter(p.x, p.z);
  mesh.position.set(c.x + s.inX * 0.06, s.floor + MOUTH_HEIGHT / 2 + 0.015, c.z + s.inZ * 0.06);
  mesh.rotation.y = Math.atan2(s.inX, s.inZ);
  mesh.name = 'Cave_Mouth_Dark';
  return mesh;
}
