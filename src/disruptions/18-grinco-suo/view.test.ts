import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import type { ViewHost } from '../../rules/rule';
import { Simulation } from '../../sim/simulation';
import rule from '.';

vi.mock('howler', () => ({
  Howl: class {
    state = () => 'unloaded';
    unload = vi.fn();
  },
}));

const disposed = vi.fn();
const model = { fails: false };
vi.mock('../../render/kit', () => ({
  actorLoader: () => () => {
    if (model.fails) return Promise.reject(new Error('offline'));
    const scene = new THREE.Group();
    const head = new THREE.Group();
    head.name = 'Head';
    const jaw = new THREE.Group();
    jaw.name = 'Jaw';
    head.add(jaw);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    shoe.name = 'LooseBoot';
    scene.add(head, shoe);
    return Promise.resolve({
      scene,
      mixer: new THREE.AnimationMixer(scene),
      actions: new Map(),
      dispose: disposed,
    });
  },
}));

function host(world: THREE.Group): {
  view: ViewHost;
  frame: (alpha?: number) => void;
  shown: () => string[];
} {
  const frames = new Set<(alpha: number) => void>();
  const indicators: Parameters<ViewHost['addIndicator']>[0][] = [];
  return {
    view: {
      addToWorld: (o) => {
        world.add(o);
        return () => o.removeFromParent();
      },
      addIndicator: (def) => {
        indicators.push(def);
        return () => undefined;
      },
      addButton: () => () => undefined,
      addShot: () => () => undefined,
      hideTree: () => () => undefined,
      lowDetail: () => false,
      elf: () => null,
      onFrame: (fn) => {
        frames.add(fn);
        return () => frames.delete(fn);
      },
    },
    frame: (alpha = 0) => {
      for (const fn of frames) fn(alpha);
    },
    shown: () => indicators.filter((i) => i.visible()).map((i) => i.text()),
  };
}

/** Steps until the dog has grabbed the standing elf's boot. */
function loseBoot(sim: Simulation, eachStep?: () => void): void {
  const base = sim.stats.get('player.moveSpeed', 1);
  for (let tick = 0; tick < 60 * 40 && sim.stats.get('player.moveSpeed', 1) === base; tick++) {
    sim.advance(1);
    eachStep?.();
  }
  expect(sim.stats.get('player.moveSpeed', 1)).toBeLessThan(base);
}

describe('trukdis-18 view', () => {
  it("hides the elf's own boot while the dog has it, and puts it back when switched off", async () => {
    const world = new THREE.Group();
    const elf = new THREE.Group();
    const elfBoot = new THREE.Group();
    elfBoot.name = 'LeftBoot';
    elf.add(elfBoot);
    world.add(elf);
    const { view, frame } = host(world);
    const sim = new Simulation({
      seed: 12345,
      globeIndex: 1,
      rules: [rule],
      activeRules: [rule.id],
      view,
    });
    await Promise.resolve();
    loseBoot(sim);
    frame();
    expect(elfBoot.scale.x).toBeLessThan(0.01);
    expect(world.getObjectByName('Grinch_Dog_Boot')?.visible).toBe(true);

    sim.rules.deactivate(rule.id);
    expect(elfBoot.scale.x).toBe(1);
    expect(disposed).toHaveBeenCalledTimes(1);
    expect(world.children).toEqual([elf]);
  });

  it('turns the head to the elf by at most 0.9 rad, however long no clip moves it', async () => {
    const world = new THREE.Group();
    const { view, frame } = host(world);
    const sim = new Simulation({
      seed: 3,
      globeIndex: 1,
      rules: [rule],
      activeRules: [rule.id],
      view,
    });
    await Promise.resolve();
    const head = world.getObjectByName('Head');
    if (!head) throw new Error('no head');
    const rest = new THREE.Quaternion();
    let most = 0;
    const look = () => {
      frame();
      most = Math.max(most, head.quaternion.angleTo(rest));
    };
    loseBoot(sim, look);
    sim.advance(4 * 60);
    const dog = world.getObjectByName('Grinch_Dog');
    frame();
    if (!dog) throw new Error('no dog');
    // Nearly behind it as it sits by the boot, farther round than the head turns; out of reach of both.
    const { x, z } = dog.position;
    const behind = dog.rotation.y + 2.5;
    sim.teleport(x + Math.sin(behind) * 1.6, z + Math.cos(behind) * 1.6);
    for (let tick = 0; tick < 3 * 60; tick++) {
      sim.advance(1);
      look();
    }
    expect(most).toBeGreaterThan(0.5);
    expect(most).toBeLessThanOrEqual(0.9 + 1e-6);
  });

  it('the prints of the left foot lie on the left of his way, the sock ones too', async () => {
    const world = new THREE.Group();
    const { view, frame } = host(world);
    const sim = new Simulation({
      seed: 12345,
      globeIndex: 1,
      rules: [rule],
      activeRules: [rule.id],
      view,
    });
    await Promise.resolve();
    loseBoot(sim);
    const from = { x: sim.player.x, z: sim.player.z };
    sim.advance(30, { moveX: 0, moveZ: 1 });
    frame();
    const prints = world.getObjectByName('Elf_Footprints');
    if (!(prints instanceof THREE.InstancedMesh)) throw new Error('no prints');
    const m = new THREE.Matrix4();
    const at = new THREE.Vector3();
    const size = new THREE.Vector3();
    const sides: { sock: boolean; left: boolean }[] = [];
    for (let i = 0; i < prints.count; i++) {
      prints.getMatrixAt(i, m);
      at.setFromMatrixPosition(m);
      if (at.z < from.z + 0.2) continue;
      sides.push({ sock: size.setFromMatrixScale(m).x < 0.9, left: at.x > from.x });
    }
    expect(sides.length).toBeGreaterThan(3);
    // Walking towards +z his left is +x.
    for (const { sock, left } of sides) expect(left).toBe(sock);
  });

  it('stands still while another rule has the stage', async () => {
    const world = new THREE.Group();
    const { view, frame } = host(world);
    const sim = new Simulation({
      seed: 12345,
      globeIndex: 1,
      rules: [rule],
      activeRules: [rule.id],
      view,
    });
    await Promise.resolve();
    const dog = world.getObjectByName('Grinch_Dog');
    if (!dog) throw new Error('no dog');
    const drawn = (alpha: number) => {
      frame(alpha);
      return dog.position.clone();
    };
    // Until he is on his way: his place then changes within one tick.
    let moving = false;
    for (let tick = 0; tick < 60 * 40 && !moving; tick++) {
      sim.advance(1);
      moving = drawn(0).distanceTo(drawn(1)) > 0.01 && dog.visible;
    }
    expect(moving).toBe(true);
    expect(sim.takeStage('trukdis-15', 'watch')).toBe(true);
    const stood = drawn(0.2);
    for (const alpha of [0.5, 0.9, 0.1]) {
      sim.advance(1);
      expect(drawn(alpha).distanceTo(stood)).toBeLessThan(1e-6);
    }
  });

  it('says why the elf is slow when the dog model does not load', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    model.fails = true;
    try {
      const { view, frame, shown } = host(new THREE.Group());
      const sim = new Simulation({
        seed: 12345,
        globeIndex: 1,
        rules: [rule],
        activeRules: [rule.id],
        view,
      });
      await vi.waitFor(() => {
        expect(warn).toHaveBeenCalled();
      });
      loseBoot(sim);
      sim.advance(3 * 60);
      frame();
      expect(shown()).toEqual([t('hud.bootUnseen')]);
    } finally {
      model.fails = false;
      warn.mockRestore();
    }
  });
});
