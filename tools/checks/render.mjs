import { sampleFrame, scheduleCycle } from "../../src/paintings/p04.mjs";

const tolerance = 0.01;

export function renderTargets(seed) {
  const { events } = scheduleCycle(seed, 0);
  const event = kind => events.find(item => item.kind === kind);
  const flight = event("flock");
  const boat = event("boat");
  const start = Math.max(flight.t0, boat.t0);
  const overlap = Math.min(flight.t1, boat.t1) - start;
  const times = [1, 3, 5, 7].map(step => start + overlap * step / 32);
  for (const item of [flight, boat, event("walk")]) times.push((item.t0 + item.t1) / 2);

  return times.map((t, index) => {
    const frame = sampleFrame(seed, t);
    const hull = frame.layers.find(layer => layer.draw === "boat").element;
    const person = frame.beings.find(being => being.kind === "person");
    const targets = [
      // The boat anchor is on its bottom edge. The robe straddles the hip.
      { id: hull.id, x: hull.x, y: hull.y - hull.hullHeight / 2 },
      { id: person.id + "/torso", x: person.x, y: person.y },
    ];
    const visible = frame.birds.filter(bird => bird.x > 0.012 && bird.x < 0.988);
    if (index < 4 && !visible.length) throw new Error("No visible flock at " + t);
    for (const bird of visible) targets.push({ id: bird.id + "/body", x: bird.x, y: bird.y });
    // A clipped arc has no meaningful bounding-box centre.
    const arcs = frame.ripples.filter(arc => arc.alpha > 0.01 && arc.x + arc.width / 2 < 1 && arc.y < 2.38);
    if (!arcs.length) throw new Error("No visible ripples at " + t);
    for (const arc of arcs) targets.push({ id: arc.id, x: arc.x, y: arc.y });
    return { t, targets };
  });
}

async function isolatedBounds({ seed, frames }) {
  const { createPainter } = await import("/src/render/painting.mjs");
  const { sampleFrame } = await import("/src/paintings/p04.mjs");
  const canvas = document.createElement("canvas");
  const width = canvas.width = 512;
  const height = canvas.height = Math.floor(width * 2.4);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const paint = createPainter(sampleFrame(seed, 0));
  const bounds = [];
  for (const { t, targets } of frames) {
    const frame = sampleFrame(seed, t);
    for (const { id } of targets) {
      const layer = frame.layers.find(item => item.id === id);
      ctx.clearRect(0, 0, width, height);
      paint(ctx, { ...frame, layers: [layer] }, { x: 0, y: 0, width, height });
      const pixels = ctx.getImageData(0, 0, width, height).data;
      let left = width, right = -1, top = height, bottom = -1;
      for (let i = 3; i < pixels.length; i += 4) {
        if (!pixels[i]) continue;
        const x = (i >> 2) % width;
        const y = Math.floor((i >> 2) / width);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      bounds.push(right < 0 ? null : {
        x: (left + right + 1) / (2 * width), y: (top + bottom + 1) / (2 * width),
      });
    }
  }
  return bounds;
}

export async function verifyRender(visit, seed) {
  const frames = renderTargets(seed);
  const bounds = await visit("&seed=" + seed + "&frozen=1",
    page => page.evaluate(isolatedBounds, { seed, frames }));
  let samples = 0;
  let max = 0;
  const failures = [];
  for (const { t, targets } of frames) {
    for (const { id, x, y } of targets) {
      const actual = bounds[samples++];
      const error = actual ? Math.hypot(actual.x - x, actual.y - y) : Infinity;
      if (Number.isFinite(error)) max = Math.max(max, error);
      if (!(error <= tolerance)) failures.push({ t, element: id, expected: { x, y }, actual });
    }
  }
  return [{ id: "V-RENDER", value: max, threshold: tolerance, pass: samples > 0 && !failures.length,
    detail: { seed, samples, times: frames.map(frame => frame.t), failures } }];
}
