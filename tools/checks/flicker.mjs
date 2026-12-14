const hz = 47;
const size = hz * 10;
const center = (size - 1) / 2;
const hann = Array.from({ length: size }, (_, i) => 0.5 - 0.5*Math.cos(2*Math.PI*i/(size-1)));
const weight = hann.reduce((a,b) => a + b);
const variance = size * (size ** 2 - 1) / 12;

export function peakAboveThree(series) {
  if (series.length !== size || !series.every(Number.isFinite)) throw new Error("Invalid luminance samples");
  if (series.every(value => value === series[0])) return { amplitude: 0, frequency: 0 };
  const mean = series.reduce((a,b) => a + b) / size;
  const slope = series.reduce((sum, y, i) => sum + (i-center)*y, 0) / variance;
  const values = series.map((y, i) => (y - mean - slope*(i-center)) * hann[i]);
  let peak = { amplitude: 0, frequency: 0 };
  for (let k = 31; k <= size / 2; k++) {
    let real = 0;
    let imaginary = 0;
    for (let i = 0; i < size; i++) {
      const angle = 2*Math.PI*k*i/size;
      real += values[i]*Math.cos(angle);
      imaginary -= values[i]*Math.sin(angle);
    }
    const amplitude = 2 * Math.hypot(real, imaginary) / weight;
    if (amplitude > peak.amplitude) peak = { amplitude, frequency: k*hz/size };
  }
  return peak;
}

export async function flicker(visit, seed) {
  const peaks = await visit("&seed=" + seed + "&frozen=1", async page => {
    const events = await page.evaluate(() => window.__animi.probe().events);
    const peaks = [];
    for (const kind of ["flock", "gust", "walk", "boat"]) {
      const event = events.find(item => item.kind === kind);
      if (!event) throw new Error("Missing event at t=0: " + kind);
      const start = (event.t0 + event.t1)/2 - 5 + (kind === "gust" ? 2 : 0);
      const rows = await page.evaluate(({ start, hz, size }) => {
        const api = window.__animi;
        return Array.from({ length: size }, (_, index) => {
          api.seek(start + index/hz);
          const { cells, mean } = api.sampleLuma(8);
          return [...cells, mean];
        });
      }, { start, hz, size });
      for (let i = 0; i <= 64; i++) {
        const element = i === 64 ? "core" : "cell-" + i;
        peaks.push({ kind, element, t: start, ...peakAboveThree(rows.map(row => row[i])) });
      }
    }
    return peaks;
  });
  const worst = peaks.reduce((a,b) => a.amplitude >= b.amplitude ? a : b);
  return [{ id: "V-FLICKER", pass: peaks.length === 260 && worst.amplitude <= 0.004,
    value: worst.amplitude, threshold: 0.004, detail: { samples: size * 4, series: peaks.length, worst } }];
}
