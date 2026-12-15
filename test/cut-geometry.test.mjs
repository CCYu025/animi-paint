import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { sampleFrame } from "../src/paintings/p04.mjs";

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
const anchors = read("assets/p04/anchors.json");
const expected = read("tools/checks/expected/p04-assets.json").images;
const groups = ["pine", "literatus", "boatman"];
const cuts = Object.fromEntries(groups.map(group => [group, read(`assets/p04/${group}/_cut.json`)]));
const scenery = read("tools/assets/scenery/_cut.json");

function checkCrop(label, raw, metadata, fixture) {
  const [x, y, width, height] = raw.crop;
  const pin = [-x / width || 0, -y / height || 0];
  assert.ok(width > 0 && height > 0 && pin.every(value => value >= 0 && value <= 1), `${label}: invalid crop`);
  for (const [name, actual] of [["anchors.json", metadata], ["expected", fixture]]) {
    assert.ok(actual, `${label}: missing from ${name}`);
    assert.deepEqual(actual.anchor, pin, `${label}: anchor from crop vs ${name}`);
    assert.equal(actual.pxPerUnit, raw.pxPerUnit, `${label}: pxPerUnit from cut vs ${name}`);
    assert.equal(actual.path, raw.path, `${label}: path from cut vs ${name}`);
  }
  assert.deepEqual(fixture.size, [width, height], `${label}: crop dimensions`);
}

test("cut records independently pin all P04 anchors and scales in both registries", () => {
  const draws = [];
  for (const group of groups) {
    const cut = cuts[group];
    const metadata = group === "pine" ? anchors : anchors.rigs[group];
    assert.deepEqual([metadata.seed, metadata.t], [cut.seed, cut.t], `${group}: reference pose`);
    assert.ok(cut.pxPerUnit > 0);
    assert.deepEqual(Object.keys(metadata.parts).sort(), Object.keys(cut.parts).sort(), `${group}: cut inventory`);
    for (const [id, part] of Object.entries(cut.parts)) {
      const draw = `${group}-${id}`;
      const path = `assets/p04/${group}/${id}.png`;
      checkCrop(draw, { ...part, path, pxPerUnit: cut.pxPerUnit }, metadata.parts[id], expected[draw]);
      draws.push(draw);
    }
  }
  assert.deepEqual(Object.keys(anchors.scenery).sort(), Object.keys(scenery).sort());
  for (const [id, raw] of Object.entries(scenery)) {
    const draw = id.startsWith("ridge-") ? `${id.slice(6)}-ridge` : id;
    checkCrop(id, raw, anchors.scenery[id], expected[draw]);
    for (const field of ["position", "opacity", "tileWidth"]) {
      assert.deepEqual(anchors.scenery[id][field], raw[field], `${id}: ${field} from cut vs anchors.json`);
      assert.deepEqual(expected[draw][field], raw[field], `${id}: ${field} from cut vs expected`);
    }
    draws.push(draw);
  }
  assert.deepEqual(Object.keys(expected).sort(), draws.sort());
});

function center(points) {
  return [0, 1].map(axis => points.reduce((sum, point) => sum + point[axis], 0) / points.length);
}

// Least-squares, orientation-preserving similarity, with one rotation and
// scale for the whole object. Do not use the per-sprite warps to fit it.
function fitSimilarity(pairs) {
  assert.ok(pairs.length >= 3);
  const [cx, cy] = center(pairs.map(pair => pair.joint));
  const [wx, wy] = center(pairs.map(pair => [pair.part.x, pair.part.y]));
  let xx = 0, dot = 0, cross = 0;
  for (const { joint: [x, y], part } of pairs) {
    const dx = x - cx, dy = y - cy, du = part.x - wx, dv = part.y - wy;
    xx += dx*dx + dy*dy;
    dot += dx*du + dy*dv;
    cross += dx*dv - dy*du;
  }
  const a = dot / xx, b = cross / xx;
  const scale = Math.hypot(a, b);
  assert.ok(Number.isFinite(scale) && scale > 0);
  return {
    scale, rotation: Math.atan2(b, a),
    apply: ([x, y]) => [wx + a*(x-cx) - b*(y-cy), wy + b*(x-cx) + a*(y-cy)],
  };
}

const limits = {
  pine: { residual: 0.043, angle: 11.5, sourced: 13 },
  literatus: { residual: 0.00185, angle: 24.5, sourced: 6 },
  boatman: { residual: 0.0054, angle: 22.5, sourced: 5 },
};

test("cut landmarks fit the sampled world poses within the authored alignment margins", t => {
  for (const group of groups) {
    const cut = cuts[group];
    const prefix = group === "boatman" ? "boat/" : `${group}/`;
    const live = new Map(sampleFrame(cut.seed, cut.t).layers.filter(({ id }) => id.startsWith(prefix))
      .map(({ id, element }) => [id.slice(prefix.length), element]));
    assert.deepEqual([...live.keys()].sort(), Object.keys(cut.parts).sort(), group);
    const pairs = [];
    for (const [id, record] of Object.entries(cut.parts)) {
      const part = live.get(id);
      const recorded = record.target ?? record.sourceFrame;
      assert.deepEqual(recorded.joint, [part.x, part.y], `${group}/${id}: frame joint`);
      assert.deepEqual(recorded.end ?? recorded.tip, [part.tipX, part.tipY], `${group}/${id}: frame tip`);
      assert.equal(recorded.worldDeg, part.worldDeg, `${group}/${id}: frame direction`);
      const joint = record.joint ?? record.alignment?.joint;
      const tip = record.end ?? record.alignment?.tip;
      if (joint) {
        const radians = Math.atan2(tip[1] - joint[1], tip[0] - joint[0]);
        const savedAxis = record.alignment?.sourceAxisRad ?? record.sourceAxisDeg * Math.PI / 180;
        assert.ok(Math.abs(radians - savedAxis) < 1e-12, `${group}/${id}: source axis from cut points`);
        const localLength = record.knots?.at(-1)[0] ??
          Math.hypot(tip[0] - joint[0], tip[1] - joint[1]) * record.alignment.stretch[0];
        assert.ok(Math.abs(localLength / part.length - cut.pxPerUnit) < 1e-8, `${group}/${id}: scale from alignment`);
        pairs.push({ id, joint, radians, part });
      }
    }
    const limit = limits[group];
    assert.equal(pairs.length, limit.sourced, `${group}: source joint inventory`);
    const fit = fitSimilarity(pairs);
    let maxResidual = 0, maxAngle = 0;
    for (const { id, joint, radians, part } of pairs) {
      const [x, y] = fit.apply(joint);
      const residual = Math.hypot(x - part.x, y - part.y);
      const delta = radians + fit.rotation - part.worldDeg * Math.PI / 180;
      const angle = Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) * 180 / Math.PI;
      assert.ok(residual <= limit.residual, `${group}/${id}: similarity residual ${residual} > ${limit.residual}`);
      assert.ok(angle <= limit.angle, `${group}/${id}: direction residual ${angle}° > ${limit.angle}°`);
      maxResidual = Math.max(maxResidual, residual);
      maxAngle = Math.max(maxAngle, angle);
    }
    t.diagnostic(`${group}: ${(maxResidual / fit.scale).toFixed(2)} source px, ${maxResidual.toFixed(5)} core widths, ${maxAngle.toFixed(2)}°`);
  }
});
