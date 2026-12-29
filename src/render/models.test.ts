import { NodeIO, type Node as GltfNode } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { CameraPose } from '../room/flyIn';
import {
  BASE_FOV,
  roomCameraPositions,
  roomNear,
  SILL_GLOBE_RADIUS,
  type RoomScreen,
} from '../room/frame';
import { FaceSet, findZFighting, type Vec3, type ZFight } from './zFighting';

/**
 * No z-fighting inside the models (CLAUDE.md "Modeliai ir z-fighting"): parallel faces of
 * different materials at least 1 mm apart, unless hidden inside the model.
 */
const GAP = 0.001;
const MIN_AREA = 1e-6;

let io: NodeIO;

beforeAll(async () => {
  await MeshoptDecoder.ready;
  io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
});

/** Room screens of the menu (CLAUDE.md "Platformos"): wide, laptop, phone both ways, portrait monitor. */
const SCREENS: RoomScreen[] = [
  { aspect: 1920 / 1080, height: 1080, stacked: false },
  { aspect: 1366 / 768, height: 768, stacked: false },
  { aspect: 915 / 412, height: 412, stacked: false },
  { aspect: 412 / 915, height: 915, stacked: true },
  { aspect: 1080 / 1920, height: 1920, stacked: false },
];

/** Every place the menu camera goes, on each screen, and the sill globes' glass centres. */
function roomCamera(nodes: Map<string, THREE.Vector3>): {
  positions: THREE.Vector3[];
  globes: THREE.Vector3[];
} {
  const at = (name: string): THREE.Vector3 => {
    const p = nodes.get(name);
    if (!p) throw new Error(`room.glb has no ${name}`);
    return p;
  };
  const base: CameraPose = { position: at('Shot_Wide'), target: at('Shot_Target'), fov: BASE_FOV };
  const r = SILL_GLOBE_RADIUS;
  // Glass centre above the slot: the pedestal (0.66 r) and half the glass (src/globe/globeView.ts).
  const globes = [1, 2, 3, 4].map((k) =>
    at(`Slot_${k}`)
      .clone()
      .add(new THREE.Vector3(0, 1.16 * r, 0)),
  );
  const positions = SCREENS.flatMap((screen) => roomCameraPositions(base, screen, globes, r));
  return { positions, globes };
}

async function loadRoom(): Promise<{ set: FaceSet; nodes: Map<string, THREE.Vector3> }> {
  const set = new FaceSet();
  const nodes = new Map<string, THREE.Vector3>();
  for (const node of await topNodes('room.glb')) {
    addNode(set, node, new THREE.Matrix4(), (glb) => glb);
    nodePositions(node, new THREE.Matrix4(), nodes);
  }
  return { set, nodes };
}

/** Distance from `p` to the nearest face of `set`. */
function nearestFace(set: FaceSet, p: THREE.Vector3, within: number): number {
  const tri = new THREE.Triangle();
  const box = new THREE.Box3();
  const q = new THREE.Vector3();
  let best = Infinity;
  for (const f of set.faces) {
    tri.a.fromArray(f.a);
    tri.b.fromArray(f.b);
    tri.c.fromArray(f.c);
    box.setFromPoints([tri.a, tri.b, tri.c]);
    if (box.distanceToPoint(p) > Math.min(best, within)) continue;
    best = Math.min(best, tri.closestPointToPoint(p, q).distanceTo(p));
  }
  return best;
}

/** World positions of the named nodes under `node`. */
function nodePositions(
  node: GltfNode,
  parent = new THREE.Matrix4(),
  out = new Map<string, THREE.Vector3>(),
): Map<string, THREE.Vector3> {
  const world = parent.clone().multiply(localMatrix(node));
  out.set(node.getName(), new THREE.Vector3().setFromMatrixPosition(world));
  for (const child of node.listChildren()) nodePositions(child, world, out);
  return out;
}

function localMatrix(node: GltfNode): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...node.getTranslation()),
    new THREE.Quaternion(...node.getRotation()),
    new THREE.Vector3(...node.getScale()),
  );
}

