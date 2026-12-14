const ink = '#6e6252';
const dark = '#736352';
const inkBlue = '#818983';
const paleBlue = '#a2a39a';
const ochre = '#a48b70';
const paleOchre = '#baa081';

// Shapes are Canvas Path2D strings. All part coordinates are local to their parent.
function part(id, parent, pivot, shape, fill, z, anchor = [0, 0]) {
  return { id, parent, pivot, anchor, shape, fill, z };
}

const hat = 'M-7 1 Q-5-8 2-9 L9-3 L17 0 Q10 2 7 2 L9 5 L6 6 Q7 12 0 12 L-4 8 L-4 2 L-13 3Z';
const sleeve = 'M-4-4 Q2-6 5-2 L6 15 Q1 21-5 17 L-5 4Z';
const forearm = 'M-4-3 Q2-5 4 0 L3 12 L5 15 L3 17 L-2 17 L-4 11Z';
const thigh = 'M-6-3 Q0-7 5-2 L5 13 Q2 17-5 15 L-7 8Z';
const shin = 'M-4-3 Q1-5 4-1 L3 11 L8 13 Q9 16 3 16 L-5 15Z';

export const walker = {
  id: 'walker',
  parts: [
    part('body', null, [0, -33], 'M-4-26 Q2-28 6-22 L7-12 Q8-2 13 4 L7 8 L3 5 Q-7 8-13 3 L-9-6 L-10-14Z', ochre, 3),
    part('head', 'body', [1, -26], hat, paleOchre, 4, [0, 10]),
    part('backArm', 'body', [-5, -21], sleeve, dark, 1),
    part('backHand', 'backArm', [0, 16], forearm, ochre, 1),
    part('frontArm', 'body', [2, -21], sleeve, paleOchre, 5),
    part('frontHand', 'frontArm', [0, 16], forearm, ochre, 6),
    part('backThigh', 'body', [-4, 3], thigh, ink, 0),
    part('backShin', 'backThigh', [0, 14], shin, ochre, 0),
    part('frontThigh', 'body', [3, 3], thigh, paleBlue, 2),
    part('frontShin', 'frontThigh', [0, 14], shin, paleOchre, 2),
    part('staff', 'frontHand', [1, 13], 'M0-16 L1-17 Q3-17 3-15 L2 38 L0 38Z', ink, 7),
  ],
  clips: {
    walk: {
      duration: 1.2,
      tracks: {
        body: [[0, -1], [0.3, 1], [0.6, -1], [0.9, 1], [1.2, -1]],
        head: [[0, -2], [0.6, 2], [1.2, -2]],
        backArm: [[0, -6], [0.6, 7], [1.2, -6]],
        backHand: [[0, -13], [0.6, -20], [1.2, -13]],
        frontArm: [[0, -12], [0.6, -19], [1.2, -12]],
        frontHand: [[0, -30], [0.6, -43], [1.2, -30]],
        staff: [[0, 40], [0.6, 59], [1.2, 40]],
        backThigh: [[0, 8], [0.3, 2], [0.6, -9], [0.9, -3], [1.2, 8]],
        backShin: [[0, 1], [0.3, 14], [0.6, 3], [0.9, 2], [1.2, 1]],
        frontThigh: [[0, -9], [0.3, -3], [0.6, 8], [0.9, 2], [1.2, -9]],
        frontShin: [[0, 3], [0.3, 2], [0.6, 1], [0.9, 14], [1.2, 3]],
      },
    },
  },
};

