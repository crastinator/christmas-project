import { Howl } from 'howler';
import type { GlobeTheme } from '../globe/defs';
import type { Simulation } from '../sim/simulation';

const THEME = 0.32;
/** Metres the elf walks between two footsteps. */
export const STEP_LENGTH = 0.75;
/** Metres the elf slides on ice between two swishes of his boots. */
export const GLIDE_LENGTH = 1.8;
/** Globes with their own theme; the others play the forest's for now. */
const THEMES: Partial<Record<GlobeTheme, string>> = {
  forest: 'forest-theme',
  lakes: 'lakes-theme',
  bridges: 'bridges-theme',
};

type Cue =
  | 'shard'
  | 'solved'
  | 'step'
  | 'shake'
  | 'bell-0'
  | 'bell-1'
  | 'bell-2'
  | 'clank'
  | 'lamp'
  | 'pickup'
  | 'deliver'
  | 'reject'
  | 'ice-slide'
  | 'ice-crack'
  | 'ice-break'
  | 'ice-volley'
  | 'star-0'
  | 'star-1'
  | 'star-2'
  | 'star-3'
  | 'star-4'
  | 'star-melt'
  | 'wind'
  | 'letter'
  | 'fragile-crack'
  | 'fragile-break'
  | 'plank-lay'
  | 'plank-fall'
  | 'rope-creak'
  | 'beacon-ignite'
  | 'fall-whoosh'
  | 'span-collapse'
  | 'key-part'
  | 'gate-unlock'
  | 'bridge-step'
  | 'paper';

const GAINS: Record<Cue, number> = {
  shard: 0.7,
  solved: 0.6,
  step: 0.22,
  shake: 0.75,
  'bell-0': 0.55,
  'bell-1': 0.6,
  'bell-2': 0.65,
  clank: 0.5,
  lamp: 0.5,
  pickup: 0.5,
  deliver: 0.6,
  reject: 0.5,
  'ice-slide': 0.3,
  'ice-crack': 0.6,
  'ice-break': 0.7,
  'ice-volley': 0.6,
  'star-0': 0.5,
  'star-1': 0.5,
  'star-2': 0.5,
  'star-3': 0.5,
  'star-4': 0.55,
  'star-melt': 0.5,
  wind: 0.45,
  letter: 0.6,
  'fragile-crack': 0.65,
  'fragile-break': 0.7,
  'plank-lay': 0.36,
  'plank-fall': 0.58,
  'rope-creak': 0.35,
  'beacon-ignite': 0.65,
  'fall-whoosh': 0.66,
  'span-collapse': 0.7,
  'key-part': 0.7,
  'gate-unlock': 0.7,
  'bridge-step': 0.12,
  paper: 0.7,
};
/** Metres on a rope bridge between two creaks of its ropes. */
const CREAK_EVERY = 3;
/** Metres within which an enchanted spruce is heard (trukdis #11). */
const ICE_HEARD = 7;
/** Each enchanted spruce's own note (trukdis #15): far enough apart to tell by ear. */
const SPRUCE_CUES = ['star-0', 'star-1', 'star-3', 'star-4'] as const;
const STAR_CUES = ['star-0', 'star-1', 'star-2', 'star-3', 'star-4'] as const;

/**
 * Sounds inside a globe (art/audio/globe1.py, globe2.py): the globe's theme, footsteps (swishes
 * on ice) and the goals' and shakes' cues. The master volume and mute come from Howler (the menu's volume slider).
 */
export class GameSound {
  private readonly themes = new Map<string, Howl>();
  private theme: Howl;
  private readonly abyssWind: Howl;
  private inBridges = false;
  private readonly cues = {} as Record<Cue, Howl>;
  private offs: (() => void)[] = [];
  private playing = false;
  /** Metres walked on bridges since the ropes last creaked. */
  private creaked = 0;
  private visible = true;
  private muted = false;
  private walked = 0;

  constructor(baseUrl: string) {
    const sound = (name: string, volume: number, loop = false): Howl =>
      new Howl({ src: [`${baseUrl}audio/${name}.mp3`], volume, loop, preload: true });
    for (const name of new Set(Object.values(THEMES))) {
      const howl = sound(name, THEME, true);
      howl.on('load', () => {
        this.syncTheme();
      });
      this.themes.set(name, howl);
    }
    this.theme = this.themeFor('forest');
    this.abyssWind = sound('abyss-wind', 0.17, true);
    this.abyssWind.on('load', () => {
      this.syncTheme();
    });
    for (const cue of Object.keys(GAINS) as Cue[]) this.cues[cue] = sound(cue, GAINS[cue]);
  }

  private themeFor(globe: GlobeTheme): Howl {
    const howl =
      this.themes.get(THEMES[globe] ?? 'forest-theme') ?? this.themes.get('forest-theme');
    if (!howl) throw new Error('no forest theme');
    return howl;
  }

