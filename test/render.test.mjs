import assert from "node:assert/strict";
import { test } from "node:test";
import { runBrowserChecks } from "../tools/checks/browser-suite.mjs";
import { renderTimes, verifyRender } from "../tools/checks/render.mjs";
import { compareFrame } from "../tools/checks/render-observe.mjs";
import { expectedBounds, expectedMatrix } from "../tools/checks/paint-geometry.mjs";
import { belowRasterPrecision, measureLayers, measureParts, paperOverPaper, partErrors, partScale } from "../tools/checks/paint-pixels.mjs";
import { procGeometry } from "../src/render/geometry.mjs";
import { requiredLayers, sampleFrame } from "../src/paintings/p04.mjs";

test("the same third seed reaches every pixel check and its failure survives aggregation", async () => {
  const seeds = [1, 42, 123456];
  const requested = [];
  const checks = await runBrowserChecks(query => {
    const seed = Number(new URLSearchParams(query).get("seed"));
    requested.push(seed);
    throw new Error("injected failure for " + seed);
  }, seeds);
  for (const check of checks) {
    if (["V-FPS", "V-FRAME", "V-NET"].includes(check.id)) continue;
    assert.deepEqual(check.detail.seeds, seeds);
    assert.equal(check.detail.results[2].error, "injected failure for 123456");
  }
  // Palette and blank share one browser visit.
  assert.equal(requested.filter(seed => seed === seeds[2]).length, 4);
});

test("04 permanent subjects stay opaque enough and anchored inside the painting", () => {
  assert.ok(requiredLayers.includes("seal"));
  const washes = new Map([["far-ridge", 0.14], ["near-ridge", 0.19], ["water", 0.11]]);
  // Replay random seeds from previous verification runs.
  for (const seed of [1, 42, 1373175587, 2499774865, 3477531967, 2627316234]) {
    for (const t of [0, ...renderTimes(seed), 360]) {
      const layers = new Map(sampleFrame(seed, t).layers.map(layer => [layer.id, layer.element]));
      for (const id of requiredLayers) {
        const element = layers.get(id);
        const label = `seed ${seed}, t ${t}, ${id}`;
        assert.ok(element, label);
        assert.ok(element.alpha >= (washes.get(id) ?? 0.5), `${label}, alpha ${element.alpha}`);
        assert.ok(element.x >= 0 && element.x <= 1, `${label}, x ${element.x}`);
        assert.ok(element.y >= 0 && element.y <= 2.4, `${label}, y ${element.y}`);
      }
    }
  }
});

test("only optional layers can disappear below raster precision", async () => {
  function blank(width = 1, height = 1) {
    return {
      canvas: { width, height }, clearRect() {}, drawImage() {},
      getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
    };
  }
  const targets = ["ripple-7-0", "seal"].map(id => ({
    layer: { id }, bounds: { left: 2, top: 2, right: 6, bottom: 6 }, opacity: 0.015, paint() {},
  }));
  const core = { x: 0, y: 0, width: 8, height: 8 };
  const results = measureLayers({ seek() {} }, blank(8, 8), 0, core, targets, [], blank);
  assert.equal(results[0].exemption, "below raster precision");
  assert.equal(results[1].exemption, undefined);
  assert.equal(belowRasterPrecision("ripple-7-0", 0.02001, 0), false);
  assert.equal(belowRasterPrecision("ripple-7-0", 0.015, 1 / 255), false);

  const others = requiredLayers.filter(id => id !== "seal").map(element => ({ element, total: 1, outside: 0 }));
  const visit = (_, inspect) => inspect({
    evaluate: () => ({
      layer: [...others, ...results], bindings: [], partMs: 0, layerMs: 0,
      render: { samples: 1, failures: [] },
      part: { samples: 1, enlarged: 0, markers: 0, failures: [], exemptions: [] },
    }),
  });
  const check = (await verifyRender(visit, 42)).find(check => check.id === "V-LAYER");
  assert.equal(check.pass, false);
  assert.deepEqual(check.detail.production.failures.map(f => f.element), ["seal"]);
});

