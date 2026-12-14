import { radians } from "../core/math.mjs";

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
  shapes(part) {
    const taper = (part.tipThickness ?? 0.65 * part.height) / (2 * part.height);
    const shapes = [
      polygon([[0,-0.5],[0.5,-0.25-taper/2],[1,-taper],[1,taper],[0.5,0.22+taper/2],[0,0.5]]),
      oval([0, 0], [0.49 * part.height / part.width, 0.49]),
    ];
    if (part.rootAngle !== undefined) {
      const project = pineLocal(part, part.rootAngle);
      shapes.push(polygon([[-0.047,0.051],[-0.020,-0.014],[0.030,-0.014],[0.049,0.041],
        [0.096,0.068],[0.043,0.053],[0.013,0.034]].map(project)));
    }
    return shapes;
  },
};

function pineLocal(part, angle, offset = 0) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return ([x, y]) => [offset + (x * cos + y * sin) / part.width, (y * cos - x * sin) / part.height];
}

const needleFan = [
  [[-0.031,-0.008],[-0.024,-0.016],[-0.014,-0.016],[-0.005,-0.021],[0.005,-0.018],
    [0.019,-0.019],[0.029,-0.009],[0.015,0.002],[0,0.008],[-0.016,0.003]],
  [[-0.034,-0.017],[-0.031,-0.018],[0.001,0.009],[-0.002,0.010]],
  [[-0.020,-0.028],[-0.017,-0.028],[0.001,0.006],[-0.001,0.008]],
  [[0.005,-0.026],[0.008,-0.026],[0.002,0.007],[-0.001,0.007]],
  [[0.032,-0.018],[0.034,-0.016],[0.002,0.008],[-0.001,0.006]],
];
const needleCluster = [[-0.028,0.011,-16,0.74],[-0.012,0.001,-8,0.95],
  [0.009,-0.004,9,1],[0.029,0.005,17,0.67]].flatMap(([cx, cy, tilt, size]) => {
  const cos = Math.cos(radians(tilt)) * size;
  const sin = Math.sin(radians(tilt)) * size;
  return needleFan.map(points => points.map(([x, y]) => [cx + x * cos - y * sin, cy + x * sin + y * cos]));
});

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
    trace: (rock, index) => {
      const seam = index - 1 - rock.facets.length;
      const alpha = index === 0 ? 1 : seam < 0 ? (index % 2 ? 0.9 : 0.64)
        : seam < rock.seams.length ? (seam % 2 ? 0.28 : 0.48) : 1;
      return { alpha: rock.alpha * alpha };
    },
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
    shapes(part) {
      const stem = 0.002 / part.height;
      const project = pineLocal(part, radians(part.worldDeg), 1);
      const scale = part.height / 0.045;
      return [
        polygon([[0,-stem],[1,-stem],[1,stem],[0,stem]]),
        ...needleCluster.map(points => polygon(points.map(([x, y]) => project([x * scale, y * scale])))),
      ];
    },
  },
  "goose-wing": feather,
  "goose-wing-tip": feather,
  "goose-head": limb,
  "goose-body": { shapes: () => [oval([0, 0], [1, 0.39])] },
  seal: { shapes: () => [box(0, 0, 1, 1)] },
};
