import * as THREE from 'three';
import './style.css';
import { StateMachine } from './app/state';
import { GameSound } from './audio/gameSound';
import { MenuSound } from './audio/menuSound';
import { DT, FixedLoop } from './core/loop';
import { randomSeed } from './core/rng';
import type { Models } from './render/kit';
import {
  loadSave,
  readPrologueSeen,
  shouldPlayPrologue,
  storeSave,
  withCompleted,
  writePrologueSeen,
} from './save/save';
import { shotPositions, type MemoryCue } from './cutscene/memory';
import { P as PROLOGUE_AT, PROLOGUE, type PrologueCue } from './cutscene/prologue';
import { CutscenePlayer, type CameraFrame } from './cutscene/timeline';
import { CutsceneOverlay } from './ui/cutsceneOverlay';
import { BRIDGES, FINALE, FOREST, LAKES, type Memory } from './room/memoryStage';
import { breakBlock, solveAll, solveGoal, useAt } from './debug/autoplay';
import { debugEnabled, installTestApi } from './debug/testApi';
import { DISRUPTIONS } from './disruptions';
import { GLOBES, isUnlocked, nextGlobe, PLAYABLE_GLOBES } from './globe/defs';
import { t, type StringKey } from './i18n';
import { KeyboardInput } from './input/keyboard';
import { screenToWorld } from './input/iso';
import { wheelZoomDelta } from './input/pinch';
import { GameView } from './render/gameView';
import { loadModels } from './render/kit';
import { PostFx } from './render/postFx';
import { Display } from './render/display';
import { isSoftwareRenderer, QUALITY, rendererName } from './render/quality';
import { clockHour } from './room/clock';
import { RoomView, type RoomPick } from './room/roomView';
import type { RuleDef } from './rules/rule';
import { Simulation } from './sim/simulation';
import { FullscreenButton } from './ui/fullscreenButton';
import { actionLabel, GoalHud } from './ui/goalHud';
import { Hud } from './ui/hud';
import { Menu, showFatal } from './ui/menu';
import {
  readMenuPreference,
  readMenuVolume,
  readQuality,
  writeMenuPreference,
  writeMenuVolume,
  writeQuality,
} from './ui/menuPreferences';
import { canRequestVibration, MenuVibration, vibrationSupport } from './ui/menuVibration';
import { PauseMenu } from './ui/pauseMenu';
import { PromptDialog } from './ui/promptDialog';
import { SnowCurtain } from './ui/snowCurtain';
import { TouchControls } from './ui/touchControls';

/** Keys that zoom the camera out (+) or in (−) while playing. */
const ZOOM_KEYS: Readonly<Record<string, number>> = {
  Minus: 0.15,
  NumpadSubtract: 0.15,
  Equal: -0.15,
  NumpadAdd: -0.15,
};

/** Seconds for the snow curtain to clear once the game is visible. */
const CURTAIN_FADE = 0.8;
/** Seconds between the last shard and leaving the globe. */
const COMPLETE_DELAY = 2.2;
/** Seconds into the fly-out before a press may skip it. */
const SKIP_GRACE = 0.6;
/**
 * The memory after each globe, in play order (docs/ISTORIJA.md "Kat-scenos").
 */
const MEMORIES: readonly Memory[] = [FOREST, LAKES, BRIDGES, FINALE];

function readSeed(params: URLSearchParams): number {
  const raw = params.get('seed');
  const n = raw === null ? NaN : Number(raw);
  return Number.isInteger(n) ? n >>> 0 : randomSeed();
}

