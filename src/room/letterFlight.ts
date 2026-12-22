import * as THREE from 'three';
import { createRng, type Rng } from '../core/rng';
import { shotPositions } from '../cutscene/memory';
import { B, FLIGHT, MEMORY_III } from '../cutscene/memoryBridges';
import type { Kit } from '../render/kit';
import { PALETTE } from '../render/palette';
import { ChildLetter, LETTER_LINES } from './childLetter';
import type { MemoryPlace } from './memoryStage';
import { guidingStar, pastStars, type GuidingStar } from './pastLook';
import { pastNight, PastSnow, placed, yellowLand } from './pastScene';

const { smoothstep, lerp } = THREE.MathUtils;

/** The hill with Santa's house at the far end, and the star over it. */
const HOUSE = new THREE.Vector3(3.6, -1.6, -40);
const STAR = new THREE.Vector3(8.5, 11.5, -56);
/** The rocks go down into the fog. */
const FOG_TOP = -5.2;
const FOG_LAYERS = 5;

const FOG_FRAG = /* glsl */ `
  varying vec2 vAt;
  uniform float uTime;
  uniform float uSeed;
  void main() {
    vec2 p = vAt * 0.22 + uSeed;
    float n = sin(p.x * 1.7 + uTime * 0.35 + sin(p.y * 1.3)) * sin(p.y * 1.1 - uTime * 0.2);
    float far = 1.0 - smoothstep(30.0, 62.0, length(vAt - vec2(0.0, -14.0)));
    gl_FragColor = vec4(0.17, 0.115, 0.06, (0.34 + 0.12 * n) * far);
  }
`;
const FOG_VERT = /* glsl */ `
  varying vec2 vAt;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vAt = world.xz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/** Rocks with a flat snowy top: x, height of the top, z, radius. */
const ROCKS = [
  [-3.6, -0.5, -4.5, 1.5],
  [4.2, -1.0, -6.5, 1.7],
  [-3.9, -1.3, -13.0, 1.6],
  [3.9, -0.4, -14.5, 1.5],
  [-5.6, 0.6, -21.0, 1.8],
  [3.4, -1.7, -22.5, 1.6],
  [-1.6, -1.9, -29.0, 1.7],
  [-9.5, 0.9, -11.0, 2.1],
  [9.6, 0.2, -12.0, 2.0],
  [-11.5, -0.2, -26.0, 2.4],
  [10.5, -0.6, -28.0, 2.2],
] as const;
/** Rope bridges between them, by index; the sag in metres. */
const BRIDGES = [
  [0, 1, 0.5],
  [2, 3, 0.6],
  [3, 5, 0.45],
  [4, 2, 0.5],
  [5, 6, 0.4],
  [7, 2, 0.4],
  [3, 8, 0.4],
] as const;

/**
 * Fifty years ago, the letter alone over the ice bridges (globe 3) at night, flying along -z to
 * the star and one lit window. Everything is a function of the cutscene time.
 */
export class LetterFlight implements MemoryPlace {
  readonly scene = pastNight();
  readonly cameras = shotPositions(MEMORY_III, B.past, B.study).map((p) => new THREE.Vector3(...p));
  private readonly letter: THREE.Group;
  private readonly star: GuidingStar;
  private readonly snow: PastSnow;
  private readonly fogTime = { value: 0 };

  constructor(
    kit: Kit,
    /** Standing cameras (reduced motion): the letter drifts on instead of flying off. */
    private readonly still: boolean,
  ) {
    const rng = createRng(0x50).fork('memory-bridges');
    this.scene.add(pastStars(rng));
    this.buildLand(kit, rng);
    this.buildFog();
    this.star = guidingStar(STAR, HOUSE, 6.5, 120);
    this.scene.add(this.star.root);

    const letter = new ChildLetter(kit, true);
    letter.write(LETTER_LINES, true);
    this.letter = letter.root;
    this.scene.add(this.letter);

    this.snow = new PastSnow(rng);
    this.scene.add(this.snow.points);
  }

  update(t: number): void {
    const k = (t - B.past) / (B.study - B.past);
    const flown = k * FLIGHT * (this.still ? 0.06 : 1);
    // The wind drops, the letter sinks towards the fog; a gust throws it up again, higher.
    const sink = smoothstep(t, B.fall, B.gust);
    const lift = smoothstep(t, B.gust, B.gust + 1.1);
    const away = smoothstep(t, B.gust + 0.9, B.study + 0.4);
    const calm = 1 - sink * (1 - lift);
    const p = this.letter.position;
    p.x = 0.05 + Math.sin(t * 1.3) * 0.16 * calm + lift * 0.3 + away * 0.55;
    p.y =
      0.95 +
      Math.sin(t * 2.1) * 0.08 * calm -
      sink * (this.still ? 0.2 : 0.56) +
      lift * 0.86 +
      away * 0.25;
    p.z = -flown - lift * 0.7 - away * 5;
    // Its written side to us, rocking on the wind; falling, it swings like a leaf.
    const swing = Math.sin(t * 5.2) * sink * (1 - lift);
    const roll = lift * (1 - away) * Math.sin((t - B.gust) * 5);
    this.letter.rotation.set(
      1.0 + Math.sin(t * 2.4) * 0.22 * calm - sink * (1 - lift) * 0.35,
      Math.sin(t * 0.9) * 0.2,
      Math.sin(t * 1.7) * 0.28 * calm + swing * 0.75 + roll * 0.6,
    );
    this.star.shimmer(t);
    this.fogTime.value = t;

    // The gust that throws the letter up blows the snow past it.
    this.snow.update(t, 3 * lift, this.still ? 0 : flown);
  }

  private buildLand(kit: Kit, rng: Rng): void {
    const land = new THREE.Group();
    const put = (name: string, x: number, y: number, z: number, scale = 1, turn = 0) => {
      const o = placed(kit, name, x, y, z, scale, turn);
      land.add(o);
      return o;
    };
    for (const [x, top, z, r] of ROCKS) {
      land.add(...rock(rng, x, top, z, r));
      const a = rng.range(0, Math.PI * 2);
      const name = rng.next() < 0.5 ? 'Ice_Spire' : 'Cliff_Rock';
      put(name, x + Math.cos(a) * r * 0.45, top, z + Math.sin(a) * r * 0.45, 0.9, a);
    }
    for (const [from, to, sag] of BRIDGES) {
      const [ax, ay, az, ar] = ROCKS[from];
      const [bx, by, bz, br] = ROCKS[to];
      const dir = new THREE.Vector3(bx - ax, 0, bz - az).normalize();
      const a = new THREE.Vector3(ax, ay, az).addScaledVector(dir, ar * 0.8);
      const b = new THREE.Vector3(bx, by, bz).addScaledVector(dir, -br * 0.8);
      const turn = Math.atan2(dir.x, dir.z);
      const tiles = Math.max(2, Math.round(a.distanceTo(b)));
      const at = (k: number): THREE.Vector3 => {
        const p = new THREE.Vector3().lerpVectors(a, b, k);
        p.y += 0.12 - Math.sin(k * Math.PI) * sag;
        return p;
      };
      for (let i = 0; i < tiles; i++) {
        const p = at(i / tiles);
        const q = at((i + 1) / tiles);
        const deck = put('Bridge_Plank', 0, 0, 0);
        deck.position.lerpVectors(p, q, 0.5);
        deck.rotation.set(-Math.atan2(q.y - p.y, Math.hypot(q.x - p.x, q.z - p.z)), turn, 0, 'YXZ');
        deck.scale.z = p.distanceTo(q);
      }
      for (const end of [at(0), at(1)]) {
        for (const side of [-0.52, 0.52]) {
          put(
            'Bridge_Post',
            end.x + Math.cos(turn) * side,
            end.y - 0.15,
            end.z - Math.sin(turn) * side,
          );
        }
      }
    }
    // A bridge that has already fallen hangs from its rock.
    put('Bridge_Broken', ROCKS[4][0] + 1.75, ROCKS[4][1] + 0.12, ROCKS[4][2] + 0.3, 1, Math.PI / 2);

    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(11, 9, 11),
      new THREE.MeshStandardMaterial({ color: PALETTE.snowAlt, flatShading: true }),
    );
    // Its top cut flat by the house's yard.
    hill.position.set(HOUSE.x, HOUSE.y - 4.1, HOUSE.z);
    const yard = new THREE.Mesh(
      new THREE.CylinderGeometry(4.6, 5.6, 1.4, 11),
      new THREE.MeshStandardMaterial({ color: PALETTE.snowAlt, flatShading: true }),
    );
    yard.position.set(HOUSE.x, HOUSE.y - 0.7, HOUSE.z);
    land.add(hill, yard);
    put('House_A', HOUSE.x, HOUSE.y - 0.05, HOUSE.z + 0.6, 1.5, -0.25);
    for (const [dx, dz, name, s] of [
      [-3.2, -0.4, 'Fir_B', 1.1],
      [-2.4, -2.2, 'Fir_A', 1.2],
      [2.7, -1.4, 'Fir_B', 1.3],
      [3.5, 0.7, 'Fir_A', 0.9],
      [0.6, -2.8, 'Fir_A', 1.2],
    ] as const) {
      put(name, HOUSE.x + dx, HOUSE.y - 0.15, HOUSE.z + dz, s, dx);
    }
    yellowLand(kit, land);
    this.scene.add(land);
  }

  private buildFog(): void {
    for (let i = 0; i < FOG_LAYERS; i++) {
      const layer = new THREE.Mesh(
        new THREE.PlaneGeometry(130, 90),
        new THREE.ShaderMaterial({
          vertexShader: FOG_VERT,
          fragmentShader: FOG_FRAG,
          uniforms: { uTime: this.fogTime, uSeed: { value: i * 2.3 } },
          transparent: true,
          depthWrite: false,
        }),
      );
      layer.rotation.x = -Math.PI / 2;
      layer.position.set(0, lerp(FOG_TOP - 2.6, FOG_TOP, i / (FOG_LAYERS - 1)), -34);
      layer.renderOrder = i;
      this.scene.add(layer);
    }
  }
}

/** A pillar of cold rock down into the fog, flat snow on its top. */
export function rock(rng: Rng, x: number, top: number, z: number, r: number): THREE.Mesh[] {
  const sides = 9;
  const height = 11;
  const body = new THREE.CylinderGeometry(r, r * 0.72, height, sides, 4);
  const pos = body.getAttribute('position');
  // The seam's two edges and the caps share corners, so each corner moves the same way.
  const push = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (Math.abs(y) > height / 2 - 0.01) continue;
    // Not toFixed: one edge of the seam is at x = 0 and the other at -2e-16, "0.000" and "-0.000".
    const key = [pos.getX(i), y, pos.getZ(i)].map((v) => Math.round(v * 1000)).join('/');
    const k = push.get(key) ?? rng.range(0.82, 1.16);
    push.set(key, k);
    pos.setX(i, pos.getX(i) * k);
    pos.setZ(i, pos.getZ(i) * k);
  }
  const stone = new THREE.Mesh(
    body,
    new THREE.MeshStandardMaterial({ color: PALETTE.rockCold, flatShading: true, roughness: 0.9 }),
  );
  stone.position.set(x, top - 0.12 - height / 2, z);
  const snow = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.93, r * 1.05, 0.24, sides),
    new THREE.MeshStandardMaterial({ color: PALETTE.snow, flatShading: true, roughness: 0.9 }),
  );
  snow.position.set(x, top - 0.12, z);
  stone.rotation.y = snow.rotation.y = rng.range(0, 1);
  return [stone, snow];
}
