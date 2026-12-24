import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { canReach, passableMask, reachable } from '../../nav/reach';
import { Simulation } from '../../sim/simulation';
import { DISRUPTIONS } from '..';
import { ASK_REACH, GUARDS, GUARD_RADIUS, placeGuards, RIDDLES, RiddleBook } from './logic';
import rule from '.';

const ID = rule.id;
const GUARD = `${ID}/guard:`;

function run(seed = 12345, globeIndex = 2): Simulation {
  return new Simulation({ seed, globeIndex, rules: [rule], activeRules: [ID] });
}

const guardItems = (sim: Simulation) =>
  [...sim.interactions.all()].filter((it) => it.id.startsWith(GUARD));

/** Guards that still stand in the way as obstacles. */
const standing = (sim: Simulation) =>
  guardItems(sim).filter((it) =>
    sim.world.obstacles.some((o) => o.x === it.x && o.z === it.z && o.r === GUARD_RADIUS),
  ).length;

/** Walks the elf up to the first guard that still bars the way and talks to him. */
function talk(sim: Simulation): void {
  const g = guardItems(sim).find((it) => it.enabled());
  if (!g) throw new Error('no guard left');
  const d = Math.hypot(g.x, g.z) || 1;
  sim.teleport(g.x - (g.x / d) * (ASK_REACH - 0.2), g.z - (g.z / d) * (ASK_REACH - 0.2));
  sim.tick({ moveX: 0, moveZ: 0, pressed: new Set(['interact']) });
}

describe('trukdis-12 logic', () => {
  it('two snowmen bar two star points on the lakes: askable from the start, the point out of reach (100 seeds)', () => {
    for (let seed = 0; seed < 100; seed++) {
      const world = run(seed).world;
      const guards = placeGuards(world, createRng(seed));
      expect(guards, `seed ${seed}`).toHaveLength(GUARDS);
      const star = world.lakes?.star.points ?? [];
      for (const g of guards) {
        expect(
          star.some((p) => Math.hypot(p.x - g.x, p.z - g.z) < 1e-9),
          `seed ${seed}`,
        ).toBe(true);
        expect(Math.hypot(g.x - world.spawn.x, g.z - world.spawn.z)).toBeGreaterThanOrEqual(2.5);
      }
      const barred = reachable(
        world.grid,
        passableMask(world.grid, [...world.obstacles, ...guards]),
        world.spawn,
      );
      for (const g of guards) {
        expect(canReach(world.grid, barred, g, ASK_REACH), `seed ${seed}`).toBe(true);
        // The star point under him cannot be touched (0.6 m) while he stands there.
        expect(canReach(world.grid, barred, g, 0.6), `seed ${seed}`).toBe(false);
      }
    }
  });

  it('stands somewhere in the other globes too, for the catalogue trial and any mix', () => {
    for (const globe of [1, 3, 4]) {
      for (let seed = 0; seed < 10; seed++) {
        const sim = run(seed, globe);
        expect(guardItems(sim).length, `globe ${globe} seed ${seed}`).toBeGreaterThan(0);
      }
    }
  });

  it('asks every riddle once a round, never the same twice in a row, and knows the right answer', () => {
    const book = new RiddleBook(createRng(3));
    let last = '';
    const round = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const asked = book.next();
      expect(asked.riddle.question).not.toBe(last);
      last = asked.riddle.question;
      expect(asked.answers).toHaveLength(3);
      expect(asked.answers[asked.right]).toBe(asked.riddle.answers[0]);
      if (i < RIDDLES.length) round.add(last);
    }
    expect(round.size).toBe(RIDDLES.length);
  });
});

