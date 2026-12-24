import * as THREE from 'three';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import { loadModels, type Kit } from '../../render/kit';
import { FIR_SCALE, groundHeight, treeMatrix } from '../../render/levelView';
import { hashNoise } from '../../render/noise';
import type { RuleContext, RuleViewContext } from '../../rules/rule';
import { heightAt } from '../../world/height';
import { smoothstep } from '../../world/shared';
import { IceChips } from './chips';
import { frostedFirMaterial, growingIceMaterial, IcedFirs, iceMaterial } from './iceMaterial';
import {
  FREEZE_TICKS,
  NEEDLE_RANGE,
  NEEDLE_SPEED,
  NEEDLES,
  STUN_TICKS,
  type IceSpell,
} from './logic';

/** Needles fly at the elf's chest. */
const NEEDLE_Y = 0.7;
/** Forest models by TreeSpawn.variant: the green spruce and the same one as ice. */
const VARIANTS = ['A', 'B', 'C'] as const;
/** The needles wait at this share of a small tree's height, and rise to NEEDLE_Y on this way. */
const LOADED_UP = 0.6;
const RISE = 0.9;
/** The ice reaches the top at this share of the freeze; the needles grow from the other one on. */
const ICED_AT = 0.85;
const NEEDLES_FROM = 0.4;
/** Metres from the trunk where the needles wait to be shot. */
const LOADED_AT = 0.62;
/** Metres before the end of its flight where a needle starts to dip into the snow. */
const DIP = 1.1;
/** Seconds a needle stays stuck in the snow. */
const STUCK_TIME = 1.6;
/** Seconds before the ice falls off that it starts to rattle. */
const RATTLE = 0.6;
const TRAIL = 1.1;

export interface SpellHits {
  /** The HUD says a needle hit. */
  notice: () => boolean;
  /** Ticks the elf stays frozen to the spot. */
  held: () => number;
}

interface Flight {
  x: number;
  y: number;
  z: number;
  yaw: number;
  flown: number;
}

export function setupSpellView(ctx: RuleContext, spell: IceSpell, hits: SpellHits): void {
  const view = ctx.view;
  if (!view) return;
  view.addIndicator({ id: 'trukdis-11:hit', text: () => t('hud.needleHit'), visible: hits.notice });
  let off = false;
  ctx.own(() => {
    off = true;
  });
  void loadModels(import.meta.env.BASE_URL).then(
    ({ kit }) => {
      if (!off) buildSpellView(ctx, view, kit, spell, hits);
    },
    () => {
      // The app reports a failed kit load; the simulation still fires its needles.
    },
  );
}

