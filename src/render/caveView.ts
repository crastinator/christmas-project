import * as THREE from 'three';
import { createRng } from '../core/rng';
import { slabsOf } from '../events/general';
import type { Simulation } from '../sim/simulation';
import { TileFlag } from '../world/grid';
import { heightAt } from '../world/height';
import type { CaveSites, WorldData } from '../world/types';
import { hingeAtBase, isMesh, type Kit } from './kit';
import { buildMountain, MOUTH_HEIGHT, roofAt } from './mountain';
import { PALETTE } from './palette';

/** Seconds the icicle curtain takes to melt once the lantern burns. */
const MELT_TIME = 1.6;
/** How faded the summit's rock is while it hides the elf. */
const FADED = 0.28;
/** Seconds of darkness going into the hall or out of it (half to black, half back). */
export const VEIL_TIME = 0.5;
/** Torches start this far up the cliff over their ledge (metres). */
const TORCH_Y = 1.35;
/** Room for crags of each kind (summit, foot and cliffs). */
const CRAGS = 90;
/** Where the hung ornaments sit on the spruce, in its own space (x across, y up, z out). */
const SPRUCE_SLOTS: readonly [number, number, number][] = [
  [0.2, 0.47, 0.24],
  [-0.17, 0.72, 0.2],
  [0.08, 0.97, 0.16],
];
/** The Kūčių items on the table, in its own space. */
const TABLE_SLOTS: readonly [number, number, number][] = [
  [-0.36, 0.75, 0.06],
  [0.0, 0.75, -0.12],
  [0.36, 0.75, 0.06],
];
const ITEM_MODELS = ['Kucios_Bowl', 'Kucios_Candle', 'Kucios_Hay'] as const;
/** Footprints of the Grinch along the path, one per this many path tiles. */
const PRINT_EVERY = 2;

type Flicker = (time: number, lit?: boolean) => number;

function flame(model: THREE.Object3D, name: string, phase: number): Flicker | undefined {
  const node = model.getObjectByName(name);
  if (!node) return undefined;
  const base = hingeAtBase(node);
  return (time, lit = true) => {
    base.visible = lit;
    if (!lit) return 1;
    const t = time + phase;
    const flicker = 1 + 0.12 * Math.sin(t * 11) + 0.07 * Math.sin(t * 19);
    base.scale.set(1 + 0.08 * Math.sin(t * 7), flicker, 1 + 0.06 * Math.cos(t * 9));
    return flicker;
  };
}

function glassOf(model: THREE.Object3D, name: string): THREE.MeshStandardMaterial | null {
  let found: THREE.MeshStandardMaterial | null = null;
  model.getObjectByName(name)?.traverse((o) => {
    if (!found && isMesh(o)) found = o.material as THREE.MeshStandardMaterial;
  });
  return found;
}

function tileOf(world: WorldData, p: { x: number; z: number }): number {
  return world.grid.worldToIndex(p.x, p.z);
}

function xz(world: WorldData, i: number): [number, number] {
  const p = world.grid.pos(i);
  const c = world.grid.tileCenter(p.x, p.z);
  return [c.x, c.z];
}

/** Planes (in the level's space, facing in) round the hall: its walls, floor and vault. */
function hallPlanes(s: CaveSites): THREE.Plane[] {
  const r = s.hallRadius + 1;
  const out: THREE.Plane[] = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const ux = Math.cos(a);
    const uz = Math.sin(a);
    out.push(
      new THREE.Plane(new THREE.Vector3(-ux, 0, -uz), s.summit.x * ux + s.summit.z * uz + r),
    );
  }
  out.push(new THREE.Plane(new THREE.Vector3(0, 1, 0), -(s.floor - 0.4)));
  out.push(new THREE.Plane(new THREE.Vector3(0, -1, 0), s.floor + s.ceiling + 0.6));
  return out;
}

/** A clawed footprint: a long sole and three claws, lying flat (+z = toes). */
function footprintGeometry(): THREE.BufferGeometry {
  const sole = new THREE.Shape();
  sole.absellipse(0, 0, 0.055, 0.12, 0, Math.PI * 2, false, 0);
  const parts: THREE.ShapeGeometry[] = [new THREE.ShapeGeometry(sole, 8)];
  for (const k of [-1, 0, 1]) {
    const claw = new THREE.Shape();
    claw.moveTo(k * 0.035 - 0.014, 0.1);
    claw.lineTo(k * 0.05, 0.2);
    claw.lineTo(k * 0.035 + 0.014, 0.1);
    parts.push(new THREE.ShapeGeometry(claw));
  }
  const merged = new THREE.BufferGeometry();
  const pos: number[] = [];
  for (const p of parts) {
    const a = p.toNonIndexed().getAttribute('position');
    for (let i = 0; i < a.count; i++) pos.push(a.getX(i), a.getY(i), a.getZ(i));
    p.dispose();
  }
  merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // Shape space (x, y) onto the ground (x, z), toes along +z. The turn alone leaves the faces
  // looking down; mirroring across x turns them up to the camera (the print is symmetric).
  merged.rotateX(Math.PI / 2).scale(-1, 1, 1);
  merged.computeVertexNormals();
  return merged;
}