  /** Listens to a run's events; the previous run's listeners are dropped. */
  attach(sim: Simulation, globe: GlobeTheme = 'forest'): void {
    for (const off of this.offs) off();
    this.inBridges = globe === 'bridges';
    const theme = this.themeFor(globe);
    if (theme !== this.theme) {
      this.theme.stop();
      this.theme = theme;
    }
    this.syncTheme();
    this.walked = 0;
    this.creaked = 0;
    const ev = sim.events;
    let lastBreak = -1;
    const near = (p: { x: number; z: number }): boolean =>
      Math.hypot(p.x - sim.player.x, p.z - sim.player.z) < ICE_HEARD;
    this.offs = [
      ev.on('fragile:crack', () => {
        this.play('fragile-crack');
      }),
      ev.on('fragile:break', () => {
        const tick = sim.clock.tick;
        if (sim.shake.lastEvent === 'span-collapse' && sim.shake.locked) return;
        if (tick !== lastBreak) this.play('fragile-break');
        lastBreak = tick;
      }),
      ev.on('key:part', () => {
        this.play('key-part');
      }),
      ev.on('gate:unlocked', () => {
        this.play('gate-unlock');
      }),
      ev.on('glade:found', () => {
        this.play('wind');
      }),
      ev.on('glade:lit', (e) => {
        this.play(SPRUCE_CUES[e.tree] ?? 'star-0');
      }),
      ev.on('glade:touched', (e) => {
        this.play(e.right ? (SPRUCE_CUES[e.tree] ?? 'star-0') : 'star-melt');
      }),
      ev.on('glade:round', () => {
        this.play('key-part');
      }),
      ev.on('glade:open', () => {
        this.play('gate-unlock');
        this.play('solved');
      }),
      ev.on('plank:laid', () => {
        this.play('plank-lay');
      }),
      ev.on('plank:slid', () => {
        this.play('plank-fall');
      }),
      ev.on('beacon:lit', () => {
        this.play('beacon-ignite');
      }),
      ev.on('player:fall', () => {
        this.play('fall-whoosh');
      }),
      ev.on('letter:taken', () => {
        this.play('paper');
      }),
      ev.on('shake:peak', (e) => {
        if (e.event === 'span-collapse') this.play('span-collapse');
      }),
      ev.on('block:cracked', () => {
        this.play('ice-crack');
      }),
      ev.on('block:broken', () => {
        this.play('ice-break');
      }),
      ev.on('ice:freeze', (e) => {
        if (near(e)) this.play('fragile-crack', 1.15);
      }),
      ev.on('ice:volley', (e) => {
        if (near(e)) this.play('ice-volley');
      }),
      ev.on('ice:hit', () => {
        this.play('ice-crack');
      }),
      ev.on('ice:thaw', (e) => {
        if (near(e)) this.play('ice-break', 1.2);
      }),
      ev.on('star:point', (e) => {
        if (e.lines > 0) this.play(STAR_CUES[Math.min(e.lines, STAR_CUES.length) - 1] ?? 'star-0');
      }),
      ev.on('star:melted', () => {
        this.play('star-melt');
      }),
      ev.on('letter:blown', () => {
        this.play('wind');
      }),
      ev.on('letter:caught', () => {
        this.play('letter');
      }),
      ev.on('lamp:lit', () => {
        this.play('lamp');
      }),
      ev.on('goal:solved', () => {
        this.play('solved');
      }),
      ev.on('shard:collected', () => {
        this.play('shard');
      }),
      ev.on('present:pickup', () => {
        this.play('pickup');
      }),
      ev.on('present:delivered', () => {
        this.play('deliver');
      }),
      ev.on('present:rejected', () => {
        this.play('reject');
      }),
      ev.on('bell:rung', (e) => {
        this.play(e.size === 0 ? 'bell-0' : e.size === 1 ? 'bell-1' : 'bell-2');
        if (!e.correct) this.play('clank');
      }),
      ev.on('shake:start', () => {
        this.play('shake');
        // The theme ducks under the Grinch's chord.
        if (this.theme.playing()) this.theme.fade(THEME, THEME * 0.3, 300);
      }),
      ev.on('shake:settled', () => {
        if (this.theme.playing()) this.theme.fade(this.theme.volume(), THEME, 900);
      }),
    ];
  }

  /** In the globe: the theme plays (while the page is visible). */
  setPlaying(on: boolean): void {
    this.playing = on;
    this.syncTheme();
  }

  /** 0 % switches the game sounds off entirely (nothing starts, not even silently). */
  setVolume(percent: number): void {
    this.muted = percent <= 0;
    this.syncTheme();
  }

  setVisible(on: boolean): void {
    this.visible = on;
    this.syncTheme();
    // Howler keeps playing cues already started; a hidden tab must go quiet at once.
    if (!on) for (const s of Object.values(this.cues)) s.stop();
  }

  /**
   * Called every frame with the distance the elf moved; plays a footstep every stride, or on ice
   * a swish every glide.
   */
  walk(distance: number, onIce = false, onBridge = false): void {
    if (distance <= 0 || distance > 1) return;
    this.walked += distance;
    // On a plank bridge: wooden steps, and now and then the ropes creak under the elf.
    if (onBridge) this.creaked += distance;
    const stride = onIce && !onBridge ? GLIDE_LENGTH : STEP_LENGTH;
    if (this.walked < stride) return;
    this.walked -= stride;
    const rate = 0.9 + ((this.walked * 977) % 0.25);
    this.play(onBridge ? 'bridge-step' : onIce ? 'ice-slide' : 'step', rate);
    if (this.creaked >= CREAK_EVERY) {
      this.creaked = 0;
      this.play('rope-creak', 0.85 + rate * 0.15);
    }
  }

  private syncTheme(): void {
    const on = this.playing && this.visible && !this.muted;
    if (on && this.inBridges) {
      if (this.abyssWind.state() === 'loaded' && !this.abyssWind.playing()) this.abyssWind.play();
    } else if (this.abyssWind.playing()) this.abyssWind.stop();
    if (on && this.theme.state() === 'loaded' && !this.theme.playing()) {
      this.theme.volume(0);
      this.theme.play();
      this.theme.fade(0, THEME, 1200);
    } else if (!on && this.theme.playing()) {
      this.theme.stop();
    }
  }

  private play(cue: Cue, rate = 1): void {
    if (!this.playing || !this.visible || this.muted) return;
    const s = this.cues[cue];
    if (s.state() !== 'loaded') return;
    const id = s.play();
    s.rate(rate, id);
  }
}