test("sampled fading ripples qualify for the zero-alpha raster exemption across 2000 seeds", context => {
  let cases = 0;
  for (let i = 0; i <= 2000; i++) {
    const seed = i === 0 ? 1739966916 : i;
    const maxima = new Map();
    for (const t of renderTimes(seed)) {
      for (const { id, alpha } of sampleFrame(seed, t).ripples) {
        maxima.set(id, Math.max(maxima.get(id) ?? 0, alpha));
      }
    }
    if (seed === 1739966916) assert.ok(Math.abs(maxima.get("ripple-7-0") - 0.0122150574) < 1e-8);
    for (const [id, alpha] of maxima) {
      if (alpha > 0.01 && alpha <= 0.02 && !requiredLayers.includes(id)) {
        assert.ok(belowRasterPrecision(id, alpha, 0), `seed ${seed}, ${id}, alpha ${alpha}`);
        cases++;
      }
    }
  }
  assert.ok(cases > 0);
  context.diagnostic(`${cases} fading ripples across 2001 seeds`);
});

test("scheduled render checks include flight, boat, walking and gusts", () => {
  const times = renderTimes(42);
  assert.ok(new Set(times).size >= 6);
  const { events } = sampleFrame(42, 0);
  for (const kind of ["flock", "boat", "walk", "gust"]) {
    assert.ok(events.some(event => event.kind === kind && times.some(t => t >= event.t0 && t < event.t1)));
  }
});

test("render compares every Canvas call including nested transforms and fading alpha", () => {
  const core = { x: 30, y: 76, width: 200, height: 480 };
  const layer = { id: "wing", draw: "goose-wing",
    element: { x: 0.2, y: 0.6, worldDeg: 90, width: 0.01, height: 0.01, alpha: 0.7 } };
  const matrix = expectedMatrix(core, layer);
  const calls = [
    { ...matrix, method: "fill", alpha: 0.7 },
    { ...matrix, method: "stroke", alpha: 0.004 },
  ];
  const targets = [{
    layer, expectedCall: index => ({ matrix, alpha: [0.7, 0.004][index] }),
  }];
  const baseline = { core, time: 135, outside: 0, observations: [{ calls }],
    log: calls.map(call => ({ id: layer.id, draw: layer.draw, ...call })) };
  assert.deepEqual(compareFrame(targets, baseline).failures, []);
  const mutations = [
    ({ log }) => log.shift(),
    ({ log }) => log.push(log[0]),
    ({ log }) => log.reverse(),
    ({ log, observations }) => { log[1].e += 1; observations[0].calls[1].e += 1; },
    ({ log, observations }) => { log[1].b *= 3; observations[0].calls[1].b *= 3; },
    ({ log, observations }) => { log[0].alpha = 0; observations[0].calls[0].alpha = 0; },
    ({ log, observations }) => { log[1].alpha = 0.7; observations[0].calls[1].alpha = 0.7; },
    ({ observations }) => { observations[0].calls = []; },
  ];
  for (const mutate of mutations) {
    const changed = structuredClone(baseline);
    mutate(changed);
    assert.ok(compareFrame(targets, changed).failures.length > 0, String(mutate));
  }
});

test("antialiased wing extents tolerate subpixel coverage on the 8x measurement grid", () => {
  const expected = { left: 0.990936342, top: 196.584487866, right: 1.515779990, bottom: 198.089486387 };
  const actual = { left: 7, top: 1572, right: 13, bottom: 1585 };
  const scale = partScale({ width: 222 }, { draw: "goose-wing" }, expected);
  assert.equal(scale, 8);
  assert.equal(partErrors(expected, actual, { left: 0, top: 0 }, scale).sizeFailed, false);
});

