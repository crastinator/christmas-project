import * as THREE from 'three';
import { createRng } from '../core/rng';
import { F, FINALE } from '../cutscene/finale';
import { shotPositions } from '../cutscene/memory';
import { disposeTree } from '../render/dispose';
import { glowSprite } from '../render/glow';
import type { Kit } from '../render/kit';
import { PALETTE } from '../render/palette';
import { armReach } from './armReach';
import { CLOCK_START_HOUR } from './clock';
import {
  CAVE,
  CAVE_TURN,
  Lantern,
  mountainNow,
  mountainThen,
  OUT,
  TABLE_TOP,
  type FinaleMountain,
} from './finaleMountain';
import { GrinchFigure, type GrinchFace } from './grinchFigure';
import type { MemoryPlace, MemoryRoom, MemoryStage, StudyNight } from './memoryStage';
import type { OldGlobe } from './oldGlobe';
import { SantaFigure } from './santaFigure';
import { Sleigh } from './sleigh';
import { STAR, VILLAGE } from './valley';

const { smoothstep, lerp } = THREE.MathUtils;
const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** The child stands on his own stool, at the end of the table by the cave. */
const SEAT_TOP = 0.46;
const HIS_STOOL = v(-0.98, 0, 0.1);
const GUEST_STOOL = v(0.98, 0, 0.1);
const CHILD_SHOULDER = v(-0.13, 0.53, 0);
/** From the shoulder to the hand (Child_Lantern_Arm in art/blender/kit.py). */
const CHILD_ARM = 0.32;
const LANTERN_HOME = v(-0.52, TABLE_TOP + 0.01, 0.02);
/** The lantern's ring when he holds it up. */
const LANTERN_UP = v(-0.68, 1.31, -0.12);
const LANTERN_SUNK = v(-0.62, 1.0, -0.06);

/** The sleigh of fifty years ago, far out over the valley: past the star, never nearer. */
const FLYPAST = [v(-9, 4.3, -44), v(37, 13.1, -44)] as const;
const SHARDS = 12;

/** Santa at the study's window. */
const AT_WINDOW = v(0.66, 0.12, -1.3);

/** Tonight's places on the mountain. */
const GRINCH_AT_MOUTH = CAVE.clone()
  .addScaledVector(OUT, 0.9)
  .add(v(-0.42, 0, -0.15));
const GRINCH_MEETS = v(0.28, 0, -0.9);
const SANTA_MEETS = v(2.3, 0, -0.75);
/** The second stool, before and after he pushes it over. */
const STOOL_KEPT = v(0.86, 0, -0.78);
const STOOL_GIVEN = v(1.5, 0, -0.76);
const LAND_AT = v(4.4, 0, -0.6);
const LAND_FACING = -0.35;

const TIRED: GrinchFace = { eyes: 0, brows: 0, ears: 0, mouth: 0, lookX: 0, lookY: 0 };

/** 0 before `from`, 1 after `until`, smooth between. */
const phase = (t: number, from: number, until: number): number => smoothstep(t, from, until);

/**
 * The finale on stage (src/cutscene/finale.ts): the table on the mountain fifty years ago and
 * tonight, two scenes of their own, and between them the star and Santa in the study. Everything
 * is a function of the cutscene time; `dispose` leaves the room as it was.
 */
export class FinaleStage implements MemoryStage {
  private readonly then: ThenOnMountain;
  private readonly now: NowOnMountain;
  private readonly study: StarInStudy;
  readonly places: readonly MemoryPlace[];
  private time = 0;

  constructor({ scene, kit, oldGlobe, night }: MemoryRoom) {
    this.then = new ThenOnMountain(kit);
    this.now = new NowOnMountain(kit);
    this.study = new StarInStudy(scene, kit, oldGlobe, night);
    this.places = [
      { scene: this.then.mountain.scene, cameras: cameras(F.past, F.present) },
      { scene: this.now.mountain.scene, cameras: cameras(F.mountain, F.home) },
    ];
    this.update(0);
  }

  get place(): MemoryPlace | null {
    const t = this.time;
    if (t >= F.past && t < F.present) return this.places[0] ?? null;
    if (t >= F.mountain && t < F.home) return this.places[1] ?? null;
    return null;
  }

  update(t: number): void {
    this.time = t;
    if (this.place === this.places[0]) this.then.update(t);
    if (this.place === this.places[1]) this.now.update(t);
    this.study.update(t);
  }

  dispose(): void {
    this.study.dispose();
    for (const { scene } of this.places) {
      disposeTree(scene);
      scene.clear();
    }
  }
}

