import * as THREE from 'three';
import { createGlassDome, type GlassUniforms } from '../globe/glass';
import { glowSprite } from '../render/glow';
import { isMesh, type Kit } from '../render/kit';

/** Pedestal top in model units (art/blender/kit.py). */
const PEDESTAL_TOP = 0.66;
const RADIUS = 0.06;
const AMBER = 0xffc26a;

/**
 * The yellowed globe of memories on the pile of letters on Santa's desk: dusty and dark until a
 * memory wakes it (docs/ISTORIJA.md "Kat-scenos"). Presentation only.
 */
export class OldGlobe {
  readonly root = new THREE.Group();
  private readonly glass: GlassUniforms;
  private readonly farShell: THREE.Object3D;
  private readonly halo: THREE.Sprite;
  /**
   * Always in the room, dark when not needed: adding a light or hiding one recompiles every
   * material in it, a stall in the middle of a cutscene.
   */
  private readonly light = new THREE.PointLight(AMBER, 0, 1.9, 1.6);
  private readonly lightPlace: THREE.Vector3;

  constructor(kit: Kit) {
    this.root.name = 'Old_Globe';
    const pedestal = kit.clone('Pedestal');
    pedestal.scale.setScalar(RADIUS);
    const floor = PEDESTAL_TOP * RADIUS;
    const inner = new THREE.Group();
    inner.position.y = floor;
    const snow = new THREE.Mesh(
      new THREE.CylinderGeometry(RADIUS * 0.84, RADIUS * 0.86, RADIUS * 0.08, 16),
      new THREE.MeshStandardMaterial({ color: 0xd8c49a, flatShading: true, roughness: 0.9 }),
    );
    snow.position.y = RADIUS * 0.04;
    const peak = kit.clone('Summit_Crown');
    peak.scale.setScalar(RADIUS * 0.21);
    peak.position.y = RADIUS * 0.12;
    inner.add(snow, peak);
    // Always on the desk, so it must cost the menu room next to nothing (tests/e2e/budget.spec.ts):
    // one dull surface for all of it, one draw call.
    const model = new THREE.Group();
    model.add(pedestal, inner);
    model.traverse((o) => {
      if (!isMesh(o)) return;
      (o.material as THREE.MeshStandardMaterial).setValues({ roughness: 0.85, metalness: 0 });
      o.castShadow = false;
      o.receiveShadow = false;
    });
    kit.bake(model);

    const dome = createGlassDome(RADIUS, 0xe0b566, 28);
    dome.group.position.y = floor + RADIUS * 0.5;
    this.glass = dome.uniforms;
    this.farShell = dome.inner;
    this.halo = glowSprite(AMBER, RADIUS * 6, 0);
    this.halo.position.y = dome.group.position.y;
    this.lightPlace = new THREE.Vector3(0, floor + RADIUS * 2.2, RADIUS * 1.6);
    this.root.add(model, dome.group, this.halo, this.light);
    this.wake(0);
  }

  /** 0 = asleep under its dust, 1 = glowing. */
  wake(k: number): void {
    this.glass.uGlow.value = k * 0.9;
    this.glass.uDim.value = 0.4 * (1 - k);
    this.halo.material.opacity = k * 0.26;
    this.halo.visible = k > 0;
    this.farShell.visible = k > 0;
    this.light.position.copy(this.lightPlace);
    this.light.intensity = k * 0.22;
  }

  /**
   * Lends the globe's light to another place in the room (world space) until the next `wake`.
   * `share` below 1 is on its way there: 0 leaves it as `wake` set it.
   */
  lendLight(place: THREE.Vector3, intensity: number, share = 1): void {
    this.light.position.lerp(this.root.worldToLocal(place.clone()), share);
    this.light.intensity = THREE.MathUtils.lerp(this.light.intensity, intensity, share);
  }
}
