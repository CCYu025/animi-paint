import { renderFrame } from "./render/frame.mjs";
import { createPainter } from "./render/painting.mjs";
import { sampleFrame } from "./paintings/p04.mjs";
import { loadPaintingImages } from "./paintings/p04-assets.mjs";

const menu = document.querySelector("#painting");
const gallery = document.querySelector("#gallery");
const canvas = document.querySelector("#frame");
const params = new URLSearchParams(location.search);
const verify = params.get("verify") === "1";
const ctx = canvas.getContext("2d", verify ? { willReadFrequently: true } : undefined);
const seed = Number(params.get("seed") ?? 1);
const frozen = params.get("frozen") === "1";
if ([...menu.options].some(option => option.value === params.get("p"))) menu.value = params.get("p");

let offset = Number(params.get("t")) || 0;
let start;
let request;
let core;
let state;
let paint;
let assets;
let drewFirst = false;
let firstFrame;
const painted = new Promise(resolve => { firstFrame = resolve; });
let count = 0;
const times = [];
const drawLog = [];

function draw(t) {
  state = sampleFrame(seed, t);
  const before = performance.now();
  paint(ctx, state, core, drawLog);
  times.push(performance.now() - before);
  count++;
  if (!drewFirst && !assets.missing.length && drawLog.every(layer => !layer.fallback)) {
    drewFirst = true;
    firstFrame();
  }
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
  if (menu.value !== "04" || !assets) return;
  paint ??= createPainter(sampleFrame(seed, offset), assets.images);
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
  const fallbacks = [...new Set(drawLog.filter(entry => entry.fallback).map(entry => entry.draw))];
  return structuredClone({ ...state, layers, core, sealRect, fallbacks, painting: "04", frameCount: count });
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

const ready = loadPaintingImages().then(result => {
  assets = result;
  layout();
  if (assets.missing.length) throw new Error(`Undecoded painting images: ${assets.missing.join(", ")}`);
  return painted;
});
// The fallback scene stays playable even when the published readiness rejects.
ready.catch(error => console.error(error));
window.__animi = {
  ready,
  seek(t) {
    offset = t;
    if (state) draw(t);
    start = performance.now();
  },
  probe, sampleLuma,
  imageStatus: () => assets ? Array.from(assets.images, ([draw, image]) => ({
    draw, src: image.currentSrc, width: image.naturalWidth, height: image.naturalHeight,
  })) : [],
  drawLog: () => structuredClone(drawLog),
  renderTimes: () => times.slice(),
};
if (verify) {
  window.__animi.layerPixels = (id, testCore, width, height) => {
    const layer = state.layers.find(entry => entry.id === id);
    const surface = document.createElement("canvas");
    surface.width = width;
    surface.height = height;
    const brush = surface.getContext("2d", { willReadFrequently: true });
    paint(brush, { ...state, layers: [layer] }, testCore);
    return brush.getImageData(0, 0, width, height);
  };
}
menu.addEventListener("change", layout);
new ResizeObserver(layout).observe(gallery);
layout();
