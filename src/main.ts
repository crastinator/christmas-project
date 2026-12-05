import './style.css';
import { StateMachine } from './app/state';
import { MenuSound } from './audio/menuSound';
import { FixedLoop } from './core/loop';
import { randomSeed } from './core/rng';
import { debugEnabled, installTestApi } from './debug/testApi';
import { DISRUPTIONS } from './disruptions';
import { GLOBES } from './globe/defs';
import { t } from './i18n';
import { KeyboardInput } from './input/keyboard';
import { screenToWorld } from './input/iso';
import { GameView } from './render/gameView';
import { CLOCK_START_HOUR, RoomView, type RoomPick } from './room/roomView';
import type { RuleDef } from './rules/rule';
import { Simulation } from './sim/simulation';
import { FullscreenButton } from './ui/fullscreenButton';
import { Hud } from './ui/hud';
import { Menu, showFatal } from './ui/menu';
import {
  readMenuPreference,
  readMenuVolume,
  writeMenuPreference,
  writeMenuVolume,
} from './ui/menuPreferences';
import { canRequestVibration, MenuVibration, vibrationSupport } from './ui/menuVibration';
import { PauseMenu } from './ui/pauseMenu';
import { SnowCurtain } from './ui/snowCurtain';
import { TouchControls } from './ui/touchControls';

/** Seconds for the snow curtain to clear once the game is visible. */
const CURTAIN_FADE = 0.8;
/** Only the first globe is playable until globe progression exists (PLAN §11). */
const PLAYABLE_GLOBES = 1;

function readSeed(params: URLSearchParams): number {
  const raw = params.get('seed');
  const n = raw === null ? NaN : Number(raw);
  return Number.isInteger(n) ? n >>> 0 : randomSeed();
}

