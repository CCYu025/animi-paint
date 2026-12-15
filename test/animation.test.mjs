import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { createFlock } from "../src/core/flock.mjs";
import { radians } from "../src/core/math.mjs";
import { cubicBezier, cycleIndexAt } from "../src/core/path.mjs";
import { pose, worldTransforms } from "../src/core/rig.mjs";
import { createSway, swayLimit } from "../src/core/sway.mjs";
import { createWind } from "../src/core/wind.mjs";
import { createDrawRegistry, drawCodes, sampleFrame, scheduleCycle } from "../src/paintings/p04.mjs";
import m1a from "./fixtures/p04-m1a.json" with { type: "json" };

function close(a, b, tolerance = 1e-9) {
  assert.ok(Math.abs(a - b) <= tolerance, `${a} differs from ${b} by more than ${tolerance}`);
}

test("wind is seeded, bounded, and stays in the breeze range between gusts", () => {
  const wind = createWind({ seed: 18, dir: -1 });
  const repeat = createWind({ seed: 18, dir: -1 });
  const other = createWind({ seed: 19, dir: -1 });
  assert.notDeepEqual(wind.gustsBetween(0, 600), other.gustsBetween(0, 600));
  const events = wind.gustsBetween(-60, 660);
  for (let t = 0; t <= 600; t += 0.25) {
    const x = (t % 5) / 5;
    const localTime = t - 4 * (1 - x);
    const a = wind(x, t);
    assert.deepEqual(a, repeat(x, t));
    assert.equal(a.dir, -1);
    assert.ok(a.strength >= 0 && a.strength <= 0.7);
    if (!events.some(({ t0, t1 }) => t0 < localTime && localTime < t1)) {
      assert.ok(a.strength >= 0.2 && a.strength <= 0.4);
    }
  }
});

test("gust intervals, rise, duration and travel time match the wind field", () => {
  for (const dir of [-1, 1]) {
    const wind = createWind({ seed: 109, dir });
    const gusts = wind.gustsBetween(0, 1200);
    assert.ok(gusts.length >= 13);
    const upwind = dir === 1 ? 0 : 1;
    for (const [index, event] of gusts.entries()) {
      if (index > 0) {
        const gap = event.t0 - gusts[index - 1].t0;
        assert.ok(gap >= 30 && gap <= 90);
      }
      assert.ok(event.rise >= 1.5);
      assert.ok(event.t1 - event.t0 >= 4 && event.t1 - event.t0 <= 8);
      for (const x of [0, 0.25, 0.70, 1]) {
        const delay = Math.abs(x - upwind) * 4;
        close(wind(x, event.t0 + event.rise + delay).strength, 0.7);
        assert.ok(wind(x, event.t0 + event.rise + delay - 0.25).strength < 0.7);
        assert.ok(wind(x, event.t0 + event.rise + delay + 0.25).strength < 0.7);
        assert.ok(wind(x, event.t0 + delay).strength <= 0.4);
        assert.ok(wind(x, event.t1 + delay).strength <= 0.4);
      }
    }
  }
});

const testRig = {
  id: "tree",
  parts: [
    { id: "trunk", parent: null, pivot: [0, 0], rest: -Math.PI / 2, length: 0.25, draw: "trunk" },
    { id: "branch", parent: "trunk", pivot: [0.25, 0], rest: 0.3, length: 0.12, draw: "branch" },
    { id: "tip", parent: "branch", pivot: [0.12, 0], rest: -0.2, length: 0.05, draw: "tip" },
  ],
};

test("rig reaches key angles and interpolates nonlinearly between them", () => {
  const action = {
    id: "nod", duration: 2, loop: true,
    keys: [{ t: 0, angles: { branch: 0.1 } }, { t: 1, angles: { branch: 0.7 } },
      { t: 2, angles: { branch: 0.1 } }],
  };
  close(pose(testRig, action, 0).branch, 0.1);
  close(pose(testRig, action, 1).branch, 0.7);
  close(pose(testRig, action, 3).branch, 0.7);
  close(pose(testRig, action, 0.6, 0.4).branch, 0.7);
  close(pose(testRig, action, 0.25).branch, 0.19375);
  assert.notEqual(pose(testRig, action, 0.25).branch, 0.25);
  close(pose(testRig, action, 0.25).tip, -0.2);
});

