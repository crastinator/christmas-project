import { describe, expect, it, vi } from 'vitest';
import { breakBlock, solveGoal } from '../debug/autoplay';
import { Simulation } from '../sim/simulation';
import { generateWorld } from '../world/generate';
import { GameSound, GLIDE_LENGTH, STEP_LENGTH } from './gameSound';

const plays = vi.hoisted(() => new Map<string, ReturnType<typeof vi.fn>>());
const stops = vi.hoisted(() => new Map<string, ReturnType<typeof vi.fn>>());

vi.mock('howler', () => ({
  Howler: { volume: vi.fn() },
  Howl: class {
    readonly play = vi.fn(() => 1);
    readonly stop = vi.fn();
    readonly on = vi.fn();
    readonly fade = vi.fn();
    readonly rate = vi.fn();
    readonly volume = vi.fn(() => 0.3);
    readonly state = () => 'loaded';
    readonly playing = () => false;

    constructor(options: { src: string[] }) {
      plays.set(options.src[0] ?? '', this.play);
      stops.set(options.src[0] ?? '', this.stop);
    }
  },
}));

const count = (name: string): number => plays.get(`/audio/${name}.mp3`)?.mock.calls.length ?? 0;

describe('GameSound', () => {
  it('plays the goals cues only while in the globe and visible', () => {
    const sound = new GameSound('/');
    const sim = new Simulation({ seed: 4, world: generateWorld({ seed: 4 }), activeRules: [] });
    sound.attach(sim);
    sound.setPlaying(true);
    expect(count('forest-theme')).toBe(1);
    solveGoal(sim, 'lights');
    expect(count('lamp')).toBe(4);
    expect(count('solved')).toBe(1);
    expect(count('shard')).toBe(1);
    sound.setVisible(false);
    sim.shake.force();
    for (let i = 0; i < 120; i++) sim.tick({ moveX: 0, moveZ: 0 });
    expect(count('shake')).toBe(0);
  });

  it('plays the ice spell of trukdis #11 only near its spruce', () => {
    const sound = new GameSound('/');
    const sim = new Simulation({ seed: 4, world: generateWorld({ seed: 4 }), activeRules: [] });
    sound.attach(sim);
    sound.setPlaying(true);
    const { x, z } = sim.player;
    sim.events.emit('ice:volley', { x: x + 20, z });
    sim.events.flush();
    expect(count('ice-volley')).toBe(0);
    sim.events.emit('ice:volley', { x: x + 2, z });
    sim.events.flush();
    expect(count('ice-volley')).toBe(1);
  });

  it('stops cues already playing when the game is hidden', () => {
    const sound = new GameSound('/');
    const sim = new Simulation({ seed: 4, world: generateWorld({ seed: 4 }), activeRules: [] });
    sound.attach(sim);
    sound.setPlaying(true);
    const lamps = count('lamp');
    solveGoal(sim, 'lights');
    expect(count('lamp')).toBeGreaterThan(lamps);
    const stopped = stops.get('/audio/lamp.mp3')?.mock.calls.length ?? 0;
    sound.setVisible(false);
    expect(stops.get('/audio/lamp.mp3')?.mock.calls.length).toBe(stopped + 1);
  });

  it('stays silent at 0 % volume', () => {
    const sound = new GameSound('/');
    const theme = count('forest-theme');
    sound.setVolume(0);
    sound.setPlaying(true);
    sound.walk(5 * STEP_LENGTH * 0.2);
    expect(count('forest-theme')).toBe(theme);
    sound.setVolume(40);
    expect(count('forest-theme')).toBe(theme + 1);
  });

  it('steps once per stride and ignores teleports', () => {
    const sound = new GameSound('/');
    sound.setPlaying(true);
    const before = count('step');
    for (let i = 0; i < 10; i++) sound.walk(STEP_LENGTH / 2);
    expect(count('step') - before).toBe(5);
    sound.walk(6);
    expect(count('step') - before).toBe(5);
  });

  it('plays the lakes theme and the ice cues in globe 2', () => {
    const sound = new GameSound('/');
    const sim = new Simulation({ seed: 4, globeIndex: 2, activeRules: [] });
    sound.setPlaying(true);
    const theme = count('lakes-theme');
    sound.attach(sim, 'lakes');
    expect(count('lakes-theme')).toBe(theme + 1);
    const breaks = count('ice-break');
    expect(breakBlock(sim, 0)).toBe(true);
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(count('ice-break')).toBe(breaks + 1);
  });

  it('plays strings, abyss wind, plank and bridge sounds in globe 3', () => {
    const sound = new GameSound('/');
    const sim = new Simulation({ seed: 4, globeIndex: 3 });
    sound.attach(sim, 'bridges');
    sound.setPlaying(true);
    expect(count('bridges-theme')).toBe(1);
    expect(count('abyss-wind')).toBe(1);
    solveGoal(sim, 'bridge');
    expect(count('plank-lay')).toBeGreaterThanOrEqual(3);
    // Wooden steps on the planks, a rope creak only every few metres.
    const steps = count('bridge-step');
    for (let i = 0; i < 8; i++) sound.walk(0.4, false, true);
    expect(count('bridge-step') - steps).toBe(Math.floor((8 * 0.4) / STEP_LENGTH));
    expect(count('rope-creak')).toBe(1);
  });

  it('the letter on the far pillar rustles like paper', () => {
    const sound = new GameSound('/');
    const sim = new Simulation({ seed: 4, globeIndex: 3, activeRules: [] });
    sound.attach(sim, 'bridges');
    sound.setPlaying(true);
    const paper = count('paper');
    sim.events.emit('letter:taken', { x: 0, z: 0 });
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(count('paper')).toBe(paper + 1);
  });

  it('chimes for a key part and creaks the gate open (trukdis #5)', () => {
    const sound = new GameSound('/');
    const sim = new Simulation({ seed: 4, globeIndex: 3, activeRules: [] });
    sound.attach(sim, 'bridges');
    sound.setPlaying(true);
    const parts = count('key-part');
    const gates = count('gate-unlock');
    sim.events.emit('key:part', { index: 0, n: 1, total: 3 });
    sim.events.emit('gate:unlocked', { x: 0, z: 0 });
    sim.tick({ moveX: 0, moveZ: 0 });
    expect(count('key-part')).toBe(parts + 1);
    expect(count('gate-unlock')).toBe(gates + 1);
  });

  it('swishes once per glide on ice instead of stepping', () => {
    const sound = new GameSound('/');
    sound.setPlaying(true);
    const steps = count('step');
    const swishes = count('ice-slide');
    for (let i = 0; i < 8; i++) sound.walk(GLIDE_LENGTH / 2, true);
    expect(count('ice-slide') - swishes).toBe(4);
    expect(count('step')).toBe(steps);
  });
});
