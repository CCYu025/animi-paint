import { readFile } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";
import expected from "./expected/p04-assets.json" with { type: "json" };

function trackReadyFrames() {
  const proto = CanvasRenderingContext2D.prototype;
  const { save, restore, drawImage } = proto;
  const frame = ctx => ctx.canvas.id === "frame";
  let depth = 0;
  let sources;
  window.p04ReadyFrames = [];
  proto.save = function () {
    if (frame(this) && ++depth === 1) sources = new Set();
    return save.call(this);
  };
  proto.drawImage = function (image, ...args) {
    const result = drawImage.call(this, image, ...args);
    if (frame(this) && depth > 0 && image.currentSrc) sources.add(new URL(image.currentSrc, location.href).pathname.slice(1));
    return result;
  };
  proto.restore = function () {
    if (frame(this) && --depth === 0) {
      window.p04ReadyFrames.push({ paths: [...sources].sort(), width: this.canvas.width, height: this.canvas.height });
    }
    return restore.call(this);
  };
}

async function startupView() {
  const api = window.__animi;
  let timer;
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("04 did not become ready within 12 s")), 12000);
    });
    await Promise.race([api.ready, timeout]);
  } catch (error) {
    return { error: error.message, fallbacks: api.probe().fallbacks, images: api.imageStatus() };
  } finally {
    clearTimeout(timer);
  }
  const { painting, fallbacks, core, frameCount } = api.probe();
  return { painting, fallbacks, core, frameCount, frame: window.p04ReadyFrames[0], images: api.imageStatus() };
}

function decodedFailures(images) {
  const rows = Array.isArray(images) ? images.filter(Boolean) : [];
  const byDraw = new Map(rows.map(image => [image.draw, image]));
  const failures = Object.entries(expected.images).flatMap(([draw, spec]) => {
    const image = byDraw.get(draw);
    if (!image?.src || !(image.width > 0 && image.height > 0)) return [`圖片尚未載入：${spec.path}`];
    try {
      const path = new URL(image.src).pathname.slice(1);
      if (path === spec.path && String([image.width, image.height]) === String(spec.size)) return [];
    } catch {
      return [`圖片尚未載入：${spec.path}`];
    }
    return [`圖片來源或尺寸不符：${spec.path}`];
  });
  if (rows.length !== Object.keys(expected.images).length || rows.length !== byDraw.size) failures.push("decoded image inventory");
  return failures;
}

// In each fresh context, gate only one image behind every other image's
// response and a final delay. Each PNG is the last to arrive in its own visit.
async function withLastImage(visit, seed, target, paths) {
  const responses = new Set();
  const others = new Set(paths.filter(path => path !== target));
  const gate = Promise.withResolvers();
  let release = 0;
  let intercepted = false;
  let allOthersFinished = false;
  return visit(`&seed=${seed}&t=60&frozen=1`, async page => {
    const view = await page.evaluate(startupView);
    return { view, held: intercepted, allOthersFinished,
      finished: responses.has(target), released: release > 0 };
  }, async page => {
    await page.addInitScript(trackReadyFrames);
    page.on("requestfinished", request => {
      const path = new URL(request.url()).pathname.slice(1);
      if (!paths.includes(path)) return;
      responses.add(path);
      if ([...others].every(path => responses.has(path))) gate.resolve();
    });
    await page.route(`**/${target}`, async route => {
      intercepted = true;
      const cutoff = new AbortController();
      try {
        await Promise.race([gate.promise, setTimeout(4000, undefined, { signal: cutoff.signal })]);
      } finally {
        cutoff.abort();
      }
      await setTimeout(230);
      allOthersFinished = [...others].every(path => responses.has(path));
      release = Date.now();
      // The premature-ready case can close the context while the gate is open.
      if (!page.isClosed()) await route.continue();
    });
  }, { waitForReady: false });
}

