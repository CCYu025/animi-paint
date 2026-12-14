import { angler, boatman, walker } from './characters.mjs';
import { advanceFlock, createFlock, drawFlock } from './flock.mjs';
import { drawRig, prepareRig } from './rig.mjs';
import { bankTree, drawRasterTrees, prepareRasterTrees } from './trees.mjs';
import { setWindStrength, wind } from './wind.mjs';

const width = 811;
const height = 1939;
const canvas = document.querySelector('canvas');
const context = canvas.getContext('2d', { alpha: false });
const stage = document.querySelector('.stage');
const mount = document.querySelector('.mount');
const playback = document.querySelector('#playback');
const joints = document.querySelector('#joints');
const speed = document.querySelector('#speed');
const painting = new Image();
const windStrength = document.querySelector('#wind-strength');
const autoWind = document.querySelector('#wind-auto');
const windValue = document.querySelector('#wind-value');
const flock = createFlock();
let rasterTrees;
const rigs = {
  walker: prepareRig(walker),
  boatman: prepareRig(boatman),
  angler: prepareRig(angler),
  tree: prepareRig(bankTree),
};

let elapsed = 0;
let lastFrame;
let frameId;
let ready = false;
let playing = true;

// Routes use the painting's original pixels and specify speeds in pixels per second.
function route(points, speed) {
  let length = 0;
  const segments = points.slice(1).map(([x, y], index) => {
    const [startX, startY] = points[index];
    const dx = x - startX;
    const dy = y - startY;
    const span = Math.hypot(dx, dy);
    const segment = { startX, startY, dx, dy, span, offset: length };
    length += span;
    return segment;
  });
  return { segments, length, speed };
}

function follow(path, distance) {
  const segment = path.segments.find(({ offset, span }) => distance < offset + span)
    ?? path.segments.at(-1);
  const { startX, startY, dx, dy, span, offset } = segment;
  const fraction = (distance - offset) / span;
  return { x: startX + dx * fraction, y: startY + dy * fraction };
}

function patrol(path, time) {
  const distance = time * path.speed % (2 * path.length);
  const outward = distance < path.length;
  return {
    ...follow(path, outward ? distance : 2 * path.length - distance),
    facing: outward ? 1 : -1,
  };
}

const footpath = route([
  [473, 1280], [493, 1286], [516, 1297], [553, 1292], [604, 1279],
  [657, 1267], [707, 1259], [741, 1265], [777, 1274],
], 7.8);
const channel = route([[224, 1536], [277, 1524], [342, 1515], [416, 1520]], 3.5);
function makeMist() {
  const layer = document.createElement('canvas');
  layer.width = 720;
  layer.height = 100;
  const brush = layer.getContext('2d');
  // Overlapping elliptical washes give the band a broken, feathered edge.
  for (const [x, y, rx, ry] of [
    [180, 53, 176, 30], [304, 42, 230, 35], [458, 57, 210, 36], [568, 44, 148, 23],
  ]) {
    brush.save();
    brush.translate(x, y);
    brush.scale(rx, ry);
    const wash = brush.createRadialGradient(0, 0, 0.05, 0, 0, 1);
    wash.addColorStop(0, 'rgba(245, 235, 210, 0.68)');
    wash.addColorStop(0.55, 'rgba(234, 224, 202, 0.30)');
    wash.addColorStop(1, 'rgba(221, 211, 190, 0)');
    brush.fillStyle = wash;
    brush.fillRect(-1, -1, 2, 2);
    brush.restore();
  }
  return layer;
}

const mist = makeMist();
const mistBands = [
  { x: -125, y: 443, width: 745, height: 100, drift: 14, opacity: 0.37 },
  { x: 214, y: 522, width: 728, height: 77, drift: 12, opacity: 0.28 },
  { x: 70, y: 613, width: 670, height: 78, drift: 10, opacity: 0.35 },
];
const mistWrap = 925;
const ripples = [
  [609, 1204, 35, 0.85, 0.25], [690, 1221, 45, 0.9, 0.3], [735, 1241, 25, 0.86, 0.35],
  [560, 1401, 31, -0.8, 0.6], [608, 1430, 48, -0.75, 0.66], [316, 1493, 55, -0.9, 0.43],
  [206, 1555, 43, 0.13, 0.98], [351, 1574, 30, 0.64, 0.74],
  [644, 1686, 51, 0.83, 0.55], [701, 1731, 34, 0.43, 0.9],
];

function advanceMist(dt, time) {
  for (const band of mistBands) {
    const local = wind(band.x + band.width * 0.5, time);
    band.x += local.dir * local.strength * band.drift * dt;
    if (band.x > width) band.x -= mistWrap;
    if (band.x < width - mistWrap) band.x += mistWrap;
  }
}

