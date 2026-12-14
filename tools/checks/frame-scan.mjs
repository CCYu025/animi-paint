import { sampleFrame } from "../../src/paintings/p04.mjs";

function at(seed, t) {
  const { wind, beings, birds, clouds, ripples, branchTips, cycle, events } = sampleFrame(seed, t);
  const wings = birds.map(({ id, innerWingDeg, outerWingDeg }) => ({ id, innerWingDeg, outerWingDeg }));
  return { t, wind, beings, wings, clouds, ripples, branchTips, cycle, events };
}

export function scanFrames(seed = 42) {
  const frames = [];
  // Pre-roll provides observed tip positions and strengths for the first scan window.
  for (let tick = -80; tick < 0; tick++) frames.push(at(seed, tick / 10));
  let frame = at(seed, 0);
  frames.push(frame);
  const cycles = [];
  let tick = 1;
  for (let index = 0; index < 3; index++) {
    const cycle = frame.cycle;
    cycles.push(cycle);
    while (tick / 10 < cycle.t1) {
      frames.push(at(seed, tick / 10));
      tick++;
    }
    frame = at(seed, cycle.t1);
    frames.push(frame);
    if (tick / 10 === cycle.t1) tick++;
  }
  return { seed, frames, cycles };
}