async function topNodes(file: string): Promise<GltfNode[]> {
  const doc = await io.read(new URL(`../../public/models/${file}`, import.meta.url).pathname);
  return doc.getRoot().listScenes()[0]?.listChildren() ?? [];
}

/**
 * Every triangle under `node` in its space. `doubleSided` follows the game: the room keeps the
 * glTF materials (drawn from both sides), the kit restyles them front-sided (src/render/kit.ts).
 */
function addNode(
  set: FaceSet,
  node: GltfNode,
  parent: THREE.Matrix4,
  doubleSided: (glb: boolean) => boolean,
  path = node.getName(),
): void {
  const world = parent.clone().multiply(localMatrix(node));
  const v = new THREE.Vector3();
  for (const prim of node.getMesh()?.listPrimitives() ?? []) {
    const pos = prim.getAttribute('POSITION');
    if (!pos) continue;
    const index = prim.getIndices();
    const material = prim.getMaterial();
    const count = index ? index.getCount() : pos.getCount();
    const corner = (k: number): Vec3 => {
      const vi = index ? index.getScalar(k) : k;
      return v.fromArray(pos.getElement(vi, [])).applyMatrix4(world).toArray();
    };
    for (let k = 0; k + 2 < count; k += 3) {
      set.add(corner(k), corner(k + 1), corner(k + 2), material?.getName() ?? '', path, {
        doubleSided: doubleSided(material?.getDoubleSided() ?? false),
        solid: true,
      });
    }
  }
  for (const child of node.listChildren()) {
    addNode(set, child, world, doubleSided, `${path}/${child.getName()}`);
  }
}

function describeFights(fights: ZFight[]): string[] {
  return fights.map(
    (f) =>
      `${f.sources.join(' / ')}: ${f.looks.join(' vs ')} at (${f.at.map((c) => c.toFixed(3)).join(', ')})` +
      ` normal (${f.normal.map((c) => c.toFixed(2)).join(', ')}), gap ${f.gap.toExponential(1)}`,
  );
}

describe('models have no z-fighting', () => {
  it('kit.glb: every asset on its own, standing on the ground', async () => {
    const found: string[] = [];
    for (const node of await topNodes('kit.glb')) {
      const set = new FaceSet();
      addNode(set, node, new THREE.Matrix4(), () => false);
      found.push(
        ...describeFights(findZFighting(set, { gap: GAP, minArea: MIN_AREA, onGround: true })),
      );
    }
    expect(found).toEqual([]);
  });

  it('room.glb: the whole room, from every menu camera position', async () => {
    const { set, nodes } = await loadRoom();
    const viewpoints = roomCamera(nodes).positions.map((p) => p.toArray());
    expect(viewpoints.length).toBeGreaterThan(300);
    expect(describeFights(findZFighting(set, { gap: GAP, minArea: MIN_AREA, viewpoints }))).toEqual(
      [],
    );
  });

  it.each(['elf.glb', 'dog.glb'])('%s: in the bind pose', async (file) => {
    const set = new FaceSet();
    for (const node of await topNodes(file)) {
      addNode(set, node, new THREE.Matrix4(), () => false);
    }
    expect(
      describeFights(findZFighting(set, { gap: GAP, minArea: MIN_AREA, onGround: true })),
    ).toEqual([]);
  });
});

describe('penguin.glb', () => {
  const looks = ['Leader', 'Middle', 'Chick'];

  // Three bodies on one skeleton: the game draws one per penguin, so each is checked as worn.
  it.each(looks)('%s has no z-fighting in the bind pose', async (look) => {
    const set = new FaceSet();
    const names: string[] = [];
    for (const node of await topNodes('penguin.glb')) {
      const parts = node.listChildren().some((c) => looks.includes(c.getName()))
        ? node.listChildren().filter((c) => !looks.includes(c.getName()) || c.getName() === look)
        : [node];
      for (const part of parts) {
        names.push(part.getName());
        addNode(set, part, new THREE.Matrix4(), () => false);
      }
    }
    expect(names).toEqual(expect.arrayContaining([look, 'Gift', 'Sign']));
    expect(names.filter((n) => looks.includes(n))).toEqual([look]);
    expect(set.faces.length).toBeGreaterThan(1500);
    expect(
      describeFights(findZFighting(set, { gap: GAP, minArea: MIN_AREA, onGround: true })),
    ).toEqual([]);
  });
});

