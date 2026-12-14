import { createIndexedRng } from "./rng.mjs";

export function cubicBezier([a, b, c, d], divisions = 256) {
  function point(u) {
    const v = 1 - u;
    const weights = [v ** 3, 3 * v * v * u, 3 * v * u * u, u ** 3];
    return [0, 1].map((axis) =>
      a[axis] * weights[0] + b[axis] * weights[1] + c[axis] * weights[2] + d[axis] * weights[3],
    );
  }

  const distances = [0];
  let previous = a;
  for (let i = 1; i <= divisions; i++) {
    const next = point(i / divisions);
    distances.push(distances[i - 1] + Math.hypot(next[0] - previous[0], next[1] - previous[1]));
    previous = next;
  }
  const length = distances[divisions];

  function atDistance(distance) {
    if (distance <= 0 || length === 0) return [...a];
    if (distance >= length) return [...d];
    let low = 0;
    let high = divisions;
    while (high - low > 1) {
      const mid = (low + high) >>> 1;
      if (distances[mid] < distance) low = mid;
      else high = mid;
    }
    const fraction = (distance - distances[low]) / (distances[high] - distances[low]);
    return point((low + fraction) / divisions);
  }

  return { length, point, atDistance };
}

const cyclePeriod = 240;

function boundary(seed, index) {
  return index === 0 ? 0 : index * cyclePeriod + createIndexedRng(seed, index, 1).range(-10, 10);
}

export function cycleIndexAt(seed, t) {
  const guess = Math.floor(t / cyclePeriod);
  if (t < boundary(seed, guess)) return guess - 1;
  if (t >= boundary(seed, guess + 1)) return guess + 1;
  return guess;
}

export function createSchedule({ seed, gustsBetween, activities }) {
  return function cycle(index) {
    const t0 = boundary(seed, index);
    const t1 = boundary(seed, index + 1);
    const rng = createIndexedRng(seed, index, 2);
    const events = activities(rng, t0, index);
    for (const gust of gustsBetween(t0, t1)) {
      events.push({ id: gust.id, kind: "gust", t0: gust.t0, t1: gust.t1 });
    }
    events.sort((a, b) => a.t0 - b.t0);
    return { index, t0, t1, events };
  };
}