function cameras(from: number, until: number): THREE.Vector3[] {
  return shotPositions(FINALE, from, until).map((p) => new THREE.Vector3(...p));
}

/** Memory IV: a table for two, a lantern held up, a sleigh that does not turn. */
class ThenOnMountain {
  readonly mountain: FinaleMountain;
  private readonly child: THREE.Group;
  private readonly arm: THREE.Group;
  private readonly sleigh: Sleigh;
  private readonly ring = new THREE.Vector3();
  private readonly hand = new THREE.Vector3();

  constructor(kit: Kit) {
    this.mountain = mountainThen(kit);
    const [his, guest] = this.mountain.stools;
    his.position.copy(HIS_STOOL);
    guest.position.copy(GUEST_STOOL);
    this.child = kit.compact('Child_Stand');
    this.arm = kit.compact('Child_Lantern_Arm');
    this.arm.position.copy(CHILD_SHOULDER);
    this.child.add(this.arm);
    this.child.position.copy(HIS_STOOL).setY(SEAT_TOP);
    this.sleigh = new Sleigh(kit);
    this.sleigh.silhouette(0x1d130a);
    this.sleigh.root.rotation.y = Math.PI / 2;
    this.mountain.scene.add(this.child, this.sleigh.root);
  }

  update(t: number): void {
    const { star, snow, lantern } = this.mountain;
    star.shimmer(t);
    snow.update(t);
    const fly = (t - F.sleighIn) / (F.sleighOut - F.sleighIn);
    this.sleigh.root.visible = fly > 0 && fly < 1;
    this.sleigh.root.position.lerpVectors(FLYPAST[0], FLYPAST[1], fly);
    this.sleigh.root.rotation.set(0, Math.PI / 2, 0.19, 'ZYX');
    this.sleigh.run(t, 1);

    const take = phase(t, F.take, F.lift);
    const up = phase(t, F.lift, F.lifted);
    const sink = phase(t, F.sink, F.sunk);
    const wave = up * (1 - sink) * Math.sin(t * 5.5) * 0.035;
    this.ring.copy(LANTERN_HOME);
    this.ring.y += Lantern.RING;
    this.ring.lerp(LANTERN_UP, up).lerp(LANTERN_SUNK, sink);
    this.ring.x += wave;
    lantern.root.position.copy(this.ring);
    lantern.root.position.y -= Lantern.RING;
    lantern.root.rotation.z = -wave * 2;
    lantern.burn(1 - phase(t, F.out, F.out + 0.35), t);

    // He looks along the valley; his eyes follow the sleigh, and then he looks at nothing.
    this.child.rotation.set(0.05 * sink - 0.07 * up * (1 - sink), Math.PI - 0.25 + 0.2 * up, 0);
    this.child.scale.y = 1 + 0.03 * up - 0.06 * sink + Math.sin(t * 1.7) * 0.006;
    this.child.updateMatrixWorld(true);
    // Hanging by his side until he takes the lantern by its ring.
    const side = this.hand.set(-0.22, 0.28, 0.03);
    const hold = this.child.worldToLocal(this.ring.clone());
    armReach(this.arm, side.lerp(hold, take), CHILD_ARM);
  }
}

/** The study: twelve shards become the star; Santa at the window with the old letter. */
class StarInStudy {
  private readonly props = new THREE.Group();
  private readonly shards: { mesh: THREE.Object3D; from: THREE.Vector3; turn: number }[] = [];
  private readonly star = glowSprite(PALETTE.shard, 4.2, 0);
  private readonly flash = glowSprite(0xffffff, 12, 0);
  private readonly santa: SantaFigure;
  private readonly letter: THREE.Group;
  private readonly at = new THREE.Vector3();

  constructor(
    room: THREE.Scene,
    kit: Kit,
    private readonly oldGlobe: OldGlobe,
    private readonly night: StudyNight,
  ) {
    this.props.name = 'Finale';
    const rng = createRng(0x12).fork('finale-shards');
    const place = night.starPlace;
    for (let i = 0; i < SHARDS; i++) {
      const mesh = kit.clone('Shard');
      mesh.add(glowSprite(PALETTE.shard, 1.6, 0.7));
      const turn = (i / SHARDS) * Math.PI * 2 + rng.range(-0.2, 0.2);
      const r = rng.range(1.5, 2.6);
      const from = v(Math.cos(turn) * r * 1.3, Math.sin(turn) * r, rng.range(0.4, 2)).add(place);
      this.shards.push({ mesh, from, turn });
      this.props.add(mesh);
    }
    this.star.position.copy(place).setZ(place.z + 0.05);
    this.flash.position.copy(this.star.position);
    this.santa = new SantaFigure(kit);
    this.letter = kit.compact('Child_Letter');
    this.letter.scale.setScalar(0.6);
    this.props.add(this.star, this.flash, this.santa.root, this.letter);
    room.add(this.props);
  }

