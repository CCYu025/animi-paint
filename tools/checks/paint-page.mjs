import { procGeometry } from "../../src/render/geometry.mjs";
import { alphaBounds, expectedBounds, expectedMatrix, scaled } from "./paint-geometry.mjs";
import { measureFixtureMarkers, measureLayers, measureParts } from "./paint-pixels.mjs";
import { compareFrame, observeFrame, pathPoints } from "./render-observe.mjs";

async function bitmapOutline(path) {
  const response = await fetch(new URL("../../assets/" + path, import.meta.url));
  if (!response.ok) throw new Error(path + " · HTTP " + response.status);
  const bitmap = await createImageBitmap(await response.blob());
  try {
    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
    ctx.drawImage(bitmap, 0, 0);
    const alpha = alphaBounds(ctx.getImageData(0, 0, bitmap.width, bitmap.height));
    if (!alpha) return [];
    const { left, top, right, bottom } = alpha;
    return [{ points: [[left, top], [left, bottom], [right, top], [right, bottom]], radius: 0 }];
  } finally {
    bitmap.close();
  }
}

export async function prepare(entries, fixtures) {
  const assets = new Map();
  const outlines = new Map();
  for (const asset of entries) {
    assets.set(asset.layer, asset);
    if (!outlines.has(asset.path)) outlines.set(asset.path, await bitmapOutline(asset.path));
  }

  function target(core, layer, part) {
    const { element } = layer;
    const asset = assets.get(layer.id) ?? assets.get(layer.draw);
    const geometry = asset ? null : part?.drawing.geometry ?? procGeometry[layer.draw];
    const matrix = expectedMatrix(core, layer, asset);
    const shapeScale = geometry?.shapeScale?.(element) ?? [];
    const shapes = asset ? outlines.get(asset.path) : geometry?.shapes(element) ?? [];
    const points = asset ? null : pathPoints(element);
    const bounds = expectedBounds(scaled(matrix, ...shapeScale), shapes);
    let markerTargets;
    if (fixtures && asset) {
      const toPixels = (x, y) => [core.x + core.width * x, core.y + core.width * y];
      markerTargets = asset.kind === "bone"
        ? [toPixels(element.x, element.y), toPixels(element.tipX, element.tipY)]
        : [toPixels(...asset.at)];
    }
    return {
      layer, asset, bounds, points, markerTargets,
      paint: part?.paint ?? (() => {}),
      opacity: geometry?.opacity?.(element) ?? element.alpha,
      expectedCall(index) {
        const trace = asset ? null : geometry?.trace?.(element, index);
        return { matrix: scaled(matrix, trace?.xScale, trace?.yScale), alpha: trace?.alpha ?? element.alpha };
      },
    };
  }

  return function inspect({ t, layers }) {
    const api = window.__animi;
    const ctx = document.querySelector("#frame").getContext("2d");
    api.seek(t);
    const { core, paperRGB } = api.probe();
    const drawn = new Map(api.inspectParts().map(part => [part.layer.id, part]));
    const targets = layers.map(layer => target(core, layer, drawn.get(layer.id)));
    const bindings = targets.filter(({ asset }) => asset).map(({ layer, asset }) => [layer.id, asset.path]);
    const render = compareFrame(targets, { ...observeFrame(api, ctx, core, t, targets), core, time: t });

    let start = performance.now();
    const part = { ...measureParts(core, targets), markers: 0 };
    if (fixtures) measureFixtureMarkers(api, ctx, t, core, targets, part);
    const partMs = performance.now() - start;
    start = performance.now();
    const layer = measureLayers(api, ctx, t, core, targets, paperRGB);
    return { bindings, render, part, layer, partMs, layerMs: performance.now() - start };
  };
}
