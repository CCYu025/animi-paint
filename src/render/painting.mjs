import { createDrawRegistry } from "../paintings/p04.mjs";
import { lerp, radians, smoothstep } from "../core/math.mjs";
import { createMist } from "./clouds.mjs";
import { imageTransform } from "./assets.mjs";
import { procGeometry } from "./geometry.mjs";

function line(ctx, points, width) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  if (width) {
    ctx.lineWidth = width;
    ctx.stroke();
  } else {
    ctx.closePath();
    ctx.fill();
  }
}

function oval(ctx, x, y, rx, ry, angle = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  ctx.fill();
}

// Cache the two intersecting fades in local coordinates. The shore is shared with the cliff.
function waterWash(frame) {
  const water = frame.layers.find(layer => layer.draw === "water").element;
  const surface = document.createElement("canvas");
  const width = surface.width = 512;
  const height = surface.height = 320;
  const brush = surface.getContext("2d");
  brush.fillStyle = frame.palette.indigo;
  brush.fillRect(0, 0, width, height);
  const pixels = brush.getImageData(0, 0, width, height);
  const { shore } = water;
  for (let row = 0; row < height; row++) {
    const y = water.y + row / height * water.height;
    const next = shore.findIndex(point => point[1] >= y);
    const [ax, ay] = shore[Math.max(0, next - 1)];
    const [bx, by] = shore[next];
    const bank = next === 0 ? ax : lerp(ax, bx, (y - ay) / (by - ay));
    const horizon = smoothstep((y - water.y) / 0.19);
    for (let col = 0; col < width; col++) {
      const x = water.x + col / width * water.width;
      pixels.data[(row * width + col) * 4 + 3] = 255 * horizon * smoothstep((x - bank) / 0.105);
    }
  }
  brush.putImageData(pixels, 0, 0);
  const wash = brush.createPattern(surface, "no-repeat");
  return ctx => {
    ctx.save();
    ctx.scale(1 / width, 1 / height);
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  };
}

function ridge(ctx, { points, y, fadeY, strokeWidth }, palette) {
  const wash = ctx.createLinearGradient(0, y, 0, fadeY);
  wash.addColorStop(0, palette.ink);
  wash.addColorStop(0.65, palette.ink + "44");
  wash.addColorStop(1, palette.ink + "00");
  ctx.fillStyle = ctx.strokeStyle = wash;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.lineWidth = strokeWidth;
  ctx.stroke();
  ctx.lineTo(points.at(-1)[0], fadeY);
  ctx.lineTo(points[0][0], fadeY);
  ctx.fill();
}

function cliff(ctx, rock, palette) {
  const outline = rock.points;
  line(ctx, outline);
  ctx.clip();
  for (const [index, facet] of rock.facets.entries()) {
    ctx.globalAlpha = rock.alpha * (index % 2 ? 0.64 : 0.9);
    line(ctx, facet);
  }
  ctx.fillStyle = "rgb(" + palette.paperRGB.join(",") + ")";
  for (const [index, [first, bend, end]] of rock.seams.entries()) {
    ctx.globalAlpha = rock.alpha * (index % 2 ? 0.28 : 0.48);
    line(ctx, [first, bend, end, [bend[0] - 0.026, bend[1] + 0.055]]);
  }
  ctx.globalAlpha = rock.alpha;
  line(ctx, outline, rock.strokeWidth);
}

function pinePart(ctx, part) {
  ctx.beginPath();
  for (const shape of procGeometry[part.draw].shapes(part)) {
    if (shape.points) {
      const [first, ...rest] = shape.points;
      ctx.moveTo(...first);
      for (const point of rest) ctx.lineTo(...point);
    } else {
      const [x, y] = shape.center;
      const [rx, ry] = shape.axes;
      ctx.moveTo(x + rx, y);
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    }
    ctx.closePath();
  }
  ctx.fill();
}

function limb(ctx, part) {
  // Draw in a square coordinate system to keep the end caps circular.
  ctx.save();
  ctx.scale(1, part.width / part.height);
  line(ctx, [[0, 0], [1, 0]], part.height / part.width);
  ctx.restore();
}

function robe(ctx, { draw }, palette) {
  const hem = draw === "boatman-robe" ? 0 : -0.80;
  const shape = [[hem,-0.40],[0.42,-0.21],[0.88,-0.27],[1,0],[0.9,0.23],[0.23,0.17],[hem,0.42]];
  ctx.fillStyle = palette.indigo;
  line(ctx, shape);
  line(ctx, [...shape, shape[0]], 0.055);
  line(ctx, [[0.95,-0.08],[0.27,0.07],[hem,-0.14]], 0.042);
}

function head(ctx, part, palette) {
  oval(ctx, 0.52, 0, 0.58, 0.43);
  ctx.fillRect(0.88,-0.48,0.34,0.86);
  ctx.fillStyle = palette.ochre;
  oval(ctx, 0.48, 0.19, 0.37, 0.29);
}

function feather(ctx) {
  line(ctx, [[-0.13,0],[0.22,-0.26],[1.18,-0.04],[0.76,0.16],[0,0.17]]);
}

