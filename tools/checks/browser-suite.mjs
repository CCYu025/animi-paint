import { withBrowser, performanceChecks } from "./browser.mjs";
import { determinism, paletteAndBlank } from "./pixels.mjs";
import { flicker } from "./flicker.mjs";
import { verifyBrowserNetwork } from "./net-browser.mjs";
import { verifyRender } from "./render.mjs";
import { combineSeeds } from "./seeds.mjs";

const tasks = [
  [verifyRender, { "V-RENDER": 0.01 }],
  [determinism, { "V-DET": 0 }],
  [(visit, seed) => performanceChecks(visit, true, seed), { "V-FPS": 55, "V-FRAME": 12 }],
  [paletteAndBlank, { "V-PALETTE": 0.005, "V-BLANK": 0.3 }],
  [flicker, { "V-FLICKER": 0.004 }],
  [verifyBrowserNetwork, { "V-NET": 0 }],
];

function failed(thresholds, error) {
  return Object.entries(thresholds).map(([id, threshold]) => ({
    id, threshold, pass: false, value: 0,
    detail: { samples: 0, element: "browser", t: 0, error: error.message.split("\n")[0] },
  }));
}

export async function browserSuite(staticNetwork) {
  let checks;
  try {
    checks = await withBrowser(async visit => {
      const results = [];
      for (const [run, thresholds] of tasks) {
        const runs = [];
        for (const seed of [1, 42]) {
          let checks;
          try {
            checks = await run(visit, seed);
          } catch (error) {
            checks = failed(thresholds, error);
          }
          for (const check of checks) check.detail.seed = seed;
          runs.push(checks);
        }
        results.push(...combineSeeds(runs));
      }
      return results;
    });
  } catch (error) {
    checks = tasks.flatMap(([, thresholds]) => failed(thresholds, error));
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
