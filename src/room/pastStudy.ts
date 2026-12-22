import * as THREE from 'three';
import { createRng } from '../core/rng';
import { shotPositions } from '../cutscene/memory';
import { B, MEMORY_III } from '../cutscene/memoryBridges';
import { glowSprite } from '../render/glow';
import { isMesh, type Kit } from '../render/kit';
import { PALETTE } from '../render/palette';
import { ChildLetter, LETTER_LINES } from './childLetter';
import { DeskDrawer } from './deskDrawer';
import { letterCorner } from './letterCorner';
import type { MemoryPlace } from './memoryStage';
import { NIGHT, pastSky, pastStars, yellow } from './pastLook';
import { SantaFigure } from './santaFigure';
import { mapRoute, santaMap } from './santaMap';

const { smoothstep, lerp } = THREE.MathUtils;

const MAP = new THREE.Vector3(1.68, 0.793, -0.94);
const CANDLE = new THREE.Vector3(2.15, 1.08, -0.8);
const LETTER_SCALE = 0.62;

/** Santa bent over the desk, and a step back at the drawer. */
const AT_DESK = new THREE.Vector3(2.0, -0.04, -0.17);
export const AT_DRAWER = new THREE.Vector3(2.22, 0, 0.02);

/** The letter's way: a place, how it lies (x, y, z turns), and when it is there. */
interface LetterMark {
  at: number;
  place: readonly [number, number, number];
  turn: readonly [number, number, number];
}
const LETTER: readonly LetterMark[] = [
  { at: B.study, place: [0.72, 1.85, -2.05], turn: [0.9, -0.6, 0.5] },
  { at: B.study + 0.6, place: [1.05, 1.45, -1.5], turn: [0.5, -0.2, -0.45] },
  { at: B.study + 1.1, place: [1.5, 1.1, -1.05], turn: [0.35, 0.1, 0.3] },
  { at: B.land, place: [1.6, 0.812, -0.86], turn: [0, 0.22, 0] },
  { at: B.take, place: [1.6, 0.812, -0.86], turn: [0, 0.22, 0] },
  { at: B.read, place: [1.76, 1.2, -0.68], turn: [0.95, 0.3, 0] },
  { at: B.lower, place: [1.76, 1.18, -0.68], turn: [0.95, 0.3, 0] },
  { at: B.lower + 0.9, place: [2.04, 0.9, -0.5], turn: [0.2, -0.1, 0] },
  { at: B.leave, place: [2.04, 0.9, -0.5], turn: [0.2, -0.1, 0] },
  { at: B.drop, place: [1.78, 0.88, -0.4], turn: [0.35, -0.1, 0] },
];
/** How it leans in the drawer, a corner over the front; from the middle of the drawer's floor. */
const IN_DRAWER = new THREE.Vector3(-0.08, 0.055, 0.04);
const LEANING = -0.7;
/** Where his hands hold it, on the letter: the right one, and the left mirrored. */
const GRIP = new THREE.Vector3(0.15, 0.02, 0.09);

/**
 * Santa's study fifty years ago, by one candle: the letter comes in at the open window, he reads
 * it, looks for the mountain on his map and shuts the letter away. In the room's coordinates;
 * everything is a function of the cutscene time.
 */
export class PastStudy implements MemoryPlace {
  readonly scene = new THREE.Scene();
  readonly cameras = shotPositions(MEMORY_III, B.study, B.present).map(
    (p) => new THREE.Vector3(...p),
  );
  private readonly santa: SantaFigure;
  private readonly letter: THREE.Group;
  private readonly corner: THREE.Object3D;
  private readonly drawer: DeskDrawer;
  private readonly candle = new THREE.PointLight(0xffc27a, 2.2, 0, 1.8);
  private readonly halo = glowSprite(PALETTE.warm, 0.5, 0.5);

  constructor(kit: Kit) {
    this.scene.background = new THREE.Color(NIGHT);
    this.scene.add(new THREE.HemisphereLight(0xe2c79a, 0x4a3520, 0.9));
    // The fire across the room, behind the camera; the night at the window.
    const fire = new THREE.PointLight(0xffb878, 9, 0, 2);
    fire.position.set(-0.9, 1.7, 1.5);
    const night = new THREE.DirectionalLight(0xe8cfa0, 0.35);
    night.position.set(-1.5, 4, -6);
    this.candle.position.copy(CANDLE);
    this.halo.position.copy(CANDLE).setY(CANDLE.y - 0.01);
    this.scene.add(fire, night, this.candle, this.halo);
    this.scene.add(pastSky(), pastStars(createRng(0x50).fork('memory-bridges-window')));

    const study = kit.clone('Past_Study');
    kit.bake(study);
    const map = santaMap();
    map.position.copy(MAP);
    this.santa = new SantaFigure(kit);
    this.santa.root.rotation.y = Math.PI;
    this.drawer = new DeskDrawer(kit);
    this.corner = letterCorner(kit, this.drawer);
    for (const o of [study, this.santa.root, this.drawer.root]) {
      o.traverse((m) => {
        if (isMesh(m) && !(m.material as THREE.Material).name.endsWith('_glow')) yellow(m);
      });
    }
    const letter = new ChildLetter(kit, true);
    letter.write(LETTER_LINES, true);
    this.letter = letter.root;
    this.letter.scale.setScalar(LETTER_SCALE);
    this.scene.add(study, map, this.santa.root, this.drawer.root, this.letter);
  }

