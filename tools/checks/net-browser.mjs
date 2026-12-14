import { createRequire } from "node:module";
import { setTimeout } from "node:timers/promises";
import { startServer } from "../serve.mjs";

const localHosts = new Set(["127.0.0.1", "localhost"]);

function failureSummary(action, error) {
  const code = error.code ?? error.name;
  return /^[A-Za-z0-9_]+$/.test(code) ? `${action} failed (${code})` : `${action} failed`;
}

async function countExternalRequests(chromium, server) {
  let browser;

  try {
    browser = await chromium.launch();
    const context = await browser.newContext({ serviceWorkers: "block" });
    let externalRequests = 0;
    context.on("request", (request) => {
      if (!localHosts.has(new URL(request.url()).hostname)) externalRequests += 1;
    });
    await context.route((url) => !localHosts.has(url.hostname), (route) => route.abort());

    const page = await context.newPage();
    const url = `http://127.0.0.1:${server.address().port}/`;
    await page.goto(url, { waitUntil: "load" });
    await setTimeout(1000);

    const menu = page.locator("#painting");
    for (const painting of ["02", "04", "09", "10", "scroll", "01"]) {
      await menu.selectOption(painting, { timeout: 5000 });
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    }
    await setTimeout(1000);
    return externalRequests;
  } finally {
    try {
      await browser?.close();
    } finally {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      });
    }
  }
}

export async function verifyBrowserNetwork() {
  let action = "Loading Playwright";
  try {
    const { chromium } = createRequire(import.meta.url)("playwright");
    action = "Starting local server";
    const server = await startServer(0);
    action = "Checking network requests in Chromium";
    const value = await countExternalRequests(chromium, server);
    return { id: "V-NET", pass: value === 0, value, threshold: 0, detail: { samples: 6 } };
  } catch (error) {
    return { id: "V-NET", pass: false, value: 0, threshold: 0, detail: { samples: 0, error: failureSummary(action, error) } };
  }
}
