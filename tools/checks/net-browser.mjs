import { setTimeout } from "node:timers/promises";

export async function verifyBrowserNetwork(visit, seed) {
  return visit("&seed=" + seed, async (page, external) => {
    const initial = await page.evaluate(() => window.__animi.probe().t);
    await setTimeout(15000);
    const final = await page.evaluate(() => window.__animi.probe().t);
    const paintings = ["02", "01", "09", "10", "scroll", "04"];
    const failures = [];
    for (const painting of paintings) {
      await page.selectOption("#painting", painting, { timeout: 5000 });
      const active = await page.evaluate(() => new Promise(resolve => {
        requestAnimationFrame(() => resolve(window.__animi.probe().painting));
      }));
      if (active !== painting) failures.push({ t: final, element: painting });
    }
    await setTimeout(250);
    return [{ id: "V-NET", pass: !external.length && !failures.length && final - initial >= 14.5,
      value: external.length, threshold: 0,
      detail: { samples: paintings.length, t: initial, t1: final, element: "04", external, failures } }];
  });
}
