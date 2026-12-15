import { readFile } from 'node:fs/promises';
import { createWind } from '../../src/core/wind.mjs';
import { degrees, radians } from '../../src/core/math.mjs';
import { worldTransforms } from '../../src/core/rig.mjs';
import { pineRig } from '../../src/nature/pine.mjs';
import { sampleFrame } from '../../src/paintings/p04.mjs';
import { base, pineParts, seed, time, withPage, writePng } from './guide.mjs';

const setup = JSON.parse(await readFile(new URL('../../assets/p04/anchors.json', import.meta.url)));
const baseParts = pineParts(base);
const partById = new Map(baseParts.map(part => [part.id, part]));
const wind = createWind({ seed, dir: base.wind.dir });
const event = base.events.find(({ kind, t0 }) => kind === 'gust' && t0 > 140);
const gust = wind.gustsBetween(event.t0 - 1, event.t1).find(({ id }) => id === event.id);
// p04 reports wind at x = 0.5. Derive its travel delay from the four-second sweep.
const peak = gust.t0 + gust.rise + 2;

function sampled(label, t) {
  const frame = sampleFrame(seed, t);
  return { label, detail: `t = ${t.toFixed(3)} s   |   wind = ${frame.wind.strength.toFixed(3)}`, parts: pineParts(frame) };
}

function stress(offset) {
  const angles = Object.fromEntries(pineRig.parts.map(({ id, parent }) => {
    const parentDeg = partById.get(parent)?.worldDeg ?? 0;
    return [id, radians(partById.get(id).worldDeg - parentDeg + offset)];
  }));
  const { x, y, scale } = partById.get('trunk');
  const transforms = worldTransforms(pineRig, angles, [x, y], scale);
  const parts = baseParts.map(part => {
    const { angle, ...points } = transforms[part.id];
    return { ...part, ...points, worldDeg: degrees(angle) };
  });
  return {
    label: `Stress ${offset > 0 ? '+' : '−'}10°`,
    detail: 'All 13 local angles offset together from t = 60 s',
    detailLeft: Math.min(0, offset * 2),
    parts,
  };
}

const poses = [
  sampled('Breeze', 49), sampled('Breeze', 56), sampled('Breeze • baseline', time),
  sampled('Gust • rise', peak - 0.62), sampled('Gust • peak at x = 0.5', peak), sampled('Gust • fall', peak + 2.3),
  stress(-10), stress(10),
];

