import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { disposeTree, markShared } from './dispose';

/** Emissive materials end with this suffix in the Blender scripts (art/blender/lowpoly.py). */
const GLOW = '_glow';
const GLOW_INTENSITY = 2.2;

/** The address of `models/<file>`. */
export function modelUrl(file: string, base: string = import.meta.env.BASE_URL): string {
  return `${base}models/${file}?v=${__MODELS_VERSION__}`;
}

function loadGltf(url: string): Promise<GLTF> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader.loadAsync(url);
}

/** Every material the game uses for models: flat-shaded standard, emissive when named *_glow. */
export function isMesh(o: THREE.Object3D): o is THREE.Mesh {
  return (o as Partial<THREE.Mesh>).isMesh === true;
}

function styleMaterial(m: THREE.Material): THREE.MeshStandardMaterial {
  const std = m instanceof THREE.MeshStandardMaterial ? m : null;
  const color = std ? std.color.clone() : new THREE.Color(1, 1, 1);
  const out = new THREE.MeshStandardMaterial({
    color,
    roughness: std?.roughness ?? 0.85,
    metalness: std?.metalness ?? 0,
    flatShading: true,
    vertexColors: m.vertexColors,
  });
  out.name = m.name;
  if (m.name.endsWith(GLOW)) {
    out.emissive.copy(color);
    out.emissiveIntensity = GLOW_INTENSITY;
  }
  return out;
}

export interface InstancedAsset {
  /** Opaque parts in one geometry with a colour attribute. */
  body: THREE.BufferGeometry;
  /** Emissive parts (windows, lamp glass), if any. */
  glow: THREE.BufferGeometry | null;
  glowColor: THREE.Color;
}

/**
 * The prop kit (public/models/kit.glb). Assets are top-level nodes; `clone` gives an object with
 * its own materials (for things the game recolours or lights), `instanced` gives one merged,
 * vertex-coloured geometry per asset for InstancedMesh (forests, fences, rocks: PLAN §9 budget).
 */
