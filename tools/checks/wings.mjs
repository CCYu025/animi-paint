// For a sampled sinusoid, the sum of the two neighbours is 2 cos(ωΔt)
// times the centre, plus a constant for the joint's resting angle.
function frequency(series, start, key) {
  let sum = 0, squares = 0, neighbours = 0, product = 0, energy = 0;
  const n = 19;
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
  return Math.acos(Math.max(-1, Math.min(1, slope/2))) * 10 / (2*Math.PI);
}

export function verifyWings({ seed, frames }) {
  const birds = new Map();
  for (const { t, wings } of frames) {
    if (t < 0) continue;
    for (const wing of wings) {
      if (!birds.has(wing.id)) birds.set(wing.id, []);
      birds.get(wing.id).push({ t, ...wing });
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
      for (let i = 0; i + 20 < series.length; i += 10) {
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
      else if (measured < series.length / 20) {
        failures.push({ element, key, t: series[0].t, reason: "insufficient periodic samples" });
      }
    }
  }
  if (!birds.size) failures.push({ element: "birds", t: 0 });
  return { id: "V-WINGS", pass: samples > 0 && !failures.length, value: max,
    threshold: { min: 0.6, max: 1.2 },
    detail: { seed, samples, birds: birds.size, min: samples ? min : 0, max, failures } };
}
