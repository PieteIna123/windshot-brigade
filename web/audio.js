(function () {
  'use strict';

  const W = globalThis.WG ||= {};
  if (W.Audio && W.Audio.__wgAudio) return;

  const VALID_SCENES = {
    home: true,
    travel: true,
    battle: true,
    boss: true,
    victory: true,
    off: true
  };

  const SFX_KEYS = {
    tap: true,
    coin: true,
    switch: true,
    merge: true,
    shot: true,
    hit: true,
    heal: true,
    guard: true,
    charge: true,
    win: true,
    loss: true,
    turn: true,
    choose: true,
    drop: true,
    wind: true
  };

  const EPS = 0.0001;
  const DEFAULT_LEVEL = 0.75;
  const LOOKAHEAD = 0.28;
  const TICK_MS = 80;
  const SWITCH_DELAY = 0.09;
  const FADE_IN = 0.30;
  const FADE_OUT = 0.34;
  const RESET_DELAY = 0.08;
  const MUSIC_GAIN = 0.68;
  const SFX_GAIN = 0.90;

  // 钟琴泛音比例、相对音量与衰减系数
  const PARTIALS = [
    [1, 1, 1],
    [2.76, 0.22, 0.56],
    [5.4, 0.055, 0.34]
  ];

  // 五套原创曲目均为 16 小节循环；步长为八分音符。
  const TRACKS = {
    home: {
      bpm: 92,
      steps: 8,
      arpRing: 0.46,
      leadRing: 0.62,
      bellRing: 0.95,
      arpVel: 0.043,
      leadVel: 0.098,
      bellVel: 0.030,
      bassVel: 0.155,
      drumScale: 0.80,
      bellMode: 'even',
      flavor: 'none',
      arpPan: -0.26,
      leadPan: 0.12,
      bellPan: -0.12,
      arpPat: [
        [0, 0, 0.90], [2, 1, 0.66], [3, 2, 0.55],
        [4, 3, 0.82], [6, 2, 0.60], [7, 1, 0.54]
      ],
      bassPat: [
        [0, 0, 3.0, 1.00], [4, 1, 2.2, 0.82]
      ],
      drums: [
        [0, 'low', 0.62, 0.0], [0, 'shaker', 0.50, 0.28],
        [1, 'shaker', 0.30, 0.28], [2, 'shaker', 0.42, 0.28],
        [2, 'tick', 0.32, -0.25], [3, 'shaker', 0.26, 0.28],
        [4, 'low', 0.42, 0.0], [4, 'shaker', 0.46, 0.28],
        [5, 'shaker', 0.28, -0.2], [6, 'high', 0.52, 0.18],
        [6, 'shaker', 0.40, 0.28], [7, 'shaker', 0.30, 0.28],
        [7, 'tick', 0.28, -0.25]
      ],
      fill8: [
        [7.5, 'high', 0.28, 0.16], [7.5, 'shaker', 0.32, 0.28]
      ],
      chords: {
        'Fmaj7': { a: [57, 60, 64, 67], b: [41, 48] },
        'Am7': { a: [60, 64, 67, 72], b: [45, 52] },
        'Bbmaj7': { a: [58, 62, 65, 69], b: [46, 41] },
        'C6/9': { a: [60, 64, 67, 69], b: [36, 43] },
        'Dm9': { a: [62, 65, 69, 72], b: [38, 45] },
        'Gm7': { a: [55, 58, 62, 65], b: [43, 50] },
        'C7sus4': { a: [60, 65, 67, 70], b: [36, 43] },
        'C6': { a: [60, 64, 67, 69], b: [36, 43] },
        'C7': { a: [60, 64, 67, 70], b: [36, 43] },
        'Fmaj9': { a: [57, 64, 67, 72], b: [41, 48] }
      },
      bars: [
        { c: 'Fmaj7', m: [[0, 72, 2], [2, 76, 1], [3, 77, 1], [4, 81, 2], [6, 79, 1], [7, 76, 1]] },
        { c: 'Am7', m: [[0, 72, 1], [1, 74, 1], [2, 76, 2], [4, 72, 2], [6, 69, 2]] },
        { c: 'Bbmaj7', m: [[0, 70, 1], [1, 72, 1], [2, 74, 2], [4, 77, 1], [5, 74, 1], [6, 72, 2]] },
        { c: 'C6/9', m: [[0, 76, 1], [1, 74, 1], [2, 72, 1], [3, 74, 1], [4, 79, 2], [6, 76, 1], [7, 72, 1]] },
        { c: 'Dm9', m: [[0, 74, 2], [2, 77, 1], [3, 76, 1], [4, 74, 2], [6, 69, 2]] },
        { c: 'Bbmaj7', m: [[0, 70, 1], [1, 72, 1], [2, 74, 2], [4, 77, 2], [6, 79, 1], [7, 77, 1]] },
        { c: 'Gm7', m: [[0, 74, 1], [1, 77, 1], [2, 79, 2], [4, 77, 1], [5, 74, 1], [6, 70, 2]] },
        { c: 'C7sus4', m: [[0, 72, 2], [2, 70, 1], [3, 67, 1], [4, 70, 2], [6, 72, 1], [7, 74, 1]] },
        { c: 'Bbmaj7', m: [[0, 77, 2], [2, 74, 1], [3, 72, 1], [4, 70, 2], [6, 72, 1], [7, 74, 1]] },
        { c: 'C6', m: [[0, 76, 2], [2, 79, 1], [3, 76, 1], [4, 72, 2], [6, 76, 2]] },
        { c: 'Am7', m: [[0, 72, 1], [1, 74, 1], [2, 76, 2], [4, 81, 2], [6, 79, 2]] },
        { c: 'Dm9', m: [[0, 77, 1], [1, 76, 1], [2, 74, 2], [4, 72, 1], [5, 74, 1], [6, 69, 2]] },
        { c: 'Gm7', m: [[0, 70, 1], [1, 72, 1], [2, 74, 1], [3, 77, 1], [4, 79, 2], [6, 77, 1], [7, 74, 1]] },
        { c: 'C7', m: [[0, 76, 2], [2, 74, 1], [3, 72, 1], [4, 70, 2], [6, 72, 1], [7, 74, 1]] },
        { c: 'Fmaj9', m: [[0, 77, 2], [2, 76, 1], [3, 72, 1], [4, 69, 2], [6, 72, 2]] },
        { c: 'C7sus4', m: [[0, 79, 1], [1, 77, 1], [2, 74, 1], [3, 72, 1], [4, 70, 2], [6, 67, 2]] }
      ]
    },

    travel: {
      bpm: 112,
      steps: 6,
      arpRing: 0.52,
      leadRing: 0.68,
      bellRing: 1.05,
      arpVel: 0.042,
      leadVel: 0.084,
      bellVel: 0.030,
      bassVel: 0.158,
      drumScale: 0.78,
      bellMode: 'beats',
      flavor: 'chime',
      arpPan: -0.30,
      leadPan: 0.14,
      bellPan: -0.12,
      arpPat: [
        [0, 0, 0.90], [1, 1, 0.62], [2, 2, 0.72],
        [3, 3, 0.86], [4, 2, 0.62], [5, 1, 0.70]
      ],
      bassPat: [
        [0, 0, 2.5, 1.00], [3, 1, 2.2, 0.82]
      ],
      drums: [
        [0, 'low', 0.60, 0.0], [0, 'shaker', 0.48, 0.30],
        [1, 'shaker', 0.27, 0.30], [2, 'shaker', 0.36, 0.30],
        [2, 'high', 0.36, -0.20], [3, 'low', 0.42, 0.0],
        [3, 'shaker', 0.45, 0.30], [4, 'shaker', 0.28, -0.25],
        [5, 'shaker', 0.38, 0.30], [5, 'tick', 0.28, -0.30]
      ],
      fill8: [
        [4.5, 'high', 0.30, 0.20], [5, 'high', 0.34, 0.20],
        [5.5, 'high', 0.30, -0.10]
      ],
      chords: {
        'Gmaj9': { a: [62, 67, 71, 74], b: [43, 50] },
        'D/F#': { a: [57, 62, 66, 69], b: [42, 50] },
        'Em9': { a: [59, 64, 67, 71], b: [40, 47] },
        'Cmaj7': { a: [60, 64, 67, 71], b: [36, 43] },
        'G/B': { a: [59, 62, 67, 71], b: [47, 43] },
        'Am7': { a: [57, 60, 64, 67], b: [45, 52] },
        'Dsus4': { a: [62, 67, 69, 74], b: [38, 45] },
        'D7': { a: [62, 66, 69, 72], b: [38, 45] },
        'Am9': { a: [57, 60, 64, 71], b: [45, 52] },
        'Em7': { a: [59, 64, 67, 71], b: [40, 47] }
      },
      bars: [
        { c: 'Gmaj9', m: [[0, 79, 2], [2, 78, 1], [3, 76, 2], [5, 74, 1]] },
        { c: 'D/F#', m: [[0, 74, 1], [1, 76, 1], [2, 78, 2], [4, 76, 1], [5, 74, 1]] },
        { c: 'Em9', m: [[0, 76, 2], [2, 79, 1], [3, 83, 2], [5, 81, 1]] },
        { c: 'Cmaj7', m: [[0, 79, 2], [2, 78, 1], [3, 76, 2], [5, 74, 1]] },
        { c: 'G/B', m: [[0, 74, 1], [1, 76, 1], [2, 78, 1], [3, 79, 2], [5, 74, 1]] },
        { c: 'Am7', m: [[0, 72, 2], [2, 74, 1], [3, 76, 2], [5, 72, 1]] },
        { c: 'Dsus4', m: [[0, 74, 1], [1, 76, 1], [2, 78, 2], [4, 81, 1], [5, 79, 1]] },
        { c: 'D7', m: [[0, 78, 2], [2, 76, 1], [3, 74, 2], [5, 72, 1]] },
        { c: 'Cmaj7', m: [[0, 76, 2], [2, 72, 1], [3, 74, 2], [5, 76, 1]] },
        { c: 'G/B', m: [[0, 79, 2], [2, 78, 1], [3, 74, 2], [5, 71, 1]] },
        { c: 'Am9', m: [[0, 72, 1], [1, 74, 1], [2, 76, 2], [4, 79, 1], [5, 76, 1]] },
        { c: 'Em7', m: [[0, 74, 2], [2, 76, 1], [3, 79, 2], [5, 78, 1]] },
        { c: 'Cmaj7', m: [[0, 76, 1], [1, 79, 1], [2, 81, 2], [4, 79, 1], [5, 76, 1]] },
        { c: 'D7', m: [[0, 78, 2], [2, 81, 1], [3, 79, 2], [5, 78, 1]] },
        { c: 'Gmaj9', m: [[0, 79, 2], [2, 83, 1], [3, 81, 2], [5, 78, 1]] },
        { c: 'Dsus4', m: [[0, 74, 1], [1, 76, 1], [2, 78, 1], [3, 74, 3]] }
      ]
    },

    battle: {
      bpm: 126,
      steps: 8,
      arpRing: 0.26,
      leadRing: 0.42,
      bellRing: 0.66,
      arpVel: 0.046,
      leadVel: 0.095,
      bellVel: 0.028,
      bassVel: 0.168,
      drumScale: 0.98,
      bellMode: 'anchor',
      flavor: 'none',
      arpPan: -0.28,
      leadPan: 0.13,
      bellPan: -0.14,
      arpPat: [
        [0, 0, 0.95], [1, 1, 0.56], [2, 2, 0.78], [3, 3, 0.58],
        [4, 2, 0.92], [5, 1, 0.56], [6, 3, 0.76], [7, 2, 0.60]
      ],
      bassPat: [
        [0, 0, 0.92, 1.00], [2, 1, 0.82, 0.82], [4, 0, 0.92, 0.95],
        [6, 1, 0.82, 0.86], [7.5, 0, 0.45, 0.55]
      ],
      drums: [
        [0, 'low', 0.88, 0.0], [0, 'shaker', 0.55, 0.28],
        [1, 'shaker', 0.30, 0.28], [2, 'high', 0.62, -0.22],
        [2, 'shaker', 0.46, 0.28], [3, 'high', 0.30, 0.15],
        [3, 'tick', 0.42, 0.28], [4, 'low', 0.74, 0.0],
        [4, 'shaker', 0.55, 0.28], [5, 'shaker', 0.30, 0.28],
        [6, 'high', 0.58, 0.22], [6, 'shaker', 0.46, 0.28],
        [7, 'high', 0.42, -0.15], [7, 'shaker', 0.33, 0.28]
      ],
      fill8: [
        [6.5, 'high', 0.36, 0.20], [7, 'high', 0.50, -0.20],
        [7.5, 'high', 0.62, 0.15]
      ],
      chords: {
        'Em': { a: [64, 67, 71, 74], b: [40, 47] },
        'C': { a: [60, 64, 67, 71], b: [36, 43] },
        'G': { a: [59, 62, 67, 71], b: [43, 50] },
        'D': { a: [57, 62, 66, 69], b: [38, 45] },
        'Am7': { a: [57, 60, 64, 67], b: [45, 52] },
        'B7': { a: [59, 63, 66, 69], b: [47, 42] },
        'G/B': { a: [59, 62, 67, 71], b: [47, 43] }
      },
      bars: [
        { c: 'Em', m: [[0, 76, 1], [1, 76, 0.5], [1.5, 79, 0.5], [2, 83, 1], [3, 81, 1], [4, 79, 1.5], [5.5, 76, 0.5], [6, 78, 1], [7, 76, 1]] },
        { c: 'C', m: [[0, 76, 1], [1, 79, 1], [2, 84, 2], [4, 83, 1], [5, 81, 1], [6, 79, 2]] },
        { c: 'G', m: [[0, 83, 1], [1, 86, 0.5], [1.5, 83, 0.5], [2, 79, 1], [3, 81, 1], [4, 83, 1], [5, 81, 0.5], [5.5, 79, 0.5], [6, 79, 2]] },
        { c: 'D', m: [[0, 78, 1], [1, 81, 1], [2, 86, 2], [4, 83, 1], [5, 81, 1], [6, 78, 2]] },
        { c: 'Em', m: [[0, 79, 1], [1, 83, 1], [2, 86, 1], [3, 88, 1], [4, 86, 2], [6, 83, 2]] },
        { c: 'C', m: [[0, 84, 1], [1, 83, 0.5], [1.5, 81, 0.5], [2, 79, 1], [3, 76, 1], [4, 79, 1], [5, 81, 1], [6, 84, 2]] },
        { c: 'Am7', m: [[0, 81, 1], [1, 84, 1], [2, 83, 1], [3, 81, 1], [4, 79, 1], [5, 76, 1], [6, 79, 1], [7, 81, 1]] },
        { c: 'B7', m: [[0, 83, 2], [2, 81, 1], [3, 78, 1], [4, 75, 2], [6, 78, 1], [7, 75, 1]] },
        { c: 'C', m: [[0, 76, 1], [1, 79, 1], [2, 84, 2], [4, 83, 1], [5, 84, 1], [6, 83, 2]] },
        { c: 'D', m: [[0, 81, 1], [1, 83, 1], [2, 86, 2], [4, 83, 1], [5, 81, 1], [6, 78, 2]] },
        { c: 'Em', m: [[0, 79, 1], [1, 83, 1], [2, 86, 1], [3, 83, 1], [4, 79, 2], [6, 76, 1], [7, 79, 1]] },
        { c: 'G/B', m: [[0, 79, 1], [1, 83, 1], [2, 86, 2], [4, 83, 1], [5, 81, 1], [6, 79, 2]] },
        { c: 'Am7', m: [[0, 81, 1], [1, 84, 1], [2, 83, 1], [3, 81, 1], [4, 79, 2], [6, 76, 2]] },
        { c: 'B7', m: [[0, 78, 1], [1, 81, 1], [2, 83, 2], [4, 81, 1], [5, 78, 1], [6, 75, 2]] },
        { c: 'C', m: [[0, 84, 1], [1, 83, 1], [2, 81, 1], [3, 79, 1], [4, 76, 1], [5, 79, 1], [6, 81, 1], [7, 83, 1]] },
        { c: 'B7', m: [[0, 83, 1], [1, 81, 1], [2, 78, 1], [3, 75, 1], [4, 78, 1], [5, 81, 1], [6, 83, 2]] }
      ]
    },

    boss: {
      bpm: 152,
      steps: 8,
      arpRing: 0.24,
      leadRing: 0.40,
      bellRing: 0.80,
      arpVel: 0.044,
      leadVel: 0.095,
      bellVel: 0.021,
      bassVel: 0.185,
      drumScale: 1.06,
      bellMode: 'sparse',
      flavor: 'none',
      arpPan: -0.28,
      leadPan: 0.10,
      bellPan: -0.16,
      arpPat: [
        [0, 0, 0.92], [1, 1, 0.58], [2, 2, 0.78], [3, 3, 0.60],
        [4, 2, 0.88], [5, 1, 0.60], [6, 3, 0.76], [7, 1, 0.62]
      ],
      bassPat: [
        [0, 0, 1.35, 1.00], [1.5, 0, 0.48, 0.55], [2, 1, 0.82, 0.80],
        [4, 0, 1.25, 0.95], [5.5, 0, 0.48, 0.55], [6, 1, 0.82, 0.80],
        [7, 0, 0.82, 0.86]
      ],
      drums: [
        [0, 'low', 0.95, 0.0], [0, 'shaker', 0.52, 0.25],
        [1, 'high', 0.52, -0.22], [1, 'shaker', 0.30, 0.25],
        [2, 'low', 0.60, 0.0], [2, 'shaker', 0.44, 0.25],
        [2, 'tick', 0.32, -0.28], [3, 'high', 0.50, 0.20],
        [3, 'shaker', 0.30, 0.25], [3.5, 'low', 0.38, 0.0],
        [4, 'low', 0.86, 0.0], [4, 'shaker', 0.52, 0.25],
        [5, 'high', 0.52, -0.20], [5, 'shaker', 0.30, 0.25],
        [6, 'low', 0.58, 0.0], [6, 'shaker', 0.44, 0.25],
        [6, 'tick', 0.32, -0.28], [7, 'high', 0.55, 0.20],
        [7, 'shaker', 0.34, 0.25], [7.5, 'low', 0.40, 0.0]
      ],
      fill8: [
        [6.5, 'high', 0.44, 0.20], [7, 'high', 0.55, -0.20],
        [7.5, 'high', 0.62, 0.10], [7.75, 'tick', 0.50, 0.28]
      ],
      chords: {
        'Cm': { a: [60, 63, 67, 70], b: [36, 43] },
        'Abmaj7': { a: [56, 60, 63, 67], b: [44, 51] },
        'G7': { a: [55, 59, 62, 65], b: [43, 50] },
        'Fm7': { a: [53, 56, 60, 63], b: [41, 48] },
        'Db': { a: [56, 61, 65, 68], b: [37, 44] },
        'G7sus4': { a: [55, 60, 62, 65], b: [43, 50] },
        'Ab': { a: [56, 60, 63, 68], b: [44, 51] },
        'Eb/G': { a: [58, 63, 67, 70], b: [43, 51] }
      },
      bars: [
        { c: 'Cm', m: [[0, 72, 1.5], [1.5, 75, 0.5], [2, 74, 1], [3, 72, 1], [4, 70, 1], [5, 67, 1], [6, 70, 1], [7, 72, 1]] },
        { c: 'Cm', m: [[0, 75, 1], [1, 79, 1], [2, 82, 1.5], [3.5, 80, 0.5], [4, 79, 1], [5, 75, 1], [6, 74, 1], [7, 72, 1]] },
        { c: 'Abmaj7', m: [[0, 80, 2], [2, 79, 1], [3, 75, 1], [4, 72, 1], [5, 75, 1], [6, 79, 2]] },
        { c: 'G7', m: [[0, 83, 1.5], [1.5, 82, 0.5], [2, 79, 1], [3, 77, 1], [4, 74, 1], [5, 71, 1], [6, 74, 2]] },
        { c: 'Cm', m: [[0, 72, 1], [1, 75, 1], [2, 79, 1], [3, 84, 1], [4, 82, 1], [5, 79, 1], [6, 75, 2]] },
        { c: 'Fm7', m: [[0, 77, 1.5], [1.5, 75, 0.5], [2, 72, 1], [3, 77, 1], [4, 80, 2], [6, 79, 1], [7, 77, 1]] },
        { c: 'Db', m: [[0, 73, 2], [2, 77, 1], [3, 80, 1], [4, 82, 2], [6, 80, 1], [7, 77, 1]] },
        { c: 'G7', m: [[0, 79, 1.5], [1.5, 78, 0.5], [2, 77, 1], [3, 75, 1], [4, 74, 1], [5, 71, 1], [6, 74, 2]] },
        { c: 'Ab', m: [[0, 75, 1], [1, 80, 1], [2, 84, 2], [4, 82, 1], [5, 80, 1], [6, 79, 1], [7, 80, 1]] },
        { c: 'Eb/G', m: [[0, 79, 1.5], [1.5, 77, 0.5], [2, 75, 1], [3, 79, 1], [4, 82, 2], [6, 79, 1], [7, 75, 1]] },
        { c: 'Fm7', m: [[0, 72, 1], [1, 75, 1], [2, 77, 1], [3, 80, 1], [4, 84, 2], [6, 82, 1], [7, 80, 1]] },
        { c: 'Cm', m: [[0, 79, 1.5], [1.5, 77, 0.5], [2, 75, 1], [3, 72, 1], [4, 75, 1], [5, 79, 2], [7, 72, 1]] },
        { c: 'Db', m: [[0, 80, 1], [1, 82, 1], [2, 84, 1.5], [3.5, 82, 0.5], [4, 80, 1], [5, 77, 1], [6, 73, 2]] },
        { c: 'G7sus4', m: [[0, 77, 1.5], [1.5, 79, 0.5], [2, 82, 1], [3, 79, 1], [4, 77, 1], [5, 74, 1], [6, 72, 1], [7, 74, 1]] },
        { c: 'Cm', m: [[0, 75, 1], [1, 79, 1], [2, 84, 2], [4, 82, 2], [6, 79, 2]] },
        { c: 'G7', m: [[0, 77, 1], [1, 74, 1], [2, 71, 1], [3, 74, 1], [4, 77, 1], [5, 79, 1], [6, 83, 2]] }
      ]
    },

    victory: {
      bpm: 108,
      steps: 8,
      arpRing: 0.50,
      leadRing: 0.66,
      bellRing: 0.88,
      arpVel: 0.042,
      leadVel: 0.098,
      bellVel: 0.034,
      bassVel: 0.156,
      drumScale: 0.86,
      bellMode: 'all',
      flavor: 'fanfare',
      arpPan: -0.24,
      leadPan: 0.12,
      bellPan: -0.10,
      arpPat: [
        [0, 0, 0.92], [1, 1, 0.58], [2, 2, 0.74], [3, 3, 0.62],
        [4, 2, 0.84], [5, 1, 0.60], [6, 2, 0.76], [7, 3, 0.64]
      ],
      bassPat: [
        [0, 0, 2.4, 1.00], [4, 1, 2.0, 0.84]
      ],
      drums: [
        [0, 'low', 0.82, 0.0], [0, 'shaker', 0.50, 0.28],
        [1, 'shaker', 0.28, 0.28], [2, 'high', 0.58, -0.20],
        [2, 'shaker', 0.42, 0.28], [3, 'tick', 0.35, 0.28],
        [3, 'shaker', 0.26, 0.28], [4, 'low', 0.66, 0.0],
        [4, 'shaker', 0.48, 0.28], [5, 'shaker', 0.28, 0.28],
        [6, 'high', 0.56, 0.20], [6, 'shaker', 0.42, 0.28],
        [7, 'shaker', 0.30, 0.28], [7, 'tick', 0.34, -0.25]
      ],
      fill8: [
        [6.5, 'high', 0.34, 0.20], [7, 'high', 0.48, 0.20],
        [7.5, 'high', 0.54, -0.15]
      ],
      chords: {
        'D': { a: [62, 66, 69, 74], b: [38, 45] },
        'A/C#': { a: [61, 64, 69, 73], b: [37, 45] },
        'Bm7': { a: [59, 62, 66, 69], b: [47, 42] },
        'G': { a: [59, 62, 67, 71], b: [43, 38] },
        'D/F#': { a: [57, 62, 66, 69], b: [42, 50] },
        'Em7': { a: [59, 64, 67, 71], b: [40, 47] },
        'A7sus4': { a: [57, 62, 64, 67], b: [45, 52] },
        'A7': { a: [57, 61, 64, 67], b: [45, 52] },
        'A': { a: [57, 61, 64, 69], b: [45, 52] },
        'F#m7': { a: [54, 57, 61, 64], b: [42, 49] }
      },
      bars: [
        { c: 'D', m: [[0, 74, 1], [1, 74, 0.5], [1.5, 78, 0.5], [2, 81, 2], [4, 78, 1], [5, 81, 1], [6, 86, 2]] },
        { c: 'A/C#', m: [[0, 85, 1], [1, 81, 1], [2, 78, 1], [3, 76, 1], [4, 78, 2], [6, 76, 2]] },
        { c: 'Bm7', m: [[0, 74, 1], [1, 78, 1], [2, 81, 2], [4, 83, 1], [5, 81, 1], [6, 78, 2]] },
        { c: 'G', m: [[0, 79, 1], [1, 78, 0.5], [1.5, 76, 0.5], [2, 74, 1], [3, 71, 1], [4, 74, 1], [5, 79, 1], [6, 83, 2]] },
        { c: 'D/F#', m: [[0, 81, 2], [2, 86, 1], [3, 85, 1], [4, 81, 2], [6, 78, 2]] },
        { c: 'Em7', m: [[0, 79, 2], [2, 78, 1], [3, 76, 1], [4, 74, 1], [5, 76, 1], [6, 79, 2]] },
        { c: 'A7sus4', m: [[0, 76, 1], [1, 74, 1], [2, 76, 1], [3, 79, 1], [4, 81, 2], [6, 79, 1], [7, 76, 1]] },
        { c: 'A7', m: [[0, 73, 2], [2, 76, 1], [3, 79, 1], [4, 81, 2], [6, 76, 1], [7, 74, 1]] },
        { c: 'G', m: [[0, 83, 1], [1, 81, 1], [2, 79, 1], [3, 78, 1], [4, 79, 2], [6, 74, 2]] },
        { c: 'A', m: [[0, 76, 1], [1, 78, 1], [2, 81, 1], [3, 78, 1], [4, 76, 2], [6, 73, 2]] },
        { c: 'F#m7', m: [[0, 78, 1], [1, 81, 1], [2, 85, 2], [4, 83, 1], [5, 81, 1], [6, 78, 2]] },
        { c: 'Bm7', m: [[0, 86, 1], [1, 83, 1], [2, 81, 1], [3, 78, 1], [4, 74, 1], [5, 78, 1], [6, 81, 2]] },
        { c: 'Em7', m: [[0, 79, 1], [1, 76, 1], [2, 79, 1], [3, 83, 1], [4, 81, 2], [6, 79, 1], [7, 78, 1]] },
        { c: 'A7', m: [[0, 76, 1], [1, 73, 1], [2, 74, 1], [3, 76, 1], [4, 79, 1], [5, 81, 1], [6, 79, 2]] },
        { c: 'D', m: [[0, 74, 1], [1, 78, 1], [2, 81, 1], [3, 86, 1], [4, 85, 1], [5, 81, 1], [6, 78, 2]] },
        { c: 'A7', m: [[0, 76, 1], [1, 73, 1], [2, 76, 1], [3, 79, 1], [4, 81, 2], [6, 73, 2]] }
      ]
    }
  };

  const TRACK_NAMES = ['home', 'travel', 'battle', 'boss', 'victory'];
  for (let i = 0; i < TRACK_NAMES.length; i++) {
    const d = TRACKS[TRACK_NAMES[i]];
    d.stepDur = 30 / d.bpm;
    d.barDur = d.stepDur * d.steps;
    d.barCount = d.bars.length;
  }

  let level = DEFAULT_LEVEL;
  let desiredScene = 'off';
  let currentScene = 'off';

  let ctx = null;
  let failed = false;
  let masterGain = null;
  let limiter = null;
  let musicBus = null;
  let sfxBus = null;
  let noiseBuf = null;
  let noiseCursor = 0;

  let timerId = null;
  let resumePending = false;
  let pageHidden = false;

  let currentTrack = null;
  let retiring = [];

  let doc = null;
  if (typeof document !== 'undefined' && document && typeof document.addEventListener === 'function') {
    doc = document;
    pageHidden = !!doc.hidden;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function midiHz(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function hurry(t) {
    const now = ctx.currentTime;
    return t < now + 0.002 ? now + 0.002 : t;
  }

  function disconnectAll(nodes) {
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (!n) continue;
      try {
        n.disconnect();
      } catch (e) {
        // 已断开或节点失效时忽略
      }
    }
  }

  function connectOut(node, dest, pan) {
    if (pan && Math.abs(pan) > 0.001 && typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      node.connect(p);
      p.connect(dest);
      return p;
    }
    node.connect(dest);
    return null;
  }

  function buildNoise() {
    const sr = ctx.sampleRate || 44100;
    const len = Math.max(1, Math.floor(sr * 1.5));
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    let s = 0x13579bdf;
    for (let i = 0; i < len; i++) {
      if (typeof Math.imul === 'function') {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      } else {
        s = (s * 1664525 + 1013904223) >>> 0;
      }
      data[i] = s / 2147483648 - 1;
    }
    noiseBuf = buf;
  }

  // 拨弦：三角波为主，少量锯齿波经低通滤波扫频，形成温润的拨奏质感。
  function playPluck(t, midi, dur, vel, pan, dest) {
    t = hurry(t);
    if (!(vel > 0.0004)) return;
    const f = midiHz(midi);
    const total = clamp(dur, 0.09, 0.92);
    const end = t + total;
    const attack = 0.006;

    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.setValueAtTime(f, t);

    const o2 = ctx.createOscillator();
    o2.type = 'sawtooth';
    o2.frequency.setValueAtTime(f, t);
    if (o2.detune) o2.detune.setValueAtTime(3, t);

    const m2 = ctx.createGain();
    m2.gain.value = 0.15;

    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.value = 0.8;
    const c0 = Math.min(9000, Math.max(1500, f * 7));
    const c1 = Math.max(420, f * 2.1);
    flt.frequency.setValueAtTime(c0, t);
    flt.frequency.exponentialRampToValueAtTime(c1, t + Math.min(0.24, total * 0.75));

    const amp = ctx.createGain();
    const peak = Math.max(0.0005, vel);
    const fallAt = t + attack + Math.min(0.09, total * 0.45);
    amp.gain.setValueAtTime(EPS, t);
    amp.gain.linearRampToValueAtTime(peak, t + attack);
    amp.gain.exponentialRampToValueAtTime(Math.max(EPS, peak * 0.32), fallAt);
    amp.gain.exponentialRampToValueAtTime(EPS, end);

    o1.connect(flt);
    o2.connect(m2);
    m2.connect(flt);
    flt.connect(amp);
    const p = connectOut(amp, dest, pan);

    o1.start(t);
    o2.start(t);
    o1.stop(end + 0.03);
    o2.stop(end + 0.03);

    const nodes = [o1, o2, m2, flt, amp, p];
    o1.onended = function () {
      disconnectAll(nodes);
    };
  }

  // 钟琴：正弦基音叠加非谐泛音，短促清亮。
  function playBell(t, midi, vel, pan, dest, ring) {
    t = hurry(t);
    if (!(vel > 0.0003)) return;
    const f = midiHz(midi);
    const total = clamp(ring || 1, 0.16, 1.6);
    const out = ctx.createGain();
    out.gain.value = 1;
    const p = connectOut(out, dest, pan);
    const nodes = [out, p];
    const limit = (ctx.sampleRate || 44100) * 0.46;
    const atk = Math.min(0.005, total * 0.12);
    let anchor = null;

    for (let i = 0; i < PARTIALS.length; i++) {
      const pr = PARTIALS[i];
      const pf = f * pr[0];
      if (pf >= limit) continue;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(pf, t);
      const g = ctx.createGain();
      const pk = Math.max(0.0004, vel * pr[1]);
      const tail = t + total * pr[2];
      g.gain.setValueAtTime(EPS, t);
      g.gain.linearRampToValueAtTime(pk, t + atk);
      g.gain.exponentialRampToValueAtTime(EPS, tail);
      o.connect(g);
      g.connect(out);
      o.start(t);
      o.stop(tail + 0.035);
      nodes.push(o, g);
      if (!anchor) anchor = o;
    }

    if (anchor) {
      anchor.onended = function () {
        disconnectAll(nodes);
      };
    } else {
      disconnectAll(nodes);
    }
  }

  // 柔和低音：正弦波加少量三角波泛音，短起音后缓慢衰减。
  function playBass(t, midi, dur, vel, pan, dest) {
    t = hurry(t);
    if (!(vel > 0.0004)) return;
    const f = midiHz(midi);
    const total = Math.max(0.1, dur);
    const attack = 0.016;
    const end = t + total + 0.055;

    const o1 = ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(f, t);

    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(f, t);

    const m2 = ctx.createGain();
    m2.gain.value = 0.17;

    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.value = 0.55;
    flt.frequency.setValueAtTime(clamp(f * 4.4, 240, 900), t);

    const amp = ctx.createGain();
    const peak = Math.max(0.0006, vel);
    const susAt = t + attack + Math.min(0.15, total * 0.5);
    amp.gain.setValueAtTime(EPS, t);
    amp.gain.linearRampToValueAtTime(peak, t + attack);
    amp.gain.exponentialRampToValueAtTime(Math.max(EPS, peak * 0.74), susAt);
    amp.gain.exponentialRampToValueAtTime(EPS, end);

    o1.connect(flt);
    o2.connect(m2);
    m2.connect(flt);
    flt.connect(amp);
    const p = connectOut(amp, dest, pan);

    o1.start(t);
    o2.start(t);
    o1.stop(end + 0.03);
    o2.stop(end + 0.03);

    const nodes = [o1, o2, m2, flt, amp, p];
    o1.onended = function () {
      disconnectAll(nodes);
    };
  }

  function noiseBurst(t, dur, peak, type, f0, f1, q, pan, dest, attack) {
    if (!noiseBuf || !ctx) return;
    t = hurry(t);
    const total = Math.max(0.02, dur);
    const atk = Math.min(Math.max(0.001, attack || 0.003), total * 0.5);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;

    const flt = ctx.createBiquadFilter();
    flt.type = type || 'bandpass';
    flt.Q.value = q || 0.7;
    const ff0 = Math.max(30, f0);
    const ff1 = Math.max(30, f1 || f0);
    flt.frequency.setValueAtTime(ff0, t);
    if (ff1 !== ff0) flt.frequency.exponentialRampToValueAtTime(ff1, t + total);

    const g = ctx.createGain();
    g.gain.setValueAtTime(EPS, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0003, peak), t + atk);
    g.gain.exponentialRampToValueAtTime(EPS, t + total);

    src.connect(flt);
    flt.connect(g);
    const p = connectOut(g, dest, pan);

    const maxOff = Math.max(0, noiseBuf.duration - total - 0.06);
    noiseCursor = (noiseCursor + 0.173) % 1;
    const off = maxOff * noiseCursor;
    src.start(t, off, total + 0.04);
    src.stop(t + total + 0.05);

    const nodes = [src, flt, g, p];
    src.onended = function () {
      disconnectAll(nodes);
    };
  }

  function playLowDrum(t, vel, pan, dest) {
    if (!(vel > 0.0003)) return;
    t = hurry(t);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(138, t);
    o.frequency.exponentialRampToValueAtTime(54, t + 0.115);

    const g = ctx.createGain();
    g.gain.setValueAtTime(EPS, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.006);
    g.gain.exponentialRampToValueAtTime(EPS, t + 0.205);

    o.connect(g);
    const p = connectOut(g, dest, pan);
    o.start(t);
    o.stop(t + 0.24);
    const nodes = [o, g, p];
    o.onended = function () {
      disconnectAll(nodes);
    };

    noiseBurst(t, 0.075, vel * 0.26, 'lowpass', 420, 190, 0.7, pan, dest, 0.003);
  }

  function playHighDrum(t, vel, pan, dest) {
    if (!(vel > 0.0002)) return;
    t = hurry(t);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(238, t);
    o.frequency.exponentialRampToValueAtTime(158, t + 0.06);

    const g = ctx.createGain();
    g.gain.setValueAtTime(EPS, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.004);
    g.gain.exponentialRampToValueAtTime(EPS, t + 0.10);

    o.connect(g);
    const p = connectOut(g, dest, pan);
    o.start(t);
    o.stop(t + 0.125);
    const nodes = [o, g, p];
    o.onended = function () {
      disconnectAll(nodes);
    };

    noiseBurst(t, 0.055, vel * 0.55, 'bandpass', 1050, 760, 1.4, pan, dest, 0.002);
  }

  function playTick(t, vel, pan, dest) {
    if (!(vel > 0.0001)) return;
    t = hurry(t);
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(1320, t);
    o.frequency.exponentialRampToValueAtTime(930, t + 0.032);

    const g = ctx.createGain();
    g.gain.setValueAtTime(EPS, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.002);
    g.gain.exponentialRampToValueAtTime(EPS, t + 0.048);

    o.connect(g);
    const p = connectOut(g, dest, pan);
    o.start(t);
    o.stop(t + 0.07);
    const nodes = [o, g, p];
    o.onended = function () {
      disconnectAll(nodes);
    };

    noiseBurst(t, 0.03, vel * 0.5, 'bandpass', 2400, 1600, 2.2, pan, dest, 0.001);
  }

  function playShaker(t, vel, pan, dest) {
    if (!(vel > 0.0001)) return;
    noiseBurst(t, 0.06, vel, 'highpass', 4800, 4800, 0.75, pan, dest, 0.004);
  }

  function hitDrum(kind, t, v, pan, dest) {
    if (!(v > 0.002)) return;
    if (kind === 'low') {
      playLowDrum(t, 0.22 * v, pan, dest);
    } else if (kind === 'high') {
      playHighDrum(t, 0.09 * v, pan, dest);
    } else if (kind === 'tick') {
      playTick(t, 0.055 * v, pan, dest);
    } else if (kind === 'shaker') {
      playShaker(t, 0.035 * v, pan, dest);
    }
  }

  function scheduleBar(tr, barIndex, t0) {
    const def = tr.def;
    const bar = def.bars[barIndex];
    const ch = def.chords[bar.c];
    const sd = def.stepDur;
    const dest = tr.gain;
    const half = def.bars.length >> 1;
    const dyn = barIndex >= half ? 1.045 : 0.975;

    // 拨弦分解和弦
    const arp = def.arpPat;
    for (let i = 0; i < arp.length; i++) {
      const ev = arp[i];
      const pan = def.arpPan + ((i & 1) ? 0.18 : -0.12);
      playPluck(t0 + ev[0] * sd, ch.a[ev[1]], def.arpRing, def.arpVel * ev[2] * dyn, pan, dest);
    }

    // 主旋律与钟琴点缀
    const mel = bar.m;
    for (let i = 0; i < mel.length; i++) {
      const ev = mel[i];
      const step = ev[0];
      const midi = ev[1];
      const ds = ev[2];
      const at = t0 + step * sd;
      const anchor = step === 0 || (def.steps === 8 ? step === 4 : step === 3);
      let vf = anchor ? 1.0 : 0.86;
      if (ds <= 0.5) vf *= 0.90;
      const leadDur = Math.min(def.leadRing, Math.max(0.13, ds * sd * 1.05 + 0.07));
      playPluck(at, midi, leadDur, def.leadVel * vf * dyn, def.leadPan, dest);

      let bv = 0;
      if (def.bellMode === 'even') {
        if (step % 2 === 0) bv = def.bellVel * (anchor ? 1.0 : 0.84);
      } else if (def.bellMode === 'beats') {
        if (step === 0 || step === 3) bv = def.bellVel * (step === 0 ? 1.0 : 0.86);
      } else if (def.bellMode === 'anchor') {
        if (step === 0 || step === 4) bv = def.bellVel * (step === 0 ? 1.0 : 0.84);
      } else if (def.bellMode === 'sparse') {
        if (step === 0 || (step === 4 && ds >= 2)) bv = def.bellVel;
      } else if (def.bellMode === 'all') {
        bv = def.bellVel * (ds >= 1 ? 1.0 : 0.64);
      }
      if (bv > 0) playBell(at, midi, bv * dyn, def.bellPan, dest, def.bellRing);
    }

    // 柔和低音
    const bp = def.bassPat;
    for (let i = 0; i < bp.length; i++) {
      const ev = bp[i];
      const dur = Math.max(0.09, ev[2] * sd * 0.92);
      playBass(t0 + ev[0] * sd, ch.b[ev[1]], dur, def.bassVel * ev[3] * dyn, 0, dest);
    }

    // 手鼓与沙锤
    const dr = def.drums;
    for (let i = 0; i < dr.length; i++) {
      const ev = dr[i];
      hitDrum(ev[1], t0 + ev[0] * sd, ev[2] * def.drumScale, ev[3], dest);
    }
    if (def.fill8 && barIndex % 8 === 7) {
      const fl = def.fill8;
      for (let i = 0; i < fl.length; i++) {
        const ev = fl[i];
        hitDrum(ev[1], t0 + ev[0] * sd, ev[2] * def.drumScale, ev[3], dest);
      }
    }

    // 曲目专属的小装饰音
    if (def.flavor === 'chime' && barIndex % 4 === 3) {
      playBell(t0 + (def.steps - 1.5) * sd, ch.a[3] + 12, def.bellVel * 0.50 * dyn, 0.26, dest, def.bellRing * 1.15);
    } else if (def.flavor === 'fanfare') {
      playBell(t0, ch.a[3] + 12, def.bellVel * 0.56 * dyn, -0.08, dest, def.bellRing);
    }
  }

  function createTrack(name, now) {
    const def = TRACKS[name];
    const g = ctx.createGain();
    g.gain.setValueAtTime(EPS, now);
    g.gain.linearRampToValueAtTime(1, now + FADE_IN);
    g.connect(musicBus);
    return {
      name: name,
      def: def,
      gain: g,
      barDur: def.barDur,
      barIndex: 0,
      nextTime: now + SWITCH_DELAY,
      retireAt: Infinity
    };
  }

  function fadeOutTrack(tr, now) {
    const p = tr.gain.gain;
    try {
      if (typeof p.cancelAndHoldAtTime === 'function') {
        p.cancelAndHoldAtTime(now);
      } else {
        const cur = Math.max(0, p.value);
        p.cancelScheduledValues(now);
        p.setValueAtTime(cur, now);
      }
      p.linearRampToValueAtTime(0, now + FADE_OUT);
    } catch (e) {
      try {
        p.value = 0;
      } catch (e2) {
        // 忽略失效节点
      }
    }
    tr.retireAt = now + FADE_OUT + 0.60;
    retiring.push(tr);
  }

  function cleanupRetired(now) {
    for (let i = retiring.length - 1; i >= 0; i--) {
      const tr = retiring[i];
      if (now >= tr.retireAt) {
        try {
          tr.gain.disconnect();
        } catch (e) {
          // 忽略
        }
        retiring.splice(i, 1);
      }
    }
  }

  function syncScene(now) {
    if (desiredScene === currentScene) return;

    if (currentTrack) {
      fadeOutTrack(currentTrack, now);
      currentTrack = null;
    }

    const target = desiredScene;
    if (target !== 'off' && TRACKS[target]) {
      try {
        currentTrack = createTrack(target, now);
        currentScene = target;
      } catch (e) {
        currentTrack = null;
        currentScene = target;
      }
    } else {
      currentScene = target;
    }
  }

  function stopTimer() {
    if (timerId !== null) {
      try {
        clearInterval(timerId);
      } catch (e) {
        // 忽略
      }
      timerId = null;
    }
  }

  function releaseClosedContext() {
    stopTimer();
    ctx = null;
    masterGain = null;
    limiter = null;
    musicBus = null;
    sfxBus = null;
    noiseBuf = null;
    currentTrack = null;
    retiring = [];
    currentScene = 'off';
    resumePending = false;
  }

  function requestResume(force) {
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;
    if (resumePending && !force) return;
    resumePending = true;
    try {
      const pr = ctx.resume();
      if (pr && typeof pr.then === 'function') {
        pr.then(function () {
          resumePending = false;
          if (ctx && ctx.state === 'running') tick();
        }, function () {
          resumePending = false;
        });
      } else {
        resumePending = false;
      }
    } catch (e) {
      resumePending = false;
    }
  }

  function onCtxState() {
    if (!ctx || pageHidden) return;
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') requestResume(false);
  }

  function tick() {
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      cleanupRetired(now);

      if (ctx.state === 'closed') {
        releaseClosedContext();
        return;
      }
      if (ctx.state !== 'running') {
        return;
      }
      if (pageHidden || level <= 0.0001) return;

      syncScene(now);
      const tr = currentTrack;
      if (!tr) return;

      // 失焦、静音、卡顿或音频时钟停顿后，从当前时刻重新对齐，绝不补播堆积。
      if (tr.nextTime < now + 0.01) tr.nextTime = now + RESET_DELAY;

      let guard = 0;
      while (tr.nextTime < now + LOOKAHEAD && guard < 6) {
        const at = tr.nextTime;
        const bi = tr.barIndex;
        tr.nextTime = at + tr.barDur;
        tr.barIndex = (bi + 1) % tr.def.bars.length;
        scheduleBar(tr, bi, at);
        guard++;
      }
    } catch (e) {
      // 音频环境异常时静默降级
    }
  }

  function initAudio() {
    if (ctx) return true;
    if (failed) return false;

    let Ctor = null;
    try {
      Ctor = globalThis.AudioContext || globalThis.webkitAudioContext || null;
    } catch (e0) {
      Ctor = null;
    }
    if (typeof Ctor !== 'function') {
      failed = true;
      return false;
    }

    let ac = null;
    try {
      try {
        ac = new Ctor({ latencyHint: 'interactive' });
      } catch (e1) {
        ac = new Ctor();
      }
    } catch (e2) {
      ac = null;
    }
    if (!ac) {
      failed = true;
      return false;
    }

    try {
      ctx = ac;
      try {
        if (typeof ac.addEventListener === 'function') ac.addEventListener('statechange', onCtxState);
      } catch (e3) {
        // 缺少状态事件时由 unlock 与可见性事件兜底
      }

      masterGain = ctx.createGain();
      masterGain.gain.value = level;

      limiter = ctx.createDynamicsCompressor();
      if (limiter.threshold) limiter.threshold.value = -8;
      if (limiter.knee) limiter.knee.value = 8;
      if (limiter.ratio) limiter.ratio.value = 12;
      if (limiter.attack) limiter.attack.value = 0.003;
      if (limiter.release) limiter.release.value = 0.18;

      masterGain.connect(limiter);
      limiter.connect(ctx.destination);

      musicBus = ctx.createGain();
      musicBus.gain.value = MUSIC_GAIN;
      musicBus.connect(masterGain);

      sfxBus = ctx.createGain();
      sfxBus.gain.value = SFX_GAIN;
      sfxBus.connect(masterGain);

      buildNoise();
      noiseCursor = 0;
      resumePending = false;

      if (!timerId) timerId = setInterval(tick, TICK_MS);
    } catch (e) {
      try {
        if (ac && typeof ac.close === 'function') ac.close();
      } catch (e2) {
        // 忽略
      }
      stopTimer();
      ctx = null;
      masterGain = null;
      limiter = null;
      musicBus = null;
      sfxBus = null;
      noiseBuf = null;
      failed = true;
      return false;
    }

    requestResume(true);
    tick();
    return true;
  }

  function unlock() {
    if (ctx && ctx.state === 'closed') {
      releaseClosedContext();
    }
    if (!ctx) {
      if (!initAudio()) return false;
    }
    requestResume(true);
    tick();
    return true;
  }

  function scene(name) {
    if (typeof name !== 'string' || !hasOwn(VALID_SCENES, name) || !VALID_SCENES[name]) return;
    desiredScene = name;
    if (ctx && ctx.state === 'running' && !pageHidden && level > 0.0001) {
      try {
        syncScene(ctx.currentTime);
      } catch (e) {
        // 静默降级
      }
    }
  }

  function applyMaster() {
    if (!masterGain || !ctx) return;
    try {
      const g = masterGain.gain;
      const now = ctx.currentTime;
      if (typeof g.cancelAndHoldAtTime === 'function') {
        g.cancelAndHoldAtTime(now);
      } else {
        const cur = g.value;
        g.cancelScheduledValues(now);
        g.setValueAtTime(cur, now);
      }
      g.linearRampToValueAtTime(level, now + 0.07);
    } catch (e) {
      try {
        masterGain.gain.value = level;
      } catch (e2) {
        // 忽略
      }
    }
  }

  function set(value) {
    const x = Number(value);
    if (!isFinite(x)) return;
    level = clamp(x, 0, 1);
    applyMaster();
  }

  // 单一音色：正弦/三角/锯齿经包络与可选低通，用于短促音效。
  function playTone(t, type, f0, f1, dur, peak, pan, dest, attack, hold, filterSpec) {
    t = hurry(t);
    const total = Math.max(0.03, dur);
    const atk = Math.min(Math.max(0.001, attack || 0.004), total * 0.45);
    const hd = Math.max(0, Math.min(hold || 0, total - atk - 0.014));
    const pk = Math.max(0.0002, peak);

    const o = ctx.createOscillator();
    o.type = type;
    const ff0 = Math.max(20, f0);
    const ff1 = Math.max(20, f1 || f0);
    o.frequency.setValueAtTime(ff0, t);
    if (ff1 !== ff0) o.frequency.exponentialRampToValueAtTime(ff1, t + total);

    let flt = null;
    if (filterSpec) {
      flt = ctx.createBiquadFilter();
      flt.type = filterSpec[0];
      flt.Q.value = filterSpec[3] || 0.8;
      const fs = Math.max(30, filterSpec[1]);
      const fe = Math.max(30, filterSpec[2] || filterSpec[1]);
      flt.frequency.setValueAtTime(fs, t);
      if (fe !== fs) flt.frequency.exponentialRampToValueAtTime(fe, t + total);
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(EPS, t);
    g.gain.linearRampToValueAtTime(pk, t + atk);
    if (hd > 0.002) g.gain.setValueAtTime(pk, t + atk + hd);
    g.gain.exponentialRampToValueAtTime(EPS, t + total);

    if (flt) {
      o.connect(flt);
      flt.connect(g);
    } else {
      o.connect(g);
    }
    const p = connectOut(g, dest, pan);
    o.start(t);
    o.stop(t + total + 0.03);

    const nodes = [o, flt, g, p];
    o.onended = function () {
      disconnectAll(nodes);
    };
  }

  function playSfx(key, t, dest) {
    if (key === 'tap') {
      playTone(t, 'sine', 820, 560, 0.075, 0.16, 0, dest, 0.003, 0.010);
      playTone(t, 'triangle', 1640, 1120, 0.040, 0.035, 0, dest, 0.002, 0);
      noiseBurst(t, 0.022, 0.06, 'bandpass', 2400, 1700, 1.2, 0, dest, 0.001);
    } else if (key === 'coin') {
      playBell(t, 83, 0.135, -0.12, dest, 0.25);
      playBell(t + 0.055, 88, 0.115, 0.14, dest, 0.34);
    } else if (key === 'switch') {
      noiseBurst(t, 0.034, 0.09, 'bandpass', 1900, 850, 2.0, 0, dest, 0.001);
      playTone(t, 'triangle', 320, 430, 0.060, 0.11, 0, dest, 0.003, 0.018);
      playTone(t + 0.050, 'sine', 640, 880, 0.11, 0.105, 0, dest, 0.004, 0.025);
    } else if (key === 'merge') {
      const notes = [72, 76, 79, 84];
      for (let i = 0; i < notes.length; i++) {
        const last = i === notes.length - 1;
        playBell(t + i * 0.052, notes[i], last ? 0.11 : 0.085, (i & 1) ? 0.15 : -0.15, dest, last ? 0.46 : 0.34);
      }
      playTone(t + 0.156, 'sine', 523.25, 523.25, 0.36, 0.055, 0, dest, 0.03, 0.06);
    } else if (key === 'shot') {
      noiseBurst(t, 0.16, 0.20, 'bandpass', 1700, 420, 1.1, 0.10, dest, 0.002);
      playTone(t, 'triangle', 360, 85, 0.15, 0.17, 0, dest, 0.002, 0.015);
      playTone(t, 'sine', 180, 55, 0.12, 0.11, 0, dest, 0.003, 0.008);
    } else if (key === 'hit') {
      playTone(t, 'sine', 190, 58, 0.17, 0.25, 0, dest, 0.003, 0.015);
      noiseBurst(t, 0.085, 0.14, 'lowpass', 900, 240, 0.7, 0, dest, 0.002);
      playTone(t, 'triangle', 700, 280, 0.045, 0.06, 0, dest, 0.002, 0.004);
    } else if (key === 'heal') {
      const notes = [69, 72, 76, 81];
      for (let i = 0; i < notes.length; i++) {
        playBell(t + i * 0.072, notes[i], i === 3 ? 0.09 : 0.07, (i & 1) ? 0.16 : -0.16, dest, 0.46);
      }
      playTone(t, 'sine', 440, 660, 0.46, 0.045, 0, dest, 0.11, 0.10);
      playTone(t, 'sine', 220, 220, 0.48, 0.06, 0, dest, 0.05, 0.14);
    } else if (key === 'guard') {
      playTone(t, 'sine', 170, 78, 0.15, 0.16, 0, dest, 0.003, 0.010);
      playTone(t, 'triangle', 1250, 1170, 0.17, 0.105, -0.12, dest, 0.002, 0.020);
      playTone(t, 'sine', 1870, 1820, 0.12, 0.055, 0.14, dest, 0.002, 0.012);
      noiseBurst(t, 0.085, 0.12, 'bandpass', 2700, 1200, 2.2, 0, dest, 0.002);
    } else if (key === 'charge') {
      playTone(t, 'sawtooth', 150, 720, 0.46, 0.070, 0, dest, 0.085, 0.19, ['lowpass', 360, 2900, 1.1]);
      playTone(t, 'triangle', 225, 1080, 0.46, 0.075, 0, dest, 0.085, 0.19, ['lowpass', 650, 3600, 0.8]);
      noiseBurst(t, 0.40, 0.035, 'highpass', 1500, 4000, 0.7, 0, dest, 0.20);
    } else if (key === 'win') {
      const notes = [72, 76, 79, 84, 88];
      const times = [0, 0.09, 0.18, 0.27, 0.40];
      const vels = [0.085, 0.085, 0.09, 0.10, 0.12];
      for (let i = 0; i < notes.length; i++) {
        const last = i === notes.length - 1;
        playBell(t + times[i], notes[i], vels[i], (i & 1) ? 0.14 : -0.12, dest, last ? 0.80 : 0.50);
      }
      playTone(t, 'sine', 261.63, 261.63, 0.85, 0.065, 0, dest, 0.02, 0.18);
      playTone(t, 'triangle', 392.00, 392.00, 0.85, 0.045, 0, dest, 0.025, 0.15);
    } else if (key === 'loss') {
      const seq = [
        [0, 76, 0.20], [0.13, 72, 0.20], [0.27, 69, 0.24], [0.43, 65, 0.52]
      ];
      for (let i = 0; i < seq.length; i++) {
        const ev = seq[i];
        const f = midiHz(ev[1]);
        playTone(t + ev[0], 'triangle', f, f, ev[2], 0.095, (i & 1) ? 0.12 : -0.10, dest, 0.012, ev[2] * 0.25, ['lowpass', 1700, 1100, 0.7]);
      }
      playTone(t + 0.43, 'sine', 87.31, 61.74, 0.52, 0.12, 0, dest, 0.02, 0.12);
      noiseBurst(t + 0.43, 0.16, 0.06, 'lowpass', 420, 180, 0.7, 0, dest, 0.01);
    } else if (key === 'turn') {
      playBell(t, 76, 0.070, -0.12, dest, 0.34);
      playBell(t + 0.078, 83, 0.074, 0.12, dest, 0.44);
      noiseBurst(t + 0.078, 0.025, 0.035, 'highpass', 5200, 5200, 0.7, 0.20, dest, 0.002);
    } else if (key === 'choose') {
      playTone(t, 'triangle', 587.33, 587.33, 0.075, 0.105, 0, dest, 0.004, 0.026);
      playTone(t + 0.058, 'sine', 880, 880, 0.19, 0.125, 0, dest, 0.005, 0.045);
      playBell(t + 0.058, 84, 0.050, 0.12, dest, 0.30);
    } else if (key === 'drop') {
      playTone(t, 'sine', 460, 140, 0.16, 0.19, 0, dest, 0.003, 0.020);
      playTone(t + 0.075, 'sine', 250, 115, 0.09, 0.065, 0, dest, 0.003, 0.010);
      noiseBurst(t, 0.06, 0.075, 'lowpass', 700, 250, 0.8, 0, dest, 0.002);
    } else if (key === 'wind') {
      noiseBurst(t, 0.58, 0.16, 'bandpass', 520, 1900, 0.9, -0.18, dest, 0.15);
      noiseBurst(t + 0.05, 0.50, 0.11, 'bandpass', 1300, 580, 1.25, 0.20, dest, 0.16);
    }
  }

  function sfx(key) {
    if (typeof key !== 'string' || !hasOwn(SFX_KEYS, key) || !SFX_KEYS[key]) return;
    if (!ctx) return;
    if (ctx.state !== 'running') {
      if (!pageHidden) requestResume(false);
      return;
    }
    if (pageHidden || level <= 0.0001) return;
    try {
      playSfx(key, ctx.currentTime + 0.004, sfxBus);
    } catch (e) {
      // 音效异常不打断游戏
    }
  }

  function onVisibility() {
    if (!doc) return;
    pageHidden = !!doc.hidden;
    if (!pageHidden && ctx) {
      requestResume(true);
      tick();
    }
  }

  if (doc) {
    try {
      doc.addEventListener('visibilitychange', onVisibility, false);
    } catch (e) {
      // 不支持事件监听时仍可通过调度自检恢复
    }
  }

  const api = {
    unlock: unlock,
    scene: scene,
    set: set,
    sfx: sfx
  };

  try {
    Object.defineProperty(api, '__wgAudio', { value: true, enumerable: false });
  } catch (e) {
    api.__wgAudio = true;
  }

  W.Audio = api;
})();
