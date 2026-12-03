import { describe, expect, it } from 'vitest';
import {
  EYES_DURATION,
  HOP_DURATION,
  HOP_HEIGHT,
  KNOCK_WINDOW,
  PENDULUM_MAX,
  PENDULUM_REST,
  RoomToys,
  SMOKE_DURATION,
  toyForHit,
} from './toys';

function run(toys: RoomToys, seconds: number): void {
  for (let t = 0; t < seconds; t += 1 / 60) toys.update(1 / 60);
}

describe('room toys', () => {
  it('start cosy: fire burning, curtains open, candle lit, tree lights steady', () => {
    expect(new RoomToys().snapshot()).toEqual({
      fireOn: true,
      curtainsClosed: false,
      candleLit: true,
      tree: 'steady',
      eyesShown: 0,
      presentHops: 0,
    });
  });

  it('the fire goes out to embers and lights again', () => {
    const toys = new RoomToys();
    expect(toys.press('fire')).toBe('fire-off');
    run(toys, 3);
    expect(toys.fireOn).toBe(false);
    expect(toys.fire).toBeLessThan(0.01);
    expect(toys.press('fire')).toBe('fire-on');
    run(toys, 3);
    expect(toys.fire).toBeGreaterThan(0.99);
  });

  it('the curtains draw and open; a click on the drawn curtains opens them', () => {
    const toys = new RoomToys();
    toys.press('curtains');
    run(toys, 2);
    expect(toys.curtains).toBeGreaterThan(0.99);
    expect(toys.curtainsDrawn).toBe(true);
    expect(toys.press('window')).toBe('curtains');
    expect(toys.curtainsClosed).toBe(false);
    expect(toys.knock).toBe(0);
  });

  it('opening the covered sill cues fabric only when the curtains start opening', () => {
    const toys = new RoomToys();
    toys.press('curtains');
    run(toys, 2);
    expect(toys.curtainsDrawn).toBe(true);
    expect(toys.openCurtains()).toBe('curtains');
    expect(toys.curtainsDrawn).toBe(true);
    expect(toys.openCurtains()).toBeUndefined();
    expect(toys.curtainsClosed).toBe(false);
  });

  it('three quick knocks on the glass bring the Grinch to the window', () => {
    const toys = new RoomToys();
    for (let i = 0; i < 3; i++) {
      expect(toys.press('window')).toBe(i < 2 ? 'knock' : 'grinch');
      run(toys, 0.3);
    }
    expect(toys.eyesShown).toBe(1);
    expect(toys.eyes).toBeGreaterThan(0);
    run(toys, EYES_DURATION);
    expect(toys.eyes).toBe(0);
  });

  it('slow knocks do not', () => {
    const toys = new RoomToys();
    for (let i = 0; i < 5; i++) {
      toys.press('window');
      run(toys, KNOCK_WINDOW + 0.1);
    }
    expect(toys.eyesShown).toBe(0);
  });

  it('a blown-out candle smokes for a while', () => {
    const toys = new RoomToys();
    toys.press('candle');
    expect(toys.candleLit).toBe(false);
    expect(toys.smoke).toBe(SMOKE_DURATION);
    run(toys, SMOKE_DURATION + 0.1);
    expect(toys.smoke).toBe(0);
    toys.press('candle');
    expect(toys.candleLit).toBe(true);
  });

  it('the tree cycles steady → twinkle → off → steady', () => {
    const toys = new RoomToys();
    const seen = [];
    for (let i = 0; i < 3; i++) {
      toys.press('tree');
      seen.push(toys.tree);
    }
    expect(seen).toEqual(['twinkle', 'off', 'steady']);
  });

  it('the pendulum always swings; a push swings it harder, up to a limit, then it calms', () => {
    const toys = new RoomToys();
    let peak = 0;
    for (let t = 0; t < 2; t += 1 / 60) {
      toys.update(1 / 60);
      peak = Math.max(peak, Math.abs(toys.pendulum));
    }
    expect(peak).toBeGreaterThan(PENDULUM_REST * 0.9);
    for (let i = 0; i < 10; i++) expect(toys.press('clock')).toBe('clock');
    expect(toys.handJiggle).toBe(1);
    // No jump on a push: the angle changes only a little from one frame to the next.
    let prev = toys.pendulum;
    let biggestStep = 0;
    let top = 0;
    for (let t = 0; t < 3; t += 1 / 60) {
      toys.update(1 / 60);
      biggestStep = Math.max(biggestStep, Math.abs(toys.pendulum - prev));
      prev = toys.pendulum;
      top = Math.max(top, toys.pendulumAmp);
    }
    expect(biggestStep).toBeLessThan(0.02);
    expect(top).toBeGreaterThan(PENDULUM_REST * 2);
    expect(top).toBeLessThanOrEqual(PENDULUM_MAX);
    run(toys, 25);
    expect(toys.pendulumAmp).toBeLessThan(PENDULUM_REST * 1.05);
    expect(toys.handJiggle).toBeLessThan(0.01);
  });

  it('stockings, quill and straw ornament move when clicked and settle again', () => {
    const toys = new RoomToys();
    toys.press('stocking2');
    toys.press('quill');
    toys.press('straw');
    run(toys, 0.1);
    expect(Math.abs(toys.stockings[1].x)).toBeGreaterThan(0.05);
    expect(toys.stockings[0].x).toBe(0);
    expect(Math.abs(toys.quill.x)).toBeGreaterThan(0.01);
    expect(toys.strawSpin).toBeGreaterThan(5);
    run(toys, 10);
    expect(Math.abs(toys.stockings[1].x)).toBeLessThan(0.01);
    expect(Math.abs(toys.quill.x)).toBeLessThan(0.01);
    expect(toys.strawSpin).toBeLessThan(0.3);
  });

  it('a clicked present hops, turns a quarter and lands; clicks in the air do not stack', () => {
    const toys = new RoomToys();
    const hop = toys.presents[1];
    toys.press('present2');
    let peak = 0;
    for (let t = 0; t < HOP_DURATION * 0.8; t += 1 / 60) {
      toys.update(1 / 60);
      peak = Math.max(peak, hop.height);
      toys.press('present2');
    }
    expect(peak).toBeGreaterThan(HOP_HEIGHT * 0.95);
    expect(hop.hops).toBe(1);
    expect(toys.presents[0].height).toBe(0);
    run(toys, 1);
    expect(hop.height).toBe(0);
    expect(hop.squash).toBe(1);
    expect(Math.abs(hop.turn)).toBeCloseTo(Math.PI / 2);
  });

  it('a present keeps its landing angle at the start of the next hop', () => {
    const toys = new RoomToys();
    const hop = toys.presents[0];
    expect(hop.turn).toBe(0);
    expect(hop.squash).toBe(1);
    toys.press('present1');
    toys.update(HOP_DURATION);
    const landed = hop.turn;
    expect(landed).toBeCloseTo(Math.PI / 2);
    toys.press('present1');
    expect(hop.turn).toBe(landed);
    toys.update(HOP_DURATION);
    expect(hop.turn).toBeCloseTo(0);
  });

  it('reduced motion: presents hop lower, turn less and squash less', () => {
    const calm = new RoomToys();
    calm.setReducedMotion(true);
    const full = new RoomToys();
    const quietHop = calm.presents[0];
    const fullHop = full.presents[0];
    for (const toys of [calm, full]) {
      toys.press('present1');
      toys.update(0.04);
    }
    expect(quietHop.squash).toBeGreaterThan(fullHop.squash);
    for (const toys of [calm, full]) toys.update(HOP_DURATION / 2 - 0.04);
    expect(quietHop.height).toBeGreaterThan(0);
    expect(quietHop.height).toBeLessThan(fullHop.height);
    expect(quietHop.turn).toBeGreaterThan(0);
    expect(quietHop.turn).toBeLessThan(fullHop.turn);
    for (const toys of [calm, full]) toys.update(HOP_DURATION / 2 + 0.125);
    expect(quietHop.squash).toBeGreaterThan(fullHop.squash);
    expect(quietHop.squash).toBeLessThan(1);
  });

  it('reduced motion: smaller pushes', () => {
    const calm = new RoomToys();
    calm.setReducedMotion(true);
    const full = new RoomToys();
    calm.press('stocking1');
    full.press('stocking1');
    expect(calm.stockings[0].v).toBeLessThan(full.stockings[0].v);
  });

  it('springs stay stable on a long frame', () => {
    const toys = new RoomToys();
    toys.press('stocking1');
    toys.update(0.5);
    expect(Number.isFinite(toys.stockings[0].x)).toBe(true);
    expect(Math.abs(toys.stockings[0].x)).toBeLessThan(1);
  });

  it('maps click boxes in room.glb to toys', () => {
    expect(toyForHit('Hit_Fireplace')).toBe('fire');
    expect(toyForHit('Hit_Curtain_2')).toBe('curtains');
    expect(toyForHit('Hit_Stocking_2')).toBe('stocking2');
    expect(toyForHit('Hit_Clock')).toBe('clock');
    expect(toyForHit('Hit_Present_3')).toBe('present3');
    expect(toyForHit('Hit_Map')).toBeNull();
    expect(toyForHit('Toy_Tree')).toBeNull();
  });
});
