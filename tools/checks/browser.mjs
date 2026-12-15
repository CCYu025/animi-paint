import { createRequire } from "node:module";
import { startServer } from "../serve.mjs";

function readyDeadline() {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("04 did not become ready within 12 s")), 12000);
  });
  return Promise.race([window.__animi.ready, timeout]).finally(() => clearTimeout(timer));
}

export async function withBrowser(run, large = false) {
  const { chromium } = createRequire(import.meta.url)("playwright");
  const server = await startServer(0);
  let browser;
  try {
    browser = await chromium.launch();
    const url = "http://127.0.0.1:" + server.address().port + "/?p=04";
    const viewport = large ? { width: 2560, height: 1440 } : { width: 1280, height: 800 };
    async function visit(query, inspect, prepare, { waitForReady = true } = {}) {
      const context = await browser.newContext({
        viewport, deviceScaleFactor: large ? 2 : 1, serviceWorkers: "block",
      });
      try {
        const external = [];
        const start = Date.now();
        const outside = url => !["localhost", "127.0.0.1"].includes(url.hostname);
        context.on("request", request => {
          const target = new URL(request.url());
          if (outside(target)) external.push({ element: target.host, t: (Date.now() - start) / 1000 });
        });
        await context.route(outside, route => route.abort());
        const page = await context.newPage();
        await prepare?.(page);
        await page.goto(url + query, { waitUntil: "domcontentloaded" });
        if (waitForReady) await page.evaluate(readyDeadline);
        return await inspect(page, external);
      } finally {
        await context.close();
      }
    }
    return await run(visit);
  } finally {
    try {
      await browser?.close();
    } finally {
      await new Promise(resolve => server.close(resolve));
    }
  }
}

export async function performanceChecks(visit, retry = true, seed = 1) {
  const attempts = [];
  async function measure() {
    return visit("&seed=" + seed, page => page.evaluate(() => new Promise(resolve => {
      const api = window.__animi;
      let warmup;
      let start;
      let baseline;
      let frames = 0;
      function sample(now) {
        warmup ??= now;
        if (now - warmup >= 2000) {
          if (start === undefined) {
            start = now;
            baseline = api.probe();
          } else {
            frames++;
          }
          if (now - start >= 10000) {
            const last = api.probe();
            const count = last.frameCount - baseline.frameCount;
            const times = count > 0 ? api.renderTimes().slice(-count) : [];
            const worst = times.indexOf(Math.max(...times));
            const sorted = times.slice().sort((a, b) => a - b);
            resolve({
              fps: frames * 1000 / (now - start), frames, samples: times.length,
              p95: sorted[Math.ceil(times.length * 0.95) - 1] ?? 0,
              t: baseline.t, t1: last.t, element: "04", worstFrame: worst,
              playing: last.t - baseline.t >= 9.8 && count >= frames - 1,
            });
            return;
          }
        }
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    })));
  }
  attempts.push(await measure());
  if (retry && attempts[0].fps < 55) attempts.push(await measure());
  const best = attempts.reduce((a, b) => a.fps >= b.fps ? a : b);
  const valid = best.playing && best.samples > 0;
  return [
    { id: "V-FPS", value: best.fps, threshold: 55, pass: valid && best.fps >= 55,
      detail: { samples: best.frames, attempts } },
    { id: "V-FRAME", value: best.p95, threshold: 12, pass: valid && best.p95 <= 12, detail: best },
  ];
}
