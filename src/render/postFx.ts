import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
  type Effect,
} from 'postprocessing';
import * as THREE from 'three';
import type { QualityProfile } from './quality';

/**
 * One renderer, one optional composer (PLAN §9: a single EffectPass with SMAA, Bloom, Vignette and
 * ToneMapping). The room and the globe share it; `render` swaps the scene and camera.
 * Without post-processing ("Žema") the renderer tone-maps by itself.
 */
export class PostFx {
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloom: BloomEffect | null = null;
  private profile: QualityProfile | null = null;
  private width = 1;
  private height = 1;

  constructor(private readonly renderer: THREE.WebGLRenderer) {}

  configure(profile: QualityProfile): void {
    if (this.profile && sameFx(this.profile, profile)) {
      this.profile = profile;
      return;
    }
    this.profile = profile;
    this.composer?.dispose();
    this.composer = null;
    this.renderPass = null;
    this.bloom = null;
    if (!profile.postFx) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      // EffectComposer turned autoClear off and does not restore it: direct rendering needs it.
      this.renderer.autoClear = true;
      return;
    }
    this.renderer.toneMapping = THREE.NoToneMapping;
    const composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: 0,
    });
    const pass = new RenderPass(new THREE.Scene(), new THREE.Camera());
    composer.addPass(pass);
    const effects: Effect[] = [];
    if (profile.bloom) {
      this.bloom = new BloomEffect({
        mipmapBlur: true,
        luminanceThreshold: 0.92,
        luminanceSmoothing: 0.25,
        intensity: 1.15,
        radius: 0.72,
      });
      effects.push(this.bloom);
    }
    if (profile.vignette) effects.push(new VignetteEffect({ offset: 0.32, darkness: 0.55 }));
    effects.push(new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }));
    // SMAA goes last so it smooths the tone-mapped edges.
    if (profile.smaa) effects.push(new SMAAEffect({ preset: SMAAPreset.MEDIUM }));
    composer.addPass(new EffectPass(new THREE.Camera(), ...effects));
    this.composer = composer;
    this.renderPass = pass;
    composer.setSize(this.width, this.height, false);
  }

  setSize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.composer?.setSize(width, height, false);
  }

  /** Bloom strength multiplier for moments like the shard pickup (1 = normal). */
  setBloomBoost(k: number): void {
    if (this.bloom) this.bloom.intensity = 1.15 * k;
  }

  /**
   * Starts compiling the scene's shaders in the background (KHR_parallel_shader_compile), so its
   * first frame does not stall. Programs depend on the target (colour space), hence the composer's.
   */
  compile(scene: THREE.Scene, camera: THREE.Camera): void {
    const previous = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.composer?.inputBuffer ?? null);
    // Only a warm-up: a failure must not stop the fly-in, the first frame compiles anyway.
    try {
      // The programs are created synchronously; the promise only reports when linking is done.
      this.renderer.compileAsync(scene, camera).catch(() => undefined);
    } catch {
      // Ignored on purpose, see above.
    } finally {
      this.renderer.setRenderTarget(previous);
    }
  }

  render(scene: THREE.Scene, camera: THREE.Camera, dt: number): void {
    const composer = this.composer;
    const pass = this.renderPass;
    if (!composer || !pass) {
      this.renderer.render(scene, camera);
      return;
    }
    pass.mainScene = scene;
    pass.mainCamera = camera;
    composer.render(dt);
  }
}

function sameFx(a: QualityProfile, b: QualityProfile): boolean {
  return (
    a.postFx === b.postFx && a.smaa === b.smaa && a.bloom === b.bloom && a.vignette === b.vignette
  );
}
