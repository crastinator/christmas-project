import * as THREE from 'three';
import { t } from '../../i18n';
import type { PlayerView, RuleViewContext } from '../../rules/rule';
import type { SimClock } from '../../sim/clock';
import { heightAt } from '../../world/height';
import type { WorldData } from '../../world/types';
import { KEY_PARTS, type GateLayout } from './logic';

/** What the rule shares with its view; times are simulation seconds. */
export interface GateState {
  held: Set<number>;
  /** When each part was picked up (its flight to the elf). */
  taken: Map<number, number>;
  unlockedAt: number | null;
  /** +1: the leaves swing towards the gate's +dir side (away from the elf), -1 the other way. */
  side: 1 | -1;
}

export interface GateViewSource {
  readonly world: WorldData;
  readonly player: PlayerView;
  readonly clock: SimClock;
  /** Whether a drift covers (x, z). */
  inDrift(x: number, z: number): boolean;
}

const PART_SCALE = 1.7;
/** Seconds a picked part flies up into the elf. */
const PICKUP_TIME = 0.5;
/** Unlock timeline (seconds after the key is turned). */
const FLY_END = 0.55;
const POP = [0.45, 0.7] as const;
const DROP = [0.7, 1.5] as const;
const SWING = [0.75, 1.55] as const;
const OPEN_ANGLE = (100 * Math.PI) / 180;
/** The "Vartai atverti!" note stays this long after the gate opens. */
const OPEN_NOTE = 4;
const PUFF_COUNT = 28;
/** Gate model (art/blender/kit.py): leaf hinges at x = ±0.46, the lock's and shackle's middles. */
const LEAF_HINGE = 0.46;
const LOCK_MIDDLE = 0.48;
const SHACKLE_MIDDLE = 0.6;