  update(t: number): void {
    const whole = phase(t, F.whole - 0.25, F.whole + 0.2);
    // Until the shards gather, the room as the fourth globe left it: nine of twelve, 23:00.
    const tick = phase(t, F.midnight - 1.6, F.midnight);
    this.night.show(t < F.present ? 0.75 : whole, CLOCK_START_HOUR + 3 + tick);
    this.updateShards(t);
    this.star.material.opacity = 0.9 * whole * (1 - phase(t, F.home + 0.6, F.end));
    this.star.scale.setScalar(4.2 * (1 + Math.sin(t * 2.2) * 0.04));
    this.star.visible = whole > 0;
    const since = t - F.whole;
    this.flash.visible = since > -0.2 && since < 1.4;
    this.flash.material.opacity = phase(since, -0.2, 0) * (1 - phase(since, 0, 1.4)) * 0.9;
    this.flash.scale.setScalar(9 + Math.max(0, since) * 7);

    this.oldGlobe.wake(t < F.present ? phase(t, F.wake, F.wake + 1.3) : 0);
    if (whole > 0) {
      // The star's light on the sill, the globes and his face.
      this.oldGlobe.lendLight(this.at.set(0.15, 1.95, -1.95), 2.2 * whole);
    }
    this.updateSanta(t);
  }

  private updateShards(t: number): void {
    const k = phase(t, F.gather, F.whole);
    // Slow at first, then drawn together all at once.
    const near = k * k;
    this.shards.forEach(({ mesh, from, turn }, i) => {
      mesh.visible = t >= F.present && t < F.whole + 0.1;
      const c = this.night.starPlace;
      const spin = near * 1.6;
      const dx = from.x - c.x;
      const dy = from.y - c.y;
      const r = lerp(1, 0.16, near);
      mesh.position.set(
        c.x + (dx * Math.cos(spin) - dy * Math.sin(spin)) * r,
        c.y +
          (dx * Math.sin(spin) + dy * Math.cos(spin)) * r +
          Math.sin(t * 2 + i) * 0.06 * (1 - k),
        lerp(from.z, c.z + 0.3, near),
      );
      // Their points turn outwards: the rays of the star.
      mesh.rotation.set(0, t * 1.5 * (1 - k), turn + spin - Math.PI / 2);
      mesh.scale.setScalar(lerp(0.75, 0.95, near));
    });
  }

  private updateSanta(t: number): void {
    const here = t >= F.present && t < F.mountain;
    this.santa.root.visible = here;
    this.letter.visible = here;
    if (!here) return;
    const turn = phase(t, F.turn, F.turned);
    const { root } = this.santa;
    root.position.copy(AT_WINDOW);
    root.position.y += Math.sin(t * 1.4) * 0.004;
    // From the star to the letter in the candle's light; never quite to us.
    root.rotation.y = Math.PI + 0.1 + turn * 1.62;
    this.santa.pose(0.02 + 0.03 * turn, -0.12 + 0.42 * turn, 0.1 * turn);
    const palm = root.localToWorld(
      this.at.set(0.12, lerp(0.8, 1.27, turn), lerp(0.42, 0.55, turn)),
    );
    this.santa.reach('left', palm, 1);
    this.letter.position.copy(palm);
    this.letter.position.y += 0.07;
    this.letter.rotation.set(1.05, root.rotation.y, 0, 'YXZ');
    this.santa.reach('right', palm, 0);
  }

  dispose(): void {
    this.oldGlobe.wake(0);
    this.props.removeFromParent();
    disposeTree(this.props);
  }
}

/** Tonight: the light, the Grinch, the sleigh that turns, and the second stool. */
class NowOnMountain {
  readonly mountain: FinaleMountain;
  private readonly grinch: GrinchFigure;
  private readonly santa: SantaFigure;
  private readonly sleigh: Sleigh;
  private readonly letter: THREE.Group;
  /** The star's light on whoever stands in it; dark until the beam has climbed. */
  private readonly starlight = new THREE.DirectionalLight(0xffe0a6, 0);
  private readonly beam = new THREE.Vector3();
  private readonly at = new THREE.Vector3();

