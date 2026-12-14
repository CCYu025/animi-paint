import { clamp01, degrees, lerp, smoothstep } from "./math.mjs";

export function pose(rig, action, t, phase = 0) {
  if (!action?.keys.length) {
    return Object.fromEntries(rig.parts.map(({ id, rest }) => [id, rest]));
  }
  const { duration, keys, loop } = action;
  const time = loop && duration > 0
    ? ((t + phase) % duration + duration) % duration
    : clamp01(duration > 0 ? (t + phase) / duration : 0) * duration;
  const after = keys.findIndex((key) => key.t >= time);
  const right = keys[after < 0 ? keys.length - 1 : after];
  const left = keys[Math.max(0, (after < 0 ? keys.length : after) - 1)];
  const u = right.t === left.t ? 0 : smoothstep((time - left.t) / (right.t - left.t));

  return Object.fromEntries(rig.parts.map(({ id, rest }) =>
    [id, lerp(left.angles[id] ?? rest, right.angles[id] ?? rest, u)],
  ));
}

export function worldTransforms(rig, angles, origin, scale = 1) {
  const transforms = {};
  const parts = new Map(rig.parts.map((part) => [part.id, part]));

  function resolve(part) {
    if (Object.hasOwn(transforms, part.id)) return transforms[part.id];
    const parent = part.parent == null ? null : resolve(parts.get(part.parent));
    const [ox, oy] = parent ? [parent.x, parent.y] : origin;
    const parentAngle = parent?.angle ?? 0;
    const [px, py] = part.pivot;
    const cos = Math.cos(parentAngle);
    const sin = Math.sin(parentAngle);
    const x = ox + scale * (px * cos - py * sin);
    const y = oy + scale * (px * sin + py * cos);
    const angle = parentAngle + (angles[part.id] ?? part.rest);
    const length = part.length * scale;
    const transform = { x, y, angle, tipX: x + length * Math.cos(angle), tipY: y + length * Math.sin(angle) };
    Object.defineProperty(transforms, part.id, { value: transform, enumerable: true });
    return transform;
  }

  for (const part of rig.parts) resolve(part);
  return transforms;
}

export function frameParts(rig, transforms, z, scale, alpha) {
  return rig.parts.map((part, index) => {
    const { angle, ...points } = transforms[part.id];
    return { id: part.id, draw: part.draw, z: z + (index + 1) / 100,
      ...points, worldDeg: degrees(angle), length: part.length * scale, scale, alpha };
  });
}
