function verifyDrift(before, now, elements, previous, stats, tracks, tiles) {
  const positions = new Map(previous.map(({ id, x }) => [id, x]));
  for (const { id, x, layer, trackId } of elements) {
    const key = layer ?? trackId ?? id;
    tracks[key] ??= { samples: 0, matches: 0 };
    if (!positions.has(id)) continue;
    tiles[id] ??= { samples: 0, matches: 0 };
    const speed = (x - positions.get(id)) / (now.t - before.t);
    for (const counter of [stats, tracks[key], tiles[id]]) {
      counter.samples++;
      if (Math.sign(speed) === now.wind.dir) counter.matches++;
      else counter.firstMismatch ??= { t: now.t, element: id, speed };
    }
  }
}

function meanOffset(history, t) {
  const start = t - 8;
  if (history[0].t > start) return 0;
  let integral = 0;
  for (let i = 1; i < history.length; i++) {
    const a = history[i - 1];
    const b = history[i];
    const left = Math.max(start, a.t);
    const offset = a.offset + (b.offset - a.offset) * ((left - a.t) / (b.t - a.t));
    integral += (offset + b.offset) * (b.t - left) / 2;
  }
  return integral / 8;
}

export function verifyWindAndSway({ seed, frames, cycles }) {
  const groups = {
    clouds: { samples: 0, matches: 0 },
    ripples: { samples: 0, matches: 0 },
    tips: { samples: 0, matches: 0 },
  };
  const tracks = { clouds: {}, ripples: {} };
  const tiles = { clouds: {}, ripples: {} };
  const sway = {
    breeze: { limit: 4, samples: 0, max: 0 },
    gust: { limit: 10, samples: 0, max: 0 },
  };
  const sash = { wind: 0, sway: 0 };
  const histories = new Map();
  const start = cycles[0].t0;

  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    const before = frames[i - 1];
    if (before?.t >= start) {
      verifyDrift(before, frame, frame.clouds, before.clouds, groups.clouds, tracks.clouds, tiles.clouds);
      verifyDrift(before, frame, frame.ripples.filter(({ driver }) => driver === "wind"),
        before.ripples.filter(({ driver }) => driver === "wind"), groups.ripples, tracks.ripples, tiles.ripples);
    }

    for (const tip of frame.branchTips) {
      const { id, tipX, restTipX, localWind, worldDeg, restWorldDeg } = tip;
      const history = histories.get(id) ?? [];
      history.push({ t: frame.t, offset: tipX - restTipX, localWind });
      while (history.length > 1 && history[1].t <= frame.t - 8) history.shift();
      histories.set(id, history);
      if (frame.t < start) continue;

      const average = meanOffset(history, frame.t);
      if (Math.abs(average) > 0.0005) {
        if (id === "sash") sash.wind++;
        groups.tips.samples++;
        if (Math.sign(average) === frame.wind.dir) groups.tips.matches++;
        else groups.tips.firstMismatch ??= { t: frame.t, element: id, offset: average };
      }

      const recentGust = history.some(({ t, localWind }) => t >= frame.t - 2 && localWind > 0.4);
      if (recentGust && !frame.events.some(event => event.kind === "gust")) continue;
      const stats = recentGust ? sway.gust : sway.breeze;
      if (id === "sash") sash.sway++;
      const delta = Math.abs(worldDeg - restWorldDeg);
      stats.samples++;
      if (Number.isFinite(delta)) stats.max = Math.max(stats.max, delta);
      if (!Number.isFinite(delta) || delta > stats.limit) {
        stats.firstFailure ??= { t: frame.t, element: id, delta };
      }
    }
  }

  const windGroups = Object.entries(groups);
  const samples = windGroups.reduce((sum, [, group]) => sum + group.samples, 0);
  const driftEntries = [...Object.values(tracks), ...Object.values(tiles)].flatMap(group => Object.entries(group));
  for (const [, stats] of [...windGroups, ...driftEntries]) stats.rate = stats.samples ? stats.matches / stats.samples : 0;
  const rate = Math.min(...[...windGroups, ...driftEntries].map(([, stats]) => stats.rate));
  const missingWind = windGroups.filter(([, group]) => group.samples === 0).map(([element]) => ({ t: start, element }));
  const missingSway = Object.entries(sway).filter(([, group]) => group.samples === 0)
    .map(([element]) => ({ t: start, element }));

  if (!sash.wind) missingWind.push({ t: start, element: "sash" });
  if (!sash.sway) missingSway.push({ t: start, element: "sash" });
  return [
    {
      id: "V-WIND", pass: rate >= 0.95 && missingWind.length === 0, value: rate,
      threshold: 0.95,
      detail: { samples, seed, groups, tracks, tiles,
        failures: driftEntries.filter(([, stats]) => stats.rate < 0.95).map(([element, stats]) => ({ element, ...stats })),
        sashSamples: sash.wind, missing: missingWind },
    },
    {
      id: "V-SWAY", pass: missingSway.length === 0 && !sway.breeze.firstFailure && !sway.gust.firstFailure,
      value: Math.max(sway.breeze.max, sway.gust.max), threshold: { breeze: 4, gust: 10 },
      detail: { samples: sway.breeze.samples + sway.gust.samples, seed, sashSamples: sash.sway, ...sway, missing: missingSway },
    },
  ];
}
