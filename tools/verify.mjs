import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { setTimeout } from "node:timers/promises";
import { startServer } from "./serve.mjs";

const root = new URL("../", import.meta.url);
const localHosts = new Set(["127.0.0.1", "localhost"]);

function failureSummary(action, error) {
  const code = error.code ?? error.name;
  return /^[A-Za-z0-9_]+$/.test(code) ? `${action} failed (${code})` : `${action} failed`;
}

function verifyUnit() {
  const result = spawnSync(process.execPath, ["--test"], { cwd: root, stdio: "inherit" });
  return {
    id: "V-UNIT",
    pass: result.status === 0,
    value: result.error ? failureSummary("Starting unit tests", result.error) : result.signal ?? result.status,
    threshold: 0,
  };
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

async function verifyNetwork() {
  let action = "Loading Playwright";
  try {
    const { chromium } = createRequire(import.meta.url)("playwright");
    action = "Starting local server";
    const server = await startServer(0);
    action = "Checking network requests in Chromium";
    const value = await countExternalRequests(chromium, server);
    return { id: "V-NET", pass: value === 0, value, threshold: 0 };
  } catch (error) {
    return { id: "V-NET", pass: false, value: failureSummary(action, error), threshold: 0 };
  }
}

const checks = [verifyUnit(), await verifyNetwork()];
const report = { pass: checks.every((check) => check.pass), checks };
const reportDirectory = new URL(".verify/", root);
await mkdir(reportDirectory, { recursive: true });
await writeFile(new URL("report.json", reportDirectory), `${JSON.stringify(report, null, 2)}\n`);

for (const { id, pass, value } of checks) {
  console.log(`${id} ${pass ? "PASS" : "FAIL"} (${value})`);
}
process.exitCode = report.pass ? 0 : 1;
