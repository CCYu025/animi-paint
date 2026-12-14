import { alphaBounds } from "./paint-geometry.mjs";
import { requiredLayers } from "../../src/paintings/p04.mjs";

export const partLimits = { size: 0.25, sizePx: 0.5, centerPx: 2, centerRatio: 0.05, markerPx: 2 };
export const layerLimits = { outside: 0.01, visibleAlpha: 0.01, paperLuma: 0.02 };
const widthOf = bounds => bounds.right - bounds.left;
const heightOf = bounds => bounds.bottom - bounds.top;

function surface(width = 1, height = 1) {
  return new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
}

function reset(ctx, width, height) {
  if (ctx.canvas.width !== width || ctx.canvas.height !== height) {
    ctx.canvas.width = width;
    ctx.canvas.height = height;
  } else {
    ctx.clearRect(0, 0, width, height);
  }
}

function rect(left, top, right, bottom) {
  return { left, top, right, bottom };
}

function integerBounds(bounds, padX, padY) {
  return rect(Math.floor(bounds.left - padX), Math.floor(bounds.top - padY),
    Math.ceil(bounds.right + padX), Math.ceil(bounds.bottom + padY));
}

function intersect(a, b) {
  const result = rect(Math.max(a.left, b.left), Math.max(a.top, b.top),
    Math.min(a.right, b.right), Math.min(a.bottom, b.bottom));
  return widthOf(result) > 0 && heightOf(result) > 0 ? result : null;
}

function read(ctx, bounds) {
  return ctx.getImageData(bounds.left, bounds.top, widthOf(bounds), heightOf(bounds));
}

function localCore(core, bounds, scale = 1) {
  return { x: (core.x - bounds.left) * scale, y: (core.y - bounds.top) * scale, width: core.width * scale };
}

function markerCenters({ data, width, height }) {
  const colors = [{ x: 0, y: 0, weight: 0 }, { x: 0, y: 0, weight: 0 }];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x);
      const red = data[i], green = data[i + 1], blue = data[i + 2];
      const color = red > green + 85 && red > blue + 85 ? colors[0] :
        green > red + 85 && green > blue + 85 ? colors[1] : null;
      if (!color) continue;
      const weight = data[i + 3];
      color.x += (x + 0.5) * weight;
      color.y += (y + 0.5) * weight;
      color.weight += weight;
    }
  }
  return colors.map(({ x, y, weight }) => weight ? [x / weight, y / weight] : null);
}

export function partScale(core, layer, bounds, asset) {
  // A steep quadratic can span many rows even when its stroke is a hairline.
  const stroke = !asset && layer.draw === "ripple" ? layer.element.strokeWidth * core.width : Infinity;
  return Math.min(widthOf(bounds), heightOf(bounds), stroke) < 8 ? 8 : 1;
}

export function partErrors(bounds, actual, region, scale) {
  // Compare in display pixels. A barely covered edge can disappear when
  // rasterized, so rounding both expected edges outwards biases tiny spans.
  const axes = [widthOf, heightOf].map(extent => {
    const expected = extent(bounds);
    const errorPx = Math.abs(extent(actual) / scale - expected);
    return { expected, errorPx, allowedPx: Math.max(partLimits.sizePx, expected * partLimits.size) };
  });
  const sizeError = Math.max(...axes.map(axis => axis.errorPx / axis.expected));
  const sizeFailed = axes.some(axis => axis.errorPx > axis.allowedPx);
  const x = region.left + (actual.left + actual.right) / (2 * scale);
  const y = region.top + (actual.top + actual.bottom) / (2 * scale);
  const centerError = Math.hypot(x - (bounds.left + bounds.right) / 2, y - (bounds.top + bounds.bottom) / 2);
  return { sizeError, sizeFailed, axes, centerError };
}

