import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { withPage } from './guide.mjs';

const root = new URL('../../', import.meta.url);
const readJSON = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const entries = [];
for (const [group, layerGroup] of [['pine','pine'], ['literatus','literatus'], ['boatman','boat']]) {
  const cut = await readJSON(`assets/p04/${group}/_cut.json`);
  for (const [id, record] of Object.entries(cut.parts)) {
    entries.push([`${group}-${id}`, `${layerGroup}/${id}`, `assets/p04/${group}/${id}.png`, 'local', record.crop, cut.pxPerUnit]);
  }
}
const scenery = await readJSON('tools/assets/scenery/_cut.json');
for (const [id, spec] of Object.entries(scenery)) {
  const draw = id === 'ridge-far' ? 'far-ridge' : id === 'ridge-near' ? 'near-ridge' : id;
  const space = id === 'paper' ? 'tile' : id === 'boat' ? 'local' : 'world';
  entries.push([draw, draw, spec.path, space, spec.crop, spec.pxPerUnit, spec.position, spec.opacity, spec.tileWidth]);
}

const measured = await withPage(page => page.evaluate(async paths => {
  const { load, bounds, pixels } = await import('/tools/assets/raster.mjs');
  return Promise.all(paths.map(async path => {
    const image = await load(path);
    const { data } = pixels(image);
    let inkPixels = 0;
    let alphaMass = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 0) inkPixels++;
      alphaMass += data[i];
    }
    return { size: [image.width, image.height], inkBox: bounds(image), inkPixels, alphaMass };
  }));
}, entries.map(entry => entry[2])));

const images = {};
for (const [index, [draw, id, path, space, crop, pxPerUnit, position, opacity, tileWidth]] of entries.entries()) {
  const pixels = measured[index];
  if (pixels.size.some((size, axis) => size !== crop[axis + 2])) throw new Error(`Invalid cut size: ${id}`);
  const sha256 = createHash('sha256').update(await readFile(new URL(path, root))).digest('hex');
  images[draw] = { id, path, space, anchor: [-crop[0] / crop[2], -crop[1] / crop[3]], pxPerUnit, position, opacity, tileWidth,
    ...pixels, sha256 };
}
const expected = new URL('tools/checks/expected/', root);
await mkdir(expected, { recursive: true });
await writeFile(new URL('p04-assets.json', expected), `${JSON.stringify({
  source: 'Original _cut.json crop transforms and a fresh decode/hash of each final PNG; no anchors.json input.', images,
}, null, 2)}\n`);
console.log(`Measured ${entries.length} PNGs from independently recorded cut transforms`);
