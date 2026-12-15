export function canvas(width, height) {
  const image = document.createElement('canvas');
  image.width = width;
  image.height = height;
  return image;
}

export async function load(path) {
  const image = new Image();
  image.src = '/' + path;
  await image.decode();
  return image;
}

export function pixels(image) {
  const copy = canvas(image.width, image.height);
  const ctx = copy.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  return ctx.getImageData(0, 0, copy.width, copy.height);
}

export function ink(image, inkRGB, strength = 1) {
  const output = canvas(image.width, image.height);
  const ctx = output.getContext('2d', { willReadFrequently: true });
  const raster = pixels(image);
  const { data, width, height } = raster;
  const paper = [0, 1, 2].map(channel => {
    const margin = [];
    for (let x = 3; x < width - 3; x += 11) margin.push(data[(2 * width + x) * 4 + channel]);
    for (let y = 3; y < height - 3; y += 11) margin.push(data[(y * width + width - 3) * 4 + channel]);
    return margin.sort((a, b) => a - b)[Math.floor(margin.length * 0.8)];
  });
  for (let i = 0; i < data.length; i += 4) {
    const darkness = 0.2126 * (paper[0] - data[i]) + 0.7152 * (paper[1] - data[i + 1]) + 0.0722 * (paper[2] - data[i + 2]);
    const density = Math.max(0, darkness / 210);
    const tint = Math.min(13, Math.max(-8, (data[i] - data[i + 2] - paper[0] + paper[2]) / 2));
    data[i] = inkRGB[0] + tint / 2;
    data[i + 1] = inkRGB[1];
    data[i + 2] = inkRGB[2] - tint / 2;
    data[i + 3] *= Math.min(1, density * strength);
  }
  ctx.putImageData(raster, 0, 0);
  return output;
}

export function bounds(image) {
  const { data, width, height } = pixels(image);
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] === 0) continue;
      left = Math.min(x, left);
      top = Math.min(y, top);
      right = Math.max(x, right);
      bottom = Math.max(y, bottom);
    }
  }
  if (right < left) throw new Error('Cannot trim an empty asset');
  return [left, top, right - left + 1, bottom - top + 1];
}

export function crop(image, joint, pxPerUnit, padding = 6) {
  const [x, y, width, height] = bounds(image);
  // Include the joint even for artwork whose visible brushwork starts just beyond it.
  const left = Math.min(x, Math.floor(joint[0])) - padding;
  const top = Math.min(y, Math.floor(joint[1])) - padding;
  const right = Math.max(x + width, Math.ceil(joint[0])) + padding;
  const bottom = Math.max(y + height, Math.ceil(joint[1])) + padding;
  const png = canvas(right - left, bottom - top);
  png.getContext('2d').drawImage(image, -left, -top);
  const inkBox = [x - left, y - top, width, height];
  return {
    png,
    crop: [left, top, png.width, png.height],
    info: {
      anchor: [(joint[0] - left) / png.width, (joint[1] - top) / png.height], pxPerUnit, inkBox,
      transparentPadding: [inkBox[0], inkBox[1], png.width - inkBox[0] - width, png.height - inkBox[1] - height],
    },
  };
}

export function polygon(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
}

export function random(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
