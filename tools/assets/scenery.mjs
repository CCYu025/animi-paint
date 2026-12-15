import { bounds, canvas, crop, ink, load, pixels, random } from './raster.mjs';
import { title } from './title.mjs';
import { seal } from './seal.mjs';

function paper(rgb) {
  const size = 768;
  const sheet = canvas(size, size);
  const ctx = sheet.getContext('2d');
  const image = ctx.createImageData(size, size);
  const rng = random(370);
  for (let y = 0; y < size; y++) {
    const v = y / size * 2 * Math.PI;
    for (let x = 0; x < size; x++) {
      const u = x / size * 2 * Math.PI;
      const cloudy = 1.05*Math.sin(u+v+2) + 0.73*Math.cos(2*u-v) + 0.58*Math.cos(3*u+4*v)
        + 0.55*Math.sin(6*u+4*v)*Math.cos(5*v-2*u);
      const weave = 0.33*Math.cos(143*u) + 0.42*Math.cos(153*v);
      const grain = (rng() - 0.5) * 2.8;
      const i = (y * size + x) * 4;
      for (let k = 0; k < 3; k++) image.data[i + k] = rgb[k] + (cloudy + weave + grain) * (1 + k*0.10);
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  for (let i = 0; i < 2800; i++) {
    const x = rng()*size;
    const y = rng()*size;
    const w = 0.8 + rng()**3 * 6;
    const h = (rng()-0.5) * 2.5;
    ctx.strokeStyle = i % 3 ? `rgba(115,92,64,${rng()*0.036})` : `rgba(255,251,233,${0.1+rng()*0.17})`;
    ctx.lineWidth = 0.35 + rng()*0.54;
    for (const dx of [0, -size, size]) {
      for (const dy of [0, -size, size]) {
        ctx.beginPath();
        ctx.moveTo(x + dx, y + dy);
        ctx.quadraticCurveTo(x + dx + w*0.6, y + dy + h*0.25, x + dx + w, y + dy + h);
        ctx.stroke();
      }
    }
  }
  return sheet;
}

function billboard(entry, path, position, opacity) {
  return { path, ...entry.info, position, opacity, crop: entry.crop };
}

function ridge(scan, id) {
  const far = id === 'ridge-far';
  const scale = 1600;
  const top = far ? 1.373 : 1.424;
  const image = canvas(scale, 450);
  const ctx = image.getContext('2d');
  const h = far ? 325 : 345;
  const sourcePeakY = far ? 169 : 185;
  const y = ((far ? 1.42 : 1.50) - top) * scale - sourcePeakY / scan.height * h;
  ctx.drawImage(ink(scan, far ? [85, 83, 76] : [62, 64, 63], far ? 1.65 : 1.68), 0, y, scale, h);
  ctx.globalCompositeOperation = 'destination-in';
  const fade = ctx.createLinearGradient(0, (far ? 1.51 : 1.59) * scale - top*scale,
    0, (far ? 1.62 : 1.71) * scale - top*scale);
  fade.addColorStop(0, '#000');
  fade.addColorStop(1, '#0000');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, image.width, image.height);
  return { entry: crop(image, [0, 0], scale), position: [0, top] };
}

function barycentric([a, b, c], x, y) {
  const denominator = (b[1]-c[1])*(a[0]-c[0]) + (c[0]-b[0])*(a[1]-c[1]);
  const u = ((b[1]-c[1])*(x-c[0]) + (c[0]-b[0])*(y-c[1])) / denominator;
  const v = ((c[1]-a[1])*(x-c[0]) + (a[0]-c[0])*(y-c[1])) / denominator;
  return [u, v, 1-u-v];
}

function cliff(scan, rock) {
  const scale = 1960;
  const originY = 1.886;
  const image = canvas(750, 1012);
  const ctx = image.getContext('2d');
  const wash = pixels(ink(scan, [59, 47, 35], 1.42));
  // Correspondence to every M1a outline vertex, including the step and all
  // shoreline changes. A triangle fan warps the scan to this exact outline.
  const source = [[1,274],[233,85],[454,171],[537,315],[880,316],[943,441],[715,618],[747,810],
    [538,961],[440,1420],[1,1420]];
  const center = [0.025, 2.12];
  const triangles = rock.points.map((point, index, points) => {
    const next = (index + 1) % points.length;
    return { target: [center, point, points[next]], source: [[62, 696], source[index], source[next]] };
  });
  const output = ctx.createImageData(image.width, image.height);
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const wx = (x + 0.5) / scale;
      const wy = originY + (y + 0.5) / scale;
      for (const triangle of triangles) {
        const weights = barycentric(triangle.target, wx, wy);
        if (weights.some(value => value < 0)) continue;
        const [sx, sy] = [0, 1].map(axis => triangle.source.reduce((sum, point, i) => sum + point[axis]*weights[i], 0));
        const a = Math.floor(sx);
        const b = Math.floor(sy);
        const u = sx-a;
        const v = sy-b;
        const from = (b*wash.width+a)*4;
        const to = (y*image.width+x)*4;
        for (let k = 0; k < 4; k++) {
          const upper = wash.data[from+k]*(1-u) + wash.data[from+4+k]*u;
          const lower = wash.data[from+wash.width*4+k]*(1-u) + wash.data[from+wash.width*4+4+k]*u;
          output.data[to+k] = upper*(1-v) + lower*v;
        }
        break;
      }
    }
  }
  ctx.putImageData(output, 0, 0);
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, -originY*scale);
  const rng = random(610);
  // Small broken mineral flecks follow the exposed grain beside the root toes.
  for (const [x, y, spread] of [[0.086, 1.982, 0.026], [0.160, 1.997, 0.019], [0.246, 2.025, 0.027]]) {
    for (let i = 0; i < 26; i++) {
      const dx = (rng() - 0.5)*spread;
      const dy = (rng() - 0.5)*spread*0.48;
      ctx.fillStyle = `rgba(49,39,30,${0.12+rng()*0.43})`;
      ctx.beginPath();
      ctx.ellipse(x+dx, y+dy, 0.0005+rng()**2*0.0032, 0.00065+rng()**2*0.0013, -0.38, 0, 2*Math.PI);
      ctx.fill();
    }
  }
  ctx.restore();
  return { entry: crop(image, [0, 0], scale), position: [0, originY], sourceVertices: source };
}

