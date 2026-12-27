import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
  checkOgImageBytes,
  checkOgImageFile,
  generateOgImage,
} from '../scripts/generate-og-image';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = ((): Uint32Array => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) === 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

/**
 * Builds a complete PNG that the generator did not write, so the tests prove the
 * validator accepts third-party artwork as well as rejecting damaged files.
 */
function buildPng(
  width: number,
  height: number,
  extraChunks: Array<[string, Buffer]> = [],
): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // One filter byte (0 = None) plus three bytes per pixel, for every row.
  const raw = Buffer.alloc((width * 3 + 1) * height);

  return Buffer.concat([
    PNG_SIGNATURE,
    chunk('IHDR', ihdr),
    ...extraChunks.map(([type, data]) => chunk(type, data)),
    chunk('IDAT', deflateSync(raw, { level: 1 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

describe('the social preview image generator', () => {
  let dir: string;
  let target: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'hamied-og-image-'));
    target = join(dir, 'og-image.png');
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('writes a 1200x630 PNG when the target is missing', () => {
    expect(checkOgImageFile(target).ok).toBe(false);

    expect(generateOgImage(target)).toBe(true);

    const bytes = readFileSync(target);
    expect([...bytes.subarray(0, 8)]).toEqual([...PNG_SIGNATURE]);
    expect(bytes.readUInt32BE(16)).toBe(OG_IMAGE_WIDTH);
    expect(bytes.readUInt32BE(20)).toBe(OG_IMAGE_HEIGHT);
    expect(checkOgImageFile(target)).toEqual({ ok: true, reason: '' });
  });

  it('replaces a file whose PNG signature was mangled by a UTF-8 write', () => {
    // A PNG written through a text/UTF-8 path: 0x89 becomes the two bytes C2 89
    // and the trailing 0A is dropped, so the image does not render.
    const artwork = buildPng(OG_IMAGE_WIDTH, OG_IMAGE_HEIGHT);
    const mangled = Buffer.concat([
      Buffer.from([0xc2, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a]),
      artwork.subarray(8),
    ]);
    writeFileSync(target, mangled);
    expect(checkOgImageFile(target).ok).toBe(false);

    expect(generateOgImage(target)).toBe(true);

    const bytes = readFileSync(target);
    expect(bytes.equals(mangled)).toBe(false);
    expect([...bytes.subarray(0, 8)]).toEqual([...PNG_SIGNATURE]);
    expect(checkOgImageFile(target)).toEqual({ ok: true, reason: '' });
  });

  it('replaces a truncated PNG', () => {
    const artwork = buildPng(OG_IMAGE_WIDTH, OG_IMAGE_HEIGHT);
    writeFileSync(target, artwork.subarray(0, artwork.length - 64));
    expect(checkOgImageFile(target).ok).toBe(false);

    expect(generateOgImage(target)).toBe(true);

    expect(readFileSync(target).readUInt32BE(20)).toBe(OG_IMAGE_HEIGHT);
    expect(checkOgImageFile(target)).toEqual({ ok: true, reason: '' });
  });

  it('replaces a PNG of the wrong size', () => {
    writeFileSync(target, buildPng(1200, 600));

    const check = checkOgImageFile(target);
    expect(check.ok).toBe(false);
    expect(check.reason).toContain('1200x600');

    expect(generateOgImage(target)).toBe(true);

    expect(readFileSync(target).readUInt32BE(20)).toBe(OG_IMAGE_HEIGHT);
    expect(checkOgImageFile(target)).toEqual({ ok: true, reason: '' });
  });

  it('keeps a valid existing PNG untouched', () => {
    // Artwork the generator did not write, carrying an extra ancillary chunk.
    const artwork = buildPng(OG_IMAGE_WIDTH, OG_IMAGE_HEIGHT, [
      ['tEXt', Buffer.from('Software\0custom-artwork', 'latin1')],
    ]);
    writeFileSync(target, artwork);

    expect(generateOgImage(target)).toBe(false);

    expect(readFileSync(target).equals(artwork)).toBe(true);
  });

  it('rejects bytes that are not a PNG at all', () => {
    expect(checkOgImageBytes(Buffer.from('not a png')).ok).toBe(false);
    expect(checkOgImageBytes(Buffer.alloc(0)).ok).toBe(false);
  });
});
