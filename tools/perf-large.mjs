import { performanceChecks, withBrowser } from "./checks/browser.mjs";

try {
  const checks = await withBrowser(visit => performanceChecks(visit, false), true);
  for (const { id, value } of checks) console.log(id, value);
} catch (error) {
  console.error(error.message.split("\n")[0]);
  process.exitCode = 1;
}
