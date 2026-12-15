import { createDrawRegistry, spriteStyles } from "../paintings/p04.mjs";
import { imageSpecs } from "../paintings/p04-assets.mjs";
import { lerp, radians, smoothstep } from "../core/math.mjs";
import { createMist } from "./clouds.mjs";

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
  ctx.globalAlpha *= 0.5;
  line(ctx, outline);
  ctx.clip();
  ctx.fillStyle = palette.ochre;
  line(ctx, [[0,1.88],[0.32,1.98],[0.16,2.04],[0.08,2.23],[0,2.26]]);
  ctx.fillStyle = palette.ink;
  line(ctx, [[0.34,2.02],[0.18,2.055],[0.15,2.18],[0.23,2.12],[0.16,2.35],[0.34,2.26]]);
  line(ctx, [[0,2.01],[0.08,1.97],[0.035,2.12],[0.07,2.15],[0,2.35]]);
  line(ctx, [[0.03,2.4],[0.12,2.25],[0.19,2.21],[0.13,2.4]]);
  ctx.globalAlpha = rock.alpha;
  line(ctx, outline, rock.strokeWidth);
  line(ctx, [[0.02,2.02],[0.12,1.974],[0.26,2.01],[0.17,2.045],[0.14,2.16]], 0.003);
  for (let i = 0; i < 26; i++) {
    const x = (i * 0.087) % 0.32;
    const y = 1.995 + (i * 0.173) % 0.38;
    line(ctx, [[x,y],[x-0.016,y+0.052],[x-0.014,y+0.065],[x-0.04,y+0.10]], 0.001 + i%4 * 0.0007);
  }
}

function bough(ctx, part, palette) {
  line(ctx, [[-0.02,-0.59],[0.28,-0.50],[0.57,-0.12],[0.82,-0.31],[1.03,-0.12],
    [1,0.14],[0.81,0.03],[0.57,0.43],[0.27,0.28],[0,0.63]]);
  ctx.fillStyle = "rgb(" + palette.paperRGB.join(",") + ")";
  ctx.globalAlpha *= 0.34;
  line(ctx, [[0,-0.31],[0.29,-0.32],[0.54,0.11],[0.26,-0.08]]);
  line(ctx, [[0.45,0.17],[0.60,0.12],[0.79,-0.18],[0.59,0.26]]);
}

