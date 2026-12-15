import { withBrowser, performanceChecks } from "./browser.mjs";
import { blankThreshold, determinism, paletteAndBlank } from "./pixels.mjs";
import { flicker } from "./flicker.mjs";
import { verifyBrowserNetwork } from "./net-browser.mjs";
import { verifyRender, renderLimits } from "./render.mjs";
import { verifyReady } from "./ready.mjs";
import { combineSeeds } from "./seeds.mjs";

const tasks = [
  [verifyRender, { "V-RENDER": renderLimits, "V-LAYER": 0 }],
  [verifyReady, { "V-READY": 0 }],
  [determinism, { "V-DET": 0 }],
  [(visit, seed) => performanceChecks(visit, true, seed), { "V-FPS": 55, "V-FRAME": 12 }, 2],
  [paletteAndBlank, { "V-PALETTE": 0.005, "V-BLANK": blankThreshold }],
  [flicker, { "V-FLICKER": 0.004 }],
  [verifyBrowserNetwork, { "V-NET": 0 }, 2],
];

function failed(thresholds, error) {
  return Object.entries(thresholds).map(([id, threshold]) => ({
    id, threshold, pass: false, value: 0,
    detail: { samples: 0, element: "browser", t: 0, error: error.message.split("\n")[0] },
  }));
}

export async function runBrowserChecks(visit, seeds) {
  const results = [];
  for (const [run, thresholds, count] of tasks) {
    const runs = [];
    const tested = seeds.slice(0, count);
    for (const [index, seed] of tested.entries()) {
      let checks;
      try {
        checks = await run(visit, seed, { index, total: tested.length });
      } catch (error) {
        checks = failed(thresholds, error);
      }
      for (const check of checks) check.detail.seed = seed;
      runs.push(checks);
    }
    results.push(...combineSeeds(runs));
  }
  return results;
}

export async function browserSuite(staticNetwork, seeds) {
  let checks;
  try {
    checks = await withBrowser(visit => runBrowserChecks(visit, seeds));
  } catch (error) {
    checks = await runBrowserChecks(() => { throw error; }, seeds);
  }
  const network = checks.find(check => check.id === "V-NET");
  const browser = { ...network };
  network.pass = staticNetwork.pass && browser.pass;
  network.value += staticNetwork.value;
  network.detail = {
    samples: staticNetwork.detail.samples + network.detail.samples,
    static: staticNetwork, browser,
  };
  return checks;
}
