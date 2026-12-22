import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash32 } from '../core/rng';
import { TileFlag } from '../world/grid';
import { TERRACE_STEP } from '../world/generate';
import { BELL_GROVE, place } from '../world/templates';
import type { PropKind, TreeSpawn, WorldData } from '../world/types';
import { markShared } from './dispose';
import type { Kit } from './kit';
import { buildLakes } from './lakesView';
import { PALETTE } from './palette';

const FIRS = ['Fir_A', 'Fir_B', 'Fir_C'] as const;
const PROP_ASSET: Record<PropKind, string> = {
  fence: 'Fence',
  stump: 'Stump',
  logs: 'Logs',
  snowman: 'Snowman',
  sled: 'Sled',
  hay: 'Hay',
  boulder: 'Rock_A',
  reeds: 'Reeds',
  boat: 'Boat',
};
const HOUSES = ['House_A', 'House_B', 'House_C'] as const;
/** Tree_Big is modelled 1.55 m wide at the bottom; the tree obstacle is 1.25 m. */
const TREE_SCALE = 0.9;
/** Forest firs are modelled 2.5–3.5 m tall; smaller ones keep the village in view from above. */
export const FIR_SCALE = 0.6;
const BELL_SCALES = [0.7, 0.9, 1.15] as const;

/** Objects of the level the goals light up, ring or recolour later. */
export interface LevelHandles {
  lamps: THREE.Group[];
  tree: THREE.Group | null;
  houses: THREE.Group[];
  bells: THREE.Group[];
  stone: THREE.Group | null;
  reindeer: THREE.Group | null;
  /** Shows or hides one of `world.trees`. */
  showTree: (index: number, visible: boolean) => void;
  /** The campfire's flame by the lakes' shelter. */
  flame: THREE.Object3D | null;
}

/**
 * Builds the meshes of a generated world (src/world/generate.ts). The floor the elf walks on is
 * at y = 0; wooded hills rise from the edges of their tiles, so the tile collision stays exact.
 */
export function buildLevel(
  world: WorldData,
  kit: Kit,
): { root: THREE.Group; handles: LevelHandles } {
  const root = new THREE.Group();
  root.name = 'level';
  const terrain = buildTerrain(world, kit.vertexColorMaterial);
  root.add(terrain);
  const ground = (x: number, z: number): number => groundHeight(world, x, z);

  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const at = (x: number, z: number, rotY: number, s: number): THREE.Matrix4 =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, ground(x, z) - 0.05, z),
      q.setFromAxisAngle(up, rotY),
      new THREE.Vector3(s, s, s),
    );
  const showTree = buildFirs(world, kit, root);

  const props = new Map<PropKind, THREE.Matrix4[]>();
  for (const p of world.props) {
    const list = props.get(p.kind) ?? [];
    list.push(at(p.x, p.z, p.rotY, p.scale));
    props.set(p.kind, list);
  }
  for (const [kind, list] of props) root.add(instanced(kit, PROP_ASSET[kind], list));

  let tree: THREE.Group | null = null;
  if (world.tree) {
    tree = kit.compact('Tree_Big', ['Tree_Lights', 'Tree_Star']);
    tree.position.set(world.tree.x, 0, world.tree.z);
    tree.scale.setScalar(TREE_SCALE);
    root.add(tree);
  }

  const houses = world.houses.map((h) => {
    const name = HOUSES[h.variant] ?? 'House_A';
    const house = kit.compact(name, [`${name}_Windows`, `${name}_Wreath_Bow`]);
    house.position.set(h.x, 0, h.z);
    house.rotation.y = h.rotY;
    root.add(house);
    return house;
  });

  for (const r of world.rocks) {
    const rock = createRock(r.r, r.h);
    rock.position.set(r.x, 0, r.z);
    rock.rotation.y = r.rotY;
    root.add(rock);
  }

  const handles: LevelHandles = {
    lamps: [],
    tree,
    houses,
    bells: [],
    stone: null,
    reindeer: null,
    showTree,
    flame: buildLakes(world, kit, root),
  };
  const sites = world.sites;
  if (sites) {
    for (const l of sites.lamps) {
      const lamp = kit.compact('Lamp', ['Lamp_Glass']);
      lamp.position.set(l.x, 0, l.z);
      root.add(lamp);
      handles.lamps.push(lamp);
    }
    sites.bells.forEach((b, k) => {
      const post = kit.compact('Bell_Post');
      post.position.set(b.x, 0, b.z);
      post.rotation.y = b.rotY;
      root.add(post);
      const bell = kit.compact('Bell');
      const hang = place(b, { x: 0, z: BELL_GROVE.bellOffset });
      bell.position.set(hang.x, 1.55, hang.z);
      bell.rotation.y = b.rotY;
      bell.scale.setScalar(BELL_SCALES[k] ?? 1);
      root.add(bell);
      handles.bells.push(bell);
    });
    const stone = kit.compact('Sign_Stone', ['Sign_Face']);
    stone.position.set(sites.bellStone.x, 0, sites.bellStone.z);
    stone.rotation.y = sites.bellStone.rotY;
    root.add(stone);
    handles.stone = stone;
    const deer = kit.compact('Reindeer', ['Reindeer_Head']);
    deer.position.set(sites.reindeer.x, 0, sites.reindeer.z);
    deer.rotation.y = sites.reindeer.rotY;
    root.add(deer);
    handles.reindeer = deer;
  }
  return { root, handles };
}

