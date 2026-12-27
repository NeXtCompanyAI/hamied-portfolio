import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkOgImageFile } from '../scripts/generate-og-image';

const publicDir = resolve(process.cwd(), 'public');

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe('shipped assets', () => {
  it('ships a real, openable CV PDF', () => {
    const path = resolve(publicDir, 'cv/hamied-cv.pdf');
    const bytes = readFileSync(path);

    expect(statSync(path).size).toBeGreaterThanOrEqual(1024);
    expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(bytes.toString('latin1').trimEnd().endsWith('%%EOF')).toBe(true);
  });

  // public/og-image.png is generated at build time by scripts/generate-og-image.ts
  // and is not committed, so this asserts the generated file is a real PNG.
  it('ships a 1200x630 PNG social preview image', () => {
    const path = resolve(publicDir, 'og-image.png');
    const bytes = readFileSync(path);

    expect([...bytes.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
    expect(bytes.readUInt32BE(16)).toBe(1200);
    expect(bytes.readUInt32BE(20)).toBe(630);
    // Complete, not truncated and not byte-damaged: the generator's own validator
    // has to accept the file that is shipped.
    expect(checkOgImageFile(path)).toEqual({ ok: true, reason: '' });
  });

  it('ships an SVG favicon', () => {
    const svg = readFileSync(resolve(publicDir, 'favicon.svg'), 'utf8');
    expect(svg).toContain('<svg');
  });
});
