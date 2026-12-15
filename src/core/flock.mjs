import { clamp01, degrees, lerp, smoothstep, tau } from "./math.mjs";
import { cubicBezier } from "./path.mjs";
import { frameParts, worldTransforms } from "./rig.mjs";
import { createIndexedRng } from "./rng.mjs";

const step = 1 / 60;
export const gooseRig = {
  id: "goose",
  parts: [
    { id: "farInner", parent: "body", pivot: [0, 0], rest: -1.8, length: 0.43, draw: "goose-wing" },
    { id: "farOuter", parent: "farInner", pivot: [0.43, 0], rest: -0.25, length: 0.42, draw: "goose-wing-tip" },
    { id: "body", parent: null, pivot: [0, 0], rest: 0, length: 0.50, draw: "goose-body" },
    { id: "head", parent: "body", pivot: [0.38, 0], rest: -0.09, length: 0.37, draw: "goose-head" },
    { id: "nearInner", parent: "body", pivot: [0, 0], rest: 1.8, length: 0.48, draw: "goose-wing" },
    { id: "nearOuter", parent: "nearInner", pivot: [0.48, 0], rest: 0.25, length: 0.45, draw: "goose-wing-tip" },
  ],
};

function slotAt(leader, rank, side, spacing, heading) {
  const along = rank * spacing;
  const across = side * rank * spacing * 0.56;
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  return [leader.x - along * cos - across * sin, leader.y - along * sin + across * cos];
}

function wings(bird, elapsed, delay) {
  const t = elapsed - delay;
  const glide = smoothstep((t - bird.glide) / 1.6) * smoothstep((bird.glide + 6 - t) / 1.6);
  return lerp(
    0.5 * Math.sin(tau * bird.frequency * t + bird.phase),
    0.15,
    glide,
  );
}

export function createFlock({ seed, event, wind }) {
  const { id, t0, t1, direction, altitude, distance } = event;
  const rng = createIndexedRng(seed, Math.round(t0 * 1000), 5);
  const count = 5 + Math.floor(rng.next() * 5);
  const spacing = rng.range(0.019, 0.024);
  const path = cubicBezier([
    [direction === 1 ? -0.105 : 1.105, altitude],
    [0.5 - direction * 0.23, altitude - 0.035],
    [0.5 + direction * 0.26, altitude + 0.025],
    [direction === 1 ? 1.19 : -0.19, altitude - 0.04],
  ]);
  const speed = path.length / (t1 - t0 - 5);
  const birds = Array.from({ length: count }, (_, index) => {
    const depth = clamp01(distance + rng.range(-0.16, 0.16));
    return {
      id: `${id}-bird-${index}`,
      rank: Math.ceil(index / 2), side: index % 2 ? 1 : -1,
      phase: rng.range(0, tau), frequency: rng.range(0.7, 1.05), glide: rng.range(14, t1 - t0 - 9),
      scale: lerp(0.010, 0.020, depth), alpha: lerp(0.30, 0.66, depth),
    };
  });
  const headingFor = (dx, dy) => Math.atan2(dy * direction, dx * direction) + (direction === -1 ? Math.PI : 0);
  const initialHeading = headingFor(direction * 0.37, -0.035);
  const [x, y] = path.atDistance(0);
  const states = [{
    distance: 0,
    birds: birds.map((bird) => {
      const [sx, sy] = slotAt({ x, y }, bird.rank, bird.side, spacing, initialHeading);
      return { x: sx, y: sy, heading: initialHeading, vx: speed * direction, vy: 0 };
    }),
  }];

  function advance(previous, index) {
    const oldLeader = previous.birds[0];
    const elapsed = index * step;
    const air = wind(oldLeader.x, t0 + elapsed);
    const distanceAlong = previous.distance + speed * (1 + direction * air.dir * air.strength * 0.12) * step;
    const [lx, ly] = path.atDistance(distanceAlong);
    const y = ly + 0.003 * Math.sin(elapsed * 0.69);
    const vx = (lx - oldLeader.x) / step;
    const vy = (y - oldLeader.y) / step;
    const ahead = path.atDistance(distanceAlong + 0.003);
    const behind = path.atDistance(distanceAlong - 0.003);
    const heading = ahead[0] === behind[0] ? oldLeader.heading :
      headingFor(ahead[0] - behind[0], ahead[1] - behind[1]);
    const leader = { x: lx, y, vx, vy, heading };

    const followers = previous.birds.slice(1).map((old, i) => {
      const bird = birds[i + 1];
      const [tx, ty] = slotAt(leader, bird.rank, bird.side, spacing, heading);
      let pushX = 0;
      let pushY = 0;
      for (const other of previous.birds) {
        if (other === old) continue;
        const dx = old.x - other.x;
        const dy = old.y - other.y;
        const gap = Math.hypot(dx, dy);
        if (gap > 0 && gap < spacing * 0.65) {
          const push = (spacing * 0.65 - gap) * 1.2 / gap;
          pushX += dx * push;
          pushY += dy * push;
        }
      }
      const vx = lerp(old.vx, leader.vx + (tx - old.x) * 1.2 + pushX, step * 3);
      const vy = lerp(old.vy, leader.vy + (ty - old.y) * 1.2 + pushY, step * 3);
      return { x: old.x + vx * step, y: old.y + vy * step, vx, vy, heading };
    });
    return { distance: distanceAlong, birds: [leader, ...followers] };
  }

  function sample(t) {
    const elapsed = Math.max(0, Math.min(t1 - t0, t - t0));
    const position = elapsed * 60;
    const n = Math.floor(position);
    // Memoize the same fixed-step sequence for playback and for out-of-order seeks.
    while (states.length <= n + 1) states.push(advance(states.at(-1), states.length));
    const u = position - n;
    return birds.map((bird, i) => {
      const a = states[n].birds[i];
      const b = states[n + 1].birds[i];
      const x = lerp(a.x, b.x, u);
      const y = lerp(a.y, b.y, u);
      const angle = lerp(a.heading, b.heading, u);
      const inner = wings(bird, elapsed, 0);
      const outer = wings(bird, elapsed, 0.12);
      const angles = {
        body: angle, head: -0.09, farInner: -1.8 - inner, nearInner: 1.8 + inner,
        farOuter: -0.25 - outer, nearOuter: 0.25 + outer,
      };
      const z = 30 + i / 10;
      const alpha = bird.alpha * smoothstep(elapsed / 1.5) * smoothstep((t1 - t) / 2);
      const parts = frameParts(gooseRig, worldTransforms(gooseRig, angles, [x, y], bird.scale), z, bird.scale, alpha);
      return { id: bird.id, flockId: id, x, y, alpha, z, angleDeg: degrees(angle),
        innerWingDeg: degrees(angles.nearInner), outerWingDeg: degrees(angles.nearOuter), parts };
    });
  }

  // Expose configured rates independently of the angular sampling cadence.
  return { sample, frequencies: Object.freeze(birds.map(bird => bird.frequency)) };
}
