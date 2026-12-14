import { smoothstep } from "../core/math.mjs";
import { createIndexedRng } from "../core/rng.mjs";

const bands = [
  { id: "back", z: 20, y: 0.93, speed: 0.0021, width: 0.79, height: 0.16, alpha: 0.28 },
  { id: "middle", z: 40, y: 1.38, speed: 0.0038, width: 0.79, height: 0.15, alpha: 0.35 },
  { id: "front", z: 70, y: 2.103, speed: 0.0061, width: 0.98, height: 0.075, alpha: 0.85 },
];
const maskPeriod = 13;
const spacing = 0.99;

export function createClouds(seed, wind) {
  const rng = createIndexedRng(seed, 0, 6);
  const offsets = bands.map(() => rng.next());
  const masks = Object.freeze(Array.from({ length: 4 }, (_, id) => Object.freeze({
    id, seed: Math.floor(rng.next() * 2 ** 32), speed: 0.00045 + id * 0.0005,
  })));

  function sample(t) {
    const { dir } = wind(0.55, t);
    return bands.flatMap((band, index) => {
      const origin = offsets[index] + band.speed * wind.drift(0.55, t);
      const first = Math.ceil((-band.width / 2 - origin) / spacing);
      const last = Math.floor((1 + band.width / 2 - origin) / spacing);
      const phase = t / maskPeriod + index * 1.37;
      const blend = smoothstep(phase - Math.floor(phase));
      const next = ((Math.floor(phase) % masks.length) + masks.length) % masks.length;
      const maskBlend = [
        { id: next, x: dir * masks[next].speed * t, alpha: 1 - blend },
        { id: (next + 1) % masks.length, x: dir * masks[(next + 1) % masks.length].speed * t, alpha: blend },
      ];
      const tiles = [];
      for (let tile = first; tile <= last; tile++) {
        tiles.push({
          id: `cloud-${band.id}-${tile}`, layer: band.id,
          x: origin + tile * spacing, y: band.y, z: band.z + (tile % 11) / 100,
          alpha: band.alpha * (0.93 + 0.07 * Math.sin(t / 9 + index)),
          width: band.width, height: band.height, angleDeg: 0, maskBlend,
        });
      }
      return tiles;
    });
  }

  return { masks, sample };
}
