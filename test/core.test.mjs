import assert from "node:assert/strict";
import { test } from "node:test";
import { createClock } from "../src/core/clock.mjs";
import { createRng } from "../src/core/rng.mjs";
import { createScene } from "../src/core/scene.mjs";

test("clock follows an injected source and advances by an offset", () => {
  let time = 100;
  const clock = createClock(() => time);

  assert.equal(clock.now(), 100);
  clock.advance(25);
  time = 110;
  assert.equal(clock.now(), 135);
});

test("a frozen clock can advance without following the source", () => {
  let time = 100;
  const clock = createClock(() => time);

  clock.advance(20);
  clock.freeze();
  time = 500;
  clock.freeze();
  assert.equal(clock.now(), 120);
  clock.advance(50);
  assert.equal(clock.now(), 170);
});

test("rng repeats the sequence for the same seed and changes it for a different seed", () => {
  const sequence = (seed) => {
    const rng = createRng(seed);
    return Array.from({ length: 10 }, () => rng.next());
  };

  const values = sequence(123);
  assert.deepEqual(values, sequence(123));
  assert.notDeepEqual(values, sequence(124));
  assert.ok(values.every((value) => value >= 0 && value < 1));
});

test("range and pick use the seeded sequence", () => {
  const rng = createRng(42);
  const reference = createRng(42);
  const items = ["a", "b", "c"];

  assert.equal(rng.range(-4, 8), -4 + reference.next() * 12);
  assert.equal(rng.pick(items), items[Math.floor(reference.next() * items.length)]);
  assert.equal(rng.pick([]), undefined);
});

test("scene sorts layers by z and preserves insertion order for ties", () => {
  const scene = createScene();
  const front = { id: "front", z: 5 };
  const back = { id: "back", z: -2 };
  const middle = { id: "middle", z: 0 };
  const alsoMiddle = { id: "also-middle", z: 0 };

  for (const layer of [front, middle, back, alsoMiddle]) {
    scene.addLayer(layer);
  }

  assert.deepEqual(scene.layers, [back, middle, alsoMiddle, front]);
});

test("scene updates active entities with the supplied time step", () => {
  const scene = createScene();
  const moving = {
    x: 2,
    update(dt) {
      this.x += dt * 3;
    },
  };
  const still = { x: 5 };

  scene.addEntity(moving);
  scene.addEntity(still);
  scene.update(2);
  scene.update(1);

  assert.deepEqual(scene.entities, [moving, still]);
  assert.equal(moving.x, 11);
  assert.equal(still.x, 5);
});
