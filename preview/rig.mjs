// A pivot belongs to the parent coordinate system. An anchor belongs to the shape.
export function prepareRig({ parts, clips }) {
  const byId = new Map(parts.map(part => [part.id, {
    ...part,
    path: new Path2D(part.shape),
  }]));
  const hierarchy = [];
  const visit = part => {
    if (hierarchy.includes(part)) return;
    if (part.parent) visit(byId.get(part.parent));
    hierarchy.push(part);
  };
  byId.forEach(visit);
  return { byId, hierarchy, layers: [...hierarchy].sort((a, b) => a.z - b.z), clips };
}

function sample(keys, time) {
  if (!keys) return 0;
  for (let index = 1; index < keys.length; index++) {
    const [end, next] = keys[index];
    if (time <= end) {
      const [start, previous] = keys[index - 1];
      const fraction = (time - start) / (end - start);
      const eased = (1 - Math.cos(Math.PI * fraction)) / 2;
      return previous + (next - previous) * eased;
    }
  }
  return keys.at(-1)[1];
}

export function drawRig(ctx, rig, clipId, time, placement, joints, angleOffset) {
  const { x, y, scale = 1, facing = 1, tilt = 0, opacity = 1 } = placement;
  const root = new DOMMatrix().translateSelf(x, y).rotateSelf(tilt).scaleSelf(scale * facing, scale);
  const clip = rig.clips?.[clipId];
  const elapsed = clip ? time % clip.duration : 0;
  for (const part of rig.hierarchy) {
    const parent = part.parent ? rig.byId.get(part.parent).matrix : root;
    const baseAngle = sample(clip?.tracks[part.id], elapsed);
    const angle = baseAngle + (angleOffset?.(part, baseAngle) ?? 0);
    part.matrix = parent.translate(...part.pivot).rotate(angle).translate(-part.anchor[0], -part.anchor[1]);
  }

  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const part of rig.layers) {
    ctx.save();
    const { a, b, c, d, e, f } = part.matrix;
    ctx.transform(a, b, c, d, e, f);
    ctx.fillStyle = part.fill;
    ctx.strokeStyle = joints ? '#763c36' : part.stroke ?? '#554739';
    ctx.lineWidth = joints ? 1.4 : 0.9;
    ctx.fill(part.path);
    ctx.stroke(part.path);
    ctx.restore();
  }
  if (joints) {
    // Draw markers after the silhouettes so overlapping pieces cannot hide them.
    ctx.fillStyle = '#a6352e';
    ctx.beginPath();
    for (const part of rig.layers) {
      const point = part.matrix.transformPoint({ x: part.anchor[0], y: part.anchor[1] });
      ctx.moveTo(point.x + 3, point.y);
      ctx.arc(point.x, point.y, 3, 0, 2 * Math.PI);
    }
    ctx.fill();
  }
  ctx.restore();
}
