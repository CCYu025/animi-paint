import assert from "node:assert/strict";
import { test } from "node:test";
import { runBrowserChecks } from "../tools/checks/browser-suite.mjs";
import { renderTimes } from "../tools/checks/render.mjs";
import { compareFrame } from "../tools/checks/render-observe.mjs";
import { expectedMatrix } from "../tools/checks/paint-geometry.mjs";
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
  // Palette and blank share one browser visit.
  assert.equal(requested.filter(seed => seed === seeds[2]).length, 4);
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
