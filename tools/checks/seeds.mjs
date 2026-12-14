// Keep each seed's diagnostics and expose the least favourable value.
export function combineSeeds(runs) {
  return runs[0].map(({ id, threshold }, index) => {
    const checks = runs.map(run => run[index]);
    const lowerBound = ["V-WIND", "V-MOTION-QUIET", "V-BLANK", "V-FPS"].includes(id);
    const values = checks.map(check => check.value);
    const samples = checks.reduce((sum, check) => sum + check.detail.samples, 0);
    const pass = checks.every(check => check.id === id && check.pass && check.detail.samples > 0);
    const results = checks.map(({ pass, value, detail }) => ({ pass, value, ...detail }));
    return { id, threshold, pass, value: lowerBound ? Math.min(...values) : Math.max(...values),
      detail: { samples, seeds: results.map(row => row.seed), results } };
  });
}
