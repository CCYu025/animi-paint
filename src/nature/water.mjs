import { smoothstep } from "../core/math.mjs";
import { createIndexedRng } from "../core/rng.mjs";

export function createWater(seed, wind) {
  const rng = createIndexedRng(seed, 0, 7);
  const tracks = Array.from({ length: 28 }, (_, index) => ({
    id: `ripple-${index}`,
    offset: rng.next(),
    y: rng.range(1.995, 2.36),
    width: rng.range(0.021, 0.086),
    speed: rng.range(0.0010, 0.0035),
    alpha: rng.range(0.04, 0.14),
    z: 51 + index / 10,
  }));

  return function sample(t) {
    const ripples = [];
    const drift = wind.drift(0.66, t);
    for (const track of tracks) {
      const origin = track.offset + track.speed * drift;
      const length = track.width / 2;
      const first = Math.ceil((0.25 - length - origin));
      const last = Math.floor((1 + length - origin));
      const bend = (x) => track.y + (0.04 + 0.25 * Math.max(0, 2.2 - track.y)) *
        Math.exp(-((x - 0.34) ** 2) / 0.013);
      for (let tile = first; tile <= last; tile++) {
        const x = origin + tile;
        const y = bend(x);
        const alpha = track.alpha * smoothstep((x - 0.25) / 0.10) *
          (0.82 + 0.18 * Math.sin(t / 4.2 + track.offset * 13));
        ripples.push({
          id: `${track.id}-${tile}`, trackId: track.id, x, y, driver: "wind", z: track.z + (tile % 11) / 100,
          alpha, width: track.width, strokeWidth: 0.0024, angleDeg: 0,
          points: [[x - length, bend(x - length)], [x, y + 0.007], [x + length, bend(x + length)]],
        });
      }
    }
    return ripples;
  };
}
