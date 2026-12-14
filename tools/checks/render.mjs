import { sampleFrame, scheduleCycle } from "../../src/paintings/p04.mjs";

export const renderLimits = { position: 0.002, angleDeg: 0.5, scale: 0.02, pixelCenter: 0.01 };

export function renderTimes(seed) {
  const { events } = scheduleCycle(seed, 0);
  const event = kind => events.find(item => item.kind === kind);
  const start = Math.max(event("flock").t0, event("boat").t0);
  const times = [1, 3, 5, 7].map(seconds => start + seconds);
  for (const kind of ["flock", "boat", "walk", "gust"]) {
    const { t0, t1 } = event(kind);
    times.push((t0 + t1) / 2);
  }
  return times;
}

// Full scene, one seek. Only the verification page observes path commands and
// reads pixels immediately before and after a layer's save/restore pair.
export function observeFrame({ t, targets }) {
  const api = window.__animi;
  const ctx = document.querySelector("#frame").getContext("2d");
  const { core } = api.probe();
  const { x, y, width, height } = core;
  const read = () => ctx.getImageData(x, y, width, height).data;
  const observations = [];
  let depth = 0;
  let current;
  let before;

  function changedBounds(after) {
    let left = width, right = -1, top = height, bottom = -1;
    for (let i = 0; i < after.length; i += 4) {
      if (before[i] === after[i] && before[i+1] === after[i+1] && before[i+2] === after[i+2]) continue;
      const col = (i / 4) % width;
      const row = Math.floor(i / 4 / width);
      left = Math.min(left, col);
      right = Math.max(right, col);
      top = Math.min(top, row);
      bottom = Math.max(bottom, row);
    }
    if (right < 0) return null;
    return {
      x: (left + right + 1) / (2 * width),
      y: (top + bottom + 1) / (2 * width),
      widthPx: right - left + 1,
    };
  }

  const methods = ["save", "restore", "moveTo", "lineTo", "quadraticCurveTo",
    "fill", "stroke", "fillRect", "strokeRect", "drawImage"];
  for (const name of methods) {
    const original = ctx[name];
    ctx[name] = function (...args) {
      if (name === "save") {
        depth++;
        if (depth === 2) {
          const target = targets[observations.length];
          current = { draws: 0, points: target?.path ? [] : null };
          before = target?.pixels ? read() : null;
          observations.push(current);
        }
      } else if (name === "restore") {
        if (depth === 2) {
          if (before) current.center = changedBounds(read());
          current = null;
        }
        depth--;
      } else if (current) {
        if (name === "moveTo" || name === "lineTo" || name === "quadraticCurveTo") {
          if (current.points) {
            const matrix = ctx.getTransform();
            for (let i = 0; i < args.length; i += 2) {
              const point = matrix.transformPoint({ x: args[i], y: args[i+1] });
              current.points.push([(point.x - x) / width, (point.y - y) / width]);
            }
          }
        } else {
          current.draws++;
          if (name === "stroke") current.strokeWidth ??= ctx.lineWidth;
          if (depth === 2 && !current.matrix) {
            const { a, b, c, d, e, f } = ctx.getTransform();
            current.matrix = { a, b, c, d, e, f };
          }
        }
      }
      return original.apply(this, args);
    };
  }
  try {
    api.seek(t);
    return { core, log: api.drawLog(), observations };
  } finally {
    for (const name of methods) delete ctx[name];
  }
}

function pathPoints(element) {
  if (element.fadeY !== undefined) {
    const { points, fadeY } = element;
    return [...points, [points.at(-1)[0], fadeY], [points[0][0], fadeY]];
  }
  if (element.points) return element.points;
  if (!element.left) return null;
  const points = [];
  for (const arm of [element.left, element.right]) {
    for (let i = 1; i < arm.length; i++) {
      points.push([arm[i-1].x, arm[i-1].y], [arm[i].x, arm[i].y]);
    }
  }
  return points;
}

function pixelTarget({ draw, element }) {
  const { x, y } = element;
  if (draw === "boat") return { x, y: y - element.hullHeight / 2 };
  if (draw === "robe") return { x, y };
  if (draw === "goose-body" && x > 0.02 && x < 0.98) return { x, y };
  if (draw === "ripple" && element.alpha >= 0.05 && x + element.width / 2 < 1 && y < 2.37) return { x, y };
}

