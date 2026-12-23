import { Howl, Howler } from 'howler';
import type { MemoryCue } from '../cutscene/memory';
import type { PrologueCue } from '../cutscene/prologue';
import type { ToyCue } from '../room/toys';

const FIRE = 0.34;
const EMBERS = 0.028;
const MUSIC = 0.16;
/** The music box after the star goes out: quieter, but still there. */
const MUSIC_DARK = 0.06;
const MEMORY_WIND = 0.3;
const STUDY_BOX = 0.5;
/** The gust that takes the letter. */
const MEMORY_GUST = 0.6;
/** The wind once Santa has come. */
const SHELTERED_WIND = 0.1;

type FinaleCue =
  | 'sleighPast'
  | 'lanternOut'
  | 'shardsJoin'
  | 'starWhole'
  | 'midnight'
  | 'sleighLands'
  | 'tuneWhole';

/** The room mix is presentation-only and only starts after a trusted player gesture. */
export class MenuSound {
  private readonly music: Howl;
  private readonly fire: Howl;
  private readonly tick: Howl;
  private readonly effects: Record<ToyCue, Howl>;
  private readonly globe: Howl;
  private readonly prologueCues: Partial<Record<PrologueCue, Howl>>;
  private readonly memoryWind: Howl;
  private readonly memoryBox: Howl;
  /** Memory II: the rest of the tune, and the pen; both end with the past. */
  private readonly memoryBoxAway: Howl;
  private readonly quill: Howl;
  /** Memory III: the ropes of the bridges, and the tune the drawer ends. */
  private readonly ropes: Howl;
  private readonly studyBox: Howl;
  private readonly drawerOpen: Howl;
  private readonly drawerShut: Howl;
  private readonly finale: Record<FinaleCue, Howl>;
  /** In a memory the study's fire and music are gone. */
  private hushed = false;
  private windOn = false;
  /** The wind's level now, for when it starts late or again after the tab was hidden. */
  private windLevel = MEMORY_WIND;
  private globeHits = 0;
  private activated = false;
  private inRoom = true;
  private fireOn = true;
  /** The music box's level now: dimmed from the star going out until the prologue ends. */
  private musicLevel = MUSIC;
  private lastClockHalf: boolean | undefined;

  constructor(
    baseUrl: string,
    private volumePercent: number,
    private visible: boolean,
  ) {
    const sound = (name: string, volume: number, loop = false): Howl =>
      new Howl({ src: [`${baseUrl}audio/${name}.mp3`], volume, loop });

    this.music = sound('music-box', MUSIC, true);
    this.fire = sound('fire-crackle', FIRE, true);
    this.tick = sound('tick', 0.14);
    this.effects = {
      'fire-on': sound('fire-ignite', 0.5),
      'fire-off': sound('fire-embers', 0.24),
      curtains: sound('curtains', 0.2),
      knock: sound('window-knock', 0.87),
      grinch: sound('grinch-sting', 0.32),
      clock: sound('clock-push', 0.43),
    };
    this.globe = sound('globe-enter', 0.28);
    const shards = sound('shards-fly', 0.45);
    this.prologueCues = {
      handRise: this.effects.grinch,
      starCrack: sound('ice-crack', 0.5),
      starShatter: sound('star-shatter', 0.75),
      shardsIn: shards,
      globeHit: sound('shard', 0.3),
      note: sound('paper', 0.6),
      tick: this.tick,
      lantern: sound('lamp', 0.45),
    };
    this.memoryWind = sound('abyss-wind', MEMORY_WIND, true);
    this.memoryBox = sound('memory-box', 0.6);
    this.memoryBoxAway = sound('memory-box-2', 0.6);
    this.quill = sound('quill', 0.22);
    this.ropes = sound('rope-creak', 0.22);
    this.studyBox = sound('memory-study', STUDY_BOX);
    this.drawerOpen = sound('drawer-open', 0.4);
    this.drawerShut = sound('drawer-shut', 0.4);
    this.finale = {
      sleighPast: sound('sleigh-past', 0.4),
      lanternOut: this.effects['fire-off'],
      shardsJoin: shards,
      starWhole: sound('star-whole', 0.6),
      midnight: sound('midnight', 0.55),
      sleighLands: sound('sleigh-lands', 0.5),
      tuneWhole: sound('memory-tune', 0.65),
    };
    Howler.volume(volumePercent / 100);
    this.music.on('load', () => {
      this.startLoop(this.music, this.musicGain);
    });
    this.fire.on('load', () => {
      this.startLoop(this.fire, this.fireGain);
    });
    this.memoryWind.on('load', () => {
      if (this.windOn) this.startLoop(this.memoryWind, this.windLevel);
    });
  }

