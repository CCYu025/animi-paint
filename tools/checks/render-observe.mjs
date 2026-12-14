export const renderLimits = { position: 0.002, angleDeg: 0.5, scale: 0.02, alpha: 0.01 };

const draws = ["fill", "stroke", "fillRect", "strokeRect", "drawImage"];
const pathCalls = ["moveTo", "lineTo", "quadraticCurveTo"];
const matrixKeys = ["a", "b", "c", "d", "e", "f"];

export function pathPoints(element) {
  if (element.fadeY !== undefined) {
    const { points, fadeY } = element;
    return [...points, [points.at(-1)[0], fadeY], [points[0][0], fadeY]];
  }
  if (element.points) return element.points;
  if (element.left) {
    return [element.left, element.right].flatMap(arm => arm.slice(1).flatMap((b, i) => {
      const a = arm[i];
      return [[a.x, a.y], [b.x, b.y]];
    }));
  }
  return null;
}

export function observeFrame(api, ctx, core, time, targets) {
  const observations = [];
  let depth = 0, current, outside = 0;
  const methods = ["save", "restore", ...pathCalls, ...draws];
  const originals = methods.map(method => [method, ctx[method], Object.hasOwn(ctx, method)]);
  for (const [method, original] of originals) {
    ctx[method] = function (...args) {
      if (method === "save") {
        if (++depth === 2) {
          current = { calls: [], points: targets[observations.length]?.points ? [] : null };
          observations.push(current);
        }
      } else if (method === "restore") {
        if (depth-- === 2) current = null;
      } else if (pathCalls.includes(method)) {
        if (current?.points) {
          const m = ctx.getTransform();
          for (let i = 0; i < args.length; i += 2) {
            const point = m.transformPoint({ x: args[i], y: args[i+1] });
            current.points.push([(point.x - core.x) / core.width, (point.y - core.y) / core.width]);
          }
        }
      } else if (current) {
        const { a, b, c, d, e, f } = ctx.getTransform();
        const call = { method, a, b, c, d, e, f, alpha: ctx.globalAlpha };
        if (method === "stroke") current.strokeWidth ??= ctx.lineWidth;
        if (method === "drawImage") {
          const [source, ...destination] = args;
          call.image = { bitmap: source instanceof ImageBitmap, dimensions: [source.width, source.height],
            destination, smooth: ctx.imageSmoothingEnabled && ctx.imageSmoothingQuality === "high" };
        }
        current.calls.push(call);
      } else {
        outside++;
      }
      return original.apply(this, args);
    };
  }
  try {
    api.seek(time);
    return { observations, log: api.drawLog(), outside };
  } finally {
    for (const [method, original, own] of originals) {
      if (own) ctx[method] = original;
      else delete ctx[method];
    }
  }
}

function angleError(actual, expected) {
  const delta = Math.atan2(actual[1], actual[0]) - Math.atan2(expected[1], expected[0]);
  return Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) * 180 / Math.PI;
}

function transformError(actual, expected, core) {
  const ax = [actual.a, actual.b], ay = [actual.c, actual.d];
  const ex = [expected.a, expected.b], ey = [expected.c, expected.d];
  return {
    position: Math.hypot(actual.e - expected.e, actual.f - expected.f) / core.width,
    angleDeg: Math.max(angleError(ax, ex), angleError(ay, ey)),
    scale: Math.max(Math.abs(Math.hypot(...ax) / Math.hypot(...ex) - 1),
      Math.abs(Math.hypot(...ay) / Math.hypot(...ey) - 1)),
  };
}

export function compareFrame(targets, { core, time, log, observations, outside }) {
  const failures = [];
  let samples = 0;
  let next = 0;
  if (outside) failures.push({ t: time, reason: "draw outside registered layer", value: outside });
  for (let i = 0; i < Math.max(targets.length, observations.length); i++) {
    const target = targets[i];
    const actual = observations[i];
    const fail = (reason, value) => failures.push({ t: time, element: target?.layer.id ?? i, reason, value });
    if (!target || !actual?.calls.length) {
      fail("layer order, count or missing canvas draw");
      continue;
    }
    const { layer, asset, points, expectedCall } = target;
    for (const [index, call] of actual.calls.entries()) {
      const row = log[next++];
      samples++;
      if (row?.id !== layer.id || row.draw !== layer.draw || row.method !== call.method ||
          row.alpha !== call.alpha || matrixKeys.some(key => row[key] !== call[key])) {
        fail("draw log differs from Canvas call", { index, method: call.method });
      }
      const { matrix, alpha } = expectedCall(index);
      for (const [key, error] of Object.entries(transformError(call, matrix, core))) {
        if (!(error <= renderLimits[key])) fail(key, { index, error });
      }
      // Dimming below the visible threshold is legal only when prescribed.
      if (!(Math.abs(call.alpha - alpha) <= renderLimits.alpha) || (alpha > 0.01 && call.alpha <= 0.01)) {
        fail("globalAlpha", { index, expected: alpha, actual: call.alpha });
      }
      if (asset) {
        const image = call.image;
        if (actual.calls.length !== 1 || !image?.bitmap || !image.smooth ||
            image.destination.length !== 2 || image.destination.some(value => value !== 0) ||
            image.dimensions.some((size, axis) => size !== asset.pixels[axis])) {
          fail("image drawing", image);
        }
      }
    }
    if (points) {
      const drawn = actual.points ?? [];
      if (drawn.length < points.length || (layer.draw !== "cliff" && drawn.length !== points.length)) {
        fail("path length", drawn.length);
      } else {
        const observed = drawn.slice(0, points.length);
        const distance = Math.max(...points.map(([x, y], j) => Math.hypot(observed[j][0] - x, observed[j][1] - y)));
        if (!(distance <= renderLimits.position)) fail("path position", distance);
        for (const axis of [0, 1]) {
          const span = list => Math.max(...list.map(point => point[axis])) - Math.min(...list.map(point => point[axis]));
          const expected = span(points);
          if (expected > 1e-6 && Math.abs(span(observed) / expected - 1) > renderLimits.scale) {
            fail("path scale", { axis, expected, actual: span(observed) });
          }
        }
      }
      if (!(Math.abs(actual.strokeWidth / layer.element.strokeWidth - 1) <= renderLimits.scale)) {
        fail("stroke width", actual.strokeWidth);
      }
    }
  }
  if (next !== log.length) failures.push({ t: time, reason: "draw log count", value: [next, log.length] });
  return { failures, samples };
}
