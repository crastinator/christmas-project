import * as THREE from 'three';
import { createRng, hash32 } from '../core/rng';
import { bowlFloor, bowlRadius, globeShape, type GlobeShape } from '../globe/gameGlobe';
import type { Simulation } from '../sim/simulation';
import { TileFlag } from '../world/grid';
import { heightAt } from '../world/height';
import type { BridgeSites, WorldData } from '../world/types';
import { hingeAtBase, type Kit } from './kit';
import { PALETTE } from './palette';

const SIDES = [
  { dx: -1, dz: 0, a: 2, b: 0, opposite: [3, 1] },
  { dx: 1, dz: 0, a: 1, b: 3, opposite: [0, 2] },
  { dx: 0, dz: -1, a: 0, b: 1, opposite: [2, 3] },
  { dx: 0, dz: 1, a: 3, b: 2, opposite: [1, 0] },
] as const;

export interface TerrainOptions {
  tiles: readonly number[];
  rim?: boolean;
  /** Ground the sides stop at instead of dropping to the abyss (default: walkable tiles). */
  solid?: (idx: number) => boolean;
  /** Colours of the tops and the cliffs (default: the bridges' snow and cold rock). */
  colors?: (idx: number, top: THREE.Color) => void;
  rock?: readonly [number, number, number];
}

/**
 * Each pillar is one mesh: flat snow above, fractured ice and rock tapering into the mist. The
 * cave globe builds its terraces with it too (its own colours and ground).
 */
