import { randomInt } from "node:crypto";
import { combineSeeds } from "./checks/seeds.mjs";
import { verifyWings, wingFrames } from "./checks/wings.mjs";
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
const thirdSeed = process.env.VERIFY_SEED === undefined ? randomInt(43, 2 ** 32) : Number(process.env.VERIFY_SEED);
if (!Number.isInteger(thirdSeed) || thirdSeed < 0 || thirdSeed >= 2 ** 32 || [1, 42].includes(thirdSeed)) {
  throw new Error("VERIFY_SEED must be a distinct unsigned 32-bit integer");
}
const seeds = [1, 42, thirdSeed];
console.log("Scan seeds", seeds.join(", "));
const scans = seeds.map(seed => {
  const scan = scanFrames(seed);
  return [...verifyMotion(scan), ...verifyWindAndSway(scan), verifyWings({ seed, frames: wingFrames(seed, scan.cycles) })];
});
const [assets, staticNetwork] = await Promise.all([verifyAssets(root), verifyStaticNetwork(root)]);
console.log("V-NET static", staticNetwork.pass ? "PASS" : "FAIL", staticNetwork.value);
const checks = [
  unit,
  ...combineSeeds(scans),
  assets,
  ...await browserSuite(staticNetwork, seeds),
];
const report = { pass: checks.every((check) => check.pass), checks };
await writeFile(new URL("report.json", reportDirectory), `${JSON.stringify(report, null, 2)}\n`);

for (const { id, pass, value } of checks) {
  console.log(`${id} ${pass ? "PASS" : "FAIL"} (${value})`);
}
process.exitCode = report.pass ? 0 : 1;
