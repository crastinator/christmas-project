import { CatmullRomCurve3, MathUtils, Vector3 } from 'three';

/** Seconds; `prefers-reduced-motion` uses REDUCED_DURATION and skips the path (PLAN §3.4). */
export const FLY_IN_DURATION = 2.6;
export const REDUCED_DURATION = 0.6;

export interface CameraPose {
  position: Vector3;
  target: Vector3;
  fov: number;
}

export interface FlyInPath {
  /** Camera pose at progress p in [0, 1]. */
  pose(p: number, out?: CameraPose): CameraPose;
  /** How much the snow curtain covers the screen at progress p, 0..1. */
  curtain(p: number): number;
}

const ISO_ELEVATION = Math.atan(1 / Math.SQRT2);

export function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}

/**
 * Room shot -> curve to a framing in front of the globe at isometric elevation -> dolly through
 * the glass. The snow curtain hides the scene switch at the end.
 */
export function createFlyInPath(
  start: CameraPose,
  globeCenter: Vector3,
  globeRadius: number,
): FlyInPath {
  // Room-side direction from the globe towards the start camera, flattened, at iso elevation.
  const flat = new Vector3(start.position.x - globeCenter.x, 0, start.position.z - globeCenter.z);
  if (flat.lengthSq() < 1e-6) flat.set(0, 0, 1);
  flat.normalize();
  const dir = new Vector3(
    flat.x * Math.cos(ISO_ELEVATION),
    Math.sin(ISO_ELEVATION),
    flat.z * Math.cos(ISO_ELEVATION),
  );

  const endFov = 32;
  // Distance at which the globe (with a margin) fills the frame vertically.
  const frameDist = (globeRadius * 1.35) / Math.tan(MathUtils.degToRad(start.fov) / 2);
  const framing = globeCenter.clone().addScaledVector(dir, frameDist);
  const inside = globeCenter.clone().addScaledVector(dir, globeRadius * 0.35);
  const mid = start.position.clone().lerp(framing, 0.5);
  mid.y = Math.max(mid.y, framing.y) + globeRadius * 1.5;

  const approach = new CatmullRomCurve3(
    [start.position.clone(), mid, framing],
    false,
    'centripetal',
  );
  const SPLIT = 0.6;

  return {
    pose(p, out) {
      const o = out ?? { position: new Vector3(), target: new Vector3(), fov: start.fov };
      const q = MathUtils.clamp(p, 0, 1);
      if (q <= SPLIT) {
        const u = easeInOutCubic(q / SPLIT);
        approach.getPoint(u, o.position);
        o.target.copy(start.target).lerp(globeCenter, u);
        o.fov = start.fov;
      } else {
        const u = easeInOutCubic((q - SPLIT) / (1 - SPLIT));
        o.position.copy(framing).lerp(inside, u);
        o.target.copy(globeCenter);
        o.fov = MathUtils.lerp(start.fov, endFov, u);
      }
      return o;
    },
    curtain(p) {
      return MathUtils.smoothstep(MathUtils.clamp(p, 0, 1), 0.45, 0.95);
    },
  };
}
