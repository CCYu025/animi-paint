import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { deflateSync, crc32 } from "node:zlib";

const directory = new URL("../test/fixtures/", import.meta.url);

function chunk(type, payload) {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(payload.length);
  header.write(type, 4);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([header.subarray(4), payload])));
  return Buffer.concat([header, payload, crc]);
}

export function fixturePng(width, height, colorAt) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = 4 * width + 1;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = colorAt(x + 0.5, y + 0.5);
      if (color) pixels.set(color, y * stride + 1 + x * 4);
    }
  }
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(pixels)), chunk("IEND", Buffer.alloc(0)),
  ]);
}

const entries = [
  { path: "branch-left.png", kind: "bone", layer: "pine/main-1",
    anchor: [48, 51], tip: [488, 106], pixels: [540, 156] },
  { path: "branch-shared.png", kind: "bone", layer: "pine-branch",
    anchor: [71, 124], tip: [662, 69], pixels: [730, 184] },
  { path: "ridge.png", kind: "static", layer: "far-ridge",
    anchor: [132, 55], at: [0.42, 1.48], width: 0.47, pixels: [800, 185] },
];

const assets = [];
for (const entry of entries) {
  const [width, height] = entry.pixels;
  const png = fixturePng(width, height, (x, y) => {
    if (x < 15 || x > width - 15 || y < 16 || y > height - 16) return null;
    if (Math.hypot(x - entry.anchor[0], y - entry.anchor[1]) < 18) return [255, 23, 31, 255];
    if (entry.tip && Math.hypot(x - entry.tip[0], y - entry.tip[1]) < 18) return [15, 243, 67, 255];
    return [54, 69, 94, 255];
  });
  await writeFile(new URL(entry.path, directory), png);
  assets.push({
    ...entry, source: "fixture-pngs.mjs", prompt: "Programmatic geometry and registration marks",
    reviewer: "test-fixture", date: "2026-12-14", painting: "04",
    role: entry.kind === "bone" ? "rig-part" : "scenery",
    sha256: createHash("sha256").update(png).digest("hex"),
  });
}
await writeFile(new URL("manifest.json", directory), JSON.stringify({ assets }, null, 2) + "\n");
