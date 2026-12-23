import type * as THREE from 'three';
import { FINALE as FINALE_SCENE } from '../cutscene/finale';
import type { MemoryDef } from '../cutscene/memory';
import type { StringKey } from '../i18n';
import type { ElfModel, Kit } from '../render/kit';
import { BridgesMemory } from './bridgesMemory';
import { FinaleStage } from './finaleStage';
import { ForestMemory } from './forestMemory';
import { MEMORY_III } from '../cutscene/memoryBridges';
import { MEMORY_I } from '../cutscene/memoryForest';
import { MEMORY_II } from '../cutscene/memoryLakes';
import { LakesMemory } from './lakesMemory';
import type { OldGlobe } from './oldGlobe';

/** The star's place outside the study's window, and the clock that waits for it. */
export interface StudyNight {
  readonly starPlace: THREE.Vector3;
  /** `star` 0 = only its outline .. 1 = whole; `hour` 20..24. The room restores both afterwards. */
  show(star: number, hour: number): void;
}

/** What a memory plays with in the study. It must leave all of it as it was. */
export interface MemoryRoom {
  scene: THREE.Scene;
  kit: Kit;
  elf: ElfModel;
  oldGlobe: OldGlobe;
  /** prefers-reduced-motion: the cameras stand still (src/cutscene/timeline.ts). */
  reducedMotion: boolean;
  night: StudyNight;
}

/** A scene drawn instead of the room, in coordinates of its own. */
export interface MemoryPlace {
  scene: THREE.Scene;
  /** Every camera position in it, for the z-fighting and near-plane checks. */
  cameras: readonly THREE.Vector3[];
}

/**
 * A memory cutscene's props and actors: everything is a function of the cutscene time, and
 * `dispose` leaves the room as it was. Presentation only.
 */
export interface MemoryStage {
  /** Every place besides the room; their shaders are compiled up front. */
  readonly places: readonly MemoryPlace[];
  /** The place that fills the picture at the last `update`'s time, or null for the room. */
  readonly place: MemoryPlace | null;
  update(t: number): void;
  dispose(): void;
}

export interface Memory {
  title: StringKey;
  cutscene: MemoryDef;
  stage(room: MemoryRoom): MemoryStage;
}

export const FOREST: Memory = {
  title: 'memory.forest.title',
  cutscene: MEMORY_I,
  stage: (room) => new ForestMemory(room),
};

export const LAKES: Memory = {
  title: 'memory.lakes.title',
  cutscene: MEMORY_II,
  stage: (room) => new LakesMemory(room),
};

export const BRIDGES: Memory = {
  title: 'memory.bridges.title',
  cutscene: MEMORY_III,
  stage: (room) => new BridgesMemory(room),
};

/** Memory IV and the end of the story in one scene. */
export const FINALE: Memory = {
  title: 'memory.cave.title',
  cutscene: FINALE_SCENE,
  stage: (room) => new FinaleStage(room),
};
