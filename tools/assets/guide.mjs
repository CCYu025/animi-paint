import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { sampleFrame } from '../../src/paintings/p04.mjs';
import { startServer } from '../serve.mjs';

export const seed = 42;
export const time = 60;
export const base = sampleFrame(seed, time);
export const pineParts = frame => frame.layers.filter(layer => layer.id.startsWith('pine/')).map(layer => layer.element);

export async function withPage(run) {
  const server = await startServer(0);
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    await page.goto(`http://127.0.0.1:${server.address().port}/?p=04&seed=${seed}&t=${time}&frozen=1`);
    await page.evaluate(() => window.__animi.ready);
    return await run(page);
  } finally {
    try {
      await browser?.close();
    } finally {
      await new Promise(resolve => server.close(resolve));
    }
  }
}

export function writePng(path, dataURL) {
  return writeFile(new URL(`../../${path}`, import.meta.url), Buffer.from(dataURL.split(',')[1], 'base64'));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await mkdir(new URL('../../.verify/', import.meta.url), { recursive: true });
  await mkdir(new URL('../../assets/p04/pine/', import.meta.url), { recursive: true });
  await withPage(async page => {
    const guides = await page.evaluate(async ({ parts, seed, time }) => {
      const { sampleFrame } = await import('/src/paintings/p04.mjs');
      const { createPainter } = await import('/src/render/painting.mjs');
      const state = sampleFrame(seed, time);
      const { width, height } = window.__animi.probe().core;
      state.layers = state.layers.filter(layer => layer.draw !== 'seal');
      const crop = document.createElement('canvas');
      crop.width = width;
      crop.height = height;
      createPainter(state)(crop.getContext('2d'), state, { x: 0, y: 0, width, height });

      const guide = document.createElement('canvas');
      guide.width = guide.height = 1024;
      const ctx = guide.getContext('2d');
      const p = (x, y) => [(x + 0.025) * 1160, (y - 1.24) * 1160];
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, guide.width, guide.height);
      for (const [x, y, rx, ry, angle] of [
        [0.119, 1.563, 0.105, 0.038, -0.25], [0.737, 1.55, 0.125, 0.049, -0.14],
        [0.599, 1.405, 0.14, 0.055, 0.08], [0.419, 1.375, 0.11, 0.043, -0.11],
      ]) {
        ctx.fillStyle = '#dadbd1';
        ctx.beginPath();
        ctx.ellipse(...p(x, y), rx * 1160, ry * 1160, angle, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.lineCap = 'round';
      for (const part of parts) {
        const joint = p(part.x, part.y);
        const tip = p(part.tipX, part.tipY);
        ctx.strokeStyle = '#4a443a';
        ctx.lineWidth = part.draw === 'pine-needles' ? 2 : part.height * 1160;
        ctx.beginPath();
        ctx.moveTo(...joint);
        ctx.lineTo(...tip);
        ctx.stroke();
      }
      for (const part of parts) {
        const [x, y] = p(part.x, part.y);
        const [endX, endY] = p(part.tipX, part.tipY);
        ctx.strokeStyle = '#a74b3a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(endX, endY);
        ctx.stroke();
        ctx.fillStyle = '#a74b3a';
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '16px sans-serif';
        ctx.fillText(part.id, x + 8, y + 16);
      }
      return { crop: crop.toDataURL(), guide: guide.toDataURL(), width, height };
    }, { parts: pineParts(base), seed, time });
    await writePng('.verify/pine-composition.png', guides.crop);
    await writePng('assets/p04/pine/_guide.png', guides.guide);
    console.log(`probe().core: ${guides.width} × ${guides.height} (1280 × 800, DPR 1)`);
  });
}
