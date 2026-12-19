import * as THREE from 'three';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import { disposeTree } from '../../render/dispose';
import { loadModels } from '../../render/kit';
import type { RuleContext } from '../../rules/rule';
import { heightAt } from '../../world/height';
import { smoothstep } from '../../world/shared';
import { STEP_ASIDE, STEP_ASIDE_TIME, type Guard } from './logic';

/** The guards stand a head taller than the plaza's snowman. */
const SCALE = 1.25;
const NOTICE_TIME = 2.5;
/** Radians a second he turns to keep facing the elf. */
const TURN_SPEED = 4;

export function setupGuardView(
  ctx: RuleContext,
  guards: readonly Guard[],
  verdict: { readonly right: boolean; readonly at: number },
): void {
  const view = ctx.view;
  if (!view) return;
  const root = new THREE.Group();
  root.name = 'Snowman_Guards';
  view.addToWorld(root);
  let alive = true;
  ctx.own(() => {
    alive = false;
    disposeTree(root);
  });
  const bodies: THREE.Object3D[] = [];
  void loadModels(import.meta.env.BASE_URL).then(
    ({ kit }) => {
      if (!alive) return;
      for (let i = 0; i < guards.length; i++) {
        const snowman = kit.compact('Snowman');
        snowman.name = 'Snowman_Guard';
        snowman.scale.setScalar(SCALE);
        bodies.push(snowman);
        root.add(snowman);
      }
    },
    () => {
      // The app reports a failed kit load; the guards still bar the way in the simulation.
    },
  );

  view.onFrame((alpha) => {
    const now = ctx.clock.time + alpha * DT;
    const elf = ctx.player;
    guards.forEach((g, i) => {
      const body = bodies[i];
      if (!body) return;
      const k = g.movedAt === null ? 0 : smoothstep(0, STEP_ASIDE_TIME, now - g.movedAt);
      // A little hop with each shuffle step while he makes way.
      const hop = k > 0 && k < 1 ? Math.abs(Math.sin(k * Math.PI * 3)) * 0.12 : 0;
      const x = g.x + g.asideX * STEP_ASIDE * k;
      const z = g.z + g.asideZ * STEP_ASIDE * k;
      body.position.set(x, heightAt(ctx.world, x, z) + hop, z);
      // The kit's snowman looks down +z; turn him toward the elf.
      const want = Math.atan2(elf.x - x, elf.z - z);
      let d = want - body.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      body.rotation.y += Math.sign(d) * Math.min(Math.abs(d), TURN_SPEED * DT);
    });
  });

  const recent = () => ctx.clock.time - verdict.at < NOTICE_TIME;
  view.addIndicator({
    id: 'trukdis-12:right',
    text: () => t('hud.guardRight'),
    visible: () => recent() && verdict.right,
  });
  view.addIndicator({
    id: 'trukdis-12:wrong',
    text: () => t('hud.guardWrong'),
    visible: () => recent() && !verdict.right,
  });
}
