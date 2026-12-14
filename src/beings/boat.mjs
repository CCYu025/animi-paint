import { clamp01, degrees, lerp, smoothstep } from "../core/math.mjs";
import { cubicBezier } from "../core/path.mjs";
import { frameParts, pose, worldTransforms } from "../core/rig.mjs";

const route = cubicBezier([[0.638, 2.169], [0.702, 2.152], [0.79, 2.055], [0.872, 2.064]]);
const hullWidth = 0.105;
const hullHeight = 0.017;
const wakeLife = 4;
const shoulder = [0.038, 0];
export const boatmanRig = {
  id: "boatman",
  parts: [
    { id: "robe", parent: null, pivot: [0, 0], rest: -1.57, length: 0.044, draw: "boatman-robe" },
    { id: "head", parent: "robe", pivot: [0.044, 0], rest: 0.07, length: 0.014, draw: "boatman-head" },
    { id: "arm", parent: "robe", pivot: shoulder, rest: 1.8, length: 0.022, draw: "boatman-arm" },
    { id: "forearm", parent: "arm", pivot: [0.022, 0], rest: 0.28, length: 0.016, draw: "boatman-arm" },
    { id: "pole", parent: "forearm", pivot: [0.016, 0], rest: 1.11, length: 0.095, draw: "pole" },
  ],
};

const poleStroke = {
  id: "pole-stroke", duration: 4.8, loop: true,
  keys: [
    { t: 0, angles: {} },
    { t: 1.1, angles: { robe: -1.78, arm: 1.58, forearm: 0.27, pole: 1.34 } },
    { t: 2.7, angles: { robe: -1.43, arm: 2.04, forearm: 0.02, pole: 0.77 } },
    { t: 4.8, angles: {} },
  ],
};

function progressAt(event, t) {
  const p = smoothstep((t - event.t0) / (event.t1 - event.t0));
  return event.direction === 1 ? p : 1 - p;
}

function locationAt(event, t) {
  return route.atDistance(progressAt(event, t) * route.length);
}

export function sampleBoat(t, event) {
  const [x, y] = locationAt(event, t);
  const p = progressAt(event, t);
  const [ax, ay] = route.atDistance(clamp01(p - 0.000001) * route.length);
  const [bx, by] = route.atDistance(clamp01(p + 0.000001) * route.length);
  const angle = Math.atan2(by - ay, bx - ax);
  const strength = smoothstep((t - event.t0) / 2) * smoothstep((event.t1 - t) / 2);
  const relaxed = pose(boatmanRig);
  const moving = pose(boatmanRig, poleStroke, t - event.t0);
  const angles = Object.fromEntries(boatmanRig.parts.map(({ id }) => [id, lerp(relaxed[id], moving[id], strength)]));
  const z = 61;
  // Change ends while moored before the return trip.
  const side = event.direction * (2 * smoothstep((t - event.t0 + 18) / 12) - 1);
  const along = side * hullWidth * 0.31;
  const deck = -hullHeight * 0.67;
  const feet = [x + along * Math.cos(angle) - deck * Math.sin(angle),
    y + along * Math.sin(angle) + deck * Math.cos(angle)];
  const scale = 0.62;
  const parts = frameParts(boatmanRig, worldTransforms(boatmanRig, angles, feet, scale), z, scale, 0.78);
  return { id: "boat", kind: "boat", x, y, z, angleDeg: degrees(angle), alpha: 0.72,
    hullWidth, hullHeight, parts };
}

export function sampleWake(t, event) {
  const left = [];
  const right = [];
  for (let i = 0; i <= 16; i++) {
    const age = i * wakeLife / 16;
    const past = t - age;
    const [x, y] = locationAt(event, past);
    const emitted = smoothstep((past - event.t0) / 3) * smoothstep((event.t1 - past) / 3);
    const alpha = 0.21 * emitted * (1 - smoothstep(age / wakeLife));
    const stern = x - event.direction * hullWidth * 0.45;
    const opening = 0.002 + age * 0.0045;
    left.push({ x: stern, y: y - opening, alpha });
    right.push({ x: stern, y: y + opening, alpha });
  }
  return { id: "wake", z: 60, strokeWidth: 0.0022, alpha: 1, left, right };
}
