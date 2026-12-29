/**
 * `pnpm models`: rebuilds the game models from the Blender scripts and compresses them with
 * meshopt (PLAN §10). Needs `blender` on PATH.
 *
 *   node scripts/optimize-models.ts            # every model
 *   node scripts/optimize-models.ts kit        # one model
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, quantize, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const MODELS = ['kit', 'elf', 'dog', 'penguin'] as const;

const wanted = process.argv.slice(2);
const unknown = wanted.filter((w) => !(MODELS as readonly string[]).includes(w));
if (unknown.length > 0) {
  console.error(`Unknown model(s): ${unknown.join(', ')}. Known: ${MODELS.join(', ')}`);
  process.exit(1);
}
const names = wanted.length > 0 ? MODELS.filter((m) => wanted.includes(m)) : MODELS;
const tmp = mkdtempSync(join(tmpdir(), 'models-'));

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder,
  'meshopt.decoder': MeshoptDecoder,
});

try {
  for (const name of names) {
    const raw = join(tmp, `${name}.glb`);
    execFileSync(
      'blender',
      ['-b', '--factory-startup', '--python', `art/blender/${name}.py`, '--', '--export', raw],
      { stdio: ['ignore', 'ignore', 'inherit'] },
    );
    const doc = await io.read(raw);
    await doc.transform(
      dedup(),
      // Sign_Face and Pedestal_Plate get their textures in the browser: keep their UVs.
      prune({ keepAttributes: true }),
      weld(),
      quantize(),
      meshopt({ encoder: MeshoptEncoder, level: 'high' }),
    );
    const out = `public/models/${name}.glb`;
    await io.write(out, doc);
    console.log(
      `${out}: ${(statSync(raw).size / 1024).toFixed(0)} kB -> ${(statSync(out).size / 1024).toFixed(0)} kB`,
    );
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
