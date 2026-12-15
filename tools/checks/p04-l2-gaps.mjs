import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rmdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { withBrowser } from "./browser.mjs";
import { verifyStaticNetwork } from "./net-static.mjs";
import { paletteAndBlank } from "./pixels.mjs";
import { verifyReady } from "./ready.mjs";
import { verifyRender } from "./render.mjs";

const root = new URL("../../", import.meta.url);
const report = [];

// Mutate only the data returned to this Node child; no workspace asset is edited.
function rejectCutMutation(label, body, pattern) {
  const hook = `import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
    const original = fs.readFileSync;
    fs.readFileSync = function (file, ...args) {
      const input = original.call(this, file, ...args);
      if (typeof input !== 'string') return input;
      const path = String(file).replaceAll(String.fromCharCode(92), '/');
      ${body}
      return input;
    }; syncBuiltinESMExports();`;
  const preload = "data:text/javascript;base64," + Buffer.from(hook).toString("base64");
  const child = spawnSync(process.execPath, ["--import", preload, "--test", "test/cut-geometry.test.mjs"],
    { cwd: fileURLToPath(root), encoding: "utf8" });
  assert.equal(child.status, 1, child.stdout + child.stderr);
  assert.match(child.stdout, pattern);
  report.push({ gap: "A", mutation: label, check: "V-UNIT" });
}

rejectCutMutation("same +20% anchor in anchors and expected", `
  if (path.endsWith('/assets/p04/anchors.json')) {
    const value = JSON.parse(input); value.parts.left.anchor[0] *= 1.2; return JSON.stringify(value);
  }
  if (path.endsWith('/tools/checks/expected/p04-assets.json')) {
    const value = JSON.parse(input); value.images['pine-left'].anchor[0] *= 1.2; return JSON.stringify(value);
  }`, /anchor from crop vs anchors\.json/);
rejectCutMutation("shift a source joint and its tip 130 px", `
  if (path.endsWith('/pine/_cut.json')) {
    const value = JSON.parse(input); const limb = value.parts['left-tip'];
    limb.joint[0] += 130; limb.end[0] += 130; return JSON.stringify(value);
  }`, /similarity residual/);

function edit(source, before, after) {
  assert.ok(source.includes(before), `Mutation target missing: ${before}`);
  return source.replace(before, after);
}

function override(visit, file, mutate) {
  return (query, inspect, prepare, options) => visit(query, inspect, async page => {
    await page.route(`**/${file}`, async route => {
      const response = await route.fetch();
      const body = mutate((await response.text()).replaceAll("\r\n", "\n"), page.url());
      await route.fulfill({ response, body });
    });
    await prepare?.(page);
  }, options);
}

await withBrowser(async visit => {
  const noSealWait = override(visit, "src/paintings/p04-assets.mjs", (source, url) => !url.includes("frozen=1") ? source : edit(
    edit(source, "await image.decode();", 'if (draw !== "seal") await image.decode();'),
    'if (!(image.naturalWidth > 0 && image.naturalHeight > 0))',
    'if (draw !== "seal" && !(image.naturalWidth > 0 && image.naturalHeight > 0))'));
  const seal = "assets/p04/seal.png";
  const [delayed] = await verifyReady(noSealWait, 1, { paths: [seal] });
  assert.equal(delayed.pass, false);
  const message = `圖片尚未載入：${seal}`;
  assert.deepEqual(delayed.detail.delayedImages, [seal]);
  assert.ok(delayed.detail.failures.some(failure => failure.phase === `delay ${seal}` && failure.reason === message),
    JSON.stringify(delayed.detail));
  report.push({ gap: "B", mutation: "omit decode wait for the seal", check: delayed.id, reason: message });

  const missingSrc = override(visit, "src/main.mjs", source => edit(source,
    "draw, src: image.currentSrc,", 'draw, src: draw === "seal" ? undefined : image.currentSrc,'));
  const [absent] = await verifyReady(missingSrc, 1, { paths: [] });
  assert.equal(absent.pass, false);
  assert.ok(absent.detail.failures.some(failure => failure.reason === message), JSON.stringify(absent.detail));
  report.push({ gap: "B", mutation: "report undefined currentSrc for a single image", check: absent.id, reason: message });

  const hidden = override(visit, "src/paintings/p04.mjs", source => edit(source, 'ornament("title", 109)', 'ornament("title", -1)'));
  const [, composite] = await verifyRender(hidden, 42);
  const masked = composite.detail.failures.find(failure => failure.element === "title" && failure.reason === "ink visible after compositing");
  assert.equal(composite.pass, false);
  assert.equal(masked?.fraction, 0, JSON.stringify(composite.detail.failures));
  report.push({ gap: "C", mutation: "place title behind paper", check: composite.id, fraction: masked.fraction });

  const transparent = override(visit, "src/render/painting.mjs", source => {
    for (const [before, mask] of [["function feather(ctx, outer) {", "ctx.globalAlpha = 0;"],
      ["function gooseHead(ctx) {", 'ctx.fillStyle = "transparent";'], ["function wake(ctx, trail) {", 'ctx.strokeStyle = "transparent";']]) {
      source = edit(source, before, `${before}\n  ${mask}`);
    }
    return source;
  });
  const [, strokes] = await verifyRender(transparent, 42);
  assert.equal(strokes.pass, false);
  const types = [...new Set(strokes.detail.failures.map(failure => failure.draw))].sort();
  assert.deepEqual(types, ["goose-head", "goose-wing", "goose-wing-tip", "wake"]);
  report.push({ gap: "E", mutation: "mute both wing groups, head and wake", check: strokes.id, types });

  const halfInk = override(visit, "src/render/painting.mjs", source => edit(source, "    log.length = count;",
    '    ctx.globalAlpha = 0.9; ctx.fillStyle = "#2b2620"; ctx.fillRect(0, 0, 1, 1.2);\n    log.length = count;'));
  const [, blank] = await paletteAndBlank(halfInk, 42);
  assert.equal(blank.pass, false);
  assert.ok(blank.value >= 0.30 && blank.value < blank.threshold);
  report.push({ gap: "F", mutation: "90% ink over the upper half", check: blank.id, value: blank.value });
});

const output = new URL(".verify/", root);
await mkdir(output, { recursive: true });
const tmp = await mkdtemp(join(fileURLToPath(output), "l2-static-"));
const src = join(tmp, "src");
const html = join(tmp, "index.html");
const js = join(src, "painting.mjs");
try {
  await mkdir(src);
  await writeFile(html, '<style>@font-face { font-family: Kai; src: url(kaiu.ttf) }</style>');
  await writeFile(js, 'ctx.fillText("孤松望雁", 0, 0); ctx.strokeText("x", 0, 0); document.fonts.add(new FontFace("Kai", bytes));');
  const net = await verifyStaticNetwork(tmp);
  assert.equal(net.pass, false);
  const tokens = net.detail.textRendering.map(row => row.token).sort();
  assert.deepEqual(tokens, ["@font-face", "FontFace", "document.fonts", "fillText", "strokeText"]);
  report.push({ gap: "D", mutation: "inject runtime text and fonts into JS and HTML fixtures", check: net.id, tokens });
} finally {
  await unlink(js);
  await unlink(html);
  await rmdir(src);
  await rmdir(tmp);
}

await writeFile(new URL("m1b-l2-gaps.json", output), `${JSON.stringify(report.sort((a, b) => a.gap.localeCompare(b.gap)), null, 2)}\n`);
console.log(`${report.length} mutations across all six L2 gaps were rejected`);
