import { renderFrame } from "./render/frame.mjs";
import { createPainter } from "./render/painting.mjs";
import { sampleFrame } from "./paintings/p04.mjs";

const menu = document.querySelector("#painting");
const gallery = document.querySelector("#gallery");
const canvas = document.querySelector("#frame");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed") ?? 1);
const frozen = params.get("frozen") === "1";
if ([...menu.options].some(option => option.value === params.get("p"))) menu.value = params.get("p");

let offset = Number(params.get("t")) || 0;
let start;
let request;
let core;
let state;
let paint;
let count = 0;
const times = [];
const drawLog = [];

function draw(t) {
  state = sampleFrame(seed, t);
  const before = performance.now();
  paint(ctx, state, core, drawLog);
  times.push(performance.now() - before);
  count++;
  if (times.length > 4096) times.shift();
}

function tick(now) {
  draw(offset + Math.max(0, now - start) / 1000);
  request = requestAnimationFrame(tick);
}

function layout() {
  cancelAnimationFrame(request);
  if (state) offset = state.t;
  state = null;
  drawLog.length = 0;
  const { width, height } = gallery.getBoundingClientRect();
  core = renderFrame(canvas, menu.value === "scroll" ? "scroll" : "hanging", width, height);
  canvas.setAttribute("aria-label", menu.value === "04" ? "孤松望雁" : "空白畫框");
  if (menu.value !== "04") return;
  paint ??= createPainter(sampleFrame(seed, offset));
  draw(offset);
  start = performance.now();
  if (!frozen) request = requestAnimationFrame(tick);
}

function probe() {
  if (!state) return { core, painting: menu.value };
  const seal = state.layers.find(layer => layer.draw === "seal").element;
  const x = core.x + Math.floor(seal.x * core.width) - 2;
  const y = core.y + Math.floor(seal.y * core.width) - 2;
  const sealRect = {
    x, y,
    width: core.x + Math.ceil((seal.x + seal.width) * core.width) + 2 - x,
    height: core.y + Math.ceil((seal.y + seal.height) * core.width) + 2 - y,
  };
  const layers = state.layers.map(({ id, z, draw }) => ({ id, z, draw }));
  return structuredClone({ ...state, layers, core, sealRect, painting: "04", frameCount: count });
}

function sampleLuma(grid = 8) {
  const { x, y, width, height } = core;
  const { data } = ctx.getImageData(x, y, width, height);
  const cells = Array(grid * grid).fill(0);
  const counts = Array(grid * grid).fill(0);
  let sum = 0;
  for (let row = 0; row < height; row++) {
    const base = Math.floor(row * grid / height) * grid;
    for (let col = 0; col < width; col++) {
      const i = (row * width + col) * 4;
      const value = (0.2126 * data[i] + 0.7152 * data[i+1] + 0.0722 * data[i+2]) / 255;
      const cell = base + Math.floor(col * grid / width);
      cells[cell] += value;
      counts[cell]++;
      sum += value;
    }
  }
  return { cells: cells.map((value, i) => value / counts[i]), mean: sum / (width * height) };
}

window.__animi = {
  ready: Promise.resolve().then(layout),
  seek(t) {
    offset = t;
    if (state) draw(t);
    start = performance.now();
  },
  probe, sampleLuma,
  drawLog: () => structuredClone(drawLog),
  renderTimes: () => times.slice(),
};
menu.addEventListener("change", layout);
new ResizeObserver(layout).observe(gallery);
