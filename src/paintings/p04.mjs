import { sampleBoat, sampleWake, boatmanRig } from "../beings/boat.mjs";
import { samplePerson, personRig } from "../beings/person.mjs";
import { createFlock, gooseRig } from "../core/flock.mjs";
import { degrees } from "../core/math.mjs";
import { createSchedule, cycleIndexAt } from "../core/path.mjs";
import { frameParts } from "../core/rig.mjs";
import { createSway } from "../core/sway.mjs";
import { createWind } from "../core/wind.mjs";
import { createClouds } from "../nature/clouds.mjs";
import { pineRig } from "../nature/pine.mjs";
import { createWater } from "../nature/water.mjs";
import { ornament, spriteCode } from "./p04-assets.mjs";

function freezeData(value) {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freezeData(child);
    Object.freeze(value);
  }
  return value;
}

export const palette = freezeData({
  paperRGB: [245, 237, 218],
  ink: "#2b2620",
  ochre: "#aa957d",
  indigo: "#829093",
  gamboge: "#b4a483",
  seal: "#b03a2e",
  saturationThreshold: 0.5,
  valueThreshold: 0.35,
});

const shore = [[0.37, 2.034], [0.285, 2.095], [0.30, 2.18], [0.214, 2.24], [0.18, 2.4]];
const scenery = freezeData([
  { id: "paper", z: 0, draw: "paper", x: 0, y: 0, width: 1, height: 2.4, alpha: 1 },
  { id: "far-ridge", z: 10, draw: "far-ridge", strokeWidth: 0.003, x: 0.58, y: 1.42, fadeY: 1.60, alpha: 0.14,
    points: [[0.26, 1.60], [0.37, 1.57], [0.60, 1.50], [0.74, 1.42], [0.86, 1.48], [0.94, 1.45], [1, 1.49]] },
  { id: "near-ridge", z: 11, draw: "near-ridge", strokeWidth: 0.003, x: 0.28, y: 1.50, fadeY: 1.69, alpha: 0.19,
    points: [[0, 1.65], [0.20, 1.58], [0.35, 1.50], [0.50, 1.57], [0.65, 1.60], [0.92, 1.65], [1, 1.69]] },
  { id: "water", z: 50, draw: "water", x: 0.18, y: 1.90, width: 0.82, height: 0.50, alpha: 0.11, shore },
  { id: "cliff", z: 80, draw: "cliff", strokeWidth: 0.009, x: 0, y: 1.96, alpha: 0.66,
    points: [[0, 1.97], [0.09, 1.90], [0.18, 1.93], [0.206, 1.981], [0.346, 1.981], ...shore, [0, 2.4]] },
  ornament("title", 109),
  ornament("seal", 110),
]);

// Cross-sections in rig units. Other articulated parts use a square local
// coordinate system with one side equal to the length of the joint.
const thicknessByStyle = {
  "pine-trunk": 0.046, "pine-branch": 0.022, "pine-twig": 0.012,
  "boatman-arm": 0.006, pole: 0.002, "robe-leg": 0.009,
  "robe-sleeve": 0.012, shoe: 0.005, sash: 0.005, "goose-head": 0.18,
};

const pineOrigin = freezeData([0.155, 1.955]);
const tips = pineRig.parts.filter(({ id }) => !pineRig.parts.some(({ parent }) => parent === id));
export const spriteStyles = Object.freeze(Object.fromEntries([boatmanRig, personRig, pineRig].flatMap(rig =>
  rig.parts.map(({ id, draw }) => [spriteCode(rig.id, id), draw]))));
const thickness = { ...thicknessByStyle, ...Object.fromEntries(Object.entries(spriteStyles)
  .map(([draw, style]) => [draw, thicknessByStyle[style]])) };

export const drawCodes = Object.freeze([...new Set([
  ...scenery.map(({ draw }) => draw),
  "cloud", "ripple", "wake", "boat",
  ...gooseRig.parts.map(({ draw }) => draw),
  ...Object.keys(spriteStyles),
])]);

// The renderer supplies the procedural callbacks. Image entries use the same draw codes.
export function createDrawRegistry(drawings) {
  return Object.fromEntries(drawCodes.map((code) => {
    const entry = drawings[code];
    if (typeof entry === "function") return [code, { kind: "proc", fn: entry }];
    if (entry?.kind === "proc" && typeof entry.fn === "function") return [code, entry];
    if (entry?.kind === "image" && typeof entry.src === "string" &&
        Array.isArray(entry.anchor) && (entry.space === "tile" || Number.isFinite(entry.scale))) return [code, entry];
    throw new TypeError(`Missing or invalid drawing for ${code}`);
  }));
}