  update(t: number): void {
    const flicker = 1 + 0.05 * Math.sin(t * 9) + 0.035 * Math.sin(t * 23);
    // The letter brings a breath of the wind in with it.
    const gust =
      smoothstep(t, B.study + 0.4, B.study + 1.2) * (1 - smoothstep(t, B.land, B.land + 0.8));
    this.candle.intensity = 2.2 * flicker * (1 - 0.3 * gust * Math.abs(Math.sin(t * 17)));
    this.halo.scale.setScalar(0.5 * flicker);

    const slide = smoothstep(t, B.open, B.opened) * (1 - smoothstep(t, B.shut, B.closed));
    this.drawer.open(slide);
    this.moveLetter(t);
    this.moveSanta(t);
  }

  private moveLetter(t: number): void {
    const dropped = smoothstep(t, B.drop, B.dropped);
    const next = LETTER.findIndex((m) => m.at > t);
    const b = LETTER[next === -1 ? LETTER.length - 1 : next];
    const a = LETTER[next === -1 ? LETTER.length - 1 : Math.max(0, next - 1)];
    if (!a || !b) return;
    // Flying it does not stop at the marks; in his hands it does.
    const x = b.at > a.at ? (t - a.at) / (b.at - a.at) : 1;
    const k = t < B.land ? THREE.MathUtils.clamp(x, 0, 1) : smoothstep(x, 0, 1);
    this.letter.position.fromArray(a.place).lerp(point.fromArray(b.place), k);
    this.letter.rotation.set(
      lerp(a.turn[0], b.turn[0], k),
      lerp(a.turn[1], b.turn[1], k),
      lerp(a.turn[2], b.turn[2], k),
    );
    if (dropped > 0) {
      this.drawer.root.updateMatrixWorld(true);
      this.drawer.inside.localToWorld(point.copy(IN_DRAWER));
      this.letter.position.lerp(point, dropped);
      this.letter.rotation.x = lerp(this.letter.rotation.x, LEANING, dropped);
    }
    this.letter.updateMatrixWorld(true);
    this.letter.visible = t < B.closed;
    // One corner of it stays over the drawer's edge.
    this.corner.visible = t >= B.dropped - 0.1;
  }

  private moveSanta(t: number): void {
    const taking = smoothstep(t, B.land + 0.1, B.take);
    const reading =
      smoothstep(t, B.take + 0.2, B.read) * (1 - smoothstep(t, B.lower, B.trace + 0.4));
    const searching = smoothstep(t, B.lower, B.trace + 0.5) * (1 - smoothstep(t, B.leave, B.open));
    const back = smoothstep(t, B.leave, B.open - 0.1);
    const atDrawer = back * (1 - smoothstep(t, B.closed + 0.1, B.present));
    const breath = Math.sin(t * 1.5) * 0.006;

    const root = this.santa.root;
    root.position.lerpVectors(AT_DESK, AT_DRAWER, back);
    // Down to the drawer: his knees bend under the long coat.
    root.position.y -= atDrawer * 0.2;
    const lean =
      0.16 +
      taking * 0.34 -
      reading * 0.36 +
      searching * 0.26 +
      atDrawer * 0.06 -
      (back - atDrawer) * 0.38;
    const bow = 0.18 + taking * 0.12 + reading * 0.42 + searching * 0.1 + back * 0.22;
    const look = reading * 0.16 + searching * 0.2 + atDrawer * 0.22;
    this.santa.pose(lean + breath, bow, look);

    // The left hand picks the letter up, the right one takes it over and has it to the drawer.
    this.letter.localToWorld(hand.copy(GRIP));
    const holding = smoothstep(t, B.take, B.read) * (1 - smoothstep(t, B.dropped, B.shut + 0.4));
    this.santa.reach('right', hand, holding);

    // The left one then goes over the map and stops where it is empty.
    mapRoute(smoothstep(t, B.trace, B.stop), hand).add(MAP);
    hand.y += 0.055;
    hand.z += 0.09;
    this.letter.localToWorld(point.set(-GRIP.x, GRIP.y, GRIP.z));
    hand.lerp(point, 1 - smoothstep(t, B.lower, B.trace));
    this.drawer.knob(point);
    point.y += 0.02;
    point.z += 0.05;
    const toKnob = smoothstep(t, B.leave, B.open);
    hand.lerp(point, toKnob);
    // Off the paper in an arc, not through the desk's edge.
    hand.y += Math.sin(toKnob * Math.PI) * 0.16;
    hand.z += Math.sin(toKnob * Math.PI) * 0.1;
    this.santa.reach('left', hand, taking * (1 - smoothstep(t, B.closed + 0.1, B.present)));
  }
}

const point = new THREE.Vector3();
const hand = new THREE.Vector3();