export function measureParts(core, targets, ctx = surface()) {
  const failures = [];
  const exemptions = [];
  let samples = 0, enlarged = 0;
  for (const { layer, bounds, paint, opacity, asset } of targets) {
    const fail = (reason, value) => failures.push({ element: layer.id, reason, value });
    if (!(opacity > layerLimits.visibleAlpha)) {
      exemptions.push({ element: layer.id, reason: "frameState opacity", value: opacity });
      continue;
    }
    samples++;
    if (!bounds) {
      fail("empty expected alpha bounds");
      continue;
    }
    const w = widthOf(bounds), h = heightOf(bounds);
    const scale = partScale(core, layer, bounds, asset);
    if (scale === 8) enlarged++;
    const region = integerBounds(bounds, Math.max(3, w / 2), Math.max(3, h / 2));
    const sw = widthOf(region) * scale, sh = heightOf(region) * scale;
    reset(ctx, sw, sh);
    paint(ctx, localCore(core, region, scale));
    const image = ctx.getImageData(0, 0, sw, sh);
    const actual = alphaBounds(image);
    if (!actual) {
      fail("no nontransparent pixels", { opacity, scale, bounds });
      continue;
    }
    const errors = partErrors(bounds, actual, region, scale);
    if (errors.sizeFailed || errors.centerError > partLimits.centerPx + partLimits.centerRatio * Math.max(w, h)) {
      fail("part bounds", { ...errors, scale, expected: bounds,
        actual: rect(region.left + actual.left / scale, region.top + actual.top / scale,
          region.left + actual.right / scale, region.top + actual.bottom / scale) });
    }
  }
  return { samples, enlarged, failures, exemptions };
}

export function measureFixtureMarkers(api, ctx, t, core, targets, part) {
  const whole = rect(core.x, core.y, core.x + core.width, core.y + core.height);
  const ids = targets.map(({ layer }) => layer.id);
  for (const { layer, bounds, markerTargets } of targets) {
    if (!markerTargets) continue;
    const region = bounds && intersect(integerBounds(bounds, 1, 1), whole);
    api.seek(t, { hide: ids.filter(id => id !== layer.id) });
    const centers = region ? markerCenters(read(ctx, region)) : [];
    for (const [i, expected] of markerTargets.entries()) {
      const center = centers[i];
      const actual = center ? [region.left + center[0], region.top + center[1]] : null;
      const error = actual && Math.hypot(actual[0] - expected[0], actual[1] - expected[1]);
      part.markers++;
      if (error === null || error > partLimits.markerPx) {
        part.failures.push({ element: layer.id, reason: "marker position",
          value: { point: i ? "tip" : "anchor", expected, actual, error } });
      }
    }
  }
  api.seek(t);
}

const words = ({ data }) => new Uint32Array(data.buffer, data.byteOffset, data.byteLength / 4);

function difference(base, altered, region, core, expected) {
  const stride = widthOf(region);
  let total = 0, outside = 0;
  for (let y = region.top, i = 0; y < region.bottom; y++) {
    let j = (y - core.top) * widthOf(core) + region.left - core.left;
    for (let col = 0; col < stride; col++, i++, j++) {
      if (base[j] === altered[i]) continue;
      total++;
      const x = region.left + col;
      if (!expected || x < expected.left || x >= expected.right || y < expected.top || y >= expected.bottom) outside++;
    }
  }
  return { total, outside };
}

function subsample(ctx, canvas, core) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, core.left, core.top, widthOf(core), heightOf(core), 0, 0, width, height);
  return words(ctx.getImageData(0, 0, width, height));
}

function suspectOutside(base, altered, expected, whole, scan) {
  for (let y = 0, i = 0; y < scan.height; y++) {
    const py = whole.top + (y + 0.5) * heightOf(whole) / scan.height;
    for (let x = 0; x < scan.width; x++, i++) {
      if (base[i] === altered[i]) continue;
      const px = whole.left + (x + 0.5) * widthOf(whole) / scan.width;
      if (!expected || px < expected.left || px >= expected.right || py < expected.top || py >= expected.bottom) return true;
    }
  }
  return false;
}

function survivesForeground(ctx, targets, index, core, region) {
  const w = widthOf(region), h = heightOf(region);
  reset(ctx, w, h);
  const local = localCore(core, region);
  const target = targets[index];
  target.paint(ctx, local);
  const isolated = ctx.getImageData(0, 0, w, h).data;
  ctx.clearRect(0, 0, w, h);
  for (let i = index + 1; i < targets.length; i++) {
    const front = targets[i];
    if (front.bounds && intersect(integerBounds(front.bounds, 1, 1), region)) front.paint(ctx, local);
  }
  const foreground = ctx.getImageData(0, 0, w, h).data;
  let isolatedMax = 0, visibleMax = 0;
  for (let i = 3; i < isolated.length; i += 4) {
    isolatedMax = Math.max(isolatedMax, isolated[i] / 255);
    visibleMax = Math.max(visibleMax, isolated[i] / 255 * (1 - foreground[i] / 255));
  }
  return { isolatedMax, visibleMax };
}