function needles(ctx, part) {
  for (const [x,y] of [[0,0],[0.48,-0.48],[0.46,0.49],[0.88,0.08],[0.17,0.83]]) {
    ctx.globalAlpha = part.alpha * 0.42;
    oval(ctx, x, y, 0.39, 0.64, 0.36);
    ctx.globalAlpha = part.alpha;
    for (let i = -7; i <= 7; i++) {
      const angle = i * 0.32;
      const reach = 0.39 + 0.10 * Math.cos(i * 4);
      line(ctx, [[x-0.15,y],[x+reach*Math.cos(angle),y+1.6*reach*Math.sin(angle)]], 0.045);
    }
  }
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

function feather(ctx, outer) {
  const root = outer ? 0.105 : 0.16;
  ctx.beginPath();
  ctx.moveTo(-0.115, -root);
  ctx.bezierCurveTo(0.30, -root - 0.055, 0.70, -0.135, 1.09, -0.035);
  ctx.quadraticCurveTo(0.69, 0.10, -0.11, root * 0.71);
  ctx.closePath();
  ctx.fill();
}

function gooseBody(ctx) {
  ctx.beginPath();
  ctx.moveTo(-0.96, 0.055);
  ctx.bezierCurveTo(-0.64, -0.25, -0.22, -0.37, 0.48, -0.25);
  ctx.bezierCurveTo(1.06, -0.15, 1.02, 0.11, 0.64, 0.22);
  ctx.quadraticCurveTo(0.09, 0.43, -0.96, 0.055);
  ctx.closePath();
  ctx.fill();
}

function gooseHead(ctx) {
  ctx.beginPath();
  ctx.moveTo(-0.13, -0.24);
  ctx.quadraticCurveTo(0.65, -0.38, 1.04, -0.08);
  ctx.quadraticCurveTo(0.74, 0.17, -0.13, 0.22);
  ctx.closePath();
  ctx.fill();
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

function drawBitmap(ctx, spec, element, core) {
  const { image, anchor, pxPerUnit, space } = spec;
  const w = image.naturalWidth;
  const h = image.naturalHeight;
  if (space === "tile") {
    for (let y = 0; y < core.height / core.width; y += spec.tileWidth) {
      ctx.drawImage(image, 0, 0, w, h, 0, y, spec.tileWidth, spec.tileWidth);
    }
    return;
  }
  const moving = space === "local";
  ctx.translate(...(moving ? [element.x, element.y] : spec.position));
  ctx.rotate(radians(moving ? element.worldDeg ?? element.angleDeg ?? 0 : 0));
  ctx.scale(1 / pxPerUnit, 1 / pxPerUnit);
  ctx.drawImage(image, 0, 0, w, h, -anchor[0] * w, -anchor[1] * h, w, h);
}

export function createPainter(initial, images = new Map()) {
  const drawings = {
    paper: (ctx, paper, palette) => {
      ctx.fillStyle = "rgb(" + palette.paperRGB.join(",") + ")";
      ctx.fillRect(0, 0, 1, 1);
    },
    "far-ridge": ridge, "near-ridge": ridge,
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
    "pine-trunk": bough, "pine-branch": bough, "pine-twig": bough,
    "pine-needles": needles,
    "goose-wing": ctx => feather(ctx, false), "goose-wing-tip": ctx => feather(ctx, true),
    "goose-head": gooseHead, "goose-body": gooseBody,
    title: () => {},
    seal: (ctx, seal, palette) => {
      ctx.fillStyle = palette.seal;
      ctx.fillRect(0, 0, 1, 1);
      ctx.strokeStyle = "rgb(" + palette.paperRGB.join(",") + ")";
      ctx.lineWidth = 0.055;
      ctx.strokeRect(0.13, 0.13, 0.74, 0.74);
      ctx.strokeRect(0.34, 0.34, 0.32, 0.32);
    },
  };
  for (const [code, style] of Object.entries(spriteStyles)) drawings[code] = drawings[style];
  for (const [code, image] of images) {
    const spec = imageSpecs[code];
    drawings[code] = { ...spec, kind: "image", src: image.currentSrc, scale: 1 / spec.pxPerUnit, image };
  }
  const registry = createDrawRegistry(drawings);

  return function paint(ctx, frame, core, log = []) {
    let count = 0;
    ctx.save();
    ctx.setTransform(core.width, 0, 0, core.width, core.x, core.y);
    ctx.beginPath();
    ctx.rect(0, 0, 1, core.height / core.width);
    ctx.clip();
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.fillStyle = ctx.strokeStyle = frame.palette.ink;
    for (const { id, draw, element } of frame.layers) {
      ctx.save();
      const drawing = registry[draw];
      const fallback = drawing.kind === "proc" && Object.hasOwn(imageSpecs, draw);
      // Pine sprites already carry the approved ink opacity in their PNG.
      const alpha = drawing.kind === "image" && id.startsWith("pine/") ? 1 : element.alpha;
      ctx.globalAlpha = alpha;
      // Paths already contain world coordinates. Rig parts use their pivot as local origin.
      if (drawing.kind === "proc" && !element.points && draw !== "wake") {
        ctx.translate(element.x, element.y);
        ctx.rotate(radians(element.worldDeg ?? element.angleDeg ?? 0));
        ctx.scale(element.hullWidth ?? element.width, element.hullHeight ?? element.height);
      }
      const { a, b, c, d, e, f } = ctx.getTransform();
      if (drawing.kind === "image") drawBitmap(ctx, drawing, element, core);
      else drawing.fn(ctx, element, frame.palette);
      // Publish only completed draws and reuse the previous frame's records.
      const entry = log[count] ??= {};
      entry.id = id;
      entry.draw = draw;
      entry.kind = drawing.kind;
      entry.fallback = fallback;
      entry.a = a;
      entry.b = b;
      entry.c = c;
      entry.d = d;
      entry.e = e;
      entry.f = f;
      count++;
      ctx.restore();
    }
    log.length = count;
    ctx.restore();
  };
}
