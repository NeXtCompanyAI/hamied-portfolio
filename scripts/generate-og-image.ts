import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

/**
 * Writes the social preview image (1200x630 PNG) to `public/og-image.png`.
 *
 * The image is a flat, dependency-free composition built from the same palette as
 * `src/styles/tokens.css`, so it can be regenerated on any machine without an
 * image toolchain. It is a build artefact, not a committed file: it is listed in
 * `.gitignore` and written by `npm run generate:og`, which runs before `dev`,
 * `build` and the tests.
 *
 * An existing file is never overwritten, so real artwork dropped in at
 * `public/og-image.png` survives every build.
 */

const WIDTH = 1200;
const HEIGHT = 630;

type Rgb = readonly [number, number, number];

const BACKGROUND: Rgb = [0x0b, 0x0f, 0x14];
const SURFACE: Rgb = [0x14, 0x1b, 0x24];
const ACCENT: Rgb = [0x7c, 0xb7, 0xff];
const TEXT: Rgb = [0xe6, 0xed, 0xf3];
const MUTED: Rgb = [0x9a, 0xa7, 0xb4];

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) === 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), Buffer.from(data)]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function buildPixels(): Buffer {
  const pixels = Buffer.alloc(WIDTH * HEIGHT * 3);

  const fill = (x: number, y: number, w: number, h: number, color: Rgb): void => {
    const x0 = Math.max(0, x);
    const y0 = Math.max(0, y);
    const x1 = Math.min(WIDTH, x + w);
    const y1 = Math.min(HEIGHT, y + h);
    for (let py = y0; py < y1; py += 1) {
      for (let px = x0; px < x1; px += 1) {
        const offset = (py * WIDTH + px) * 3;
        pixels[offset] = color[0];
        pixels[offset + 1] = color[1];
        pixels[offset + 2] = color[2];
      }
    }
  };

  fill(0, 0, WIDTH, HEIGHT, BACKGROUND);
  fill(0, 0, WIDTH, 8, ACCENT);
  fill(80, 96, 120, 12, ACCENT);
  fill(80, 150, 620, 56, TEXT);
  fill(80, 232, 420, 28, MUTED);
  fill(80, 320, 760, 18, MUTED);
  fill(80, 360, 660, 18, MUTED);
  fill(80, 400, 540, 18, MUTED);
  fill(80, 500, 300, 44, SURFACE);
  fill(80, 500, 300, 3, ACCENT);

  return pixels;
}

function encodePng(): Buffer {
  const pixels = buildPixels();
  const stride = WIDTH * 3;
  const raw = Buffer.alloc((stride + 1) * HEIGHT);
  for (let y = 0; y < HEIGHT; y += 1) {
    raw[y * (stride + 1)] = 0; // filter type 0 (None)
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(WIDTH, 0);
  ihdr.writeUInt32BE(HEIGHT, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour
  ihdr[10] = 0; // compression method
  ihdr[11] = 0; // filter method
  ihdr[12] = 0; // interlace method

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** The path the image is written to, relative to the project root. */
export function defaultOgImagePath(): string {
  return resolve(process.cwd(), 'public/og-image.png');
}

/**
 * Writes the placeholder social preview image when it is missing.
 *
 * @returns true when the file was written, false when an existing file was kept.
 */
export function generateOgImage(target: string = defaultOgImagePath()): boolean {
  if (existsSync(target)) {
    return false;
  }
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, encodePng());
  return true;
}

const entry = process.argv[1];
if (entry !== undefined && resolve(entry) === fileURLToPath(import.meta.url)) {
  const target = defaultOgImagePath();
  const written = generateOgImage(target);
  console.log(
    written
      ? `Generated ${target} (${WIDTH}x${HEIGHT} PNG)`
      : `Kept the existing ${target}`,
  );
}
