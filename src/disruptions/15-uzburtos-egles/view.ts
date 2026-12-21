import * as THREE from 'three';
import { DT } from '../../core/loop';
import { t } from '../../i18n';
import { disposeTree } from '../../render/dispose';
import { isMesh, loadModels, type Kit } from '../../render/kit';
import { hashNoise } from '../../render/noise';
import { PALETTE } from '../../render/palette';
import { glowTexture, softDotTexture } from '../../render/softDot';
import type { CameraShot, RuleContext } from '../../rules/rule';
import { place } from '../../world/templates';
import { smoothstep } from '../../world/shared';
import type { Glade } from '../../world/types';
import { INTRO_TICKS, TOUCH_REACH, type Phase, type Spell } from './logic';
import { SYMBOLS, type CharmSymbol } from './symbols';

const WHITE = 0xffffff;
const WRONG = 0xff1414;
/** Charm_Fir_* of art/blender/kit.py: the middle of the symbol, and how high the chosen one rises. */
const TOP_Y = 2.2;
const TOP_LIFT = 0.32;
/** Charm_Gate: the outer end its half swings on. Charm_Lock: where its middle hangs. */
const HINGE = 1.95;
const LOCK_AT = { y: 0.95, z: 0.34 } as const;
/** Heights of what lies on the snow, one over the other; all with a polygon offset too. */
const NIGHT_Y = 0.012;
const VINE_Y = 0.022;
const POOL_Y = 0.032;
const WAVE_Y = 0.042;
const RING_Y = 0.052;

/** Seconds of the first scene: the house, the barrier, the lock, the vines, back to the elf. */
const INTRO = { barrier: 1, lock: 2, vines: 3, wide: 3.4, back: 5.2 } as const;
/** Seconds of the last one: the streams fly, the lock breaks and the way opens, the house. */
const WIN = { streams: 0.4, crack: 2, opened: 3.2, house: 3 } as const;
/** Seconds the news of the open way stays up. */
const OPEN_NOTE = 4;

const STREAM_DOTS = 9;
const SPARKS = 36;
const MOTES = 26;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** A flat decal on the snow: over the ground, under everything that stands on it. */
function decal(color: number, order: number, additive = false): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -order,
    polygonOffsetUnits: -order,
  });
  if (additive) m.blending = THREE.AdditiveBlending;
  return m;
}

/** A soft glow facing the camera. */
function halo(color: number, size: number): THREE.Sprite {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  s.scale.setScalar(size);
  return s;
}

/** Shows a mesh or sprite at `opacity`, or not at all: an invisible one costs no draw call. */
function fade(o: THREE.Mesh | THREE.Sprite, opacity: number): void {
  o.visible = opacity > 0.01;
  (o.material as THREE.Material).opacity = opacity;
}