function drawAtmosphere(time) {
  context.save();
  for (const band of mistBands) {
    context.globalAlpha = band.opacity;
    const x = band.x > width - mistWrap ? band.x - mistWrap : band.x;
    for (const left of [x, x + mistWrap, x + 2 * mistWrap]) {
      if (left >= width || left + band.width <= 0) continue;
      context.drawImage(mist, left, band.y, band.width, band.height);
    }
  }

  context.strokeStyle = '#796756';
  context.lineWidth = 1.35;
  context.lineCap = 'round';
  ripples.forEach(([x, y, length, dx, dy], i) => {
    const current = (time * 0.19 + i * 0.61) % 1;
    const local = wind(x, time);
    const gust = Math.max(0, (local.strength - 0.4) / 0.6);
    const jitter = local.dir * gust * (4.5 + 3.5 * Math.sin(time * 5.8 + i));
    const left = x + dx * (current - 0.5) * 26 + jitter;
    const top = y + dy * (current - 0.5) * 26;
    context.globalAlpha = Math.sin(Math.PI * current) * (0.32 + 0.08 * gust);
    context.beginPath();
    context.moveTo(left, top);
    context.quadraticCurveTo(left + length * 0.52, top - 3.4, left + length, top - 0.6);
    context.stroke();
  });
  context.restore();
}

function drawBankTree(time) {
  const x = 722;
  const local = wind(x, time);
  drawRig(context, rigs.tree, null, time, { x, y: 1545, scale: 1.06, opacity: 0.83 },
    joints.checked, part => {
      const flutter = 0.74 + 0.26 * Math.sin(time * 3.1 + part.phase);
      return local.dir * local.strength * part.bend * flutter;
    });
}


function drawAngler(time) {
  drawRig(context, rigs.angler, 'lift', time, { x: 578, y: 1169, scale: 0.83 }, joints.checked);
  const tip = rigs.angler.byId.get('rod').matrix.transformPoint({ x: 67, y: -23 });
  context.beginPath();
  context.moveTo(tip.x, tip.y);
  context.quadraticCurveTo(tip.x + 0.2, (tip.y + 1178) / 2, tip.x + 1.8, 1178);
  context.lineWidth = 0.85;
  context.strokeStyle = '#746353a6';
  context.stroke();
}

function draw() {
  if (!ready) return;
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  context.drawImage(painting, 0, 0, width, height);
  drawRasterTrees(context, rasterTrees, elapsed, wind);
  drawAtmosphere(elapsed);
  drawFlock(context, flock, elapsed, joints.checked);
  drawBankTree(elapsed);
  drawAngler(elapsed + 0.8);

  const walkerPoint = patrol(footpath, elapsed + 13);
  drawRig(context, rigs.walker, 'walk', elapsed, walkerPoint, joints.checked);

  const phase = (elapsed + 20) * channel.speed / channel.length;
  const boat = follow(channel, channel.length * (1 - Math.cos(phase)) / 2);
  boat.opacity = 0.93;
  boat.y += 2.2 * Math.sin(elapsed * 1.35);
  boat.tilt = 1.5 * Math.sin(elapsed * 1.12);
  const local = wind(boat.x, elapsed);
  drawRig(context, rigs.boatman, 'row', elapsed, boat, joints.checked, part =>
    part.id === 'hem' ? -local.dir * local.strength * (21 + 9 * Math.sin(elapsed * 5.7)) : 0);
}

function resize() {
  const mountStyle = getComputedStyle(mount);
  const inset = 2 * (parseFloat(mountStyle.paddingLeft) + parseFloat(mountStyle.borderLeftWidth));
  const scale = Math.max(0, Math.min(
    (stage.clientWidth - inset) / width,
    (stage.clientHeight - inset) / height,
  ));
  const displayWidth = width * scale;
  const displayHeight = height * scale;
  const density = window.devicePixelRatio || 1;
  canvas.style.width = displayWidth + 'px';
  canvas.style.height = displayHeight + 'px';
  canvas.width = Math.max(1, Math.round(displayWidth * density));
  canvas.height = Math.max(1, Math.round(displayHeight * density));
  draw();
}

function tick(now) {
  if (lastFrame !== undefined) {
    const dt = Math.min((now - lastFrame) / 1000, 0.1) * Number(speed.value);
    elapsed += dt;
    advanceMist(dt, elapsed);
    advanceFlock(flock, dt, elapsed);
  }
  lastFrame = now;
  draw();
  frameId = requestAnimationFrame(tick);
}

playback.addEventListener('click', () => {
  playing = !playing;
  playback.textContent = playing ? '暫停' : '播放';
  lastFrame = undefined;
  if (ready && playing) {
    frameId = requestAnimationFrame(tick);
  } else {
    cancelAnimationFrame(frameId);
  }
});
function updateWindControl() {
  const value = Number(windStrength.value);
  setWindStrength(autoWind.checked ? null : value);
  windValue.value = autoWind.checked ? '' : value.toFixed(2);
  draw();
}

windStrength.addEventListener('input', () => {
  autoWind.checked = false;
  updateWindControl();
});
autoWind.addEventListener('change', updateWindControl);
updateWindControl();
joints.addEventListener('change', draw);
new ResizeObserver(resize).observe(stage);
window.addEventListener('resize', resize);

painting.addEventListener('load', () => {
  rasterTrees = prepareRasterTrees(painting);
  ready = true;
  resize();
  if (playing) frameId = requestAnimationFrame(tick);
});
painting.addEventListener('error', () => {
  document.querySelector('#image-error').hidden = false;
});
painting.src = '../assets/study/06-yuan-light-crimson.png';
