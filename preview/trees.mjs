function prepareRasterTree(source, profile, phase) {
  const top = profile[0][0];
  const height = profile.at(-1)[0] - top;
  const left = Math.min(...profile.map(([, x]) => x));
  const right = Math.max(...profile.map(([, , x]) => x));
  const width = right - left;

  const patch = document.createElement('canvas');
  patch.width = width;
  patch.height = height;
  const brush = patch.getContext('2d');
  const mask = patch.cloneNode();
  const alpha = mask.getContext('2d');
  const strips = [];
  for (let row = 0, segment = 0; row < height; row += 4) {
    const span = Math.min(4, height - row);
    const y = top + row + span / 2;
    while (y > profile[segment + 1][0]) segment++;
    const [a, l0, r0] = profile[segment];
    const [b, l1, r1] = profile[segment + 1];
    const f = (y - a) / (b - a);
    const l = l0 + (l1 - l0) * f - left;
    const r = r0 + (r1 - r0) * f - left;
    const feather = Math.min(18, (r - l) * 0.42);
    const fade = Math.min(1, (y - top) / 14, (top + height - y) / 18);
    const gradient = alpha.createLinearGradient(l, 0, r, 0);
    const opaque = 'rgba(0,0,0,' + fade + ')';
    gradient.addColorStop(0, 'transparent');
    gradient.addColorStop(l === 0 && left === 0 ? 0 : feather / (r - l), opaque);
    gradient.addColorStop(r === width && right === 811 ? 1 : 1 - feather / (r - l), opaque);
    gradient.addColorStop(1, r === width && right === 811 ? opaque : 'transparent');
    alpha.fillStyle = gradient;
    alpha.fillRect(l, row, r - l, span);
    strips.push({ row, span, rise: ((top + height - y) / height) ** 1.2 });
  }
  return { source, patch, brush, mask, strips, left, right, top, width, height, phase };
}

// The profiles skirt the hut roofs and follow the banks to the planted roots.
export function prepareRasterTrees(painting) {
  const padded = document.createElement('canvas');
  padded.width = painting.naturalWidth + 16;
  padded.height = painting.naturalHeight;
  const brush = padded.getContext('2d');
  brush.drawImage(painting, 8, 0);
  // Nearby edge pixels fill the overscan where a tree touches the paper edge.
  brush.drawImage(painting, 0, 0, 1, padded.height, 0, 0, 8, padded.height);
  brush.drawImage(painting, painting.naturalWidth - 1, 0, 1, padded.height,
    painting.naturalWidth + 8, 0, 8, padded.height);

  return [
    prepareRasterTree(padded, [
      [641, 80, 195], [655, 54, 219], [710, 38, 334], [779, 0, 382],
      [847, 0, 333], [915, 0, 285], [947, 0, 107], [1028, 0, 95], [1145, 0, 86],
    ], 0.7),
    prepareRasterTree(padded, [
      [821, 348, 426], [850, 302, 464], [902, 302, 542], [952, 278, 528],
      [1018, 266, 402], [1032, 289, 369],
    ], 2.7),
    prepareRasterTree(padded, [
      [627, 565, 730], [654, 500, 748], [682, 421, 761], [719, 417, 756],
      [754, 430, 742],
    ], 4.6),
    prepareRasterTree(padded, [
      [951, 714, 811], [971, 681, 811], [1018, 665, 811], [1060, 661, 803],
    ], 6.5),
  ];
}

export function drawRasterTrees(ctx, trees, time, wind) {
  for (const tree of trees) {
    const { source, patch, brush, mask, strips, left, right, top, width, height, phase } = tree;
    const { dir, strength } = wind((left + right) / 2, time);
    if (strength === 0) continue;

    const gust = Math.max(0, (strength - 0.4) / 0.3);
    const tip = Math.min(7.5, 6 * strength + 1.8 * gust);
    // Sample wide enough for every shifted strip to cover the old position.
    // Each vacated pixel is replaced with nearby paper/ink from the same row.
    brush.clearRect(0, 0, width, height);
    brush.globalCompositeOperation = 'source-over';
    for (const { row, span, rise } of strips) {
      const sway = tip * rise * (0.88 + 0.12 * Math.sin(time * 2.7 + phase - rise * 3.1));
      brush.drawImage(source, left + 8 - dir * sway, top + row, width, span, 0, row, width, span);
    }
    brush.globalCompositeOperation = 'destination-in';
    brush.drawImage(mask, 0, 0);
    ctx.drawImage(patch, left, top);
  }
}

