import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { assetError, imageTransform } from "../src/render/assets.mjs";
import { sampleFrame } from "../src/paintings/p04.mjs";
import { inspectAssets } from "../tools/checks/assets.mjs";
import { fileURLToPath } from "node:url";

const directory = new URL("fixtures/", import.meta.url);
const manifest = JSON.parse(await readFile(new URL("manifest.json", directory), "utf8"));

test("fixture PNG dimensions, hashes and manifest fields agree", async () => {
  const { samples, recorded, errors } = await inspectAssets(fileURLToPath(directory));
  assert.equal(samples, 3);
  assert.equal(recorded, samples);
  assert.deepEqual(errors, []);
  const bone = manifest.assets.find(asset => asset.kind === "bone");
  assert.equal(assetError({ ...bone, anchor: bone.pixels }), "anchor outside image");
  assert.equal(assetError({ ...bone, tip: bone.anchor }), "anchor and tip coincide");
  assert.equal(assetError({ ...bone, path: "../off-worktree.png" }), "invalid PNG path");
});

test("a bone maps PNG markers to the frameState endpoints with uniform scale", () => {
  const asset = manifest.assets.find(item => item.layer === "pine/main-1");
  for (const time of [0, 34, 90]) {
    const { element } = sampleFrame(42, time).layers.find(layer => layer.id === asset.layer);
    const { origin, angle, scale } = imageTransform(asset, element);
    assert.deepEqual(origin, [element.x, element.y]);
    const [x, y] = asset.tip.map((coordinate, i) => scale * (coordinate - asset.anchor[i]));
    const ex = origin[0] + Math.cos(angle) * x - Math.sin(angle) * y;
    const ey = origin[1] + Math.sin(angle) * x + Math.cos(angle) * y;
    assert.ok(Math.hypot(ex - element.tipX, ey - element.tipY) < 1e-12);
  }
});

test("a static PNG places its anchor at the declared world position and preserves proportions", () => {
  const asset = manifest.assets.find(item => item.kind === "static");
  const transform = imageTransform(asset, {});
  assert.deepEqual(transform.origin, asset.at);
  assert.equal(transform.angle, 0);
  assert.ok(Math.abs(transform.scale * asset.pixels[0] - asset.width) < 1e-12);
  assert.ok(Math.abs(transform.scale * asset.pixels[1] - asset.width * asset.pixels[1] / asset.pixels[0]) < 1e-12);
});
