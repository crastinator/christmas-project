import * as THREE from 'three';
import { Howl } from 'howler';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import { disposeTree } from '../../render/dispose';
import { type Actor, actorLoader } from '../../render/kit';
import { groundHeight } from '../../render/levelView';
import { PALETTE } from '../../render/palette';
import type { RuleContext } from '../../rules/rule';
import { EMERGE_TICKS, type Flock, giftCost, JOY_TICKS, type Penguin, SLIDE_LENGTH } from './logic';

/** Ticks of the last hit of each kind and of the gift. */
export type Moments = Record<'peck' | 'slide' | 'gift', number>;

const loadPenguin = actorLoader('penguin.glb');

/** Who is who in penguin.glb (art/blender/penguin.py), and how big: none hides the elf. */
const LOOKS = [
  { mesh: 'Leader', scale: 0.92 },
  { mesh: 'Middle', scale: 0.8 },
  { mesh: 'Chick', scale: 0.56 },
] as const;
const BROWS = ['BrowL', 'BrowR'] as const;
/** Radians the brows turn from angry to glad. */
const GLAD_BROW = 0.75;
/**
 * On the leader, in the space of his bones (x, back, up): the sign on his back, the gift on his
 * head. Things hung there are turned upright.
 */
const SIGN_AT = new THREE.Vector3(-0.05, 0.27, 0.28);
const GIFT_AT = new THREE.Vector3(0, 0.01, 0.27);
/** Big enough to read from the game's camera. */
const SIGN_SCALE = 1.25;
const UPRIGHT = Math.PI / 2;
/** The text stands this far off the board (half its thickness and 1.5 cm). */
const TEXT_AT = new THREE.Vector3(0, 0.735, 0.04);
const TEXT_SIZE = [0.5, 0.23] as const;

const NOTICE = 150;
const FADE = 0.12;
const TURN_RATE = 10;
/** m/s below which a penguin stands, and above which one on ice lies on its belly. */
const MOVING = 0.15;
const GLIDING = 2.9;
/** m/s the walk was keyed for at full size. */
const WALK_SPEED = 1.5;
const PECK_CLIP = 20;
const STEP_STRIDE = 0.4;
/** Farther than this from the elf a penguin is not heard. */
const HEARING = 11;

/** The lane a penguin is about to shoot along. */
const LANE = { width: 0.55, length: SLIDE_LENGTH, lift: 0.03, opacity: 0.4 } as const;

const FLAKES = 48;
const FLAKE_LIFE = 0.55;
/** Points flying from the elf to the penguins, and how long the way takes, ticks. */
const MAX_SPARKS = 24;
const SPARK_FLIGHT = 40;
const SPARK_GAP = 4;

type Clip = 'idle' | 'walk' | 'ready' | 'slide' | 'windup' | 'peck' | 'cry' | 'happy';
type Cue = 'cry' | 'step' | 'slide' | 'peck' | 'happy';

/** Sprites of public/audio/penguin.mp3 (art/audio/penguin.py): start and length in ms. */
const SPRITES: Record<Cue, [number, number]> = {
  cry: [0, 570],
  step: [600, 110],
  slide: [1200, 520],
  peck: [1800, 180],
  happy: [2400, 520],
};

