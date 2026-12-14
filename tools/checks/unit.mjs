import { spawnSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, rmdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";

export function verifyUnit(root, reportDirectory) {
  const temp = mkdtempSync(join(reportDirectory, "unit-"));
  const tapFile = join(temp, "test.tap");
  const fd = openSync(tapFile, "w+");
  let result;
  let tap;
  try {
    const args = ["--test", "--experimental-test-isolation=none", "--test-reporter=tap"];
    result = spawnSync(process.execPath, args, { cwd: root, stdio: ["ignore", fd, "inherit"] });
    tap = readFileSync(tapFile, "utf8");
  } finally {
    closeSync(fd);
    unlinkSync(tapFile);
    rmdirSync(temp);
  }
  process.stdout.write(tap);
  const totals = (name) => Number(tap.match(new RegExp(`^# ${name} (\\d+)$`, "m"))?.[1] ?? 0);
  const samples = totals("tests");
  const passed = totals("pass");
  const failure = result.error?.code ?? result.signal ?? tap.match(/^not ok \d+ - (.+)$/m)?.[1];
  return { id: "V-UNIT", pass: samples > 0 && samples === passed && result.status === 0,
    value: samples - passed, threshold: 0, detail: { samples, passed, status: result.status,
      failure: failure ?? (samples ? undefined : "no tests reported") } };
}
