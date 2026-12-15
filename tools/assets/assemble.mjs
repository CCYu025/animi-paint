import { canvas, load } from './raster.mjs';

function label(ctx, text, x, y, size = 15) {
  ctx.fillStyle = '#392f26';
  ctx.font = `${size}px sans-serif`;
  ctx.fillText(text, x, y);
}

function board(width, height) {
  const art = canvas(width, height);
  const ctx = art.getContext('2d');
  ctx.fillStyle = '#f8f5ee';
  ctx.fillRect(0, 0, width, height);
  return [art, ctx];
}

export async function assemble(base, setup, makePainter, sampleFrame, dimensions) {
  const { width, height } = dimensions;
  const files = [...Object.values(setup.parts), ...Object.values(setup.scenery),
    ...Object.values(setup.rigs).flatMap(rig => Object.values(rig.parts))];
  const maps = new Map(await Promise.all(files.map(async entry => [entry.path, await load(entry.path)])));
  const brush = makePainter(base);
  const paperRGB = `rgb(${base.paperRGB.join(',')})`;
  const sprites = [
    ['literatus', 'Scholar', [0.238, 1.888, 0.112, 0.113]],
    ['boatman', 'Boatman', [0.347, 2.012, 0.194, 0.128]],
  ];

  function drawImage(ctx, entry, position, angle = 0, opacity = 1) {
    const image = maps.get(entry.path);
    ctx.save();
    ctx.translate(...position);
    ctx.rotate(angle * Math.PI / 180);
    ctx.scale(1/entry.pxPerUnit, 1/entry.pxPerUnit);
    ctx.globalAlpha = opacity;
    ctx.drawImage(image, -image.width*entry.anchor[0], -image.height*entry.anchor[1]);
    ctx.restore();
  }

  function tile(ctx, fill, box, scale) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    const paper = maps.get(setup.scenery.paper.path);
    const [x, y] = box;
    for (let row = Math.floor(y); row < y+box[3]; row++) {
      for (let col = Math.floor(x); col < x+box[2]; col++) {
        ctx.drawImage(paper, (col-x)*scale, (row-y)*scale, scale, scale);
      }
    }
  }

  function paint(frame, box, zoom, mode = 'full', joints = false) {
    const [x, y, w, h] = box;
    const scale = width * zoom;
    const image = canvas(Math.round(w*scale), Math.round(h*scale));
    const ctx = image.getContext('2d');
    tile(ctx, paperRGB, box, scale);
    const core = { x: -x*scale, y: -y*scale, width: scale, height: height*zoom };
    const scene = setup.scenery;
    const draw = (entry, position = entry.position, angle = 0, opacity = entry.opacity) => drawImage(ctx, entry, position, angle, opacity);
    const project = () => ctx.setTransform(scale, 0, 0, scale, core.x, core.y);
    project();
    const partList = [];
    if (mode === 'full') {
      draw(scene['ridge-far']);
      draw(scene['ridge-near']);
      const layers = frame.layers.filter(({ draw }) => ['water', 'ripple', 'wake', 'cloud'].includes(draw));
      brush(ctx, { ...frame, layers }, core);
      project();
    }
    for (const { id, element } of frame.layers) {
      if (id === 'boat' && ['full','boatman','hull'].includes(mode)) {
        draw(scene.boat, [element.x, element.y], element.angleDeg, element.alpha);
      }
      if (id === 'cliff' && ['full','literatus'].includes(mode)) draw(scene.cliff);
      const [group, part] = id.split('/');
      const rig = group === 'boat' ? 'boatman' : group;
      if (!part || (mode !== 'full' && mode !== rig)) continue;
      const entry = rig === 'pine' ? setup.parts[part] : setup.rigs[rig]?.parts[part];
      if (!entry) continue;
      draw(entry, [element.x, element.y], element.worldDeg, rig === 'pine' ? 1 : element.alpha);
      partList.push(element);
    }
    if (mode === 'full') {
      draw(scene.title);
      draw(scene.seal);
    }
    if (joints) {
      ctx.resetTransform();
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = '#fff9ec';
      ctx.fillStyle = '#884a38';
      for (const element of partList) {
        ctx.beginPath();
        ctx.arc((element.x-x)*scale, (element.y-y)*scale, 1.8, 0, 2*Math.PI);
        ctx.fill();
        ctx.stroke();
      }
    }
    return image;
  }

  const outputs = [];
  const add = (name, image) => outputs.push([`assets/p04/${name}.png`, image.toDataURL()]);
  const coreBox = [0, 0, 1, height/width];
  const [contact, cc] = board(3*width+64, 2*height+91);
  label(cc, 'P04   •   Seed 42, t = 60 s', 18, 29, 22);
  label(cc, `1×  ${width} × ${height}`, 18, 56);
  label(cc, `2×  ${2*width} × ${2*height}`, width+42, 56);
  cc.drawImage(paint(base, coreBox, 1), 18, 65);
  cc.drawImage(paint(base, coreBox, 2), width+42, 65);
  add('_contact', contact);

  const event = kind => base.events.find(event => event.kind === kind);
  const look = event('look');
  const walk = event('walk');
  const boatEvent = event('boat');
  const poses = {
    literatus: [[look.t0, 'Look • start'], [look.t0+1.4, 'Look • highest'], [look.t0+2.6, 'Look • settling'],
      [walk.t0+0.61, 'Walk • weight shift'], [walk.t0+2.28, 'Walk • next step'],
      [(walk.t0+walk.t1)/2, 'Walk • turnaround'], [walk.t0+5.9, 'Walk • return']],
    boatman: [[boatEvent.t0+5.9, 'Pole • first end'], [boatEvent.t0+6.7, 'Pole • between ends'],
      [boatEvent.t0+7.5, 'Pole • second end']],
  };
  for (const [id, name, box] of sprites) {
    const isBoatman = id === 'boatman';
    const [sheet, sc] = isBoatman ? board(478, 202) : board(350, 188);
    const detailX = isBoatman ? 84 : 89;
    const markedX = isBoatman ? 278 : 230;
    label(sc, `${name}   •   Seed ${base.seed}, t = ${base.t} s`, 18, 27, 20);
    label(sc, '1×', 18, 57);
    label(sc, '4×', detailX, 57);
    label(sc, '4×   •   joints', markedX, 57);
    const detail = paint(base, box, 4, id);
    const marked = paint(base, box, 4, id, true);
    sc.drawImage(paint(base, box, 1, id), 18, 65);
    sc.drawImage(detail, detailX, 65);
    sc.drawImage(marked, markedX, 65);
    add(`${id}/_contact`, sheet);

    const stride = id === 'boatman' ? 240 : 190;
    const rowHeight = 176;
    const cols = id === 'boatman' ? 3 : 4;
    const [movement, mc] = board(cols*stride+18, Math.ceil(poses[id].length/cols)*rowHeight+49);
    label(mc, `${name}   •   sampled motion   •   Seed 42`, 17, 26, 20);
    for (const [i, [t, caption]] of poses[id].entries()) {
      const frame = sampleFrame(base.seed, t);
      const element = frame.layers.find(layer => layer.id === (id === 'boatman' ? 'boat/robe' : 'literatus/torso')).element;
      const center = id === 'boatman' ? frame.layers.find(layer => layer.id === 'boat').element.x : element.x;
      const target = [center-(id === 'boatman' ? 0.087 : 0.049), box[1], box[2], box[3]];
      const x = 17+i%cols*stride;
      const y = 45+Math.floor(i/cols)*rowHeight;
      label(mc, `${caption}   •   ${t.toFixed(3)} s`, x, y+13, 12);
      mc.drawImage(paint(frame, target, 1, id), x, y+22);
      mc.drawImage(paint(frame, target, 4, id), x+(id === 'boatman' ? 50 : 33), y+22);
    }
    add(`${id}/_rotate-test`, movement);
  }

  const [boatStudy, bc] = board(618, 271);
  label(bc, 'P04   •   Boat and boatman proportion study', 20, 28, 21);
  label(bc, 'Empty skiff', 20, 55);
  label(bc, 'Assembled with pole, seed 42 at 60 s', 322, 55);
  const boatBox = [0.357, 2.005, 0.20, 0.14];
  bc.drawImage(paint(base, boatBox, 6, 'hull'), 20, 67);
  bc.drawImage(paint(base, boatBox, 6, 'boatman'), 322, 67);
  add('_boat-study', boatStudy);

  const checks = files.filter(entry => entry !== setup.scenery.paper && !Object.values(setup.parts).includes(entry));
  const colWidth = 259;
  const rowHeight = 135;
  const panelWidth = colWidth*3;
  const rows = Math.ceil(checks.length/2);
  const [swatches, sw] = board(2*panelWidth+54, rows*rowHeight+54);
  for (const [i, entry] of checks.entries()) {
    const image = maps.get(entry.path);
    const column = Math.floor(i/rows);
    const row = i%rows;
    const x = 18+column*(panelWidth+18);
    const y = 35+row*rowHeight;
    label(sw, entry.path.replace('assets/p04/', ''), x, y-7, 12);
    for (const [j, color] of ['#fff','#595149',null].entries()) {
      const left = x+j*colWidth;
      if (color) {
        sw.fillStyle = color;
        sw.fillRect(left, y, colWidth-3, rowHeight-23);
      } else {
        sw.drawImage(maps.get(setup.scenery.paper.path), left, y, colWidth-3, rowHeight-23);
      }
      const scale = Math.min((colWidth-26)/image.width, (rowHeight-37)/image.height, 1);
      const w = image.width*scale;
      const h = image.height*scale;
      sw.drawImage(image, left+(colWidth-w)/2, y+(rowHeight-23-h)/2, w, h);
    }
  }
  add('_ink-check', swatches);
  return outputs;
}
