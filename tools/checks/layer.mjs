function imagePath(src) {
  return src && new URL(src).pathname.slice(1);
}

function alphaFor(layer, spec) {
  return layer.id.startsWith("pine/") ? 1 : spec.opacity ?? layer.element.alpha;
}

// Run only on the verification page. The expected raster is drawn independently
// from the source PNG and the cut-record transform, under the same core clip.
async function comparePixels({ list, ratio }) {
  const api = window.__animi;
  const cache = window.__p04ExpectedBitmaps ??= new Map();
  const failures = [];
  let samples = 0;
  const surface = (width, height) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas.getContext("2d", { willReadFrequently: true });
  };
  function metrics({ data, width }) {
    let left = width, top = Infinity, right = -1, bottom = -1, count = 0, mass = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (!data[i]) continue;
      const pixel = (i - 3) / 4;
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      count++;
      mass += data[i];
    }
    return { count, mass, box: count ? [left, top, right - left + 1, bottom - top + 1] : [] };
  }
  async function source(spec) {
    if (!cache.has(spec.path)) {
      const response = await fetch("/" + spec.path);
      const bytes = await response.arrayBuffer();
      const hash = await crypto.subtle.digest("SHA-256", bytes);
      const sha = [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, "0")).join("");
      const image = new Image();
      const blob = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
      try {
        image.src = blob;
        await image.decode();
      } finally {
        URL.revokeObjectURL(blob);
      }
      const ctx = surface(image.width, image.height);
      ctx.drawImage(image, 0, 0);
      const ink = metrics(ctx.getImageData(0, 0, image.width, image.height));
      const valid = response.ok && sha === spec.sha256 && ink.count === spec.inkPixels && ink.mass === spec.alphaMass &&
        String(ink.box) === String(spec.inkBox) && String([image.width, image.height]) === String(spec.size);
      cache.set(spec.path, { image, valid });
    }
    return cache.get(spec.path);
  }
  function windowFor(box, maxScale = 9600) {
    const unit = Math.min(maxScale, 430 / Math.max(box[2], box[3]));
    return {
      width: Math.ceil(box[2] * unit) + 16,
      height: Math.ceil(box[3] * unit) + 16,
      core: { x: 8 - box[0] * unit, y: 8 - box[1] * unit, width: unit, height: ratio * unit },
    };
  }
  function imageWindow(spec, position, angle) {
    if (spec.space === "tile") return windowFor([0.28, 0.88, 0.32, 0.24]);
    const [w, h] = spec.size;
    const [u, v] = spec.anchor;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const corners = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => {
      const dx = (x - w * u) / spec.pxPerUnit;
      const dy = (y - h * v) / spec.pxPerUnit;
      return [position[0] + dx*cos - dy*sin, position[1] + dx*sin + dy*cos];
    });
    const [x, y] = [0, 1].map(axis => Math.min(...corners.map(point => point[axis])));
    const [right, bottom] = [0, 1].map(axis => Math.max(...corners.map(point => point[axis])));
    return windowFor([x, y, right - x, bottom - y]);
  }
  function drawExpected(ctx, spec, image, core, position, angle, opacity) {
    ctx.setTransform(core.width, 0, 0, core.width, core.x, core.y);
    ctx.beginPath();
    ctx.rect(0, 0, 1, ratio);
    ctx.clip();
    ctx.globalAlpha = opacity;
    if (spec.space === "tile") {
      for (let y = 0; y < ratio; y += spec.tileWidth) {
        ctx.drawImage(image, 0, 0, image.width, image.height, 0, y, spec.tileWidth, spec.tileWidth);
      }
      return;
    }
    const [w, h] = spec.size;
    ctx.translate(...position);
    ctx.rotate(angle);
    ctx.scale(1 / spec.pxPerUnit, 1 / spec.pxPerUnit);
    ctx.drawImage(image, 0, 0, w, h, -w*spec.anchor[0], -h*spec.anchor[1], w, h);
  }
  function compare(actual, wanted) {
    if (!wanted.count) return actual.count === 0;
    if (!actual.count) return false;
    const center = ([x,y,w,h]) => [x+w/2,y+h/2];
    const a = center(actual.box), b = center(wanted.box);
    return Math.hypot(a[0]-b[0], a[1]-b[1]) <= 2 &&
      actual.box.slice(2).every((size, i) => Math.abs(size - wanted.box[i+2]) <= 2 + wanted.box[i+2]*0.02) &&
      Math.abs(actual.count - wanted.count) <= Math.max(6, wanted.count*0.035) &&
      Math.abs(actual.mass - wanted.mass) <= Math.max(100, wanted.mass*0.035);
  }

  for (const { id, spec, position, angle, opacity, element } of list) {
    samples++;
    if (!spec) {
      // Inspect the body in its own rotated local axes, without other birds
      // or wings covering it. This envelope describes the hand-painted mark.
      const unit = 80 / element.width;
      const core = { width: unit, height: ratio*unit, x: 250 - element.x*unit, y: 250 - element.y*unit };
      const raster = api.layerPixels(id, core, 500, 500);
      const radians = element.worldDeg * Math.PI / 180;
      const projected = [Infinity, Infinity, -Infinity, -Infinity];
      let mass = 0;
      for (let i = 3; i < raster.data.length; i += 4) {
        if (!raster.data[i]) continue;
        mass += raster.data[i];
        const pixel = (i-3)/4;
        const dx = (pixel % 500 + 0.5 - 250) / 80;
        const dy = (Math.floor(pixel / 500) + 0.5 - 250) / 80;
        const x = dx*Math.cos(radians) + dy*Math.sin(radians);
        const y = -dx*Math.sin(radians) + dy*Math.cos(radians);
        projected[0] = Math.min(projected[0], x);
        projected[1] = Math.min(projected[1], y);
        projected[2] = Math.max(projected[2], x);
        projected[3] = Math.max(projected[3], y);
      }
      const [l, t, r, b] = projected;
      const coverage = mass / (255 * element.alpha * 80**2);
      if (!(r-l >= 1.74 && r-l <= 2.12 && b-t >= 0.48 && b-t <= 0.68 && coverage >= 0.54 && coverage <= 0.94)) {
        failures.push({ element: id, reason: "procedural goose ink extent", bounds: projected, coverage });
      }
      continue;
    }
    const { image, valid } = await source(spec);
    if (!valid) {
      failures.push({ element: id, reason: "asset SHA-256, dimensions or intrinsic ink metrics" });
      continue;
    }
    const { width, height, core } = imageWindow(spec, position, angle);
    const ref = surface(width, height);
    drawExpected(ref, spec, image, core, position, angle, opacity);
    const wanted = metrics(ref.getImageData(0, 0, width, height));
    const actual = metrics(api.layerPixels(id, core, width, height));
    if (!compare(actual, wanted)) failures.push({ element: id, reason: "drawn ink extent or coverage", actual, wanted });
  }
  return { failures, samples };
}