/**
 * The cave globe (docs/ISTORIJA.md, Grinčo ola): the Ice Mountain in the dark, its ledge winding
 * up round it to the cave mouth under the summit's crown, the old campfire at its foot, torches on
 * the cliff, the big lantern and its icicle curtain, the Grinch's clawed footprints down the way.
 * Inside is the Grinch's hall: a place of its own. Going in, the screen goes dark for a moment and
 * the mountain, the glass and the snow are gone; the hall is seen cut open from the mouth's side,
 * closer, lit by its own lights. Going out, the globe comes back. Presentation only.
 */
export class CaveView {
  readonly root = new THREE.Group();
  /** Everything outside: the mountain and its props (hidden in the hall). */
  private readonly outside = new THREE.Group();
  /** The hall and its props (hidden outside). */
  private readonly hall = new THREE.Group();
  private readonly sites: CaveSites;
  private readonly peak: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly fireEmber: THREE.Object3D | null;
  private readonly fireGlow: Flicker | undefined;
  private readonly lantern: THREE.Group;
  private readonly lanternFlame: Flicker | undefined;
  private readonly lanternGlass: THREE.MeshStandardMaterial | null;
  private readonly curtain: THREE.Group;
  private readonly torchFlames: (Flicker | undefined)[] = [];
  private readonly pot: THREE.Group;
  private readonly potFlame: Flicker | undefined;
  private readonly items: THREE.Group[];
  private readonly candleFlame: Flicker | undefined;
  private readonly straws: THREE.Group[];
  private readonly spruce: THREE.Group;
  private readonly table: THREE.Group;
  private readonly slabs: THREE.Object3D[] = [];
  private readonly fragileTiles: readonly number[];
  private readonly ice: THREE.InstancedMesh;
  private readonly cracks: THREE.InstancedMesh;
  private readonly iceMatrix = new THREE.Matrix4();
  private readonly eyes: THREE.Group;
  private readonly lights: {
    elf: THREE.PointLight;
    fire: THREE.PointLight;
    lantern: THREE.PointLight;
    torch: THREE.PointLight;
    hall: THREE.PointLight;
    crystals: THREE.PointLight;
  };
  /** A soft cold light from the camera's side: the cliffs facing it never go black. */
  private readonly fill = new THREE.DirectionalLight(0x9fb8d8, 0.75);
  private readonly cameraAt = new THREE.Vector3();
  private readonly head = new THREE.Vector3();
  private readonly ray = new THREE.Raycaster();
  private readonly hits: THREE.Intersection[] = [];
  /** Scratch vectors, so nothing is allocated per frame. */
  private readonly slot = new THREE.Vector3();
  private readonly torchAt = new THREE.Vector3();
  /** The hall's clip planes (the hall never moves in the level's space). */
  private readonly hallPlanes: THREE.Plane[];
  private time = 0;
  /** Seconds since the curtain began to melt (-1: still whole). */
  private melt = -1;
  private blinkAt = 2;
  /** Shown: the hall (true) or the mountain; `want` is where the elf is now. */
  private shownInside = false;
  private wantInside = false;
  /** Seconds into the current swap (-1: none): dark at VEIL_TIME / 2, when the scenes swap. */
  private swap = -1;
  private readonly offs: (() => void)[] = [];