function boot(app: HTMLElement): void {
  const params = new URLSearchParams(location.search);
  const hud = new Hud(app);
  hud.setVisible(false);
  const goalHud = new GoalHud(app);
  goalHud.setVisible(false);
  const promptDialog = new PromptDialog(app, (index) => {
    if (states.current === 'Playing') sim.answer(index);
  });
  const savedQuality = readQuality();
  let renderer: THREE.WebGLRenderer;
  try {
    // The composer renders off-screen and smooths edges with SMAA, so a multisampled canvas would
    // only be resolved for nothing. The flag is fixed at creation: a run that steps down to Low
    // gets MSAA from the next load on.
    renderer = new THREE.WebGLRenderer({
      antialias: savedQuality !== null && !QUALITY[savedQuality].postFx,
      powerPreference: 'high-performance',
    });
  } catch {
    showFatal(app, t('menu.noWebgl'));
    return;
  }
  app.prepend(renderer.domElement);
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Post-processing renders in several passes; count the whole frame (PLAN §9 budget).
  renderer.info.autoReset = false;
  const software = isSoftwareRenderer(rendererName(renderer.getContext()));
  const postFx = new PostFx(renderer);
  const view = new GameView(renderer, postFx, app, hud);
  /** The frozen pause frame is on the canvas; a resize or quality change clears it. */
  let pausedDrawn = false;
  const display = new Display(
    renderer,
    postFx,
    view,
    app,
    software,
    savedQuality,
    (level) => {
      writeQuality(level);
      menu.setQuality(level);
    },
    () => {
      pausedDrawn = false;
    },
  );
  window.addEventListener('resize', () => {
    display.resize();
  });
  const models = loadModels(import.meta.env.BASE_URL);

  // ?seed= pins every run to one world (tests, sharing a layout); otherwise each run is new.
  const pinnedSeed = params.has('seed') ? readSeed(params) : null;
  let loadedModels: Models | null = null;
  let viewReady = false;
  /** Seconds since the last shard: the globe is left after a short moment of joy. */
  let completeFor = -1;
  /** Seconds since the fly-out began. */
  let flightAge = 0;

  const gameSound = new GameSound(import.meta.env.BASE_URL);
  gameSound.setVisible(!document.hidden);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const vibrationMode = vibrationSupport(navigator);
  const vibration = new MenuVibration(
    vibrationMode === 'available' ? navigator.vibrate.bind(navigator) : undefined,
    readMenuPreference('vibration', !reducedMotion),
    () => canRequestVibration(document, navigator),
  );
  let stepFrom = { x: 0, z: 0 };
  /**
   * A catalogue trial: globe 1 with only this curse („Išbandyti“, or `?debug=1&curse=trukdis-02`
   * for every „Žaisti“). null = the globe's own curses.
   */
  const curseParam = debugEnabled(params) ? params.get('curse') : null;
  const pinnedTrial = DISRUPTIONS.some((d) => d.id === curseParam) ? curseParam : null;
  const debugGlobe = debugEnabled(params) ? Number(params.get('globe')) : 0;
  const pinnedGlobe =
    Number.isInteger(debugGlobe) && debugGlobe >= 1 && debugGlobe <= PLAYABLE_GLOBES
      ? debugGlobe - 1
      : null;
  let trial: string | null = pinnedTrial;
  /** The trial the current run was made with. */
  let runTrial: string | null = null;
  let save = loadSave();
  /** The globe (index into GLOBES) the current run is in. */
  let runGlobe = pinnedGlobe ?? (pinnedTrial ? 0 : nextGlobe(save.completed));
  const globeName = (index: number): StringKey => GLOBES[index]?.name ?? 'globe.forest';
  /** A fresh simulation for one run of a globe; the previous run's rules are switched off. */
  const newRun = (previous: Simulation | null, globe: number): Simulation => {
    previous?.dispose();
    runTrial = trial;
    runGlobe = globe;
    const next = new Simulation({
      seed: pinnedSeed ?? randomSeed(),
      globeIndex: globe + 1,
      rules: DISRUPTIONS,
      view,
      ...(trial ? { activeRules: [trial] } : {}),
    });
    hud.setCurses(
      next.rules
        .activeIds()
        .map((id) => next.rules.all().find((d) => d.id === id))
        .filter((d): d is RuleDef => d?.kind === 'disruption'),
    );
    goalHud.attach(next);
    gameSound.attach(next, GLOBES[globe]?.id ?? 'forest');
    stepFrom = { x: next.player.x, z: next.player.z };
    vibration.listen(next.events);
    next.events.on('globe:complete', () => {
      completeFor = 0;
    });
    completeFor = -1;
    viewReady = false;
    if (loadedModels) {
      view.attach(next, loadedModels, globeName(globe));
      viewReady = true;
    }
    return next;
  };

  let sim: Simulation;
  let runUsed = false;
  try {
    sim = newRun(null, runGlobe);
  } catch (err) {
    console.error(err);
    showFatal(app, t('menu.startFailed'));
    return;
  }
  models
    .then((m) => {
      loadedModels = m;
      view.attach(sim, m, globeName(runGlobe));
      viewReady = true;
      if (states.current === 'TransitionIn') view.precompile();
    })
    .catch((err: unknown) => {
      console.error(err);
      showFatal(app, t('menu.startFailed'));
    });
  const room = new RoomView(renderer, postFx);
  let roomLoading = true;
  /** Asked for before the room (the cutscenes' stage) loaded: started once it settles. */
  let startWhenLoaded: (() => void) | null = null;
  const roomSettled = (): void => {
    roomLoading = false;
    const pending = startWhenLoaded;
    startWhenLoaded = null;
    pending?.();
  };
  room
    .load(`${import.meta.env.BASE_URL}models/room.glb`, models)
    .then(() => {
      room.setProgress(save.completed);
      roomSettled();
    })
    .catch((err: unknown) => {
      // The menu still works without the room model; only the backdrop is missing.
      console.warn('Room model failed to load', err);
      roomSettled();
    });
  /** Index of a memory watched again from „Istorija“; null = the globe just finished. */
  let memoryReplay: number | null = null;
  let memoryScene: CutscenePlayer<MemoryCue> | null = null;
  const cutsceneOverlay = new CutsceneOverlay(app);
  let prologue: CutscenePlayer<PrologueCue> | null = null;
  /** The globe the prologue leads into; null = it was watched from „Istorija“. */
  let prologueThen: number | null = null;
  let prologueSeen = readPrologueSeen();
  const cutsceneFrame: CameraFrame = {
    position: new THREE.Vector3(),
    target: new THREE.Vector3(),
    fov: 50,
  };
  /** Whether the run being left was finished (shards to the sky) or abandoned (straight back). */
  let leavingDone = false;
  /** Finished for the first time: only then a memory cutscene plays by itself. */
  let firstFinish = false;
  const curtain = new SnowCurtain(app);
  const states = new StateMachine();
  room.setReducedMotion(reducedMotion);
  view.setReducedMotion(reducedMotion);
  const volume = readMenuVolume();
  const roomSound = new MenuSound(import.meta.env.BASE_URL, volume, !document.hidden);
  gameSound.setVolume(volume);
  const activateSound = (event: Event): void => {
    if (event.isTrusted && states.current === 'Menu') roomSound.activate();
  };
  // A range slider drag can finish with pointerup without dispatching a click.
  const soundGestures = ['click', 'keydown', 'pointerup'] as const;
  for (const gesture of soundGestures) window.addEventListener(gesture, activateSound, true);
  document.addEventListener('visibilitychange', () => {
    roomSound.setVisible(!document.hidden);
    gameSound.setVisible(!document.hidden);
    if (document.hidden) vibration.cancel();
  });
  const keyboard = new KeyboardInput(window);
  const touch = new TouchControls(app);
  new FullscreenButton(app);
  const canvas = renderer.domElement;
  // Phones drop the context when the app is backgrounded (which pauses): redraw the pause frame.
  canvas.addEventListener('webglcontextrestored', () => {
    pausedDrawn = false;
  });

  /** Only the catalogue („Išbandyti“) passes a trial; every other way in is a normal run. */
  const startGlobe = (globe: number, trialId: string | null = pinnedTrial): void => {
    if (states.current !== 'Menu' || menu.panelOpen) return;
    // The first way into a fresh game goes through the prologue; tests and trials do not.
    const story = trialId === null && pinnedGlobe === null;
    if (story && shouldPlayPrologue(save, prologueSeen)) {
      // Still loading: wait for the stage rather than silently skipping the prologue.
      if (roomLoading) {
        startWhenLoaded = () => {
          startGlobe(globe, trialId);
        };
        return;
      }
      if (playPrologue(globe)) return;
    }
    enterGlobe(globe, trialId);
  };

  const enterGlobe = (globe: number, trialId: string | null): void => {
    trial = trialId;
    // Every visit after the first starts a new run: a new world, goals from the start.
    if (runUsed || runTrial !== trial || runGlobe !== globe) sim = newRun(sim, globe);
    runUsed = true;
    menu.hide();
    canvas.style.cursor = '';
    states.go('TransitionIn');
    room.beginFlyIn(globe, reducedMotion);
  };

  /**
   * The prologue in the room (src/cutscene/prologue.ts), then into `thenGlobe`, or back to the
   * menu when watched from „Istorija“. False when the room is not ready to stage it.
   */
  const playPrologue = (thenGlobe: number | null): boolean => {
    if (states.current !== 'Menu') return false;
    const first = PROLOGUE.shots[0]?.pose.position ?? [0, 1.5, 0];
    if (!room.startPrologue(new THREE.Vector3(...first))) return false;
    prologue = new CutscenePlayer(PROLOGUE, reducedMotion);
    prologueThen = thenGlobe;
    menu.hide();
    canvas.style.cursor = '';
    states.go('Prologue');
    cutsceneOverlay.show(prologue.blackout(), () => {
      finishPrologue(true);
    });
    return true;
  };

  const finishPrologue = (skipped: boolean): void => {
    if (!prologue || states.current !== 'Prologue') return;
    if (skipped) {
      prologue.skip();
      roomSound.silencePrologue();
    }
    prologue = null;
    prologueSeen = true;
    writePrologueSeen();
    cutsceneOverlay.hide();
    room.endPrologue();
    // Skipped: the fly-in starts from the room shot, not from wherever the scene was.
    if (skipped) room.setCutsceneCamera(null);
    const globe = prologueThen;
    prologueThen = null;
    if (globe === null) {
      room.setCutsceneCamera(null);
      roomSound.endPrologue();
      states.go('Menu');
    } else enterGlobe(globe, null);
  };

  /** A memory watched again from „Istorija“. */
  const replayMemory = (index: number): void => {
    if (states.current !== 'Menu' || menu.panelOpen) return;
    if (!canShowMemory(index)) {
      if (roomLoading) {
        startWhenLoaded = () => {
          replayMemory(index);
        };
      }
      return;
    }
    memoryReplay = index;
    menu.hide();
    states.go('Memory');
  };

  /** A memory needs the loaded room to play in. */
  const canShowMemory = (index: number): boolean => MEMORIES[index] !== undefined && room.loaded;

  const startMemory = (next: Memory): void => {
    room.setProgress(save.completed);
    room.startMemory(next, reducedMotion);
    memoryScene = new CutscenePlayer(next.cutscene, reducedMotion);
    canvas.style.cursor = '';
    cutsceneOverlay.show(memoryScene.blackout(), () => {
      finishMemory(true);
    });
  };

  const finishMemory = (skipped: boolean): void => {
    if (!memoryScene || states.current !== 'Memory') return;
    memoryScene = null;
    memoryReplay = null;
    cutsceneOverlay.hide();
    // Skipped, it may be in the past's own coordinates: straight back to the room shot.
    room.endMemory(!skipped && !reducedMotion);
    roomSound.endMemory(skipped);
    states.go('Menu');
  };

  /**
   * Leaves the globe: finished → shards to the sky and a memory; abandoned → back to the room.
   * A catalogue trial is practice: it never counts as the globe done.
   */
  const leaveGlobe = (finished: boolean): void => {
    completeFor = -1;
    leavingDone = finished && runTrial === null && pinnedGlobe !== runGlobe;
    const theme = GLOBES[runGlobe]?.id ?? 'forest';
    firstFinish = leavingDone && !save.completed.includes(theme);
    if (leavingDone) save = storeSave(withCompleted(save, theme));
    states.go('TransitionOut');
    room.beginFlyOut(runGlobe, reducedMotion);
  };

  const pause = new PauseMenu(app, {
    onOpen: () => {
      if (states.current === 'Playing') states.go('Paused');
    },
    onResume: () => {
      if (states.current === 'Paused') states.go('Playing');
    },
    onReturnToTree: () => {
      if (states.current !== 'Paused') return;
      sim.respawn('manual');
      states.go('Playing');
    },
    onQuit: () => {
      // Paused during the short wait after the 3rd shard: the globe is still done.
      if (states.current === 'Paused') leaveGlobe(sim.goals?.complete === true);
    },
  });

  const menu = new Menu(
    app,
    DISRUPTIONS.filter((d) => d.kind === 'disruption'),
    {
      onPlay: () => {
        startGlobe(pinnedGlobe ?? (pinnedTrial ? 0 : nextGlobe(save.completed)));
      },
      story: () => [
        {
          title: 'story.prologue',
          // Older saves skip the introduction automatically but can still watch it here.
          seen: !shouldPlayPrologue(save, prologueSeen),
          playable: roomLoading || room.loaded,
          watch: () => {
            if (roomLoading) {
              startWhenLoaded = () => {
                if (!menu.panelOpen) playPrologue(null);
              };
            } else playPrologue(null);
          },
        },
        ...MEMORIES.map((scene, i) => ({
          title: scene.title,
          seen: save.completed.includes(GLOBES[i]?.id ?? 'forest'),
          playable: roomLoading || canShowMemory(i),
          watch: () => {
            replayMemory(i);
          },
        })),
      ],
      onTryCurse: (id) => {
        startGlobe(0, id);
      },
      volume,
      quality: display.quality,
      onQuality: (level) => {
        display.choose(level);
        writeQuality(level);
      },
      onVolume: (percent) => {
        roomSound.setVolume(percent);
        gameSound.setVolume(percent);
        writeMenuVolume(percent);
      },
      vibration: {
        support: vibrationMode,
        get enabled() {
          return vibration.isEnabled;
        },
        setEnabled: (enabled) => {
          vibration.setEnabled(enabled);
          writeMenuPreference('vibration', enabled);
        },
        test: () => vibration.testPulse(),
      },
    },
  );

  const tooltipFor = (pick: RoomPick): string | null => {
    switch (pick.kind) {
      case 'globe': {
        const globe = GLOBES[pick.index];
        const name = t(globe?.name ?? 'globe.forest');
        if (!isUnlocked(pick.index, save.completed)) return t('room.globeLocked', { name });
        return globe && save.completed.includes(globe.id)
          ? t('room.globeDone', { name })
          : t('room.globePlay', { name });
      }
      case 'map':
        return t('room.map');
      case 'coveredSill':
        return null;
      case 'toy':
        // Toys speak for themselves; only the clock tells how much of the night is left.
        if (pick.toy !== 'clock') return null;
        {
          const hour = clockHour(save.completed.length);
          return t('room.clock', { hour, left: 24 - hour });
        }
    }
  };

  const pickAt = (e: PointerEvent | MouseEvent, touchTap = false): RoomPick | null => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    room.setPointerSway(x, y);
    if (states.current !== 'Menu' || menu.panelOpen) return null;
    return touchTap ? room.pickTouch(x, y, rect.width, rect.height) : room.pick(x, y);
  };

  canvas.addEventListener('pointermove', (e) => {
    const pick = pickAt(e);
    const lockedGlobe = pick?.kind === 'globe' && !isUnlocked(pick.index, save.completed);
    room.highlight(lockedGlobe ? null : pick);
    menu.showTooltip(pick ? tooltipFor(pick) : null, e.clientX, e.clientY);
    const clickable =
      pick !== null && (pick.kind !== 'globe' || isUnlocked(pick.index, save.completed));
    canvas.style.cursor = clickable ? 'pointer' : '';
  });
  canvas.addEventListener('pointerleave', () => {
    room.highlight(null);
    menu.showTooltip(null);
  });
  canvas.addEventListener('click', (e) => {
    const touchTap =
      e instanceof PointerEvent && e.pointerType
        ? e.pointerType === 'touch'
        : window.matchMedia('(pointer: coarse)').matches;
    const pick = pickAt(e, touchTap);
    if (!pick) return;
    // Touch screens have no hover, so a tap on something that does nothing explains it instead.
    if (
      (pick.kind === 'toy' && pick.toy === 'clock') ||
      (pick.kind === 'globe' && !isUnlocked(pick.index, save.completed))
    ) {
      menu.showTooltip(tooltipFor(pick), e.clientX, e.clientY);
    }
    if (pick.kind === 'globe' && isUnlocked(pick.index, save.completed)) {
      startGlobe(pinnedTrial ? (pinnedGlobe ?? 0) : pick.index);
    } else if (pick.kind === 'map') menu.openCatalog();
    else {
      const cue =
        pick.kind === 'coveredSill'
          ? room.openCurtains()
          : pick.kind === 'toy'
            ? room.pressToy(pick.toy)
            : undefined;
      if (cue) {
        roomSound.toy(cue);
        vibration.play(cue);
      }
    }
  });
  /**
   * A fresh press skips a flight. Auto-repeat of a key still held from play (walking onto the
   * last shard) and presses in the fly-out's first moment, still meant for the game, do not.
   */
  const skip = (e: Event): void => {
    if (e instanceof KeyboardEvent && e.repeat) return;
    if (states.current === 'TransitionIn') room.skipFlyIn();
    if (states.current === 'TransitionOut' && flightAge >= SKIP_GRACE) room.skipFlyIn();
  };
  window.addEventListener('pointerdown', skip);
  window.addEventListener('keydown', skip);

  states.onChange((next, prev) => {
    if (next === 'TransitionOut') flightAge = 0;
    if (next === 'TransitionIn' || next === 'TransitionOut') display.resetResolution();
    if (next === 'TransitionIn') {
      // Not at attach: on a first run that is the menu, where compiling would skew the FPS probe.
      if (viewReady) {
        // The new run's rules build their views when this promise settles: after them, so theirs count.
        void models.then(() => {
          if (states.current === 'TransitionIn') view.precompile();
        });
      }
      roomSound.enterGlobe();
      vibration.play('globe');
      for (const gesture of soundGestures) window.removeEventListener(gesture, activateSound, true);
    }
    const inGlobe = next === 'Playing' || next === 'Paused';
    // The dim layer covers the room too; it is only updated while the globe renders.
    if (!inGlobe) view.clearDim();
    gameSound.setPlaying(next === 'Playing');
    hud.setVisible(inGlobe);
    goalHud.setVisible(inGlobe);
    touch.setPlaying(next === 'Playing');
    pause.setButtonVisible(next === 'Playing');
    pausedDrawn = false;
    if (!inGlobe) delete app.dataset['stage'];
    if (next !== 'Playing') promptDialog.update(null);
    if (next === 'Paused') pause.show(sim.seed, sim.world.tree ? 'pause.tree' : 'pause.fire');
    else pause.hide();
    if (next === 'Playing') {
      // Presses made in the menu or the pause card must not leak into play.
      keyboard.release();
      touch.drain();
    }
    if (next === 'Playing' && prev === 'TransitionIn') {
      roomSound.finishFlyIn();
      view.beginLanding();
    }
    if (next === 'TransitionOut') roomSound.returnToRoom();
    if (next === 'Sill') {
      // The last three shards fly out, but the star becomes whole only in the finale.
      const kept = firstFinish && MEMORIES[runGlobe] === FINALE ? 3 : 0;
      room.celebrate(runGlobe, save.completed.length * 3 - kept, reducedMotion);
    }
    if (next === 'Memory') {
      const scene = MEMORIES[memoryReplay ?? runGlobe];
      if (scene) startMemory(scene);
    }
    if (next === 'Menu') {
      room.setProgress(save.completed);
      menu.show();
    }
  });
  // Camera zoom while playing (presentation only): wheel, - / = keys, two-finger pinch.
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (states.current !== 'Playing') return;
      e.preventDefault();
      view.zoomBy(wheelZoomDelta(e.deltaY, e.deltaMode));
    },
    { passive: false },
  );
  window.addEventListener('keydown', (e) => {
    if (states.current === 'Playing' && ZOOM_KEYS[e.code] !== undefined) {
      view.zoomBy(ZOOM_KEYS[e.code] ?? 0);
    }
    if (e.code === 'Tab' && states.current === 'Playing') e.preventDefault();
    if (e.code === 'Escape' && states.current === 'Paused' && !e.repeat) states.go('Playing');
  });
  // Right-click does nothing in a globe, and the browser menu would swallow the keyup of a held key.
  window.addEventListener('contextmenu', (e) => {
    if (states.current !== 'Menu') e.preventDefault();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && states.current === 'Playing') states.go('Paused');
  });

  const loop = new FixedLoop(
    () => {
      const actions = [...keyboard.drain(), ...touch.drain(), ...hud.drain()];
      // Esc leaves a rule's scene or puzzle first; otherwise it pauses, like P and the button.
      const pausing = actions.includes('pause') || (!sim.stage && actions.includes('cancel'));
      if (states.current === 'Paused' && pausing) {
        states.go('Playing');
        return;
      }
      if (states.current !== 'Playing') return;
      if (pausing) {
        states.go('Paused');
        return;
      }
      if (completeFor >= 0) {
        completeFor += DT;
        if (completeFor >= COMPLETE_DELAY) {
          completeFor = -1;
          leaveGlobe(true);
          return;
        }
      }
      const pressed = new Set(actions);
      if (pressed.has('toggleCurses')) hud.toggleCurses();
      if (pressed.has('rotateCamLeft')) view.rotate(-1);
      if (pressed.has('rotateCamRight')) view.rotate(1);
      const keys = keyboard.axes();
      const axes = keys.x !== 0 || keys.y !== 0 ? keys : touch.axes();
      const dir = screenToWorld(axes.x, axes.y, view.azimuth);
      sim.tick({
        moveX: dir.x,
        moveZ: dir.z,
        pressed,
        held: keyboard.held(),
        camAzimuth: view.azimuth,
      });
    },
    (alpha, frameDt, rawFrameDt) => {
      renderer.info.reset();
      if (states.current === 'Playing') {
        view.zoomBy(touch.drainZoom());
        display.adaptResolution(rawFrameDt);
        view.render(alpha, frameDt);
        goalHud.update();
        const p = sim.player;
        const tile = sim.world.grid.worldToIndex(p.x, p.z);
        gameSound.walk(
          Math.hypot(p.x - stepFrom.x, p.z - stepFrom.z),
          sim.onIce(p.x, p.z),
          !!sim.world.heights?.rails[tile] && !sim.fall,
        );
        stepFrom = { x: p.x, z: p.z };
        touch.setAction(sim.focus ? actionLabel(sim.focus) : null);
        if (sim.stage) app.dataset['stage'] = sim.stage.mode;
        else delete app.dataset['stage'];
        promptDialog.update(sim.prompt);
        curtain.set(curtain.value - frameDt / CURTAIN_FADE);
      } else if (states.current === 'Paused') {
        // Frozen: the last simulated pose, drawn once; the canvas keeps showing it.
        if (!pausedDrawn) {
          view.render(1, 0);
          pausedDrawn = true;
        }
        goalHud.update();
      } else {
        if (states.current === 'Prologue' && prologue) {
          for (const cue of prologue.advance(frameDt)) roomSound.prologue(cue);
          room.updatePrologue(prologue.time, frameDt);
          room.setCutsceneCamera(prologue.camera(room.aspect, cutsceneFrame));
          cutsceneOverlay.update({
            line: prologue.line(),
            lineProgress: prologue.lineProgress(),
            blackout: prologue.blackout(),
            note: prologue.time >= PROLOGUE_AT.note && prologue.time < PROLOGUE_AT.noteAway,
          });
        }
        // Before drawing: the frame that lifts the overlay must already show the room.
        // The stage failed to build (e.g. a cached models file older than the code): never stay stuck.
        if (states.current === 'Memory' && !memoryScene) {
          memoryReplay = null;
          states.go('Menu');
        }
        if (memoryScene?.done) finishMemory(false);
        if (memoryScene) {
          for (const cue of memoryScene.advance(frameDt)) roomSound.memory(cue);
          room.updateMemory(memoryScene.time);
          room.setCutsceneCamera(memoryScene.camera(room.aspect, cutsceneFrame));
          cutsceneOverlay.update({
            line: memoryScene.line(),
            lineProgress: memoryScene.lineProgress(),
            blackout: memoryScene.blackout(),
            note: false,
          });
        }
        room.setRightInset(menu.cardInset());
        room.render(frameDt);
        if (states.current === 'Menu' && room.loaded) display.probeFrame(frameDt);
        if (states.current === 'Menu') roomSound.clock(room.clockHalf);
        curtain.set(room.curtain);
        flightAge += frameDt;
        if (states.current === 'Prologue' && prologue?.done) finishPrologue(false);
        if (states.current === 'TransitionIn' && room.flyInDone && viewReady) {
          states.go('Playing');
        }
        if (states.current === 'TransitionOut' && room.flyOutDone) {
          room.endFly();
          states.go(leavingDone ? 'Sill' : 'Menu');
        }
        if (states.current === 'Sill' && room.celebrationDone) {
          // By itself only once, then from „Istorija“.
          states.go(firstFinish && canShowMemory(runGlobe) ? 'Memory' : 'Menu');
        }
      }
      curtain.update(frameDt);
    },
  );
  loop.start();

  if (debugEnabled(params)) {
    const roomViews = () =>
      room.cameraViews(prologue ? shotPositions(PROLOGUE, 0, PROLOGUE.duration) : []);
    installTestApi({
      get state() {
        return states.current;
      },
      get cameraAzimuth() {
        return view.azimuth;
      },
      // A getter: every new run replaces the simulation.
      get sim() {
        return sim;
      },
      teleport: (x, z) => {
        sim.teleport(x, z);
      },
      get flyProgress() {
        return room.flyProgress;
      },
      get prologueTime() {
        return prologue?.time ?? null;
      },
      seekPrologue: (time) => {
        if (!prologue) return;
        for (const cue of prologue.seek(time)) roomSound.prologue(cue);
      },
      get memoryTime() {
        return memoryScene?.time ?? null;
      },
      seekMemory: (time) => {
        if (!memoryScene) return;
        for (const cue of memoryScene.seek(time)) roomSound.memory(cue);
      },
      get roomReady() {
        return room.loaded;
      },
      pulsingGlobes: () => room.globes.flatMap((globe, i) => (globe.isPulsing ? [i] : [])),
      roomCamera: () => room.cameraPosition(),
      roomNight: () => room.nightShown(),
      roomToys: () => room.toyState(),
      toyScreenPos: (toy) => {
        const rect = canvas.getBoundingClientRect();
        const p = room.toyScreenPos(toy, rect.width, rect.height);
        return p ? { x: p.x + rect.left, y: p.y + rect.top } : null;
      },
      renderInfo: () => ({
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        quality: display.quality,
        programs: renderer.info.programs?.map((p) => p.cacheKey) ?? [],
      }),
      gameScene: () => view.scene,
      zFighting: async () => {
        const check = await import('./debug/zFightCheck');
        const state = states.current;
        if (state === 'TransitionIn' || state === 'TransitionOut') {
          throw new Error(`zFighting: no single scene in ${state}`);
        }
        const place = room.memoryPlace();
        if (place) return check.roomZFighting(place.scene, room.camera.far, place.views);
        return state === 'Playing' || state === 'Paused'
          ? check.gameZFighting(view.scene, view.camera)
          : check.roomZFighting(room.scene, room.camera.far, roomViews());
      },
      roomNearCuts: async () => {
        const check = await import('./debug/zFightCheck');
        const place = room.memoryPlace();
        return check.roomNearCuts(place?.scene ?? room.scene, place?.views ?? roomViews());
      },
      ruleObjects: () => view.ruleObjectCount(),
      debug: {
        use: (id) => useAt(sim, id),
        solve: (goalId) => {
          solveGoal(sim, goalId);
        },
        solveAll: () => {
          solveAll(sim);
        },
        breakBlock: (index) => breakBlock(sim, index),
        forceShake: (eventId) => {
          sim.shake.force(eventId ?? null);
        },
      },
      globeScreenPos: (index) => {
        const rect = canvas.getBoundingClientRect();
        const p = room.globeScreenPos(index, rect.width, rect.height);
        return p ? { x: p.x + rect.left, y: p.y + rect.top } : null;
      },
    });
  }
}

const app = document.getElementById('app');
if (app) boot(app);
