import * as THREE from 'three';

const VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    // Orthographic cameras look along -z everywhere; perspective ones towards the vertex.
    bool ortho = abs(projectionMatrix[2][3]) < 1e-5;
    vView = ortho ? vec3(0.0, 0.0, 1.0) : normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

/**
 * A thin glass shell without `transmission`: Fresnel rim, a fake room environment reflected in
 * view space (frosted window with mullions upper left, warm fire glow lower right), sharp
 * highlights and a thin bright edge where the glass is seen side-on. Back faces draw fainter, so
 * the far side of the dome reads as the inside of the glass.
 */
const FRAG = /* glsl */ `
  uniform vec3 uTint;
  uniform float uGlow;
  uniform float uDim;
  uniform float uOpacity;
  uniform float uGrinch;
  uniform float uSpec;
  uniform float uFade;
  varying vec3 vNormal;
  varying vec3 vView;

  float box(vec2 p, vec2 lo, vec2 hi, float soft) {
    vec2 a = smoothstep(lo - soft, lo + soft, p);
    vec2 b = 1.0 - smoothstep(hi - soft, hi + soft, p);
    return a.x * a.y * b.x * b.y;
  }

  vec3 env(vec3 r) {
    vec3 col = vec3(0.05, 0.045, 0.06);
    // Window: a cool bright pane with a dark cross, upper left.
    vec2 w = r.xy;
    float pane = box(w, vec2(-0.85, 0.25), vec2(-0.2, 0.9), 0.05);
    float mull = (1.0 - smoothstep(0.0, 0.035, abs(w.x + 0.52))) + (1.0 - smoothstep(0.0, 0.035, abs(w.y - 0.57)));
    col += pane * (1.0 - clamp(mull, 0.0, 1.0) * 0.85) * vec3(0.75, 0.85, 1.05) * 1.6;
    // Fireplace and tree lights: warm glow, lower right and right.
    col += vec3(1.0, 0.55, 0.25) * pow(max(dot(r, normalize(vec3(0.8, -0.35, 0.45))), 0.0), 6.0) * 1.3;
    col += vec3(1.0, 0.78, 0.45) * pow(max(dot(r, normalize(vec3(0.95, 0.15, 0.2))), 0.0), 18.0) * 0.8;
    // Grinch green during a shake.
    col += uGrinch * vec3(0.25, 0.6, 0.12) * pow(max(r.y * 0.5 + 0.5, 0.0), 2.0);
    return col;
  }

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vView);
    float back = gl_FrontFacing ? 0.0 : 1.0;
    if (back > 0.5) n = -n;
    float cosT = clamp(dot(n, v), 0.0, 1.0);
    float fres = 0.04 + 0.96 * pow(1.0 - cosT, 4.0);
    vec3 r = reflect(-v, n);
    vec3 refl = env(r);
    float spec = pow(max(dot(r, normalize(vec3(-0.5, 0.62, 0.6))), 0.0), 220.0) * 2.4;
    spec += pow(max(dot(r, normalize(vec3(0.62, 0.25, 0.75))), 0.0), 400.0) * 1.2;
    spec *= uSpec;
    // Thin bright line where the glass is seen edge-on: its thickness.
    float edge = 1.0 - smoothstep(0.02, 0.16, cosT);
    vec3 col = uTint * 0.15 + refl * (0.35 + fres * 1.6) + spec + edge * vec3(0.85, 0.92, 1.0) * 0.55;
    col += uGlow * vec3(1.0, 0.85, 0.5) * fres * 1.4;
    float a = 0.035 + fres * 0.6 + spec * 0.4 + edge * 0.35 + max(max(refl.r, refl.g), refl.b) * 0.12 * (0.4 + fres);
    a *= mix(1.0, 0.45, back);
    col = mix(col, uTint * 0.2, uDim);
    a = clamp(a + uDim * 0.45, 0.0, 0.92) * uOpacity * uFade;
    gl_FragColor = vec4(col, a);
  }
`;

export interface GlassUniforms {
  uTint: { value: THREE.Color };
  uGlow: { value: number };
  uDim: { value: number };
  uOpacity: { value: number };
  uGrinch: { value: number };
  /** Highlight strength: low while the camera is close, so it never hides the elf. */
  uSpec: { value: number };
  /** Per shell, unlike the rest: eases the far shell in as the camera pulls back. */
  uFade: { value: number };
}

export function createGlassMaterial(tint: number, side: THREE.Side): THREE.ShaderMaterial {
  const uniforms: GlassUniforms = {
    uTint: { value: new THREE.Color(tint) },
    uGlow: { value: 0 },
    uDim: { value: 0 },
    uOpacity: { value: 1 },
    uGrinch: { value: 0 },
    uSpec: { value: 1 },
    uFade: { value: 1 },
  };
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    side,
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
  });
}

/** Inner (back faces, drawn first) and outer shell of a glass sphere sharing one set of uniforms. */
export function createGlassDome(
  radius: number,
  tint: number,
  segments = 48,
  thetaLength = Math.PI,
): {
  group: THREE.Group;
  inner: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  outer: THREE.Mesh;
  uniforms: GlassUniforms;
} {
  const geo = new THREE.SphereGeometry(
    radius,
    segments,
    Math.round(segments * 0.6),
    0,
    Math.PI * 2,
    0,
    thetaLength,
  );
  const inner = new THREE.Mesh(geo, createGlassMaterial(tint, THREE.BackSide));
  const outerMat = createGlassMaterial(tint, THREE.FrontSide);
  outerMat.uniforms = { ...inner.material.uniforms, uFade: { value: 1 } };
  const outer = new THREE.Mesh(geo, outerMat);
  inner.renderOrder = 8;
  outer.renderOrder = 9;
  const group = new THREE.Group();
  group.add(inner, outer);
  return {
    group,
    inner,
    outer,
    uniforms: inner.material.uniforms as unknown as GlassUniforms,
  };
}
