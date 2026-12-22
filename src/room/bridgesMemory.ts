import * as THREE from 'three';
import { B } from '../cutscene/memoryBridges';
import { disposeTree } from '../render/dispose';
import { DeskDrawer } from './deskDrawer';
import { letterCorner } from './letterCorner';
import { LetterFlight } from './letterFlight';
import type { MemoryPlace, MemoryRoom, MemoryStage } from './memoryStage';
import type { OldGlobe } from './oldGlobe';
import { AT_DRAWER, PastStudy } from './pastStudy';
import { SantaFigure } from './santaFigure';

const { smoothstep } = THREE.MathUtils;

/**
 * Memory III on stage (src/cutscene/memoryBridges.ts): the letter over the ice bridges and the
 * study fifty years ago in scenes of their own; in the room Santa where he stood then, and the
 * corner of the letter in the drawer. `dispose` leaves the room as it was.
 */
export class BridgesMemory implements MemoryStage {
  readonly places: readonly MemoryPlace[];
  private readonly flight: LetterFlight;
  private readonly study: PastStudy;
  private readonly oldGlobe: OldGlobe;
  private readonly now = new THREE.Group();
  private readonly santa: SantaFigure;
  /** The old globe's light on the drawer, from the camera's side. */
  private readonly light = new THREE.Vector3(1.38, 0.92, -0.2);
  private time = 0;

  constructor({
    scene: room,
    kit,
    oldGlobe,
    reducedMotion,
  }: Pick<MemoryRoom, 'scene' | 'kit' | 'oldGlobe' | 'reducedMotion'>) {
    this.oldGlobe = oldGlobe;
    this.flight = new LetterFlight(kit, reducedMotion);
    this.study = new PastStudy(kit);
    this.places = [this.flight, this.study];

    this.santa = new SantaFigure(kit);
    this.santa.root.rotation.y = Math.PI;
    this.santa.root.position.copy(AT_DRAWER);
    const drawer = new DeskDrawer(kit);
    letterCorner(kit, drawer);
    this.now.add(this.santa.root, drawer.root);
    room.add(this.now);
    this.update(0);
  }

  get place(): MemoryPlace | null {
    if (this.time < B.past || this.time >= B.present) return null;
    return this.time < B.study ? this.flight : this.study;
  }

  update(t: number): void {
    this.time = t;
    const wake = smoothstep(t, B.wake, B.wake + 1.3) * (1 - smoothstep(t, B.sleep, B.end - 0.2));
    this.oldGlobe.wake(wake * (0.94 + 0.06 * Math.sin(t * 5)));
    this.now.visible = t >= B.present;
    if (this.place === this.flight) this.flight.update(t);
    else if (this.place === this.study) this.study.update(t);
    else if (this.now.visible) {
      // He has not moved in fifty years; only his breath.
      this.santa.pose(0.02 + Math.sin(t * 1.4) * 0.006, 0.42, 0.12);
      for (const side of ['left', 'right'] as const) this.santa.reach(side, this.light, 0);
      const away = 1 - smoothstep(t, B.leaveDrawer, B.leaveDrawer + 1);
      this.oldGlobe.lendLight(this.light, 0.55 * wake, away);
    }
  }

  dispose(): void {
    this.oldGlobe.wake(0);
    this.now.removeFromParent();
    disposeTree(this.now);
    for (const { scene } of this.places) {
      disposeTree(scene);
      scene.clear();
    }
  }
}
