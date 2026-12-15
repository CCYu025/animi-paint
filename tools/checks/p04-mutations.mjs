// Adversarial checks use in-memory response overrides and fresh browser contexts.
// They leave runtime source, PNGs, approvals and the independent fixture intact.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rmdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { performanceChecks, withBrowser } from "./browser.mjs";
import { verifyRender } from "./render.mjs";
import { verifyReady } from "./ready.mjs";
import { determinism, paletteAndBlank } from "./pixels.mjs";
import { verifyAssets } from "./assets.mjs";
import { flicker } from "./flicker.mjs";
import { scanFrames } from "./frame-scan.mjs";
import { verifyMotion } from "./motion.mjs";
import { verifyWindAndSway } from "./wind-sway.mjs";
import { verifyBrowserNetwork } from "./net-browser.mjs";
import { externalReferences } from "./net-static.mjs";

const root = new URL("../../", import.meta.url);
const assets = "assets/p04/anchors.json";
const painting = "src/render/painting.mjs";
const results = [];

function reject(mutation, check, reports) {
  const result = reports.find(result => result.id === check);
  assert.equal(result?.pass, false, `${mutation}: ${JSON.stringify(result)}`);
  results.push({ mutation, check, value: result.value, example: result.detail.failures?.[0] });
}

function modify(source, before, after) {
  source = source.replaceAll("\r\n", "\n");
  assert.ok(source.includes(before), `Mutation target missing: ${before}`);
  return source.replace(before, after);
}

const json = change => source => {
  const value = JSON.parse(source);
  change(value);
  return JSON.stringify(value);
};

function intercept(visit, path, transform) {
  return (query, inspect, prepare, options) => visit(query, inspect, async page => {
    await page.route(`**/${path}`, async route => {
      if (!transform) return route.abort();
      const response = await route.fetch();
      const body = await transform(await response.text(), page);
      return route.fulfill({ response, body });
    });
    await prepare?.(page);
  }, options);
}

await withBrowser(async visit => {
  const cases = [
    ["anchor +20%", "V-RENDER", assets, json(data => { data.parts.left.anchor[0] *= 1.2; })],
    ["swap two sprites", "V-LAYER", assets, json(data => {
      [data.parts.left.path, data.parts.middle.path] = [data.parts.middle.path, data.parts.left.path];
    })],
    ["transparent sprite", "V-LAYER", "assets/p04/pine/left.png", async (_, page) => {
      const data = await page.evaluate(() => {
        const canvas = document.createElement("canvas");
        canvas.width = 265;
        canvas.height = 69;
        return canvas.toDataURL().split(",")[1];
      });
      return Buffer.from(data, "base64");
    }],
    ["sprite 3× size", "V-LAYER", assets, json(data => { data.parts.left.pxPerUnit /= 3; })],
    ["empty goose path", "V-LAYER", painting, source => modify(source,
      "function gooseBody(ctx) {\n  ctx.beginPath();", "function gooseBody(ctx) {\n  ctx.beginPath();\n  ctx.fill();\n  return;")],
    ["goose body 3× size", "V-LAYER", painting, source => modify(source,
      "function gooseBody(ctx) {\n  ctx.beginPath();", "function gooseBody(ctx) {\n  ctx.scale(3, 3);\n  ctx.beginPath();")],
  ];
  for (const [mutation, check, path, change] of cases) {
    const result = (await verifyRender(intercept(visit, path, change), 42)).find(result => result.id === check);
    assert.equal(result.pass, false, mutation);
    results.push({ mutation, check, failures: result.value, example: result.detail.failures[0] });
  }

  const delayed = (await verifyReady(visit, 42))[0];
  assert.equal(delayed.pass, true, JSON.stringify(delayed.detail));
  results.push({ mutation: "3 s delay with correct ready", check: delayed.id, pass: true });
  const premature = intercept(visit, "src/main.mjs", source => modify(source, "  ready,", "  ready: Promise.resolve(),"));
  for (const [mutation, testVisit, seed] of [
    ["3 s delay with early ready", premature, 42],
    ["missing sprite", intercept(visit, "assets/p04/pine/left.png"), 1],
  ]) {
    const result = (await verifyReady(testVisit, seed))[0];
    assert.equal(result.pass, false, mutation);
    results.push({ mutation, check: result.id, failures: result.value, example: result.detail.failures[0] });
  }
  const reverseFog = intercept(visit, "src/render/clouds.mjs", source => modify(source, "(blend.x % tile.width)", "(-blend.x % tile.width)"));
  reject("reverse drawn mist offset", "V-DET", await determinism(reverseFog, 42));

  const overlay = statement => intercept(visit, painting, source => modify(source,
    "    log.length = count;", `    ${statement}\n    log.length = count;`));
  reject("blue outside the seal", "V-PALETTE", await paletteAndBlank(overlay(
    'ctx.fillStyle = "#001CFF"; ctx.fillRect(0.35, 0.55, 0.27, 0.18);'), 42));
  reject("ridge expanded into a heavy ink wash", "V-BLANK", await paletteAndBlank(overlay(
    'ctx.fillStyle = "#2b2620"; ctx.fillRect(0, 0.55, 1, 1.73);'), 42));
  for (const hz of [5, 30]) {
    const pulse = overlay(`ctx.globalAlpha = 0.16 * (1 + Math.sin(${hz} * 2 * Math.PI * frame.t));
      ctx.fillStyle = "#2b2620"; ctx.fillRect(0.25, 0.9, 0.12, 0.295);`);
    reject(`one cell flickers at ${hz} Hz`, "V-FLICKER", await flicker(pulse, 42));
  }
  reject("random pixels during rendering", "V-DET", await determinism(overlay(
    'ctx.fillStyle = "#2b2620"; ctx.fillRect(0.5, Math.random(), 0.08, 0.06);'), 42));
  reject("wake accumulates from earlier frames", "V-DET", await determinism(intercept(visit, painting, source => modify(source,
    "function wake(ctx, trail) {", "let pastWake;\nfunction wake(ctx, trail) {\n  if (pastWake) trail = pastWake;\n  else pastWake = trail;")), 42));
  reject("extra 18 ms on every rendered frame", "V-FRAME", await performanceChecks(overlay(
    'const finish = performance.now() + 18; while (performance.now() < finish) {}'), false, 42));
  const external = 'setTimeout(() => fetch("https://example.invalid/late"), 5000);';
  assert.equal(externalReferences(external, ".mjs").length, 1);
  const late = intercept(visit, "src/main.mjs", source => `${source}\n${external}`);
  // withBrowser aborts requests outside loopback before they can leave the process.
  reject("delayed external fetch", "V-NET", await verifyBrowserNetwork(late, 42));
});

