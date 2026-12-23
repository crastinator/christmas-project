import type { ToyId, TreeMode } from '../room/toys';
import type { Simulation } from '../sim/simulation';

export interface TestApi {
  readonly state: string;
  readonly sim: Simulation;
  readonly cameraAzimuth: number;
  teleport(x: number, z: number): void;
  /** True once the menu room model has loaded. */
  readonly roomReady: boolean;
  /** Fly-in / fly-out progress, 0 = room shot, 1 = in the globe; null when not flying. */
  readonly flyProgress: number | null;
  /** Seconds into the prologue, null when it is not playing. */
  readonly prologueTime: number | null;
  /** Jumps the playing prologue to a time (its cues fire as in a fast-forward). */
  seekPrologue(time: number): void;
  /** Seconds into a memory cutscene, null when none is playing. */
  readonly memoryTime: number | null;
  /** Jumps the playing memory cutscene to a time. */
  seekMemory(time: number): void;
  /** Page coordinates of a sill globe, for clicking it in tests. */
  globeScreenPos(index: number): { x: number; y: number } | null;
  /** Indices of the globes on the sill with a pulsing glow. */
  pulsingGlobes(): number[];
  /** Menu room camera position. */
  roomCamera(): { x: number; y: number; z: number };
  /** How whole the star outside the window is, 0..1, and the hour on the room clock. */
  roomNight(): { star: number; hour: number };
  /** Menu room toy state, null until the room has loaded. */
  roomToys(): {
    fireOn: boolean;
    curtainsClosed: boolean;
    candleLit: boolean;
    tree: TreeMode;
    eyesShown: number;
    presentHops: number;
  } | null;
  /** Draw calls and triangles of the last rendered frame, and the graphics profile (PLAN §9). */
  renderInfo(): {
    calls: number;
    triangles: number;
    quality: string;
    /** Cache keys of the shader programs compiled so far. */
    programs: string[];
  };
  /** Objects the active rules have in the level scene. */
  ruleObjects(): number;
  /** The in-globe scene, for draw-call budgeting scripts. */
  gameScene(): unknown;
  /**
   * Surfaces that would z-fight in what is on screen: the menu room from every camera position,
   * a memory cutscene's past, or the globe being played or paused (src/debug/zFightCheck.ts).
   * Empty when there are none. Throws during a fly-in or fly-out, which shows both.
   */
  zFighting(): Promise<string[]>;
  /** Surfaces the camera's near plane would cut in the room, or in a memory's past. */
  roomNearCuts(): Promise<string[]>;
  /** Page coordinates where a click reaches a room toy. */
  toyScreenPos(toy: ToyId): { x: number; y: number } | null;
  /** Shortcuts for tests and testers (src/debug/autoplay.ts). */
  readonly debug: {
    use(id: string): boolean;
    solve(goalId: string): void;
    solveAll(): void;
    /** Slides the elf into an ice block of the lakes for real (autoplay.breakBlock). */
    breakBlock(index: number): boolean;
    /** Starts a shake now; an event id picks the shake event. */
    forceShake(eventId?: string): void;
  };
}

declare global {
  interface Window {
    __game?: TestApi;
  }
}

export function debugEnabled(params: URLSearchParams): boolean {
  return import.meta.env.DEV || params.get('debug') === '1';
}

/** Exposed in dev and with ?debug=1 (also in the published build) for tests and testers. */
export function installTestApi(api: TestApi): void {
  window.__game = api;
}
