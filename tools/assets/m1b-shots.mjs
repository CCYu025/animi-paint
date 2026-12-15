import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { withBrowser } from '../checks/browser.mjs';

const output = new URL('../../.verify/m1b-shots/', import.meta.url);
await mkdir(output, { recursive: true });
const start = new Date('2026-12-15T00:00:00Z');
await withBrowser(visit => visit('&seed=42&t=60', async page => {
  // Keep the actual playback path. Stop the test clock only at capture so
  // Chromium cannot advance one animation frame between seek and screenshot.
  await page.clock.pauseAt(new Date(start.getTime() + 10000));
  for (const t of [60, 84, 116.5, 136.8, 150, 194.5]) {
    const actual = await page.evaluate(t => {
      window.__animi.seek(t);
      const { t: time, frameCount, fallbacks } = window.__animi.probe();
      return { time, frameCount, fallbacks };
    }, t);
    assert.equal(actual.time, t);
    assert.ok(actual.frameCount > 1);
    assert.deepEqual(actual.fallbacks, []);
    await page.screenshot({ path: fileURLToPath(new URL(`t-${t}.png`, output)) });
    assert.equal(await page.evaluate(() => window.__animi.probe().t), t);
  }
}, page => page.clock.install({ time: start })));
console.log('6 live-page captures at 1280 × 800, DPR 1');