function boot(app: HTMLElement): void {
  const params = new URLSearchParams(location.search);
  const hud = new Hud(app);
  hud.setVisible(false);
  let view: GameView;
  try {
    view = new GameView(app, hud);
  } catch {
    showFatal(app, t('menu.noWebgl'));
    return;
  }

  let sim: Simulation;
  try {
    sim = new Simulation({ seed: readSeed(params), rules: DISRUPTIONS, view });
    view.attach(sim);
  } catch (err) {
    console.error(err);
    showFatal(app, t('menu.startFailed'));
    return;
  }
  hud.setCurses(
    sim.rules
      .activeIds()
      .map((id) => sim.rules.all().find((d) => d.id === id))
      .filter((d): d is RuleDef => d?.kind === 'disruption'),
  );

  const room = new RoomView(view.renderer);
  room.load(`${import.meta.env.BASE_URL}models/room.glb`).catch((err: unknown) => {
    // The menu still works without the room model; only the backdrop is missing.
    console.warn('Room model failed to load', err);
  });
  const curtain = new SnowCurtain(app);
  const states = new StateMachine();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  room.setReducedMotion(reducedMotion);
  const volume = readMenuVolume();
  const roomSound = new MenuSound(import.meta.env.BASE_URL, volume, !document.hidden);
  const vibrationMode = vibrationSupport(navigator);
  const vibration = new MenuVibration(
    vibrationMode === 'available' ? navigator.vibrate.bind(navigator) : undefined,
    readMenuPreference('vibration', !reducedMotion),
    () => canRequestVibration(document, navigator),
  );
  const activateSound = (event: Event): void => {
    if (event.isTrusted && states.current === 'Menu') roomSound.activate();
  };
  // A range slider drag can finish with pointerup without dispatching a click.
  const soundGestures = ['click', 'keydown', 'pointerup'] as const;
  for (const gesture of soundGestures) window.addEventListener(gesture, activateSound, true);
  document.addEventListener('visibilitychange', () => {
    roomSound.setVisible(!document.hidden);
    if (document.hidden) vibration.cancel();
  });
  const keyboard = new KeyboardInput(window);
  const touch = new TouchControls(app);
  new FullscreenButton(app);
  const canvas = view.renderer.domElement;

  const startGlobe = (index: number): void => {
    if (states.current !== 'Menu' || menu.panelOpen) return;
    menu.hide();
    canvas.style.cursor = '';
    states.go('TransitionIn');
    room.beginFlyIn(index, reducedMotion);
  };

  const menu = new Menu(
    app,
    DISRUPTIONS.filter((d) => d.kind === 'disruption'),
    {
      onPlay: () => {
        startGlobe(0);
      },
      volume,
      onVolume: (percent) => {
        roomSound.setVolume(percent);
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
        const name = t(GLOBES[pick.index]?.name ?? 'globe.forest');
        return pick.index < PLAYABLE_GLOBES
          ? t('room.globePlay', { name })
          : t('room.globeLocked', { name });
      }
      case 'map':
        return t('room.map');
      case 'coveredSill':
        return null;
      case 'toy':
        // Toys speak for themselves; only the clock tells how much of the night is left.
        return pick.toy === 'clock'
          ? t('room.clock', { hour: CLOCK_START_HOUR, left: 24 - CLOCK_START_HOUR })
          : null;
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
    const lockedGlobe = pick?.kind === 'globe' && pick.index >= PLAYABLE_GLOBES;
    room.highlight(lockedGlobe ? null : pick);
    menu.showTooltip(pick ? tooltipFor(pick) : null, e.clientX, e.clientY);
    const clickable = pick !== null && (pick.kind !== 'globe' || pick.index < PLAYABLE_GLOBES);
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
      (pick.kind === 'globe' && pick.index >= PLAYABLE_GLOBES)
    ) {
      menu.showTooltip(tooltipFor(pick), e.clientX, e.clientY);
    }
    if (pick.kind === 'globe' && pick.index < PLAYABLE_GLOBES) startGlobe(pick.index);
    else if (pick.kind === 'map') menu.openCatalog();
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
  const skip = (): void => {
    if (states.current === 'TransitionIn') room.skipFlyIn();
  };
  window.addEventListener('pointerdown', skip);
  window.addEventListener('keydown', skip);

  const pause = new PauseMenu(app, {
    onPause: () => {
      if (states.current === 'Playing') states.go('Paused');
    },
    onResume: () => {
      if (states.current === 'Paused') states.go('Playing');
    },
    onRespawn: () => {
      sim.respawn('manual');
      if (states.current === 'Paused') states.go('Playing');
    },
  });

  states.onChange((next, prev) => {
    if (next === 'TransitionIn') {
      roomSound.enterGlobe();
      vibration.play('globe');
      for (const gesture of soundGestures) window.removeEventListener(gesture, activateSound, true);
    }
    if (next === 'Playing') {
      roomSound.finishFlyIn();
      // Presses made in the menu or the pause card must not leak into play.
      keyboard.release();
      touch.drain();
      hud.setVisible(true);
      touch.setPlaying(true);
      pause.setPlaying(true);
    }
    if (prev === 'Paused') pause.hide();
    if (next === 'Paused') {
      touch.setPlaying(false);
      pause.show(sim.seed);
    }
  });
  window.addEventListener('keydown', (e) => {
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
      if (states.current !== 'Playing') return;
      const pressed = new Set([...keyboard.drain(), ...touch.drain()]);
      if (pressed.has('pause')) {
        states.go('Paused');
        return;
      }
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
    (alpha, frameDt) => {
      if (states.current === 'Playing') {
        view.render(alpha, frameDt);
        curtain.set(curtain.value - frameDt / CURTAIN_FADE);
      } else if (states.current === 'Paused') {
        // Frozen: the last simulated pose, no animation time.
        view.render(1, 0);
      } else {
        room.setRightInset(menu.cardInset());
        room.render(frameDt);
        if (states.current === 'Menu') roomSound.clock(room.clockHalf);
        curtain.set(room.curtain);
        if (states.current === 'TransitionIn' && room.flyInDone) states.go('Playing');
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
      sim,
      teleport: (x, z) => {
        sim.teleport(x, z);
      },
      get roomReady() {
        return room.loaded;
      },
      roomCamera: () => room.cameraPosition(),
      roomToys: () => room.toyState(),
      toyScreenPos: (toy) => {
        const rect = canvas.getBoundingClientRect();
        const p = room.toyScreenPos(toy, rect.width, rect.height);
        return p ? { x: p.x + rect.left, y: p.y + rect.top } : null;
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
