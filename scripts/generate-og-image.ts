import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
 * An existing file is kept only when it really is a complete 1200x630 PNG. A
 * missing, truncated, mis-sized or byte-damaged file — for example a PNG that was
 * written through a text/UTF-8 path, whose signature reads C2 89 50 4E 47 0D 0A 1A
 * instead of 89 50 4E 47 0D 0A 1A 0A — is replaced with a fresh image, so a broken
 * social preview never survives a build. Real artwork dropped in at that path is a
 * valid PNG and therefore survives every build.
 *
 * `--verify <path>` checks a file instead of writing one and exits non-zero when
 * it is not a complete 1200x630 PNG; `scripts/test` uses it on the built
 * `dist/og-image.png`.
 */

/** Width in pixels of the social preview image. */
export const OG_IMAGE_WIDTH = 1200;

/** Height in pixels of the social preview image. */
export const OG_IMAGE_HEIGHT = 630;

type Rgb = readonly [number, number, number];

const BACKGROUND: Rgb = [0x0b, 0x0f, 0x14];
const SURFACE: Rgb = [0x14, 0x1b, 0x24];
const ACCENT: Rgb = [0x7c, 0xb7, 0xff];
const TEXT: Rgb = [0xe6, 0xed, 0xf3];
const MUTED: Rgb = [0x9a, 0xa7, 0xb4];

