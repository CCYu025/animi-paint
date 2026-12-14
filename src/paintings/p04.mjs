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

const shore = [[0.39, 1.558], [0.422, 1.661], [0.364, 1.781], [0.316, 1.817],
    [0.33, 1.935], [0.254, 2.014], [0.257, 2.09], [0.331, 2.156],
    [0.318, 2.214], [0.403, 2.287], [0.49, 2.346], [0.512, 2.4]];
const scenery = freezeData([
  { id: "paper", z: 0, draw: "paper", x: 0, y: 0, width: 1, height: 2.4, alpha: 1 },
  { id: "far-ridge", z: 10, draw: "ridge", strokeWidth: 0.003, x: 0, y: 1.196,
    fadeY: 1.765, alpha: 0.16, points: [[0, 1.67], [0.078, 1.557], [0.185, 1.418], [0.309, 1.315],
      [0.379, 1.369], [0.467, 1.239], [0.524, 1.196], [0.589, 1.232],
      [0.661, 1.382], [0.753, 1.42], [0.851, 1.522], [1, 1.563]] },
  { id: "near-ridge", z: 11, draw: "ridge", strokeWidth: 0.003, x: 0.152, y: 1.566,
    fadeY: 1.947, alpha: 0.21, points: [[0.152, 1.889], [0.26, 1.772], [0.391, 1.693], [0.467, 1.606],
      [0.528, 1.633], [0.617, 1.566], [0.714, 1.671], [0.819, 1.726],
      [0.902, 1.731], [1, 1.782]] },
  { id: "water", z: 50, draw: "water", x: 0.254, y: 1.654, width: 0.746, height: 0.746, alpha: 0.11, shore },
  { id: "cliff", z: 80, draw: "cliff", strokeWidth: 0.009, x: 0, y: 1.369, alpha: 0.82,
    points: [[0, 1.437], [0.052, 1.369], [0.105, 1.371], [0.156, 1.428],
      [0.192, 1.466], [0.355, 1.466], [0.391, 1.505], ...shore, [0, 2.4]],
    facets: [
      [[0, 1.613], [0.187, 1.499], [0.37, 1.489], [0.287, 1.628], [0.198, 1.696], [0.166, 1.808], [0, 1.951]],
      [[0.421, 1.66], [0.337, 1.749], [0.25, 1.927], [0.253, 2.013], [0.162, 2.109], [0.052, 2.4], [0, 2.4], [0, 2.182], [0.128, 1.934]],
      [[0.321, 2.218], [0.403, 2.287], [0.512, 2.4], [0.169, 2.4], [0.223, 2.283]],
    ],
    seams: [
      [[0.106, 1.682], [0.226, 1.59], [0.304, 1.527]],
      [[0.045, 2.133], [0.128, 2.017], [0.189, 1.871]],
      [[0.172, 2.241], [0.224, 2.165], [0.266, 2.146]],
      [[0.226, 2.359], [0.293, 2.322], [0.341, 2.307]],
    ],
  },
  { id: "seal", z: 110, draw: "seal", x: 0.13, y: 0.23, width: 0.087, height: 0.087, alpha: 0.89 },
]);

// Cross-sections in rig units. Other articulated parts use a square local
// coordinate system with one side equal to the length of the joint.
const thickness = {
  "boatman-arm": 0.006, pole: 0.002, "robe-leg": 0.009,
  "robe-sleeve": 0.012, shoe: 0.005, sash: 0.005, "goose-head": 0.18,
};

const pineOrigin = freezeData([0.084, 1.402]);
const tips = pineRig.parts.filter(({ id }) => !pineRig.parts.some(({ parent }) => parent === id));
const rigs = [gooseRig, boatmanRig, personRig, pineRig];

// Permanent subjects must contribute even when every sampled frame claims an exemption.
export const requiredLayers = Object.freeze([
  "cliff", "boat", "seal", "far-ridge", "near-ridge", "water",
  ...personRig.parts.map(part => `literatus/${part.id}`),
  ...pineRig.parts.map(part => `pine/${part.id}`),
  ...boatmanRig.parts.map(part => `boat/${part.id}`),
]);

export const drawCodes = Object.freeze([...new Set([
  ...scenery.map(({ draw }) => draw),
  "cloud", "ripple", "wake", "boat",
  ...rigs.flatMap(({ parts }) => parts.map(({ draw }) => draw)),
])]);

// An exact image binding overrides a shared image binding and the proc for that draw code.
export function createDrawRegistry(drawings, images = new Map()) {
  const procedures = Object.fromEntries(drawCodes.map((code) => {
    const entry = drawings[code];
    if (typeof entry === "function") return [code, { kind: "proc", fn: entry }];
    if (entry?.kind === "proc" && typeof entry.fn === "function") return [code, entry];
    throw new TypeError(`Missing or invalid drawing for ${code}`);
  }));
  const resolve = images.size
    ? ({ id, draw }) => images.get(id) ?? images.get(draw) ?? procedures[draw]
    : ({ draw }) => procedures[draw];
  return { procedures, resolve };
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
      direction: rng.pick([-1, 1]), altitude: rng.range(0.46, 0.58), distance: rng.range(0.24, 0.78),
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
    for (const [index, part] of treeParts.entries()) {
      part.height = pineRig.parts[index].width;
      const next = pineRig.parts[index + 1];
      if (next?.parent === part.id && next.draw !== "pine-needles" && next.pivot[0] === part.length) {
        part.tipThickness = next.width;
      }
      Object.assign(part, sway[part.id]);
    }
    treeParts[0].rootAngle = rest[treeParts[0].id].angle;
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
      ...scenery.map((element) => layer(element, element.draw)),
      ...cloudTiles.map((element) => layer(element, "cloud")),
      ...ripples.map((element) => layer(element, "ripple")),
      layer(wake, "wake"),
      layer(boat, "boat"),
    ];
    for (const entity of [...birds, boat, person, { id: "pine", parts: treeParts }]) {
      for (const part of entity.parts) {
        part.width = part.length;
        part.height ??= thickness[part.draw] ? thickness[part.draw] * part.scale : part.length;
        layers.push(layer(part, part.draw, `${entity.id}/${part.id}`));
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
