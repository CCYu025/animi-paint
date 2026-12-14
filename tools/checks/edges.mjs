import { withBrowser } from "./browser.mjs";

// Standalone diagnostic for the review frame. Count a step once at its strongest row/column.
const result = await withBrowser(visit => visit("&seed=42&t=150&frozen=1", page => page.evaluate(() => {
  const { core, t } = window.__animi.probe();
  const { x, y, width, height } = core;
  const ctx = document.querySelector("#frame").getContext("2d");
  const { data } = ctx.getImageData(x, y, width, height);
  const luma = new Float32Array(width * height);
  for (let i = 0; i < luma.length; i++) {
    luma[i] = 0.2126 * data[4*i] + 0.7152 * data[4*i+1] + 0.0722 * data[4*i+2];
  }
  const edges = [];
  function scan(axis, rows, columns, across, along) {
    function gradient(i) {
      return Math.abs(luma[i + across] - luma[i - across]);
    }
    for (let row = 2; row < rows - 2; row++) {
      let length = 0;
      for (let col = 0; col <= columns; col++) {
        const i = row * across + col * along;
        const delta = gradient(i);
        if (col < columns && delta >= 3 && delta > gradient(i - across) && delta >= gradient(i + across)) {
          length++;
        } else {
          if (length > width * 0.15) edges.push({ axis, row, start: col - length, length });
          length = 0;
        }
      }
    }
  }
  scan("horizontal", height, width, width, 1);
  scan("vertical", width, height, 1, width);
  return { t, width, count: edges.length, edges };
})));
console.log(JSON.stringify(result, null, 2));