  constructor(kit: Kit) {
    this.mountain = mountainNow(kit);
    this.grinch = new GrinchFigure(kit);
    this.santa = new SantaFigure(kit, true);
    this.sleigh = new Sleigh(kit);
    this.letter = kit.compact('Child_Letter');
    this.letter.scale.setScalar(0.6);
    this.starlight.position.copy(STAR).setY(STAR.y + 10);
    this.mountain.scene.add(
      this.grinch.root,
      this.santa.root,
      this.sleigh.root,
      this.letter,
      this.starlight,
    );
  }

  update(t: number): void {
    const { star, snow, lantern } = this.mountain;
    star.shimmer(t);
    snow.update(t);
    this.updateLight(t);
    // He lit it again for the guest: both know what it was for.
    lantern.root.position.set(0.02, TABLE_TOP + 0.01, 0.1);
    lantern.burn(t >= F.meet ? 1 : 0, t);
    this.updateSleigh(t);
    const [his, guest] = this.mountain.stools;
    his.position.copy(HIS_STOOL);
    this.santa.root.visible = t >= F.meet;
    this.letter.visible = t >= F.meet;
    if (t < F.land) {
      guest.position.copy(GUEST_STOOL);
      this.atTheMouth(t);
    } else if (t < F.meet) {
      guest.position.copy(GUEST_STOOL);
      this.watching(t);
    } else if (t < F.table) this.meeting(t);
    else {
      guest.position.copy(GUEST_STOOL);
      this.atTheTable(t);
    }
  }

  private updateLight(t: number): void {
    const k = phase(t, F.climb, F.reached);
    // Along the valley to the foot of the mountain, then up its side; flat ground only at the ends.
    const over = phase(k, 0, 0.62);
    const rise = phase(k, 0.5, 1);
    this.beam.set(
      lerp(VILLAGE.x, -0.6, over),
      lerp(VILLAGE.y, -0.37, rise),
      lerp(VILLAGE.z, lerp(-9, 0.8, rise), over),
    );
    this.mountain.star.aim(
      this.beam,
      lerp(11, 7, k),
      1 - phase(k, 0.4, 0.6) + 0.12 * phase(k, 0.9, 1),
    );
    // Brightest in the cave's mouth, where it breaks the dark; out on the snow it would glare.
    const strength = t < F.land ? 1.7 : 1.15;
    this.starlight.intensity = strength * phase(t, F.reached - 0.9, F.reached + 0.2);
  }

  private updateSleigh(t: number): void {
    const { root } = this.sleigh;
    root.visible = t >= F.sees;
    this.sleigh.board(t < F.meet);
    const k = phase(t, F.land - 1.4, F.landed);
    const down = 1 - (1 - k) * (1 - k);
    // Out of the star's light, round towards the mountain, and down.
    root.position.set(
      lerp(13, LAND_AT.x, down),
      LAND_AT.y + 9 * (1 - down) ** 1.5,
      lerp(-30, LAND_AT.z, down),
    );
    root.rotation.set(
      lerp(0.22, 0, phase(k, 0.55, 0.95)),
      lerp(-0.1, LAND_FACING, phase(k, 0.3, 1)),
      0,
      'YXZ',
    );
    this.sleigh.run(t, 1 - phase(t, F.landed - 0.8, F.landed));
  }

  /** From the dark: a shape, a hand against the light, a face. */
  private atTheMouth(t: number): void {
    const g = this.grinch;
    const shade = phase(t, F.shade, F.shaded) * (1 - phase(t, F.face + 0.5, F.lowered));
    const wide = phase(t, F.lowered - 0.5, F.sees + 0.5);
    const sees = phase(t, F.sees, F.sees + 0.7);
    g.seat(false);
    g.root.position.copy(GRINCH_AT_MOUTH);
    g.root.rotation.y = CAVE_TURN;
    g.pose(0.06 - 0.05 * wide, 0.12 - 0.05 * shade - 0.24 * wide, -0.12 * shade + 0.06 * sees);
    g.express({
      ...TIRED,
      eyes: -0.75 * phase(t, F.reached - 0.4, F.reached) * (1 - wide) + 0.95 * wide,
      brows: wide,
      ears: 0.15 + 0.85 * wide,
      mouth: 0.35 * wide,
      lookX: 0.1 * sees,
      lookY: 0.6 * sees,
    });
    // The back of his hand to the light, before his brow.
    const down = this.at.set(0.36, 0.52, 0.12);
    g.rest('left', down);
    if (shade > 0) {
      const brow = g.root.localToWorld(new THREE.Vector3(-0.03, 1.6, 0.5));
      const side = g.root.localToWorld(new THREE.Vector3(-0.36, 0.52, 0.12));
      g.reach('right', side.lerp(brow, shade), RAISED, TO_FACE);
    } else g.rest('right', down);
  }