/** Where a tree of the forest stands: every fir model fits this matrix. */
export function treeMatrix(world: WorldData, t: TreeSpawn): THREE.Matrix4 {
  const s = t.scale * FIR_SCALE;
  return new THREE.Matrix4().compose(
    new THREE.Vector3(t.x, groundHeight(world, t.x, t.z) - 0.05, t.z),
    new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, t.rotY),
    new THREE.Vector3(s, s, s),
  );
}

/** The forest, one instanced mesh per model; returns the switch for a single tree. */
export function buildFirs(world: WorldData, kit: Kit, root: THREE.Group): LevelHandles['showTree'] {
  const lists: THREE.Matrix4[][] = FIRS.map(() => []);
  const slots = world.trees.map((t) => {
    const list = lists[t.variant] ?? [];
    return { variant: t.variant, at: list.push(treeMatrix(world, t)) - 1 };
  });
  const groups = FIRS.map((name, k) => {
    const list = lists[k] ?? [];
    if (list.length === 0) return null;
    const g = instanced(kit, name, list);
    root.add(g);
    return g;
  });
  const gone = new THREE.Matrix4().makeScale(0, 0, 0);
  return (index, visible) => {
    const slot = slots[index];
    if (!slot) return;
    const matrix = lists[slot.variant]?.[slot.at];
    for (const mesh of groups[slot.variant]?.children ?? []) {
      if (!(mesh instanceof THREE.InstancedMesh) || !matrix) continue;
      mesh.setMatrixAt(slot.at, visible ? matrix : gone);
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}

function instanced(kit: Kit, name: string, list: THREE.Matrix4[]): THREE.Group {
  const asset = kit.instanced(name);
  const g = new THREE.Group();
  g.name = name;
  const body = new THREE.InstancedMesh(asset.body, kit.vertexColorMaterial, list.length);
  list.forEach((mat, i) => {
    body.setMatrixAt(i, mat);
  });
  body.castShadow = true;
  body.receiveShadow = true;
  body.computeBoundingSphere();
  g.add(body);
  if (asset.glow) {
    const glow = new THREE.InstancedMesh(
      asset.glow,
      new THREE.MeshStandardMaterial({
        color: asset.glowColor,
        emissive: asset.glowColor,
        emissiveIntensity: 2.2,
        flatShading: true,
      }),
      list.length,
    );
    list.forEach((mat, i) => {
      glow.setMatrixAt(i, mat);
    });
    g.add(glow);
  }
  return g;
}

/**
 * Height of a tile corner: hills only rise where every tile around the corner is a hill, so the
 * walkable floor stays flat at y = 0. Hill tops get a small seeded wobble.
 */
function cornerHeight(world: WorldData, cx: number, cz: number): number {
  const { grid, levels } = world;
  let lowest = Infinity;
  for (const [dx, dz] of [
    [-1, -1],
    [0, -1],
    [-1, 0],
    [0, 0],
  ] as const) {
    const x = cx + dx;
    const z = cz + dz;
    // Outside the globe does not count: the hills along the glass stay high.
    if (grid.inGlobe(x, z)) lowest = Math.min(lowest, levels[grid.idx(x, z)] ?? 0);
  }
  if (lowest <= 0 || lowest === Infinity) return 0;
  const wobble = (hash32(world.seed, cx, cz) / 0xffffffff - 0.5) * 0.3;
  return lowest * TERRACE_STEP + wobble;
}

/** Ground height at a world point (bilinear over the tile corners), for trees on the hills. */
export function groundHeight(world: WorldData, x: number, z: number): number {
  const r = world.grid.radius;
  const gx = x + r + 0.5;
  const gz = z + r + 0.5;
  const cx = Math.floor(gx);
  const cz = Math.floor(gz);
  const fx = gx - cx;
  const fz = gz - cz;
  const h00 = cornerHeight(world, cx, cz);
  const h10 = cornerHeight(world, cx + 1, cz);
  const h01 = cornerHeight(world, cx, cz + 1);
  const h11 = cornerHeight(world, cx + 1, cz + 1);
  return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
}

function buildTerrain(world: WorldData, material: THREE.Material): THREE.Mesh {
  const { grid } = world;
  const r = grid.radius;
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const tint = new THREE.Color(PALETTE.shadowBlue);
  for (const i of grid.indices()) {
    const t = grid.pos(i);
    const x0 = t.x - r - 0.5;
    const z0 = t.z - r - 0.5;
    const h = [
      cornerHeight(world, t.x, t.z),
      cornerHeight(world, t.x + 1, t.z),
      cornerHeight(world, t.x, t.z + 1),
      cornerHeight(world, t.x + 1, t.z + 1),
    ] as const;
    if (grid.has(i, TileFlag.Ice)) c.set(PALETTE.ice);
    else if (grid.has(i, TileFlag.Road))
      c.set(PALETTE.road).lerp(new THREE.Color(PALETTE.snow), 0.45);
    else if (grid.has(i, TileFlag.Plaza)) c.set(PALETTE.plaza);
    else c.set(hash32(world.seed, t.x, t.z) % 3 === 0 ? PALETTE.snowAlt : PALETTE.snow);
    const slope = Math.max(...h) - Math.min(...h);
    if (slope > 0.2) c.lerp(tint, Math.min(0.35, slope * 0.25));
    // Two triangles, split along the diagonal that keeps the hill edges convex.
    const quad = [
      [x0, h[0], z0],
      [x0 + 1, h[1], z0],
      [x0, h[2], z0 + 1],
      [x0 + 1, h[3], z0 + 1],
    ] as const;
    const tris =
      Math.abs(h[0] - h[3]) <= Math.abs(h[1] - h[2]) ? [0, 2, 3, 0, 3, 1] : [0, 2, 1, 1, 2, 3];
    for (const k of tris) {
      const v = quad[k] as readonly [number, number, number];
      pos.push(v[0], v[1], v[2]);
      col.push(c.r, c.g, c.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'terrain';
  mesh.receiveShadow = true;
  return mesh;
}

/** A stack of chunky stones that widens towards the top, so icicles can hang from the overhang. */
function createRock(r: number, h: number): THREE.Group {
  const part = (
    geo: THREE.BufferGeometry,
    color: number,
    m: THREE.Matrix4,
  ): THREE.BufferGeometry => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    g.applyMatrix4(m);
    const c = new THREE.Color(color);
    const n = g.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  };
  const at = (y: number, sx: number, sy: number, rotY = 0): THREE.Matrix4 =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(0, y, 0),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY),
      new THREE.Vector3(sx, sy, sx),
    );
  // One merged, vertex-coloured mesh: a single draw call (two with shadows) per rock.
  const geo = mergeGeometries([
    part(
      new THREE.DodecahedronGeometry(r * 0.85, 0),
      PALETTE.stone,
      at(h * 0.3, 1, (h * 0.55) / (r * 0.85)),
    ),
    part(
      new THREE.DodecahedronGeometry(r, 0),
      PALETTE.stoneLight,
      at(h * 0.72, 1.25, (h * 0.35) / r, 0.6),
    ),
    part(
      new THREE.SphereGeometry(r * 0.9, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
      PALETTE.snow,
      at(h * 0.95, 1, 0.35),
    ),
  ]);
  const mesh = new THREE.Mesh(geo, ROCK_MATERIAL);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const g = new THREE.Group();
  g.add(mesh);
  return g;
}

const ROCK_MATERIAL = markShared(
  new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.9,
  }),
);
