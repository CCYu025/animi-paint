import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { base, withPage, writePng } from './guide.mjs';

export async function readTitleFont() {
  return (await readFile(join(process.env.WINDIR ?? 'C:/Windows', 'Fonts', 'kaiu.ttf'))).toString('base64');
}

export const titleSource = 'rendered offline from system font DFKai-SB (kaiu.ttf) by tools/assets/title.mjs, then ink-processed';
export const sealSource = 'rounded abstract vermilion seal brushwork and ink wear by tools/assets/seal.mjs';

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const root = new URL('../../', import.meta.url);
  const font = await readTitleFont();
  const build = await withPage(async page => await page.evaluate(async ({ base, font }) => {
    const { makeScenery } = await import('/tools/assets/scenery.mjs');
    return makeScenery(base, font);
  }, { base, font }));
  const read = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
  const save = (path, data) => writeFile(new URL(path, root), `${JSON.stringify(data, null, 2)}\n`);
  const setup = await read('assets/p04/anchors.json');
  const manifest = await read('assets/manifest.json');
  for (const [name, source] of Object.entries({ title: titleSource, seal: sealSource })) {
    const path = `assets/p04/${name}.png`;
    const entry = manifest.assets.find(entry => `assets/${entry.path}` === path);
    entry.source = source;
    setup.scenery[name] = build.anchors[name];
    await writePng(...build.outputs.find(([file]) => file === path));
  }
  for (const entry of manifest.assets) entry.reviewer = /^p04\/(title|seal)\.png$/.test(entry.path) ? 'pending' : 'main-session';
  await mkdir(new URL('./scenery/', import.meta.url), { recursive: true });
  await save('tools/assets/scenery/_cut.json', build.cuts);
  await save('assets/p04/anchors.json', setup);
  await save('assets/manifest.json', manifest);
}