/** A spruce: its glass lights up, its symbol grows and rises, a white hull marks it as chosen. */
class Spruce {
  readonly root = new THREE.Group();
  /** 0 = its own dark glass, 1 = the whole garland ablaze. */
  glow = 0;
  /** 0 = as it stands, 1 = in the shadow of the one that is lit. */
  shade = 0;
  /** The garland's glass, in the spruce's own space. */
  readonly bulbs: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 } | null = null;
  private readonly body: THREE.MeshStandardMaterial | null = null;
  private readonly symbol: THREE.MeshStandardMaterial | null = null;
  private readonly top = new THREE.Group();
  private readonly rim: THREE.MeshStandardMaterial | null = null;
  private readonly hull: THREE.Mesh | null = null;
  private readonly own: THREE.Color;
  private readonly red = new THREE.Color(WRONG);

  constructor(kit: Kit, symbol: CharmSymbol) {
    const name = `Charm_Fir_${symbol.model}`;
    this.own = new THREE.Color(symbol.color);
    const fir = kit.compact(name, [`${name}_Bulbs`, `${name}_Top`, `${name}_Rim`]);
    this.root.add(fir);
    this.top.position.y = TOP_Y;
    for (const o of [...fir.children]) {
      if (!isMesh(o)) continue;
      const m = o.material as THREE.MeshStandardMaterial;
      if (o.name.endsWith('_Top') || o.name.endsWith('_Rim')) {
        o.position.y -= TOP_Y;
        this.top.add(o);
        if (o.name.endsWith('_Rim')) this.rim = m;
        else this.symbol = m;
      } else if (o.name.endsWith('_Bulbs')) {
        // Drawn for all four at once (setupGladeView); every spruce hangs its garland alike.
        o.updateMatrix();
        this.bulbs = { geometry: o.geometry, matrix: o.matrix.clone() };
        o.removeFromParent();
        m.dispose();
      } else {
        this.body = m.clone();
        o.material = this.body;
        this.hull = new THREE.Mesh(
          o.geometry,
          new THREE.MeshBasicMaterial({ color: WHITE, side: THREE.BackSide }),
        );
        this.hull.scale.set(1.13, 1.05, 1.13);
        this.hull.visible = false;
      }
    }
    fir.add(this.top);
    if (this.hull) fir.add(this.hull);
  }

  update(chosen: boolean, wrong: boolean, ease: number): void {
    const color = wrong ? this.red : this.own;
    this.body?.color.setScalar(1 - 0.62 * this.shade);
    this.body?.emissive.copy(color).multiplyScalar(0.3 * this.glow);
    if (this.symbol) {
      this.symbol.color.copy(this.own).multiplyScalar(1 - 0.6 * this.shade);
      this.symbol.emissive.copy(color);
      this.symbol.emissiveIntensity = 3.2 * this.glow;
    }
    this.rim?.color.set(chosen ? WHITE : PALETTE.coal);
    if (this.hull) this.hull.visible = chosen;
    const lift = TOP_Y + (chosen ? TOP_LIFT : 0) + 0.12 * this.glow;
    this.top.position.y += (lift - this.top.position.y) * ease;
    this.top.scale.setScalar(1 + 0.75 * this.glow);
  }
}

/** A handful of sparks thrown up from one point; a new throw replaces the last. */
class Sparks {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly from = new THREE.Vector3();
  private at = -Infinity;
  private reach = 1;

  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
    this.points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 7,
        sizeAttenuation: false,
        map: softDotTexture(),
        transparent: true,
        depthWrite: false,
      }),
    );
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  throw(from: THREE.Vector3, color: number, reach: number, now: number): void {
    this.from.copy(from);
    this.points.material.color.set(color);
    this.reach = reach;
    this.at = now;
  }

  update(now: number): void {
    const k = (now - this.at) / 1.1;
    this.points.visible = k >= 0 && k < 1;
    if (!this.points.visible) return;
    const pos = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const out = 1 - (1 - k) ** 2;
    for (let i = 0; i < SPARKS; i++) {
      const a = i * 2.4;
      const r = this.reach * out * (0.5 + 0.7 * hashNoise(i));
      const up = this.reach * (1.5 * out * hashNoise(i + 50) - 1.1 * k * k);
      pos.setXYZ(
        i,
        this.from.x + Math.cos(a) * r,
        Math.max(0.05, this.from.y + up),
        this.from.z + Math.sin(a) * r,
      );
    }
    pos.needsUpdate = true;
    this.points.material.opacity = 1 - k * k;
  }
}

const SIDES = [-1, 1] as const;

/** Where a half of the barrier is, `open` 0..1: swung in towards the house and sunk in the snow. */
function swung(side: 1 | -1, open: number, rest: THREE.Matrix4): THREE.Matrix4 {
  return new THREE.Matrix4()
    .makeTranslation(side * HINGE, -0.35 * open, 0)
    .multiply(new THREE.Matrix4().makeRotationY(-side * 1.42 * open))
    .multiply(new THREE.Matrix4().makeScale(side, 1, 1))
    .multiply(rest);
}

const VINE_STEPS = 28;

/**
 * Thin winding strips on the snow from the lock to every spruce, in one mesh. Their pieces are
 * interleaved from the lock outwards, so its draw range makes all of them grow together.
 */
