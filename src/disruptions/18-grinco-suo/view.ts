import * as THREE from 'three';
import { Howl } from 'howler';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import { disposeTree } from '../../render/dispose';
import { type Actor, actorLoader } from '../../render/kit';
import { groundHeight } from '../../render/levelView';
import type { RuleContext } from '../../rules/rule';
import { type Dog, GRAB_TICKS, HAPPY_TICKS } from './logic';

const loadDog = actorLoader('dog.glb');

/** The model is built at full size; in the game it stands about waist-high to the elf. */
const DOG_SCALE = 0.68;
/** The elf's left boot bone (art/blender/elf.py): hidden while the dog has the boot. */
const ELF_BOOT = 'LeftBoot';
/** Below the jaw bone, in its space: where the boot sits in the mouth. */
const MOUTH = new THREE.Vector3(0, -0.15, 0);
/** Steps the boot stays in the mouth while the drop clip plays. */
const DROP_HOLD = 15;
/** Steps the grab clip plays before the hop. */
const GRAB_CLIP = 14;
const DROP_CLIP = 30;
/** HUD notices stay this many steps. */
const NOTICE = 120;
/** While resting and standing it sits, then stands for a while, every this many steps. */
const REST_POSE_CYCLE = 600;
/** m/s the clips were keyed for. */
const CLIP_SPEED = { walk: 1.5, sniff: 1.5, run: 4.5 } as const;
/** Faster than this it runs; slower than MOVING it stands. */
const RUNNING = 2.6;
const MOVING = 0.1;
const FADE = 0.14;
/** 1/s: how quickly the body turns to its heading and the head to the elf. */
const TURN_RATE = 11;
const LOOK_RATE = 6;
/** The head turns to the elf within this distance, at most LOOK_MAX radians. */
const LOOK_DISTANCE = 2.5;
const LOOK_MAX = 0.9;
/** Metres between two paw sounds; steps between sniffs and tag jingles. */
const PAW_STRIDE = 0.48;
const SNIFF_EVERY = 165;
const TAG_EVERY = 32;
/** Farther than this from the elf it is not heard. */
const HEARING = 10;
const PRINT_LIFT = 0.015;
const PRINT_SPREAD = 0.09;
const MAX_PRINTS = 56;
/** A sock print is smaller and rounder than a boot print. */
const SOCK_PRINT = new THREE.Vector3(0.67, 1, 0.72);
const BOOT_PRINT = new THREE.Vector3(1, 1, 1);
/** Projected boot beyond this (NDC) is off screen: the HUD points to it. */
const EDGE_X = 0.95;
const EDGE_Y = 0.94;
const ARROWS = ['→', '↗', '↑', '↖', '←', '↙', '↓', '↘'] as const;

type Clip = 'idle' | 'walk' | 'sniff' | 'run' | 'ready' | 'grab' | 'hop' | 'drop' | 'sit' | 'happy';
type Cue = 'bark' | 'sniff' | 'paw' | 'tag' | 'happy';

/** Sprites of public/audio/dog.mp3 (art/audio/dog.py): start and length in ms. */
const SPRITES: Record<Cue, [number, number]> = {
  bark: [0, 400],
  sniff: [500, 300],
  paw: [1000, 220],
  tag: [1500, 350],
  happy: [2000, 450],
};

function clipFor(dog: Dog, speed: number, elfDistance: number): Clip {
  switch (dog.state) {
    case 'stealing': {
      const since = dog.since('grab');
      if (since < GRAB_TICKS) return since < GRAB_CLIP ? 'grab' : 'hop';
      return speed > MOVING ? 'run' : 'idle';
    }
    case 'waiting':
      return dog.since('drop') < DROP_CLIP ? 'drop' : 'sit';
    case 'resting': {
      const since = dog.since('return');
      if (since < HAPPY_TICKS) return 'happy';
      // Coming back to the elf it walks; trotting about near him it sniffs the snow.
      if (speed > MOVING) return elfDistance > LOOK_DISTANCE * 2 ? 'walk' : 'sniff';
      return since % REST_POSE_CYCLE < REST_POSE_CYCLE / 2 ? 'idle' : 'sit';
    }
    case 'following':
      if (dog.warning) return 'ready';
      return speed > RUNNING ? 'run' : speed > MOVING ? 'sniff' : 'idle';
    default:
      return 'sit';
  }
}

