import { canvas, random } from './raster.mjs';

export function seal() {
  const image = canvas(430, 430);
  const ctx = image.getContext('2d');
  const rng = random(1649);
  // Several open, rounded strands with no complete glyphs.
  const strokes = [
    [[29,101,14],[26,55,32,29,64,31,22],[166,29,274,25,367,33,19],[395,34,400,57,397,82,15]],
    [[397,103,17],[394,183,405,292,394,371,19],[390,400,370,404,345,397,17],[307,390,302,402,266,400,14]],
    [[242,397,15],[193,397,121,396,68,399,18],[42,396,29,385,30,353,22],[34,279,21,180,29,129,18]],
    [[82,101,8],[97,122,131,120,128,153,16],[125,187,81,199,83,245,19],[83,268,110,281,106,313,10]],
    [[164,81,11],[171,130,197,144,171,175,18],[134,219,161,238,156,268,17],[149,302,126,302,132,349,8]],
    [[238,98,10],[205,116,214,159,250,165,16],[296,168,288,108,324,105,16],[347,107,353,137,338,156,9]],
    [[224,206,9],[248,198,283,209,289,243,17],[293,268,267,277,248,258,17],[230,238,225,276,238,289,12]],
    [[329,187,8],[330,220,351,247,339,269,17],[324,309,280,315,302,349,10]],
    [[190,235,10],[182,270,196,311,183,334,15],[174,351,167,344,170,317,8]],
    [[217,352,9],[245,329,253,357,278,354,13]],
  ];
  for (const [strokeIndex, [first, ...segments]] of strokes.entries()) {
    let start = first;
    for (const segment of segments) {
      const end = segment.slice(4);
      for (let i = 0; i <= 72; i++) {
        const t = i / 72;
        const u = 1 - t;
        const p = start.slice(0, 2).map((value, a) => u**3*value + 3*u*u*t*segment[a] + 3*u*t*t*segment[a+2] + t**3*end[a]);
        const radius = (u*start[2] + t*end[2]) * (0.45 + rng()*0.08);
        ctx.fillStyle = strokeIndex < 3 ? '#a3352b' : '#ad3d31';
        ctx.beginPath();
        ctx.ellipse(p[0], p[1], radius * 0.95, radius, Math.sin(t) * 0.24, 0, 2*Math.PI);
        ctx.fill();
      }
      start = end;
    }
  }
  ctx.globalCompositeOperation = 'destination-out';
  const worn = [[29, 208, 13, 24], [143, 29, 17, 6], [367, 34, 22, 8], [391, 292, 7, 21], [103, 398, 18, 6]];
  for (const [x, y, rx, ry] of worn) {
    ctx.fillStyle = '#000a';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0.2, 0, 2*Math.PI);
    ctx.fill();
  }
  for (let i = 0; i < 7300; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.18+rng()*0.74})`;
    ctx.beginPath();
    ctx.ellipse(rng()*430, rng()*430, 0.3+rng()**3*3.4, 0.2+rng()**3*2.1, rng()*Math.PI, 0, 2*Math.PI);
    ctx.fill();
  }
  return image;
}
