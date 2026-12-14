import { sampleFrame, scheduleCycle } from "../../src/paintings/p04.mjs";

const rate = 60;
const windowSteps = 2 * rate;

// Avoid sampling the whole scene at 60 Hz during quiet periods.
export function* wingFrames(seed, cycles) {
  for (const { index } of cycles) {
    const flights = scheduleCycle(seed, index).events.filter(event => event.kind === "flock");
    for (const { t0, t1 } of flights) {
      for (let i = 0; t0 + i / rate < t1; i++) {
        const t = t0 + i / rate;
        yield { t, wings: sampleFrame(seed, t).birds };
      }
    }
  }
}

// For a sampled sinusoid, the sum of the two neighbours is 2 cos(ωΔt)
// times the centre, plus a constant for the joint's resting angle.
function frequency(series, start, key) {
  let sum = 0, squares = 0, neighbours = 0, product = 0, energy = 0;
  const n = windowSteps - 1;
  for (let i = start + 1; i <= start + n; i++) {
    const x = series[i][key];
    const y = series[i-1][key] + series[i+1][key];
    sum += x;
    squares += x*x;
    neighbours += y;
    product += x*y;
    energy += y*y;
  }
  const variance = squares - sum*sum/n;
  // A near-stationary wing (under one degree RMS) is gliding.
  if (variance < n) return null;
  const slope = (product - sum*neighbours/n) / variance;
  const residual = energy - neighbours*neighbours/n - slope*slope*variance;
  // Ignore transitions into or out of gliding, where amplitude varies.
  if (residual > 1e-9 * variance) return null;
  return Math.acos(Math.max(-1, Math.min(1, slope/2))) * rate / (2*Math.PI);
}

export function verifyWings({ seed, frames }) {
  const birds = new Map();
  for (const { t, wings } of frames) {
    if (t < 0) continue;
    for (const { id, innerWingDeg, outerWingDeg } of wings) {
      if (!birds.has(id)) birds.set(id, []);
      birds.get(id).push({ t, innerWingDeg, outerWingDeg });
    }
  }
  let samples = 0;
  let min = Infinity;
  let max = 0;
  const failures = [];
  for (const [element, series] of birds) {
    for (const key of ["innerWingDeg", "outerWingDeg"]) {
      let measured = 0;
      let failure;
      for (let i = 0; i + windowSteps < series.length; i += rate) {
        const hz = frequency(series, i, key);
        if (hz === null) continue;
        const value = Math.round(hz * 1e7) / 1e7;
        if (!(value >= 0.6 && value <= 1.2)) failure ??= { element, key, t: series[i].t, value };
        if (!Number.isFinite(value)) continue;
        min = Math.min(min, value);
        max = Math.max(max, value);
        measured++;
      }
      samples += measured;
      if (failure) failures.push(failure);
      else if (measured < series.length / windowSteps) {
        failures.push({ element, key, t: series[0].t, reason: "insufficient periodic samples" });
      }
    }
  }
  if (!birds.size) failures.push({ element: "birds", t: 0 });
  return { id: "V-WINGS", pass: samples > 0 && !failures.length, value: max,
    threshold: { min: 0.6, max: 1.2 },
    detail: { seed, samples, sampleHz: rate, birds: birds.size, min: samples ? min : 0, max, failures } };
}
