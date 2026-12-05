import * as THREE from 'three';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import type { RuleViewContext } from '../../rules/rule';
import type { SimClock } from '../../sim/clock';
import type { Sign, SignSwap } from './logic';

const SPIN_TIME = 0.6;
const POST_H = 1.1;
const SCALE = 1.5;

export function setupSignView(
  view: RuleViewContext,
  signs: readonly Sign[],
  swap: SignSwap,
  clock: SimClock,
  own: (dispose: () => void) => void,
): void {
  const track = <T extends THREE.BufferGeometry | THREE.Material>(res: T): T => {
    own(() => {
      res.dispose();
    });
    return res;
  };
  const wood = track(new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.9 }));
  const board = track(
    new THREE.MeshStandardMaterial({
      color: 0xe8dcc0,
      emissive: 0xff3b30,
      emissiveIntensity: 0,
      roughness: 0.8,
    }),
  );
  const arrowMat = track(
    new THREE.MeshStandardMaterial({ color: 0xc0392b, emissive: 0xc0392b, emissiveIntensity: 0.3 }),
  );
  const postGeo = track(new THREE.CylinderGeometry(0.05, 0.06, POST_H, 6));
  const boardGeo = track(new THREE.BoxGeometry(0.7, 0.28, 0.05));
  const shaftGeo = track(new THREE.BoxGeometry(0.34, 0.07, 0.07));
  const headGeo = track(new THREE.ConeGeometry(0.1, 0.16, 3));

  const heads: THREE.Group[] = [];
  for (const s of signs) {
    const root = new THREE.Group();
    root.position.set(s.x, 0, s.z);
    root.scale.setScalar(SCALE);
    const post = new THREE.Mesh(postGeo, wood);
    post.position.y = POST_H / 2;
    root.add(post);
    const head = new THREE.Group();
    head.position.y = POST_H - 0.12;
    head.add(new THREE.Mesh(boardGeo, board));
    // The arrow hangs upside down: the Grinch turned it round.
    const arrow = new THREE.Group();
    const shaft = new THREE.Mesh(shaftGeo, arrowMat);
    shaft.position.x = 0.04;
    const tip = new THREE.Mesh(headGeo, arrowMat);
    tip.rotation.z = Math.PI / 2;
    tip.position.x = -0.2;
    arrow.add(shaft, tip);
    arrow.position.z = 0.04;
    arrow.rotation.z = Math.PI;
    head.add(arrow);
    root.add(head);
    heads.push(head);
    view.addToWorld(root);
  }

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
    board.emissiveIntensity = swap.reversed ? 0.25 + 0.2 * Math.sin(now * 10) : 0;
  });

  view.addIndicator({
    id: 'trukdis-04:swap',
    text: () => t('hud.reversed', { s: Math.ceil(swap.left * DT) }),
    visible: () => swap.reversed,
  });
}
