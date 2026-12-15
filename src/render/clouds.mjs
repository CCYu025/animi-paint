import { createRng } from "../core/rng.mjs";
import { lerp, smoothstep } from "../core/math.mjs";

function noiseField(rng, columns, rows) {
  const values = Array.from({ length: columns * (rows + 1) }, rng.next);
  const at = (x, y) => values[y * columns + x % columns];
  return (u, v) => {
    const x = Math.floor(u * columns);
    const y = Math.floor(v * rows);
    const weight = smoothstep(u * columns - x);
    const row = (j) => lerp(at(x, j), at(x + 1, j), weight);
    return lerp(row(y), row(y + 1), smoothstep(v * rows - y));
  };
}

function mask(seed, paper, low) {
  const surface = document.createElement("canvas");
  surface.dataset.draw = "cloud-mask";
  const width = surface.width = 512;
  const height = surface.height = 96;
  const ctx = surface.getContext("2d");
  const pixels = ctx.createImageData(width, height);
  const rng = createRng(seed);
  const broad = noiseField(rng, 7, 3);
  const fine = noiseField(rng, 29, 9);
  const shoreline = noiseField(rng, 9, 2);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const v = y / height;
      const density = 0.75 * broad(u, v) + 0.25 * fine(u, v);
      const center = low ? 0.47 + 0.34 * (shoreline(u, 0.45) - 0.5) : 0.5;
      const reach = low ? 0.20 + 0.26 * shoreline(u, 0.8) : 0.5;
      const edge = Math.max(0, 1 - Math.abs(v - center) / reach);
      const opening = low ? smoothstep((broad(u, 0.5) - 0.29) / 0.42) : 1;
      const index = 4 * (y * width + x);
      pixels.data.set(paper, index);
      pixels.data[index + 3] = 255 * smoothstep(edge * (density + 0.54)) * Math.sqrt(edge) * opening;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return surface;
}

export function createMist({ cloudMasks, paperRGB }) {
  const mistRGB = paperRGB.map(channel => Math.round(channel + (255 - channel) * 0.10));
  const masks = cloudMasks.map(({ seed }) => mask(seed, mistRGB, false));
  const lowMasks = cloudMasks.map(({ seed }) => mask(seed, paperRGB, true));
  const strip = document.createElement("canvas");
  strip.dataset.draw = "cloud";
  strip.width = 512;
  strip.height = 96;
  const brush = strip.getContext("2d");
  const fade = brush.createLinearGradient(0, 0, strip.width, 0);
  for (const part of [0, 0.24, 0.76, 1]) {
    fade.addColorStop(part, part === 0 || part === 1 ? "transparent" : "black");
  }
  return function cloud(ctx, tile) {
    const variants = tile.layer === "front" ? lowMasks : masks;
    brush.clearRect(0, 0, strip.width, strip.height);
    brush.globalCompositeOperation = "lighter";
    for (const blend of tile.maskBlend) {
      brush.globalAlpha = blend.alpha;
      const offset = (blend.x % tile.width) / tile.width * strip.width;
      brush.drawImage(variants[blend.id], offset, 0);
      brush.drawImage(variants[blend.id], offset + (offset < 0 ? strip.width : -strip.width), 0);
    }
    brush.globalAlpha = 1;
    brush.globalCompositeOperation = "destination-in";
    brush.fillStyle = fade;
    brush.fillRect(0, 0, strip.width, strip.height);
    ctx.drawImage(strip, -0.5, -0.5, 1, 1);
  };
}