test("a rotated parent carries its child's pivot, angle and endpoint", () => {
  const transforms = worldTransforms(testRig, { trunk: Math.PI / 2, branch: 0, tip: 0 }, [0.2, 1], 2);
  close(transforms.branch.x, 0.2);
  close(transforms.branch.y, 1.5);
  close(transforms.branch.angle, Math.PI / 2);
  close(transforms.branch.tipY, 1.74);
  close(transforms.tip.tipY, 1.84);
  assert.deepEqual(
    worldTransforms({ ...testRig, parts: [...testRig.parts].reverse() }, { trunk: Math.PI / 2, branch: 0, tip: 0 }, [0.2, 1], 2),
    transforms,
  );
});

test("equal distances on the Bézier give nearly uniform step speeds", () => {
  const path = cubicBezier([[0, 0], [0.05, 1], [0.88, -0.30], [1, 0.45]]);
  let previous = path.atDistance(0);
  for (let i = 1; i <= 100; i++) {
    const next = path.atDistance(path.length * i / 100);
    close(Math.hypot(next[0] - previous[0], next[1] - previous[1]), path.length / 100, 0.00015);
    previous = next;
  }
  assert.deepEqual(previous, [1, 0.45]);
  assert.deepEqual(cubicBezier([[1, 1], [1, 1], [1, 1], [1, 1]]).atDistance(0.3), [1, 1]);
});

test("flock reproduces a fixed-step trajectory whether seeking or playing", () => {
  const event = { id: "flight", t0: 23.25, t1: 119.25, direction: -1, altitude: 0.6, distance: 0.5 };
  const wind = createWind({ seed: 4, dir: -1 });
  const direct = createFlock({ seed: 4, event, wind });
  const playing = createFlock({ seed: 4, event, wind });
  const target = event.t0 + 20.471;
  const sought = direct.sample(target);
  for (let i = 0; i <= 1228; i++) playing.sample(event.t0 + i / 60);
  assert.deepEqual(sought, playing.sample(target));
  direct.sample(event.t1);
  assert.deepEqual(sought, direct.sample(target));
  assert.notDeepEqual(sought, createFlock({ seed: 5, event, wind }).sample(target));
  assert.ok(sought.length >= 5 && sought.length <= 9 && sought.length <= 12);
  const leader = sought[0];
  assert.ok(sought.slice(1).every((bird) => bird.x > leader.x));
  assert.ok(sought.some((bird) => bird.y < leader.y));
  assert.ok(sought.some((bird) => bird.y > leader.y));
});

test("a tailwind advances the flock farther than a headwind over the same time", () => {
  const event = { id: "flight", t0: 23, t1: 119, direction: 1, altitude: 0.6, distance: 0.5 };
  const right = createFlock({ seed: 4, event, wind: () => ({ dir: 1, strength: 0.5 }) });
  const left = createFlock({ seed: 4, event, wind: () => ({ dir: -1, strength: 0.5 }) });
  assert.ok(right.sample(70)[0].x > left.sample(70)[0].x);
});

test("sway caps world angles softly, biases with the wind and grows toward the tips", () => {
  for (const species of ["pine", "willow", "bamboo"]) {
    for (const dir of [-1, 1]) {
      for (let i = 0; i <= 70; i++) {
        const strength = i / 100;
        const sample = createSway({ rig: testRig, species, origin: [0.5, 1], wind: () => ({ dir, strength }) });
        for (let t = 0; t < 12; t += 0.2) {
          const { transforms, rest, sway } = sample(t);
          assert.ok(Math.abs(transforms.tip.angle - rest.tip.angle) < radians(swayLimit(strength)));
          for (const { biasDeg } of Object.values(sway)) {
            assert.equal(Math.sign(biasDeg) || 0, strength === 0 ? 0 : dir);
          }
        }
      }
    }
  }

  const amplitudes = ["pine", "bamboo", "willow"].map((species) => {
    const sample = createSway({ rig: testRig, species, origin: [0.5, 1], wind: () => ({ dir: 1, strength: 0.4 }) });
    const values = Array.from({ length: 100 }, (_, i) => sample(i / 10).sway);
    const amplitude = (id) => {
      const oscillations = values.map((entry) => entry[id].oscillationDeg);
      return Math.max(...oscillations) - Math.min(...oscillations);
    };
    assert.ok(amplitude("tip") > amplitude("branch"));
    return amplitude("tip");
  });
  assert.ok(amplitudes[0] < amplitudes[1] && amplitudes[1] < amplitudes[2]);
});

