function imagePath(src) {
  return src && new URL(src).pathname.slice(1);
}

function alphaFor(layer, spec) {
  return layer.id.startsWith("pine/") ? 1 : spec.opacity ?? layer.element.alpha;
}

// Run only on the verification page. The expected raster is drawn independently
// from the source PNG and the cut-record transform, under the same core clip.
async function comparePixels({ list, ratio, composite }) {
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

  function pointBounds(points, pad) {
    const [left, top, right, bottom] = [Math.min, Math.min, Math.max, Math.max]
      .map((extreme, index) => extreme(...points.map(point => point[index % 2])));
    return [left-pad, top-pad, right-left+2*pad, bottom-top+2*pad];
  }

  function proceduralInk(id, draw, element) {
    if (draw === "wake" || draw === "ripple") {
      const arms = draw === "wake" ? [element.left, element.right] : [];
      const points = draw === "wake" ? arms.flat().map(({ x, y }) => [x, y]) : element.points;
      const { width, height, core } = windowFor(pointBounds(points, 2 * element.strokeWidth));
      const ref = surface(width, height);
      ref.setTransform(core.width, 0, 0, core.width, core.x, core.y);
      ref.beginPath();
      ref.rect(0, 0, 1, ratio);
      ref.clip();
      ref.lineWidth = element.strokeWidth;
      ref.lineCap = ref.lineJoin = "round";
      if (draw === "wake") {
        for (const arm of arms) for (let i = 1; i < arm.length; i++) {
          const from = arm[i-1], to = arm[i];
          ref.globalAlpha = from.alpha;
          ref.beginPath();
          ref.moveTo(from.x, from.y);
          ref.lineTo(to.x, to.y);
          ref.stroke();
        }
      } else {
        ref.globalAlpha = element.alpha;
        ref.beginPath();
        ref.moveTo(...points[0]);
        ref.quadraticCurveTo(...points[1], ...points[2]);
        ref.stroke();
      }
      const wanted = metrics(ref.getImageData(0, 0, width, height));
      const actual = metrics(api.layerPixels(id, core, width, height));
      if (!compare(actual, wanted)) return { reason: "procedural stroke ink", draw, expectedMass: wanted.mass, actualMass: actual.mass };
      return;
    }

    if (draw === "water" || draw === "cloud") {
      const { x, y, width: w, height: h, alpha } = element;
      const centered = draw === "cloud";
      const { width, height, core } = windowFor([centered ? x-w/2 : x, centered ? y-h/2 : y, w, h], 800);
      const actual = metrics(api.layerPixels(id, core, width, height));
      const coverage = actual.mass / (255 * alpha * w * h * core.width**2);
      const floor = centered ? (element.layer === "front" ? 0.002 : 0.01) : 0.06;
      if (!(coverage >= floor)) return { reason: "procedural wash ink", draw, coverage, floor };
      return;
    }

    if (draw !== "goose-body") {
      const { x, y, width: w, height: h, alpha } = element;
      const radius = 1.35 * Math.max(w, h);
      const { width, height, core } = windowFor([x-radius, y-radius, 2*radius, 2*radius]);
      const actual = metrics(api.layerPixels(id, core, width, height));
      const coverage = actual.mass / (255 * alpha * w * h * core.width**2);
      if (!(coverage >= 0.10 && coverage <= 0.65)) return { reason: "procedural goose ink coverage", draw, coverage };
      return;
    }

    // Inspect the body in its own rotated axes, so the wing cannot mask it.
    const unit = 80 / element.width;
    const core = { width: unit, height: ratio*unit, x: 250 - element.x*unit, y: 250 - element.y*unit };
    const raster = api.layerPixels(id, core, 500, 500);
    const radians = element.worldDeg * Math.PI / 180;
    const cos = Math.cos(radians), sin = Math.sin(radians);
    const projected = [Infinity, Infinity, -Infinity, -Infinity];
    let mass = 0;
    for (let i = 3; i < raster.data.length; i += 4) {
      if (!raster.data[i]) continue;
      mass += raster.data[i];
      const pixel = (i-3)/4;
      const dx = (pixel % 500 + 0.5 - 250) / 80;
      const dy = (Math.floor(pixel / 500) + 0.5 - 250) / 80;
      const x = dx*cos + dy*sin;
      const y = -dx*sin + dy*cos;
      projected[0] = Math.min(projected[0], x);
      projected[1] = Math.min(projected[1], y);
      projected[2] = Math.max(projected[2], x);
      projected[3] = Math.max(projected[3], y);
    }
    const [l, t, r, b] = projected;
    const coverage = mass / (255 * element.alpha * 80**2);
    if (!(r-l >= 1.74 && r-l <= 2.12 && b-t >= 0.48 && b-t <= 0.68 && coverage >= 0.54 && coverage <= 0.94)) {
      return { reason: "procedural goose ink extent", draw, bounds: projected, coverage };
    }
  }

  for (const { id, draw, spec, position, angle, opacity, element } of list) {
    samples++;
    if (!spec) {
      const failure = proceduralInk(id, draw, element);
      if (failure) failures.push({ element: id, ...failure });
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

  const visibility = [];
  if (composite) {
    const { core, time, groups, fog } = composite;
    const ctx = document.querySelector("#frame").getContext("2d");
    const read = () => ctx.getImageData(core.x, core.y, core.width, core.height);
    const full = read().data;
    const origin = { ...core, x: 0, y: 0 };
    // Only the foreground mist attenuates the expected boat ink. In particular,
    // the paper never enters this transmission calculation.
    const transmission = new Float32Array(core.width * core.height).fill(1);
    for (const id of fog) {
      const { data } = api.layerPixels(id, origin, core.width, core.height);
      for (let i = 0; i < transmission.length; i++) transmission[i] *= 1 - data[i*4+3] / 255;
    }
    const delta = (a, b, i) => 0.2126*(a[i] - b[i]) + 0.7152*(a[i+1] - b[i+1]) + 0.0722*(a[i+2] - b[i+2]);
    try {
      for (const { element, members, minimum } of groups) {
        const targets = new Set(members.map(({ spec }) => "/" + spec.path));
        const original = ctx.drawImage;
        const ref = surface(core.width, core.height);
        let without;
        try {
          ctx.drawImage = function (image, ...args) {
            if (!image.currentSrc || !targets.has(new URL(image.currentSrc, location.href).pathname)) {
              return original.call(this, image, ...args);
            }
          };
          api.seek(time);
          without = read();
        } finally {
          delete ctx.drawImage;
        }
        ref.putImageData(without, 0, 0);
        for (const { spec, position, angle, opacity } of members) {
          ref.save();
          drawExpected(ref, spec, (await source(spec)).image, origin, position, angle, opacity);
          ref.restore();
        }
        const predicted = ref.getImageData(0, 0, core.width, core.height).data;
        let wanted = 0, actual = 0;
        for (let i = 0; i < full.length; i += 4) {
          const change = delta(without.data, predicted, i);
          if (change <= 0.5) continue;
          wanted += element === "boat" || element === "boatman" ? change * transmission[i / 4] : change;
          actual += Math.max(0, delta(without.data, full, i));
        }
        const fraction = wanted > 0 ? actual / wanted : 0;
        visibility.push({ element, fraction, minimum });
        samples++;
        if (!(wanted > 0 && fraction >= minimum && fraction <= 1.12)) {
          failures.push({ element, reason: "ink visible after compositing", wanted, actual, fraction, minimum });
        }
      }
    } finally {
      api.seek(time);
    }
  }
  return { failures, samples, visibility };
}

function sampleProcedural(draw, element) {
  if (draw === "water") return true;
  if (draw === "cloud") return element.x > 0.07 && element.x < 0.93;
  if (draw === "wake") return element.left.some(point => point.alpha > 0.015);
  if (draw === "ripple") return element.alpha >= 0.03 && element.x >= 0 && element.x < 1 && element.y < 2.37;
  const margin = 3.5 * element.width;
  return draw.startsWith("goose-") && element.alpha >= 0.15 && element.x > margin && element.x < 1-margin;
}

function imagePlacement(layer, spec) {
  const moving = spec.space === "local";
  const { id, element } = layer;
  return { id, spec, opacity: alphaFor(layer, spec), position: moving ? [element.x, element.y] : spec.position,
    angle: moving ? (element.worldDeg ?? element.angleDeg ?? 0)*Math.PI/180 : 0 };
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
      if (extraSample && sampleProcedural(draw, element)) list.push({ id, draw, element });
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
    list.push(imagePlacement(layer, spec));
  }
  const groups = [];
  if (extraSample) {
    for (const [element, pattern, minimum] of [
      ["title", /^title$/, 0.85], ["seal", /^seal$/, 0.85], ["pine", /^pine\//, 0.80],
      ["literatus", /^literatus\//, 0.80], ["boat", /^boat$/, 0.80], ["boatman", /^boat\//, 0.80],
    ]) {
      const members = Object.values(images).filter(spec => pattern.test(spec.id)).map(spec => {
        const layer = frame.layers.find(layer => layer.id === spec.id);
        return layer ? imagePlacement(layer, spec) : null;
      }).filter(Boolean);
      if (members.length) groups.push({ element, members, minimum });
      else failures.push({ t: frame.t, element, reason: "composite group is missing" });
    }
  }
  const raster = await page.evaluate(comparePixels, { list, ratio: observed.core.height / observed.core.width,
    composite: extraSample ? { core: observed.core, time: frame.t, groups,
      fog: frame.layers.filter(layer => layer.draw === "cloud" && layer.element.layer === "front").map(layer => layer.id) } : null });
  const procedures = [...new Set(list.filter(row => !row.spec).map(row => row.draw))];
  return { samples: samples + raster.samples, visibility: raster.visibility, procedures,
    failures: [...failures, ...raster.failures.map(error => ({ t: frame.t, ...error }))] };
}