// A complex clip can change how Canvas batches other draws in the frame.
// Repeat a suspect comparison with identical prefix and suffix boundaries.
// As in observeFrame, depth two is the outer save of each visible layer.
function pairedDifference(api, ctx, t, index, id, whole, expected) {
  const save = ctx.save, restore = ctx.restore;
  const flush = () => ctx.getImageData(whole.left, whole.top, 1, 1);
  function capture(hidden) {
    let depth = 0, ordinal = -1;
    ctx.save = function () {
      if (++depth === 2 && ++ordinal === index) flush();
      return save.call(this);
    };
    ctx.restore = function () {
      restore.call(this);
      if (depth-- === 2 && ordinal === index && !hidden) flush();
    };
    api.seek(t, { hide: hidden ? [id] : [] });
    return words(read(ctx, whole));
  }
  try {
    return difference(capture(false), capture(true), whole, whole, expected);
  } finally {
    delete ctx.save;
    delete ctx.restore;
  }
}

export function paperOverPaper(layer, data, paperRGB) {
  if (layer.draw !== "cloud" || !data.length) return false;
  const [r, g, b] = paperRGB;
  for (let i = 0; i < data.length; i += 4) {
    const delta = 0.2126 * (data[i] - r) + 0.7152 * (data[i+1] - g) + 0.0722 * (data[i+2] - b);
    if (data[i+3] !== 255 || Math.abs(delta) >= layerLimits.paperLuma * 255) return false;
  }
  return true;
}

export function belowRasterPrecision(id, opacity, isolatedMax) {
  return isolatedMax === 0 && opacity <= 0.02 && !requiredLayers.includes(id);
}

export function measureLayers(api, ctx, t, core, targets, paperRGB, makeSurface = surface) {
  const whole = rect(core.x, core.y, core.x + core.width, core.y + core.height);
  const base = words(read(ctx, whole));
  const sample = makeSurface(Math.ceil(core.width / 4), Math.ceil(core.height / 4));
  const baseSample = subsample(sample, ctx.canvas, whole);
  const isolation = makeSurface();
  const results = [];
  for (const [i, { layer, bounds, opacity }] of targets.entries()) {
    // Include one pixel of filtering/antialiasing at the predicted outline.
    const expected = bounds && integerBounds(bounds, 1, 1);
    const nearby = expected && intersect(integerBounds(expected, 3, 3), whole);
    api.seek(t, { hide: [layer.id] });
    let change = nearby ? difference(base, words(read(ctx, nearby)), nearby, whole, expected) : { total: 0, outside: 0 };
    const coversCore = expected && expected.left <= whole.left && expected.top <= whole.top &&
      expected.right >= whole.right && expected.bottom >= whole.bottom;
    if (!coversCore && suspectOutside(baseSample, subsample(sample, ctx.canvas, whole), expected, whole, sample.canvas)) {
      change = difference(base, words(read(ctx, whole)), whole, whole, expected);
    }
    const result = { element: layer.id, ...change };
    if (change.outside > change.total * layerLimits.outside) {
      result.initial = change;
      change = pairedDifference(api, ctx, t, i, layer.id, whole, expected);
      Object.assign(result, change);
    }
    results.push(result);
    // Even a nearly transparent required subject can change a few RGB bytes.
    if (change.total && !requiredLayers.includes(layer.id)) continue;
    if (!(opacity > layerLimits.visibleAlpha)) {
      result.exemption = "frameState opacity";
      result.opacity = opacity;
    } else if (bounds && !intersect(bounds, whole)) {
      result.exemption = "outside core";
    } else if (!change.total && nearby) {
      if (layer.draw === "cloud") {
        const footprint = intersect(integerBounds(bounds, 0, 0), whole);
        if (footprint && paperOverPaper(layer, read(ctx, footprint).data, paperRGB)) {
          result.exemption = "paper-over-paper";
          continue;
        }
      }
      const { isolatedMax, visibleMax } = survivesForeground(isolation, targets, i, core, nearby);
      result.visibleAlpha = visibleMax;
      if (isolatedMax > layerLimits.visibleAlpha && visibleMax <= layerLimits.visibleAlpha) {
        result.exemption = "foreground occlusion";
      } else if (isolatedMax > 0 && isolatedMax <= layerLimits.visibleAlpha) {
        result.exemption = "low raster opacity in core";
      } else if (belowRasterPrecision(layer.id, opacity, isolatedMax)) {
        result.exemption = "below raster precision";
        result.opacity = opacity;
        result.isolatedMax = isolatedMax;
      } else if (isolatedMax === 0 && bounds) {
        const overlap = intersect(bounds, whole);
        if (overlap && Math.min(widthOf(overlap), heightOf(overlap)) <= 0.5) {
          result.exemption = "subpixel overlap at core edge";
        }
      }
    }
  }
  api.seek(t);
  return results;
}
