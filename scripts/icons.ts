import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const OUT = join(import.meta.dir, "..", "src", "extension", "icons");
const SIZES = [16, 32, 48, 128] as const;
const SAMPLES = 4;

const BLUE = [37, 99, 235] as const;
const VIOLET = [124, 58, 237] as const;
const WHITE = [255, 255, 255] as const;

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const name = Buffer.from(type);
  const body = Buffer.concat([name, data]);
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), 8 + data.length);
  return out;
}

function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function insideRoundedRect(
  x: number,
  y: number,
  size: number,
  radius: number,
): boolean {
  const nearX = Math.min(Math.max(x, radius), size - radius);
  const nearY = Math.min(Math.max(y, radius), size - radius);
  return Math.hypot(x - nearX, y - nearY) <= radius;
}

function isGlyph(u: number, v: number): boolean {
  const stem = (u >= 0.3 && u <= 0.41 && v >= 0.28 && v <= 0.62) ||
    (u >= 0.59 && u <= 0.7 && v >= 0.28 && v <= 0.62);
  if (stem) return true;
  const distance = Math.hypot(u - 0.5, v - 0.55);
  return v >= 0.55 && distance >= 0.09 && distance <= 0.2;
}

function render(size: number): Buffer {
  const high = size * SAMPLES;
  const pixels = Buffer.alloc(high * high * 4);

  for (let y = 0; y < high; y++) {
    for (let x = 0; x < high; x++) {
      const u = (x + 0.5) / high;
      const v = (y + 0.5) / high;
      const px = x * 4;
      const py = y * high * 4;
      if (!insideRoundedRect(x, y, high, high * 0.22)) continue;

      const mix = (u + v) / 2;
      let color: readonly [number, number, number] = [
        lerp(BLUE[0], VIOLET[0], mix),
        lerp(BLUE[1], VIOLET[1], mix),
        lerp(BLUE[2], VIOLET[2], mix),
      ];
      if (isGlyph(u, v)) color = WHITE;

      pixels[py + px] = color[0];
      pixels[py + px + 1] = color[1];
      pixels[py + px + 2] = color[2];
      pixels[py + px + 3] = 255;
    }
  }

  const stride = size * 4;
  const out = Buffer.alloc(size * (stride + 1));
  const area = SAMPLES * SAMPLES;
  for (let y = 0; y < size; y++) {
    out[y * (stride + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const index = ((y * SAMPLES + sy) * high + x * SAMPLES + sx) * 4;
          r += pixels[index] ?? 0;
          g += pixels[index + 1] ?? 0;
          b += pixels[index + 2] ?? 0;
          a += pixels[index + 3] ?? 0;
        }
      }
      const offset = y * (stride + 1) + 1 + x * 4;
      out[offset] = Math.round(r / area);
      out[offset + 1] = Math.round(g / area);
      out[offset + 2] = Math.round(b / area);
      out[offset + 3] = Math.round(a / area);
    }
  }
  return out;
}

function png(size: number): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(render(size), { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

await mkdir(OUT, { recursive: true });
for (const size of SIZES) {
  const path = join(OUT, `icon-${size}.png`);
  await writeFile(path, png(size));
  console.log(`wrote ${path}`);
}