// The painted shadow tree uses the same parent-local pivots as the people.
function treePart(id, parent, pivot, shape, fill, z, bend, phase) {
  return { id, parent, pivot, anchor: [0, 0], shape, fill, z, bend, phase, stroke: '#74685883' };
}

const trunk = treePart('trunk', null, [0, 0],
  'M-10 2 Q-4-6-5-18 Q-8-42 0-63 Q7-82 4-104 L7-109 Q11-93 8-74 Q2-47 3-27 Q4-7 10 1 L3-2Z',
  '#897862', 2, 0.48, 0.4);
const branches = [
  treePart('left', 'trunk', [-1, -49],
    'M2 4 Q-14-8-28-16 Q-40-23-48-41 Q-40-30-26-23 Q-9-17 4-4Z', '#8b7b64', 1, 1.8, 2.1),
  treePart('right', 'trunk', [4, -64],
    'M-3 4 Q11-11 22-19 Q38-29 44-40 Q40-27 27-16 Q12-5 4 5Z', '#8e7e66', 1, 2.1, 4.4),
  treePart('top', 'trunk', [6, -91],
    'M0 5 Q-8-11-8-20 Q-8-29-13-38 Q-2-28-3-20 Q-3-9 4 2Z', '#897864', 1, 2.5, 0.9),
];
const twigs = [
  ['left', [-27, -20], -21, -22],
  ['left', [-37, -28], -28, 0],
  ['left', [-46, -38], -10, -14],
  ['right', [18, -17], 9, -22],
  ['right', [32, -24], 23, -15],
  ['right', [43, -37], 15, -14],
  ['top', [-7, -24], -16, -9],
  ['top', [-11, -34], 6, -16],
];

const leafPaths = [
  'M-12 0q-3-3 2-5q-3-5 4-4q1-4 6-1q5-4 8 0q6 0 3 5q6 2 0 5q-5-1-7 3q-4-4-7-1q-6 1-9-2Z M-16-2q-4-3 1-4q4 1-1 4Z M8-10q3-4 7 0q-3 2-7 0Z',
  'M-13 2q-7-3 0-7q0-6 6-3q2-6 7-4q4-3 7 2q8-3 6 3q6 1 3 5q-4 3-8 1q-2 4-7 3q-4 3-7-1q-4 4-7 1Z M-17-7q-4 1-4-3q4-1 4 3Z',
  'M-10 1q-9-4-4-7q4-4 8 0q0-6 6-5q1-5 6-1q6-2 6 4q8 0 5 5q-2 4-9 3q-3 4-8 1q-6 4-10 0Z M11-13q3-4 7-2q0 3-7 2Z',
];

export const bankTree = {
  id: 'bank-tree',
  parts: [
    trunk,
    ...branches,
    ...twigs.flatMap(([parent, pivot, x, y], i) => {
      const id = 'twig-' + i;
      const shape = 'M-1 2 Q' + [x * 0.42 - 1, y * 0.3, x, y].join(' ')
        + ' Q' + [x * 0.54 + 1, y * 0.33, 2, 1].join(' ') + 'Z';
      return [
        treePart(id, parent, pivot, shape, '#8d7e69', 0, 3.2, i * 1.49),
        treePart('leaves-' + i, id, [x, y], leafPaths[i % 3],
          ['#837b62a8', '#827f68ad', '#938773a6'][i % 3], 3, 4.6, i * 1.91),
      ];
    }),
  ],
};
