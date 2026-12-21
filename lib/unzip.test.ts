import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { unzip } from './unzip';

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const text = (b?: Uint8Array) => new TextDecoder().decode(b);

describe('unzip', () => {
  it('reads stored and deflated entries, skips directories', async () => {
    const files = await unzip(fixture('release.zip'));
    expect([...files.keys()].sort()).toEqual(['chunks/big.js', 'manifest.json', 'tiny.txt']);
    expect(text(files.get('tiny.txt'))).toBe('x');
    expect(text(files.get('chunks/big.js'))).toBe('compressible line\n'.repeat(200));
    expect(JSON.parse(text(files.get('manifest.json'))).version).toBe('9.9.9');
  });

  it('rejects paths escaping the folder and non-zip data', async () => {
    await expect(unzip(fixture('traversal.zip'))).rejects.toThrow('Unsafe path');
    await expect(unzip(new TextEncoder().encode('nope'))).rejects.toThrow('Not a zip');
  });
});