function wake(ctx, trail) {
  for (const arm of [trail.left, trail.right]) {
    for (let i = 1; i < arm.length; i++) {
      const a = arm[i-1];
      const b = arm[i];
      ctx.globalAlpha = a.alpha;
      line(ctx, [[a.x,a.y],[b.x,b.y]], trail.strokeWidth);
    }
  }
}

export function createPainter(initial, images = new Map()) {
  const { procedures, resolve: drawingFor } = createDrawRegistry({
    paper: (ctx, paper, palette) => {
      ctx.fillStyle = "rgb(" + palette.paperRGB.join(",") + ")";
      ctx.fillRect(0, 0, 1, 1);
    },
    ridge,
    water: waterWash(initial),
    cloud: createMist(initial),
    ripple: (ctx, { points, strokeWidth }) => {
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      ctx.quadraticCurveTo(...points[1], ...points[2]);
      ctx.lineWidth = strokeWidth;
      ctx.stroke();
    },
    wake,
    boat: (ctx, boat, palette) => {
      ctx.beginPath();
      ctx.moveTo(-0.5, -1);
      ctx.quadraticCurveTo(0, -0.26, 0.5, -1);
      ctx.bezierCurveTo(0.41, -0.10, 0.35, 0, 0.26, 0);
      ctx.lineTo(-0.26, 0);
      ctx.quadraticCurveTo(-0.4, 0, -0.5, -1);
      ctx.fill();
      ctx.strokeStyle = palette.ochre;
      ctx.beginPath();
      ctx.moveTo(-0.43, -0.69);
      ctx.quadraticCurveTo(0, -0.13, 0.43, -0.69);
      ctx.lineWidth = 0.075;
      ctx.stroke();
    },
    "boatman-robe": robe, "boatman-arm": limb, "boatman-head": head, pole: limb,
    cliff, robe, "robe-leg": limb, "robe-sleeve": limb,
    shoe: limb, "literatus-head": head,
    sash: (ctx, part, palette) => {
      ctx.strokeStyle = palette.ochre;
      limb(ctx, part);
    },
    "pine-trunk": pinePart, "pine-branch": pinePart, "pine-twig": pinePart,
    "pine-needles": pinePart,
    "goose-wing": feather, "goose-wing-tip": feather, "goose-head": limb,
    "goose-body": ctx => oval(ctx, 0, 0, 1, 0.39),
    seal: (ctx, seal, palette) => {
      ctx.fillStyle = palette.seal;
      ctx.fillRect(0, 0, 1, 1);
      ctx.strokeStyle = "rgb(" + palette.paperRGB.join(",") + ")";
      ctx.lineWidth = 0.055;
      ctx.strokeRect(0.13, 0.13, 0.74, 0.74);
      ctx.strokeRect(0.34, 0.34, 0.32, 0.32);
    },
  }, images);

  for (const [code, entry] of Object.entries(procedures)) entry.geometry = procGeometry[code];
  const transparentPaper = images.has("paper");

  function drawLayer(ctx, layer, palette) {
    const { draw, element } = layer;
    const entry = drawingFor(layer);
    ctx.globalAlpha = element.alpha;
    if (entry.kind === "image") {
      const { origin, angle, scale } = imageTransform(entry.asset, element);
      ctx.translate(...origin);
      ctx.rotate(angle);
      ctx.scale(scale, scale);
      ctx.translate(-entry.asset.anchor[0], -entry.asset.anchor[1]);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(entry.bitmap, 0, 0);
    } else {
      // World paths already contain their coordinates. Other proc shapes use a local origin.
      if (!element.points && draw !== "wake") {
        ctx.translate(element.x, element.y);
        ctx.rotate(radians(element.worldDeg ?? element.angleDeg ?? 0));
        ctx.scale(element.hullWidth ?? element.width, element.hullHeight ?? element.height);
      }
      entry.fn(ctx, element, palette);
    }
  }

  function begin(ctx, core, palette) {
    ctx.save();
    ctx.setTransform(core.width, 0, 0, core.width, core.x, core.y);
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.fillStyle = ctx.strokeStyle = palette.ink;
  }

  function paint(ctx, frame, core, hidden, setTraceLayer) {
    begin(ctx, core, frame.palette);
    ctx.beginPath();
    ctx.rect(0, 0, 1, core.height / core.width);
    ctx.clip();
    if (transparentPaper || hidden?.has("paper")) ctx.clearRect(0, 0, 1, core.height / core.width);
    for (const layer of frame.layers) {
      if (hidden?.has(layer.id)) continue;
      ctx.save();
      setTraceLayer?.(layer);
      drawLayer(ctx, layer, frame.palette);
      ctx.restore();
    }
    setTraceLayer?.(null);
    ctx.restore();
  }

  paint.drawPart = (ctx, frame, core, layer) => {
    begin(ctx, core, frame.palette);
    drawLayer(ctx, layer, frame.palette);
    ctx.restore();
  };
  paint.drawingFor = drawingFor;
  return paint;
}