test("150 cycles have a flight and gust, with at most three moving beings even across boundaries", () => {
  for (let seed = 0; seed < 50; seed++) {
    const changes = [];
    const cycles = [0, 1, 2].map((index) => scheduleCycle(seed, index));
    for (const [index, cycle] of cycles.entries()) {
      assert.ok(cycle.t1 - cycle.t0 >= 180 && cycle.t1 - cycle.t0 <= 300);
      assert.equal(cycleIndexAt(seed, cycle.t0), index);
      assert.equal(cycleIndexAt(seed, cycle.t1), index + 1);
      if (index > 0) assert.equal(cycle.t0, cycles[index - 1].t1);
      assert.ok(cycle.events.some(({ kind }) => kind === "flock"));
      assert.ok(cycle.events.some(({ kind }) => kind === "gust"));
      for (const event of cycle.events) {
        assert.ok(event.t0 >= cycle.t0 && event.t1 > event.t0);
        if (event.kind !== "gust") changes.push([event.t0, 1], [event.t1, -1]);
      }
    }
    let moving = 0;
    for (const [, delta] of changes.sort(([a, da], [b, db]) => a - b || da - db)) {
      moving += delta;
      assert.ok(moving >= 0 && moving <= 3, `seed ${seed} has ${moving} overlapping activities`);
    }
    assert.equal(moving, 0);
  }
});

test("frame state is seekable and carries drawable layers and immutable schedule data", () => {
  const frame = sampleFrame(42, 137.25);
  sampleFrame(7, 5.2);
  assert.deepEqual(sampleFrame(42, 137.25), frame);
  for (const key of ["beings", "birds", "clouds", "ripples", "branchTips", "layers", "events"]) {
    assert.ok(frame[key].length, key);
  }
  assert.equal(frame.cloudMasks.length, 4);
  for (const cloud of frame.clouds) {
    for (const mask of cloud.maskBlend) {
      assert.ok(Number.isFinite(mask.x));
      assert.equal(Math.sign(mask.x), frame.wind.dir);
    }
  }
  const z = frame.layers.map((layer) => layer.z);
  assert.equal(new Set(z).size, z.length);
  assert.deepEqual(z, [...z].sort((a, b) => a - b));
  assert.ok(frame.layers.every(({ draw, element }) => drawCodes.includes(draw) && element));
  const drawings = Object.fromEntries(drawCodes.map((code) => [code, () => code]));
  drawings.seal = { kind: "image", src: "./assets/seal.png", anchor: [0, 0], scale: 1 };
  const registry = createDrawRegistry(drawings);
  assert.deepEqual(registry.paper, { kind: "proc", fn: drawings.paper });
  assert.deepEqual(registry.seal, drawings.seal);
});

test("the stance foot holds its ground through the other foot's step", () => {
  const { t0, t1 } = scheduleCycle(42, 0).events.find(({ kind }) => kind === "walk");
  const frameAt = (progress) => sampleFrame(42, t0 + progress * (t1 - t0) / 2);
  const before = frameAt(0.27);
  const after = frameAt(0.44);
  const foot = (frame, side) => frame.layers.find(({ id }) => id === `literatus/${side}Foot`).element;
  close(foot(before, "far").x, foot(after, "far").x);
  close(foot(before, "far").y, foot(after, "far").y);
  assert.notEqual(foot(before, "near").x, foot(after, "near").x);
  assert.notEqual(before.beings[0].x, after.beings[0].x);
});

test("configured wingbeat rates are 0.6 to 1.2 Hz independently of discrete motion sampling", () => {
  for (let seed = 0; seed < 64; seed++) {
    const event = scheduleCycle(seed, 0).events.find(event => event.kind === "flock");
    const { frequencies } = createFlock({ seed, event, wind: createWind({ seed, dir: -1 }) });
    assert.ok(frequencies.length >= 5);
    for (const rate of frequencies) assert.ok(rate >= 0.6 && rate <= 1.2, `seed ${seed}: ${rate} Hz`);
  }
});

test("M1b preserves the M1a simulation and rig part dimensions exactly", () => {
  const hash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
  for (const sample of m1a.frames) {
    const { layers, ...state } = sampleFrame(sample.seed, sample.t);
    const parts = layers.filter(layer => layer.id.includes("/")).map(({ id, element }) =>
      [id, element.width, element.height, element.length, element.scale]);
    const simulation = { ...state, layers: layers.filter(({ id }) => id !== "title" && id !== "seal")
      .map(({ id, element }) => [id, element]) };
    const label = `seed ${sample.seed}, t=${sample.t}`;
    assert.equal(parts.length, sample.parts, label);
    assert.equal(hash(parts), sample.dimensionsSha256, label);
    assert.equal(hash(simulation), sample.simulationSha256, label);
  }
});
