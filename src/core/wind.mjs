import { clamp01, smoothstep, tau } from "./math.mjs";
import { createIndexedRng } from "./rng.mjs";

const gustPeriod = 60;
const rise = 2;
const fall = 4;
const duration = rise + fall;
const gustArea = duration / 2;
const integratedSmoothstep = (u) => u ** 3 * (1 - u / 2);

export function createWind({ seed, dir }) {
  const rng = createIndexedRng(seed, 0, 3);
  const omega = tau / rng.range(13, 24);
  const phase = rng.range(0, tau);
  const upwind = dir === 1 ? 0 : 1;

  function gustStart(index) {
    return index * gustPeriod + createIndexedRng(seed, index, 4).range(16, 44);
  }

  function gust(x, t) {
    const localTime = t - Math.abs(clamp01(x) - upwind) * 4;
    const index = Math.floor(localTime / gustPeriod);
    return { index, elapsed: localTime - gustStart(index) };
  }

  function wind(x, t) {
    const { elapsed } = gust(x, t);
    const envelope = elapsed < rise ? smoothstep(elapsed / rise) : smoothstep((duration - elapsed) / fall);
    const breeze = 0.2 + 0.2 * (0.5 + 0.5 * Math.sin(omega * t + phase));
    return { dir, strength: breeze + (0.7 - breeze) * envelope };
  }

  wind.gustsBetween = (t0, t1) => {
    const events = [];
    for (let index = Math.floor(t0 / gustPeriod); index <= Math.floor(t1 / gustPeriod); index++) {
      const start = gustStart(index);
      if (start >= t0 && start < t1) {
        events.push({ id: `gust-${index}`, t0: start, t1: start + duration, rise });
      }
    }
    return events;
  };

  // Integral of a positive drift rate driven by the same breeze and gust envelope.
  // Each completed gust contributes the same area, so even distant seeks are constant time.
  function driftAt(x, t) {
    const { index, elapsed } = gust(x, t);
    const up = rise * integratedSmoothstep(clamp01(elapsed / rise));
    const down = fall * (0.5 - integratedSmoothstep(clamp01((duration - elapsed) / fall)));
    return dir * (0.8 * t - 0.1 / omega * Math.cos(omega * t + phase) +
      0.25 * (index * gustArea + up + down));
  }

  wind.drift = (x, t) => driftAt(x, t) - driftAt(x, 0);
  return wind;
}
