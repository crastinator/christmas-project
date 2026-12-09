import * as THREE from 'three';
import type { BreakState, LetterState, PatternState } from '../goals/types';
import type { Simulation } from '../sim/simulation';
import type { LakeSites, WorldData } from '../world/types';
import { PRESENT_COLORS } from './goalView';
import { isMesh, type Kit } from './kit';
import { PALETTE } from './palette';

/** The letter is modelled 36 cm wide; a bit bigger reads better from the camera. */
const LETTER_SCALE = 1.7;
const PRESENT_IN_BLOCK = 0.55;
const CHIP_COUNT = 10;
const CHIP_LIFE = 0.9;

/**
 * The static part of the lakes level: the lean-to and its campfire, a glossy sheet over each
 * lake and the aurora high in the globe. Returns the flame, which the view flickers.
 */
export function buildLakes(world: WorldData, kit: Kit, root: THREE.Group): THREE.Object3D | null {
  const sites = world.lakes;
  if (!sites) return null;
  const shelter = kit.compact('Shelter');
  shelter.position.set(sites.shelter.x, 0, sites.shelter.z);
  shelter.rotation.y = sites.shelter.rotY;
  root.add(shelter);
  const fire = kit.clone('Campfire');
  fire.position.set(sites.fire.x, 0, sites.fire.z);
  root.add(fire);
  const light = new THREE.PointLight(PALETTE.flame, 6, 5, 1.6);
  light.position.set(sites.fire.x, 0.7, sites.fire.z);
  light.name = 'Campfire_Light';
  root.add(light);
  for (const lake of sites.lakes) root.add(iceSheet(world, lake.tiles, lake));
  root.add(aurora(world.grid.radius));
  return fire.getObjectByName('Campfire_Flame') ?? null;
}

/**
 * A glossy, see-through sheet just over the ice tiles, darker towards the middle of the lake:
 * the terrain under it already has the ice colour, so it stays readable without the sheen.
 */
function iceSheet(world: WorldData, tiles: readonly number[], lake: LakeSites['lakes'][number]) {
  const { grid } = world;
  const r = grid.radius;
  const pos: number[] = [];
  const col: number[] = [];
  const shallow = new THREE.Color(PALETTE.ice);
  const deep = new THREE.Color(PALETTE.iceDeep);
  const c = new THREE.Color();
  const corner = (x: number, z: number): void => {
    const k = Math.min(1, Math.hypot(x - lake.x, z - lake.z) / Math.max(0.5, lake.r));
    c.copy(deep).lerp(shallow, k * k);
    pos.push(x, 0.012, z);
    col.push(c.r, c.g, c.b);
  };
  for (const i of tiles) {
    const t = grid.pos(i);
    const x0 = t.x - r - 0.5;
    const z0 = t.z - r - 0.5;
    for (const [x, z] of [
      [x0, z0],
      [x0, z0 + 1],
      [x0 + 1, z0 + 1],
      [x0, z0],
      [x0 + 1, z0 + 1],
      [x0 + 1, z0],
    ] as const) {
      corner(x, z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.12,
      metalness: 0.35,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    }),
  );
  mesh.name = 'Ice_Sheet';
  mesh.receiveShadow = true;
  return mesh;
}

/** Two curtains of green-violet light under the top of the dome. */
function aurora(radius: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Aurora';
  const colors = [0x5dffb0, 0x8f7bff] as const;
  colors.forEach((color, k) => {
    const seg = 24;
    const pos: number[] = [];
    const alpha: number[] = [];
    const ring = radius * (0.55 + k * 0.15);
    for (let i = 0; i <= seg; i++) {
      const a = -1.1 + (i / seg) * 2.2 + k * 0.8;
      const x = Math.cos(a) * ring;
      const z = Math.sin(a) * ring - radius * 0.2;
      const wave = Math.sin(i * 0.9 + k) * 0.6;
      const base = radius * 0.9 + wave;
      pos.push(x, base, z, x, base + 2.2 + k * 0.4, z);
      const edge = Math.sin((Math.PI * i) / seg);
      alpha.push(edge * 0.3, 0);
    }
    const index: number[] = [];
    for (let i = 0; i < seg; i++) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('alpha', new THREE.Float32BufferAttribute(alpha, 1));
    geo.setIndex(index);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 } },
      vertexShader: `
        attribute float alpha;
        varying float vAlpha;
        varying float vX;
        void main() {
          vAlpha = alpha;
          vX = position.x + position.z;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uTime;
        varying float vAlpha;
        varying float vX;
        void main() {
          float ripple = 0.65 + 0.35 * sin(vX * 0.9 + uTime * 0.7);
          gl_FragColor = vec4(uColor * ripple, vAlpha * ripple);
        }`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    g.add(mesh);
  });
  return g;
}