describe('trukdis-12 with the other curses', () => {
  it('never stands where #5 put its gate, in any globe', () => {
    const gate = DISRUPTIONS.find((d) => d.id === 'trukdis-05');
    if (!gate) throw new Error('no #5');
    for (const globe of [1, 2, 3, 4]) {
      for (let seed = 0; seed < 10; seed++) {
        const sim = new Simulation({
          seed,
          globeIndex: globe,
          rules: [gate, rule],
          activeRules: [gate.id, ID],
        });
        for (const g of guardItems(sim)) {
          const others = sim.world.obstacles.filter(
            (o) => !(o.x === g.x && o.z === g.z && o.r === GUARD_RADIUS),
          );
          for (const o of others) {
            expect(
              Math.hypot(o.x - g.x, o.z - g.z),
              `globe ${globe} seed ${seed}`,
            ).toBeGreaterThanOrEqual(o.r + GUARD_RADIUS);
          }
        }
      }
    }
  });
});

describe('trukdis-12 in the game', () => {
  it('in front of a house nothing can be handed in past him, only after he steps aside', () => {
    let doors = 0;
    for (let seed = 0; seed < 30; seed++) {
      const sim = run(seed, 1);
      for (const g of guardItems(sim)) {
        const house = [...sim.interactions.all()].find(
          (it) => it.id.includes('/house:') && Math.hypot(it.x - g.x, it.z - g.z) <= GUARD_RADIUS,
        );
        if (!house) continue;
        doors++;
        // As if he carried this house's present.
        house.enabled = () => true;
        for (let k = 0; k < 16; k++) {
          for (const r of [0.8, 1, ASK_REACH, house.radius]) {
            const a = (k * Math.PI) / 8;
            const near = sim.interactions.nearest(g.x + Math.cos(a) * r, g.z + Math.sin(a) * r);
            expect(near?.id, `seed ${seed}`).not.toBe(house.id);
          }
        }
        sim.rules.deactivate(ID);
        expect(sim.interactions.nearest(house.x, house.z)?.id).toBe(house.id);
        break;
      }
    }
    expect(doors).toBeGreaterThan(5);
  });

  it('talking to a guard asks a question with three answers; the world waits for the answer', () => {
    const sim = run();
    talk(sim);
    const prompt = sim.prompt;
    expect(prompt?.title).toBe('rules.trukdis12.asks');
    expect(prompt?.answers).toHaveLength(3);
    const at = sim.clock.tick;
    sim.advance(60, { moveX: 1, moveZ: 0 });
    expect(sim.clock.tick).toBe(at);
  });

  it('a right answer: he steps aside, the way is open and he asks no more', () => {
    const sim = run();
    expect(standing(sim)).toBe(GUARDS);
    talk(sim);
    const prompt = sim.prompt;
    if (!prompt) throw new Error('no question');
    const right = RIDDLES.find((r) => r.question === prompt.question)?.answers[0];
    sim.answer(prompt.answers.findIndex((a) => a === right));
    expect(sim.prompt).toBeNull();
    expect(standing(sim)).toBe(GUARDS - 1);
    expect(guardItems(sim).filter((it) => it.enabled())).toHaveLength(GUARDS - 1);
    // Not sent back for a right answer.
    expect(
      Math.hypot(sim.player.x - sim.world.spawn.x, sim.player.z - sim.world.spawn.z),
    ).toBeGreaterThan(1);
  });

  it('a wrong answer sends the elf back to the start; the guard stays and asks something else', () => {
    const sim = run();
    talk(sim);
    const first = sim.prompt;
    if (!first) throw new Error('no question');
    const right = RIDDLES.find((r) => r.question === first.question)?.answers[0];
    sim.answer(first.answers.findIndex((a) => a !== right));
    expect(sim.player.x).toBe(sim.world.spawn.x);
    expect(sim.player.z).toBe(sim.world.spawn.z);
    expect(standing(sim)).toBe(GUARDS);
    talk(sim);
    expect(sim.prompt?.question).not.toBe(first.question);
  });

  it('leaves nothing behind when switched off, even with a question open', () => {
    const sim = run();
    const obstacles = sim.world.obstacles.length;
    talk(sim);
    expect(sim.prompt).not.toBeNull();
    sim.rules.deactivate(ID);
    expect(sim.prompt).toBeNull();
    expect(sim.world.obstacles).toHaveLength(obstacles - GUARDS);
    expect(guardItems(sim)).toHaveLength(0);
    const at = sim.clock.tick;
    sim.advance(1);
    expect(sim.clock.tick).toBe(at + 1);
  });
});
