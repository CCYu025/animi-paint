import assert from "node:assert/strict";
import { test } from "node:test";
import { peakAboveThree } from "../tools/checks/flicker.mjs";

test("47 Hz sampling detects both 5 Hz and aliased 30 Hz flicker over a linear trend", () => {
  for (const [hz, frequency] of [[5, 5], [30, 17]]) {
    const values = Array.from({ length: 470 }, (_, i) =>
      0.3 + i / 1000 + 0.006 * Math.sin(2 * Math.PI * hz * i / 47));
    const peak = peakAboveThree(values);
    assert.equal(peak.frequency, frequency);
    assert.ok(Math.abs(peak.amplitude - 0.006) < 0.00001);
  }
});
