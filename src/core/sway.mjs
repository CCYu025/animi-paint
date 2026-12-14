import { radians, tau } from "./math.mjs";
import { pose, worldTransforms } from "./rig.mjs";

const speciesSettings = {
  pine: { flexibility: 1, period: 5.1 },
  willow: { flexibility: 1.85, period: 3.7 },
  bamboo: { flexibility: 1.35, period: 2.6 },
};

export function swayLimit(strength) {
  return 4 + 20 * Math.min(0.3, Math.max(0, strength - 0.4));
}

export function swayComponents(species, wind, t, phase, amplitude, room) {
  const { flexibility, period } = speciesSettings[species];
  const bias = wind.dir * wind.strength * 7 * (0.92 + 0.08 * flexibility) * amplitude;
  const oscillation = wind.strength * (2.3 + 3 * wind.strength) * flexibility *
    amplitude * Math.sin(tau * t / period + phase);
  const limitedBias = room * Math.tanh(bias / room);
  return { biasDeg: limitedBias, oscillationDeg: room * Math.tanh((bias + oscillation) / room) - limitedBias };
}

export function createSway({ rig, species, origin, scale = 1, wind }) {
  const rest = worldTransforms(rig, pose(rig), origin, scale);
  const parents = new Set(rig.parts.map(({ parent }) => parent));
  const byId = new Map(rig.parts.map((part, index) => [part.id, { part, index }]));
  const depth = (part) => part.parent == null ? 0 : 1 + depth(byId.get(part.parent).part);
  const reach = (part) => part.parent == null ? 0 : Math.hypot(...part.pivot) + reach(byId.get(part.parent).part);
  const maxInternalDepth = Math.max(0, ...rig.parts.filter(({ id }) => parents.has(id)).map(depth));
  const internalCap = 1.7;
  for (const info of byId.values()) {
    const { part } = info;
    info.weight = 2 ** depth(part) / (2 ** (maxInternalDepth + 1) - 1);
    info.tipTravel = scale * (reach(part) * radians(internalCap) + part.length * radians(10));
  }

  return function sample(t) {
    const angles = {};
    const sway = {};
    const cumulative = new Map();
    function resolve(part) {
      if (cumulative.has(part.id)) return cumulative.get(part.id);
      const inherited = part.parent == null ? 0 : resolve(byId.get(part.parent).part);
      const isTip = !parents.has(part.id);
      const { weight, tipTravel, index } = byId.get(part.id);
      const x = rest[part.id].tipX;
      const localWind = wind(x, t);
      // Keep some room for the terminal joint even when the wind is stronger upstream.
      // A gust has one peak across the painting. The weaker endpoint bounds the wind
      // throughout the tip's possible travel, including its final displaced position.
      const minStrength = isTip ? Math.min(wind(x - tipTravel, t).strength, wind(x + tipTravel, t).strength) : 0;
      const room = isTip ? swayLimit(minStrength) - Math.abs(inherited) : internalCap * weight;
      const amplitude = (isTip ? 1.25 : 0.52 * weight) / (part.stiffness ?? 1);
      const phase = index * Math.PI * (3 - Math.sqrt(5));
      const components = swayComponents(species, localWind, t, phase, amplitude, room);
      const local = components.biasDeg + components.oscillationDeg;
      sway[part.id] = components;
      angles[part.id] = part.rest + radians(local);
      cumulative.set(part.id, inherited + local);
      return inherited + local;
    }
    for (const part of rig.parts) resolve(part);
    return { transforms: worldTransforms(rig, angles, origin, scale), rest, sway };
  };
}
