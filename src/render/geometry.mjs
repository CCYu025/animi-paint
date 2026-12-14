// Proc contracts used by the verifier. Outlines are in the drawing's local
// coordinates. Stroke radii and oval axes contribute to the projected bounds.
const polygon = (points, radius = 0) => ({ points, radius });
const box = (left, top, right, bottom) => polygon([[left, top], [right, top], [right, bottom], [left, bottom]]);
const oval = (center, axes, angle = 0) => ({ center, axes, angle });
const limb = {
  shapes: part => [polygon([[0, 0], [1, 0]], 0.5 * part.height / part.width)],
  trace: part => ({ yScale: part.width / part.height }),
  // The outline and its radius are specified before the circular-cap correction.
  shapeScale: part => [1, part.width / part.height],
};

const bough = {
  shapes: () => [polygon([[-0.02,-0.59],[0.28,-0.50],[0.57,-0.12],[0.82,-0.31],[1.03,-0.12],
    [1,0.14],[0.81,0.03],[0.57,0.43],[0.27,0.28],[0,0.63]])],
  trace: (part, index) => ({ alpha: part.alpha * (index === 0 ? 1 : 0.34) }),
};

const head = {
  shapes: () => [oval([0.52, 0], [0.58, 0.43]), box(0.88, -0.48, 1.22, 0.38),
    oval([0.48, 0.19], [0.37, 0.29])],
};
const feather = {
  shapes: () => [polygon([[-0.13,0],[0.22,-0.26],[1.18,-0.04],[0.76,0.16],[0,0.17]])],
};
const robe = hem => ({
  shapes: () => [polygon([[hem,-0.40],[0.42,-0.21],[0.88,-0.27],[1,0],[0.9,0.23],
    [0.23,0.17],[hem,0.42]], 0.0275)],
});

function wakeSegments({ left, right }) {
  return [left, right].flatMap(arm => arm.slice(1).map((b, i) => [arm[i], b]));
}

export const procGeometry = {
  paper: { shapes: () => [box(0, 0, 1, 1)] },
  ridge: {
    shapes: ({ points, fadeY, strokeWidth }) => [
      polygon(points, strokeWidth / 2),
      polygon([...points, [points.at(-1)[0], fadeY], [points[0][0], fadeY]]),
    ],
  },
  water: {
    shapes: () => [box(0, 0, 1, 1)],
    trace: () => ({ xScale: 1 / 512, yScale: 1 / 320 }),
  },
  cloud: { shapes: () => [box(-0.5, -0.5, 0.5, 0.5)] },
  ripple: {
    shapes: ({ points, strokeWidth }) => {
      const [a, b, c] = points;
      // The path is a world-space quadratic with round caps.
      const samples = Array.from({ length: 17 }, (_, i) => {
        const t = i / 16;
        const u = 1 - t;
        return [0, 1].map(axis => u*u*a[axis] + 2*u*t*b[axis] + t*t*c[axis]);
      });
      return [polygon(samples, strokeWidth / 2)];
    },
  },
  wake: {
    shapes: trail => wakeSegments(trail).filter(([a]) => a.alpha >= 0.5 / 255)
      .map(([a, b]) => polygon([[a.x, a.y], [b.x, b.y]], trail.strokeWidth / 2)),
    trace: (trail, index) => {
      const side = index < trail.left.length - 1 ? trail.left : trail.right;
      return { alpha: side[index % (trail.left.length - 1)]?.alpha };
    },
    opacity: trail => Math.max(...[...trail.left, ...trail.right].map(point => point.alpha)),
  },
  boat: { shapes: () => [box(-0.5, -1, 0.5, 0)] },
  "boatman-robe": robe(0),
  "boatman-head": head,
  "boatman-arm": limb,
  pole: limb,
  cliff: {
    shapes: ({ points }) => [polygon(points)],
    trace: (rock, index) => ({ alpha: rock.alpha * (index < 5 ? 0.5 : 1) }),
  },
  robe: robe(-0.8),
  "robe-leg": limb,
  "robe-sleeve": limb,
  shoe: limb,
  "literatus-head": head,
  sash: limb,
  "pine-trunk": bough,
  "pine-branch": bough,
  "pine-twig": bough,
  "pine-needles": {
    shapes: () => [[0,0],[0.48,-0.48],[0.46,0.49],[0.88,0.08],[0.17,0.83]].flatMap(([x, y]) => [
      oval([x, y], [0.39, 0.64], 0.36),
      // The oval and this range cover the splayed needles.
      oval([x, y], [0.49, 0.784]),
    ]),
    trace: (part, index) => ({ alpha: part.alpha * (index % 16 === 0 ? 0.42 : 1) }),
  },
  "goose-wing": feather,
  "goose-wing-tip": feather,
  "goose-head": limb,
  "goose-body": { shapes: () => [oval([0, 0], [1, 0.39])] },
  seal: { shapes: () => [box(0, 0, 1, 1)] },
};