  activate(): void {
    if (this.activated) return;
    this.activated = true;
    this.startRoom();
  }

  setVolume(percent: number): void {
    const wasMuted = this.volumePercent === 0;
    this.volumePercent = percent;
    // Master gain scales the mix without interrupting individual sound fades.
    Howler.volume(percent / 100);
    if (percent === 0) this.stopAll();
    else if (wasMuted) this.startRoom();
  }

  setVisible(on: boolean): void {
    this.visible = on;
    if (on) this.startRoom();
    else this.stopAll();
  }

  toy(cue: ToyCue): void {
    if (!this.inRoom) return;
    if (cue === 'fire-on' || cue === 'fire-off') {
      this.fireOn = cue === 'fire-on';
      if (this.fire.playing()) this.fire.fade(this.fire.volume(), this.fireGain, 520);
      const previous = this.effects[this.fireOn ? 'fire-off' : 'fire-on'];
      if (previous.playing()) previous.stop();
    }
    if (cue === 'grinch') this.play(this.effects.knock);
    this.play(this.effects[cue]);
  }

  /** A prologue moment (src/cutscene/prologue.ts); the music dims when the star goes out. */
  prologue(cue: PrologueCue): void {
    if (!this.inRoom) return;
    if (cue === 'starShatter') {
      this.musicLevel = MUSIC_DARK;
      if (this.music.playing()) this.music.fade(this.music.volume(), MUSIC_DARK, 900);
    }
    const sound = this.prologueCues[cue];
    // Each globe's shards land a step higher.
    const rate = cue === 'globeHit' ? 0.9 + (this.globeHits++ % 4) * 0.08 : 1;
    if (sound) this.play(sound, rate);
  }

  /** Skipped: what it was in the middle of must not ring on over the room. */
  silencePrologue(): void {
    for (const sound of Object.values(this.prologueCues)) {
      if (sound.state() === 'loaded') sound.stop();
    }
  }

  /** The music box back at its room volume (a replayed prologue that ends in the room). */
  endPrologue(): void {
    this.musicLevel = MUSIC;
    if (this.music.playing()) this.music.fade(this.music.volume(), MUSIC, 900);
  }

  /**
   * A memory's moment (src/cutscene/memory.ts): the study falls silent on the way into the
   * old globe; in the past only the wind and the slow music box; back in the study only the clock.
   */
  memory(cue: MemoryCue): void {
    if (!this.inRoom) return;
    switch (cue) {
      case 'wake':
        if (this.prologueCues.globeHit) this.play(this.prologueCues.globeHit, 0.7);
        break;
      case 'enter':
        this.hushed = true;
        for (const loop of [this.music, this.fire]) {
          if (loop.playing()) loop.fade(loop.volume(), 0, 1200);
        }
        this.play(this.globe, 0.8);
        break;
      case 'past':
        this.windOn = true;
        this.windLevel = MEMORY_WIND;
        this.startLoop(this.memoryWind, this.windLevel);
        break;
      case 'musicBox':
        this.play(this.memoryBox);
        break;
      case 'musicBoxAway':
        this.play(this.memoryBoxAway);
        break;
      case 'quill':
        this.play(this.quill);
        break;
      case 'letterGone':
        if (this.prologueCues.note) this.play(this.prologueCues.note);
        this.fadeWind(MEMORY_GUST, 700);
        break;
      case 'drawerOpen':
        this.play(this.drawerOpen);
        break;
      case 'drawerShut':
        this.play(this.drawerShut);
        // Memory III's tune ends with the drawer: gone at its knock.
        this.studyBox.fade(this.studyBox.volume(), 0, 800);
        break;
      case 'ropes':
        this.play(this.ropes);
        break;
      case 'letterTaken':
        if (this.prologueCues.note) this.play(this.prologueCues.note, 0.85);
        this.studyBox.volume(STUDY_BOX);
        this.play(this.studyBox);
        break;
      case 'study':
      case 'present':
        this.stopMemory();
        break;
      case 'tick':
        this.play(this.tick);
        break;
      case 'tuneWhole':
        this.fadeWind(SHELTERED_WIND, 2500);
        this.play(this.finale[cue]);
        break;
      case 'home':
        // The tune rings on in the study; only the wind stays on the mountain.
        this.windOn = false;
        if (this.memoryWind.state() === 'loaded') this.memoryWind.stop();
        break;
      default:
        this.play(this.finale[cue]);
    }
  }

