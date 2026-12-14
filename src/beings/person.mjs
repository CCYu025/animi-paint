import { clamp01, degrees, radians, smoothstep } from "../core/math.mjs";
import { frameParts, pose, worldTransforms } from "../core/rig.mjs";
import { swayComponents, swayLimit } from "../core/sway.mjs";

const scale = 0.67;
const ground = 1.466;
const hip = [0.263, ground - 0.058 * scale];
const lower = 0.031;
const upper = 0.031;
const trip = 0.024 * scale;
const shoulder = [0.043, 0];
const stance = 0.005 * scale;

export const personRig = {
  id: "literatus",
  parts: [
    { id: "farThigh", parent: null, pivot: [0, 0], rest: 1.6, length: upper, draw: "robe-leg" },
    { id: "farShin", parent: "farThigh", pivot: [upper, 0], rest: 0, length: lower, draw: "robe-leg" },
    { id: "farFoot", parent: "farShin", pivot: [lower, 0], rest: 0, length: 0.012, draw: "shoe" },
    { id: "nearThigh", parent: null, pivot: [0, 0], rest: 1.5, length: upper, draw: "robe-leg" },
    { id: "nearShin", parent: "nearThigh", pivot: [upper, 0], rest: 0, length: lower, draw: "robe-leg" },
    { id: "nearFoot", parent: "nearShin", pivot: [lower, 0], rest: 0, length: 0.013, draw: "shoe" },
    { id: "torso", parent: null, pivot: [0, 0], rest: -1.51, length: 0.052, draw: "robe" },
    { id: "upperArm", parent: "torso", pivot: shoulder, rest: 2.70, length: 0.023, draw: "robe-sleeve" },
    { id: "forearm", parent: "upperArm", pivot: [0.023, 0], rest: -0.65, length: 0.019, draw: "robe-sleeve" },
    { id: "head", parent: "torso", pivot: [0.052, 0], rest: -0.23, length: 0.022, draw: "literatus-head" },
    { id: "sash", parent: "torso", pivot: [0.012, 0.005], rest: 3.34, length: 0.036, draw: "sash" },
  ],
};

const look = {
  id: "look", duration: 4, loop: false,
  keys: [
    { t: 0, angles: { head: -0.23 } },
    { t: 1.4, angles: { head: -0.49 } },
    { t: 2.6, angles: { head: -0.37 } },
    { t: 4, angles: { head: -0.23 } },
  ],
};

function footAt(progress, side) {
  const steps = progress * 4;
  const first = steps - (side === "far" ? 0 : 1);
  const second = first - 2;
  const reach = (smoothstep(first) + smoothstep(second)) * trip / 2;
  const lift = (Math.sin(Math.PI * clamp01(first)) ** 2 +
    Math.sin(Math.PI * clamp01(second)) ** 2) * 0.005 * scale;
  return [hip[0] + (side === "far" ? -stance : stance) + reach, ground - lift];
}

function plantFoot(angles, side, [footX, footY], x) {
  const dx = footX - x;
  const dy = footY - hip[1];
  const distance = Math.hypot(dx, dy);
  const knee = 2 * Math.acos(Math.min(1, distance / ((upper + lower) * scale)));
  const thigh = Math.atan2(dy, dx) - knee / 2;
  angles[`${side}Thigh`] = thigh;
  angles[`${side}Shin`] = knee;
  angles[`${side}Foot`] = -thigh - knee;
}

export function samplePerson(t, walkEvent, lookEvent, wind) {
  const outing = walkEvent ? clamp01((t - walkEvent.t0) / (walkEvent.t1 - walkEvent.t0)) : 0;
  const progress = 1 - Math.abs(2 * outing - 1);
  const x = hip[0] + trip * smoothstep(progress);
  const angles = pose(personRig, lookEvent ? look : null, t - (lookEvent?.t0 ?? t));
  angles.torso += radians(2.2) * Math.sin(4 * Math.PI * progress) * Math.sin(Math.PI * progress);
  for (const side of ["far", "near"]) plantFoot(angles, side, footAt(progress, side), x);

  // Hold the walking pose fixed when measuring wind displacement.
  const origin = [x, hip[1]];
  const rest = worldTransforms(personRig, angles, origin, scale).sash;
  const air = wind(rest.tipX, t);
  const sashSway = swayComponents("willow", air, t, 0.3, 0.8, swayLimit(air.strength));
  // A hanging part bends toward the wind when its rotation decreases for rightward wind.
  angles.sash -= radians(sashSway.biasDeg + sashSway.oscillationDeg);
  const z = 90;
  const parts = frameParts(personRig, worldTransforms(personRig, angles, origin, scale), z, scale, 0.92);
  const sash = parts.find(({ id }) => id === "sash");
  Object.assign(sash, sashSway, { species: "willow", restWorldDeg: degrees(rest.angle),
    restTipX: rest.tipX, restTipY: rest.tipY, localWind: wind(sash.tipX, t).strength });
  return { id: "literatus", kind: "person", x, y: hip[1], z, angleDeg: 0, alpha: 0.92, parts };
}