export function terrain(
  world: WorldData,
  { tiles, rim = false, solid, colors, rock: rockColors }: TerrainOptions,
) {
  const { grid, heights } = world;
  if (!heights) throw new Error('Cliffs need walkable heights');
  const pos: number[] = [];
  const col: number[] = [];
  const top = new THREE.Color();
  const rock = new THREE.Color();
  const dark = new THREE.Color(PALETTE.abyss);
  const shape = globeShape(grid.radius);
  // The rock goes down into the abyss until it meets the glass bowl of the globe.
  const toe = (v: readonly [number, number, number]): number =>
    Math.min(v[1], Math.max(-heights.abyss, bowlFloor(shape, v[0], v[2])));
  const corner = (i: number, k: number): number => heights.corners[i * 4 + k] ?? 0;
  type Vertex = readonly [number, number, number];
  const put = (v: Vertex, c: THREE.Color): void => {
    pos.push(...v);
    col.push(c.r, c.g, c.b);
  };
  for (const i of tiles) {
    const t = grid.pos(i);
    const c = grid.tileCenter(t.x, t.z);
    const q: Vertex[] = Array.from({ length: 4 }, (_, k): Vertex => {
      const x = c.x + (k & 1 ? 0.5 : -0.5);
      const z = c.z + (k & 2 ? 0.5 : -0.5);
      // A distant rampart of jagged ice climbs towards the glass; the elf never reaches it.
      const y = rim ? Math.min(1.3, (Math.hypot(x, z) - 13.6) * 1.65) : corner(i, k);
      return [x, y, z];
    });
    const noise = hash32(world.seed, i);
    top.set(rim ? PALETTE.iceDeep : noise % 3 === 0 ? PALETTE.snowAlt : PALETTE.snow);
    if (!rim && heights.corners[i * 4] !== heights.corners[i * 4 + 3]) top.set(PALETTE.iceBridge);
    if (!rim) colors?.(i, top);
    for (const k of [0, 2, 3, 0, 3, 1]) put(q[k] as Vertex, top);
    for (const s of SIDES) {
      const x = t.x + s.dx;
      const z = t.z + s.dz;
      const j = grid.inGlobe(x, z) ? grid.idx(x, z) : -1;
      const a = q[s.a] as Vertex;
      const b = q[s.b] as Vertex;
      const neighbour = rim
        ? grid.has(j, TileFlag.Blocked)
        : solid
          ? j >= 0 && solid(j)
          : grid.has(j, TileFlag.Walkable);
      const sameRock = neighbour && (heights.rails[j] ?? 0) === 0;
      if (rim && sameRock) continue;
      const loA = sameRock ? Math.min(a[1], corner(j, s.opposite[0])) : toe(a);
      const loB = sameRock ? Math.min(b[1], corner(j, s.opposite[1])) : toe(b);
      if (loA === a[1] && loB === b[1]) continue;
      const mid = (v: Vertex, low: number): Vertex => [v[0], low + (v[1] - low) * 0.45, v[2]];
      const am = mid(a, loA);
      const bm = mid(b, loB);
      const al: Vertex = [a[0], loA, a[2]];
      const bl: Vertex = [b[0], loB, b[2]];
      const [lit, accent, deep] = rockColors ?? [
        PALETTE.rockColdLight,
        PALETTE.rockViolet,
        PALETTE.rockCold,
      ];
      rock.set(noise % 4 === 0 ? accent : lit);
      for (const v of [a, b, am, b, bm, am]) put(v, rock);
      rock.set(deep).lerp(dark, 0.35);
      for (const v of [am, bm, al, bm, bl, al]) put(v, v === al || v === bl ? dark : rock);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.computeBoundingBox();
  const mesh = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

const LETTER_SCALE = 2.2;
/** Seconds the taken letter flies up into the elf. */
const LETTER_PICKUP_TIME = 0.6;

const DECKS = ['Bridge_Plank', 'Bridge_Ice', 'Bridge_Ice_Crack', 'Bridge_Broken'] as const;
type Deck = (typeof DECKS)[number];

function flame(model: THREE.Group, name: string, phase: number) {
  const node = model.getObjectByName(name);
  if (!node) return;
  const base = hingeAtBase(node);
  return (time: number, lit = true): number => {
    base.visible = lit;
    if (!lit) return 1;
    const t = time + phase;
    const flicker = 1 + 0.12 * Math.sin(t * 11) + 0.07 * Math.sin(t * 19);
    base.scale.set(1 + 0.08 * Math.sin(t * 7), flicker, 1 + 0.06 * Math.cos(t * 9));
    base.rotation.set(0.12 * Math.sin(t * 6), t * 1.3, 0.1 * Math.cos(t * 8));
    return flicker;
  };
}

type Flame = ReturnType<typeof flame>;

export class BridgesView {
  readonly root = new THREE.Group();
  private readonly pillars: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  private readonly sites: BridgeSites;
  private readonly decks = new Map<Deck, THREE.InstancedMesh>();
  private readonly planks: THREE.Group[];
  private readonly fire: Flame;
  private readonly warmth: THREE.PointLight;
  private readonly fires: Flame[];
  private readonly beams: THREE.Mesh[];
  private readonly letter: THREE.Group;
  private readonly mist: THREE.Mesh;
  private readonly wisps: THREE.Points;
  private readonly matrix = new THREE.Matrix4();
  private readonly cameraAt = new THREE.Vector3();
  private readonly head = new THREE.Vector3();
  private readonly ray = new THREE.Raycaster();
  private readonly intersections: THREE.Intersection[] = [];
  private time = 0;
  /** View time the letter was taken (-1: still on its pillar). */
  private letterTakenAt = -1;
  private readonly letterFrom = new THREE.Vector3();
  private readonly letterTo = new THREE.Vector3();

  constructor(
    private readonly sim: Simulation,
    kit: Kit,
  ) {
    const { world } = sim;
    if (!world.bridges || !world.heights) throw new Error('Missing bridges layout');
    const { grid } = world;
    this.sites = world.bridges;
    this.root.name = 'Bridges';
    for (const p of this.sites.pillars) {
      const tiles: number[] = [];
      for (let z = p.z0; z <= p.z1; z++) {
        for (let x = p.x0; x <= p.x1; x++) tiles.push(grid.idx(x, z));
      }
      const mesh = terrain(world, { tiles });
      mesh.name = 'Ice_Cliff';
      this.pillars.push(mesh);
      this.root.add(mesh);
    }
    this.root.add(
      terrain(world, { tiles: grid.indices((i) => grid.has(i, TileFlag.Blocked)), rim: true }),
    );

    // The abyss floor is the bottom of the ball: never below the pedestal collar or wider
    // than the glass at its depth.
    const shape = globeShape(grid.radius);
    const floorY = Math.max(-world.heights.abyss, bowlFloor(shape, 0, 0));
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(Math.min(grid.radius - 1, bowlRadius(shape, floorY)), 48).rotateX(
        -Math.PI / 2,
      ),
      new THREE.MeshBasicMaterial({ color: PALETTE.abyss }),
    );
    floor.name = 'Abyss';
    floor.position.y = floorY;
    this.root.add(floor);
    const mistY = floorY + 2.5;
    this.mist = abyssMist(Math.min(grid.radius - 1.8, bowlRadius(shape, mistY)));
    this.mist.position.y = mistY;
    this.root.add(this.mist);
    this.wisps = abyssSnow(world.seed, grid.radius - 2, floorY, shape);
    this.root.add(this.wisps);

    const fire = kit.compact('Campfire', ['Campfire_Flame']);
    const camp = this.sites.fire;
    fire.position.set(camp.x, 0, camp.z);
    this.fire = flame(fire, 'Campfire_Flame', 0);
    this.root.add(fire);
    this.warmth = new THREE.PointLight(PALETTE.warm, 7, 5);
    this.warmth.position.set(camp.x, 0.8, camp.z);
    this.root.add(this.warmth);
    const decor = new Map<string, THREE.Matrix4[]>();
    const place = (name: string, x: number, y: number, z: number, yaw: number, scale = 1): void => {
      const list = decor.get(name) ?? [];
      const matrix = new THREE.Matrix4().makeRotationY(yaw);
      matrix.scale(new THREE.Vector3().setScalar(scale)).setPosition(x, y, z);
      list.push(matrix);
      decor.set(name, list);
    };
    for (const p of world.props) {
      if (p.kind === 'logs') place('Logs', p.x, 0, p.z, p.rotY, p.scale);
    }
    const rng = createRng(world.seed).fork('cliff-decoration');
    for (const p of this.sites.pillars) {
      place(
        rng.chance(0.5) ? 'Ice_Spire' : 'Cliff_Rock',
        p.x0 - grid.radius - 0.32,
        p.level - 1.2,
        p.z0 - grid.radius - 0.27,
        rng.range(0, Math.PI * 2),
        rng.range(1.25, 2),
      );
    }
    const limit = this.sites.bridges.reduce((n, b) => n + b.tiles.length, 2);
    for (const name of DECKS) {
      const m = new THREE.InstancedMesh(kit.instanced(name).body, kit.vertexColorMaterial, limit);
      m.name = name;
      m.frustumCulled = false;
      this.decks.set(name, m);
      this.root.add(m);
    }
    for (const b of this.sites.bridges) {
      const angle = Math.atan2(b.dirX, b.dirZ);
      for (const i of [b.tiles[0], b.tiles.at(-1)]) {
        if (i === undefined) continue;
        const t = grid.pos(i);
        const c = grid.tileCenter(t.x, t.z);
        const end = i === b.tiles[0] ? -0.49 : 0.49;
        for (const side of [-0.46, 0.46]) {
          place(
            'Bridge_Post',
            c.x + b.dirX * end + b.dirZ * side,
            b.level,
            c.z + b.dirZ * end - b.dirX * side,
            angle,
          );
        }
      }
    }
    for (const [name, list] of decor) {
      const mesh = new THREE.InstancedMesh(
        kit.instanced(name).body,
        kit.vertexColorMaterial,
        list.length,
      );
      mesh.name = name;
      list.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
      });
      mesh.computeBoundingSphere();
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }
    this.planks = this.sites.planks.map(() => kit.compact('Plank'));
    this.root.add(...this.planks);
    this.fires = this.sites.beacons.map((b, k) => {
      const obj = kit.compact('Beacon', ['Beacon_Fire']);
      obj.position.set(b.x, heightAt(world, b.x, b.z), b.z);
      const glow = flame(obj, 'Beacon_Fire', (k + 1) * 1.7);
      glow?.(0, false);
      this.root.add(obj);
      return glow;
    });
    const meetY = Math.max(...this.sites.beacons.map((b) => heightAt(world, b.x, b.z))) + 3.5;
    const beamMat = new THREE.MeshBasicMaterial({
      color: PALETTE.warm,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.beams = this.sites.beacons.map((b) => {
      const a = new THREE.Vector3(b.x, heightAt(world, b.x, b.z) + 1.15, b.z);
      const to = new THREE.Vector3(this.sites.beamShard.x, meetY, this.sites.beamShard.z);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.3, a.distanceTo(to), 8),
        beamMat,
      );
      beam.position.copy(a).lerp(to, 0.5);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(a).normalize());
      beam.name = 'Signal_Beam';
      this.root.add(beam);
      return beam;
    });
    this.letter = kit.compact('Letter');
    this.letter.scale.setScalar(LETTER_SCALE);
    this.root.add(this.letter);
    this.update(0, false);
  }

  private updateDeck(): void {
    const { grid } = this.sim.world;
    for (const m of this.decks.values()) m.count = 0;
    const put = (name: Deck, i: number, y: number, angle: number, inset = 0): void => {
      const m = this.decks.get(name);
      if (!m) return;
      const t = grid.pos(i);
      const c = grid.tileCenter(t.x, t.z);
      this.matrix.makeRotationY(angle);
      this.matrix.setPosition(c.x + Math.sin(angle) * inset, y, c.z + Math.cos(angle) * inset);
      m.setMatrixAt(m.count++, this.matrix);
    };
    this.sites.bridges.forEach((b, n) => {
      const angle = Math.atan2(b.dirX, b.dirZ);
      b.tiles.forEach((i, k) => {
        // Only fragile ice is blue: the mended gaps are the camp's wooden planks, safe like the rest.
        const icy = b.fragile;
        const damage = this.sim.fragile.tiles.get(i);
        if (this.sim.isHole(i)) {
          if (damage?.stage === 'broken') {
            const age = Math.max(0, this.sim.clock.tick - damage.since) / 60;
            if (age < 0.8)
              put(
                icy ? 'Bridge_Ice' : 'Bridge_Plank',
                i,
                b.level - 12 * age ** 2,
                angle + age * 0.8,
              );
          }
          return;
        }
        const next = b.tiles[k + 1];
        const torn = n === 0 && next !== undefined && this.sim.isHole(next);
        put(torn ? 'Bridge_Broken' : icy ? 'Bridge_Ice' : 'Bridge_Plank', i, b.level, angle);
        if (this.sim.fragile.stage(i) === 'cracked')
          put('Bridge_Ice_Crack', i, b.level + 0.015, angle);
      });
      if (n !== 0 || !this.sites.gaps.some((i) => this.sim.isHole(i))) return;
      const end = b.tiles.at(-1);
      // Pushed back onto the far cliff: lifted off its snow, or the deck (and the splinter 1 cm
      // under the deck's top) z-fights with it.
      if (end !== undefined) put('Bridge_Broken', end, b.level + 0.02, angle + Math.PI, -0.64);
    });
    for (const m of this.decks.values()) m.instanceMatrix.needsUpdate = true;
  }

  update(dt: number, cheap: boolean, camera?: THREE.Camera, elf?: THREE.Object3D): void {
    this.time += dt;
    this.updateDeck();
    this.wisps.visible = !cheap;
    this.wisps.position.y = -((this.time * 0.3) % SNOW_SINK);
    this.warmth.intensity = 7 * (this.fire?.(this.time) ?? 1);
    const repair = this.sim.goals?.runtime('repair')?.state;
    this.planks.forEach((obj, k) => {
      const p = repair?.planks[k];
      obj.visible = p !== undefined && p.state !== 'laid';
      if (!p) return;
      obj.rotation.y = k * 1.2;
      obj.position.set(p.x, 0.05, p.z);
      if (p.state === 'carried' && elf) {
        const yaw = elf.rotation.y;
        obj.rotation.y = yaw;
        obj.position.copy(elf.position);
        obj.position.x += Math.sin(yaw) * 0.27;
        obj.position.z += Math.cos(yaw) * 0.27;
        obj.position.y += 0.68;
      }
    });
    const beacons = this.sim.goals?.runtime('beacons')?.state.beacons;
    const allLit = beacons?.every((b) => b.lit) ?? false;
    this.fires.forEach((fire, k) => {
      fire?.(this.time, beacons?.[k]?.lit ?? false);
      const beam = this.beams[k];
      if (beam) beam.visible = allLit;
    });
    const letter = this.sim.goals?.runtime('farLetter')?.state;
    this.letter.visible = !!letter && !letter.taken && this.sim.goals.isActive('letter');
    if (letter?.taken) {
      this.takeLetter(dt, elf);
    } else if (letter) {
      this.letterTakenAt = -1;
      this.letter.scale.setScalar(LETTER_SCALE);
      const f = letter.flight;
      const world = this.sim.world;
      let y = heightAt(world, letter.x, letter.z);
      if (f) {
        const k = Math.min(1, f.t / f.time);
        const a = heightAt(world, f.fromX, f.fromZ);
        const b = heightAt(world, f.toX, f.toZ);
        y = a + (b - a) * k + Math.sin(Math.PI * k) * 2.5;
      }
      this.letter.position.set(letter.x, y + 0.1, letter.z);
      this.letter.rotation.y += dt * (f ? 5 : 0.6);
    }
    if (camera && elf) this.fade(camera, elf, dt, cheap);
  }

  /** The taken letter hops up into the elf's hands, spinning and folding away. */
  private takeLetter(dt: number, elf?: THREE.Object3D): void {
    if (this.letterTakenAt < 0) {
      // Taken during this frame: it has been on its way for this frame's time already.
      this.letterTakenAt = this.time - dt;
      this.letterFrom.copy(this.letter.position);
    }
    const k = (this.time - this.letterTakenAt) / LETTER_PICKUP_TIME;
    this.letter.visible = k < 1;
    if (k >= 1) return;
    const to = this.letterTo.copy(elf?.position ?? this.letterFrom);
    to.y += 0.8;
    const ease = 1 - (1 - k) ** 3;
    this.letter.position.lerpVectors(this.letterFrom, to, ease);
    this.letter.position.y += Math.sin(Math.PI * k) * 0.7;
    this.letter.rotation.y += dt * 16;
    this.letter.rotation.z = k * Math.PI;
    this.letter.scale.setScalar(LETTER_SCALE * (1 + 0.4 * Math.sin(Math.PI * k)) * (1 - k * k));
  }

  private fade(camera: THREE.Camera, elf: THREE.Object3D, dt: number, cheap: boolean): void {
    camera.getWorldPosition(this.cameraAt);
    this.head.copy(elf.position);
    this.head.y += 0.65;
    this.root.localToWorld(this.head);
    this.ray.ray.origin.copy(this.cameraAt);
    const direction = this.ray.ray.direction.subVectors(this.head, this.cameraAt);
    this.ray.far = direction.length();
    direction.normalize();
    this.root.worldToLocal(this.head);
    for (const p of this.pillars) {
      this.intersections.length = 0;
      if (!this.sim.fall && !p.geometry.boundingBox?.containsPoint(this.head)) {
        p.updateWorldMatrix(false, false);
        p.raycast(this.ray, this.intersections);
      }
      const target = this.intersections.length > 0 ? 0.27 : 1;
      const material = p.material;
      const opacity = cheap ? target : THREE.MathUtils.damp(material.opacity, target, 14, dt);
      // Alpha hashing reads like static on snow and cliff walls. Blend only the occluders.
      const faded = opacity < 0.995;
      material.opacity = faded ? opacity : 1;
      if (material.transparent !== faded) {
        material.transparent = faded;
        material.depthWrite = !faded;
        material.needsUpdate = true;
      }
    }
  }
}