function hull(scan, element) {
  const scale = 7800;
  const center = [460, 200];
  const image = canvas(920, 220);
  const ctx = image.getContext('2d');
  const wash = ink(scan, [49, 39, 31], 1.22);
  const width = element.hullWidth*scale;
  const height = element.hullHeight*scale;
  const x = center[0]-width/2;
  const deck = height*0.67;
  // Match the seat at the boatman's frameState deck offset, while keeping the
  // upturned ends and lower waterline at their original hull height.
  ctx.drawImage(wash, 192, 248, 1790, 102, x, center[1]-height, width, height-deck);
  ctx.drawImage(wash, 192, 350, 1790, 108, x, center[1]-deck, width, deck);
  return crop(image, center, scale);
}

export async function makeOrnaments(fontBase64) {
  const lettering = await title(fontBase64);
  const chop = seal();
  return [['title', lettering, [0.875, 0.109], 0.054], ['seal', chop, [0.891, 0.349], 0.050]]
    .map(([id, image, position, worldWidth]) => {
      const box = bounds(image);
      const pin = [image.width / 2, box[1]];
      return [id, crop(image, pin, box[2] / worldWidth), position, 1, pin];
    });
}

export async function makeScenery(frame, fontBase64) {
  const outputs = [];
  const anchors = {};
  const cuts = {};
  const write = (id, entry, position, opacity, pin = [0, 0]) => {
    const path = `assets/p04/${id}.png`;
    anchors[id] = billboard(entry, path, position, opacity);
    cuts[id] = { path, position, opacity, pxPerUnit: entry.info.pxPerUnit,
      crop: [entry.crop[0] - pin[0], entry.crop[1] - pin[1], ...entry.crop.slice(2)] };
    outputs.push([path, entry.png.toDataURL()]);
  };
  const sources = await Promise.all(['ridge-far', 'ridge-near', 'cliff', 'boat'].map(id => load(`assets/p04/_sources/${id}.png`)));
  const [farScan, nearScan, rockScan, boatScan] = sources;
  const elements = Object.fromEntries(frame.layers.map(({ id, element }) => [id, element]));
  const sheet = paper(frame.paperRGB);
  const paperPath = 'assets/p04/paper.png';
  outputs.push([paperPath, sheet.toDataURL()]);
  anchors.paper = { path: paperPath, position: [0, 0], anchor: [0, 0], tileWidth: 1, opacity: 1, inkBox: bounds(sheet) };
  cuts.paper = { path: paperPath, position: [0, 0], opacity: 1, tileWidth: 1, crop: [0, 0, sheet.width, sheet.height] };
  for (const [id, bitmap, element] of [['ridge-far', farScan, elements['far-ridge']], ['ridge-near', nearScan, elements['near-ridge']]]) {
    const { entry, position } = ridge(bitmap, id);
    write(id, entry, position, element.alpha);
  }
  const rock = cliff(rockScan, elements.cliff);
  write('cliff', rock.entry, rock.position, elements.cliff.alpha);
  anchors.cliff.sourceVertices = rock.sourceVertices;
  anchors.cliff.worldVertices = elements.cliff.points;
  write('boat', hull(boatScan, elements.boat), [elements.boat.x, elements.boat.y], elements.boat.alpha, [460, 200]);
  anchors.boat.angleDeg = elements.boat.angleDeg;
  for (const ornament of await makeOrnaments(fontBase64)) write(...ornament);
  return { outputs, anchors, cuts };
}