await withPage(async page => {
  const images = await page.evaluate(async ({ setup, poses, seed, time }) => {
    const { sampleFrame } = await import('/src/paintings/p04.mjs');
    const { createPainter } = await import('/src/render/painting.mjs');
    const frame = sampleFrame(seed, time);
    frame.layers = frame.layers.filter(({ draw }) => ['paper', 'cliff'].includes(draw));
    // createPainter also initializes the unused procedural layers from the complete frame.
    const paint = createPainter(sampleFrame(seed, time));
    const { width, height } = window.__animi.probe().core;
    const paper = `rgb(${frame.paperRGB.join(',')})`;
    const sprites = await Promise.all(Object.entries(setup.parts).map(async ([id, entry]) => {
      const img = new Image();
      img.src = '/' + entry.path;
      await img.decode();
      return [id, img];
    }));
    const imagesById = new Map(sprites);
    const canvas = (width, height) => {
      const element = document.createElement('canvas');
      element.width = width;
      element.height = height;
      return element;
    };
    const joints = ['#235b58', '#844533', '#416284', '#75517c', '#415e30'];
    const family = id => ['trunk', 'left', 'middle', 'upper', 'crown'].indexOf(id.split('-')[0]);
    const preview = (parts, zoom, top = 0, bottom = height, annotate = false, left = 0) => {
      const image = canvas(width * zoom, (bottom - top) * zoom);
      const ctx = image.getContext('2d');
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, image.width, image.height);
      paint(ctx, frame, { x: -left * zoom, y: -top * zoom, width: width * zoom, height: height * zoom });
      for (const part of parts) {
        const entry = setup.parts[part.id];
        const sprite = imagesById.get(part.id);
        const scale = width * zoom / entry.pxPerUnit;
        ctx.save();
        ctx.translate((part.x * width - left) * zoom, (part.y * width - top) * zoom);
        ctx.rotate(part.worldDeg * Math.PI / 180);
        ctx.scale(scale, scale);
        ctx.drawImage(sprite, -sprite.width * entry.anchor[0], -sprite.height * entry.anchor[1]);
        ctx.restore();
      }
      if (annotate) {
        for (const [index, part] of parts.entries()) {
          const x = part.x * width * zoom;
          const y = (part.y * width - top) * zoom;
          ctx.strokeStyle = '#fff9ec';
          ctx.fillStyle = joints[family(part.id)];
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, 4, 0, 2 * Math.PI);
          ctx.fill();
          ctx.stroke();
          ctx.font = 'bold 12px sans-serif';
          ctx.strokeText(`${index + 1}`, x + 7, y - 6);
          ctx.fillText(`${index + 1}`, x + 7, y - 6);
        }
      }
      return image;
    };
    const top = 250;
    const bottom = 464;
    const zoom = 4;
    const pad = 22;
    const title = (ctx, text, x, y, size = 19, color = '#302a22') => {
      ctx.fillStyle = color;
      ctx.font = `${size}px sans-serif`;
      ctx.fillText(text, x, y);
    };
    const board = (w, h) => {
      const image = canvas(w, h);
      const ctx = image.getContext('2d');
      ctx.fillStyle = '#f8f5ee';
      ctx.fillRect(0, 0, w, h);
      return [image, ctx];
    };

    const baseline = poses[2].parts;
    const detailX = 2 * pad + width;
    const legendX = detailX + width * zoom + pad;
    const [contact, cc] = board(legendX + 158, 80 + zoom * (bottom - top) + pad);
    title(cc, 'P04  |  Pine assembly  |  Seed 42, t = 60 s', pad, 29, 22);
    title(cc, `1×  •  ${width} × ${height} core`, pad, 59, 15);
    title(cc, '4×  •  baseline joints', detailX, 59, 15);
    cc.drawImage(preview(baseline, 1), pad, 73);
    cc.drawImage(preview(baseline, zoom, top, bottom, true), detailX, 73);
    for (const [index, part] of baseline.entries()) {
      title(cc, `${String(index + 1).padStart(2, '0')}   ${part.id}`, legendX, 92 + index * 25, 14, joints[family(part.id)]);
    }

    const cellW = width * (1 + zoom) + 3 * pad;
    const cellH = 86 + zoom * (bottom - top);
    const [rotate, rc] = board(cellW * 2, 57 + cellH * 4);
    title(rc, 'P04  |  Pine movement  |  Seed 42  •  1× and 4× at each pose', pad, 31, 22);
    for (const [index, pose] of poses.entries()) {
      const x = index % 2 * cellW + pad;
      const y = 52 + Math.floor(index / 2) * cellH;
      title(rc, pose.label, x, y + 20);
      title(rc, pose.detail, x, y + 41, 14);
      rc.drawImage(preview(pose.parts, 1, top, bottom), x, y + 53);
      rc.drawImage(preview(pose.parts, zoom, top, bottom, false, pose.detailLeft), x + width + pad, y + 53);
    }

    const swatchW = 493;
    const rowH = 162;
    const [swatches, sc] = board(3 * swatchW + 4 * pad, 60 + rowH * sprites.length + pad);
    const backgrounds = [['White', '#fff'], ['Dark', '#5e5750'], ['Paper', paper]];
    for (const [column, [label, fill]] of backgrounds.entries()) {
      const x = pad + column * (swatchW + pad);
      title(sc, label, x, 37);
      for (const [index, [id, sprite]] of sprites.entries()) {
        const y = 53 + rowH * index;
        sc.fillStyle = fill;
        sc.fillRect(x, y, swatchW, rowH - 3);
        title(sc, id, x + 12, y + 20, 13, column === 1 ? '#fff9ec' : '#302a22');
        const scale = Math.min((swatchW - 24) / sprite.width, (rowH - 30) / sprite.height, 1);
        const w = sprite.width * scale;
        const h = sprite.height * scale;
        sc.drawImage(sprite, x + (swatchW - w) / 2, y + 24 + (rowH - 28 - h) / 2, w, h);
      }
    }
    return { contact: contact.toDataURL(), rotate: rotate.toDataURL(), swatches: swatches.toDataURL() };
  }, { setup, poses, seed, time });
  await writePng('assets/p04/pine/_contact.png', images.contact);
  await writePng('assets/p04/pine/_rotate-test.png', images.rotate);
  await writePng('assets/p04/pine/_ink-check.png', images.swatches);
});
for (const { label, detail } of poses) console.log(label, detail);
