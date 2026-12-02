import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

interface AssetRow {
  file: string;
  source: string;
  author: string;
  licence: string;
}

/** Table rows of ASSETS.md: `| \`file\` | source | author | licence | changes |`. */
function parseAssets(markdown: string): AssetRow[] {
  return markdown
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('|'))
    .map((line) => line.slice(1, line.endsWith('|') ? -1 : undefined).split('|'))
    .map((cells) => cells.map((c) => c.trim()))
    .filter((cells) => /^`[^`]+`$/.test(cells[0] ?? ''))
    .map(([file = '', source = '', author = '', licence = '']) => ({
      file: file.slice(1, -1),
      source,
      author,
      licence,
    }));
}

/** Files that are not listed, or are listed without a source, author or licence. */
function incompleteAssets(publicFiles: string[], markdown: string): string[] {
  const rows = parseAssets(markdown);
  return publicFiles.filter((f) => {
    const row = rows.find((r) => r.file === f);
    return !row || !row.source || !row.author || !row.licence;
  });
}

describe('ASSETS.md', () => {
  it('lists every file in public/ with its source, author and licence', () => {
    const publicFiles = files('public').map((f) => relative('public', f).split('\\').join('/'));
    expect(incompleteAssets(publicFiles, readFileSync('ASSETS.md', 'utf8'))).toEqual([]);
  });

  it('rejects a row with an empty source or licence (regression: only the path was checked)', () => {
    const header =
      '| Failas | Šaltinis | Autorius | Licencija | Pakeitimai |\n| --- | --- | --- | --- | --- |\n';
    expect(incompleteAssets(['a.glb'], `${header}| \`a.glb\` | | Mes | CC0 | |`)).toEqual([
      'a.glb',
    ]);
    expect(incompleteAssets(['a.glb'], `${header}| \`a.glb\` | Savas | Mes | | |`)).toEqual([
      'a.glb',
    ]);
    expect(incompleteAssets(['a.glb'], `${header}| \`a.glb\` | Savas | Mes | CC0 | |`)).toEqual([]);
    expect(incompleteAssets(['b.png'], 'Mentions `b.png` in prose only.')).toEqual(['b.png']);
  });
});
