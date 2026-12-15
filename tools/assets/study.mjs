import { mkdir } from 'node:fs/promises';
import { base, withPage, writePng } from './guide.mjs';

const specs = {
  literatus: { box: [0.267, 1.892, 0.075, 0.101], scale: 10000, prefix: 'literatus/' },
  boatman: { box: [0.452, 2.015, 0.071, 0.125], scale: 9500, prefix: 'boat/' },
  cliff: { box: [0, 1.86, 0.42, 0.54], scale: 2000, layer: 'cliff' },
  'ridge-far': { box: [0, 1.36, 1, 0.33], scale: 1200, layer: 'far-ridge' },
  'ridge-near': { box: [0, 1.40, 1, 0.33], scale: 1200, layer: 'near-ridge' },
  boat: { box: [-0.074, -0.036, 0.148, 0.054], scale: 8000, layer: 'boat' },
};

await mkdir(new URL('../../.verify/', import.meta.url), { recursive: true });
await withPage(async page => {
  const guides = await page.evaluate(async ({ specs, base }) => {
    const { createPainter } = await import('/src/render/painting.mjs');
    const painter = createPainter(base);
    return Object.entries(specs).map(([id, { box, scale, prefix, layer }]) => {
      const [x, y, w, h] = box;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const layers = base.layers.filter(item => prefix ? item.id.startsWith(prefix) : item.id === layer);
      if (id === 'boat') {
        const boat = layers[0].element;
        painter(ctx, { ...base, layers: [{ ...layers[0], element: { ...boat, x: 0.5, y: 1, angleDeg: 0 } }] },
          { x: -(x + 0.5) * scale, y: -(y + 1) * scale, width: scale, height: 2.4 * scale });
      } else {
        const core = { x: -x * scale, y: -y * scale, width: scale, height: 2.4 * scale };
        painter(ctx, { ...base, layers }, core);
        if (prefix) {
          const toPx = (wx, wy) => [(wx - x) * scale, (wy - y) * scale];
          ctx.lineWidth = 3;
          ctx.strokeStyle = ctx.fillStyle = '#9f4d3f';
          for (const { element } of layers) {
            const joint = toPx(element.x, element.y);
            ctx.beginPath();
            ctx.moveTo(...joint);
            ctx.lineTo(...toPx(element.tipX, element.tipY));
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(...joint, 5, 0, 2 * Math.PI);
            ctx.fill();
          }
        }
      }
      return [id, canvas.toDataURL()];
    });
  }, { specs, base });
  for (const [id, png] of guides) await writePng(`.verify/p04-${id}-guide.png`, png);
});
