import * as THREE from 'three';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import type { RuleViewContext } from '../../rules/rule';
import type { SimClock } from '../../sim/clock';
import type { Sign, SignSwap } from './logic';

const SPIN_TIME = 0.6;
const SCALE = 1.35;
/** Glow of the painted arrow: dim at rest, pulsing while left and right are swapped. */
const GLOW_REST = 0.5;

export function setupSignView(
  view: RuleViewContext,
  signs: readonly Sign[],
  swap: SignSwap,
  clock: SimClock,
  height: (x: number, z: number) => number = () => 0,
): void {
  const root = new THREE.Group();
  root.name = 'Reversed_Signs';
  view.addToWorld(root);
  const heads: THREE.Object3D[] = [];
  const glows: THREE.MeshStandardMaterial[] = [];
  view.withModels(({ kit }) => {
    for (const s of signs) {
      const sign = kit.compact('Road_Sign', ['Road_Sign_Head']);
      sign.position.set(s.x, height(s.x, s.z), s.z);
      sign.scale.setScalar(SCALE);
      // The optimised kit centres the board on itself: turn it about the post instead.
      const board = sign.getObjectByName('Road_Sign_Head');
      const pivot = new THREE.Group();
      pivot.name = 'Road_Sign_Pivot';
      sign.add(pivot);
      if (board) pivot.add(board);
      board?.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const m = o.material as THREE.Material;
        if (m instanceof THREE.MeshStandardMaterial && m.name.endsWith('_glow')) glows.push(m);
      });
      heads.push(pivot);
      root.add(sign);
    }
  });

  let seenTouches = swap.touches;
  let spinStart = -Infinity;
  view.onFrame((alpha) => {
    const now = clock.time + alpha * DT;
    if (swap.touches !== seenTouches) {
      seenTouches = swap.touches;
      spinStart = now;
    }
    const k = Math.min(1, (now - spinStart) / SPIN_TIME);
    const active = heads[swap.lastSign];
    if (active) active.rotation.y = k * Math.PI * 2;
    const glow = swap.reversed ? 1.6 + 1.2 * Math.sin(now * 10) : GLOW_REST;
    for (const m of glows) m.emissiveIntensity = glow;
  });

  view.addIndicator({
    id: 'trukdis-04:swap',
    text: () => t('hud.reversed', { s: Math.ceil(swap.left * DT) }),
    visible: () => swap.reversed,
  });
}