export async function verifyLayers(page, frame, observed, images, seenImages, extraSample) {
  const failures = [];
  const list = [];
  let samples = 0;
  for (const [i, layer] of frame.layers.entries()) {
    const { id, draw, element } = layer;
    const actual = observed.observations[i];
    const spec = images[draw];
    const fail = (reason, value) => failures.push({ t: frame.t, element: id, reason, value });
    if (!actual?.calls?.length) {
      fail("no drawing calls");
      continue;
    }
    samples++;
    if (!spec) {
      if (actual.calls.some(({ segments }) => segments === 0)) fail("empty procedural path");
      const margin = 3.5 * element.width;
      if (extraSample && draw === "goose-body" && element.alpha >= 0.15 && element.x > margin && element.x < 1-margin) {
        list.push({ id, element });
      }
      continue;
    }
    if (actual.calls.some(call => call.name !== "drawImage" || imagePath(call.src) !== spec.path)) {
      fail("wrong source or procedural fallback", actual.calls.map(call => call.src));
      continue;
    }
    const opacity = alphaFor(layer, spec);
    if (actual.calls.some(call => Math.abs(call.alpha - opacity) > 1 / 255)) fail("image opacity", actual.calls[0].alpha);
    const alreadySeen = seenImages.has(draw);
    seenImages.add(draw);
    if (alreadySeen && !extraSample) continue;
    const moving = spec.space === "local";
    list.push({ id, spec, opacity, position: moving ? [element.x, element.y] : spec.position,
      angle: moving ? (element.worldDeg ?? element.angleDeg ?? 0)*Math.PI/180 : 0 });
  }
  const raster = await page.evaluate(comparePixels, { list, ratio: observed.core.height / observed.core.width });
  return { samples: samples + raster.samples, failures: [...failures, ...raster.failures.map(error => ({ t: frame.t, ...error }))] };
}