interface BlockView {
  block: THREE.Group;
  present: THREE.Group;
  cracks: THREE.Object3D[];
  broken: boolean;
}

interface Chip {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

/** Shows the lakes goals: the frozen presents, the star pattern on the ice and the letter. */
export class LakesView {
  readonly root = new THREE.Group();
  private readonly blocks: BlockView[] = [];
  private readonly chips: Chip[] = [];
  private readonly chipGeo = new THREE.TetrahedronGeometry(0.09, 0);
  private readonly chipMat = new THREE.MeshStandardMaterial({
    color: PALETTE.ice,
    roughness: 0.15,
    transparent: true,
    opacity: 0.85,
    flatShading: true,
  });
  private readonly marks: THREE.Mesh[] = [];
  private readonly lines: THREE.Mesh[] = [];
  private readonly ring: THREE.Mesh;
  private readonly letter: THREE.Group | null = null;
  private readonly lineMat = new THREE.MeshBasicMaterial({
    color: PALETTE.shard,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  private readonly aurora: THREE.ShaderMaterial[] = [];
  private readonly flameBaseY: number;
  private time = 0;

  constructor(
    private readonly sim: Simulation,
    kit: Kit,
    private readonly flame: THREE.Object3D | null,
    level: THREE.Object3D,
  ) {
    this.flameBaseY = flame?.scale.y ?? 1;
    level.getObjectByName('Aurora')?.traverse((o) => {
      if (isMesh(o) && o.material instanceof THREE.ShaderMaterial) this.aurora.push(o.material);
    });
    const goals = sim.goals;
    const blocks = goals?.runtime('break');
    if (blocks) {
      for (const b of blocks.state.blocks) {
        const block = kit.clone('Ice_Block');
        block.traverse((o) => {
          if (!isMesh(o)) return;
          const m = o.material as THREE.MeshStandardMaterial;
          if (m.name === 'ice') {
            m.transparent = true;
            m.opacity = 0.55;
            m.roughness = 0.1;
            m.depthWrite = false;
            o.renderOrder = 2;
            o.castShadow = false;
          } else if (m.name === 'iceCrack') {
            o.castShadow = false;
          }
        });
        const cracks = ['Ice_Crack_1', 'Ice_Crack_2']
          .map((n) => block.getObjectByName(n))
          .filter((o): o is THREE.Object3D => o !== undefined);
        for (const c of cracks) c.visible = false;
        const present = kit.clone('Present');
        present.traverse((o) => {
          if (!isMesh(o)) return;
          const m = o.material as THREE.MeshStandardMaterial;
          if (m.name === 'berry') m.color.set(PRESENT_COLORS[b.color]);
        });
        present.scale.setScalar(PRESENT_IN_BLOCK);
        present.position.set(b.x, 0.12, b.z);
        block.position.set(b.x, 0, b.z);
        block.rotation.y = this.blocks.length * 1.7;
        this.root.add(block, present);
        this.blocks.push({ block, present, cracks, broken: false });
      }
    }
    const pattern = goals?.runtime('pattern');
    const markGeo = new THREE.CircleGeometry(0.32, 20).rotateX(-Math.PI / 2);
    if (pattern) {
      for (const p of pattern.state.points) {
        const mark = new THREE.Mesh(
          markGeo,
          new THREE.MeshBasicMaterial({
            color: PALETTE.shard,
            transparent: true,
            opacity: 0.25,
            depthWrite: false,
          }),
        );
        mark.position.set(p.x, 0.03, p.z);
        this.root.add(mark);
        this.marks.push(mark);
      }
    }
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.6, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: PALETTE.warm,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.ring.visible = false;
    this.root.add(this.ring);
    if (goals?.runtime('letter')) {
      this.letter = kit.clone('Letter');
      this.letter.scale.setScalar(LETTER_SCALE);
      this.root.add(this.letter);
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.chipGeo.dispose();
    this.chipMat.dispose();
    this.lineMat.dispose();
  }

  update(dt: number): void {
    this.time += dt;
    for (const m of this.aurora) (m.uniforms['uTime'] as { value: number }).value = this.time;
    if (this.flame) {
      const f = 1 + Math.sin(this.time * 17) * 0.08 + Math.sin(this.time * 7.3) * 0.06;
      this.flame.scale.y = this.flameBaseY * f;
      this.flame.rotation.y = this.time * 1.5;
    }
    const goals = this.sim.goals;
    if (!goals) return;
    for (const e of goals.entries) {
      const st = e.runtime.state;
      const active = e.status === 'active';
      if (st.kind === 'break') this.updateBlocks(st, dt);
      else if (st.kind === 'pattern') this.updateStar(st, active, e.status);
      else if (st.kind === 'letter') this.updateLetter(st, active);
    }
    this.updateChips(dt);
  }

  private updateBlocks(st: BreakState, dt: number): void {
    const follow = 1 - Math.exp(-8 * dt);
    st.blocks.forEach((b, k) => {
      const v = this.blocks[k];
      if (!v) return;
      if (b.broken) {
        if (!v.broken) {
          v.broken = true;
          v.block.visible = false;
          this.burst(v.block.position);
        }
        // The freed present sits on the ice, a little bigger.
        v.present.position.set(b.x, 0, b.z);
        v.present.scale.setScalar(Math.min(0.8, v.present.scale.x + dt));
        return;
      }
      // A shake slides the block: it glides to its new spot instead of jumping.
      v.block.position.x += (b.x - v.block.position.x) * follow;
      v.block.position.z += (b.z - v.block.position.z) * follow;
      v.present.position.set(v.block.position.x, 0.12, v.block.position.z);
      v.present.rotation.y = k * 0.9;
      v.cracks.forEach((c, i) => (c.visible = b.cracks > i));
    });
  }

  private burst(at: THREE.Vector3): void {
    for (let i = 0; i < CHIP_COUNT; i++) {
      const mesh = new THREE.Mesh(this.chipGeo, this.chipMat);
      mesh.position.set(at.x, 0.5, at.z);
      const a = (i / CHIP_COUNT) * Math.PI * 2 + Math.sin(i * 12.9) * 0.4;
      const s = 1.6 + (i % 3) * 0.6;
      this.root.add(mesh);
      this.chips.push({
        mesh,
        vx: Math.cos(a) * s,
        vy: 2.5 + (i % 4) * 0.5,
        vz: Math.sin(a) * s,
        life: 0,
      });
    }
  }

  private updateChips(dt: number): void {
    for (let i = this.chips.length - 1; i >= 0; i--) {
      const c = this.chips[i];
      if (!c) continue;
      c.life += dt;
      c.vy -= 9 * dt;
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.y = Math.max(0.03, c.mesh.position.y + c.vy * dt);
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.x += dt * 8;
      c.mesh.scale.setScalar(Math.max(0, 1 - c.life / CHIP_LIFE));
      if (c.life >= CHIP_LIFE) {
        c.mesh.removeFromParent();
        this.chips.splice(i, 1);
      }
    }
  }

  private updateStar(st: PatternState, active: boolean, status: string): void {
    const drawn = Math.max(0, st.touched - 1);
    while (this.lines.length < drawn) {
      const k = this.lines.length;
      const a = st.points[st.order[k] ?? 0];
      const b = st.points[st.order[k + 1] ?? 0];
      if (!a || !b) break;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const line = new THREE.Mesh(
        new THREE.PlaneGeometry(0.14, len).rotateX(-Math.PI / 2),
        this.lineMat,
      );
      line.position.set((a.x + b.x) / 2, 0.025, (a.z + b.z) / 2);
      line.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      this.root.add(line);
      this.lines.push(line);
    }
    // A shake melted the last line.
    while (this.lines.length > drawn) {
      const line = this.lines.pop();
      line?.geometry.dispose();
      line?.removeFromParent();
    }
    const solved = status === 'solved' || status === 'done';
    this.lineMat.opacity = solved ? 0.75 + Math.sin(this.time * 2) * 0.2 : 0.85;
    const next = active && st.touched < st.order.length ? st.order[st.touched] : undefined;
    this.marks.forEach((m, i) => {
      (m.material as THREE.MeshBasicMaterial).opacity = active || solved ? 0.25 : 0.08;
      m.scale.setScalar(i === next ? 1.2 : 0.8);
    });
    const p = next === undefined ? undefined : st.points[next];
    this.ring.visible = p !== undefined;
    if (p) {
      this.ring.position.set(p.x, 0.035, p.z);
      const pulse = 1 + Math.sin(this.time * 4) * 0.12;
      this.ring.scale.setScalar(pulse);
    }
  }

  private updateLetter(st: LetterState, active: boolean): void {
    const l = this.letter;
    if (!l) return;
    l.visible = !st.caught && active;
    if (!l.visible) return;
    const f = st.flight;
    const k = f ? f.t / f.time : 0;
    // Lifted by the gust, it flutters down again.
    const lift = f ? Math.sin(Math.PI * k) * 0.7 : 0;
    l.position.set(st.x, 0.03 + lift + Math.sin(this.time * 3) * 0.02, st.z);
    l.rotation.set(
      f ? Math.sin(this.time * 11) * 0.5 : Math.sin(this.time * 2.3) * 0.05,
      l.rotation.y + (f ? 0.15 : 0.002),
      f ? Math.cos(this.time * 9) * 0.4 : 0,
    );
  }
}