function abyssMist(radius: number): THREE.Mesh {
  const g = new THREE.CircleGeometry(radius, 36).rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(PALETTE.mist) } },
    vertexShader: `varying vec2 v;
      void main() { v = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec2 v; uniform vec3 tint;
      void main() {
        float ribbons = sin(27.0 * v.y + 2.0 * sin(15.0 * v.x));
        float a = (0.32 + 0.13 * ribbons) * (1.0 - smoothstep(0.30, 0.5, length(v)));
        gl_FragColor = vec4(tint, a);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mist = new THREE.Mesh(g, m);
  mist.name = 'Abyss_Mist';
  return mist;
}

/** How far the abyss snow sinks before it wraps back up. */
const SNOW_SINK = 1.7;

function abyssSnow(seed: number, radius: number, bottom: number, shape: GlobeShape): THREE.Points {
  const rng = createRng(seed).fork('abyss-snow');
  const positions: number[] = [];
  for (let i = 0; i < 160; i++) {
    const a = rng.range(0, Math.PI * 2);
    const y = rng.range(bottom + 2, 1);
    // The glass narrows towards the bottom of the ball: each flake must fit at the lowest point
    // `update` sinks it to.
    const r = Math.sqrt(rng.next()) * Math.min(radius, bowlRadius(shape, y - SNOW_SINK));
    positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return new THREE.Points(
    g,
    new THREE.PointsMaterial({
      size: 0.06,
      color: PALETTE.iceBridge,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
  );
}
