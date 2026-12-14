const maximumSpeed = 0.02;
const quietThreshold = 0.40;
const overlapThreshold = 0.15;

export function verifyMotion({ seed, frames, cycles }) {
  const totals = cycles.map(({ index, t0, t1 }) => ({ index, t0, t1, quiet: 0, overlap: 0, samples: 0 }));
  let samples = 0;
  let intervals = 0;
  let maxSpeed = 0;
  let maxMoving = 0;
  const drift = { clouds: { samples: 0, max: 0 }, ripples: { samples: 0, max: 0 } };
  let speedFailure;
  let countFailure;

  for (let i = 1; i < frames.length; i++) {
    const before = frames[i - 1];
    const now = frames[i];
    if (before.t < cycles[0].t0) continue;
    const duration = now.t - before.t;
    for (const [kind, stats] of Object.entries(drift)) {
      const previous = new Map(before[kind].map(item => [item.id, item.x]));
      for (const { id, x } of now[kind]) {
        if (!previous.has(id)) continue;
        const speed = Math.abs(x - previous.get(id)) / duration;
        if (!Number.isFinite(speed) || speed > 0.01) speedFailure ??= { t: now.t, element: id, speed };
        if (Number.isFinite(speed)) stats.max = Math.max(stats.max, speed);
        stats.samples++;
      }
    }
    const prior = new Map(before.beings.map((being) => [being.id, being]));
    const moving = [];
    for (const { id, x, y } of now.beings) {
      const other = prior.get(id);
      if (!other) continue;
      const speed = Math.hypot(x - other.x, y - other.y) / duration;
      if (speed > 0.001) moving.push(id);
      if ((!Number.isFinite(speed) || speed > maximumSpeed) && !speedFailure) {
        speedFailure = { t: now.t, element: id, speed };
      }
      maxSpeed = Math.max(maxSpeed, Number.isFinite(speed) ? speed : 0);
      samples++;
    }
    maxMoving = Math.max(maxMoving, moving.length);
    if (moving.length > 3 && !countFailure) countFailure = { t: now.t, elements: moving };

    const cycle = totals[before.cycle.index - cycles[0].index];
    if (prior.size && now.beings.length) {
      if (moving.length === 0) cycle.quiet += duration;
      if (moving.length >= 2) cycle.overlap += duration;
      cycle.samples++;
      intervals++;
    }
  }

  const quietCycles = totals.map(({ quiet, overlap, t0, t1, ...cycle }) => ({
    ...cycle, t0, t1, quiet: quiet / (t1 - t0), overlap: overlap / (t1 - t0),
  }));
  const minQuiet = Math.min(...quietCycles.map(({ quiet }) => quiet));
  const maxOverlap = Math.max(...quietCycles.map(({ overlap }) => overlap));
  const cycleFailures = quietCycles.filter(({ quiet, overlap, samples }) =>
    !samples || quiet < quietThreshold || overlap > overlapThreshold,
  ).map(({ index, t0, t1, quiet, overlap }) => ({ t: t0, t1, element: `cycle-${index}`, quiet, overlap }));

  const missing = Object.entries(drift).filter(([, stats]) => !stats.samples)
    .map(([element]) => ({ t: cycles[0].t0, element }));
  if (!samples) missing.push({ t: cycles[0].t0, element: "beings" });
  return [
    {
      id: "V-MOTION", pass: !missing.length && !speedFailure && !countFailure, value: maxSpeed,
      threshold: { maxSpeed: maximumSpeed, maxMoving: 3, horizontalDrift: 0.01 },
      detail: { samples, seed, maxMoving, maxSpeed, speedFailure, countFailure, drift, missing },
    },
    {
      id: "V-MOTION-QUIET", pass: intervals > 0 && cycleFailures.length === 0, value: minQuiet,
      threshold: { minQuiet: quietThreshold, maxOverlap: overlapThreshold },
      detail: { samples: intervals, seed, maxOverlap, cycles: quietCycles, failures: cycleFailures },
    },
  ];
}