export class Kit {
  private readonly assets = new Map<string, THREE.Object3D>();
  private readonly merged = new Map<string, InstancedAsset>();
  /** Shared material for all instanced, vertex-coloured props. */
  readonly vertexColorMaterial = markShared(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.85,
    }),
  );

  constructor(gltf: GLTF) {
    for (const node of [...gltf.scene.children]) {
      node.updateMatrixWorld(true);
      node.traverse((o) => {
        if (isMesh(o)) {
          // Clones and kept nodes share the source geometry with the room and every run.
          markShared(o.geometry);
          o.material = Array.isArray(o.material)
            ? o.material.map(styleMaterial)
            : styleMaterial(o.material);
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      this.assets.set(node.name, node);
    }
  }

  has(name: string): boolean {
    return this.assets.has(name);
  }

  /** A deep copy with its own materials, wrapped so the caller can place it freely. */
  clone(name: string): THREE.Group {
    const src = this.assets.get(name);
    if (!src) throw new Error(`Kit has no asset ${name}`);
    const copy = src.clone(true);
    copy.traverse((o) => {
      if (isMesh(o)) {
        o.material = Array.isArray(o.material)
          ? o.material.map((m: THREE.Material) => m.clone())
          : o.material.clone();
      }
    });
    const wrap = new THREE.Group();
    wrap.name = name;
    wrap.add(copy);
    return wrap;
  }

  /**
   * One vertex-coloured mesh for the whole asset (a single draw call), except the named child
   * nodes, which stay separate with their own materials so the game can light or recolour them.
   */
  compact(name: string, keep: readonly string[] = []): THREE.Group {
    const src = this.assets.get(name);
    if (!src) throw new Error(`Kit has no asset ${name}`);
    const rootInverse = assetSpace(src);
    const parts: THREE.BufferGeometry[] = [];
    const wrap = new THREE.Group();
    wrap.name = name;
    const kept = new Set<THREE.Object3D>();
    src.traverse((o) => {
      if (!keep.includes(o.name)) return;
      kept.add(o);
      const copy = keptCopy(o, this.vertexColorMaterial);
      new THREE.Matrix4()
        .multiplyMatrices(rootInverse, o.matrixWorld)
        .decompose(copy.position, copy.quaternion, copy.scale);
      wrap.add(copy);
    });
    src.traverse((o) => {
      if (!isMesh(o)) return;
      for (let p: THREE.Object3D | null = o; p; p = p.parent) if (kept.has(p)) return;
      const mat = o.material as THREE.MeshStandardMaterial;
      if (mat.name.endsWith(GLOW)) {
        const copy = new THREE.Mesh(toColoredGeometry(o, rootInverse, mat.color), mat.clone());
        copy.material.vertexColors = false;
        copy.receiveShadow = true;
        wrap.add(copy);
      } else parts.push(toColoredGeometry(o, rootInverse, mat.color));
    });
    const body = new THREE.Mesh(mergeOrEmpty(parts), this.vertexColorMaterial);
    body.castShadow = true;
    body.receiveShadow = true;
    wrap.add(body);
    return wrap;
  }

  /**
   * Merges every plain opaque mesh under `root` (placed kit clones and primitives alike) into one
   * vertex-coloured mesh per surface and shadow setting. Glowing, transparent, textured or
   * multi-material meshes stay as they are.
   */
  bake(root: THREE.Object3D): void {
    root.updateWorldMatrix(true, true);
    const rootInverse = root.matrixWorld.clone().invert();
    const shared = this.vertexColorMaterial;
    const groups = new Map<
      string,
      {
        cast: boolean;
        receive: boolean;
        roughness: number;
        metalness: number;
        meshes: THREE.Mesh[];
      }
    >();
    root.traverseVisible((o) => {
      if (
        !isMesh(o) ||
        o instanceof THREE.InstancedMesh ||
        o instanceof THREE.SkinnedMesh ||
        Array.isArray(o.material) ||
        o.renderOrder !== 0 ||
        !o.frustumCulled
      ) {
        return;
      }
      const mat = o.material;
      if (!(mat instanceof THREE.MeshStandardMaterial) || !mat.flatShading) return;
      if (
        !mat.visible ||
        mat.vertexColors ||
        mat.transparent ||
        mat.side !== shared.side ||
        mat.alphaTest > 0 ||
        mat.polygonOffset ||
        mat.wireframe ||
        !mat.depthTest ||
        !mat.depthWrite ||
        Object.values(mat).some((value) => value instanceof THREE.Texture)
      ) {
        return;
      }
      if (mat.name.endsWith(GLOW) || mat.emissive.getHex() !== 0) return;
      // Match the precision of glTF floats and the shader uniforms.
      const roughness = Math.fround(mat.roughness);
      const metalness = Math.fround(mat.metalness);
      const key = `${o.castShadow}/${o.receiveShadow}/${roughness}/${metalness}`;
      const group = groups.get(key);
      if (group) group.meshes.push(o);
      else {
        groups.set(key, {
          cast: o.castShadow,
          receive: o.receiveShadow,
          roughness,
          metalness,
          meshes: [o],
        });
      }
    });
    for (const { cast, receive, roughness, metalness, meshes } of groups.values()) {
      if (meshes.length < 2) continue;
      const parts = meshes.map((o) =>
        toColoredGeometry(o, rootInverse, (o.material as THREE.MeshStandardMaterial).color),
      );
      for (const o of meshes) {
        o.removeFromParent();
        (o.material as THREE.Material).dispose();
      }
      const material =
        roughness === Math.fround(shared.roughness) && metalness === shared.metalness
          ? shared
          : shared.clone();
      if (material !== shared) material.setValues({ roughness, metalness });
      const body = new THREE.Mesh(mergeOrEmpty(parts), material);
      body.name = `${root.name}_baked`;
      body.castShadow = cast;
      body.receiveShadow = receive;
      root.add(body);
    }
  }

  instanced(name: string): InstancedAsset {
    const cached = this.merged.get(name);
    if (cached) return cached;
    const src = this.assets.get(name);
    if (!src) throw new Error(`Kit has no asset ${name}`);
    const body: THREE.BufferGeometry[] = [];
    const glow: THREE.BufferGeometry[] = [];
    const glowColor = new THREE.Color(1, 1, 1);
    const root = assetSpace(src);
    src.traverse((o) => {
      if (!isMesh(o)) return;
      const mat = o.material as THREE.MeshStandardMaterial;
      const g = toColoredGeometry(o, root, mat.color);
      if (mat.name.endsWith(GLOW)) {
        glow.push(g);
        glowColor.copy(mat.color);
      } else body.push(g);
    });
    const out: InstancedAsset = {
      body: markShared(mergeOrEmpty(body)),
      glow: glow.length ? markShared(mergeOrEmpty(glow)) : null,
      glowColor,
    };
    this.merged.set(name, out);
    return out;
  }
}

/**
 * Inverse of the space the asset was modelled in. Not the asset node itself: with mesh
 * quantization (scripts/optimize-models.ts) the node's own transform carries the dequantization
 * offset and scale, which has to stay in the geometry.
 */
/**
 * A kept node the game moves or recolours. Several opaque meshes (the reindeer's head) merge into
 * one vertex-coloured mesh; a single small detail (lamp glass, wreath bow) keeps its material and
 * casts no shadow: the shadow pass would cost a draw call for a few pixels.
 */
function keptCopy(o: THREE.Object3D, vertexColors: THREE.Material): THREE.Object3D {
  const meshes: THREE.Mesh[] = [];
  o.traverse((c) => {
    if (isMesh(c) && !(c.material as THREE.Material).name.endsWith(GLOW)) meshes.push(c);
  });
  if (meshes.length > 1) {
    const local = o.matrixWorld.clone().invert();
    const out = new THREE.Group();
    out.name = o.name;
    const body = new THREE.Mesh(
      mergeOrEmpty(
        meshes.map((m) =>
          toColoredGeometry(m, local, (m.material as THREE.MeshStandardMaterial).color),
        ),
      ),
      vertexColors,
    );
    body.castShadow = true;
    out.add(body);
    o.traverse((c) => {
      if (!isMesh(c) || meshes.includes(c)) return;
      const glow = new THREE.Mesh(c.geometry, (c.material as THREE.Material).clone());
      new THREE.Matrix4()
        .multiplyMatrices(local, c.matrixWorld)
        .decompose(glow.position, glow.quaternion, glow.scale);
      out.add(glow);
    });
    return out;
  }
  const copy = o.clone(true);
  copy.traverse((c) => {
    if (isMesh(c)) {
      c.material = (c.material as THREE.Material).clone();
      c.castShadow = false;
    }
  });
  return copy;
}

function assetSpace(src: THREE.Object3D): THREE.Matrix4 {
  src.updateWorldMatrix(true, true);
  return src.parent ? src.parent.matrixWorld.clone().invert() : new THREE.Matrix4();
}

function toColoredGeometry(
  mesh: THREE.Mesh,
  rootInverse: THREE.Matrix4,
  color: THREE.Color,
): THREE.BufferGeometry {
  const src = mesh.geometry;
  const g = new THREE.BufferGeometry();
  // Quantized (meshopt) attributes are normalized integers: expand them to floats.
  const pos = src.getAttribute('position');
  const arr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    arr[i * 3] = pos.getX(i);
    arr[i * 3 + 1] = pos.getY(i);
    arr[i * 3 + 2] = pos.getZ(i);
  }
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  if (src.index) g.setIndex(src.index.clone());
  const m = new THREE.Matrix4().multiplyMatrices(rootInverse, mesh.matrixWorld);
  g.applyMatrix4(m);
  const n = pos.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([color.r, color.g, color.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function mergeOrEmpty(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (list.length === 0) return new THREE.BufferGeometry();
  if (list.length === 1) return list[0] as THREE.BufferGeometry;
  // Flat shading needs no split vertices, so indices stay (about 5× fewer vertices per fir);
  // mergeGeometries only refuses a mix of indexed and non-indexed parts.
  const mixed = list.some((g) => g.index) && list.some((g) => !g.index);
  return mergeGeometries(mixed ? list.map((g) => (g.index ? g.toNonIndexed() : g)) : list, false);
}

/** A skinned model of its own (the dog of trukdis #18): its clips by name, freed with dispose(). */
export interface Actor {
  scene: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  dispose(): void;
}

/**
 * Loads `models/<file>` once (its geometry shared, like the elf's) and makes a fresh actor per
 * call: own skeleton, materials and mixer. A failed load is retried on the next call.
 */
export function actorLoader(file: string): () => Promise<Actor> {
  let asset: Promise<GLTF> | null = null;
  return async () => {
    asset ??= loadGltf(modelUrl(file)).then(
      (gltf) => {
        mergeSkinnedParts(gltf.scene);
        gltf.scene.traverse((o) => {
          if (isMesh(o)) markShared(o.geometry);
        });
        return gltf;
      },
      (err: unknown) => {
        asset = null;
        throw err;
      },
    );
    const gltf = await asset;
    const scene = cloneSkinned(gltf.scene);
    scene.traverse((o) => {
      if (!isMesh(o)) return;
      o.material = Array.isArray(o.material)
        ? o.material.map(styleMaterial)
        : styleMaterial(o.material);
      o.castShadow = true;
      o.frustumCulled = false;
    });
    const mixer = new THREE.AnimationMixer(scene);
    const actions = new Map(gltf.animations.map((clip) => [clip.name, mixer.clipAction(clip)]));
    return {
      scene,
      mixer,
      actions,
      dispose() {
        mixer.stopAllAction();
        mixer.uncacheRoot(scene);
        scene.traverse((o) => {
          if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose();
        });
        disposeTree(scene);
      },
    };
  };
}

export interface ElfRig {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Record<ElfClip, THREE.AnimationAction>;
  /** Lantern glass: brighter with every shard (docs/ISTORIJA.md K17). */
  lantern: THREE.MeshStandardMaterial | null;
}

export type ElfClip = 'idle' | 'walk' | 'interact' | 'land' | 'carry' | 'carry_idle';
const CLIPS: readonly ElfClip[] = ['idle', 'walk', 'interact', 'land', 'carry', 'carry_idle'];

export class ElfModel {
  constructor(private readonly gltf: GLTF) {
    mergeSkinnedParts(gltf.scene);
    // cloneSkinned shares geometry: every run's elf uses these buffers.
    gltf.scene.traverse((o) => {
      if (isMesh(o)) markShared(o.geometry);
    });
  }

  create(): ElfRig {
    const scene = cloneSkinned(this.gltf.scene);
    let lantern: THREE.MeshStandardMaterial | null = null;
    scene.traverse((o) => {
      if (isMesh(o)) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        const styled = mats.map(styleMaterial);
        for (const m of styled) if (m.name.endsWith(GLOW)) lantern = m;
        o.material = Array.isArray(o.material) ? styled : (styled[0] as THREE.Material);
        o.castShadow = !(o.material as THREE.Material).name.endsWith(GLOW);
        o.receiveShadow = false;
        o.frustumCulled = false;
      }
    });
    const root = new THREE.Group();
    root.add(scene);
    const mixer = new THREE.AnimationMixer(scene);
    const actions = {} as Record<ElfClip, THREE.AnimationAction>;
    for (const name of CLIPS) {
      const clip = this.gltf.animations.find((a) => a.name === name);
      if (!clip) throw new Error(`Elf model has no clip ${name}`);
      const action = mixer.clipAction(clip);
      if (name === 'interact' || name === 'land') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      actions[name] = action;
    }
    return { root, mixer, actions, lantern };
  }
}

export interface Models {
  kit: Kit;
  elf: ElfModel;
}

let pending: Promise<Models> | null = null;

/** Loads the kit and the elf once; the room and the globe share the result. */
export function loadModels(base: string): Promise<Models> {
  pending ??= Promise.all([
    loadGltf(modelUrl('kit.glb', base)),
    loadGltf(modelUrl('elf.glb', base)),
  ]).then(([kit, elf]) => ({ kit: new Kit(kit), elf: new ElfModel(elf) }));
  return pending;
}

/**
 * A multi-material skinned mesh is one SkinnedMesh per material, i.e. one draw call each (two
 * with shadows). The opaque parts become a single vertex-coloured SkinnedMesh on the same
 * skeleton; emissive parts stay separate (the lantern).
 */
function isSkinned(o: THREE.Object3D): o is THREE.SkinnedMesh {
  return (o as Partial<THREE.SkinnedMesh>).isSkinnedMesh === true;
}

function mergeSkinnedParts(scene: THREE.Object3D): void {
  const groups = new Map<THREE.Object3D, THREE.SkinnedMesh[]>();
  scene.traverse((o) => {
    if (!isSkinned(o) || !o.parent) return;
    const sk = o;
    const mat = sk.material as THREE.Material;
    if (mat.name.endsWith(GLOW)) return;
    const list = groups.get(o.parent) ?? [];
    list.push(sk);
    groups.set(o.parent, list);
  });
  for (const [parent, parts] of groups) {
    const first = parts[0];
    if (!first || parts.length < 2) continue;
    const geos = parts.map((p) => {
      const src = p.geometry;
      const g = new THREE.BufferGeometry();
      for (const name of ['position', 'skinIndex', 'skinWeight'] as const) {
        const a = src.getAttribute(name);
        const out =
          name === 'skinIndex'
            ? new Uint16Array(a.count * 4)
            : new Float32Array(a.count * a.itemSize);
        for (let i = 0; i < a.count; i++)
          for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
        g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
      }
      if (src.index) g.setIndex(src.index.clone());
      const color = (p.material as THREE.MeshStandardMaterial).color;
      const n = g.getAttribute('position').count;
      const colors = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) colors.set([color.r, color.g, color.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      return g;
    });
    const mesh = new THREE.SkinnedMesh(
      mergeOrEmpty(geos),
      new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8 }),
    );
    mesh.name = first.name;
    mesh.position.copy(first.position);
    mesh.quaternion.copy(first.quaternion);
    mesh.scale.copy(first.scale);
    mesh.bind(first.skeleton, first.bindMatrix);
    for (const p of parts) parent.remove(p);
    parent.add(mesh);
  }
}

/** Hangs `o` on a hinge at `at` (its parent's space) without moving it; returns the hinge to turn. */
export function hingeAt(o: THREE.Object3D, at: THREE.Vector3): THREE.Group {
  const hinge = new THREE.Group();
  hinge.name = `${o.name}_hinge`;
  hinge.position.copy(at);
  o.parent?.add(hinge);
  hinge.add(o);
  o.position.sub(at);
  return hinge;
}

/**
 * Puts a kept node (a finger, the reindeer's head) on a hinge at the base of its geometry and
 * returns the hinge to rotate. Mesh quantization moves a node's origin to the middle of its
 * mesh, so rotating the node itself would swing it around its middle, off the body.
 */
export function hingeAtBase(o: THREE.Object3D): THREE.Group {
  const parent = o.parent;
  o.updateMatrix();
  const pts: THREE.Vector3[] = [];
  o.traverse((c) => {
    if (!isMesh(c)) return;
    c.updateWorldMatrix(true, false);
    const pos = c.geometry.getAttribute('position');
    const toParent = new THREE.Matrix4();
    if (parent) toParent.copy(parent.matrixWorld).invert();
    toParent.multiply(c.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      pts.push(new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(toParent));
    }
  });
  const at = new THREE.Vector3();
  if (pts.length > 0) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const p of pts) {
      lo = Math.min(lo, p.y);
      hi = Math.max(hi, p.y);
    }
    // The base: the lowest few percent of the vertices, averaged.
    const base = pts.filter((p) => p.y <= lo + (hi - lo) * 0.06);
    for (const p of base) at.add(p);
    at.divideScalar(base.length);
  }
  return hingeAt(o, at);
}