it('elf.glb: the sock ends at least 1 cm below the top of the boot (regression: white rim)', async () => {
  const set = new FaceSet();
  // Quantized vertices of a skinned mesh are not in metres: the bind matrices scale them back.
  const toMetres = new THREE.Matrix4();
  const visit = (node: GltfNode): void => {
    const skin = node.getSkin();
    const joint = skin?.listJoints()[0];
    const bind = skin?.getInverseBindMatrices();
    if (joint && bind) {
      toMetres
        .fromArray(joint.getWorldMatrix())
        .multiply(new THREE.Matrix4().fromArray(bind.getElement(0, [])));
    }
    node.listChildren().forEach(visit);
  };
  for (const node of await topNodes('elf.glb')) {
    visit(node);
    addNode(set, node, new THREE.Matrix4(), () => false);
  }
  const corners = (look: string) =>
    set.faces
      .filter((f) => f.look === look)
      .flatMap((f) => [f.a, f.b, f.c])
      .map((p) => new THREE.Vector3(...p).applyMatrix4(toMetres));
  const top = (points: THREE.Vector3[]) => Math.max(...points.map((p) => p.y));
  const bootTop = top(corners('woodDark').filter((p) => p.x > 0 && p.y < 0.2));
  expect(bootTop).toBeCloseTo(0.1, 2);
  // Snow this low is only the sock; its ankle goes on up inside the leg (5 cm around x = 0.09).
  const sock = corners('snow').filter((p) => p.y < 0.2);
  const outside = sock.filter((p) => Math.hypot(p.x - 0.09, p.z) > 0.05);
  expect(outside.length).toBeGreaterThan(0);
  expect(top(outside)).toBeLessThanOrEqual(bootTop - 0.01);
});

it("the menu camera's near plane (kept far for depth precision) never cuts into the room", async () => {
  const { set, nodes } = await loadRoom();
  const { positions, globes } = roomCamera(nodes);
  const cut: string[] = [];
  for (const p of positions) {
    const near = roomNear(Math.min(...globes.map((g) => g.distanceTo(p))), SILL_GLOBE_RADIUS);
    // The near plane's corners reach a little further than `near` at the room's widest fov.
    const reach = near * 2;
    const d = nearestFace(set, p, reach);
    if (d < reach)
      cut.push(
        `(${p
          .toArray()
          .map((c) => c.toFixed(2))
          .join(', ')}): ${d.toFixed(3)}`,
      );
  }
  expect(cut).toEqual([]);
});

it('room.glb: the back wall has no gaps to the night outside (regression: slit beside the sill)', async () => {
  const { set } = await loadRoom();
  // The window wall is at z ≈ -2.2…-2.4; rays start in front of it, behind the curtains.
  const near = set.faces.filter((f) => Math.min(f.a[2], f.b[2], f.c[2]) < -2.15);
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, 0, -1));
  const [a, b, c, hit] = [1, 2, 3, 4].map(() => new THREE.Vector3()) as [
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
  ];
  const holes: string[] = [];
  for (let x = -2.55; x <= 2.55; x += 0.05) {
    for (let y = 0.005; y < 3; y += 0.01) {
      ray.origin.set(x, y, -2.0);
      const blocked = near.some((f) => {
        a.fromArray(f.a);
        b.fromArray(f.b);
        c.fromArray(f.c);
        return ray.intersectTriangle(a, b, c, false, hit) !== null;
      });
      if (!blocked) holes.push(`(${x.toFixed(2)}, ${y.toFixed(3)})`);
    }
  }
  expect(holes).toEqual([]);
});
