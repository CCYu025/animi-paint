import { samplePerson } from "../src/beings/person.mjs";
import { degrees } from "../src/core/math.mjs";
import { pose, worldTransforms } from "../src/core/rig.mjs";
import { createSway } from "../src/core/sway.mjs";
import { pineRig } from "../src/nature/pine.mjs";
import { sampleFrame, scheduleCycle } from "../src/paintings/p04.mjs";
import { procGeometry } from "../src/render/geometry.mjs";

const seed = 1214;
const { events } = scheduleCycle(seed, 0);
const { t0, t1 } = events.find(event => event.kind === "gust");
const candidates = Array.from({ length: 101 }, (_, i) => sampleFrame(seed, t0 + (t1 - t0) * i / 100));
const strong = candidates.reduce((a, b) => a.wind.strength >= b.wind.strength ? a : b);
const frame = sampleFrame(seed, 0);
const parts = (frame, id) => frame.layers.filter(layer => layer.id.startsWith(id + "/"))
  .map(layer => layer.element);
const pine = parts(frame, "pine");
const person = parts(frame, "literatus");
const origin = [pine[0].x, pine[0].y];
const calm = () => ({ strength: 0, dir: -1 });
// Force tanh to its limit while keeping swayLimit at the strongest physical wind.
const saturated = () => ({ strength: 1, dir: -1000 });
const pineRest = worldTransforms(pineRig, pose(pineRig), origin);
const pineMax = createSway({ rig: pineRig, species: "pine", origin, wind: saturated })(0).transforms;
const withTransform = (part, { angle, ...points }) => ({ ...part, ...points, worldDeg: degrees(angle) });
const personRest = samplePerson(0, null, null, calm).parts;
const walk = { t0: 0, t1: 1 };
const lookPeak = 1.4; // The minimum head angle in samplePerson's look keys.
const walkCandidates = Array.from({ length: 1001 }, (_, i) => {
  const t = i / 1000;
  return samplePerson(t, walk, { t0: t - lookPeak }, saturated).parts;
});
const knee = parts => parts.find(p => p.id === "nearShin").worldDeg -
  parts.find(p => p.id === "nearThigh").worldDeg;
const personMax = walkCandidates.reduce((a, b) => knee(a) >= knee(b) ? a : b);
const withPerson = next => person.map((part, i) => ({ ...part, ...next[i] }));
const withShapes = parts => parts.map(part => {
  const geometry = procGeometry[part.draw];
  return { ...part, shapes: geometry.shapes(part), shapeScale: geometry.shapeScale?.(part) ?? [1, 1] };
});
const cases = {
  rest: { pine: pine.map(part => withTransform(part, pineRest[part.id])), literatus: withPerson(personRest) },
  gust: { pine: parts(strong, "pine"), literatus: parts(strong, "literatus") },
  max: { pine: pine.map(part => withTransform(part, pineMax[part.id])), literatus: withPerson(personMax) },
};
for (const groups of Object.values(cases)) {
  for (const [id, entries] of Object.entries(groups)) groups[id] = withShapes(entries);
}
console.log(JSON.stringify({ cases, gust: { time: strong.t, wind: strong.wind },
  palette: frame.palette, walk: walkCandidates.indexOf(personMax) / 1000 }));
