import assert from "node:assert/strict";
import { test } from "node:test";
import { sampleFrame } from "../src/paintings/p04.mjs";
import { verifyRender } from "../tools/checks/render.mjs";
import { verifyWings } from "../tools/checks/wings.mjs";
import { verifyMotion } from "../tools/checks/motion.mjs";
import { verifyWindAndSway } from "../tools/checks/wind-sway.mjs";
import { combineSeeds } from "../tools/checks/seeds.mjs";
import { flicker } from "../tools/checks/flicker.mjs";

test("isolated bounds reject a drawing-only reflection in each element class", async () => {
  for (const mirror of [null, "boat", "flock-", "literatus/", "ripple-"]) {
    const visit = (_, inspect) => inspect({
      evaluate: (_, { frames }) => frames.flatMap(frame => frame.targets.map(({ id, x, y }) =>
        ({ x: mirror && id.startsWith(mirror) ? 1 - x : x, y }))),
    });
    const [check] = await verifyRender(visit, 42);
    assert.equal(check.pass, mirror === null);
    if (mirror) assert.ok(check.detail.failures.some(row => row.element.startsWith(mirror)));
  }
});

test("a failure on any single seed survives aggregation", () => {
  for (const bad of [1, 42, 123456]) {
    const runs = [1, 42, 123456].map(seed => [{
      id: "V-WIND", threshold: 0.95, pass: seed !== bad, value: seed === bad ? 0.94 : 1,
      detail: { samples: 100, seed },
    }]);
    const [result] = combineSeeds(runs);
    assert.equal(result.pass, false);
    assert.equal(result.value, 0.94);
    assert.equal(result.detail.results.find(row => !row.pass).seed, bad);
  }
});

function shortScan() {
  const frames = Array.from({ length: 631 }, (_, i) => {
    const t = (i - 80) / 10;
    return sampleFrame(42, t);
  });
  return { seed: 42, frames, cycles: [frames[80].cycle] };
}

test("drifting too fast fails motion even in the correct direction", () => {
  for (const key of ["clouds", "ripples"]) {
    const scan = shortScan();
    assert.ok(verifyMotion(scan)[0].pass);
    for (const frame of scan.frames) {
      for (const item of frame[key]) item.x -= frame.t * 0.011;
    }
    const [motion] = verifyMotion(scan);
    assert.equal(motion.pass, false);
    assert.ok(motion.detail.drift[key].max > 0.01);
  }
});

test("wind rates are independent and a reversed or over-rotated sash fails", () => {
  for (const key of ["clouds", "ripples", "tips"]) {
    const scan = shortScan();
    const [wind, sway] = verifyWindAndSway(scan);
    assert.ok(wind.pass && sway.pass);
    assert.ok(wind.detail.sashSamples && sway.detail.sashSamples);
    for (const frame of scan.frames) {
      if (key === "tips") {
        const sash = frame.branchTips.find(tip => tip.species === "willow");
        sash.tipX = sash.restTipX + 0.002;
        sash.worldDeg = sash.restWorldDeg + 11;
      } else {
        for (const item of frame[key]) item.x = 1 - item.x;
      }
    }
    const [mutated, rotated] = verifyWindAndSway(scan);
    assert.equal(mutated.pass, false);
    assert.ok(mutated.detail.groups[key].rate < 0.95);
    assert.equal(rotated.pass, key !== "tips");
    if (key === "tips") {
      const groups = Object.values(mutated.detail.groups);
      const matches = groups.reduce((sum, group) => sum + group.matches, 0);
      assert.ok(matches / mutated.detail.samples > 0.95);
    }
  }
});

test("angle estimates accept glides and reject slow, fast and completely stationary wings", () => {
  for (const hz of [0, 0.5, 0.6, 0.95, 1.2, 1.3, 2]) {
    const frames = Array.from({ length: 401 }, (_, index) => {
      const t = index / 10;
      const angle = t >= 15 && t < 19 ? 0 : 25 * Math.sin(2 * Math.PI * hz * t);
      return { t, wings: [{ id: "bird", innerWingDeg: angle, outerWingDeg: angle + 10 }] };
    });
    assert.equal(verifyWings({ seed: 1, frames }).pass, hz >= 0.6 && hz <= 1.2);
  }
});

test("flicker detects an isolated flashing cell during walking or boating", async () => {
  const events = sampleFrame(1, 0).events;
  for (const kind of ["walk", "boat"]) {
    const event = events.find(item => item.kind === kind);
    const visit = (_, inspect) => inspect({
      evaluate(_, options) {
        if (!options) return events;
        const { start, hz, size } = options;
        const active = Math.abs(start + 5 - (event.t0 + event.t1)/2) < 0.01;
        return Array.from({ length: size }, (_, i) => {
          const row = Array(65).fill(0.8);
          if (active) row[17] += 0.01 * Math.sin(2 * Math.PI * 5 * i/hz);
          return row;
        });
      },
    });
    const [result] = await flicker(visit, 1);
    assert.equal(result.pass, false);
    assert.equal(result.detail.worst.kind, kind);
    assert.equal(result.detail.worst.element, "cell-17");
    assert.equal(result.detail.samples, 1880);
  }
});