function transformError(matrix, core, element, worldPath) {
  const { a, b, c, d, e, f } = matrix;
  const x = worldPath ? 0 : element.x;
  const y = worldPath ? 0 : element.y;
  const width = worldPath ? 1 : element.hullWidth ?? element.width;
  const height = worldPath ? 1 : element.hullHeight ?? element.height;
  const angle = (element.worldDeg ?? element.angleDeg ?? 0) * Math.PI / 180;
  const diff = value => Math.abs(Math.atan2(Math.sin(value), Math.cos(value))) * 180 / Math.PI;
  return {
    position: Math.hypot((e - core.x) / core.width - x, (f - core.y) / core.width - y),
    angleDeg: Math.max(diff(Math.atan2(b, a) - angle), diff(Math.atan2(-c, d) - angle)),
    scale: Math.max(Math.abs(Math.hypot(a,b) / core.width / width - 1),
      Math.abs(Math.hypot(c,d) / core.width / height - 1)),
  };
}

export function compareFrame(frame, { core, log, observations }) {
  const layers = [...frame.layers].sort((a,b) => a.z - b.z);
  const failures = [];
  const seen = new Set();
  let pixels = 0;
  for (let i = 0; i < Math.max(layers.length, log.length, observations.length); i++) {
    const layer = layers[i];
    const row = log[i];
    const actual = observations[i];
    const fail = (reason, value) => failures.push({ t: frame.t, element: layer?.id ?? row?.id ?? i, reason, value });
    if (!layer || !row || row.id !== layer.id || row.draw !== layer.draw || seen.has(row.id)) {
      fail("layer order or count", row?.id ?? "missing");
      continue;
    }
    seen.add(row.id);
    if (!actual?.draws) {
      fail("no canvas draw");
      continue;
    }
    const element = layer.element;
    const points = pathPoints(element);
    for (const matrix of actual.matrix ? [row, actual.matrix] : [row]) {
      const errors = transformError(matrix, core, element, Boolean(points));
      for (const [key, error] of Object.entries(errors)) {
        if (!(error <= renderLimits[key])) fail(key, error);
      }
    }
    if (points) {
      // Cliff texture adds more strokes after its outline.
      const drawn = actual.points ?? [];
      if (drawn.length < points.length || (layer.draw !== "cliff" && drawn.length !== points.length)) {
        fail("path length", drawn.length);
      } else {
        const distance = Math.max(...points.map(([x,y], j) => Math.hypot(drawn[j][0] - x, drawn[j][1] - y)));
        if (!(distance <= renderLimits.position)) fail("path position", distance);
        const span = list => {
          const xs = list.map(point => point[0]);
          const ys = list.map(point => point[1]);
          return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
        };
        const sizes = span(drawn.slice(0, points.length));
        for (const [axis, expected] of span(points).entries()) {
          if (expected > 1e-6 && Math.abs(sizes[axis] / expected - 1) > renderLimits.scale) fail("path scale", sizes);
        }
      }
      if (!(Math.abs(actual.strokeWidth / element.strokeWidth - 1) <= renderLimits.scale)) {
        fail("stroke width", actual.strokeWidth);
      }
    }
    const target = pixelTarget(layer);
    if (target) {
      pixels++;
      const center = actual.center;
      if (!center || !(Math.hypot(center.x - target.x, center.y - target.y) <= renderLimits.pixelCenter)) {
        fail("pixel bounds", center);
      } else if (layer.draw === "boat") {
        // The tapered ends can lose one antialiased pixel each. The matrix
        // check above still enforces the unrounded two-percent scale limit.
        const expected = element.hullWidth * Math.cos(element.angleDeg * Math.PI / 180) * core.width;
        if (!(Math.abs(center.widthPx - expected) <= 2 + expected * renderLimits.scale)) {
          fail("hull pixel width", center.widthPx);
        }
      }
    }
  }
  return { failures, pixels };
}

export async function verifyRender(visit, seed) {
  const times = renderTimes(seed);
  const failures = [];
  let pixels = 0;
  let samples = 0;
  await visit("&seed=" + seed + "&frozen=1", async page => {
    for (const t of times) {
      const frame = sampleFrame(seed, t);
      const targets = frame.layers.map(layer => ({
        path: Boolean(pathPoints(layer.element)), pixels: Boolean(pixelTarget(layer)),
      }));
      const observed = await page.evaluate(observeFrame, { t, targets });
      const result = compareFrame(frame, observed);
      samples += observed.log.length;
      pixels += result.pixels;
      failures.push(...result.failures);
    }
  });
  return [{ id: "V-RENDER", value: failures.length, threshold: renderLimits,
    pass: samples > 0 && pixels > 0 && failures.length === 0,
    detail: { seed, samples, times, pixels, failures } }];
}
