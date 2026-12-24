import * as THREE from 'three';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import { disposeTree } from '../../render/dispose';
import { loadModels } from '../../render/kit';
import type { RuleContext } from '../../rules/rule';
import { heightAt } from '../../world/height';
import type { Obstacle } from '../../world/types';
import { SPEED_FLOOR, type Gift } from './logic';

const GIFT_SCALE = 0.75;
/** Over the elf's head, sinking a little as it gets heavier. */
const HEAD_Y = 1.2;
const SAG = 0.25;
const DELIVERED_NOTICE = 3;
/** The Grinch's green creeps over the wrapping as the gift gets heavier. */
const SPOILED = new THREE.Color(0x3f7a2a);

export function setupGiftView(ctx: RuleContext, gift: Gift, sleigh: Obstacle): void {
  const view = ctx.view;
  if (!view) return;
  const root = new THREE.Group();
  root.name = 'Spoiled_Gift';
  view.addToWorld(root);
  let alive = true;
  ctx.own(() => {
    alive = false;
    disposeTree(root);
  });
  let present: THREE.Object3D | null = null;
  const tints: { mat: THREE.MeshStandardMaterial; base: THREE.Color }[] = [];
  void loadModels(import.meta.env.BASE_URL).then(
    ({ kit }) => {
      if (!alive) return;
      const sled = kit.compact('Sled');
      sled.name = 'Gift_Sleigh';
      sled.position.set(sleigh.x, heightAt(ctx.world, sleigh.x, sleigh.z), sleigh.z);
      sled.rotation.y = Math.atan2(sleigh.x, sleigh.z);
      root.add(sled);
      present = kit.clone('Present');
      present.name = 'Gift_Present';
      present.scale.setScalar(GIFT_SCALE);
      present.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const mat = o.material as THREE.Material;
        if (mat instanceof THREE.MeshStandardMaterial) tints.push({ mat, base: mat.color.clone() });
      });
      root.add(present);
    },
    () => {
      // The app reports a failed kit load; the weight still slows the elf.
    },
  );

  const tilt = new THREE.Quaternion();
  const lean = new THREE.Euler();
  let deliveredAt = -Infinity;
  view.onFrame((alpha) => {
    if (!present) return;
    const now = ctx.clock.time + alpha * DT;
    const heavy = (1 - gift.speed) / (1 - SPEED_FLOOR);
    present.visible = true;
    if (gift.state === 'carried') {
      const elf = view.elf();
      if (!elf) return;
      // A slow wobble: the load is hard to hold.
      const wobble = Math.sin(now * 3) * 0.04 * heavy;
      // Over his head as he is drawn, also when he tips over an edge or tumbles.
      present.position
        .set(0, HEAD_Y - SAG * heavy, 0)
        .applyQuaternion(elf.quaternion)
        .add(elf.position);
      present.quaternion
        .copy(elf.quaternion)
        .multiply(tilt.setFromEuler(lean.set(wobble, 0, -wobble)));
      present.visible = elf.visible;
    } else if (gift.state === 'ground') {
      present.position.set(gift.x, heightAt(ctx.world, gift.x, gift.z), gift.z);
      present.rotation.set(0, 0, 0);
    } else {
      if (deliveredAt === -Infinity) deliveredAt = ctx.clock.time;
      present.position.set(sleigh.x, heightAt(ctx.world, sleigh.x, sleigh.z) + 0.3, sleigh.z);
      present.rotation.set(0, 0, 0);
    }
    const spoil = gift.state === 'delivered' ? 0 : heavy * 0.7;
    for (const { mat, base } of tints) mat.color.copy(base).lerp(SPOILED, spoil);
  });

  view.addIndicator({
    id: 'trukdis-16:heavy',
    text: () => t('hud.giftHeavy', { p: Math.round(gift.speed * 100) }),
    visible: () => gift.state === 'carried',
  });
  view.addIndicator({
    id: 'trukdis-16:delivered',
    text: () => t('hud.giftDelivered'),
    visible: () => gift.state === 'delivered' && ctx.clock.time - deliveredAt < DELIVERED_NOTICE,
  });
}