function vineGeometry(spots: readonly { x: number; z: number }[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  const at = (to: { x: number; z: number }, k: number): [number, number] => {
    const sway = Math.sin(k * Math.PI * 3) * 0.22 * Math.sin(k * Math.PI);
    return [to.x * k + sway * Math.sign(to.x), 0.45 + (to.z - 0.45) * k + sway];
  };
  for (let i = 0; i <= VINE_STEPS; i++) {
    spots.forEach((to, n) => {
      const [x, z] = at(to, i / VINE_STEPS);
      const [ax, az] = at(to, Math.max(0, i - 1) / VINE_STEPS);
      const [bx, bz] = at(to, Math.min(VINE_STEPS, i + 1) / VINE_STEPS);
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const nx = (-(bz - az) / len) * 0.055;
      const nz = ((bx - ax) / len) * 0.055;
      pos.push(x + nx, 0, z + nz, x - nx, 0, z - nz);
      if (i === VINE_STEPS) return;
      const v = (i * spots.length + n) * 2;
      const next = v + spots.length * 2;
      index.push(v, v + 1, next, v + 1, next + 1, next);
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  return geo;
}

/** The camera's framings, all from the plaza's side looking at the barrier. */
function shots(glade: Glade): (phase: Phase, time: number) => CameraShot | null {
  const shot = (
    z: number,
    y: number,
    elevation: number,
    width: number,
    height: number,
  ): CameraShot => ({
    ...place(glade, { x: 0, z }),
    y,
    azimuth: glade.rotY,
    elevation,
    width,
    height,
  });
  // High enough that no spruce hides another, the elf or the lock.
  const wide = shot(1.7, 0.7, 0.87, 10.4, 8.4);
  const house = shot(-3.3, 0.9, 0.66, 5.4, 5.6);
  const barrier = shot(0, 0.9, 0.62, 5.2, 4.8);
  const lock = shot(0.2, 0.95, 0.6, 3.4, 3.4);
  return (phase, time) => {
    if (phase === 'intro') {
      if (time >= INTRO.back) return null;
      if (time >= INTRO.wide) return wide;
      return time >= INTRO.lock ? lock : time >= INTRO.barrier ? barrier : house;
    }
    if (phase === 'win') return time >= WIN.house ? house : wide;
    return phase === 'hidden' || phase === 'ready' || phase === 'open' ? null : wide;
  };
}

export function setupGladeView(ctx: RuleContext, glade: Glade, spell: Spell): void {
  const view = ctx.view;
  if (!view) return;
  /** Everything stands in the glade's own frame: +z towards the plaza. */
  const root = new THREE.Group();
  root.name = 'Enchanted_Glade';
  root.position.set(glade.x, 0, glade.z);
  root.rotation.y = glade.rotY;
  view.addToWorld(root);
  let alive = true;
  ctx.own(() => {
    alive = false;
    disposeTree(root);
  });

  const local = (p: { x: number; z: number }): { x: number; z: number } => {
    const v = new THREE.Vector3(p.x - glade.x, 0, p.z - glade.z);
    v.applyAxisAngle(new THREE.Vector3(0, 1, 0), -glade.rotY);
    return { x: v.x, z: v.z };
  };
  const spots = glade.trees.map(local);
  const centre = local(glade.centre);
  const lone = ctx.world.houses[glade.house];

  // On the snow: the glade darkens while the spell is on, so the lit spruce's pool of light and
  // its wave show by brightness alone, without colour or bloom.
  const flat = (geo: THREE.BufferGeometry, m: THREE.Material, y: number): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.y = y;
    mesh.renderOrder = Math.round(y * 100);
    mesh.visible = false;
    root.add(mesh);
    return mesh;
  };
  const disc = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const nightMat = decal(PALETTE.night, 1);
  nightMat.map = glowTexture();
  const night = flat(disc, nightMat, NIGHT_Y);
  night.position.z = 2;
  night.scale.set(8.5, 1, 6);
  // One draw call for all four: light is added, so an instance in black is one that is out.
  const poolMat = decal(WHITE, 3, true);
  poolMat.map = glowTexture();
  poolMat.opacity = 1;
  const pools = new THREE.InstancedMesh(disc, poolMat, spots.length);
  pools.name = 'Charm_Pools';
  pools.renderOrder = 3;
  spots.forEach((p, i) => {
    pools.setMatrixAt(i, new THREE.Matrix4().makeScale(2.1, 1, 2.1).setPosition(p.x, POOL_Y, p.z));
    pools.setColorAt(i, new THREE.Color(0));
  });
  root.add(pools);
  const thin = new THREE.RingGeometry(0.88, 1, 48).rotateX(-Math.PI / 2);
  const wave = flat(thin, decal(WHITE, 4), WAVE_Y);
  const ring = flat(thin, decal(WHITE, 5), RING_Y);
  ring.name = 'Charm_Ring';
  const start = flat(thin, decal(PALETTE.charmGreen, 5), RING_Y);
  start.position.set(centre.x, RING_Y, centre.z);
  const vineMat = decal(PALETTE.charmGreen, 2);
  vineMat.side = THREE.DoubleSide;
  const vines = flat(vineGeometry(spots), vineMat, VINE_Y);

  const haloes = spots.map((p, i) => {
    const s = halo(SYMBOLS[i]?.color ?? WHITE, 4);
    s.position.set(p.x, 1.2, p.z);
    root.add(s);
    return s;
  });
  const veil = halo(PALETTE.charmGreen, 1);
  veil.scale.set(5.4, 3.2, 1);
  veil.position.set(0, 0.95, -0.3);
  root.add(veil);
  // The lone house's windows: seen over the barrier, brighter once somebody can come.
  const hearth = halo(PALETTE.warm, 4.2);
  if (lone) {
    const h = local(lone);
    hearth.position.set(h.x, 0.95, h.z + 1.1);
  }
  root.add(hearth);

  const sparks = new Sparks();
  root.add(sparks.points);
  const motes = new THREE.Points(
    new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3),
    ),
    new THREE.PointsMaterial({
      color: PALETTE.charmGreen,
      size: 5,
      sizeAttenuation: false,
      map: softDotTexture(),
      transparent: true,
      depthWrite: false,
    }),
  );
  motes.frustumCulled = false;
  root.add(motes);
  const streams = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.1, 0),
    new THREE.MeshBasicMaterial({ color: WHITE }),
    spots.length * STREAM_DOTS,
  );
  streams.frustumCulled = false;
  streams.visible = false;
  spots.forEach((_, i) => {
    const c = new THREE.Color(SYMBOLS[i]?.color ?? WHITE);
    for (let k = 0; k < STREAM_DOTS; k++) streams.setColorAt(i * STREAM_DOTS + k, c);
  });
  root.add(streams);

  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const poolLight = new THREE.Color();
  const spruces: Spruce[] = [];
  /** All the bulbs, an instance a spruce: far brighter than white when they are lit. */
  let bulbs: THREE.InstancedMesh | null = null;
  /** The barrier's halves: one model and its mirror image, each on a hinge at its outer end. */
  let halves: { mesh: THREE.InstancedMesh; rest: THREE.Matrix4 } | null = null;
  let magic: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  let lock: THREE.Group | null = null;
  let crystals: { mesh: THREE.InstancedMesh; rest: THREE.Matrix4[] } | null = null;
  void loadModels(import.meta.env.BASE_URL).then(
    ({ kit }) => {
      if (!alive) return;
      spots.forEach((p, i) => {
        const symbol = SYMBOLS[i];
        if (!symbol) return;
        const s = new Spruce(kit, symbol);
        s.root.name = `Charm_Spruce_${i}`;
        s.root.position.set(p.x, 0, p.z);
        root.add(s.root);
        spruces.push(s);
      });
      const hung = spruces[0]?.bulbs;
      if (hung) {
        bulbs = new THREE.InstancedMesh(
          hung.geometry,
          new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.25 }),
          spots.length,
        );
        spots.forEach((p, i) => {
          bulbs?.setMatrixAt(i, m.makeTranslation(p.x, 0, p.z).multiply(hung.matrix));
          bulbs?.setColorAt(i, poolLight.set(SYMBOLS[i]?.color ?? WHITE));
        });
        root.add(bulbs);
      }
      const gate = kit.compact('Charm_Gate', ['Charm_Gate_Magic']);
      for (const o of gate.children) {
        if (!isMesh(o)) continue;
        o.updateMatrix();
        // Its origin is the barrier's middle: move that to the hinge.
        const rest = new THREE.Matrix4().makeTranslation(-HINGE, 0, 0).multiply(o.matrix);
        if (o.name === 'Charm_Gate_Magic') {
          magic = new THREE.InstancedMesh(
            o.geometry,
            new THREE.MeshBasicMaterial({ color: PALETTE.charmGreen, side: THREE.DoubleSide }),
            2,
          );
          for (const [i, side] of SIDES.entries()) magic.setMatrixAt(i, swung(side, 0, rest));
          root.add(magic);
        } else {
          // Seen from both sides: the mirrored half's faces are wound the other way round.
          const wood = (o.material as THREE.Material).clone();
          wood.side = THREE.DoubleSide;
          const mesh = new THREE.InstancedMesh(o.geometry, wood, 2);
          mesh.castShadow = mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          halves = { mesh, rest };
          root.add(mesh);
        }
      }
      const names = [1, 2, 3].map((k) => `Charm_Lock_Crystal_${k}`);
      lock = kit.compact('Charm_Lock', names);
      lock.position.set(0, LOCK_AT.y, LOCK_AT.z);
      const gems = names.map((name) => lock?.getObjectByName(name)).filter((o) => o && isMesh(o));
      const gem = gems[0];
      if (gem && isMesh(gem)) {
        const mesh = new THREE.InstancedMesh(
          gem.geometry,
          new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.15 }),
          gems.length,
        );
        const rest = gems.map((o) => {
          o?.updateMatrix();
          return o?.matrix.clone() ?? new THREE.Matrix4();
        });
        for (const o of gems) o?.removeFromParent();
        crystals = { mesh, rest };
        lock.add(mesh);
      }
      // Lost in the barrier's own shadow anyway.
      for (const o of lock.children) o.castShadow = false;
      root.add(lock);
    },
    () => {
      // The app reports a failed kit load; the simulation still owns the glade.
    },
  );

  let before = ctx.clock.time;
  /** The spruce whose light last came on, and when: its wave and sparks. */
  let burst = { tree: -1, at: -Infinity };
  let lastLit = -1;
  let cracked = false;
  let dark = 0;
  /** What the instances were last drawn as; -1: not yet. */
  let halvesAt = -1;
  let crystalsLit = -1;

  view.onFrame((alpha) => {
    const now = ctx.clock.time + alpha * DT;
    const dt = Math.max(0, now - before);
    before = now;
    const { phase } = spell;
    const time = (spell.t + alpha) * DT;
    const quick = 1 - Math.exp(-22 * dt);
    const slow = 1 - Math.exp(-5 * dt);
    const touched = spell.touched;
    const lit = phase === 'show' ? spell.lit : touched?.right ? touched.tree : -1;
    const wrong = phase === 'wrong' && time < 0.9 ? (touched?.tree ?? -1) : -1;
    const opened =
      phase === 'open' ? 1 : phase === 'win' ? smoothstep(WIN.crack, WIN.opened, time) : 0;
    const gone = phase === 'open' || (phase === 'win' && time >= WIN.crack);

    if (lit !== lastLit) {
      lastLit = lit;
      const p = spots[lit];
      if (p) {
        burst = { tree: lit, at: now };
        sparks.throw(v.set(p.x, 0.5, p.z), SYMBOLS[lit]?.color ?? WHITE, 1.4, now);
      }
    }
    if (gone && !cracked && phase === 'win') {
      sparks.throw(v.set(0, LOCK_AT.y, LOCK_AT.z), PALETTE.gold, 2.4, now);
    }
    cracked = gone;

    // Which spruce „Paliesti“ means: the reaches do not overlap, so at most one.
    const chosen =
      phase === 'input'
        ? glade.trees.findIndex(
            (p) => Math.hypot(p.x - ctx.player.x, p.z - ctx.player.z) <= TOUCH_REACH,
          )
        : -1;

    const dusk =
      spell.solving ||
      (phase === 'intro' && time > INTRO.vines && time < INTRO.back) ||
      (phase === 'win' && time < WIN.house);
    dark += ((dusk ? 1 : 0) - dark) * slow;
    fade(night, 0.62 * dark);
    let brightest = 0;

    spots.forEach((p, i) => {
      const s = spruces[i];
      let goal = i === lit ? 1 : 0;
      if (i === wrong) goal = Math.sin(time * 28) > -0.2 ? 1 : 0;
      if (phase === 'win') goal = 1;
      if (phase === 'open') goal = 0.32 + 0.22 * Math.sin(now * 2.2 + i * 1.7);
      if (phase === 'intro') goal = smoothstep(3.9, 4.1, time) * (1 - smoothstep(4.6, 5.2, time));
      const glow = s ? (s.glow += (goal - s.glow) * quick) : goal;
      if (s) {
        s.shade += ((lit >= 0 && lit !== i ? 1 : 0) - s.shade) * quick;
        s.update(i === chosen, i === wrong, quick);
      }
      poolLight.set(i === wrong ? WRONG : (SYMBOLS[i]?.color ?? WHITE));
      pools.setColorAt(i, poolLight.multiplyScalar(glow * (phase === 'open' ? 0.45 : 0.95)));
      brightest = Math.max(brightest, glow);
      if (bulbs && s) {
        poolLight.set(i === wrong ? WRONG : (SYMBOLS[i]?.color ?? WHITE));
        bulbs.setColorAt(i, poolLight.multiplyScalar((1 - 0.6 * s.shade) * (1 + 7 * glow)));
      }
      const h = haloes[i];
      if (h) fade(h, glow * (i === wrong || phase === 'open' ? 0 : 0.5));
      if (i === chosen) {
        ring.position.set(p.x, RING_Y, p.z);
        ring.scale.set(1.12, 1, 1.12);
      }
      if (i === burst.tree) wave.position.set(p.x, WAVE_Y, p.z);
    });
    pools.visible = brightest > 0.01;
    if (bulbs?.instanceColor) bulbs.instanceColor.needsUpdate = true;
    if (pools.instanceColor) pools.instanceColor.needsUpdate = true;
    const grown = phase === 'intro' ? smoothstep(INTRO.vines, INTRO.vines + 1, time) : 1;
    vines.visible = phase !== 'hidden' && phase !== 'show' && !gone && grown > 0;
    vines.geometry.setDrawRange(0, Math.floor(VINE_STEPS * grown) * spots.length * 6);
    fade(ring, chosen >= 0 ? 0.95 : 0);
    const spread = (now - burst.at) / 0.8;
    fade(wave, spread < 1 ? 0.9 * (1 - spread) : 0);
    wave.scale.set(0.8 + 1.9 * clamp01(spread), 1, 0.8 + 1.9 * clamp01(spread));
    fade(start, phase === 'ready' ? 0.55 + 0.25 * Math.sin(now * 3) : 0);
    vineMat.opacity = phase === 'intro' ? 0.95 : 0.4;

    // The barrier breathes; it flares when the lock is shown and when a mistake is made.
    const flare =
      phase === 'intro'
        ? smoothstep(INTRO.lock, INTRO.lock + 0.3, time) *
          (1 - smoothstep(INTRO.vines + 0.4, INTRO.wide + 0.8, time))
        : phase === 'wrong'
          ? Math.max(0, Math.sin(time * 9)) * (1 - clamp01(time / 1.4))
          : 0;
    // While the show runs, the spell keeps quiet: nothing but the lit spruce moves or shines.
    const calm = phase === 'show' ? 0.3 : 1;
    const spellOn = gone ? 1 - opened : 1;
    fade(veil, spellOn * calm * (0.16 + 0.05 * Math.sin(now * 2) + 0.4 * flare));
    if (magic) {
      magic.visible = !gone;
      magic.material.color
        .set(PALETTE.charmGreen)
        .multiplyScalar(calm * (1.5 + 0.6 * Math.sin(now * 2.6) + 4 * flare));
    }
    motes.visible = !gone && phase !== 'show' && phase !== 'hidden';
    if (motes.visible) {
      const pos = motes.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < MOTES; i++) {
        const k = (now * (0.12 + 0.1 * hashNoise(i)) + hashNoise(i + 40)) % 1;
        const x = (hashNoise(i + 80) - 0.5) * 3.8 + Math.sin(now + i) * 0.12;
        pos.setXYZ(i, x, 0.1 + k * 2.1, 0.25 + hashNoise(i + 120) * 0.35);
      }
      pos.needsUpdate = true;
      motes.material.opacity = 0.5 + 0.3 * flare;
    }
    // The halves swing in towards the house and rest, still snowy, along the sides of the way.
    if (halves && opened !== halvesAt) {
      halvesAt = opened;
      for (const [i, side] of SIDES.entries()) {
        halves.mesh.setMatrixAt(i, swung(side, opened, halves.rest));
      }
      halves.mesh.instanceMatrix.needsUpdate = true;
    }
    if (lock) {
      lock.visible = !gone;
      const charge = phase === 'win' ? smoothstep(1.1, WIN.crack, time) : 0;
      lock.scale.setScalar(1 + 0.12 * flare + 0.35 * charge);
      lock.rotation.z =
        Math.sin(now * 38) * (0.07 * charge + (phase === 'wrong' ? 0.05 * flare : 0));
    }
    if (crystals && spell.round !== crystalsLit) {
      crystalsLit = spell.round;
      crystals.rest.forEach((rest, k) => {
        const on = k < spell.round;
        const size = on ? 1.35 : 1;
        crystals?.mesh.setMatrixAt(k, m.copy(rest).scale(v.set(size, size, size)));
        poolLight.set(on ? PALETTE.gold : PALETTE.caveIce).multiplyScalar(on ? 7 : 1);
        crystals?.mesh.setColorAt(k, poolLight);
      });
      crystals.mesh.instanceMatrix.needsUpdate = true;
      if (crystals.mesh.instanceColor) crystals.mesh.instanceColor.needsUpdate = true;
    }

    streams.visible = phase === 'win' && time > WIN.streams && time < WIN.crack + 0.2;
    if (streams.visible) {
      spots.forEach((p, i) => {
        for (let k = 0; k < STREAM_DOTS; k++) {
          const u = clamp01((time - WIN.streams - k * 0.07 - i * 0.05) / 0.85);
          const size = u > 0 && u < 1 ? 1.2 - k * 0.09 : 0;
          v.set(
            p.x * (1 - u),
            TOP_Y + (LOCK_AT.y - TOP_Y) * u + Math.sin(Math.PI * u) * 1.1,
            p.z + (LOCK_AT.z - p.z) * u,
          );
          streams.setMatrixAt(i * STREAM_DOTS + k, m.makeScale(size, size, size).setPosition(v));
        }
      });
      streams.instanceMatrix.needsUpdate = true;
    }
    fade(hearth, 0.07 + 0.2 * opened + 0.015 * Math.sin(now * 5));
    sparks.update(now);
  });

  const shotFor = shots(glade);
  view.addShot(() => shotFor(spell.phase, spell.t * DT));

  const during =
    (...phases: Phase[]) =>
    () =>
      phases.includes(spell.phase);
  view.addIndicator({
    id: 'trukdis-15:found',
    style: 'line',
    text: () => t('glade.found'),
    visible: () => spell.phase === 'intro' && spell.t > 90 && spell.t < INTRO_TICKS - 10,
  });
  view.addIndicator({
    id: 'trukdis-15:watch',
    text: () => t('hud.gladeWatch'),
    visible: during('enter', 'show'),
  });
  view.addIndicator({
    id: 'trukdis-15:repeat',
    text: () => t('hud.gladeRepeat', { n: spell.entered, total: spell.length }),
    visible: during('input'),
  });
  view.addIndicator({
    id: 'trukdis-15:right',
    text: () => t('hud.gladeRight'),
    visible: during('next'),
  });
  view.addIndicator({
    id: 'trukdis-15:wrong',
    text: () => t('hud.gladeWrong'),
    visible: during('wrong'),
  });
  view.addIndicator({
    id: 'trukdis-15:open',
    text: () => t('hud.gladeOpen'),
    visible: () => spell.phase === 'open' && spell.t * DT < OPEN_NOTE,
  });
  view.addButton({
    id: 'trukdis-15:replay',
    label: 'glade.replay',
    key: 'key.r',
    action: 'replay',
    visible: during('input'),
  });
  view.addButton({
    id: 'trukdis-15:leave',
    label: 'glade.leave',
    key: 'key.esc',
    action: 'cancel',
    visible: () => spell.solving,
  });
  view.addButton({
    id: 'trukdis-15:skip',
    label: 'glade.skip',
    key: 'key.esc',
    action: 'cancel',
    visible: during('intro', 'win'),
  });
}