function buildSpellView(
  ctx: RuleContext,
  view: RuleViewContext,
  kit: Kit,
  spell: IceSpell,
  hits: SpellHits,
): void {
  const own = <T extends { dispose(): void }>(resource: T): T => {
    ctx.own(() => {
      resource.dispose();
    });
    return resource;
  };
  const floorAt = (x: number, z: number): number =>
    Math.max(groundHeight(ctx.world, x, z), heightAt(ctx.world, x, z));
  const count = Math.max(1, spell.trees.length);
  /** Height and widest radius of the forest models; the smallest is half the tallest. */
  const sizes = VARIANTS.map((v) => {
    const body = kit.instanced(`Fir_${v}`).body;
    body.computeBoundingBox();
    const { min, max } = body.boundingBox ?? new THREE.Box3();
    return { height: max.y, radius: Math.max(max.x, -min.x, max.z, -min.z) };
  });
  const ice = own(iceMaterial());
  const instanced = (asset: string, n: number): THREE.InstancedMesh => {
    const mesh = own(new THREE.InstancedMesh(kit.instanced(asset).body, ice, n));
    mesh.name = `Ice_Spell_${asset}`;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    view.addToWorld(mesh);
    return mesh;
  };
  const forest = (prefix: string, material: THREE.Material, growing: boolean): IcedFirs[] =>
    VARIANTS.map((v) => {
      const firs = own(
        new IcedFirs(kit.instanced(`${prefix}_${v}`).body, material, count, growing),
      );
      firs.mesh.name = `Ice_Spell_${prefix}_${v}`;
      view.addToWorld(firs.mesh);
      return firs;
    });
  const green = forest('Fir', own(frostedFirMaterial()), false);
  const iced = forest('Ice_Fir', own(growingIceMaterial()), true);
  const needles = instanced('Ice_Needle', count * NEEDLES * 2);
  const grip = instanced('Ice_Grip', 1);

  const glint = own(iceMaterial());
  glint.emissive.set(0xbfe9ff);
  glint.emissiveIntensity = 0.3;
  const chips = new IceChips(kit.instanced('Ice_Chip').body, glint, floorAt);
  chips.mesh.name = 'Ice_Spell_Chips';
  own(chips.mesh);
  view.addToWorld(chips.mesh);

  // A trail thins out behind each needle: the cone's wide end is at the needle's middle.
  const trailGeometry = own(
    new THREE.ConeGeometry(0.06, 1, 5, 1, true).rotateZ(Math.PI / 2).translate(-0.5, 0, 0),
  );
  const trailMaterial = own(
    new THREE.MeshBasicMaterial({
      color: 0xd8f3ff,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  const trails = own(new THREE.InstancedMesh(trailGeometry, trailMaterial, count * NEEDLES));
  trails.name = 'Ice_Spell_Trails';
  trails.frustumCulled = false;
  trails.count = 0;
  view.addToWorld(trails);

  // The rule draws its spruces itself for as long as the spell is on them.
  const shown = spell.trees.map((tr) => view.hideTree(tr.index));
  const stood = spell.trees.map((tr) => {
    const tree = ctx.world.trees[tr.index];
    const variant = tree?.variant ?? 0;
    const size = sizes[variant] ?? { height: 0, radius: 0 };
    const scale = (tree?.scale ?? 1) * FIR_SCALE;
    return {
      x: tr.x,
      z: tr.z,
      variant,
      matrix: tree ? treeMatrix(ctx.world, tree) : new THREE.Matrix4(),
      height: size.height * scale,
      radius: size.radius * scale,
      ground: groundHeight(ctx.world, tr.x, tr.z),
    };
  });
  /** The height where a tree's needle waits at (x, z): among its boughs, and out of the hillside. */
  const loadedAt = (at: { height: number; ground: number }, x: number, z: number): number =>
    Math.max(at.ground + Math.min(NEEDLE_Y, LOADED_UP * at.height), floorAt(x, z) + 0.1);
  const seen = spell.trees.map((tr) => ({
    thaws: tr.thaws,
    volleys: tr.volleys,
    firedAt: -Infinity,
  }));
  let flights = new Map<number, Flight>();
  let stuck: { at: Flight; start: number }[] = [];
  /** The elf at the last two ticks, to draw his ice where he is drawn. */
  const elf = { x: ctx.player.x, z: ctx.player.z, prevX: ctx.player.x, prevZ: ctx.player.z };
  /** The rule's own steps: they stop while another rule has the stage, the clock does not. */
  let steps = 0;
  ctx.onTick(() => {
    steps++;
    elf.prevX = elf.x;
    elf.prevZ = elf.z;
    elf.x = ctx.player.x;
    elf.z = ctx.player.z;
  }, 'post');
  let wasHeld = false;

  const m = new THREE.Matrix4();
  const bend = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const e = new THREE.Euler(0, 0, 0, 'YZX');
  const putNeedle = (f: Flight, pitch: number, roll: number, size: number): void => {
    if (needles.count >= count * NEEDLES * 2) return;
    q.setFromEuler(e.set(roll, f.yaw, pitch));
    needles.setMatrixAt(
      needles.count++,
      m.compose(p.set(f.x, f.y, f.z), q, s.set(size, size, size)),
    );
  };

  view.onFrame((frame) => {
    const now = (ctx.clock.tick + frame) * DT;
    // Waiting for another rule, everything of the spell holds still at its last step.
    const alpha = view.waiting() ? 1 : frame;
    const own = (steps + alpha) * DT;
    const few = view.lowDetail();
    for (const f of [...green, ...iced]) f.begin();
    needles.count = 0;
    trails.count = 0;
    chips.begin(now);
    const x = elf.prevX + (elf.x - elf.prevX) * alpha;
    const z = elf.prevZ + (elf.z - elf.prevZ) * alpha;

    spell.trees.forEach((tr, i) => {
      const at = stood[i];
      const was = seen[i];
      if (!at || !was) return;
      const freeze =
        tr.state === 'freezing' ? Math.min(1, 1 - (tr.left - alpha) / FREEZE_TICKS) : 0;
      const frozen = tr.state === 'frozen';
      if (tr.thaws !== was.thaws) {
        was.thaws = tr.thaws;
        chips.burst({
          x: tr.x,
          y: at.ground,
          z: tr.z,
          height: at.height,
          radius: at.radius,
          count: few ? 10 : 34,
          start: now,
        });
      }
      if (tr.volleys !== was.volleys) {
        was.volleys = tr.volleys;
        was.firedAt = now;
        chips.burst({
          x: tr.x,
          y: at.ground + 0.2 * at.height,
          z: tr.z,
          height: 0.5 * at.height,
          radius: 0.9 * at.radius,
          count: few ? 4 : 14,
          start: now,
        });
      }
      if (tr.state === 'calm') {
        // The spell is off: the forest's own tree again (a second call does nothing).
        shown[i]?.();
        return;
      }

      // It shivers harder and harder, jerks as it fires, and rattles before the ice falls off.
      const rest = frozen ? (tr.left - alpha) * DT : Infinity;
      const shiver = freeze > 0 ? 0.02 + 0.05 * freeze : rest < RATTLE ? 0.03 : 0;
      const since = now - was.firedAt;
      const kick = since < 0.6 ? Math.exp(-since * 7) * Math.cos(since * 24) : 0;
      q.setFromEuler(
        e.set(Math.sin(own * 63 + i) * shiver, 0, Math.cos(own * 51 + i * 2) * shiver),
      );
      bend.compose(p.set(0, 0, 0), q, s.set(1 + 0.12 * kick, 1 - 0.16 * kick, 1 + 0.12 * kick));
      m.multiplyMatrices(at.matrix, bend);
      const grown = frozen ? 1 : smoothstep(0, ICED_AT, freeze);
      if (grown < 1) green[at.variant]?.add(m, grown);
      if (grown > 0) iced[at.variant]?.add(m, grown);

      // The needles grow out of the branches, one of them already following the elf.
      const load = smoothstep(NEEDLES_FROM, 1, freeze);
      if (load > 0) {
        const aim = Math.atan2(z - tr.z, x - tr.x);
        for (let k = 0; k < NEEDLES; k++) {
          const a = aim + (k * 2 * Math.PI) / NEEDLES;
          const d = LOADED_AT * (0.6 + 0.4 * load);
          const f = {
            x: tr.x + Math.cos(a) * d,
            y: 0,
            z: tr.z + Math.sin(a) * d,
            yaw: -a,
            flown: 0,
          };
          f.y = loadedAt(at, f.x, f.z) + Math.sin(own * 70 + k) * 0.015;
          putNeedle(f, 0, 0, load);
        }
      }
      // Asleep, an enchanted spruce glints now and then.
      if (tr.state === 'idle' && !few) {
        for (let k = 0; k < 6; k++) {
          const twinkle = Math.sin(now * 2.2 + hashNoise(i * 13 + k) * 40);
          if (twinkle < 0.55) continue;
          const up = 0.15 + k * 0.17;
          const a = hashNoise(i * 31 + k) * Math.PI * 2;
          const d = 1.18 * at.radius * (1.08 - up);
          p.set(tr.x + Math.cos(a) * d, at.ground + up * 0.93 * at.height, tr.z + Math.sin(a) * d);
          chips.add(p, (twinkle - 0.55) * 1.5, now * 2 + k);
        }
      }
    });

    const flying = new Map<number, Flight>();
    for (const n of spell.needles) {
      const back = (1 - alpha) * NEEDLE_SPEED * DT;
      // It leaves from where it waited, so it never jumps back into the tree.
      const flown = Math.max(LOADED_AT, n.flown - back);
      const f: Flight = {
        x: n.fromX + n.dx * flown,
        y: 0,
        z: n.fromZ + n.dz * flown,
        yaw: -Math.atan2(n.dz, n.dx),
        flown,
      };
      const dip = smoothstep(NEEDLE_RANGE - DIP, NEEDLE_RANGE, flown);
      const from = stood.find((at) => at.x === n.fromX && at.z === n.fromZ);
      const floor = floorAt(f.x, f.z);
      const chest = floor + NEEDLE_Y;
      const start = from
        ? loadedAt(from, n.fromX + n.dx * LOADED_AT, n.fromZ + n.dz * LOADED_AT)
        : chest;
      const y = THREE.MathUtils.lerp(start, chest, smoothstep(LOADED_AT, LOADED_AT + RISE, flown));
      f.y = THREE.MathUtils.lerp(y, floor + 0.16, dip);
      flying.set(n.id, f);
      putNeedle(f, -0.8 * dip, own * 14 + n.id, 1);
      const length = Math.min(TRAIL, flown - LOADED_AT) * (1 - dip);
      if (!few && length > 0.05) {
        q.setFromEuler(e.set(0, f.yaw, 0));
        trails.setMatrixAt(
          trails.count++,
          m.compose(p.set(f.x, f.y, f.z), q, s.set(length + 0.2, 1, 1)),
        );
      }
    }
    // Needles that are gone: at the end of their way they stick in the snow, else they shatter.
    for (const [id, f] of flights) {
      if (flying.has(id)) continue;
      if (f.flown > NEEDLE_RANGE - 0.4) {
        f.y = floorAt(f.x, f.z) + 0.16;
        stuck.push({ at: f, start: now });
      } else {
        chips.burst({ ...f, height: 0.1, radius: 0.05, count: few ? 3 : 8, start: now });
      }
    }
    flights = flying;
    stuck = stuck.filter((n) => now - n.start < STUCK_TIME);
    for (const n of stuck) {
      putNeedle(n.at, -0.8, 0, 1 - smoothstep(STUCK_TIME * 0.6, STUCK_TIME, now - n.start));
    }

    const held = hits.held();
    grip.count = 0;
    if (held > 0) {
      const age = (STUN_TICKS - held + alpha) * DT;
      const left = (held - alpha) * DT;
      const size = smoothstep(0, 0.12, age);
      const rattle = left < 0.25 ? Math.sin(own * 80) * 0.02 : 0;
      grip.count = 1;
      grip.setMatrixAt(
        0,
        m.compose(p.set(x + rattle, ctx.player.y, z), q.identity(), s.set(size, size, size)),
      );
    } else if (wasHeld) {
      chips.burst({
        x,
        y: ctx.player.y,
        z,
        height: 0.6,
        radius: 0.3,
        count: few ? 6 : 18,
        start: now,
      });
    }
    wasHeld = held > 0;

    for (const f of [...green, ...iced]) f.end();
    chips.end();
    for (const mesh of [needles, trails, grip]) mesh.instanceMatrix.needsUpdate = true;
  });
}
