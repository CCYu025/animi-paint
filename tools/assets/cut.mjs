import { writeFile } from 'node:fs/promises';
import { readFile } from 'node:fs/promises';
import { base, pineParts, seed, time, withPage, writePng } from './guide.mjs';
import { cuts, sourceSize } from './pine-cuts.mjs';

const pxPerUnit = 1160;
const padding = 6;
const source = 'assets/p04/pine/_whole.png';
const parts = pineParts(base);
const path = id => `assets/p04/pine/${id}.png`;
const writeJSON = (path, data) => writeFile(new URL(`../../${path}`, import.meta.url), `${JSON.stringify(data, null, 2)}\n`);

await withPage(async page => {
  const result = await page.evaluate(async ({ parts, cuts, sourceSize, pxPerUnit, padding, source }) => {
    const makeCanvas = (width, height) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      return canvas.getContext('2d', { willReadFrequently: true });
    };
    const input = new Image();
    input.src = '/' + source;
    await input.decode();
    const { width, height } = input;
    if (width !== sourceSize[0] || height !== sourceSize[1]) {
      throw new Error(`Source size ${width} × ${height} differs from the cut calibration`);
    }
    const original = makeCanvas(width, height);
    original.drawImage(input, 0, 0);
    const photo = original.getImageData(0, 0, width, height);

    // Estimate the matte from an empty margin. Recover ink density continuously;
    // pale wash and dry-brush gaps survive as partial alpha.
    const border = [[], [], []];
    for (let y = 0; y < height; y += 5) {
      for (const x of [4, width - 5]) {
        for (let channel = 0; channel < 3; channel++) {
          border[channel].push(photo.data[(y * width + x) * 4 + channel]);
        }
      }
    }
    const paperRGB = border.map(values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]);
    const inkRGB = [30, 27, 23];
    const opacity = new Float32Array(width * height);
    for (let pixel = 0; pixel < opacity.length; pixel++) {
      const index = pixel * 4;
      const density = Math.max(...paperRGB.map((paper, channel) =>
        (paper - photo.data[index + channel]) / (paper - inkRGB[channel])));
      opacity[pixel] = Math.min(1, Math.max(0, density)) * photo.data[index + 3] / 255;
    }

    function interpolate(value, knots, from, to) {
      let i = knots.findIndex((point, index) => index > 0 && value <= point[from]);
      if (i < 0) i = knots.length - 1;
      const a = knots[i - 1];
      const b = knots[i];
      return a[to] + (b[to] - a[to]) * (value - a[from]) / (b[from] - a[from]);
    }

    // Sample the source alpha at pixel centers so the rotation also antialiases
    // light marks and tapers at the cut edges.
    function sampleAlpha(data, x, y) {
      const left = Math.floor(x - 0.5);
      const top = Math.floor(y - 0.5);
      if (left < 0 || top < 0 || left >= width - 1 || top >= height - 1) return 0;
      const dx = x - 0.5 - left;
      const dy = y - 0.5 - top;
      const i = top * width + left;
      const a = data[i] * (1 - dx) + data[i + 1] * dx;
      const b = data[i + width] * (1 - dx) + data[i + width + 1] * dx;
      return (a * (1 - dy) + b * dy) * 255;
    }

    function drawRepairs(ctx, repairs) {
      ctx.fillStyle = `rgb(${inkRGB.join(',')})`;
      for (const repair of repairs) {
        const [start, ...segments] = repair.path;
        ctx.globalAlpha = repair.alpha;
        ctx.beginPath();
        ctx.moveTo(...start);
        for (const segment of segments) {
          if (segment.length === 2) ctx.lineTo(...segment);
          else ctx.bezierCurveTo(...segment);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function leafGraft(ctx, scan) {
      // Run a new bowed bough toward the main tree. Its painted needle fans
      // are interspersed with two softly masked tips sampled from the ink scan.
      const ink = `rgb(${inkRGB.join(',')})`;
      ctx.fillStyle = ink;
      ctx.globalAlpha = 0.53;
      ctx.beginPath();
      ctx.moveTo(12, 4);
      ctx.bezierCurveTo(46, 43, 42, 82, 29, 111);
      ctx.bezierCurveTo(16, 143, 3, 147, 4, 173);
      ctx.bezierCurveTo(5, 195, -1, 220, -19, 241);
      ctx.bezierCurveTo(-3, 213, 0, 190, 0, 173);
      ctx.bezierCurveTo(-5, 153, 13, 135, 22, 108);
      ctx.bezierCurveTo(35, 81, 38, 46, 9, 6);
      ctx.closePath();
      ctx.fill();
      const fans = [[35, 55, 27, 0.2], [33, 87, 29, -0.8], [24, 112, 34, 0.3], [37, 126, 25, 0.4],
        [13, 155, 31, -0.5], [17, 178, 23, 0.6], [-4, 188, 25, 1.7], [5, 206, 23, 0.5], [-13, 231, 18, 0.85]];
      for (const [index, [x, y, radius, heading]] of fans.entries()) {
        for (let i = 0; i < 17; i++) {
          const a = heading + (i - 8) * 0.16;
          const reach = radius * (0.65 + 0.36 * Math.sin(index + i * 1.41) ** 2);
          ctx.globalAlpha = 0.14 + 0.35 * Math.sin(index * 1.6 + i * 2.3) ** 2;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(a);
          ctx.beginPath();
          ctx.moveTo(-1, -0.55);
          ctx.quadraticCurveTo(reach * 0.44, -2.8, reach, -3);
          ctx.quadraticCurveTo(reach * 0.46, 0.1, -1, 0.55);
          ctx.fill();
          ctx.restore();
        }
      }
      for (const [x, y, angle, alpha] of [[51, 64, 1.05, 0.83], [47, 106, 1.53, 0.92], [28, 154, 1.55, 0.76], [10, 204, 1.76, 0.65]]) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        ctx.rotate(angle);
        const dab = makeCanvas(87, 79);
        const fade = dab.createRadialGradient(43, 38, 15, 43, 38, 38);
        fade.addColorStop(0, '#000');
        fade.addColorStop(1, '#0000');
        dab.fillStyle = fade;
        dab.fillRect(0, 0, 87, 79);
        dab.globalCompositeOperation = 'source-in';
        dab.drawImage(scan, 96, 417, 205, 113, 0, 0, 87, 79);
        ctx.drawImage(dab.canvas, -43, -39);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    function inkBounds(pixels) {
      let xMin = pixels.width;
      let yMin = pixels.height;
      let xMax = -1;
      let yMax = -1;
      for (let y = 0; y < pixels.height; y++) {
        for (let x = 0; x < pixels.width; x++) {
          if (pixels.data[(y * pixels.width + x) * 4 + 3] === 0) continue;
          xMin = Math.min(xMin, x);
          yMin = Math.min(yMin, y);
          xMax = Math.max(xMax, x);
          yMax = Math.max(yMax, y);
        }
      }
      return [xMin, yMin, xMax - xMin + 1, yMax - yMin + 1];
    }

    const output = [];
    for (const part of parts) {
      const cut = cuts[part.id];
      const { joint, end, mask, feather, crossScale = 1, pins = [], repairs = [], endFade, rootFade, canopy } = cut;
      const sourceAngle = Math.atan2(end[1] - joint[1], end[0] - joint[0]);
      const cos = Math.cos(sourceAngle);
      const sin = Math.sin(sourceAngle);
      const worldAngle = part.worldDeg * Math.PI / 180;
      const project = ([x, y]) => {
        const dx = x - joint[0];
        const dy = y - joint[1];
        return [dx * cos + dy * sin, -dx * sin + dy * cos];
      };
      const knots = [[0, 0, 0], ...pins.map(({ id, source }) => {
        const child = parts.find(candidate => candidate.id === id);
        const localX = ((child.x - part.x) * Math.cos(worldAngle) + (child.y - part.y) * Math.sin(worldAngle)) * pxPerUnit;
        return [localX, ...project(source)];
      }), [part.length * pxPerUnit, ...project(end)]];
      if (knots.slice(1).some((point, i) => point[0] <= knots[i][0] || point[1] <= knots[i][1])) {
        throw new Error(`Overlapping projection knots for ${part.id}`);
      }

      const matte = makeCanvas(width, height);
      matte.filter = `blur(${feather}px)`;
      matte.beginPath();
      matte.moveTo(...mask[0]);
      for (const point of mask.slice(1)) matte.lineTo(...point);
      matte.closePath();
      matte.fill();
      const maskData = matte.getImageData(0, 0, width, height).data;
      const maskedOpacity = opacity.map((alpha, index) => alpha * maskData[index * 4 + 3] / 255);

      const projectedMask = mask.map(project);
      const [uMin, uMax] = [Math.min(...projectedMask.map(([u]) => u)), Math.max(...projectedMask.map(([u]) => u))];
      const extentY = Math.max(...projectedMask.map(([, v]) => Math.abs(v))) + Math.max(...knots.map(([, , v]) => Math.abs(v)));
      const paintPoints = repairs.flatMap(({ path }) => path.flatMap(segment => {
        const points = [];
        for (let i = 0; i < segment.length; i += 2) points.push(segment.slice(i, i + 2));
        return points;
      }));
      const left = Math.floor(Math.min(0, interpolate(uMin, knots, 1, 0), ...paintPoints.map(([x]) => x))) - 40;
      const right = Math.ceil(Math.max(interpolate(uMax, knots, 1, 0), ...paintPoints.map(([x]) => x))) + 40;
      const top = Math.floor(Math.min(-extentY * crossScale, ...paintPoints.map(([, y]) => y))) - 40;
      const bottom = Math.ceil(Math.max(extentY * crossScale, ...paintPoints.map(([, y]) => y))) + 40;
      const brush = makeCanvas(right - left, bottom - top);
      const raster = brush.createImageData(right - left, bottom - top);
      for (let x = 0; x < raster.width; x++) {
        const localX = x + left + 0.5;
        const fade = endFade ? Math.max(0, Math.min(1, (endFade[1] - localX) / (endFade[1] - endFade[0]))) : 1;
        const u = interpolate(localX, knots, 0, 1);
        const centerV = interpolate(localX, knots, 0, 2);
        for (let y = 0; y < raster.height; y++) {
          const v = centerV + (y + top + 0.5) / crossScale;
          const sourceX = joint[0] + u * cos - v * sin;
          const sourceY = joint[1] + u * sin + v * cos;
          const index = (y * raster.width + x) * 4;
          raster.data.set(inkRGB, index);
          raster.data[index + 3] = fade * sampleAlpha(maskedOpacity, sourceX, sourceY);
        }
      }
      brush.putImageData(raster, 0, 0);
      brush.translate(-left, -top);
      drawRepairs(brush, repairs);

      const pixels = brush.getImageData(0, 0, raster.width, raster.height);
      const [xMin, yMin, inkWidth, inkHeight] = inkBounds(pixels);
      if (inkWidth <= 0 || inkHeight <= 0) throw new Error(`Empty cut for ${part.id}`);
      const sourceCrop = [left + xMin - padding, top + yMin - padding, inkWidth + padding * 2, inkHeight + padding * 2];
      const crop = canopy ? sourceCrop.map(value => value * canopy.canvasScale) : sourceCrop;
      const sprite = makeCanvas(crop[2], crop[3]);
      sprite.translate(-crop[0], -crop[1]);
      if (canopy) {
        const scan = makeCanvas(width, height);
        if (canopy.graft) {
          const inkScan = scan.createImageData(width, height);
          for (let i = 0; i < opacity.length; i++) {
            inkScan.data.set(inkRGB, i * 4);
            inkScan.data[i * 4 + 3] = opacity[i] * 255;
          }
          scan.putImageData(inkScan, 0, 0);
          leafGraft(sprite, scan.canvas);
        }
        sprite.drawImage(brush.canvas, left * canopy.scale[0], top * canopy.scale[1],
          brush.canvas.width * canopy.scale[0], brush.canvas.height * canopy.scale[1]);
      } else {
        sprite.drawImage(brush.canvas, left, top);
      }
      if (rootFade) {
        const fade = sprite.createLinearGradient(rootFade[0], 0, rootFade[1], 0);
        fade.addColorStop(0, '#0000');
        fade.addColorStop(0.48, '#0005');
        fade.addColorStop(1, '#000');
        sprite.globalCompositeOperation = 'destination-in';
        sprite.fillStyle = fade;
        sprite.fillRect(...crop);
      }
      if (canopy?.edgeFade) {
        const fade = sprite.createLinearGradient(0, canopy.edgeFade[0], 0, canopy.edgeFade[1]);
        fade.addColorStop(0, '#0004');
        fade.addColorStop(1, '#000');
        sprite.globalCompositeOperation = 'destination-in';
        sprite.fillStyle = fade;
        sprite.fillRect(...crop);
      }
      const inkBox = inkBounds(sprite.getImageData(0, 0, crop[2], crop[3]));
      const [ix, iy, iw, ih] = inkBox;
      const anchor = [-crop[0] / crop[2], -crop[1] / crop[3]];
      if (anchor.some(value => value < 0 || value > 1)) throw new Error(`Anchor outside sprite for ${part.id}`);
      output.push({
        id: part.id,
        png: sprite.canvas.toDataURL(),
        sprite: { anchor, pxPerUnit, inkBox, transparentPadding: [ix, iy, crop[2] - ix - iw, crop[3] - iy - ih] },
        cut: {
          joint, end, mask, feather, sourceAxisDeg: sourceAngle * 180 / Math.PI, pins, crossScale,
          knots, crop, endFade, rootFade, canopy, repairs,
          target: { joint: [part.x, part.y], end: [part.tipX, part.tipY], worldDeg: part.worldDeg },
        },
      });
    }
    return { output, paperRGB, inkRGB };
  }, { parts, cuts, sourceSize, pxPerUnit, padding, source });

  const anchorURL = new URL('../../assets/p04/anchors.json', import.meta.url);
  const existing = JSON.parse(await readFile(anchorURL, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '{}';
  }));
  const anchors = { ...existing, seed, t: time, parts: {} };
  const cutRecord = {
    source, sourceSize, seed, t: time, pxPerUnit, reviewer: 'pending',
    paperRGB: result.paperRGB, inkRGB: result.inkRGB,
    coordinates: {
      mask: 'Source PNG pixels, following the silhouette and dividing overlapping limbs.',
      sourceAxisDeg: 'Project from joint at this angle to obtain source coordinates (u, v).',
      knots: 'Each row is [local X, source u, center source v]. Interpolate along u; local Y = (v - center source v) * crossScale.',
      crop: '[x, y, width, height] in aligned local pixels after trim and transparent padding; the joint is local [0, 0].',
      endFade: 'Optional local X interval where alpha falls linearly to zero.',
      rootFade: 'Optional local X interval for additional base feathering after cutting.',
      canopy: 'Optional re-scaling around local [0, 0]; scale is applied to the ink, canvasScale to all four crop values. Graft marks painted and sampled branches. edgeFade softens the overlap along local Y.',
      repairs: 'Closed paths in aligned local pixels, before crop.',
    },
    parts: {},
  };
  for (const { id, png, sprite, cut } of result.output) {
    const file = path(id);
    await writePng(file, png);
    anchors.parts[id] = { path: file, ...sprite };
    cutRecord.parts[id] = cut;
  }
  await writeJSON('assets/p04/anchors.json', anchors);
  await writeJSON('assets/p04/pine/_cut.json', cutRecord);
  console.log(`Cut ${result.output.length} parts; measured source matte RGB ${result.paperRGB.join(', ')}`);
});
