import assert from "node:assert/strict";
import { test } from "node:test";
import { runBrowserChecks } from "../tools/checks/browser-suite.mjs";
import { compareFrame, renderTimes } from "../tools/checks/render.mjs";
import { sampleFrame } from "../src/paintings/p04.mjs";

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
  // Geometry and layer checks share a visit, as do palette and blank.
  assert.equal(requested.filter(seed => seed === seeds[2]).length, 5);
});

test("scheduled render checks include flight, boat, walking and gusts", () => {
  const times = renderTimes(42);
  assert.ok(new Set(times).size >= 6);
  const { events } = sampleFrame(42, 0);
  for (const kind of ["flock", "boat", "walk", "gust"]) {
    assert.ok(events.some(event => event.kind === kind && times.some(t => t >= event.t0 && t < event.t1)));
  }
});

test("draw log detects missing, duplicate, reordered and distorted layers and pixel-only changes", () => {
  const core = { x: 30, y: 76, width: 200, height: 480 };
  const frame = { t: 135, layers: [
    { id: "wing", draw: "goose-wing", z: 30, element: { x: 0.2, y: 0.6, worldDeg: 90, width: 0.01, height: 0.01 } },
    { id: "wake", draw: "wake", z: 60, element: { strokeWidth: 0.002,
      left: [{ x: 0.4, y: 2 }, { x: 0.35, y: 1.98 }], right: [{ x: 0.4, y: 2 }, { x: 0.35, y: 2.02 }] } },
    { id: "boat", draw: "boat", z: 61, element: { x: 0.45, y: 2, angleDeg: 0, hullWidth: 0.12, hullHeight: 0.02 } },
    { id: "needles", draw: "pine-needles", z: 100, element: { x: 0.3, y: 1.4, width: 0.06, height: 0.06 } },
  ] };
  const baseline = { core, log: [
    { id: "wing", draw: "goose-wing", a: 0, b: 2, c: -2, d: 0, e: 70, f: 196 },
    { id: "wake", draw: "wake", a: 200, b: 0, c: 0, d: 200, e: 30, f: 76 },
    { id: "boat", draw: "boat", a: 24, b: 0, c: 0, d: 4, e: 120, f: 476 },
    { id: "needles", draw: "pine-needles", a: 12, b: 0, c: 0, d: 12, e: 90, f: 356 },
  ], observations: [
    { draws: 1 },
    { draws: 2, strokeWidth: 0.002, points: [[0.4,2], [0.35,1.98], [0.4,2], [0.35,2.02]] },
    { draws: 2, center: { x: 0.45, y: 1.99, widthPx: 24 } },
    { draws: 5 },
  ] };
  assert.deepEqual(compareFrame(frame, baseline).failures, []);
  const mutations = [
    ({ log }) => log.shift(),
    ({ log }) => log.push(log[0]),
    ({ log }) => log.reverse(),
    ({ log }) => { log[0].a = 0.02; },
    ({ log }) => { log[2].a *= 2.5; },
    ({ log }) => { log[3].e += 0.5; },
    ({ observations }) => { observations[1].points[0][0] += 0.003; },
    ({ observations }) => { observations[2].center.x = 0.55; },
    ({ observations }) => { observations[2].center.widthPx = 60; },
    ({ observations }) => { observations[3].draws = 0; },
  ];
  for (const mutate of mutations) {
    const changed = structuredClone(baseline);
    mutate(changed);
    assert.ok(compareFrame(frame, changed).failures.length > 0, String(mutate));
  }
});