const scan = scanFrames(42);
for (const [mutation, check, run, change] of [
  ["reverse cloud positions in frameState", "V-WIND", verifyWindAndSway, frame => {
    for (const cloud of frame.clouds) cloud.x = 1 - cloud.x;
  }],
  ["pine deflection exceeds caps", "V-SWAY", verifyWindAndSway, frame => {
    for (const tip of frame.branchTips) tip.worldDeg += 3 * (tip.worldDeg - tip.restWorldDeg);
  }],
  ["four beings move at once", "V-MOTION", verifyMotion, frame => {
    for (let i = 0; i < 4; i++) frame.beings.push({ id: `extra-${i}`, x: frame.t * 0.005, y: i + 1 });
  }],
  ["nearly continuous motion", "V-MOTION-QUIET", verifyMotion, frame => {
    frame.beings.push({ id: "always moving", x: frame.t * 0.004, y: 0.2 });
  }],
  ["triple the boat speed", "V-MOTION", verifyMotion, frame => {
    frame.beings.find(being => being.id === "boat").x *= 3;
  }],
  ["no gusts in the schedule", "V-SWAY", verifyWindAndSway, frame => {
    frame.events = frame.events.filter(event => event.kind !== "gust");
  }],
]) {
  const mutated = structuredClone(scan);
  for (const frame of mutated.frames) change(frame);
  reject(mutation, check, run(mutated));
}

for (const [mutation, file, find, replace, test] of [
  ["40 Hz wings", "src/core/flock.mjs", "frequency: rng.range(0.7, 1.05)", "frequency: 40", "configured wingbeat rates"],
  ["missing pine thickness mapping", "src/paintings/p04.mjs", "[draw, thicknessByStyle[style]]", "[draw, undefined]", "M1b preserves"],
]) {
  const source = `import { registerHooks } from 'node:module';
    registerHooks({ load(url, context, next) {
      const result = next(url, context);
      if (!url.endsWith(${JSON.stringify("/" + file)})) return result;
      const original = String(result.source);
      if (!original.includes(${JSON.stringify(find)})) throw new Error('Missing mutation target');
      return { ...result, source: original.replace(${JSON.stringify(find)}, ${JSON.stringify(replace)}) };
    } });`;
  const hook = "data:text/javascript;base64," + Buffer.from(source).toString("base64");
  const result = spawnSync(process.execPath, ["--import", hook, "--test", "--test-name-pattern", test, "test/animation.test.mjs"],
    { cwd: fileURLToPath(root), encoding: "utf8" });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /AssertionError/, result.stdout + result.stderr);
  results.push({ mutation, check: "V-UNIT", failures: 1 });
}

const reports = fileURLToPath(new URL(".verify/", root));
await mkdir(reports, { recursive: true });
const scratch = await mkdtemp(join(reports, "m1b-review-"));
const example = join(scratch, "assets");
const sheet = join(example, "sample.png");
const manifest = join(example, "manifest.json");
try {
  await mkdir(example);
  await writeFile(sheet, "asset inventory sample");
  const entry = { path: "sample.png", source: "synthetic fixture", reviewer: "main-session", date: "2026-12-15", usage: "runtime" };
  const verify = async entry => {
    await writeFile(manifest, JSON.stringify({ assets: [entry] }));
    return verifyAssets(scratch);
  };
  assert.equal((await verify(entry)).pass, true);
  const pending = await verify({ ...entry, reviewer: "pending" });
  assert.equal(pending.pass, false);
  assert.deepEqual(pending.detail.errors, [{ element: "sample.png", reason: "review pending" }]);
  results.push({ mutation: "review reverted to pending", check: pending.id, failures: 1 });
  await writeFile(manifest, JSON.stringify({ assets: [] }));
  const unregistered = await verifyAssets(scratch);
  assert.deepEqual(unregistered.detail.errors, [{ element: "assets/sample.png", reason: "not in manifest" }]);
  results.push({ mutation: "unregistered asset", check: unregistered.id, failures: 1 });
} finally {
  for (const path of [sheet, manifest]) await unlink(path).catch(error => { if (error.code !== "ENOENT") throw error; });
  for (const path of [example, scratch]) await rmdir(path).catch(error => { if (error.code !== "ENOENT") throw error; });
}
await writeFile(new URL(".verify/m1b-mutations.json", root), `${JSON.stringify(results, null, 2)}\n`);
console.log(`${results.length} M1b adversarial and control cases behaved as expected`);
