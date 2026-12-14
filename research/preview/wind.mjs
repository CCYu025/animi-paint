// Wind coordinates are in painting pixels, with time in simulation seconds.
const paintingWidth = 811;
const frontSpeed = 360;
const gustLength = 3.6;
const gusts = [];
let seed = 0x619c4d5b;
let nextArrival = 0;
let manualStrength = null;

function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 0x100000000;
}

function scheduleGust() {
  nextArrival += 8 + 7 * random();
  gusts.push({
    arrival: nextArrival,
    dir: random() < 0.62 ? 1 : -1,
    peak: 0.66 + 0.04 * random(),
  });
}

scheduleGust();

export function setWindStrength(strength) {
  manualStrength = strength === null ? null : Math.max(0, Math.min(1, strength));
}

export function wind(x, t) {
  if (manualStrength !== null) return { dir: 1, strength: manualStrength };

  while (nextArrival <= t) scheduleGust();
  // Use the most recent front to reach this side. The gust is shorter than the
  // minimum interval even after accounting for its travel across the painting.
  let low = 0;
  let high = gusts.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (gusts[middle].arrival <= t) low = middle + 1;
    else high = middle;
  }

  const position = Math.max(0, Math.min(paintingWidth, x));
  const breeze = 0.30 + 0.055 * Math.sin(t * 0.49 - position / 360)
    + 0.035 * Math.sin(t * 0.88 + position / 270);
  const gust = gusts[low - 1];
  if (!gust) return { dir: 1, strength: breeze };

  const distance = gust.dir === 1 ? position : paintingWidth - position;
  const phase = (t - gust.arrival - distance / frontSpeed) / gustLength;
  const blend = phase > 0 && phase < 1 ? Math.sin(Math.PI * phase) ** 2 : 0;
  const signed = breeze * (1 - blend) + gust.dir * gust.peak * blend;
  return { dir: signed < 0 ? -1 : 1, strength: Math.abs(signed) };
}