interface Bird {
  root: THREE.Group;
  actor: Actor;
  action: THREE.AnimationAction | undefined;
  clip: Clip | null;
  brows: THREE.Object3D[];
  walked: number;
  mode: Penguin['mode'] | null;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The leader's sign: the question first, a heart once somebody answered it. */
function signTexture(glad: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 118;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = '#f1e6c8';
    g.fillRect(0, 0, 256, 118);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = glad ? '#c8323c' : '#22201e';
    if (glad) {
      g.translate(128, 62);
      g.beginPath();
      g.moveTo(0, 42);
      g.bezierCurveTo(-78, -8, -38, -62, 0, -24);
      g.bezierCurveTo(38, -62, 78, -8, 0, 42);
      g.fill();
    } else {
      g.font = '900 62px system-ui, sans-serif';
      g.fillText(t('sign.penguins'), 128, 63, 240);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Hangs a part of the model on a bone, upright. Its own transform unpacks its vertices: kept. */
function hang(part: THREE.Object3D, name: string, bone: THREE.Object3D, at: THREE.Vector3) {
  const holder = new THREE.Group();
  holder.name = name;
  holder.position.copy(at);
  holder.rotation.x = UPRIGHT;
  holder.add(part);
  bone.add(holder);
  return holder;
}

export function setupFlockView(ctx: RuleContext, flock: Flock, at: Readonly<Moments>): void {
  const view = ctx.view;
  if (!view) return;
  const root = new THREE.Group();
  root.name = 'Angry_Penguins';
  root.visible = false;
  view.addToWorld(root);

  const lane = new THREE.Mesh(
    new THREE.PlaneGeometry(LANE.width, LANE.length)
      .rotateX(-Math.PI / 2)
      .translate(0, 0, LANE.length / 2),
    new THREE.MeshBasicMaterial({ color: PALETTE.berry, transparent: true, depthWrite: false }),
  );
  lane.name = 'Penguin_Lane';
  lane.visible = false;
  root.add(lane);

  const instanced = (name: string, geometry: THREE.BufferGeometry, color: number, n: number) => {
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({ color }), n);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.count = 0;
    root.add(mesh);
    return mesh;
  };
  const snow = instanced(
    'Penguin_Snow',
    new THREE.IcosahedronGeometry(0.06, 0),
    PALETTE.snow,
    FLAKES,
  );
  const sparks = instanced(
    'Penguin_Points',
    new THREE.OctahedronGeometry(0.09, 0),
    PALETTE.gold,
    MAX_SPARKS,
  );
  const audio = new Howl({
    src: [`${import.meta.env.BASE_URL}audio/penguin.mp3`],
    sprite: SPRITES,
  });

  const birds: Bird[] = [];
  let gift: THREE.Object3D | undefined;
  let text: THREE.MeshBasicMaterial | null = null;
  let signGlad = false;
  let disposed = false;
  Promise.all(LOOKS.map(() => loadPenguin()))
    .then((actors) => {
      if (disposed) {
        for (const a of actors) a.dispose();
        return;
      }
      actors.forEach((actor, i) => {
        const look = LOOKS[i];
        if (!look) return;
        const { scene } = actor;
        for (const { mesh } of LOOKS) {
          if (mesh !== look.mesh) scene.getObjectByName(mesh)?.removeFromParent();
        }
        const sign = scene.getObjectByName('Sign');
        const box = scene.getObjectByName('Gift');
        sign?.removeFromParent();
        box?.removeFromParent();
        if (i === 0) {
          const head = scene.getObjectByName('Head');
          if (box && head) {
            gift = hang(box, 'Penguin_Gift', head, GIFT_AT);
            gift.visible = false;
          }
          const back = scene.getObjectByName('Body');
          if (sign && back) {
            text = new THREE.MeshBasicMaterial({ map: signTexture(false) });
            const board = hang(sign, 'Penguin_Sign', back, SIGN_AT);
            board.scale.setScalar(SIGN_SCALE);
            for (const side of [1, -1]) {
              const face = new THREE.Mesh(new THREE.PlaneGeometry(...TEXT_SIZE), text);
              face.position.copy(TEXT_AT);
              face.position.z *= side;
              if (side < 0) face.rotation.y = Math.PI;
              board.add(face);
            }
          }
        }
        scene.scale.setScalar(look.scale);
        const holder = new THREE.Group();
        holder.name = `Penguin_${look.mesh}`;
        holder.visible = false;
        holder.add(scene);
        root.add(holder);
        birds.push({
          root: holder,
          actor,
          action: undefined,
          clip: null,
          brows: BROWS.flatMap((n) => scene.getObjectByName(n) ?? []),
          walked: 0,
          mode: null,
        });
      });
    })
    .catch((err: unknown) => {
      // Without the model the curse still works; only the penguins are not drawn.
      console.warn('Penguin model failed to load', err);
    });

  ctx.own(() => {
    disposed = true;
    audio.unload();
    text?.map?.dispose();
    for (const b of birds) b.actor.dispose();
    disposeTree(root);
  });

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const from = new THREE.Vector3();
  const size = new THREE.Vector3();
  const ground = (x: number, z: number) => groundHeight(ctx.world, x, z);

  const play = (cue: Cue, volume: number, o: { x: number; z: number }) => {
    const distance = Math.hypot(ctx.player.x - o.x, ctx.player.z - o.z);
    if (distance > HEARING || audio.state() !== 'loaded') return;
    const id = audio.play(cue);
    audio.volume(volume * (1 - distance / HEARING), id);
  };

  /** Snow thrown up where they climb out, and behind a belly on the ice. */
  const flakes: { pos: THREE.Vector3; v: THREE.Vector3; age: number }[] = [];
  let turnOf = 0;
  const throwSnow = (x: number, z: number, n: number, up: number) => {
    if (view.lowDetail()) return;
    for (let i = 0; i < n; i++) {
      // Only decoration: a fixed spiral instead of the rule's random numbers.
      const a = turnOf++ * 2.4;
      const r = 0.5 + 0.35 * Math.sin(turnOf * 1.7);
      flakes.push({
        pos: new THREE.Vector3(x + Math.sin(a) * 0.2, ground(x, z) + 0.05, z + Math.cos(a) * 0.2),
        v: new THREE.Vector3(Math.sin(a) * r, up * (0.7 + r / 2), Math.cos(a) * r),
        age: 0,
      });
    }
    if (flakes.length > FLAKES) flakes.splice(0, flakes.length - FLAKES);
  };
  const drawSnow = (dt: number) => {
    let n = 0;
    for (const f of flakes) {
      f.age += dt;
      f.v.y -= 6 * dt;
      f.pos.addScaledVector(f.v, dt);
      if (f.age >= FLAKE_LIFE) continue;
      snow.setMatrixAt(n++, m.compose(f.pos, q.identity(), size.setScalar(1 - f.age / FLAKE_LIFE)));
    }
    while (flakes[0] && flakes[0].age >= FLAKE_LIFE) flakes.shift();
    snow.count = n;
    snow.instanceMatrix.needsUpdate = true;
  };

  /** One spark per point, elf to penguin in an arc. */
  const drawSparks = (time: number) => {
    let n = 0;
    const target = flock.penguins[0];
    if (target) {
      for (let i = 0; i < Math.min(flock.given, MAX_SPARKS); i++) {
        const k = (time - at.gift - i * SPARK_GAP) / SPARK_FLIGHT;
        if (k <= 0 || k >= 1) continue;
        from.set(ctx.player.x, ctx.player.y + 0.9, ctx.player.z);
        p.set(target.x, ground(target.x, target.z) + 1, target.z).lerp(from, 1 - k);
        p.y += Math.sin(k * Math.PI) * 0.9;
        const s = 0.6 + 0.4 * Math.sin(k * Math.PI);
        q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, k * 9 + i);
        sparks.setMatrixAt(n++, m.compose(p, q, size.setScalar(s)));
      }
    }
    sparks.count = n;
    sparks.instanceMatrix.needsUpdate = true;
  };

  const clipFor = (b: Penguin, i: number, speed: number, time: number): Clip => {
    switch (b.mode) {
      case 'emerge':
        return 'cry';
      case 'arrive':
      case 'slide':
        return 'slide';
      case 'ready':
        return 'ready';
      case 'joy':
        return 'happy';
      default:
        if (flock.winding?.index === i) return 'windup';
        if (i === pecker && time - at.peck < PECK_CLIP) return 'peck';
        if (speed > GLIDING && flock.onIce(b)) return 'slide';
        return speed > MOVING ? 'walk' : 'idle';
    }
  };

  const enter = (b: Penguin) => {
    if (b.mode === 'emerge') {
      play('cry', 0.42, b);
      throwSnow(b.x, b.z, 9, 2.4);
    } else if (b.mode === 'ready') play('cry', 0.3, b);
    else if (b.mode === 'slide' || b.mode === 'arrive') play('slide', 0.4, b);
    else if (b.mode === 'joy') play('happy', 0.4, b);
  };

  let prevTime = 0;
  let lastPeck = -Infinity;
  let pecker = -1;
  let spray = 0;
  view.onFrame((alpha) => {
    const time = ctx.clock.tick + alpha;
    const dt = Math.max(0, Math.min(0.1, (time - prevTime) * DT));
    prevTime = time;
    root.visible = flock.penguins.length > 0;
    if (!root.visible) return;
    const still = view.waiting();
    pecker = flock.winding?.index ?? pecker;
    if (at.peck !== lastPeck) {
      lastPeck = at.peck;
      const b = flock.penguins[pecker];
      if (b) play('peck', 0.6, b);
    }
    lane.visible = false;
    spray += dt;
    const puff = spray > 0.05;
    if (puff) spray = 0;

    flock.penguins.forEach((b, i) => {
      const bird = birds[i];
      if (b.mode === 'ready') {
        lane.visible = true;
        lane.position.set(b.x, ground(b.x, b.z) + LANE.lift, b.z);
        lane.rotation.y = Math.atan2(b.dirX, b.dirZ);
        lane.material.opacity = LANE.opacity * (0.6 + 0.4 * Math.sin(b.t * 0.5));
      }
      if (!bird) return;
      if (bird.mode !== b.mode) {
        bird.mode = b.mode;
        enter(b);
      }
      const dx = b.x - b.prevX;
      const dz = b.z - b.prevZ;
      const speed = still ? 0 : Math.hypot(dx, dz) / DT;
      const x = b.prevX + dx * alpha;
      const z = b.prevZ + dz * alpha;
      const rise = b.mode === 'emerge' ? 1 - Math.min(1, (b.t + alpha) / (EMERGE_TICKS * 0.6)) : 0;
      bird.root.position.set(x, ground(x, z) - rise, z);
      const clip = clipFor(b, i, speed, time);
      const toElf = Math.atan2(ctx.player.x - x, ctx.player.z - z);
      const heading =
        b.mode === 'ready' || b.mode === 'slide'
          ? Math.atan2(b.dirX, b.dirZ)
          : clip === 'walk' || clip === 'slide'
            ? Math.atan2(dx, dz)
            : b.mode === 'rest' && bird.root.visible
              ? bird.root.rotation.y
              : toElf;
      const k = bird.root.visible ? 1 - Math.exp(-TURN_RATE * dt) : 1;
      bird.root.rotation.y += wrap(heading - bird.root.rotation.y) * k;
      bird.root.visible = true;

      if (clip !== bird.clip) {
        const next = bird.actor.actions.get(clip);
        bird.action?.fadeOut(FADE);
        next?.reset().fadeIn(FADE).play();
        bird.action = next;
        bird.clip = clip;
      }
      const scale = LOOKS[i]?.scale ?? 1;
      if (bird.action) {
        bird.action.timeScale = clip === 'walk' ? Math.max(0.6, speed / (WALK_SPEED * scale)) : 1;
        // Poses that end in a moment of their own hold their last frame.
        if (clip === 'windup' || clip === 'peck') {
          bird.action.setLoop(THREE.LoopOnce, 1);
          bird.action.clampWhenFinished = true;
        }
      }
      bird.actor.mixer.update(dt);
      const glad = flock.state === 'friends' ? 1 : 0;
      bird.brows.forEach((o, side) => {
        o.rotation.set(0, (side === 0 ? 1 : -1) * GLAD_BROW * glad, 0);
      });

      if (clip === 'walk') {
        bird.walked += speed * dt;
        if (bird.walked > STEP_STRIDE) {
          bird.walked %= STEP_STRIDE;
          play('step', 0.16, b);
        }
      }
      if (clip === 'slide' && puff && speed > 1) throwSnow(x, z, 1, 1.1);
    });

    if (flock.state === 'friends') {
      if (gift) gift.visible = time - at.gift > SPARK_FLIGHT;
      if (text && !signGlad) {
        signGlad = true;
        text.map?.dispose();
        text.map = signTexture(true);
      }
    }
    drawSnow(dt);
    drawSparks(time);
  });

  const since = (tick: number) => ctx.clock.tick - tick;
  const attacking = () => flock.state === 'attacking';
  const aiming = () => attacking() && flock.penguins.some((b) => b.mode === 'ready');
  view.addIndicator({
    id: 'trukdis-13:points',
    text: () => t('hud.cheerPoints', { n: flock.points }),
    visible: () => flock.points > 0 && !attacking() && since(at.gift) >= JOY_TICKS,
  });
  view.addIndicator({
    id: 'trukdis-13:attack',
    text: () => t('hud.penguins', { n: giftCost(flock.points), total: flock.points }),
    visible: attacking,
  });
  view.addIndicator({
    id: 'trukdis-13:ready',
    text: () => t('hud.penguinReady'),
    visible: aiming,
  });
  view.addIndicator({
    id: 'trukdis-13:peck',
    text: () => t('hud.penguinPeck'),
    visible: () => attacking() && !aiming() && since(at.peck) < NOTICE,
  });
  view.addIndicator({
    id: 'trukdis-13:slide',
    text: () => t('hud.penguinSlide'),
    visible: () => attacking() && !aiming() && since(at.slide) < NOTICE,
  });
  view.addIndicator({
    id: 'trukdis-13:gift',
    text: () => t('hud.penguinGift', { from: flock.points + flock.given, to: flock.points }),
    visible: () => since(at.gift) < JOY_TICKS,
  });
}