test("seed 2499774865 wing uses unrounded spans and independently rejects a tripled axis", () => {
  const bounds = { left: 70.77393035403644, right: 72.24658897926594,
    top: 231.74548000752299, bottom: 232.2564187381897 };
  const actual = { left: 6, right: 18, top: 6, bottom: 10 };
  const region = { left: 70, top: 231 };
  const errors = partErrors(bounds, actual, region, 8);
  assert.equal(errors.sizeFailed, false);
  assert.ok(errors.sizeError < 0.022);
  assert.ok(errors.axes[1].errorPx < 0.011);
  for (const triple of [{ left: -6, right: 30 }, { top: 2, bottom: 14 }]) {
    assert.equal(partErrors(bounds, { ...actual, ...triple }, region, 8).sizeFailed, true);
  }
});

test("paper-over-paper requires a cloud over paper and cannot exempt a missing isolated cloud", () => {
  const frame = sampleFrame(2499774865, 194.33662527240813);
  const layer = frame.layers.find(layer => layer.id === "cloud-back-1");
  const paper = [...frame.paperRGB, 255];
  assert.ok(paperOverPaper(layer, [...paper, 248, 240, 221, 255], frame.paperRGB));
  assert.equal(paperOverPaper(layer, [...paper, 43, 38, 32, 255], frame.paperRGB), false);
  assert.equal(paperOverPaper({ draw: "ripple" }, paper, frame.paperRGB), false);
  const core = { x: 0, y: 0, width: 222 };
  const bounds = expectedBounds(expectedMatrix(core, layer), procGeometry.cloud.shapes(layer.element));
  const blank = {
    canvas: {},
    getImageData(x, y, width, height) {
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
  };
  const missing = { layer, bounds, opacity: layer.element.alpha, paint() {} };
  const result = measureParts(core, [missing], blank);
  assert.equal(result.exemptions.length, 0);
  assert.equal(result.failures[0].reason, "no nontransparent pixels");
});

test("fading hairlines still get measured when their curved path spans eight pixels", () => {
  const core = { width: 222, x: 0, y: 0 };
  for (const [seed, t, id] of [[1, 116.76806045416743, "ripple-3-0"], [1373175587, 136.4244897630997, "ripple-1-0"]]) {
    const layer = sampleFrame(seed, t).layers.find(layer => layer.id === id);
    const bounds = expectedBounds(expectedMatrix(core, layer), procGeometry.ripple.shapes(layer.element));
    assert.ok(layer.element.alpha > 0.01);
    assert.ok(bounds.bottom - bounds.top > 8);
    assert.equal(partScale(core, layer, bounds), 8);
  }
});

test("isolated pixels detect a triple-size body, transparent branches and an empty fill", () => {
  const core = { x: 0, y: 0, width: 222 };
  const ctx = {
    canvas: {},
    clearRect() { this.data.fill(0); },
    getImageData() { return { ...this.canvas, data: this.data }; },
  };
  function target(id, radius, alpha) {
    return {
      layer: { id, draw: "goose-body" }, opacity: 0.6,
      bounds: { left: -2, right: 2, top: -0.78, bottom: 0.78 },
      paint(ctx, local) {
        const { width, height } = ctx.canvas;
        ctx.data = new Uint8ClampedArray(4 * width * height);
        const rx = radius * local.width / core.width;
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            if (Math.hypot(x + 0.5 - local.x, (y + 0.5 - local.y) / 0.39) < rx) {
              ctx.data[4 * (y * width + x) + 3] = alpha;
            }
          }
        }
      },
    };
  }
  const targets = [target("normal", 2, 153), target("triple", 6, 153),
    target("branch1", 2, 0), target("branch2", 2, 0), target("empty", 0, 153)];
  const result = measureParts(core, targets, ctx);
  assert.deepEqual(result.failures.map(f => f.element), ["triple", "branch1", "branch2", "empty"]);
  assert.ok(result.failures[0].value.sizeError > 0.25);
  assert.ok(result.failures.slice(1).every(f => f.reason === "no nontransparent pixels"));
});
