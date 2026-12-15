import { canvas, random } from './raster.mjs';

export async function title(fontBase64) {
  const bytes = Uint8Array.from(atob(fontBase64), char => char.charCodeAt(0));
  const font = await new FontFace('Offline DFKai-SB', bytes).load();
  document.fonts.add(font);
  const image = canvas(616, 2176);
  const ctx = image.getContext('2d', { willReadFrequently: true });
  const characters = [...'孤松望雁'];
  const tilt = [-0.042, 0.021, -0.029, 0.010];
  const rng = random(20981);
  try {
    ctx.font = '510px "Offline DFKai-SB"';
    for (const [index, char] of characters.entries()) {
      const m = ctx.measureText(char);
      ctx.save();
      ctx.translate(image.width / 2 + [0, 6, -3, 5][index], 264 + index * 527);
      ctx.rotate(tilt[index]);
      ctx.scale([0.96, 0.95, 0.98, 0.96][index], [1.02, 1, 0.97, 1.025][index]);
      ctx.fillText(char, (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2,
        (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
      ctx.restore();
    }
  } finally {
    document.fonts.delete(font);
  }

  const raster = ctx.getImageData(0, 0, image.width, image.height);
  const source = raster.data.slice();
  const { width, height, data } = raster;
  const alpha = (x, y) => x >= 0 && x < width && y >= 0 && y < height ? source[(y * width + x) * 4 + 3] : 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const shiftingEdge = Math.sin(x / 23 + y / 37) + 0.70 * Math.sin(x / 41 - y / 11);
      const spread = 2 + Math.floor(Math.abs(shiftingEdge) * 3.2);
      const neighborhood = [alpha(x, y), alpha(x + spread, y), alpha(x - spread, y),
        alpha(x, y + spread), alpha(x, y - spread)];
      const pressure = shiftingEdge >= 0 ? Math.max(...neighborhood) : Math.min(...neighborhood);
      const absorption = 0.73 + 0.09 * Math.sin(x / 43 + y / 94) + 0.06 * Math.cos(x / 89 - y / 31) - 0.13 * rng();
      data[i] = 47 + 8 * Math.sin(y / 64);
      data[i+1] = 41;
      data[i+2] = 33;
      data[i+3] = absorption * (source[i+3] * 0.23 + pressure * 0.77);
    }
  }
  ctx.putImageData(raster, 0, 0);
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 780; i++) {
    const x = 55 + rng() * 505;
    const y = 42 + rng() * 2050;
    const direction = Math.floor(rng() * 3);
    const reach = 5 + rng()**3 * 36;
    ctx.strokeStyle = `rgba(0,0,0,${0.08 + rng() * 0.43})`;
    ctx.lineWidth = 0.8 + rng()**2 * 3.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + reach * (direction === 2 ? 0.08 : 0.55), y + reach * (direction === 0 ? -0.08 : 0.55),
      x + reach * (direction === 2 ? 0.09 : 1), y + reach * (direction === 0 ? -0.13 : 1));
    ctx.stroke();
  }
  return image;
}
