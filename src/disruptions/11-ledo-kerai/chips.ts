import * as THREE from 'three';
import { hashNoise } from '../../render/noise';

/** Seconds splinters lie in the snow after the last of a burst has landed. */
const LIE = 0.15;
/** Fastest a splinter is thrown up, m/s. */
const UP = 2.6;
/** How much lower than under its middle a burst may find the snow. */
const SLOPE = 0.5;
const GRAVITY = 9;
const MAX_CHIPS = 160;

interface Burst {
  x: number;
  y: number;
  z: number;
  /** Chips start anywhere in a cone this high and this wide at its foot (a tree), or at a point. */
  height: number;
  radius: number;
  count: number;
  /** Seconds of sim time. */
  start: number;
  seed: number;
  /** Seconds until all have landed and melted. */
  life: number;
}

/** Splinters of ice thrown out and falling into the snow; one draw call, no randomness. */
export class IceChips {
  readonly mesh: THREE.InstancedMesh;
  private bursts: Burst[] = [];
  private seed = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    private readonly floorAt: (x: number, z: number) => number,
  ) {
    this.mesh = new THREE.InstancedMesh(geometry, material, MAX_CHIPS);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  burst(b: Omit<Burst, 'seed' | 'life'>): void {
    const drop = b.height + Math.max(0, b.y - this.floorAt(b.x, b.z)) + SLOPE;
    const life = (UP + Math.sqrt(UP * UP + 2 * GRAVITY * drop)) / GRAVITY + LIE;
    this.bursts.push({ ...b, life, seed: (this.seed += 101) });
  }

  begin(now: number): void {
    this.mesh.count = 0;
    this.bursts = this.bursts.filter((b) => now - b.start < b.life);
    for (const b of this.bursts) {
      const age = Math.max(0, now - b.start);
      for (let i = 0; i < b.count; i++) {
        const n = (k: number): number => hashNoise(b.seed + i * 7 + k);
        const a = n(0) * Math.PI * 2;
        const up = n(1);
        const out = b.radius * (1 - up) + (0.7 + n(2) * 1.6) * age;
        const y = b.y + b.height * up + (0.6 + n(3) * (UP - 0.6)) * age - (GRAVITY / 2) * age * age;
        this.p.set(b.x + Math.cos(a) * out, y, b.z + Math.sin(a) * out);
        const floor = this.floorAt(this.p.x, this.p.z) + 0.03;
        const spin = y > floor ? age * 9 : 0;
        this.p.y = Math.max(floor, y);
        this.add(
          this.p,
          (0.35 + n(4) * 0.65) * (1 - (age / b.life) ** 3),
          a + spin,
          n(5) * 6 + spin,
        );
      }
    }
  }

  add(at: THREE.Vector3, size: number, yaw: number, roll = 0): void {
    if (this.mesh.count >= MAX_CHIPS) return;
    this.q.setFromEuler(this.e.set(roll, yaw, 0));
    this.s.setScalar(size);
    this.mesh.setMatrixAt(this.mesh.count++, this.m.compose(at, this.q, this.s));
  }

  end(): void {
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
