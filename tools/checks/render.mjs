import { readFile } from "node:fs/promises";
import { requiredLayers, sampleFrame, scheduleCycle } from "../../src/paintings/p04.mjs";
import { layerLimits, partLimits } from "./paint-pixels.mjs";
import { renderLimits } from "./render-observe.mjs";

export const renderThresholds = { "V-RENDER": renderLimits, "V-PART": partLimits, "V-LAYER": layerLimits };

const production = new URL("../../assets/", import.meta.url);
const fixtures = new URL("../../test/fixtures/", import.meta.url);

export function renderTimes(seed) {
  const { events } = scheduleCycle(seed, 0);
  const event = kind => events.find(item => item.kind === kind);
  const start = Math.max(event("flock").t0, event("boat").t0);
  const times = [1, 3, 5, 7].map(seconds => start + seconds);
  for (const kind of ["flock", "boat", "walk", "gust"]) {
    const { t0, t1 } = event(kind);
    times.push((t0 + t1) / 2);
  }
  return times;
}

async function manifest(dir) {
  return JSON.parse(await readFile(new URL("manifest.json", dir), "utf8"));
}

function serveFixtures(data, failedPath, status = 404) {
  return async page => {
    await page.route("**/assets/manifest.json", route => route.fulfill({ json: data }));
    for (const { path } of data.assets) {
      const body = await readFile(new URL(path, fixtures)).catch(error => {
        if (error.code !== "ENOENT") throw error;
        return null;
      });
      await page.route("**/assets/" + path, route => {
        if (!body) return route.fulfill({ status: 404 });
        if (path === failedPath) return route.fulfill({ status, contentType: "image/png", body: "invalid PNG" });
        return route.fulfill({ body, contentType: "image/png" });
      });
    }
  };
}

function summarize(rows, entries, times, fixtureMode) {
  const render = { samples: 0, failures: [] };
  const part = { samples: 0, enlarged: 0, markers: 0, elapsedMs: 0, failures: [], exemptions: [] };
  const layer = { samples: 0, elapsedMs: 0, failures: [], exemptions: [], paired: [], contributing: 0 };
  const coverage = new Map(requiredLayers.map(element => [element, {
    element, exemptions: 0, reasons: {}, contributions: 0,
  }]));
  layer.required = [...coverage.values()];
  const paths = new Set();
  for (const [i, row] of rows.entries()) {
    const t = times[i];
    render.samples += row.render.samples;
    render.failures.push(...row.render.failures);
    part.samples += row.part.samples;
    part.enlarged += row.part.enlarged;
    part.markers += row.part.markers;
    part.elapsedMs += row.partMs;
    part.failures.push(...row.part.failures.map(failure => ({ t, ...failure })));
    part.exemptions.push(...row.part.exemptions.map(exemption => ({ t, ...exemption })));
    for (const [, path] of row.bindings) paths.add(path);
    layer.samples += row.layer.length;
    layer.elapsedMs += row.layerMs;
    for (const result of row.layer) {
      const { element, total, outside, exemption } = result;
      if (result.initial) layer.paired.push({ t, ...result });
      const status = coverage.get(element) ?? { element, contributions: 0 };
      if (total && outside / total > layerLimits.outside) {
        layer.failures.push({ t, element, reason: "difference outside expected bounds", outside, total });
      }
      if (exemption) {
        layer.exemptions.push({ t, ...result });
        if (status.reasons) {
          status.exemptions++;
          status.reasons[exemption] = (status.reasons[exemption] ?? 0) + 1;
        }
      } else if (total) {
        status.contributions++;
      } else {
        status.requiredAt ??= t;
      }
      coverage.set(element, status);
    }
  }
  for (const status of coverage.values()) {
    if (status.contributions) layer.contributing++;
    else if (status.reasons) {
      layer.failures.push({ ...status, reason: "required layer has no non-exempt contribution" });
    }
    else if (status.requiredAt !== undefined) {
      layer.failures.push({ t: status.requiredAt, element: status.element, reason: "no visible contribution in any sample" });
    }
  }
  for (const { path } of entries) {
    if (!paths.has(path)) part.failures.push({ element: path, reason: "asset never bound in sampled frames" });
  }
  if (fixtureMode && !part.markers) part.failures.push({ reason: "no fixture markers sampled" });
  part.images = [...paths];
  layer.uniqueLayers = coverage.size;
  return { render, part, layer, times };
}

async function scan(visit, seed, times, data, fixtureMode) {
  const entries = data.assets.filter(({ painting }) => painting === "04");
  const rows = await visit("&seed=" + seed + "&frozen=1&trace=1", async page => {
    await page.evaluate(async ({ entries, fixtureMode }) => {
      const { prepare } = await import("/tools/checks/paint-page.mjs");
      window.inspectPainting = await prepare(entries, fixtureMode);
    }, { entries, fixtureMode });
    const results = [];
    for (const t of times) {
      const { layers } = sampleFrame(seed, t);
      results.push(await page.evaluate(input => window.inspectPainting(input), { t, layers }));
    }
    return results;
  }, fixtureMode ? serveFixtures(data) : undefined);
  return summarize(rows, entries, times, fixtureMode);
}

async function verifyLoadErrors(visit, seed, data) {
  const path = data.assets[0].path;
  const failures = [];
  for (const status of [404, 200]) {
    const result = await visit("&seed=" + seed + "&frozen=1", page => page.evaluate(async () => {
      const alert = document.querySelector("#asset-error");
      try {
        await window.__animi.ready;
        return { rejected: false };
      } catch (error) {
        return { rejected: true, error: error.message, alert: alert.textContent,
          visible: !alert.hidden && alert.getBoundingClientRect().height > 0,
          rendered: window.__animi.probe().frameCount ?? 0 };
      }
    }), serveFixtures(data, path, status), { waitForReady: false });
    if (!result.rejected || !result.visible || result.rendered !== 0 ||
        !result.alert.includes(path) || !result.error.includes(path)) {
      failures.push({ element: path, reason: "ready or error UI on failed image load", status, result });
    }
  }
  return failures;
}

export async function verifyRender(visit, seed) {
  const times = renderTimes(seed);
  const regular = await scan(visit, seed, times, await manifest(production), false);
  let regression;
  if (seed === 1) {
    const data = await manifest(fixtures);
    regression = await scan(visit, seed, [times[5], times[7]], data, true);
    regression.render.loadErrorCases = 2;
    regression.render.failures.push(...await verifyLoadErrors(visit, seed, data));
  }
  return Object.entries(renderThresholds).map(([id, threshold], index) => {
    const key = ["render", "part", "layer"][index];
    const normal = regular[key];
    const fixture = regression?.[key];
    const value = normal.failures.length + (fixture?.failures.length ?? 0);
    const samples = normal.samples + (fixture?.samples ?? 0);
    return { id, threshold, value, pass: value === 0 && normal.samples > 0 && (!fixture || fixture.samples > 0),
      detail: { seed, samples, production: { ...normal, times }, fixture: fixture && { ...fixture, times: regression.times } } };
  });
}