/** The head turns to the elf only when there is a reason: he comes close, or takes the boot back. */
function watchesElf(dog: Dog, speed: number, elfDistance: number): boolean {
  if (dog.state === 'resting' && dog.since('return') < HAPPY_TICKS) return true;
  if (speed > MOVING || elfDistance > LOOK_DISTANCE) return false;
  return dog.state === 'waiting' || dog.state === 'resting' || dog.warning;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function isUnder(o: THREE.Object3D, ancestor: THREE.Object3D | null): boolean {
  for (let p = o.parent; p; p = p.parent) if (p === ancestor) return true;
  return false;
}

export function setupDogView(ctx: RuleContext, dog: Dog): void {
  const view = ctx.view;
  if (!view) return;
  const root = new THREE.Group();
  root.name = 'Grinch_Dog';
  root.visible = false;
  view.addToWorld(root);
  const boot = new THREE.Group();
  boot.name = 'Grinch_Dog_Boot';
  boot.visible = false;
  view.addToWorld(boot);
  const prints = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.07, 10).scale(1, 1.7, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x4c5a70,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    }),
    MAX_PRINTS,
  );
  prints.name = 'Elf_Footprints';
  prints.frustumCulled = false;
  prints.count = 0;
  view.addToWorld(prints);
  const audio = new Howl({ src: [`${import.meta.env.BASE_URL}audio/dog.mp3`], sprite: SPRITES });

  let actor: Actor | null = null;
  let disposed = false;
  let foot: THREE.Object3D | undefined;
  let head: THREE.Object3D | undefined;
  /** The head as the clips left it, without the turn to the elf. */
  const headPose = new THREE.Quaternion();
  let jaw: THREE.Object3D | undefined;
  let action: THREE.AnimationAction | undefined;
  /** The camera the boot was last drawn with; rules get no camera of their own. */
  let camera: THREE.Camera | null = null;
  loadDog()
    .then((model) => {
      if (disposed) {
        model.dispose();
        return;
      }
      actor = model;
      model.scene.scale.setScalar(DOG_SCALE);
      root.add(model.scene);
      head = model.scene.getObjectByName('Head');
      if (head) headPose.copy(head.quaternion);
      jaw = model.scene.getObjectByName('Jaw');
      const shoe = model.scene.getObjectByName('LooseBoot');
      if (!shoe) return;
      boot.add(shoe);
      shoe.traverse((o) => {
        o.frustumCulled = false;
        o.onBeforeRender = (_renderer, _scene, cam) => {
          camera = cam;
        };
      });
    })
    .catch((err: unknown) => {
      // Without the model the curse still works; only the dog and the boot are not drawn.
      console.warn('Dog model failed to load', err);
    });

  const showElfBoot = (on: boolean) => {
    const world = root.parent;
    if (!foot || !isUnder(foot, world)) foot = world?.getObjectByName(ELF_BOOT);
    foot?.scale.setScalar(on ? 1 : 0.001);
  };
  ctx.own(() => {
    disposed = true;
    showElfBoot(true);
    audio.unload();
    actor?.dispose();
    disposeTree(boot);
    disposeTree(prints);
  });

  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const parentTurn = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const axis = new THREE.Vector3();
  const ground = (x: number, z: number) => groundHeight(ctx.world, x, z);

  const project = (o: THREE.Object3D): THREE.Vector3 | null =>
    camera ? o.getWorldPosition(pos).project(camera) : null;
  const play = (cue: Cue, volume: number) => {
    const distance = Math.hypot(ctx.player.x - dog.x, ctx.player.z - dog.z);
    if (distance > HEARING || audio.state() !== 'loaded') return;
    audio.volume(volume * (1 - distance / HEARING) ** 2);
    const id = audio.play(cue);
    const screen = project(root);
    if (screen) audio.stereo(Math.max(-1, Math.min(1, screen.x)) * 0.6, id);
  };

  let prevTime = 0;
  let walked = 0;
  let lastSniff = 0;
  let lastTag = 0;
  let look = 0;
  let arrow = '';

  const drawPrints = () => {
    let n = 0;
    for (const print of dog.tracks) {
      // Facing +z his left foot (-1) is on +x.
      const side = -print.side * PRINT_SPREAD;
      const x = print.x + Math.cos(print.yaw) * side;
      const z = print.z - Math.sin(print.yaw) * side;
      turn.setFromAxisAngle(up, print.yaw);
      pos.set(x, ground(x, z) + PRINT_LIFT, z);
      prints.setMatrixAt(n++, matrix.compose(pos, turn, print.sock ? SOCK_PRINT : BOOT_PRINT));
    }
    prints.count = n;
    prints.instanceMatrix.needsUpdate = true;
  };

  /** Turns the head bone about the world's up axis, on top of what the clip did. */
  const turnHead = (yaw: number) => {
    if (!head?.parent) return;
    head.parent.getWorldQuaternion(parentTurn);
    axis.copy(up).applyQuaternion(parentTurn.invert());
    head.quaternion.premultiply(turn.setFromAxisAngle(axis, yaw));
    head.updateWorldMatrix(false, true);
  };

  const placeBoot = () => {
    boot.visible = dog.bootless;
    arrow = '';
    if (!dog.bootless) return;
    const dropped = dog.boot;
    if (jaw && (!dropped || dog.since('drop') < DROP_HOLD)) {
      jaw.localToWorld(pos.copy(MOUTH));
      root.parent?.worldToLocal(pos);
      boot.position.copy(pos);
      boot.rotation.set(0, root.rotation.y + Math.PI / 2, 0);
    } else if (dropped) {
      boot.position.set(dropped.x, ground(dropped.x, dropped.z) + PRINT_LIFT, dropped.z);
      boot.rotation.set(0, root.rotation.y + 0.6, 0);
    }
    const screen = project(boot);
    if (screen && (Math.abs(screen.x) > EDGE_X || Math.abs(screen.y) > EDGE_Y)) {
      const octant = Math.round((Math.atan2(screen.y, screen.x) * 4) / Math.PI);
      arrow = ARROWS[(octant + 8) % 8] ?? '';
    }
  };

  /** A new grab or return since the last frame: its steps-since went down. */
  const seen = { grab: Infinity, return: Infinity };
  const happened = (event: 'grab' | 'return') => {
    const since = dog.since(event);
    const fresh = since < seen[event];
    seen[event] = since;
    return fresh;
  };

  view.onFrame((alpha) => {
    const time = ctx.clock.tick + alpha;
    const dt = Math.max(0, Math.min(0.1, (time - prevTime) * DT));
    prevTime = time;
    if (happened('grab')) play('bark', 0.48);
    if (happened('return')) play('happy', 0.34);
    showElfBoot(!(actor && dog.bootless));
    drawPrints();
    if (!actor || dog.state === 'away') return;

    const dx = dog.x - dog.previous.x;
    const dz = dog.z - dog.previous.z;
    // While another rule has the stage his last step stays in `previous`, but he stands.
    const speed = view.waiting() ? 0 : Math.hypot(dx, dz) / DT;
    const x = dog.previous.x + dx * alpha;
    const z = dog.previous.z + dz * alpha;
    const elfDistance = Math.hypot(ctx.player.x - x, ctx.player.z - z);
    const toElf = Math.atan2(ctx.player.x - x, ctx.player.z - z);
    root.position.set(x, ground(x, z), z);
    const happy = dog.state === 'resting' && dog.since('return') < HAPPY_TICKS;
    // The body faces where it goes; standing, it keeps its heading unless it is greeting the elf.
    const heading = speed > MOVING ? Math.atan2(dx, dz) : happy || !root.visible ? toElf : null;
    if (heading !== null) {
      const k = root.visible ? 1 - Math.exp(-TURN_RATE * dt) : 1;
      root.rotation.y += wrap(heading - root.rotation.y) * k;
    }
    root.visible = true;

    // The mixer writes a bone only when its value changes: left turned, the head would keep turning.
    head?.quaternion.copy(headPose);
    const clip = clipFor(dog, speed, elfDistance);
    const next = actor.actions.get(clip);
    if (next && next !== action) {
      action?.fadeOut(FADE);
      next.reset().fadeIn(FADE).play();
      action = next;
    }
    if (action) {
      const keyed = clip === 'walk' || clip === 'sniff' || clip === 'run' ? CLIP_SPEED[clip] : 0;
      action.timeScale = keyed ? Math.max(0.5, speed / keyed) : 1;
    }
    actor.mixer.update(dt);
    if (head) headPose.copy(head.quaternion);
    root.updateWorldMatrix(true, true);
    const lookAt = watchesElf(dog, speed, elfDistance)
      ? Math.max(-LOOK_MAX, Math.min(LOOK_MAX, wrap(toElf - root.rotation.y)))
      : 0;
    look += (lookAt - look) * (1 - Math.exp(-LOOK_RATE * dt));
    turnHead(look);

    walked += speed * dt;
    if (walked > PAW_STRIDE) {
      walked %= PAW_STRIDE;
      play('paw', 0.16);
      if (clip === 'run' && time - lastTag > TAG_EVERY) {
        play('tag', 0.1);
        lastTag = time;
      }
    }
    if (clip === 'sniff' && time - lastSniff > SNIFF_EVERY) {
      play('sniff', 0.24);
      lastSniff = time;
    }
    placeBoot();
  });

  view.addIndicator({
    id: 'trukdis-18:close',
    text: () => t('hud.dogClose'),
    visible: () => dog.warning,
  });
  view.addIndicator({
    id: 'trukdis-18:grabbed',
    text: () => t('hud.bootGrabbed'),
    visible: () => dog.bootless && dog.since('grab') < NOTICE,
  });
  view.addIndicator({
    id: 'trukdis-18:direction',
    text: () => (arrow ? `${t('hud.bootless')} ${arrow}` : t('hud.bootUnseen')),
    visible: () => dog.bootless && (arrow !== '' || !actor),
  });
  view.addIndicator({
    id: 'trukdis-18:returned',
    text: () => t('hud.bootReturned'),
    visible: () => dog.since('return') < NOTICE,
  });
}