export const boatman = {
  id: 'boatman',
  parts: [
    part('hull', null, [0, 0], 'M-66-11 Q-31-5 26-9 Q53-11 67-22 Q57-8 47 1 Q0 15-49 6 Q-60 0-66-11Z', '#a28661', 1),
    part('gunwale', 'hull', [0, 0], 'M-66-11 Q-31-5 26-9 Q53-11 67-22 L65-17 Q43-3-25-3 Q-54-4-66-9Z', '#b59b73', 6),
    part('body', 'hull', [-13, -8], 'M-10 1 L-9-12 L-5-23 Q-8-31-5-40 Q0-45 6-42 L9-29 L10-21 L7-15 L11 0 L5 2 L1-12 L-4-10 L-5 1Z', inkBlue, 3),
    part('hem', 'body', [-6, -19], 'M-2-2 Q2-4 3 0 Q2 10 5 21 Q1 23-5 21 L-3 10Z', paleBlue, 4),
    part('head', 'body', [0, -42], hat, paleOchre, 4, [0, 10]),
    part('backArm', 'body', [-3, -38], sleeve, dark, 2),
    part('backHand', 'backArm', [0, 16], forearm, ochre, 2),
    part('frontArm', 'body', [4, -38], sleeve, paleBlue, 5),
    part('frontHand', 'frontArm', [0, 16], forearm, inkBlue, 5),
    part('oar', 'frontHand', [1, 14], 'M-1-16 L1-16 L1 49 L4 55 L3 68 Q0 71-3 68 L-4 55 L-1 49Z', '#9c805e', 7),
  ],
  clips: {
    row: {
      duration: 3.8,
      tracks: {
        body: [[0, -3], [1.3, 1], [2.5, 4], [3.8, -3]],
        backArm: [[0, -40], [1.3, -49], [2.5, -28], [3.8, -40]],
        backHand: [[0, -21], [1.3, -28], [2.5, -15], [3.8, -21]],
        frontArm: [[0, -37], [1.3, -49], [2.5, -25], [3.8, -37]],
        frontHand: [[0, -18], [1.3, -26], [2.5, -13], [3.8, -18]],
        oar: [[0, 28], [1.3, 53], [2.5, 9], [3.8, 28]],
      },
    },
  },
};

export const angler = {
  id: 'angler',
  parts: [
    part('body', null, [0, -15], 'M-7-1 Q-10-11-7-22 Q-4-28 4-25 L8-17 L8-5 L12 3 Q1 8-10 3Z', ochre, 2),
    part('head', 'body', [1, -26], hat, paleOchre, 4, [0, 10]),
    part('leg', 'body', [5, 2], 'M-5-3 Q0-6 7-5 L15-4 L20 10 L24 11 L23 14 L16 14 L11 3 L-3 4Z', inkBlue, 1),
    part('backArm', 'body', [0, -21], sleeve, dark, 0),
    part('backHand', 'backArm', [0, 14], forearm, ochre, 0),
    part('frontArm', 'body', [4, -21], sleeve, paleOchre, 5),
    part('frontHand', 'frontArm', [0, 15], forearm, ochre, 5),
    part('rod', 'frontHand', [1, 13], 'M-6 2 Q26-3 67-23 Q35-4-5 4Z', ink, 6),
  ],
  clips: {
    lift: {
      duration: 8,
      tracks: {
        head: [[0, 0], [3, 0], [5, -5], [6, -5], [8, 0]],
        backArm: [[0, -47], [3, -47], [5, -55], [6, -55], [8, -47]],
        backHand: [[0, -38], [3, -38], [5, -37], [6, -37], [8, -38]],
        frontArm: [[0, -45], [3, -45], [5, -54], [6, -54], [8, -45]],
        frontHand: [[0, -34], [3, -34], [5, -37], [6, -37], [8, -34]],
        rod: [[0, 81], [3, 81], [5, 78], [6, 78], [8, 81]],
      },
    },
  },
};

export const goose = {
  id: 'goose',
  parts: [
    part('body', null, [0, 0], 'M-20 5 L-13 0 Q-8-4 2-4 Q8-5 13-8 Q18-12 22-10 L27-8 L22-7 Q17-7 13-3 Q8 3-2 4 L-17 7Z', ink, 2),
    part('farWing', 'body', [-2, 0], 'M-4 2 Q-10-4-15-9 L-13-12 Q-5-9 3-2Z', paleBlue, 0),
    part('farTip', 'farWing', [-13, -10], 'M3 1 Q-1-6-15-10 Q-14-6-10-3 L-13-5 Q-7 1 0 3Z', inkBlue, 0),
    part('nearWing', 'body', [1, 1], 'M3-2 Q-1-7-11-12 L-15-7 Q-9 0 0 2Z', inkBlue, 3),
    part('nearTip', 'nearWing', [-12, -9], 'M3-2 Q-7-11-21-13 L-17-9 L-20-10 L-14-4 L-17-6 Q-11 2 1 4Z', ink, 3),
  ],
  clips: {
    fly: {
      duration: 2.8,
      tracks: {
        farWing: [[0, -14], [0.58, 17], [1.1, -12], [1.62, 13], [2.1, -14], [2.8, -14]],
        farTip: [[0, 0], [0.67, 12], [1.2, -6], [1.75, 10], [2.2, 0], [2.8, 0]],
        nearWing: [[0, 10], [0.56, -46], [1.1, 9], [1.61, -35], [2.1, 10], [2.8, 10]],
        nearTip: [[0, -5], [0.66, -22], [1.2, 15], [1.7, -19], [2.2, -5], [2.8, -5]],
      },
    },
  },
};
