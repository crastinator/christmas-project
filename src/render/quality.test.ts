import { describe, expect, it } from 'vitest';
import { isSoftwareRenderer, pixelRatioFor } from './quality';

describe('render quality', () => {
  it('recognises CPU rasterisers (regression: CI menu ran at ~4 fps)', () => {
    expect(
      isSoftwareRenderer(
        'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)',
      ),
    ).toBe(true);
    expect(isSoftwareRenderer('llvmpipe (LLVM 17.0.6, 256 bits)')).toBe(true);
    expect(isSoftwareRenderer('AMD Radeon Vega 8 Graphics (radeonsi, raven, LLVM 17.0.6)')).toBe(
      false,
    );
    expect(isSoftwareRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)')).toBe(false);
  });

  it('halves the resolution on software GL and caps it at 1.5 otherwise', () => {
    expect(pixelRatioFor(2, true)).toBe(0.5);
    expect(pixelRatioFor(2, false)).toBe(1.5);
    expect(pixelRatioFor(1, false)).toBe(1);
  });
});