  constructor(
    private readonly sim: Simulation,
    kit: Kit,
  ) {
    const { world } = sim;
    if (!world.cave || !world.heights) throw new Error('Missing cave layout');
    const s = world.cave;
    this.sites = s;
    this.hallPlanes = hallPlanes(s);
    this.root.name = 'Cave';
    this.outside.name = 'Cave_Outside';
    this.hall.name = 'Cave_Inside';
    this.root.add(this.outside, this.hall);

    const mountain = buildMountain(world, s);
    mountain.ledges.castShadow = true;
    // Never pitch black: the snow keeps a faint glow of its own.
    mountain.ledges.material.emissive.set(0x141c26);
    mountain.peak.castShadow = true;
    mountain.peak.material.emissive.set(0x10161f);
    this.peak = mountain.peak;
    this.outside.add(mountain.ledges, mountain.peak, mountain.mouth);
    // The hall keeps a faint warm glow of its own: years of the Grinch's fire in the rock.
    mountain.hall.material.emissive.set(0x2a1d14);
    this.hall.add(mountain.hall);

    const yawOut = Math.atan2(-s.inX, -s.inZ);
    const place = (
      obj: THREE.Object3D,
      x: number,
      z: number,
      yaw = 0,
      y?: number,
      into: THREE.Group = this.outside,
    ): void => {
      obj.position.set(x, y ?? heightAt(world, x, z), z);
      obj.rotation.y = yaw;
      into.add(obj);
    };
    this.addCrown(kit, world, s);

    // The rock lips over the ledge (the icicles of #2 hang under them).
    const lips = world.overhangs.filter((o) => !s.interior.includes(tileOf(world, o)));
    const lipMesh = new THREE.InstancedMesh(
      kit.instanced('Overhang_Lip').body,
      kit.vertexColorMaterial,
      Math.max(1, lips.length),
    );
    lipMesh.name = 'Overhang_Lip';
    const m = new THREE.Matrix4();
    lips.forEach((o, k) => {
      // Out of the cliff over the ledge, at the height the icicles hang from.
      const yaw = Math.atan2(o.nx, o.nz);
      m.makeRotationY(yaw).setPosition(o.x - o.nx * 0.28, o.y + 0.04, o.z - o.nz * 0.28);
      lipMesh.setMatrixAt(k, m);
    });
    lipMesh.count = lips.length;
    lipMesh.castShadow = true;
    this.outside.add(lipMesh);

    const fire = kit.compact('Old_Campfire', ['Old_Campfire_Ember']);
    place(fire, s.fire.x, s.fire.z);
    this.fireEmber = fire.getObjectByName('Old_Campfire_Ember') ?? null;
    this.fireGlow = flame(fire, 'Old_Campfire_Ember', 0.4);
    for (const p of world.props) {
      if (p.kind !== 'logs') continue;
      place(kit.compact('Logs'), p.x, p.z, p.rotY);
    }

    // Torches on the cliff: on the rock behind their spot, the arm reaching over the ledge.
    s.torches.forEach((t, k) => {
      const torch = kit.compact('Wall_Torch', ['Wall_Torch_Flame']);
      const back = 0.2;
      const x = t.x - Math.sin(t.rotY) * back;
      const z = t.z - Math.cos(t.rotY) * back;
      torch.name = `Wall_Torch_${k}`;
      place(torch, x, z, t.rotY, heightAt(world, t.x, t.z) + TORCH_Y);
      this.torchFlames.push(flame(torch, 'Wall_Torch_Flame', k * 0.7));
    });

    this.lantern = kit.compact('Big_Lantern', ['Big_Lantern_Glass', 'Big_Lantern_Flame']);
    place(this.lantern, s.lantern.x, s.lantern.z, yawOut);
    this.lanternFlame = flame(this.lantern, 'Big_Lantern_Flame', 1.1);
    this.lanternGlass = glassOf(this.lantern, 'Big_Lantern_Glass');
    // The kit's glass box is solid glow and would hide the flame burning inside it once lit.
    if (this.lanternGlass) {
      this.lanternGlass.transparent = true;
      this.lanternGlass.opacity = 0.45;
      this.lanternGlass.depthWrite = false;
    }

    // The curtain hangs from the top of the mouth; it melts upwards into its lintel.
    const [mx, mz] = xz(world, s.curtain[0] ?? 0);
    const edgeX = mx - s.inX * 0.5;
    const edgeZ = mz - s.inZ * 0.5;
    this.curtain = new THREE.Group();
    this.curtain.name = 'Cave_Curtain';
    const icicles = kit.compact('Icicle_Curtain');
    icicles.position.y = -(MOUTH_HEIGHT + 0.1);
    this.curtain.add(icicles);
    place(
      this.curtain,
      edgeX - s.inX * 0.12,
      edgeZ - s.inZ * 0.12,
      yawOut,
      s.floor + MOUTH_HEIGHT + 0.1,
    );
    const arch = kit.compact('Cave_Arch');
    place(arch, edgeX - s.inX * 0.18, edgeZ - s.inZ * 0.18, yawOut, s.floor);

    // The hall.
    this.table = kit.compact('Kucios_Table');
    place(this.table, s.table.x, s.table.z, s.table.rotY, undefined, this.hall);
    place(kit.compact('Grinch_Stool'), s.seat.x, s.seat.z, s.table.rotY, undefined, this.hall);
    this.spruce = kit.compact('Crooked_Spruce');
    place(this.spruce, s.spruce.x, s.spruce.z, yawOut, undefined, this.hall);
    this.addHallProps(kit, world, s);

    this.pot = kit.compact('Ember_Pot', ['Ember_Pot_Glow']);
    this.pot.scale.setScalar(1.6);
    this.potFlame = flame(this.pot, 'Ember_Pot_Glow', 0.2);
    this.root.add(this.pot);
    this.items = ITEM_MODELS.map((name) => {
      const obj = kit.compact(name, name === 'Kucios_Candle' ? ['Kucios_Candle_Flame'] : []);
      this.root.add(obj);
      return obj;
    });
    const candle = this.items[1];
    this.candleFlame = candle ? flame(candle, 'Kucios_Candle_Flame', 0.7) : undefined;
    this.straws = s.straws.map(() => {
      const obj = kit.compact('Straw_Ornament');
      this.root.add(obj);
      return obj;
    });

    // The Grinch's eyes in the dark at the back of the hall: two green sparks that blink.
    this.eyes = new THREE.Group();
    const eyeMat = new THREE.MeshBasicMaterial({ color: PALETTE.grinchEye });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeMat);
      eye.scale.set(1.4, 0.7, 0.5);
      eye.position.x = side * 0.09;
      this.eyes.add(eye);
    }
    this.eyes.name = 'Grinch_Eyes';
    place(this.eyes, s.eyes.x, s.eyes.z, yawOut, s.floor + 1.35, this.hall);

    this.addFootprints(world, s);

    const light = (color: number, distance: number, into: THREE.Group): THREE.PointLight => {
      const l = new THREE.PointLight(color, 0, distance, 1.6);
      into.add(l);
      return l;
    };
    this.lights = {
      elf: light(PALETTE.warm, 4.5, this.root),
      fire: light(PALETTE.flame, 3.5, this.outside),
      lantern: light(PALETTE.warm, 7, this.outside),
      torch: light(PALETTE.flame, 5, this.outside),
      hall: light(PALETTE.warm, 9, this.hall),
      crystals: light(PALETTE.caveIce, 7, this.hall),
    };
    this.lights.fire.position.set(s.fire.x, 0.6, s.fire.z);
    this.lights.lantern.position.set(s.lantern.x, s.floor + 1.6, s.lantern.z);
    this.lights.hall.position.set(s.table.x, s.floor + 2.2, s.table.z);
    this.lights.crystals.position.set(s.eyes.x, s.floor + 1.2, s.eyes.z);

    this.offs.push(
      sim.events.on('lantern:lit', () => {
        this.melt = 0;
      }),
    );
    this.fill.name = 'Cave_Fill';
    this.root.add(this.fill, this.fill.target);
    this.hall.visible = false;
    const { grid } = sim.world;
    this.fragileTiles = grid.indices((i) => grid.has(i, TileFlag.Fragile));
    const many = Math.max(1, this.fragileTiles.length);
    this.ice = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: PALETTE.iceBridge, flatShading: true }),
      many,
    );
    this.ice.name = 'Cave_Fragile_Ice';
    this.ice.receiveShadow = true;
    this.cracks = new THREE.InstancedMesh(
      kit.instanced('Bridge_Ice_Crack').body,
      kit.vertexColorMaterial,
      many,
    );
    this.cracks.name = 'Cave_Fragile_Crack';
    for (const m of [this.ice, this.cracks]) {
      m.frustumCulled = false;
      this.outside.add(m);
    }
    this.advance(0);
    const slab = kit.compact('Snow_Slab');
    slab.visible = false;
    this.outside.add(slab);
    this.slabs.push(slab);
    this.update(0, false);
  }

  /** Whether the hall is what is shown now (the globe, its glass and snow are hidden then). */
  get inside(): boolean {
    return this.shownInside;
  }

  /** 0..1: the darkness over the screen while going in or out of the hall. */
  get veil(): number {
    if (this.swap < 0) return 0;
    const k = this.swap / (VEIL_TIME / 2);
    return k < 1 ? k : Math.max(0, 2 - k);
  }

  /**
   * The camera's yaw for where the elf is: outside, from his side of the mountain (the rock is
   * always behind him); in the hall, from the mouth.
   */
  cameraYaw(x: number, z: number): number {
    const s = this.sites;
    if (this.shownInside) return Math.atan2(-s.inX, -s.inZ);
    return Math.atan2(x - s.summit.x, z - s.summit.z);
  }

  /**
   * Inside the hall: planes (in the level's space, facing in) round it, so whatever rules put
   * on the ledges outside is cut off. Null outside.
   */
  clipPlanes(): readonly THREE.Plane[] | null {
    return this.shownInside ? this.hallPlanes : null;
  }

  /** Whether a thing lying at a point is in the part shown now (the hall or the mountain). */
  private shownAt(x: number, z: number): boolean {
    const i = this.sim.world.grid.worldToIndex(x, z);
    return this.sites.interior.includes(i) === this.shownInside;
  }

  /** The summit's crown over the hall, and crags on the summit's rock and the foot. */
  private addCrown(kit: Kit, world: WorldData, s: CaveSites): void {
    const crown = kit.compact('Summit_Crown');
    const top = roofAt(world, s, s.summit.x, s.summit.z);
    crown.position.set(s.summit.x, top, s.summit.z);
    crown.rotation.y = (world.seed % 628) / 100;
    crown.scale.setScalar(1.15);
    crown.traverse((o) => {
      o.castShadow = true;
    });
    this.outside.add(crown);
    const { grid } = world;
    const rng = createRng(world.seed).fork('cave-crags');
    const crags = ['Crag_A', 'Crag_B', 'Crag_C'].map((name) => {
      const asset = kit.instanced(name);
      const mesh = new THREE.InstancedMesh(asset.body, kit.vertexColorMaterial, CRAGS);
      mesh.name = name;
      mesh.count = 0;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.outside.add(mesh);
      return mesh;
    });
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const put = (x: number, y: number, z: number, size: number): void => {
      const mesh = crags[rng.int(0, crags.length - 1)];
      if (!mesh || mesh.count >= CRAGS) return;
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rng.range(0, Math.PI * 2));
      m.compose(v.set(x, y, z), q, sc.setScalar(size));
      mesh.setMatrixAt(mesh.count++, m);
    };
    const inside = new Set(s.interior);
    for (const i of grid.indices((j) => grid.has(j, TileFlag.Blocked) && !inside.has(j))) {
      const [x, z] = xz(world, i);
      const r = Math.hypot(x - s.summit.x, z - s.summit.z);
      const peak = (world.heights?.corners[i * 4] ?? 0) > s.floor + s.ceiling - 0.01;
      // On the summit's rock round the crown, and here and there on the foot below the ledge.
      const chance = peak ? (r > 2.5 ? 0.35 : 0) : Math.hypot(x, z) < 12.6 ? 0.09 : 0;
      if (!rng.chance(chance)) continue;
      const y = peak ? roofAt(world, s, x, z) - 0.25 : -1.1;
      put(x + rng.range(-0.25, 0.25), y, z + rng.range(-0.25, 0.25), rng.range(0.7, 1.3));
    }
    // Crags jutting out of the tall cliffs over the ledge, out of the elf's reach.
    const step = (i: number, dx: number, dz: number): number => {
      const p = grid.pos(i);
      return grid.inGlobe(p.x + dx, p.z + dz) ? grid.idx(p.x + dx, p.z + dz) : -1;
    };
    for (const i of grid.indices((j) => grid.has(j, TileFlag.Walkable) && !inside.has(j))) {
      const floor = heightAt(world, ...xz(world, i));
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const j = step(i, dx, dz);
        if (j < 0 || inside.has(j)) continue;
        const top = grid.has(j, TileFlag.Walkable)
          ? heightAt(world, ...xz(world, j))
          : (world.heights?.corners[j * 4] ?? 0);
        if (top - floor < 2.6 || !rng.chance(0.3)) continue;
        const [x, z] = xz(world, i);
        const y = floor + rng.range(1.5, top - floor - 0.9);
        put(x + dx * 0.62, y - 0.35, z + dz * 0.62, rng.range(0.55, 0.85));
      }
    }
    for (const mesh of crags) mesh.instanceMatrix.needsUpdate = true;
  }

  /** Crystals, stalagmites, the Grinch's bed and trunk round the hall's walls. */
  private addHallProps(kit: Kit, world: WorldData, s: CaveSites): void {
    const { grid } = world;
    const inside = new Set(s.interior);
    const keep = [s.table, s.seat, s.spruce, ...s.strawFloor, s.shards.table, s.shards.spruce];
    const corridor = (p: { x: number; z: number }): boolean =>
      Math.abs((p.x - s.summit.x) * s.inZ - (p.z - s.summit.z) * s.inX) < 0.6 &&
      (p.x - s.summit.x) * s.inX + (p.z - s.summit.z) * s.inZ < 0;
    // Hall tiles along the wall (a rock neighbour), away from the way in and the goals.
    const byWall = s.interior
      .filter((i) => !s.curtain.includes(i))
      .filter((i) => {
        const p = grid.pos(i);
        return [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(([dx = 0, dz = 0]) => !inside.has(grid.idx(p.x + dx, p.z + dz)));
      })
      .map((i) => {
        const [x, z] = xz(world, i);
        return { x, z };
      })
      .filter((p) => !corridor(p) && keep.every((q) => Math.hypot(p.x - q.x, p.z - q.z) > 1.1));
    const rng = createRng(world.seed).fork('cave-hall');
    const spots = rng.shuffle(byWall);
    const facing = (p: { x: number; z: number }): number =>
      Math.atan2(s.summit.x - p.x, s.summit.z - p.z);
    const pushed = (p: { x: number; z: number }, k: number): { x: number; z: number } => {
      const d = Math.hypot(p.x - s.summit.x, p.z - s.summit.z) || 1;
      return { x: p.x + ((p.x - s.summit.x) / d) * k, z: p.z + ((p.z - s.summit.z) / d) * k };
    };
    const named = ['Grinch_Bed', 'Grinch_Trunk', 'Ice_Crystals', 'Stalagmite', 'Ice_Crystals'];
    named.forEach((name, k) => {
      const p = spots[k];
      if (!p || !kit.has(name)) return;
      const at = pushed(p, name === 'Grinch_Bed' ? 0.05 : 0.22);
      const obj = kit.compact(name);
      obj.position.set(at.x, s.floor, at.z);
      obj.rotation.y = facing(p) + (name === 'Grinch_Bed' ? Math.PI / 2 : 0);
      if (name === 'Grinch_Bed') obj.scale.setScalar(0.85);
      this.hall.add(obj);
    });
  }

  dispose(): void {
    for (const off of this.offs.splice(0)) off();
  }

  /** Blackened snow and long clawed green prints from the cave down the path. */
  private addFootprints(world: WorldData, s: CaveSites): void {
    const { grid } = world;
    const inside = new Set(s.interior);
    const marks: THREE.Matrix4[] = [];
    const rng = createRng(world.seed).fork('cave-prints');
    for (let k = 1; k + 1 < s.path.length; k += PRINT_EVERY) {
      const i = s.path[k] as number;
      const next = s.path[k + 1] as number;
      if (inside.has(i) || s.ramps.includes(i) || grid.has(i, TileFlag.Fragile)) continue;
      const [x, z] = xz(world, i);
      const [nx, nz] = xz(world, next);
      // Walking down from the cave: the toes point back along the path.
      const yaw = Math.atan2(x - nx, z - nz);
      const side = marks.length % 2 === 0 ? 1 : -1;
      const px = x + Math.cos(yaw) * 0.14 * side + rng.range(-0.05, 0.05);
      const pz = z - Math.sin(yaw) * 0.14 * side + rng.range(-0.05, 0.05);
      marks.push(
        new THREE.Matrix4().makeRotationY(yaw).setPosition(px, heightAt(world, px, pz), pz),
      );
    }
    const soot = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.2, 9).rotateX(-Math.PI / 2).scale(0.85, 1, 1.25),
      new THREE.MeshBasicMaterial({
        color: 0x1a1d22,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
      Math.max(1, marks.length),
    );
    const prints = new THREE.InstancedMesh(
      footprintGeometry(),
      new THREE.MeshBasicMaterial({ color: PALETTE.grinch }),
      Math.max(1, marks.length),
    );
    const lift = new THREE.Matrix4();
    marks.forEach((mark, k) => {
      soot.setMatrixAt(k, lift.makeTranslation(0, 0.012, 0).multiply(mark));
      prints.setMatrixAt(k, lift.makeTranslation(0, 0.026, 0).multiply(mark));
    });
    soot.count = prints.count = marks.length;
    soot.name = 'Grinch_Soot';
    prints.name = 'Grinch_Prints';
    soot.renderOrder = 1;
    this.outside.add(soot, prints);
  }

  update(dt: number, cheap: boolean, camera?: THREE.Camera, elf?: THREE.Object3D): void {
    this.time += dt;
    const goals = this.sim.goals;
    const st = goals?.runtime('ember')?.state;
    const ember = st?.ember ?? 'fire';
    const lit = ember === 'lit';
    const torches = st?.torches ?? [];
    const fresh = torches.lastIndexOf(true);
    // A new ember glows in the campfire only while no torch keeps one.
    if (this.fireEmber) this.fireEmber.visible = ember !== 'carried' && (fresh < 0 || lit);
    const fire = this.fireGlow?.(this.time, ember !== 'carried') ?? 1;
    this.torchFlames.forEach((f, k) => f?.(this.time, torches[k] === true || lit));
    this.lanternFlame?.(this.time, lit);
    if (this.lanternGlass) this.lanternGlass.emissiveIntensity = lit ? 2.2 : 0.08;

    const carried = this.potFlame?.(this.time, ember === 'carried') ?? 1;
    this.pot.visible = ember === 'carried';
    if (ember === 'carried' && elf) this.inHands(this.pot, elf, 0.62);

    // The curtain melts upwards into its lintel, then is gone.
    if (this.melt >= 0) this.melt += dt;
    const k = lit ? (this.melt < 0 ? 1 : Math.min(1, this.melt / MELT_TIME)) : 0;
    this.curtain.scale.y = Math.max(0.001, 1 - k);
    this.curtain.visible = k < 1;

    this.updateItems(elf);
    this.updateStraws(elf);
    this.updateSlabs();
    this.updateIce();

    // Green eyes in the dark, blinking now and then.
    this.blinkAt -= dt;
    if (this.blinkAt < -0.15) this.blinkAt = 2.5 + ((this.time * 7.3) % 3);
    this.eyes.scale.y = this.blinkAt < 0 ? 0.1 : 1;

    const l = this.lights;
    l.elf.intensity = cheap ? 0 : ember === 'carried' ? 5 * carried : 2.2;
    if (elf) l.elf.position.set(elf.position.x, elf.position.y + 1.1, elf.position.z);
    l.fire.intensity = cheap || ember === 'carried' ? 0 : 3 * fire;
    l.lantern.intensity = cheap || !lit ? 0 : 9;
    // One light for the torches: at the lit one nearest the elf.
    const near = this.nearestTorch(torches, lit);
    l.torch.intensity = cheap || !near ? 0 : 6;
    if (near) l.torch.position.set(near.x, near.y + 0.4, near.z);
    l.hall.intensity = cheap ? 0 : 14 + (this.candleLit() ? 8 : 0);
    l.crystals.intensity = cheap ? 0 : 8;
    if (camera) {
      camera.getWorldPosition(this.cameraAt);
      this.root.worldToLocal(this.cameraAt);
      const p = this.sim.player;
      this.fill.target.position.set(p.x, p.y, p.z);
      this.fill.position.set(this.cameraAt.x, p.y + 6, this.cameraAt.z);
      // Without point lights (the cheap profile) the fill lights the hall instead.
      this.fill.intensity = this.shownInside ? (cheap ? 0.9 : 0.35) : 0.75;
    }
    if (camera && elf) this.fade(camera, elf, dt, cheap);
  }

  /**
   * Going in or out of the hall: dark first, the scenes swap in the dark, then light again. Called
   * at the start of a frame, before anything reads `inside`, so the whole frame agrees on it.
   */
  advance(dt: number): void {
    const { grid } = this.sim.world;
    const here = grid.worldToIndex(this.sim.player.x, this.sim.player.z);
    // Past the curtain is inside; while falling, nothing changes.
    if (!this.sim.fall) {
      this.wantInside = this.sites.interior.includes(here) && !this.sites.curtain.includes(here);
    }
    if (this.swap < 0 && this.wantInside !== this.shownInside) this.swap = 0;
    if (this.swap < 0) return;
    const before = this.swap;
    this.swap += dt;
    if (before < VEIL_TIME / 2 && this.swap >= VEIL_TIME / 2) {
      // However long the frame, the one that swaps the scenes is fully dark.
      this.swap = VEIL_TIME / 2;
      this.shownInside = this.wantInside;
      this.outside.visible = !this.shownInside;
      this.hall.visible = this.shownInside;
    }
    if (this.swap >= VEIL_TIME) this.swap = -1;
  }

  private nearestTorch(torches: readonly boolean[], lit: boolean): THREE.Vector3 | null {
    const p = this.sim.player;
    let best = -1;
    let bestD = Infinity;
    this.sites.torches.forEach((t, k) => {
      if (!torches[k] && !lit) return;
      const d = Math.hypot(t.x - p.x, t.z - p.z);
      if (d >= bestD) return;
      bestD = d;
      best = k;
    });
    const t = this.sites.torches[best];
    if (!t) return null;
    return this.torchAt.set(t.x, heightAt(this.sim.world, t.x, t.z) + TORCH_Y, t.z);
  }

  private candleLit(): boolean {
    return this.sim.goals?.runtime('kucios')?.state.items[1]?.state === 'placed';
  }

  private inHands(obj: THREE.Object3D, elf: THREE.Object3D, y: number): void {
    const yaw = elf.rotation.y;
    obj.rotation.y = yaw;
    obj.position.copy(elf.position);
    obj.position.x += Math.sin(yaw) * 0.27;
    obj.position.z += Math.cos(yaw) * 0.27;
    obj.position.y += y;
  }

  private updateItems(elf?: THREE.Object3D): void {
    const st = this.sim.goals?.runtime('kucios')?.state;
    const world = this.sim.world;
    this.items.forEach((obj, k) => {
      const t = st?.items[k];
      obj.visible = !!t && (t.state === 'carried' || this.shownAt(t.x, t.z));
      if (!t) return;
      obj.scale.setScalar(1.5);
      if (t.state === 'carried' && elf) {
        this.inHands(obj, elf, 0.6);
      } else if (t.state === 'placed') {
        const slot = TABLE_SLOTS[k] ?? [0, 0.75, 0];
        const local = this.slot
          .set(...slot)
          .applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.table.rotation.y);
        obj.position.copy(this.table.position).add(local);
        obj.rotation.y = this.table.rotation.y;
        obj.scale.setScalar(1);
      } else {
        obj.position.set(t.x, heightAt(world, t.x, t.z), t.z);
        obj.rotation.y = k * 1.7;
      }
    });
    this.candleFlame?.(this.time, this.candleLit());
  }

  private updateStraws(elf?: THREE.Object3D): void {
    const st = this.sim.goals?.runtime('ornaments')?.state;
    const world = this.sim.world;
    let hung = 0;
    this.straws.forEach((obj, k) => {
      const t = st?.straws[k];
      obj.visible = !!t && (t.state === 'carried' || this.shownAt(t.x, t.z));
      if (!t) return;
      if (t.state === 'carried' && elf) {
        this.inHands(obj, elf, 0.55);
        obj.scale.setScalar(1.3);
      } else if (t.state === 'placed') {
        const slot = SPRUCE_SLOTS[hung++] ?? [0, 0.8, 0.2];
        const local = this.slot
          .set(...slot)
          .applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.spruce.rotation.y);
        obj.position.copy(this.spruce.position).add(local);
        obj.position.y -= 0.32;
        obj.rotation.y = this.time * 0.8 + k;
        obj.scale.setScalar(1);
      } else {
        obj.position.set(t.x, heightAt(world, t.x, t.z) + 0.05, t.z);
        obj.rotation.y = this.time * 0.5 + k;
        obj.scale.setScalar(1.5);
      }
    });
  }

  /** Fragile ice: whole, cracked under a lingering elf, falling away once broken, then gone. */
  private updateIce(): void {
    const { sim, iceMatrix: m } = this;
    let whole = 0;
    let cracked = 0;
    for (const i of this.fragileTiles) {
      const [x, z] = xz(sim.world, i);
      let y = heightAt(sim.world, x, z);
      if (sim.isHole(i)) {
        const damage = sim.fragile.tiles.get(i);
        if (damage?.stage !== 'broken') continue;
        const age = Math.max(0, sim.clock.tick - damage.since) / 60;
        if (age >= 0.8) continue;
        y -= 12 * age ** 2;
      }
      this.ice.setMatrixAt(whole++, m.makeTranslation(x, y, z));
      if (sim.fragile.stage(i) === 'cracked') {
        this.cracks.setMatrixAt(cracked++, m.makeTranslation(x, y + 0.015, z));
      }
    }
    this.ice.count = whole;
    this.cracks.count = cracked;
    this.ice.instanceMatrix.needsUpdate = true;
    this.cracks.instanceMatrix.needsUpdate = true;
  }

  private updateSlabs(): void {
    const lying = slabsOf(this.sim);
    while (this.slabs.length < lying.length) {
      const obj = (this.slabs[0] as THREE.Object3D).clone();
      this.outside.add(obj);
      this.slabs.push(obj);
    }
    this.slabs.forEach((obj, k) => {
      const s = lying[k];
      obj.visible = !!s;
      if (s) obj.position.set(s.x, heightAt(this.sim.world, s.x, s.z), s.z);
    });
  }

  /** The summit's rock fades while it hides the elf (when the camera is turned away). */
  private fade(camera: THREE.Camera, elf: THREE.Object3D, dt: number, cheap: boolean): void {
    camera.getWorldPosition(this.cameraAt);
    this.head.copy(elf.position);
    this.head.y += 0.65;
    this.root.localToWorld(this.head);
    this.ray.ray.origin.copy(this.cameraAt);
    const direction = this.ray.ray.direction.subVectors(this.head, this.cameraAt);
    this.ray.far = direction.length();
    direction.normalize();
    const mesh = this.peak;
    this.hits.length = 0;
    if (!this.shownInside && !this.sim.fall) {
      mesh.updateWorldMatrix(true, false);
      mesh.raycast(this.ray, this.hits);
    }
    const target = this.hits.length > 0 ? FADED : 1;
    const material = mesh.material;
    const opacity = cheap ? target : THREE.MathUtils.damp(material.opacity, target, 12, dt);
    const faded = opacity < 0.995;
    material.opacity = faded ? opacity : 1;
    if (material.transparent !== faded) {
      material.transparent = faded;
      material.depthWrite = !faded;
      material.needsUpdate = true;
    }
  }
}