export async function verifyReady(visit, seed, { index = 0, total = 1, paths } = {}) {
  const manifest = JSON.parse(await readFile(new URL("../../assets/manifest.json", import.meta.url), "utf8"));
  const runtime = manifest.assets.filter(entry => entry.usage === "runtime").map(entry => entry.path.replace(/^assets\//, ""));
  const pngs = runtime.filter(path => /\.png$/i.test(path)).map(path => "assets/" + path).sort();
  const fixture = Object.values(expected.images).map(({ path }) => path).sort();
  const failures = [];
  if (!pngs.length || String(pngs) !== String(fixture)) failures.push({ reason: "runtime manifest and expected image set differ" });
  const requests = [];
  const delayedImages = [];
  let settledAt = Infinity;
  let delayedUntil = 0;
  let samples = 0;
  const delayPath = "/assets/p04/pine/trunk.png";
  const delay = seed === 42;
  const checkFrame = (label, view) => {
    samples++;
    if (view.painting !== "04" || !view.frame || String(view.frame.paths) !== String(pngs) || view.fallbacks?.length !== 0) {
      failures.push({ phase: label, reason: "first visible 04 frame incomplete", ...view });
    }
  };
  const snapshot = page => page.evaluate(() => {
    const { painting, fallbacks, core, frameCount } = window.__animi.probe();
    const { width, height } = document.querySelector("#frame");
    const frame = window.p04ReadyFrames.find(frame => frame.width === width && frame.height === height);
    return { painting, fallbacks, core, frameCount, frame };
  });
  await visit("&seed=" + seed + "&t=60", async page => {
    const startup = await page.evaluate(startupView);
    settledAt = Date.now();
    checkFrame("ready", startup);
    for (const reason of decodedFailures(startup.images)) failures.push({ phase: "ready", reason });
    if (startup.error || failures.length) return;
    for (const asset of runtime) {
      if (!requests.some(request => request.path === "assets/" + asset && request.time <= settledAt)) {
        failures.push({ phase: "ready", reason: "missing pre-ready request", asset });
      }
    }
    if (delay && (!delayedUntil || settledAt < delayedUntil)) failures.push({ phase: "ready", reason: "settled before delayed response" });

    await page.selectOption("#painting", "scroll");
    await page.evaluate(() => { window.p04ReadyFrames.length = 0; });
    await page.selectOption("#painting", "04");
    const switched = await snapshot(page);
    checkFrame("switch back", switched);
    await page.evaluate(() => { window.p04ReadyFrames.length = 0; });
    await page.setViewportSize({ width: 1118, height: 679 });
    await page.waitForFunction(width => window.__animi.probe().core?.width !== width, switched.core.width);
    const resized = await snapshot(page);
    checkFrame("resize", resized);
    if (!(resized.frameCount > switched.frameCount) || resized.frame?.width === switched.frame?.width) {
      failures.push({ phase: "resize", reason: "no new frame at the new canvas size" });
    }
    await setTimeout(delay ? 3200 : 750);
  }, async page => {
    await page.addInitScript(trackReadyFrames);
    page.on("request", request => {
      const path = new URL(request.url()).pathname.slice(1);
      if (path.startsWith("assets/")) requests.push({ path, time: Date.now() });
    });
    if (delay) await page.route(`**${delayPath}`, async route => {
      await setTimeout(3000);
      delayedUntil = Date.now();
      if (!page.isClosed()) await route.continue();
    });
  }, { waitForReady: false });
  const late = requests.filter(request => request.time > settledAt);
  if (late.length) failures.push({ reason: "asset requested after ready", late });
  const targets = paths ?? pngs.filter((_, i) => i % total === index);
  const lifecyclePassed = samples === 3 && failures.length === 0;
  if (lifecyclePassed) {
    for (const target of targets) {
      const { view, held, allOthersFinished, released, finished } = await withLastImage(visit, seed, target, pngs);
      const phase = `delay ${target}`;
      delayedImages.push(target);
      checkFrame(phase, view);
      for (const reason of decodedFailures(view.images)) failures.push({ phase, reason });
      if (!(held && allOthersFinished && released && finished)) {
        failures.push({ phase, reason: `圖片尚未載入：${target}`, held, allOthersFinished, released, finished });
      }
    }
  }
  return [{ id: "V-READY", value: failures.length, threshold: 0,
    pass: lifecyclePassed && delayedImages.length === targets.length && failures.length === 0,
    detail: { samples, images: pngs.length, delayedImages, delayedMs: delay ? 3000 : 0, late: late.length, failures } }];
}