function activities(rng, t0, index) {
  const flightStart = t0 + rng.range(65, 75);
  const flightEnd = flightStart + rng.range(94, 98);
  const boatStart = flightEnd - 32;
  const boatEnd = boatStart + 48;
  const walkStart = boatEnd + rng.range(6, 10);
  const event = (kind, start, end, extra) => ({ id: `${kind}-${index}`, kind, t0: start, t1: end, ...extra });
  return [
    event("flock", flightStart, flightEnd, {
      direction: rng.pick([-1, 1]), altitude: rng.range(0.49, 0.72), distance: rng.range(0.24, 0.78),
    }),
    event("look", boatStart + 2, boatStart + 6),
    event("boat", boatStart, boatEnd, { direction: index % 2 === 0 ? 1 : -1 }),
    event("walk", walkStart, walkStart + 7.5),
  ];
}

function createPainting(seed) {
  const wind = createWind({ seed, dir: -1 });
  const schedule = createSchedule({ seed, gustsBetween: wind.gustsBetween, activities });
  const clouds = createClouds(seed, wind);
  const water = createWater(seed, wind);
  const pine = createSway({ rig: pineRig, species: "pine", origin: pineOrigin, wind });
  let lastCycle;
  let lastFlight;
  let flock;

  function cycle(index) {
    if (lastCycle?.index !== index) lastCycle = freezeData(schedule(index));
    return lastCycle;
  }

  function sample(t) {
    const { events, ...bounds } = cycle(cycleIndexAt(seed, t));
    const byKind = (kind) => events.find((event) => event.kind === kind);
    const boatEvent = byKind("boat");
    const flight = byKind("flock");
    const person = samplePerson(t, byKind("walk"), byKind("look"), wind);
    const boat = sampleBoat(t, boatEvent);
    const wake = sampleWake(t, boatEvent);
    const beings = [
      { id: person.id, kind: person.kind, x: person.x, y: person.y },
      { id: boat.id, kind: boat.kind, x: boat.x, y: boat.y },
    ];
    let birds = [];
    if (flight && t >= flight.t0 && t < flight.t1) {
      if (lastFlight !== flight.id) {
        flock = createFlock({ seed, event: flight, wind });
        lastFlight = flight.id;
      }
      birds = flock.sample(t);
      beings.push({
        id: flight.id, kind: "flock",
        x: birds.reduce((sum, bird) => sum + bird.x, 0) / birds.length,
        y: birds.reduce((sum, bird) => sum + bird.y, 0) / birds.length,
      });
    }
    const cloudTiles = clouds.sample(t);
    const ripples = water(t);
    const { transforms, rest, sway } = pine(t);
    const treeParts = frameParts(pineRig, transforms, 100, 1, 0.75);
    for (const part of treeParts) Object.assign(part, sway[part.id]);
    const branchTips = tips.map(({ id }) => ({
      id, species: "pine", worldDeg: degrees(transforms[id].angle), restWorldDeg: degrees(rest[id].angle),
      tipX: transforms[id].tipX, tipY: transforms[id].tipY, restTipX: rest[id].tipX, restTipY: rest[id].tipY,
      localWind: wind(transforms[id].tipX, t).strength, ...sway[id],
    }));

    branchTips.push(person.parts.find(part => part.id === "sash"));

    function layer(element, draw, id = element.id) {
      return { id, z: element.z, draw, element };
    }
    const layers = [
      ...scenery.map((element) => {
        if (element.draw === "far-ridge" || element.draw === "near-ridge") {
          return layer({ ...element, draw: "ridge" }, element.draw);
        }
        return layer(element, element.draw);
      }),
      ...cloudTiles.map((element) => layer(element, "cloud")),
      ...ripples.map((element) => layer(element, "ripple")),
      layer(wake, "wake"),
      layer(boat, "boat"),
    ];
    for (const entity of [...birds, boat, person, { id: "pine", parts: treeParts }]) {
      for (const part of entity.parts) {
        const rig = entity.id === "boat" ? "boatman" : entity.id;
        const candidate = spriteCode(rig, part.id);
        const draw = Object.hasOwn(spriteStyles, candidate) ? candidate : part.draw;
        part.width = part.length;
        part.height = thickness[draw] ? thickness[draw] * part.scale : part.length;
        layers.push(layer(part, draw, `${entity.id}/${part.id}`));
      }
    }
    layers.sort((a, b) => a.z - b.z);

    return {
      t, seed, wind: wind(0.5, t), paperRGB: palette.paperRGB, palette,
      beings, birds, clouds: cloudTiles, cloudMasks: clouds.masks, ripples, branchTips,
      layers, events, cycle: bounds,
    };
  }

  return { sample, cycle };
}

// Keep only the most recently used seed and flight. Cached values never depend on sampling order.
let painting;
let lastSeed;
function paintingFor(seed) {
  if (!painting || seed !== lastSeed) {
    painting = createPainting(seed);
    lastSeed = seed;
  }
  return painting;
}

export function sampleFrame(seed, t) {
  return paintingFor(seed).sample(t);
}

export function scheduleCycle(seed, index) {
  return paintingFor(seed).cycle(index);
}
