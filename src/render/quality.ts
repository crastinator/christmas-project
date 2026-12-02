/** WebGL renderer names of CPU rasterisers (no GPU: VMs, CI, blocked drivers). */
const SOFTWARE_GL = /swiftshader|llvmpipe|softpipe|software|microsoft basic render/i;

export function isSoftwareRenderer(rendererName: string): boolean {
  return SOFTWARE_GL.test(rendererName);
}

/**
 * Pixel ratio for the canvas. Software rasterisers are fill-rate bound, so they render at half
 * resolution; that keeps the game responsive until the Low/Medium/High graphics profiles exist.
 */
export function pixelRatioFor(devicePixelRatio: number, software: boolean): number {
  return software ? 0.5 : Math.min(devicePixelRatio, 1.5);
}

export function rendererName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name: unknown = info
    ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
    : gl.getParameter(gl.RENDERER);
  return typeof name === 'string' ? name : '';
}
