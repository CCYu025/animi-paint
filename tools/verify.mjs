import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { verifyAssets } from "./checks/assets.mjs";
import { browserSuite } from "./checks/browser-suite.mjs";
import { scanFrames } from "./checks/frame-scan.mjs";
import { verifyMotion } from "./checks/motion.mjs";
import { verifyStaticNetwork } from "./checks/net-static.mjs";
import { verifyUnit } from "./checks/unit.mjs";
import { verifyWindAndSway } from "./checks/wind-sway.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const reportDirectory = new URL("../.verify/", import.meta.url);
await mkdir(reportDirectory, { recursive: true });
const unit = verifyUnit(root, fileURLToPath(reportDirectory));
const scan = scanFrames();
const [assets, staticNetwork] = await Promise.all([verifyAssets(root), verifyStaticNetwork(root)]);
console.log("V-NET static", staticNetwork.pass ? "PASS" : "FAIL", staticNetwork.value);
const checks = [
  unit,
  ...verifyMotion(scan),
  ...verifyWindAndSway(scan),
  assets,
  ...await browserSuite(staticNetwork),
];
const report = { pass: checks.every((check) => check.pass), checks };
await writeFile(new URL("report.json", reportDirectory), `${JSON.stringify(report, null, 2)}\n`);

for (const { id, pass, value } of checks) {
  console.log(`${id} ${pass ? "PASS" : "FAIL"} (${value})`);
}
process.exitCode = report.pass ? 0 : 1;