/** The 8 bytes every PNG starts with. */
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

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
  const pixels = Buffer.alloc(OG_IMAGE_WIDTH * OG_IMAGE_HEIGHT * 3);

  const fill = (x: number, y: number, w: number, h: number, color: Rgb): void => {
    const x0 = Math.max(0, x);
    const y0 = Math.max(0, y);
    const x1 = Math.min(OG_IMAGE_WIDTH, x + w);
    const y1 = Math.min(OG_IMAGE_HEIGHT, y + h);
    for (let py = y0; py < y1; py += 1) {
      for (let px = x0; px < x1; px += 1) {
        const offset = (py * OG_IMAGE_WIDTH + px) * 3;
        pixels[offset] = color[0];
        pixels[offset + 1] = color[1];
        pixels[offset + 2] = color[2];
      }
    }
  };

  fill(0, 0, OG_IMAGE_WIDTH, OG_IMAGE_HEIGHT, BACKGROUND);
  fill(0, 0, OG_IMAGE_WIDTH, 8, ACCENT);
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
  const stride = OG_IMAGE_WIDTH * 3;
  const raw = Buffer.alloc((stride + 1) * OG_IMAGE_HEIGHT);
  for (let y = 0; y < OG_IMAGE_HEIGHT; y += 1) {
    raw[y * (stride + 1)] = 0; // filter type 0 (None)
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(OG_IMAGE_WIDTH, 0);
  ihdr.writeUInt32BE(OG_IMAGE_HEIGHT, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour
  ihdr[10] = 0; // compression method
  ihdr[11] = 0; // filter method
  ihdr[12] = 0; // interlace method

  return Buffer.concat([
    PNG_SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** The result of checking a file, or a byte range, for a complete 1200x630 PNG. */
export interface OgImageCheck {
  /** true when the bytes are a complete, well-formed 1200x630 PNG. */
  ok: boolean;
  /** Why the bytes were rejected; an empty string when `ok` is true. */
  reason: string;
}

const VALID: OgImageCheck = { ok: true, reason: '' };

function invalid(reason: string): OgImageCheck {
  return { ok: false, reason };
}

/**
 * Checks that `bytes` is a complete 1200x630 PNG.
 *
 * The 8-byte signature, the IHDR width and height, every chunk's CRC, the
 * presence of image data and the IEND terminator are all checked, so a truncated
 * or byte-damaged file is rejected instead of being shipped.
 */
export function checkOgImageBytes(bytes: Uint8Array): OgImageCheck {
  if (bytes.byteLength < PNG_SIGNATURE.length) {
    return invalid('the file is shorter than a PNG signature');
  }
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (bytes[i] !== PNG_SIGNATURE[i]) {
      return invalid('the PNG signature is missing or damaged');
    }
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = PNG_SIGNATURE.length;
  let width = 0;
  let height = 0;
  let sawIhdr = false;
  let sawIdat = false;
  let sawIend = false;

  while (offset < bytes.byteLength && !sawIend) {
    if (offset + 8 > bytes.byteLength) {
      return invalid('the file ends inside a chunk header');
    }

    const length = view.getUint32(offset, false);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    );
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const crcEnd = dataEnd + 4;

    if (crcEnd > bytes.byteLength) {
      return invalid(`the ${type} chunk is truncated`);
    }
    if (view.getUint32(dataEnd, false) !== crc32(bytes.subarray(offset + 4, dataEnd))) {
      return invalid(`the ${type} chunk is corrupt`);
    }

    if (type === 'IHDR') {
      if (sawIhdr) {
        return invalid('the file has more than one IHDR chunk');
      }
      if (offset !== PNG_SIGNATURE.length) {
        return invalid('the IHDR chunk is not the first chunk');
      }
      if (length !== 13) {
        return invalid('the IHDR chunk has the wrong length');
      }
      sawIhdr = true;
      width = view.getUint32(dataStart, false);
      height = view.getUint32(dataStart + 4, false);
    } else if (type === 'IDAT') {
      sawIdat = true;
    } else if (type === 'IEND') {
      if (length !== 0) {
        return invalid('the IEND chunk is not empty');
      }
      sawIend = true;
    }

    offset = crcEnd;
  }

  if (!sawIhdr) {
    return invalid('the IHDR chunk is missing');
  }
  if (width !== OG_IMAGE_WIDTH || height !== OG_IMAGE_HEIGHT) {
    return invalid(
      `the image is ${width}x${height}, expected ${OG_IMAGE_WIDTH}x${OG_IMAGE_HEIGHT}`,
    );
  }
  if (!sawIdat) {
    return invalid('the image data (IDAT) is missing');
  }
  if (!sawIend) {
    return invalid('the file is truncated: the IEND chunk is missing');
  }

  return VALID;
}

/** The path the image is written to, relative to the project root. */
export function defaultOgImagePath(): string {
  return resolve(process.cwd(), 'public/og-image.png');
}

/** Reads `target` and reports whether it holds a complete 1200x630 PNG. */
export function checkOgImageFile(target: string): OgImageCheck {
  if (!existsSync(target)) {
    return invalid('the file does not exist');
  }
  try {
    return checkOgImageBytes(readFileSync(target));
  } catch {
    return invalid('the file cannot be read');
  }
}

/**
 * Writes the placeholder social preview image when the target is missing or is
 * not a complete 1200x630 PNG.
 *
 * @returns true when the file was written, false when a valid existing file was kept.
 */
export function generateOgImage(target: string = defaultOgImagePath()): boolean {
  if (checkOgImageFile(target).ok) {
    return false;
  }
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, encodePng());
  return true;
}

function main(argv: string[]): void {
  if (argv[0] === '--verify') {
    const target = argv[1] === undefined ? defaultOgImagePath() : resolve(process.cwd(), argv[1]);
    const check = checkOgImageFile(target);
    if (!check.ok) {
      console.error(`Invalid social preview image ${target}: ${check.reason}`);
      process.exitCode = 1;
      return;
    }
    console.log(`Verified ${target} (${OG_IMAGE_WIDTH}x${OG_IMAGE_HEIGHT} PNG)`);
    return;
  }

  const target = defaultOgImagePath();
  const written = generateOgImage(target);
  console.log(
    written
      ? `Generated ${target} (${OG_IMAGE_WIDTH}x${OG_IMAGE_HEIGHT} PNG)`
      : `Kept the existing ${target} (valid ${OG_IMAGE_WIDTH}x${OG_IMAGE_HEIGHT} PNG)`,
  );
}

const entry = process.argv[1];
if (entry !== undefined && resolve(entry) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
