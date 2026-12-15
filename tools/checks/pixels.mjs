const frozen = "&t=137.25&frozen=1";
export const blankThreshold = 0.60;

// Read the actual destination rectangles, including the current canvas transform.
// Comparing only independent hashes would miss a repeatable reversal of cloud motion.
function observeClouds() {
  const original = CanvasRenderingContext2D.prototype.drawImage;
  window.cloudDraws = [];
  const offsets = new WeakMap();
  CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
    if (image.dataset?.draw === "cloud" && this.canvas.id === "frame") {
      const [x, y, width, height] = args.slice(-4);
      const center = new DOMPoint(x + width / 2, y + height / 2).matrixTransform(this.getTransform());
      window.cloudDraws.push({ x: center.x, offsets: offsets.get(image) ?? [] });
      offsets.delete(image);
    } else if (image.dataset?.draw === "cloud-mask" && this.canvas.dataset.draw === "cloud" && args.length === 2) {
      const positions = offsets.get(this.canvas) ?? [];
      positions.push(args[0] / image.width);
      offsets.set(this.canvas, positions);
    }
    return original.call(this, image, ...args);
  };
}

async function fingerprint(page, playing) {
  if (playing) await page.waitForTimeout(7000);
  return page.evaluate(async live => {
    const api = window.__animi;
    const before = api.probe().t;
    if (live) api.seek(137.25);
    const { core, clouds, t } = api.probe();
    const ctx = document.querySelector("#frame").getContext("2d");
    const pixels = ctx.getImageData(core.x, core.y, core.width, core.height).data;
    const draws = window.cloudDraws.slice(-clouds.length);
    const mismatch = clouds.find((cloud, i) => {
      const draw = draws[i];
      if (!draw || !(Math.abs(draw.x - core.x - cloud.x * core.width) < 0.01)) return true;
      return cloud.maskBlend.some((mask, index) => {
        const delta = draw.offsets[2 * index] - mask.x / cloud.width;
        return !(Math.abs(delta - Math.round(delta)) < 0.00001);
      });
    });
    const digest = await crypto.subtle.digest("SHA-256", pixels);
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    return { hash, t, before, element: mismatch?.id ?? "core", valid: !mismatch && clouds.length > 0 &&
      t === 137.25 && (!live || before >= 136.5) };
  }, playing);
}

export async function determinism(visit, seed) {
  const results = [];
  for (const live of [false, false, true]) {
    results.push(await visit("&seed=" + seed + (live ? "&t=130" : frozen),
      page => fingerprint(page, live), page => page.addInitScript(observeClouds)));
  }
  const value = results.filter(result => !result.valid || result.hash !== results[0].hash).length;
  return [{ id: "V-DET", pass: value === 0, value, threshold: 0, detail: { samples: results.length, results } }];
}

export async function paletteAndBlank(visit, seed) {
  const readings = await visit("&seed=" + seed + frozen, page => page.evaluate(() => {
    const api = window.__animi;
    const { events, cycle, palette, paperRGB, core, sealRect } = api.probe();
    const times = events.map(event => (event.t0 + event.t1) / 2);
    const slots = 12 - times.length;
    for (let i = 0; i < slots; i++) times.push(cycle.t0 + (i + 0.5) * (cycle.t1 - cycle.t0) / slots);
    const ctx = document.querySelector("#frame").getContext("2d");
    const luma = (r, g, b) => (0.2126*r + 0.7152*g + 0.0722*b) / 255;
    const limit = luma(...paperRGB) - 0.06;
    return times.map(t => {
      api.seek(t);
      const { data } = ctx.getImageData(core.x, core.y, core.width, core.height);
      let saturated = 0;
      let blank = 0;
      let samples = 0;
      for (let i = 0; i < data.length; i += 4) {
        const x = i/4 % core.width + core.x;
        const y = Math.floor(i/4 / core.width) + core.y;
        const r = data[i], g = data[i+1], b = data[i+2];
        if (luma(r, g, b) >= limit) blank++;
        if (x >= sealRect.x && x < sealRect.x + sealRect.width &&
            y >= sealRect.y && y < sealRect.y + sealRect.height) continue;
        samples++;
        const max = Math.max(r,g,b);
        if (max/255 > palette.valueThreshold && 1 - Math.min(r,g,b)/max > palette.saturationThreshold) saturated++;
      }
      return { t, element: "core", samples, saturated: saturated / samples, blank: blank * 4 / data.length };
    });
  }));
  const valid = readings.length === 12 && readings.every(row => row.samples > 0);
  const detail = { samples: readings.length, readings };
  const high = Math.max(...readings.map(row => row.saturated));
  const low = Math.min(...readings.map(row => row.blank));
  return [
    { id: "V-PALETTE", pass: valid && high < 0.005, value: high, threshold: 0.005, detail },
    { id: "V-BLANK", pass: valid && low >= blankThreshold, value: low, threshold: blankThreshold, detail },
  ];
}
