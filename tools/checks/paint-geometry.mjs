const radians = Math.PI / 180;
const matrix = (x, y, angle, w, h) => ({
  a: Math.cos(angle) * w, b: Math.sin(angle) * w,
  c: -Math.sin(angle) * h, d: Math.cos(angle) * h, e: x, f: y,
});

export function project(m, x, y) {
  return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
}

export function expectedMatrix(core, { draw, element }, asset) {
  const w = core.width;
  const { x, y, worldDeg, angleDeg, width, height, hullWidth, hullHeight } = element;
  if (asset) {
    let m;
    if (asset.kind === "static") {
      const [atX, atY] = asset.at;
      const scale = w * asset.width / asset.pixels[0];
      m = matrix(core.x + w * atX, core.y + w * atY, 0, scale, scale);
    } else {
      // Solve the similarity transform that maps the PNG vector to the actual
      // joint-to-tip vector. This does not use the renderer's angle or scale.
      const [ax, ay] = asset.anchor;
      const dx = asset.tip[0] - ax, dy = asset.tip[1] - ay;
      const vx = w * (element.tipX - x), vy = w * (element.tipY - y);
      const norm = dx * dx + dy * dy;
      const a = (vx * dx + vy * dy) / norm;
      const b = (vy * dx - vx * dy) / norm;
      m = { a, b, c: -b, d: a, e: core.x + w * x, f: core.y + w * y };
    }
    [m.e, m.f] = project(m, -asset.anchor[0], -asset.anchor[1]);
    return m;
  }
  if (element.points || draw === "wake") return matrix(core.x, core.y, 0, w, w);
  return matrix(core.x + w * x, core.y + w * y, (worldDeg ?? angleDeg ?? 0) * radians,
    w * (hullWidth ?? width), w * (hullHeight ?? height));
}

export function scaled(matrix, x = 1, y = 1) {
  return { ...matrix, a: matrix.a * x, b: matrix.b * x, c: matrix.c * y, d: matrix.d * y };
}

export function expectedBounds(base, shapes) {
  if (!shapes.length) return null;
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  function include(x, y, rx, ry) {
    left = Math.min(left, x - rx);
    right = Math.max(right, x + rx);
    top = Math.min(top, y - ry);
    bottom = Math.max(bottom, y + ry);
  }
  for (const shape of shapes) {
    if (shape.points) {
      const rx = shape.radius * Math.hypot(base.a, base.c);
      const ry = shape.radius * Math.hypot(base.b, base.d);
      for (const point of shape.points) include(...project(base, ...point), rx, ry);
    } else {
      const { a, b, c, d } = base;
      const cos = Math.cos(shape.angle), sin = Math.sin(shape.angle);
      const [rx, ry] = shape.axes;
      include(...project(base, ...shape.center),
        Math.hypot(rx * (a*cos + c*sin), ry * (-a*sin + c*cos)),
        Math.hypot(rx * (b*cos + d*sin), ry * (-b*sin + d*cos)));
    }
  }
  return { left, right, top, bottom };
}

export function alphaBounds({ data, width, height }) {
  let left = width, top = height, right = 0, bottom = 0, pixels = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[4 * (y * width + x) + 3]) continue;
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
      pixels++;
    }
  }
  return pixels ? { left, right, top, bottom, pixels } : null;
}
