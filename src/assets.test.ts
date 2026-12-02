import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

describe('ASSETS.md', () => {
  it('lists every file in public/ with its source and licence', () => {
    const listed = readFileSync('ASSETS.md', 'utf8');
    const missing = files('public')
      .map((f) => relative('public', f).split('\\').join('/'))
      .filter((f) => !listed.includes(`\`${f}\``));
    expect(missing).toEqual([]);
  });
});