  /**
   * The study's fire and music come back after a memory, played out or skipped. Played out, the
   * finale's tune rings on for its last second.
   */
  endMemory(skipped: boolean): void {
    this.stopMemory(skipped ? undefined : this.finale.tuneWhole);
    this.hushed = false;
    this.startRoom();
    if (this.music.playing()) this.music.fade(this.music.volume(), this.musicLevel, 1500);
    if (this.fire.playing()) this.fire.fade(this.fire.volume(), this.fireGain, 1500);
  }

  /** What a memory plays once and a skip must silence. */
  private get memoryOnce(): readonly Howl[] {
    return [
      this.memoryBox,
      this.memoryBoxAway,
      this.quill,
      this.ropes,
      this.studyBox,
      this.drawerOpen,
      this.drawerShut,
      ...Object.values(this.finale),
    ];
  }

  private stopMemory(ringing?: Howl): void {
    this.windOn = false;
    for (const sound of [this.memoryWind, ...this.memoryOnce]) {
      if (sound !== ringing && sound.state() === 'loaded') sound.stop();
    }
  }

  clock(half: boolean | undefined): void {
    const last = this.lastClockHalf;
    this.lastClockHalf = half;
    if (!this.inRoom || half === undefined || last === undefined || half === last) return;
    this.play(this.tick, half ? 0.86 : 1);
  }

  enterGlobe(): void {
    if (!this.inRoom) return;
    this.inRoom = false;
    // A prologue that leads into a globe ends here; the room is back to normal on return.
    this.musicLevel = MUSIC;
    for (const loop of [this.fire, this.music]) {
      if (loop.playing()) loop.fade(loop.volume(), 0, 620);
      else loop.stop();
    }
    this.play(this.globe);
  }

  /** Back from a globe: the room's music and fire fade in again. */
  returnToRoom(): void {
    if (this.inRoom) return;
    this.inRoom = true;
    this.startRoom();
  }

  /** End the room mix; the entrance chime may finish even when the fly-in is skipped. */
  finishFlyIn(): void {
    for (const sound of [
      this.music,
      this.fire,
      this.tick,
      this.memoryWind,
      ...this.memoryOnce,
      ...Object.values(this.effects),
    ]) {
      if (sound.state() === 'loaded') sound.stop();
    }
  }

  stopAll(): void {
    this.finishFlyIn();
    this.silencePrologue();
    if (this.globe.state() === 'loaded') this.globe.stop();
  }

  private get musicGain(): number {
    return this.hushed ? 0 : this.musicLevel;
  }

  private get fireGain(): number {
    if (this.hushed) return 0;
    return this.fireOn ? FIRE : EMBERS;
  }

  private get canPlay(): boolean {
    return this.activated && this.volumePercent > 0 && this.visible;
  }

  private startRoom(): void {
    this.startLoop(this.music, this.musicGain);
    this.startLoop(this.fire, this.fireGain);
    if (this.windOn) this.startLoop(this.memoryWind, this.windLevel);
  }

  private fadeWind(level: number, ms: number): void {
    this.windLevel = level;
    if (this.memoryWind.playing()) this.memoryWind.fade(this.memoryWind.volume(), level, ms);
  }

  private startLoop(sound: Howl, volume: number): void {
    if (!this.inRoom || !this.canPlay || sound.state() !== 'loaded' || sound.playing()) return;
    sound.volume(volume);
    sound.play();
  }

  private play(sound: Howl, rate = 1): void {
    // Don't queue a cue for later: if loading is slow, a belated knock won't match the animation.
    if (!this.canPlay || sound.state() !== 'loaded') return;
    sound.stop();
    sound.rate(rate);
    sound.play();
  }
}
