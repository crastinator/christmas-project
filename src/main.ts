import * as THREE from 'three';
import './style.css';
import { StateMachine } from './app/state';
import { GameSound } from './audio/gameSound';
import { MenuSound } from './audio/menuSound';
import { FixedLoop } from './core/loop';
import { randomSeed } from './core/rng';
import type { Models } from './render/kit';
import { loadSave, storeSave, withCompleted } from './save/save';
import { MEMORY_BRIDGES, MEMORY_FOREST, MEMORY_LAKES, MemoryScene } from './ui/memoryScene';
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
import {
  FpsProbe,
  initialQuality,
  isSoftwareRenderer,
  pixelRatioFor,
  QUALITY,
  ResolutionGovernor,
  qualityAfterProbe,
  rendererName,
  type QualityLevel,
} from './render/quality';
import { clockHour } from './room/clock';
import { RoomView, type RoomPick } from './room/roomView';
import type { RuleDef } from './rules/rule';
import { Simulation } from './sim/simulation';
import { FullscreenButton } from './ui/fullscreenButton';
import { GoalHud } from './ui/goalHud';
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
/** Seconds between room frames while the memory card covers it. */
const MEMORY_ROOM_FRAME = 0.1;
/** The memory shown after each globe, in play order. */
const MEMORIES = [MEMORY_FOREST, MEMORY_LAKES, MEMORY_BRIDGES] as const;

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
  const resize = (): void => {
    pausedDrawn = false;
    const w = app.clientWidth || window.innerWidth;
    const h = app.clientHeight || window.innerHeight;
    renderer.setSize(w, h);
    postFx.setSize(w, h);
  };
  let quality: QualityLevel = savedQuality ?? initialQuality(software);
  const governor = new ResolutionGovernor();
  const applyPixelRatio = (): void => {
    const full = pixelRatioFor(window.devicePixelRatio, software, QUALITY[quality].maxPixelRatio);
    renderer.setPixelRatio(full * governor.scale);
  };
  const applyQuality = (level: QualityLevel): void => {
    quality = level;
    const profile = QUALITY[level];
    governor.reset();
    applyPixelRatio();
    renderer.shadowMap.enabled = profile.shadows;
    postFx.configure(profile);
    view.setQuality(profile);
    resize();
  };
  applyQuality(quality);
  window.addEventListener('resize', resize);
  // First run: measure the menu for a moment and step down if the machine struggles (K11).
  /** A profile the player picked is final: a later probe result must not replace it. */
  let probeActive = !savedQuality;
  const probe = savedQuality
    ? null
    : new FpsProbe(2, (fps) => {
        if (!probeActive) return;
        probeActive = false;
        const next = qualityAfterProbe(quality, fps);
        if (next !== quality) applyQuality(next);
        writeQuality(next);
        menu.setQuality(next);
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
  let roomDt = 0;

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
  room
    .load(`${import.meta.env.BASE_URL}models/room.glb`, models)
    .then(() => {
      room.setProgress(save.completed);
    })
    .catch((err: unknown) => {
      // The menu still works without the room model; only the backdrop is missing.
      console.warn('Room model failed to load', err);
    });
  const memory = new MemoryScene(app);
  /** Whether the run being left was finished (shards to the sky) or abandoned (straight back). */
  let leavingDone = false;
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
   * Leaves the globe: finished → shards to the sky and a memory; abandoned → back to the room.
   * A catalogue trial is practice: it never counts as the globe done.
   */
  const leaveGlobe = (finished: boolean): void => {
    completeFor = -1;
    leavingDone = finished && runTrial === null && pinnedGlobe !== runGlobe;
    if (leavingDone) save = storeSave(withCompleted(save, GLOBES[runGlobe]?.id ?? 'forest'));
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
      onTryCurse: (id) => {
        startGlobe(0, id);
      },
      volume,
      quality,
      onQuality: (level) => {
        probeActive = false;
        applyQuality(level);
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
    if (next === 'TransitionIn' || next === 'TransitionOut') {
      // Every run starts sharp and the room is drawn sharp again; a slow globe steps down again
      // within a couple of seconds.
      const scale = governor.scale;
      governor.reset();
      if (scale !== 1) {
        applyPixelRatio();
        resize();
      }
    }
    if (next === 'TransitionIn') {
      // Not at attach: on a first run that is the menu, where compiling would skew the FPS probe.
      if (viewReady) view.precompile();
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
    if (next === 'Sill') room.celebrate(runGlobe, save.completed.length * 3, reducedMotion);
    if (next === 'Memory') {
      memory.show(MEMORIES[runGlobe] ?? MEMORY_FOREST, () => {
        states.go('Menu');
      });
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
      const actions = [...keyboard.drain(), ...touch.drain()];
      if (states.current === 'Paused' && actions.includes('pause')) {
        states.go('Playing');
        return;
      }
      if (states.current !== 'Playing') return;
      if (actions.includes('pause')) {
        states.go('Paused');
        return;
      }
      if (completeFor >= 0) {
        completeFor += 1 / 60;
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
        // Software rasterisers already run at half resolution (and CI must stay deterministic).
        if (!software && governor.frame(rawFrameDt) !== null) {
          applyPixelRatio();
          resize();
        }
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
        touch.setAction(sim.focus ? t(sim.focus.verb) : null);
        curtain.set(curtain.value - frameDt / CURTAIN_FADE);
      } else if (states.current === 'Paused') {
        // Frozen: the last simulated pose, drawn once; the canvas keeps showing it.
        if (!pausedDrawn) {
          view.render(1, 0);
          pausedDrawn = true;
        }
        goalHud.update();
      } else {
        roomDt += frameDt;
        // Behind the near-opaque memory card a few room frames a second are enough.
        if (states.current !== 'Memory' || roomDt >= MEMORY_ROOM_FRAME) {
          room.setRightInset(menu.cardInset());
          room.render(roomDt);
          roomDt = 0;
        }
        if (states.current === 'Menu' && room.loaded) probe?.frame(frameDt);
        if (states.current === 'Menu') roomSound.clock(room.clockHalf);
        curtain.set(room.curtain);
        flightAge += frameDt;
        if (states.current === 'TransitionIn' && room.flyInDone && viewReady) {
          states.go('Playing');
        }
        if (states.current === 'TransitionOut' && room.flyOutDone) {
          room.endFly();
          states.go(leavingDone ? 'Sill' : 'Menu');
        }
        if (states.current === 'Sill' && room.celebrationDone) states.go('Memory');
      }
      curtain.update(frameDt);
    },
  );
  loop.start();

  if (debugEnabled(params)) {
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
      get roomReady() {
        return room.loaded;
      },
      pulsingGlobes: () => room.globes.flatMap((globe, i) => (globe.isPulsing ? [i] : [])),
      roomCamera: () => room.cameraPosition(),
      roomToys: () => room.toyState(),
      toyScreenPos: (toy) => {
        const rect = canvas.getBoundingClientRect();
        const p = room.toyScreenPos(toy, rect.width, rect.height);
        return p ? { x: p.x + rect.left, y: p.y + rect.top } : null;
      },
      renderInfo: () => ({
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        quality,
      }),
      gameScene: () => view.scene,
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
