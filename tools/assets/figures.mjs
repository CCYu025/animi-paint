import { canvas, crop, ink, load, polygon } from './raster.mjs';
import { figures } from './figure-cuts.mjs';

function patch(ctx, kind, length) {
  if (!kind) return;
  if (kind.endsWith('cloth')) {
    const near = kind.startsWith('near');
    ctx.fillStyle = near ? '#4f453b64' : '#53484145';
    ctx.beginPath();
    ctx.moveTo(-19, -12);
    ctx.bezierCurveTo(length*0.4, -23, length*0.76, -14, length+11, -8);
    ctx.lineTo(length+12, 10);
    ctx.bezierCurveTo(length*0.67, 15, length*0.32, 12, -19, 16);
    ctx.fill();
    ctx.strokeStyle = near ? '#332c245e' : '#332c2436';
    ctx.lineWidth = 2.7;
    ctx.beginPath();
    ctx.moveTo(-7, 8);
    ctx.quadraticCurveTo(length*0.66, 1, length+8, 7);
    ctx.stroke();
    return;
  }
  if (kind === 'sash') {
    ctx.fillStyle = '#66504595';
    ctx.beginPath();
    ctx.moveTo(-9, -9);
    ctx.bezierCurveTo(57, -16, 97, 14, 152, 6);
    ctx.quadraticCurveTo(182, 0, 201, -10);
    ctx.quadraticCurveTo(186, 11, 146, 20);
    ctx.bezierCurveTo(88, 28, 52, -4, -9, 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#382c2378';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(4, -6);
    ctx.bezierCurveTo(67, -11, 112, 26, 173, 4);
    ctx.stroke();
    return;
  }
  // The turned arm exposes this patch of robe during the stroke. The source
  // scan covers it with the sleeve, so paint the underlying fold separately.
  const boatman = kind.startsWith('boatman');
  ctx.fillStyle = boatman ? '#56463946' : '#5d514345';
  ctx.beginPath();
  ctx.moveTo(boatman ? 155 : -10, 34);
  ctx.bezierCurveTo(134, 47, 209, 67, 254, 46);
  ctx.bezierCurveTo(272, 29, 258, 12, 239, 12);
  ctx.closePath();
  ctx.fill();
}

function feathered(image, mask) {
  const cutout = canvas(image.width, image.height);
  const ctx = cutout.getContext('2d');
  ctx.filter = 'blur(4px)';
  polygon(ctx, mask);
  ctx.fill();
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-in';
  ctx.drawImage(image, 0, 0);
  return cutout;
}

export async function cutFigures(frame) {
  const pxPerUnit = 10000;
  const origin = [425, 550];
  const outputs = [];
  const rigs = {};
  const records = {};
  for (const [id, spec] of Object.entries(figures)) {
    const source = `assets/p04/${id}/_whole.png`;
    const scan = await load(source);
    if (scan.width !== spec.size[0] || scan.height !== spec.size[1]) throw new Error(`Unexpected source size for ${id}`);
    const wash = ink(scan, spec.color, 1.14);
    const world = frame.layers.filter(layer => layer.id.startsWith(spec.prefix)).map(layer => layer.element);
    const parts = {};
    const cutParts = {};
    for (const part of world) {
      const cut = spec.parts[part.id];
      const work = canvas(1420, 1150);
      const ctx = work.getContext('2d');
      ctx.translate(...origin);
      patch(ctx, cut.paint, part.length * pxPerUnit);
      let alignment = null;
      if (cut.joint) {
        const [dx, dy] = cut.tip.map((coordinate, axis) => coordinate - cut.joint[axis]);
        const along = part.length * pxPerUnit / Math.hypot(dx, dy);
        const sourceAxisRad = Math.atan2(dy, dx);
        ctx.scale(along, cut.across);
        ctx.rotate(-sourceAxisRad);
        ctx.translate(-cut.joint[0], -cut.joint[1]);
        ctx.drawImage(feathered(wash, cut.mask), 0, 0);
        alignment = { joint: cut.joint, tip: cut.tip, sourceAxisRad, stretch: [along, cut.across], mask: cut.mask, feather: 4 };
      }
      const result = crop(work, origin, pxPerUnit);
      const path = `assets/p04/${id}/${part.id}.png`;
      parts[part.id] = { path, ...result.info };
      cutParts[part.id] = {
        alignment, paint: cut.paint, sourceFrame: { joint: [part.x, part.y], tip: [part.tipX, part.tipY], worldDeg: part.worldDeg },
        crop: [result.crop[0] - origin[0], result.crop[1] - origin[1], ...result.crop.slice(2)],
      };
      outputs.push([path, result.png.toDataURL()]);
    }
    rigs[id] = { seed: frame.seed, t: frame.t, parts };
    records[id] = {
      source, sourceSize: spec.size, seed: frame.seed, t: frame.t, pxPerUnit, reviewer: 'pending',
      coordinates: 'Source pixel coordinates for alignment; crop is [left, top, width, height] in local pixels with joint [0, 0].',
      parts: cutParts,
    };
  }
  return { outputs, rigs, records };
}