/** Puts the named part into a pivot at (x, y) of the gate and returns the pivot. */
function pivotAt(gate: THREE.Object3D, name: string, x: number, y: number): THREE.Group | null {
  const part = gate.getObjectByName(name);
  if (!part) return null;
  const pivot = new THREE.Group();
  pivot.name = `${name}_pivot`;
  pivot.position.set(x, y, 0);
  gate.add(pivot);
  pivot.add(part);
  part.position.x -= x;
  part.position.y -= y;
  return pivot;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const span = (a: number, [from, to]: readonly [number, number]): number =>
  clamp01((a - from) / (to - from));
const easeOut = (k: number): number => 1 - (1 - k) ** 3;
/** Ease out with a little overshoot: heavy iron leaves bounce on their hinges. */
const easeOutBack = (k: number): number => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;

export function showGate(
  view: RuleViewContext,
  src: GateViewSource,
  layout: GateLayout,
  state: GateState,
): void {
  const root = new THREE.Group();
  root.name = 'Key_Gate';
  view.addToWorld(root);
  view.addIndicator({
    id: 'key-parts',
    text: () => {
      if (state.unlockedAt !== null) return t('hud.keyGateOpen');
      if (state.held.size === KEY_PARTS) return t('hud.keyGateGo');
      return t('hud.keyParts', { n: state.held.size, total: KEY_PARTS });
    },
    visible: () => state.unlockedAt === null || src.clock.time - state.unlockedAt < OPEN_NOTE,
  });

  const ground = (x: number, z: number): number => heightAt(src.world, x, z);
  const elfAt = (lift: number, out: THREE.Vector3): THREE.Vector3 =>
    out.set(src.player.x, ground(src.player.x, src.player.z) + lift, src.player.z);

  let gate: THREE.Group | null = null;
  let leafL: THREE.Object3D | null = null;
  let leafR: THREE.Object3D | null = null;
  let lock: THREE.Object3D | null = null;
  let shackle: THREE.Object3D | null = null;
  const lockHome = new THREE.Vector3();
  const shackleHome = new THREE.Vector3();
  /** The lock's middle in world space: where the flying parts go. */
  const lockAt = new THREE.Vector3();
  const parts: THREE.Group[] = [];
  /** Copies of the three parts that fly from the elf into the lock. */
  const fliers: THREE.Group[] = [];
  const puff = snowPuff();
  root.add(puff.points);

  view.withModels(({ kit }) => {
    gate = kit.compact('Gate', ['Gate_Door_L', 'Gate_Door_R', 'Gate_Lock', 'Gate_Shackle']);
    const { x, z, dirX, dirZ, kind } = layout.gate;
    gate.position.set(x, ground(x, z), z);
    gate.rotation.y = Math.atan2(dirX, dirZ);
    // A house doorway is wider: stretch across, but keep x and z alike so the leaves turn true.
    if (kind === 'door') gate.scale.set(1.75, 1.3, 1.75);
    // The optimised kit centres every node on its mesh: turn the parts about their real
    // hinges (the leaves' pillar edges) and middles instead (art/blender/kit.py).
    leafL = pivotAt(gate, 'Gate_Door_L', -LEAF_HINGE, 0);
    leafR = pivotAt(gate, 'Gate_Door_R', LEAF_HINGE, 0);
    lock = pivotAt(gate, 'Gate_Lock', 0, LOCK_MIDDLE);
    shackle = pivotAt(gate, 'Gate_Shackle', 0, SHACKLE_MIDDLE);
    if (lock) lockHome.copy(lock.position);
    if (shackle) shackleHome.copy(shackle.position);
    root.add(gate);
    gate.updateMatrixWorld(true);
    lockAt.set(0, 0.45, 0);
    gate.localToWorld(lockAt);
    root.worldToLocal(lockAt);
    layout.parts.forEach((p, i) => {
      const part = kit.compact(`Key_Part_${i + 1}`);
      part.position.set(p.x, partHeight(p.x, p.z), p.z);
      part.scale.setScalar(PART_SCALE);
      parts.push(part);
      root.add(part);
      const flier = kit.compact(`Key_Part_${i + 1}`);
      flier.visible = false;
      fliers.push(flier);
      root.add(flier);
    });
  });

  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  let lastTime = src.clock.time;
  view.onFrame(() => {
    const now = src.clock.time;
    const dt = Math.max(0, now - lastTime);
    lastTime = now;
    parts.forEach((part, i) => {
      updatePart(part, i, now);
    });
    puff.update(dt);
    if (!gate) return;
    const a = state.unlockedAt === null ? -1 : now - state.unlockedAt;
    updateFliers(a, now);
    updateLock(a);
    const swing = a < 0 ? 0 : easeOutBack(span(a, SWING)) * OPEN_ANGLE;
    if (leafL) leafL.rotation.y = -state.side * swing;
    if (leafR) leafR.rotation.y = state.side * swing;
    if (a >= SWING[0] && !puff.started) {
      const { x, z, dirX, dirZ } = layout.gate;
      const s = gate.scale.x;
      puff.start(x, ground(x, z) + 1.55 * gate.scale.y, z, dirZ * 0.58 * s, -dirX * 0.58 * s);
    }
  });

  // Tight layouts can leave a part on a drift; keep it visible above the mound.
  function partHeight(x: number, z: number): number {
    return ground(x, z) + (src.inDrift(x, z) ? 0.45 : 0.12);
  }

  /** Waiting parts spin in place; a picked one hops up into the elf and is gone. */
  function updatePart(part: THREE.Group, i: number, now: number): void {
    const p = layout.parts[i];
    if (!p) return;
    const takenAt = state.taken.get(i);
    const base = partHeight(p.x, p.z);
    if (takenAt === undefined || !state.held.has(i)) {
      part.visible = true;
      part.position.set(p.x, base + Math.sin(now * 3 + i) * 0.05, p.z);
      part.rotation.y = now * 2 + i;
      part.scale.setScalar(PART_SCALE);
      return;
    }
    const k = (now - takenAt) / PICKUP_TIME;
    part.visible = k < 1;
    if (k >= 1) return;
    from.set(p.x, base, p.z);
    elfAt(0.75, to);
    part.position.lerpVectors(from, to, easeOut(k));
    part.position.y += Math.sin(Math.PI * k) * 0.9;
    part.rotation.y = now * 2 + i + k * 14;
    part.scale.setScalar(PART_SCALE * (1 + 0.5 * Math.sin(Math.PI * k)) * (1 - k * k));
  }

  /** The three parts rise from the elf, circle once and fly together into the lock. */
  function updateFliers(a: number, now: number): void {
    fliers.forEach((f, i) => {
      f.visible = a >= 0 && a < FLY_END;
      if (!f.visible) return;
      const k = a / FLY_END;
      const turn = (i / KEY_PARTS) * Math.PI * 2 + k * Math.PI * 2;
      const ring = 0.45 * (1 - k);
      elfAt(1.05, from);
      f.position.lerpVectors(from, lockAt, easeOut(k));
      f.position.x += Math.cos(turn) * ring;
      f.position.z += Math.sin(turn) * ring;
      f.position.y += Math.sin(Math.PI * k) * 0.5;
      f.rotation.set(0, now * 9 + i, k * Math.PI);
      f.scale.setScalar(PART_SCALE * (1.1 - 0.6 * k));
    });
  }

  /** The lock glows a beat, its shackle pops, then lock and chain drop away. */
  function updateLock(a: number): void {
    if (!lock || !shackle) return;
    if (a < 0) {
      lock.visible = shackle.visible = true;
      lock.position.copy(lockHome);
      shackle.position.copy(shackleHome);
      lock.rotation.set(0, 0, 0);
      shackle.rotation.set(0, 0, 0);
      lock.scale.setScalar(1);
      shackle.scale.setScalar(1);
      return;
    }
    const pop = span(a, POP);
    const pulse = 1 + 0.25 * Math.sin(Math.PI * pop);
    const drop = span(a, DROP);
    const fall = Math.min(1, drop * 1.6);
    const shrink = clamp01((drop - 0.55) / 0.45);
    const scale = pulse * (1 - shrink);
    lock.visible = shackle.visible = drop < 1;
    lock.scale.setScalar(scale);
    shackle.scale.setScalar(scale);
    // The lock hangs this high: it lands on the ground and tips over.
    const y = -(LOCK_MIDDLE - 0.12) * fall * fall;
    lock.position.set(lockHome.x, lockHome.y + y, lockHome.z);
    lock.rotation.x = state.side * 1.2 * fall;
    shackle.position.set(shackleHome.x, shackleHome.y + 0.12 * easeOut(pop) + y, shackleHome.z);
    shackle.rotation.set(state.side * 1.2 * fall, 0, 0.5 * pop);
  }
}

/** A small burst of snow shaken off both pillar caps as the leaves swing. */
function snowPuff(): {
  points: THREE.Points;
  started: boolean;
  start(x: number, y: number, z: number, offX: number, offZ: number): void;
  update(dt: number): void;
} {
  const pos = new Float32Array(PUFF_COUNT * 3);
  const vel = new Float32Array(PUFF_COUNT * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const material = new THREE.PointsMaterial({
    size: 0.09,
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const points = new THREE.Points(g, material);
  points.name = 'Gate_Snow';
  points.visible = false;
  points.frustumCulled = false;
  let age = -1;
  const puff = {
    points,
    started: false,
    start(x: number, y: number, z: number, offX: number, offZ: number): void {
      puff.started = true;
      age = 0;
      points.visible = true;
      for (let i = 0; i < PUFF_COUNT; i++) {
        const s = i % 2 ? 1 : -1;
        // A fixed spray (no randomness in the view either): golden-angle directions.
        const a = i * 2.399963;
        const r = 0.35 + (0.65 * ((i * 7) % 11)) / 10;
        pos.set([x + s * offX, y, z + s * offZ], i * 3);
        vel.set([Math.cos(a) * r, 0.9 + (0.5 * ((i * 5) % 7)) / 6, Math.sin(a) * r], i * 3);
      }
    },
    update(dt: number): void {
      if (age < 0) return;
      age += dt;
      for (let i = 0; i < PUFF_COUNT * 3; i += 3) {
        vel[i + 1] = (vel[i + 1] ?? 0) - 3.2 * dt;
        pos[i] = (pos[i] ?? 0) + (vel[i] ?? 0) * dt;
        pos[i + 1] = (pos[i + 1] ?? 0) + (vel[i + 1] ?? 0) * dt;
        pos[i + 2] = (pos[i + 2] ?? 0) + (vel[i + 2] ?? 0) * dt;
      }
      const attr = g.getAttribute('position');
      attr.needsUpdate = true;
      material.opacity = 0.9 * clamp01(1 - age / 0.9);
      if (age > 0.9) {
        age = -1;
        points.visible = false;
      }
    },
  };
  return puff;
}
