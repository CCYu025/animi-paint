import { renderFrame } from "./render/frame.mjs";

const menu = document.querySelector("#painting");
const gallery = document.querySelector("#gallery");
const canvas = document.querySelector("#frame");

function draw() {
  const { width, height } = gallery.getBoundingClientRect();
  renderFrame(canvas, menu.value === "scroll" ? "scroll" : "hanging", width, height);
}

menu.addEventListener("change", draw);
new ResizeObserver(draw).observe(gallery);
draw();