  private watching(t: number): void {
    const g = this.grinch;
    g.seat(false);
    g.root.position.set(-2.1, 0, -1.4);
    // His head goes down with the sleigh.
    g.root.rotation.y = 2.05 - 0.25 * phase(t, F.land, F.landed);
    g.pose(0.03, -0.2 + 0.24 * phase(t, F.land, F.landed), 0);
    g.express({ ...TIRED, eyes: 0.9, brows: 1, ears: 1 });
    g.rest('left', this.at.set(0.34, 0.55, 0.16));
    g.rest('right', this.at);
  }

  private meeting(t: number): void {
    const g = this.grinch;
    const [, guest] = this.mountain.stools;
    const push = phase(t, F.push, F.pushed);
    const bend = phase(t, F.push - 1.3, F.push - 0.1) * (1 - phase(t, F.pushed + 0.2, F.table));
    const softer = phase(t, F.pushed - 0.4, F.pushed + 0.8);
    guest.position.lerpVectors(STOOL_KEPT, STOOL_GIVEN, push);

    // He holds out the letter he should have answered.
    const s = this.santa;
    s.root.position.copy(SANTA_MEETS);
    s.root.rotation.y = -Math.PI / 2 - 0.22;
    const bow = 0.16 * phase(t, F.meet + 0.8, F.meet + 2) * (1 - 0.5 * phase(t, F.push, F.pushed));
    s.pose(0.05 + bow * 0.6, 0.06 + bow, 0.12);
    const palm = s.root.localToWorld(this.at.set(-0.1, 1.13, 0.52));
    s.reach('right', palm, 1);
    this.letter.position.copy(palm);
    this.letter.position.y += 0.075;
    this.letter.rotation.set(0.5, s.root.rotation.y, 0, 'YXZ');
    s.reach('left', palm, 0);

    // He looks at the letter, then past it, at the stool.
    g.seat(false);
    g.root.position.copy(GRINCH_MEETS);
    g.root.position.x += 0.22 * push;
    g.root.rotation.y = Math.PI / 2 + 0.28;
    g.pose(0.03 + 0.36 * bend, 0.02 + 0.2 * bend - 0.36 * softer, 0.26 - 0.3 * softer * (1 - bend));
    g.express({
      eyes: 0.5 - 0.35 * bend + 0.2 * softer,
      brows: 0.75 + 0.25 * softer,
      ears: 0.55 + 0.45 * softer,
      mouth: 0.1 + 0.9 * softer,
      lookX: 0,
      lookY: -0.4 + 0.7 * softer,
    });
    g.rest('right', new THREE.Vector3(0.36, 0.55, 0.05));
    const side = g.root.localToWorld(new THREE.Vector3(0.36, 0.55, 0.1));
    const seat = this.at.copy(guest.position);
    seat.x -= 0.17;
    seat.y = SEAT_TOP + 0.05;
    g.reach('left', side.lerp(seat, bend), undefined, DOWN);
  }

  private atTheTable(t: number): void {
    const g = this.grinch;
    const s = this.santa;
    g.seat(true);
    g.root.position.copy(HIS_STOOL);
    g.root.rotation.y = Math.PI / 2;
    const look = phase(t, F.table + 1.2, F.table + 2.4);
    g.pose(0.05, -0.06 - 0.06 * look, 0.55 * look + Math.sin(t * 0.9) * 0.02);
    g.express({ ...TIRED, eyes: 0.35, brows: 0.8, ears: 0.85, mouth: 1 });
    g.reach('right', this.at.set(-0.5, TABLE_TOP + 0.06, 0.26), undefined, DOWN);
    g.reach('left', this.at.set(-0.5, TABLE_TOP + 0.06, -0.2), undefined, DOWN);
    // Sitting, his long coat hides the stool and goes on under the snow.
    s.root.position.copy(GUEST_STOOL).setY(-0.5);
    s.root.rotation.y = -Math.PI / 2;
    s.pose(0.06, 0.02 - 0.08 * look, -0.5 * look);
    s.reach('left', this.at.set(0.52, TABLE_TOP + 0.08, 0.27), 1);
    s.reach('right', this.at.set(0.52, TABLE_TOP + 0.08, -0.2), 1);
    this.letter.position.set(0.02, TABLE_TOP + 0.03, 0.3);
    this.letter.rotation.set(0, 0.2, 0);
  }
}

const RAISED = new THREE.Vector3(0.9, -0.3, 0.2);
const TO_FACE = new THREE.Vector3(0, 0, -1);
const DOWN = new THREE.Vector3(0, -1, 0.2);
