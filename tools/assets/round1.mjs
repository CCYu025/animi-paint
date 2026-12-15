import { readFile, writeFile } from 'node:fs/promises';
import { base, withPage, writePng } from './guide.mjs';
import { figures } from './figure-cuts.mjs';
import { readTitleFont, titleSource, sealSource } from './ornaments.mjs';

const asset = new URL('../../assets/', import.meta.url);
const readJSON = async path => JSON.parse(await readFile(new URL(path, asset), 'utf8'));
const saveJSON = (path, value) => writeFile(new URL(path, asset), `${JSON.stringify(value, null, 2)}\n`);
const setup = await readJSON('p04/anchors.json');
const font = await readTitleFont();

await withPage(async page => {
  const results = await page.evaluate(async ({ base, font }) => {
    const { cutFigures } = await import('/tools/assets/figures.mjs');
    const { makeScenery } = await import('/tools/assets/scenery.mjs');
    const [figures, scenery] = await Promise.all([cutFigures(base), makeScenery(base, font)]);
    return { figures, scenery };
  }, { base, font });
  const { figures, scenery } = results;
  for (const [path, image] of [...figures.outputs, ...scenery.outputs]) await writePng(path, image);
  for (const [id, record] of Object.entries(figures.records)) await saveJSON(`p04/${id}/_cut.json`, record);
  Object.assign(setup, { rigs: figures.rigs, scenery: scenery.anchors });
  await saveJSON('p04/anchors.json', setup);

  const boards = await page.evaluate(async ({ base, setup }) => {
    const { assemble } = await import('/tools/assets/assemble.mjs');
    const { createPainter } = await import('/src/render/painting.mjs');
    const { sampleFrame } = await import('/src/paintings/p04.mjs');
    return assemble(base, setup, createPainter, sampleFrame, window.__animi.probe().core);
  }, { base, setup });
  for (const [path, png] of boards) await writePng(path, png);
});

const manifest = await readJSON('manifest.json');
const records = new Map(manifest.assets.map(entry => [entry.path, entry]));
function record(name, source, usage = 'reference') {
  const path = `p04/${name}`;
  records.set(path, { path, source, reviewer: 'pending', date: '2026-12-15', usage });
}

for (const id of ['left','middle','upper','crown']) {
  record(`pine/${id}.png`, 'cut from pine/_whole.png by tools/assets/cut.mjs with painted root repairs and an extended root feather', 'runtime');
  const action = id === 'left' ? 'with pin-centered enlargement and painted/sampled branch and needle additions'
    : 'with pin-centered enlargement of the scanned needles';
  record(`pine/${id}-tip.png`, `cut from pine/_whole.png by tools/assets/cut.mjs ${action}`, 'runtime');
}
for (const [name, descriptor] of Object.entries({
  cliff: 'ink cliff with ax-cut facets, pale ledge and moss',
  'ridge-far': 'distant mountain ridge peaking on the right',
  'ridge-near': 'nearer mountain wash with main peak on the left',
  boat: 'empty shallow wooden skiff with two cross-seats',
})) {
  record(`_sources/${name}.png`, `codex image_gen: ${descriptor}, guided by p04/_reference.png and the M1a geometry from tools/assets/study.mjs`);
  record(`${name}.png`, `derived from p04/_sources/${name}.png by tools/assets/scenery.mjs; aligned and converted to ink alpha`, 'runtime');
}
record('paper.png', 'periodic paper grain and fibers by tools/assets/scenery.mjs, matched to p04 paperRGB and _reference.png', 'runtime');
record('title.png', titleSource, 'runtime');
record('seal.png', sealSource, 'runtime');
const subjects = { literatus: 'right-facing robed Song scholar with headcloth', boatman: 'boatman with conical straw hat and a bamboo pole' };
for (const [rig, spec] of Object.entries(figures)) {
  record(`${rig}/_whole.png`, `codex image_gen: ${subjects[rig]}, guided by p04/_reference.png and tools/assets/study.mjs at seed 42, t = 60`);
  for (const [id, part] of Object.entries(spec.parts)) {
    const source = part.joint ? `cut from ${rig}/_whole.png by tools/assets/figures.mjs` : 'painted cloth paths by tools/assets/figures.mjs';
    record(`${rig}/${id}.png`, source + (part.joint && part.paint ? ' with an additional robe fold under the arm' : ''), 'runtime');
  }
  record(`${rig}/_cut.json`, 'source landmarks in tools/assets/figure-cuts.mjs and final crop data from tools/assets/figures.mjs');
  record(`${rig}/_contact.png`, 'tools/assets/assemble.mjs: posed sprites at normal size and 4× at seed 42, t = 60');
  record(`${rig}/_rotate-test.png`, 'tools/assets/assemble.mjs: full rig at sampled key motion times');
}
record('_boat-study.png', 'tools/assets/assemble.mjs: scale and deck alignment of separately generated boat and boatman');
record('_contact.png', 'tools/assets/assemble.mjs: full P04 with round 1 assets, seed 42, t = 60, at 1× and 2×');
record('_ink-check.png', 'tools/assets/assemble.mjs: round 1 transparent PNGs on white, dark and official paper grounds');
record('anchors.json', 'final crop geometry from tools/assets/cut.mjs, tools/assets/figures.mjs and tools/assets/scenery.mjs', 'runtime');
await saveJSON('manifest.json', { ...manifest, assets: [...records.values()] });
console.log(`P04 round 1: ${Object.keys(setup.scenery).length} static assets, ${Object.values(setup.rigs).flatMap(({ parts }) => Object.keys(parts)).length} figure parts, ${records.size} manifest entries`);
