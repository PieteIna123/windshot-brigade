(function () {
  'use strict';

  const W = globalThis.WG ||= {};
  const OUTLINE = '#141a30';

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  function pad2(n) {
    const s = n.toString(16);
    return s.length < 2 ? '0' + s : s;
  }

  function hexRgb(hex) {
    let h = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16)
    ];
  }

  const flashCache = new Map();
  function flashColor(hex, amount) {
    if (amount >= 0.995) return '#ffffff';
    const q = Math.round(amount * 24) / 24;
    const ck = hex + '|' + q;
    const hit = flashCache.get(ck);
    if (hit) return hit;
    const c = hexRgb(hex);
    const r = Math.round(c[0] + (255 - c[0]) * q);
    const g = Math.round(c[1] + (255 - c[1]) * q);
    const b = Math.round(c[2] + (255 - c[2]) * q);
    const out = '#' + pad2(r) + pad2(g) + pad2(b);
    flashCache.set(ck, out);
    return out;
  }

  class Px {
    constructor() {
      this.m = new Map();
    }

    set(x, y, color) {
      if (color) this.m.set(x + ',' + y, color);
    }

    get(x, y) {
      return this.m.get(x + ',' + y);
    }

    has(x, y) {
      return this.m.has(x + ',' + y);
    }

    stamp(rows, pal, ox, oy, flip) {
      ox = ox || 0;
      oy = oy || 0;
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        const len = row.length;
        for (let c = 0; c < len; c++) {
          const ch = flip ? row.charAt(len - 1 - c) : row.charAt(c);
          if (ch === '.' || ch === ' ') continue;
          const color = pal[ch];
          if (color) this.m.set((ox + c) + ',' + (oy + r), color);
        }
      }
    }

    outline(color) {
      color = color || OUTLINE;
      const add = [];
      for (const k of this.m.keys()) {
        const comma = k.indexOf(',');
        const x = parseInt(k.slice(0, comma), 10);
        const y = parseInt(k.slice(comma + 1), 10);
        if (!this.m.has((x + 1) + ',' + y)) add.push([x + 1, y]);
        if (!this.m.has((x - 1) + ',' + y)) add.push([x - 1, y]);
        if (!this.m.has(x + ',' + (y + 1))) add.push([x, y + 1]);
        if (!this.m.has(x + ',' + (y - 1))) add.push([x, y - 1]);
      }
      for (let i = 0; i < add.length; i++) {
        this.m.set(add[i][0] + ',' + add[i][1], color);
      }
    }

    merge(other) {
      for (const kv of other.m) this.m.set(kv[0], kv[1]);
    }

    dropBelow(maxY) {
      const del = [];
      for (const k of this.m.keys()) {
        const comma = k.indexOf(',');
        const y = parseInt(k.slice(comma + 1), 10);
        if (y > maxY) del.push(k);
      }
      for (let i = 0; i < del.length; i++) this.m.delete(del[i]);
    }
  }

  function withOutline(target, fn, color) {
    const l = new Px();
    fn(l);
    l.outline(color || OUTLINE);
    target.merge(l);
  }

  function stampOutlined(target, rows, pal, ox, oy, flip) {
    withOutline(target, function (l) {
      l.stamp(rows, pal, ox, oy, flip);
    });
  }

  // ---------------------------------------------------------------------------
  // Hand-drawn character matrices (facing right, foot origin, logical pixels)
  // ---------------------------------------------------------------------------

  const SKIN_HEAD = [
    '...ssssss...',
    '..sssllsss..',
    '.ssssllssss.',
    '.ssssssssss.',
    'ssssssssssss',
    'ssssssssssss',
    'ssssssssssss',
    'ssssssssssss',
    'ssssssssssss',
    '.dsssssssss.',
    '..ddssssss..',
    '...ddssss...'
  ];

  const EYE_ROWS = [
    'kkk',
    'wIh',
    'did'
  ];

  const HAIR_BOB = [
    '....hhhhhh....',
    '..hhllhhhhhh..',
    '.hhllhhhhhhhh.',
    'hhhllhhhhhhhhh',
    'hhhhhhhhhhhhhh',
    'hhhhhhhhhhhhhh',
    'dhhllhhhhhhhhh',
    'dhhhhhhhhhhhhh',
    'ddhhhhhhhhhhhh',
    '.ddhhhhhhhhhhh',
    '.ddhhhhhhhhhh.',
    '..ddhhhhhhhh..',
    '..ddhhhhhhh...',
    '...ddhhhhh....',
    '....dddd......'
  ];

  const HAIR_CAP = [
    '....hhhhhh....',
    '..hhllhhhhhh..',
    '.hhllhhhhhhhh.',
    'hhhllhhhhhhhhh',
    'hhhhhhhhhhhhhh',
    'hhhhhhhhhhhhhh',
    'dhhllhhhhhhhhh',
    'dhhhhhhhhhhhhh',
    'ddhhhhhhhhhhhh',
    '.ddhhhhhhhhhhh',
    '.ddhhhhhhhhhh.',
    '..ddhhhhhhhh..',
    '...ddhhhhhh...'
  ];

  const LONG_LOCK_TALL = [
    '..hhhh.',
    '.hhllhh',
    '.hllhhh',
    'hhhlhhd',
    'hhllhhd',
    'hhhhhhd',
    'dhhhhhd',
    'dhhhhhd',
    'dhhhhhd',
    '.dhhhhd',
    '.dhhlhd',
    '.dhhhhd',
    '..dhhhd',
    '..dhlhd',
    '..dhhlh',
    '...dhhh',
    '...dhhl',
    '....dhh'
  ];

  const LONG_LOCK_MID = [
    '..hhhh.',
    '.hhllhh',
    '.hllhhh',
    'hhhlhhd',
    'hhllhhd',
    'hhhhhhd',
    'dhhhhhd',
    'dhhhhhd',
    'dhhhhhd',
    '.dhhhhd',
    '.dhhlhd',
    '.dhhhhd',
    '..dhhhd',
    '..dhlhd',
    '..dhhlh'
  ];

  const BANGS_A = [
    '....hhhh....',
    '..hhllhhhh..',
    '.hhllhhhhhh.',
    'hhhllhhhhhhh',
    'hhhlhhh...hh',
    'dhh......dhh'
  ];

  const BANGS_B = [
    '....hhhh....',
    '..hhllhhhh..',
    '.hhllhhhhhh.',
    'hhhllhhhhhhh',
    'hhllhhh..hhh',
    'dhh......hhh'
  ];

  const BOOT_FRONT = [
    '.ttt.',
    '.bab.',
    '.babb',
    'ddddd'
  ];

  const BOOT_BACK = [
    '.ttt.',
    '.bab.',
    '.bab.',
    'dddd.'
  ];

  const LEG_SIT = [
    'baaaaaaab',
    'aabaaaaac',
    'cccaaaccc'
  ];

  const BRAID1 = [
    '.hhh',
    'hlhd',
    'hhdd',
    '.hhd',
    'hlhd',
    'hhdd',
    '.hhd',
    'hlhd',
    'hhdd',
    '.hhd',
    'tttt',
    '.tt.'
  ];

  const PONY3 = [
    '.....hhh',
    '....hhll',
    '...hhllh',
    '..hhllhh',
    '..hhlhhd',
    '.hhllhhd',
    '.hllhhhd',
    '.hllhhhd',
    '.hllhhhd',
    '.hhllhhd',
    '..hhllhd',
    '..hhllhd',
    '...hhhhd',
    '...hhllh',
    '....hhhd',
    '.....hhd'
  ];

  const HORN0 = [
    '..llh..',
    '.lhhhd.',
    'lhkkhhd',
    'lhkhhhd',
    'lhh.hhd',
    'ldh.hhd',
    '.hhhhd.',
    '..ddd..'
  ];

  const HORN9 = [
    'hh...',
    'hhr..',
    '.hr..',
    '.hrd.',
    '.hrd.',
    '.hrd.',
    '..hrd',
    '..hrd'
  ];

  const RABBIT_EAR_STRAIGHT = [
    '..hh.',
    '.hllh',
    '.hlph',
    '.hlph',
    'hhlph',
    'hhlph',
    'hlpph',
    'hlpph',
    'hllph',
    '.hhhh'
  ];

  const RABBIT_EAR_BENT = [
    '...hh',
    '..hlh',
    '..hph',
    '.hlph',
    '.hlph',
    'hhlph',
    'hlpph',
    'hlpph',
    'hllph',
    '.hhhh'
  ];

  const CAT_EAR = [
    '..h..',
    '.hlh.',
    '.hph.',
    '.hph.',
    'hhphh',
    'hhhhh'
  ];

  const CAPTAIN_CAP = [
    '..Nnn..',
    '.nNnnn.',
    '.nngnn.',
    'GGgggGG',
    '.kkkkk.'
  ];

  const FEATHER5 = [
    '..g',
    '.wg',
    '.ww',
    'ww.',
    'w..'
  ];

  const CREST7 = [
    '..l..g.',
    '.lh.ll.',
    '.hh.lh.',
    '.hh.hh.',
    '..hhhh.',
    '..hhh..'
  ];

  const HAT2_CONE = [
    '..bb.......',
    '...bb......',
    '....bbb....',
    '....babb...',
    '....baab...',
    '...baaab...',
    '..ggggggg..',
    '..baaaaaab.'
  ];

  const HAT2_BRIM = [
    '....bbbbbbb....',
    '..bbbaaaaabbb..',
    '.bbaaaaaaaaabb.',
    '..ccccccccccc..'
  ];

  const JELLY_DOME = [
    '.....ttttt.....',
    '...tttwwwttt...',
    '..ttwwaaaaatt..',
    '.ttwwaaaaaaact.',
    'ttwwaaaaaaaaact',
    'ttwwaaasaaaacct',
    'ttttcttttctttct',
    '..tct.tct.tct..'
  ];

  const ANTENNA10 = [
    '..gg...',
    '.bbg...',
    '.dbb...',
    '..dbb..',
    '..dbb..',
    '...dbb.',
    '...dbb.',
    '....dbb',
    '....dbg'
  ];

  const FLUFF10 = [
    '..twtwwtwt.',
    '.twwttwwwt.',
    'twwttwwwwtt',
    '.ttwwttwwt.'
  ];

  const CROWN11 = [
    'h...h...h',
    'h..hgh..h',
    'hh.hgh.hh',
    'ggggggggg',
    'ggghrghgg',
    'ddddddddd'
  ];

  const FRONT_LOCK11 = [
    '.hh',
    'hhh',
    'hlh',
    'hhd',
    'hld',
    'hhd',
    '.hd',
    'hhd',
    'hld',
    '.hd',
    'hhd',
    '.dd'
  ];

  const HOOD5 = [
    '..bba.',
    '.baaac',
    'baaaac',
    'caaac.',
    '.ddd..'
  ];

  const WING7 = [
    '..hhh...',
    '.hhlhh..',
    'hhllhhh.',
    'hllhhhhh',
    'hhllhhhd',
    '.hhlhhhd',
    '.hhllhhd',
    '..hhlhhd',
    '...hhhd.'
  ];

  const WING9 = [
    '.d......',
    'dcd.....',
    'dcad..d.',
    'dcaaadcd',
    'dcabbaac',
    'dccaacac',
    '.dccacc.',
    '..dccd..'
  ];

  const TAIL9 = [
    '.hd.....',
    'hrrd....',
    '.rrd....',
    '..rrd...',
    '...rrd..',
    '....rrd.',
    '.....rrd'
  ];

  const WING10 = [
    '....hhha..',
    '..hhhaaac.',
    '.hhaaaaaac',
    'hhaagaaaac',
    'haagwgaaac',
    'haaagaaaac',
    '.haaaaacc.',
    '..haaacc..',
    '..hhaaac..',
    '.hhaaaaac.',
    '.haaaaaac.',
    '..haaacc..',
    '...ccc....'
  ];

  const WING11A = [
    '.....ggh......',
    '....gwwhg.....',
    '...gwwaag.....',
    '..gwwaaaag....',
    '.gwwaaaaaag...',
    '.gwwaaaaaaag..',
    'gwwaaaaaaaaag..',
    'gwwaaaaaaaaac..',
    '.gwwaaaaaaaaac.',
    '.gwwaaaaaaaacc.',
    '..gwwaaaaaaacc.',
    '...gwwaaaaaacc.',
    '....gwwaaaacc.',
    '.....gwwaacc..',
    '......gwwacc..',
    '.......gwcc...',
    '........gg.....'
  ];

  const WING11B = [
    '..gwwaa.',
    '.gwwaaaa',
    'gwwaaaac',
    '.gwwaaac',
    '..gwwaac',
    '...gwaac',
    '....gwcc',
    '.....gg.'
  ];

  const TORSOS = [
    [
      '..ttttt..',
      '.ttabaatt',
      '.caabaac.',
      '.caabgaa.',
      '.caabgaa.',
      '.cauugaa.',
      '.caabgaa.',
      '.caabgaa.',
      '.ccaaaac.',
      '..dcccd..'
    ],
    [
      '..uaaau..',
      '.uaabaau.',
      '.uaabaau.',
      '.caabgaa.',
      '.caabgaa.',
      '.kkkkgkk.',
      '.caabgaa.',
      'ccaaabaa.',
      'ccaaaaaa.',
      'cddddddd.'
    ],
    [
      '..taaat..',
      '.taabaaa.',
      '.taabgaa.',
      '.cagggac.',
      '.cahghac.',
      '.cagggac.',
      '.kkgggkk.',
      '.caaaaac.',
      '..caaac..',
      '..cdddc..'
    ],
    [
      '..smmms..',
      '.mbaaabm.',
      '.csmmmsc.',
      '.csmmsmc.',
      '.csmmsmc.',
      '.kkgggkk.',
      '.caaaaac.',
      'ccaaaaaac',
      '..caaac..',
      '..cdddc..'
    ],
    [
      '..gaaag..',
      '.kbaaabk.',
      '.kbaaabk.',
      '.cbaaaww.',
      '.cbaaaww.',
      '.kkkkkkk.',
      '.cbaagaa.',
      '.cbaagaa.',
      'ccaaaaaa.',
      'cddddddd.'
    ],
    [
      '..laaal..',
      '.lbaagal.',
      '.clbaaal.',
      '.cclbaal.',
      '.ccaaaac.',
      '.llgggll.',
      '.caaalaa.',
      '.caaalaa.',
      '..caaac..',
      '..cdddc..'
    ],
    [
      '..taaat..',
      '.tbabaau.',
      '.caabaaa.',
      '.cbaaala.',
      '.cbaaala.',
      '.kkkgkkk.',
      '.cbaaaaa.',
      '.cbaalaa.',
      '..caaac..',
      '..cdddc..'
    ],
    [
      '..wwwww..',
      '.wbaaabw.',
      '.cbaaabc.',
      '.cbaagac.',
      '.cbaaabc.',
      '.cbaaabc.',
      '.cbaaabc.',
      'cctbaaacc',
      'ccttaaacc',
      '..ddddd..'
    ],
    [
      '..twwwt..',
      '.tbaaabt.',
      '.cbaaabc.',
      '.cbaagac.',
      '.cbaaabc.',
      '.kkkgkkk.',
      '.cbaaabc.',
      'ccbaaabcc',
      'ctttttttc',
      '..ddddd..'
    ],
    [
      '..raaar..',
      '.rbaaabr.',
      '.cbaaabc.',
      '.cbahgac.',
      '.cbaaabc.',
      'rrrrgrrrr',
      '.cbaaabc.',
      'ccbaaabcc',
      'ccraaarrc',
      '..ddddd..'
    ],
    [
      '..ttttt..',
      '.tbaaabt.',
      '.cbaaabc.',
      '.cbaagac.',
      '.ctttttc.',
      '.cbaaabc.',
      '.cbaaabc.',
      'cctbaabcc',
      'ctttttttc',
      '..ddddd..'
    ],
    [
      '..hgggh..',
      '.gbaaabg.',
      '.gbaaabg.',
      '.cbaagab.',
      '.cbaaabc.',
      'hgggggggh',
      'ggbaaabgg',
      'cctbaatcc',
      'ctttttttc',
      '.ggggggg.'
    ]
  ];

  // ---------------------------------------------------------------------------
  // Palettes: skin, eyes, hair, clothes, boots, capes
  // ---------------------------------------------------------------------------

  function skinPal(base, light, shadow, blush) {
    return {
      s: base, l: light, d: shadow,
      blush: blush || '#f08e86',
      mouth: '#a84b5a', mouthL: '#d97b7e'
    };
  }

  function eyePal(main, light, dark) {
    return { I: main, i: light, d: dark, k: '#1c2238', w: '#fff8ee', h: '#ffffff' };
  }

  const SKINS = [
    skinPal('#f6c9a4', '#ffe4c4', '#d99a7c', '#f08e86'),
    skinPal('#f8cfb0', '#ffe8cf', '#dc9f85', '#f29a8f'),
    skinPal('#f7d3c0', '#ffeadf', '#d9a391', '#f19a9c'),
    skinPal('#f4c7a2', '#ffe2c0', '#d49776', '#f09888'),
    skinPal('#f6c6a0', '#ffe1c0', '#d49472', '#f09684'),
    skinPal('#f3c9a6', '#ffe5c8', '#d39b7c', '#ef9b84'),
    skinPal('#f9cdc7', '#ffe6e2', '#dc9fa5', '#f58ea6'),
    skinPal('#f0c9a2', '#ffe3be', '#c9976f', '#eb9a80'),
    skinPal('#cfe6f7', '#eefaff', '#98bfdc', '#8fc6e8'),
    skinPal('#f0d0c8', '#ffe5dc', '#cfa09e', '#e98a86'),
    skinPal('#ecd6ec', '#fdf1ff', '#c2a5cd', '#e79cd0'),
    skinPal('#f8e3da', '#fff5ef', '#d9b7b0', '#f2a6a0')
  ];

  const EYES = [
    eyePal('#ffc83d', '#ffe88a', '#9e5a1f'),
    eyePal('#3aa88f', '#8fe6c8', '#1e6b66'),
    eyePal('#9a6fe0', '#cdb2ff', '#57379c'),
    eyePal('#4c98e8', '#a6d4ff', '#2559a6'),
    eyePal('#f2a93b', '#ffd37a', '#9c5a1e'),
    eyePal('#4fbc8a', '#a8f0c2', '#236f58'),
    eyePal('#ff6fa5', '#ffb8d2', '#a12c66'),
    eyePal('#45c97a', '#b2f5a8', '#1c7a56'),
    eyePal('#43aef2', '#b1e6ff', '#1c5aa6'),
    eyePal('#f04b4b', '#ffb07a', '#7f1f2e'),
    eyePal('#b47af0', '#e6c6ff', '#5c349d'),
    eyePal('#f5c451', '#fff1ac', '#a56e2b')
  ];

  const HAIR_PAL = [
    { h: '#284a82', l: '#4f8fd0', d: '#1a3058', k: '#111f3d' },
    { h: '#e65d4f', l: '#ff9a7a', d: '#b23a3f', k: '#7a2538', t: '#ffd36a' },
    { h: '#eef0fb', l: '#ffffff', d: '#c4cbe8', k: '#98a2c8' },
    { h: '#f0c44b', l: '#ffe88a', d: '#bd8a2d', k: '#855a22', t: '#6f9be8' },
    { h: '#593a32', l: '#8c5d49', d: '#392325', k: '#24171c', t: '#f3c95a' },
    { h: '#8bdcbd', l: '#c9f8e3', d: '#58a894', k: '#387b75' },
    { h: '#ee79a6', l: '#ffb4cf', d: '#bd487c', k: '#842a59', p: '#ffd6e3' },
    { h: '#3ea56c', l: '#8ee08e', d: '#247052', k: '#154d3e', g: '#f2cf63', w: '#fdf6d9' },
    { h: '#4b85d8', l: '#8ecbff', d: '#2f5fae', k: '#1f3f82' },
    { h: '#2c283b', l: '#5a557f', d: '#181626', k: '#0f0e1a' },
    { h: '#8560c8', l: '#c6a3f2', d: '#5a3c94', k: '#392765' },
    { h: '#eef0fb', l: '#ffffff', d: '#c3cbe9', k: '#95a1ca' }
  ];

  const TORSO_PAL = [
    { a: '#2fa9a4', b: '#6fe3d1', c: '#1f7583', d: '#145264', t: '#f6efe0', u: '#cbbda5', g: '#f0b24a', k: '#3c2a33' },
    { a: '#efe3c8', b: '#fff8e8', c: '#cdbb9a', d: '#9f8a6e', u: '#c15e4b', g: '#d9a441', k: '#5a3a36' },
    { a: '#e9e2f7', b: '#fffaff', c: '#c5b8e2', d: '#8d7cb8', t: '#7b4fb3', g: '#3f9a72', h: '#7fd3a8', k: '#5e447e' },
    { a: '#356fbd', b: '#6aa7ee', c: '#234b8c', d: '#173667', s: '#dfe7f2', m: '#aebdd3', n: '#7688a6', g: '#f0c85a', k: '#3a3a4a' },
    { a: '#e98335', b: '#ffb65c', c: '#b85a28', d: '#7a361d', k: '#27314f', g: '#ffd166', w: '#f6efe2' },
    { a: '#3c7a4a', b: '#72b36b', c: '#26573b', d: '#173c2d', l: '#9a6539', h: '#c78d52', m: '#6b4026', g: '#e6c36a', k: '#3b2a24' },
    { a: '#5b3c74', b: '#8962a8', c: '#3d2755', d: '#281a3a', t: '#e85d8f', u: '#a83a6b', l: '#b98a4a', m: '#7d5a34', g: '#f5cd6a', k: '#2e2236' },
    { a: '#3fa36b', b: '#7ee08f', c: '#247254', d: '#164d3e', t: '#f2d36b', w: '#e8f8df', g: '#f2d36b' },
    { a: '#4a80d8', b: '#86c4ff', c: '#2f56a5', d: '#1f3775', t: '#b7f0ff', w: '#e7f8ff', g: '#f0d36e', k: '#2a2e5e' },
    { a: '#3a2f47', b: '#6a577c', c: '#251d30', d: '#18121f', r: '#d83a45', h: '#ff7a63', g: '#f0c15a' },
    { a: '#8a68c9', b: '#c2a6f0', c: '#5d3f95', d: '#3d2a68', t: '#f3e6ff', w: '#ffffff', g: '#f5d77a' },
    { a: '#f4f1ff', b: '#ffffff', c: '#cfd3ef', d: '#9fa8d6', g: '#f3c85a', h: '#ffe9a6', t: '#84b6e8' }
  ];

  const BOOT_PAL = [
    { a: '#7b523a', b: '#a87752', c: '#4d3128', d: '#231b24', t: '#e7d3b3' },
    { a: '#6a3f3a', b: '#9a6350', c: '#46282b', d: '#211923', t: '#e0b36a' },
    { a: '#5a447a', b: '#8368a8', c: '#3c2e58', d: '#221b33', t: '#8fe0b8' },
    { a: '#3a5580', b: '#5d7fb3', c: '#263958', d: '#1a2034', t: '#dfe7f2' },
    { a: '#4a3a42', b: '#735b62', c: '#30252f', d: '#1d1824', t: '#f3c95a' },
    { a: '#5a4630', b: '#876b4a', c: '#3a2d22', d: '#1f1b1a', t: '#9fd18c' },
    { a: '#4d2c58', b: '#7c4f8a', c: '#321c3d', d: '#1e1628', t: '#ff9fbd' },
    { a: '#2f604c', b: '#528c6c', c: '#1f4038', d: '#142424', t: '#f2cf63' },
    { a: '#364a8e', b: '#5f7ac2', c: '#252f60', d: '#171c3c', t: '#8fe8ff' },
    { a: '#382b3d', b: '#5d465e', c: '#221a28', d: '#120f18', t: '#c9343f' },
    { a: '#5a4186', b: '#8768bb', c: '#3c2c5e', d: '#221b36', t: '#e6d2ff' },
    { a: '#d8d3ea', b: '#f8f5ff', c: '#a6a4c8', d: '#5e6186', t: '#f3c85a' }
  ];

  const SLEEVE_PAL = [
    { a: '#2fa9a4', b: '#6fe3d1', c: '#1f7583', t: '#f5efe1' },
    { a: '#e6d7ba', b: '#fff6e2', c: '#bfa98a', t: '#d6a441' },
    { a: '#e9e2f7', b: '#ffffff', c: '#c0b2de', t: '#3f9a72' },
    { a: '#356fbd', b: '#6aa7ee', c: '#234b8c', t: '#aebdd3' },
    { a: '#e98335', b: '#ffb65c', c: '#b85a28', t: '#ffd166' },
    { a: '#3c7a4a', b: '#72b36b', c: '#26573b', t: '#9a6539' },
    { a: '#5b3c74', b: '#8962a8', c: '#3d2755', t: '#e85d8f' },
    { a: '#3fa36b', b: '#7ee08f', c: '#247254', t: '#f2d36b' },
    { a: '#4a80d8', b: '#86c4ff', c: '#2f56a5', t: '#b7f0ff' },
    { a: '#3a2f47', b: '#6a577c', c: '#251d30', t: '#d83a45' },
    { a: '#8a68c9', b: '#c2a6f0', c: '#5d3f95', t: '#f3e6ff' },
    { a: '#f4f1ff', b: '#ffffff', c: '#cfd3ef', t: '#f3c85a' }
  ];

  const CAPES = [
    { len: 7, topSlope: 0.42, bottom0: -2, bottomSlope: 0.34, base: '#1f7583', light: '#55c9bf', shadow: '#13485c', trim: '#f3ead6' },
    { len: 7, topSlope: 0.42, bottom0: -2, bottomSlope: 0.30, base: '#d8c6a7', light: '#fdf5e4', shadow: '#a58d72', trim: '#d56555' },
    { len: 7, topSlope: 0.40, bottom0: -2, bottomSlope: 0.32, base: '#b6a3df', light: '#e9defb', shadow: '#7d66b0', trim: '#8fe0b8' },
    { len: 8, topSlope: 0.40, bottom0: -2, bottomSlope: 0.30, base: '#2f5fae', light: '#6aa0e8', shadow: '#1e3f7d', trim: '#e4ebf5' },
    { len: 8, topSlope: 0.40, bottom0: -2, bottomSlope: 0.28, base: '#29365c', light: '#4e6aa3', shadow: '#18213f', trim: '#f0a64b' },
    { len: 11, topSlope: 0.28, bottom0: 0, bottomSlope: 0.16, base: '#2f6a47', light: '#58a06e', shadow: '#1c4736', trim: '#9fd18c' },
    { len: 7, topSlope: 0.42, bottom0: -2, bottomSlope: 0.30, base: '#3d2755', light: '#73508f', shadow: '#281a3a', trim: '#ff8fb3' },
    { len: 7, topSlope: 0.40, bottom0: -2, bottomSlope: 0.32, base: '#247254', light: '#51c386', shadow: '#164d3e', trim: '#f2cf63' },
    { len: 8, topSlope: 0.38, bottom0: -2, bottomSlope: 0.28, base: '#3b55a3', light: '#76a3ee', shadow: '#263572', trim: '#9fe9ff' },
    { len: 8, topSlope: 0.38, bottom0: -2, bottomSlope: 0.28, base: '#3a2433', light: '#713f55', shadow: '#21131f', trim: '#d83a45' },
    { len: 8, topSlope: 0.38, bottom0: -2, bottomSlope: 0.28, base: '#6d4dab', light: '#ad91e0', shadow: '#463173', trim: '#f3e6ff' },
    { len: 11, topSlope: 0.32, bottom0: 0, bottomSlope: 0.12, base: '#e2e1f5', light: '#ffffff', shadow: '#a8b1db', trim: '#f3c85a' }
  ];

  const TAILS = [
    null,
    { rows: ['..aa.', '.caa.', 'ccaa.', 'ccba.', 'cddd.'], pal: { a: '#efe3c8', b: '#fff8e8', c: '#cdbb9a', d: '#9f8a6e' } },
    { rows: ['..aa.', '.caa.', 'ccaa.', 'cgga.', 'cddd.'], pal: { a: '#e9e2f7', b: '#fffaff', c: '#c5b8e2', d: '#8d7cb8', g: '#3f9a72' } },
    null,
    { rows: ['..aa.', '.cba.', 'kcba.', 'kcba.', 'kkkd.'], pal: { a: '#e98335', b: '#ffb65c', c: '#b85a28', d: '#7a361d', k: '#27314f' } },
    null,
    null,
    null,
    { rows: ['..aa.', '.caa.', 'ccaa.', 'ctta.', 'cddd.'], pal: { a: '#4a80d8', b: '#86c4ff', c: '#2f56a5', d: '#1f3775', t: '#b7f0ff' } },
    null,
    { rows: ['..aa.', '.cba.', 'ccaa.', 'ctta.', 'cddd.'], pal: { a: '#8a68c9', b: '#c2a6f0', c: '#5d3f95', d: '#3d2a68', t: '#f3e6ff' } },
    null
  ];

  // ---------------------------------------------------------------------------
  // Rotated pixel weapons: brass cannon, shield-cannon, medic launcher,
  // wooden cannon and enemy wands. Shapes are rasterized straight into the
  // same logical pixel grid, so edges stay crunchy at every angle.
  // ---------------------------------------------------------------------------

  function inC(s, p, cs, cp, r) {
    const ds = s - cs;
    const dp = p - cp;
    return ds * ds + dp * dp <= r * r;
  }

  const BRASS = {
    hi: '#ffe08a', hi2: '#fff3c4', base: '#cf8f39', mid: '#b2722e', sh: '#7d4a25', deep: '#4a2a1c',
    wood: '#7a4528', woodHi: '#a8693f', woodSh: '#4f2c1f', dark: '#1c1522', red: '#c9573a'
  };

  function evalBrass(s, p) {
    const ap = Math.abs(p);
    if (s >= 10.85 && s <= 12.7 && ap <= 2.05) return BRASS.dark;
    if (s >= 9.9 && s <= 12.7 && ap <= 3.25) {
      if (ap > 2.55) return p > 0 ? BRASS.hi2 : BRASS.deep;
      if (s > 11.95) return p > 1.05 ? BRASS.hi : (p < -1.05 ? BRASS.sh : BRASS.base);
      return p > 1.45 ? BRASS.hi : (p > 0.35 ? BRASS.base : (p > -1.0 ? BRASS.mid : BRASS.sh));
    }
    if (s >= 7.9 && s <= 9.4 && p > 2.0 && p <= 3.15) return p > 2.55 ? BRASS.hi2 : BRASS.sh;
    if (s >= 4.0 && s <= 5.6 && p >= -3.35 && p < -2.0) return p > -2.6 ? BRASS.sh : BRASS.deep;
    if ((s >= 2.2 && s <= 4.0) || (s >= 5.3 && s <= 7.0)) {
      if (ap <= 2.75) return p > 1.25 ? BRASS.hi2 : (p > 0 ? BRASS.hi : (p > -1.4 ? BRASS.base : BRASS.deep));
    }
    if (s >= -2.2 && s <= 0.65 && p >= -0.05 && p <= 2.05) return (s < -1.1 && p > 0.9) ? '#ff9d78' : BRASS.red;
    if (s >= 1.4 && s <= 10.6 && ap <= 2.3) {
      if (p > 1.15) return BRASS.hi;
      if (p > 0.25) return BRASS.base;
      if (p > -0.8) return BRASS.mid;
      if (p > -1.45) return BRASS.sh;
      return BRASS.deep;
    }
    if (s >= -2.4 && s <= 2.3 && ap <= 2.8) {
      if (p > 1.65) return BRASS.hi;
      if (p > 0.5) return BRASS.base;
      if (p > -0.9) return BRASS.mid;
      if (p > -1.75) return BRASS.sh;
      return BRASS.deep;
    }
    if (s >= -5.0 && s <= -1.2 && ap <= 2.0) {
      if (p > 0.6) return BRASS.woodHi;
      if (p > -0.6) return BRASS.wood;
      return BRASS.woodSh;
    }
    if (s >= -5.45 && s <= -4.65 && ap <= 2.2) return p > 0 ? BRASS.hi : BRASS.sh;
    return null;
  }

  const GUARD = {
    rimHi: '#ffe9a6', rim: '#dca944', rimSh: '#8e5c2a', rimDeep: '#56351f', rivet: '#fff2bd',
    faceHi: '#7fb7d6', face: '#3a6d8c', faceSh: '#23475e', faceDeep: '#162f43',
    steelHi: '#d7e0ee', steel: '#8793ab', steelSh: '#4b556c', steelDeep: '#2f3648', bore: '#161a2a'
  };

  function evalGuard(s, p) {
    const ap = Math.abs(p);
    const ds = s - 2.6;
    const r2 = ds * ds + p * p;
    // muzzle and short barrel, checked before shield face
    if (s >= 10.0 && s <= 12.65 && ap <= 2.25) {
      if (s >= 10.95 && ap <= 1.5) return GUARD.bore;
      if (ap > 1.72) return p > 0 ? GUARD.rimHi : GUARD.rimDeep;
      return p > 0.85 ? GUARD.rimHi : (p > -0.7 ? GUARD.rim : GUARD.rimSh);
    }
    if (s >= 8.0 && s <= 9.5 && ap <= 2.2) {
      return p > 0.95 ? GUARD.rimHi : (p > -0.7 ? GUARD.rim : GUARD.rimSh);
    }
    if (s >= 2.6 && s < 10.0 && ap <= 2.1) {
      if (p > 1.05) return GUARD.steelHi;
      if (p > 0.25) return GUARD.steel;
      if (p > -0.65) return GUARD.steelSh;
      return GUARD.steelDeep;
    }
    if (s >= 7.2 && s <= 9.1 && p > 1.7 && p <= 2.85) return p > 2.25 ? GUARD.steelHi : GUARD.steelSh;
    // round shield
    if (r2 <= 5.45 * 5.45) {
      const r = Math.sqrt(r2);
      if (r > 4.15) {
        if (r > 4.75 && (Math.abs(ds) <= 0.85 || Math.abs(p) <= 0.85)) return GUARD.rivet;
        if (p > 2.2) return GUARD.rimHi;
        if (p > -1.4) return GUARD.rim;
        if (p > -3.1) return GUARD.rimSh;
        return GUARD.rimDeep;
      }
      if (r > 2.65) {
        return p > 1.5 ? GUARD.faceHi : (p > -1.2 ? GUARD.face : (p > -2.8 ? GUARD.faceSh : GUARD.faceDeep));
      }
      if (r > 1.55) {
        return p > 0.2 ? GUARD.rimHi : (p > -1.0 ? GUARD.rim : GUARD.rimSh);
      }
      return p > 0 ? GUARD.steelHi : GUARD.steelSh;
    }
    return null;
  }

  const MEDIC = {
    whiteHi: '#ffffff', white: '#f3f7f3', whiteSh: '#c9d9d8', whiteDeep: '#8fa8ac',
    mintHi: '#c4fbe0', mint: '#6fe0b5', mintSh: '#2fa588', mintDeep: '#1c6f64',
    dark: '#1a2430', glow: '#e8fff6'
  };

  function evalMedic(s, p) {
    const ap = Math.abs(p);
    // glass medicine tank riding on top
    const tds = s - 2.6;
    const tdp = p - 3.25;
    const tr2 = tds * tds + tdp * tdp;
    if (tr2 <= 2.15 * 2.15) {
      if (Math.abs(s - 2.0) <= 0.8 && Math.abs(p - 3.85) <= 0.8) return '#ffffff';
      if (tr2 > 1.75 * 1.75) return MEDIC.mintSh;
      if (p > 3.85 && s < 2.9) return MEDIC.mintHi;
      if (p > 2.9) return MEDIC.mintHi;
      if (p > 2.1) return MEDIC.mint;
      return MEDIC.mintSh;
    }
    // rear stock
    if (s >= -4.8 && s <= -1.2 && ap <= 1.95) {
      if (p > 0.7) return MEDIC.white;
      if (p > -0.5) return MEDIC.whiteSh;
      return MEDIC.whiteDeep;
    }
    // luminous muzzle tip
    if (s >= 10.7 && s <= 12.0 && ap <= 2.25) {
      if (s >= 11.05 && ap <= 1.35) return MEDIC.glow;
      if (ap <= 1.55) return MEDIC.mintDeep;
      return p > 0 ? MEDIC.mintHi : MEDIC.mintSh;
    }
    // bulbous front bell
    if (s >= 6.3 && s <= 11.3) {
      let lim = 0;
      if (s <= 8.1) lim = 2.95;
      else if (s <= 9.5) lim = 3.3;
      else if (s <= 10.9) lim = 2.75;
      else lim = 2.25;
      if (ap <= lim) {
        if (s > 10.1 && ap <= 2.45) {
          return p > 0.85 ? MEDIC.whiteHi : (p > -0.9 ? MEDIC.white : MEDIC.whiteSh);
        }
        if (p > 1.95) return MEDIC.mintHi;
        if (p > 0.45) return MEDIC.mint;
        if (p > -1.1) return MEDIC.mintSh;
        return MEDIC.mintDeep;
      }
    }
    // green bands
    if (((s >= -1.0 && s <= 0.9) || (s >= 3.9 && s <= 5.9)) && ap <= 2.82) {
      if (p > 1.45) return MEDIC.mintHi;
      if (p > -0.9) return MEDIC.mint;
      return MEDIC.mintSh;
    }
    // medical cross
    const crossH = s >= 0.95 && s <= 3.25 && p >= -1.05 && p <= 0.55;
    const crossV = s >= 1.45 && s <= 2.75 && p >= -1.9 && p <= 1.35;
    if (crossH || crossV) return p > 0.1 ? MEDIC.mintSh : MEDIC.mintDeep;
    // main white body
    if (s >= -2.6 && s <= 6.8 && ap <= 2.6) {
      if (p > 1.65) return MEDIC.whiteHi;
      if (p > 0.3) return MEDIC.white;
      if (p > -1.15) return MEDIC.whiteSh;
      return MEDIC.whiteDeep;
    }
    // lower grip tab
    if (s >= 4.2 && s <= 6.2 && p >= -3.3 && p < -2.0) return p > -2.55 ? MEDIC.mintSh : MEDIC.mintDeep;
    return null;
  }

  const WOODGUN = {
    hi: '#e0ad6f', hi2: '#f6d39c', base: '#a26b3c', mid: '#86532e', sh: '#633c25', deep: '#3e2419',
    ironHi: '#cbd2df', iron: '#7f8799', ironSh: '#4a5064', rope: '#e6d3a4', ropeSh: '#b59b6c', dark: '#1b1520'
  };

  function evalWood(s, p) {
    const ap = Math.abs(p);
    if (s >= 10.55 && s <= 11.95 && ap <= 1.95) return WOODGUN.dark;
    if (s >= 9.5 && s <= 11.95 && ap <= 3.0) {
      if (ap > 2.35) return p > 0 ? WOODGUN.hi2 : WOODGUN.deep;
      if (s > 11.1) return p > 1.0 ? WOODGUN.hi : (p < -1.0 ? WOODGUN.sh : WOODGUN.base);
      return p > 1.2 ? WOODGUN.hi : (p > 0.2 ? WOODGUN.base : (p > -1.0 ? WOODGUN.mid : WOODGUN.sh));
    }
    if (s >= 7.4 && s <= 8.9 && p > 1.85 && p <= 3.15) return p > 2.45 ? WOODGUN.ironHi : WOODGUN.ironSh;
    if ((s >= 1.15 && s <= 2.95) || (s >= 5.15 && s <= 6.95)) {
      if (ap <= 2.78) {
        if (ap > 2.3) return p > 0 ? WOODGUN.ironHi : WOODGUN.ironSh;
        return p > 1.2 ? WOODGUN.ironHi : (p > -1.2 ? WOODGUN.iron : WOODGUN.ironSh);
      }
    }
    if (s >= 3.05 && s <= 5.25 && ap <= 2.55) {
      const stripe = s + p * 0.28;
      const z = stripe - Math.floor(stripe);
      if (p > 1.5) return WOODGUN.rope;
      return z < 0.5 ? WOODGUN.rope : WOODGUN.ropeSh;
    }
    if (s >= 1.2 && s <= 10.6 && ap <= 2.4) {
      if (p > 1.5) return WOODGUN.hi2;
      if (p > 0.5) return WOODGUN.hi;
      if (p > -0.6) return WOODGUN.base;
      if (p > -1.5) return WOODGUN.mid;
      return WOODGUN.sh;
    }
    if (s >= -2.8 && s <= 1.4 && ap <= 2.7) {
      if (s < -2.0) {
        return p > 1.2 ? WOODGUN.ironHi : (p > -1.1 ? WOODGUN.iron : WOODGUN.ironSh);
      }
      if (p > 1.4) return WOODGUN.hi;
      if (p > 0.2) return WOODGUN.base;
      if (p > -1.1) return WOODGUN.mid;
      return WOODGUN.deep;
    }
    if (s >= -4.9 && s <= -1.6 && ap <= 1.95) {
      if (p > 0.5) return WOODGUN.base;
      if (p > -0.6) return WOODGUN.sh;
      return WOODGUN.deep;
    }
    return null;
  }

  const WAND_CFG = {
    6: {
      style: 'heart', hi: '#ffd0e2', base: '#ff5f9e', sh: '#b32864', deep: '#6e1844',
      accent: '#ffd36a', accentHi: '#fff0b8', accentSh: '#b9862e',
      wood: '#6b3a58', woodHi: '#a76588', woodSh: '#42233a',
      spark: ['#fff0f6', '#ff8fbd', '#ffd36a'], tip: 13.7
    },
    7: {
      style: 'leaf', hi: '#d8ffc0', base: '#48e08e', sh: '#1b8a68', deep: '#0f5849',
      accent: '#f2d36b', accentHi: '#fff3b8', accentSh: '#b08b34',
      wood: '#3c6a4b', woodHi: '#78b785', woodSh: '#244232',
      spark: ['#f6ffe0', '#8dffb4', '#f2d36b'], tip: 13.8
    },
    8: {
      style: 'orb', hi: '#d4f8ff', base: '#43b9f2', sh: '#1d5cb0', deep: '#14357a',
      accent: '#9fe9ff', accentHi: '#f0fdff', accentSh: '#3d7fb8',
      wood: '#3e5ea8', woodHi: '#77a4e6', woodSh: '#243a6e',
      spark: ['#f0fdff', '#7fd8ff', '#c4b5ff'], tip: 14.1
    },
    9: {
      style: 'flame', hi: '#ffbf7a', base: '#e8443c', sh: '#8f1f38', deep: '#4a1730',
      accent: '#f0c15a', accentHi: '#fff0b0', accentSh: '#9c6a2a',
      wood: '#3c2a3e', woodHi: '#7a4c60', woodSh: '#231726',
      spark: ['#fff3c4', '#ff7a4f', '#ffbf7a'], tip: 13.9
    },
    10: {
      style: 'moon', hi: '#f2e0ff', base: '#b27bf0', sh: '#6a3bb5', deep: '#40236f',
      accent: '#ffe6a6', accentHi: '#fff7dc', accentSh: '#b98d4b',
      wood: '#5b3f8f', woodHi: '#9672cf', woodSh: '#37265c',
      spark: ['#fdf2ff', '#d6a8ff', '#ffe6a6'], tip: 14.7
    },
    11: {
      style: 'sun', hi: '#fff2bf', base: '#f5d36a', sh: '#c89435', deep: '#8c5e22',
      accent: '#ffe9a6', accentHi: '#fffbe6', accentSh: '#c89435',
      wood: '#d0a651', woodHi: '#ffe8a6', woodSh: '#936b2b',
      spark: ['#ffffff', '#fff0a8', '#ffe08a'], tip: 15.9
    }
  };

  function evalWand(look, s, p) {
    const c = WAND_CFG[look];
    const ap = Math.abs(p);
    // bottom cap
    if (s >= -5.05 && s <= -3.0 && ap <= 2.3) return p > 0 ? c.accentHi : c.accent;
    // grip ring
    if (s >= -1.6 && s <= 0.9 && ap <= 2.35) return p > 0 ? c.accentHi : (p > -0.5 ? c.accent : c.accentSh);
    // crystal collar
    if (s >= 8.15 && s <= 10.15 && ap <= 2.4) return p > 0.55 ? c.accentHi : (p > -0.55 ? c.accent : c.accentSh);

    if (c.style === 'heart') {
      const heart = inC(s, p, 10.15, 1.2, 1.62) || inC(s, p, 10.15, -1.2, 1.62) ||
        (s >= 10.15 && s <= 13.25 && Math.abs(p) <= (13.25 - s) * 0.92);
      if (heart) {
        if (Math.abs(s - 9.75) <= 0.8 && Math.abs(p - 1.55) <= 0.8) return '#ffffff';
        if (p > 0.8) return c.hi;
        if (p > -0.55) return c.base;
        if (p > -1.75) return c.sh;
        return c.deep;
      }
    } else if (c.style === 'leaf') {
      const q = (s - 10.5) / 3.1;
      if (q >= -1 && q <= 1) {
        const half = 2.85 * (1 - q * q);
        if (ap <= half) {
          if (ap <= 1.15 && s > 9.1 && s < 12.7) return c.accent;
          if (p > 1.05) return c.hi;
          if (p > -0.8) return c.base;
          if (p > -2.0) return c.sh;
          return c.deep;
        }
      }
    } else if (c.style === 'orb') {
      const ds = s - 10.85;
      const r2 = ds * ds + p * p;
      if (r2 <= 3.15 * 3.15) {
        if (Math.abs(s - 10.05) <= 0.85 && Math.abs(p - 1.75) <= 0.85) return '#ffffff';
        if (r2 > 2.55 * 2.55) return p > 0.2 ? c.hi : c.sh;
        if (p > 1.0) return c.hi;
        if (p > -0.35) return c.base;
        if (p > -1.8) return c.sh;
        return c.deep;
      }
      if (r2 > 9.9) {
        if (inC(s, p, 13.3, 1.9, 1.3) || inC(s, p, 12.75, -2.25, 1.2) || inC(s, p, 9.0, -2.65, 1.1)) {
          return p > 0 ? c.hi : c.base;
        }
      }
    } else if (c.style === 'flame') {
      if (Math.abs(s - 11.0) / 2.75 + ap / 2.55 <= 1) {
        if (Math.abs(s - 10.35) <= 0.85 && Math.abs(p - 1.0) <= 0.85) return '#fff3c4';
        if (p > 1.15) return c.hi;
        if (p > -0.6) return c.base;
        if (p > -1.7) return c.sh;
        return c.deep;
      }
    } else if (c.style === 'moon') {
      const outS = s - 10.75, outP = p - 0.2;
      const inCut = (s - 11.95) * (s - 11.95) + (p - 1.15) * (p - 1.15) <= 3.15 * 3.15;
      if (outS * outS + outP * outP <= 3.75 * 3.75 && !inCut) {
        if (p > 1.2) return '#fff4cf';
        if (p > -0.9) return '#ffe0a0';
        return '#d6a856';
      }
      const ds = s - 11.15;
      const dp = p + 0.15;
      const r2 = ds * ds + dp * dp;
      if (r2 <= 2.55 * 2.55) {
        if (Math.abs(s - 10.55) <= 0.85 && Math.abs(p - 0.65) <= 0.85) return '#ffffff';
        if (p > 0.8) return c.hi;
        if (p > -0.6) return c.base;
        if (p > -1.5) return c.sh;
        return c.deep;
      }
    } else if (c.style === 'sun') {
      const ds = s - 10.7;
      const r = Math.sqrt(ds * ds + p * p);
      if (Math.abs(ds) <= 1.15 && ap >= 3.0 && ap <= 5.0) return p > 0 ? c.hi : c.base;
      if (ap <= 1.15 && ds >= 2.8 && ds <= 5.0) return c.hi;
      if (ap <= 1.15 && ds <= -2.8 && ds >= -4.85) return c.base;
      if (r <= 4.15 && r >= 3.05) return p > 1.5 ? c.hi : (p > -1.2 ? c.base : c.sh);
      if (r <= 3.1) {
        if (Math.abs(ds + 0.75) <= 0.9 && Math.abs(p - 1.35) <= 0.9) return '#ffffff';
        if (p > 1.35) return '#ffffff';
        if (p > 0.2) return c.hi;
        if (p > -1.1) return c.base;
        if (p > -2.2) return c.sh;
        return c.deep;
      }
    }

    // shaft
    if (s >= -4.6 && s <= 9.85 && ap <= 2.3) {
      if (p > 0.3) return c.woodHi;
      if (p > -0.3) return c.wood;
      return c.woodSh;
    }
    return null;
  }

  function fillLocal(layer, hx, hy, angleDeg, radius, fn, scale) {
    const k = (typeof scale === 'number' && scale > 0) ? scale : 1;
    const a = angleDeg * Math.PI / 180;
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    // Local +s points toward the muzzle (cos, -sin); local +p is the
    // perpendicular "upper" side of the drawing (-sin, -cos). This is an
    // orthonormal transform at every angle (including 45 degrees).
    const R = radius * k + 1;
    const x0 = Math.floor(hx - R);
    const x1 = Math.ceil(hx + R);
    const y0 = Math.floor(hy - R);
    const y1 = Math.ceil(hy + R);
    for (let y = y0; y <= y1; y++) {
      const dy = y - hy;
      for (let x = x0; x <= x1; x++) {
        const dx = x - hx;
        const s = (dx * cs - dy * sn) / k;
        const p = (-dx * sn - dy * cs) / k;
        const col = fn(s, p);
        if (col) layer.set(x, y, col);
      }
    }
  }

  function weaponLayer(mode, look, hx, hy, angleDeg, scale) {
    const wl = new Px();
    const k = (typeof scale === 'number' && scale > 0) ? scale : 1;
    if (mode === 'brass') {
      fillLocal(wl, hx, hy, angleDeg, 17, evalBrass, k);
    } else if (mode === 'guard') {
      fillLocal(wl, hx, hy, angleDeg, 17, evalGuard, k);
    } else if (mode === 'medic') {
      fillLocal(wl, hx, hy, angleDeg, 17, evalMedic, k);
    } else if (mode === 'wood') {
      fillLocal(wl, hx, hy, angleDeg, 17, evalWood, k);
    } else {
      fillLocal(wl, hx, hy, angleDeg, 17.5, function (s, p) {
        return evalWand(look, s, p);
      }, k);
    }
    wl.outline(OUTLINE);
    return wl;
  }

  function weaponTip(mode, look) {
    if (mode === 'brass') return 13.4;
    if (mode === 'guard') return 13.4;
    if (mode === 'medic') return 12.4;
    if (mode === 'wood') return 12.6;
    return WAND_CFG[look] ? WAND_CFG[look].tip : 13.8;
  }

  function weaponGripBack(mode) {
    return mode === 'wand' ? 1.45 : 1.2;
  }

  // ---------------------------------------------------------------------------
  // Character rendering helpers (grid pixels only; no DOM, no timers, no random)
  // ---------------------------------------------------------------------------

  function drawCape(g, cfg, dx, dy, t, seed, active, walk, dead) {
    const layer = new Px();
    const phase = t * 3.0 + seed * 2.1 + (walk ? 1.2 : 0) + (active ? 0.7 : 0);
    const ampMul = dead ? 0.14 : ((active || walk) ? 1.3 : 1);
    for (let i = 0; i < cfg.len; i++) {
      const x = -3 + dx - i;
      const wv = Math.sin(phase - i * 0.72);
      const amp = i < 2 ? 0.2 : (0.55 + i * 0.085) * ampMul;
      let top = -11 + dy + Math.floor(i * cfg.topSlope);
      if (i >= 3) top += Math.round(wv * 0.45 * ampMul);
      let bottom = cfg.bottom0 + dy - Math.floor(i * cfg.bottomSlope) + Math.round(wv * amp);
      if (bottom > 0) bottom = 0;
      if (bottom < top + 1) bottom = top + 1;
      for (let y = top; y <= bottom; y++) {
        let col = cfg.base;
        if (i < 2) col = cfg.shadow;
        if (i === cfg.len - 1) col = cfg.shadow;
        if (y === top) col = cfg.light;
        if (y === bottom) col = cfg.trim || cfg.shadow;
        layer.set(x, y, col);
      }
    }
    layer.outline(OUTLINE);
    g.merge(layer);
  }

  function drawScarf0(g, dx, dy, t, seed, active, walk, dead) {
    const layer = new Px();
    const W0 = '#fffdf4';
    const W1 = '#eef3f5';
    const W2 = '#c2d2df';
    const W3 = '#8fa5bd';
    for (let x = -4; x <= 4; x++) layer.set(x + dx, -11 + dy, x > 1 ? W0 : W1);
    for (let x = -4; x <= 3; x++) layer.set(x + dx, -10 + dy, x > 1 ? W1 : W2);
    layer.set(-3 + dx, -12 + dy, W1);
    layer.set(-2 + dx, -12 + dy, W0);
    layer.set(-1 + dx, -12 + dy, W0);
    const phase = t * 4.0 + seed * 2.3 + (walk ? 1.5 : 0) + (active ? 0.8 : 0);
    for (let i = 0; i < 7; i++) {
      const x = -3 + dx - i;
      let y;
      if (dead) {
        y = -10 + dy + Math.floor(i * 0.78);
      } else {
        const wave = Math.round(Math.sin(phase - i * 0.62) * (active || walk ? 1.22 : 0.95) * (i > 1 ? 1.15 : 0.35));
        y = -10 + dy + Math.floor(i * 0.36) + wave;
      }
      if (y > 0) y = 0;
      layer.set(x, y, W0);
      if (y + 1 <= 1) layer.set(x, y + 1, i > 4 ? W2 : W1);
      if (i < 3 && y + 2 <= 1) layer.set(x, y + 2, W2);
      if (i === 6 && y + 2 <= 1) layer.set(x, y + 2, W3);
    }
    layer.outline(OUTLINE);
    g.merge(layer);
  }

  function drawCollar10(g, dx, dy) {
    withOutline(g, function (l) {
      l.stamp(FLUFF10, { t: '#d9c6f5', w: '#f7f0ff', d: '#a98cd6' }, -5 + dx, -13 + dy);
    });
  }

  function drawTailPiece(g, look, dx, dy) {
    const cfg = TAILS[look];
    if (!cfg) return;
    stampOutlined(g, cfg.rows, cfg.pal, -6 + dx, -4 + dy);
  }

  function drawStandingLegs(g, look, frontDx, frontDy, backDx, backDy) {
    const bp = BOOT_PAL[look];
    stampOutlined(g, BOOT_BACK, bp, -4 + backDx, -3 + backDy);
    stampOutlined(g, BOOT_FRONT, bp, frontDx, -3 + frontDy);
  }

  function drawSittingLegs(g, look) {
    const bp = BOOT_PAL[look];
    withOutline(g, function (l) {
      l.stamp(LEG_SIT, { a: bp.a, b: bp.b, c: bp.c, d: bp.d }, 0, -3);
    });
    stampOutlined(g, BOOT_BACK, bp, 6, -3);
    stampOutlined(g, BOOT_FRONT, bp, 8, -3);
  }

  function drawArm(g, look, sx, sy, hx, hy) {
    const pal = SLEEVE_PAL[look];
    const sp = SKINS[look];
    const layer = new Px();
    let vx = sx - hx;
    let vy = sy - hy;
    const vlen = Math.sqrt(vx * vx + vy * vy) || 1;
    vx /= vlen;
    vy /= vlen;
    const wx = hx + vx * 1.15;
    const wy = hy + vy * 1.15;
    const segDx = wx - sx;
    const segDy = wy - sy;
    const segLen2 = segDx * segDx + segDy * segDy || 1;
    const minX = Math.floor(Math.min(sx, wx, hx) - 2);
    const maxX = Math.ceil(Math.max(sx, wx, hx) + 2);
    const minY = Math.floor(Math.min(sy, wy, hy) - 2);
    const maxY = Math.ceil(Math.max(sy, wy, hy) + 2);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const t = ((x - sx) * segDx + (y - sy) * segDy) / segLen2;
        if (t < -0.08 || t > 1.06) continue;
        const tc = clamp(t, 0, 1);
        const qx = sx + segDx * tc;
        const qy = sy + segDy * tc;
        const ddx = x - qx;
        const ddy = y - qy;
        if (ddx * ddx + ddy * ddy > 1.3 * 1.3) continue;
        let col = pal.a;
        if (t > 0.8) col = pal.t;
        else if (ddy < -0.5) col = pal.b;
        else if (ddy > 0.55) col = pal.c;
        layer.set(x, y, col);
      }
    }
    layer.set(hx, hy, sp.l);
    layer.set(hx + 1, hy, sp.s);
    layer.set(hx, hy + 1, sp.s);
    layer.set(hx + 1, hy + 1, sp.d);
    layer.outline(OUTLINE);
    g.merge(layer);
  }

  function drawJellyBack(g, dx, dy, t, seed, dead) {
    const layer = new Px();
    const c0 = '#8fe8ff';
    const c1 = '#4fb9e8';
    const bases = [
      { x: -7, len: 12, ph: 0.3 },
      { x: -5, len: 15, ph: 1.7 },
      { x: -3, len: 10, ph: 3.1 }
    ];
    for (let b = 0; b < bases.length; b++) {
      const cfg = bases[b];
      for (let i = 0; i < cfg.len; i++) {
        const yy = -25 + dy + i;
        if (yy > 0) break;
        const sway = Math.round(
          Math.sin(t * 3.1 + seed * 2.0 + cfg.ph - i * 0.35) *
          (dead ? 0.2 : 1.15) * Math.min(1, i / 4)
        );
        const curl = (i > cfg.len - 5 && i % 2 === 1) ? 1 : 0;
        const xx = cfg.x + dx + sway + curl;
        layer.set(xx, yy, i < 2 ? c0 : (i % 4 === 0 ? c1 : c0));
        if (i < cfg.len - 3 && i % 4 === 1) layer.set(xx + 1, yy, c1);
      }
    }
    layer.outline(OUTLINE);
    g.merge(layer);
  }

  function drawJellyFrontTentacle(g, dx, dy, t, seed, dead) {
    const layer = new Px();
    const startY = -25 + dy;
    const len = 11;
    for (let i = 0; i < len; i++) {
      const yy = startY + i;
      if (yy > 0) break;
      const sway = Math.round(
        Math.sin(t * 3.4 + seed * 2.2 - i * 0.4) *
        (dead ? 0.25 : 1.15) * Math.max(0.25, i / 5)
      );
      const xx = 7 + dx + sway;
      layer.set(xx, yy, i % 4 === 0 ? '#4fb9e8' : '#8fe8ff');
    }
    layer.outline(OUTLINE);
    g.merge(layer);
  }

  function drawBackHair(g, look, dx, dy, t, seed, dead) {
    const hp = HAIR_PAL[look];
    if (look === 0) {
      withOutline(g, function (l) { l.stamp(HAIR_BOB, hp, -7 + dx, -24 + dy); });
    } else if (look === 1) {
      withOutline(g, function (l) {
        l.stamp(HAIR_CAP, hp, -7 + dx, -24 + dy);
        l.stamp(BRAID1, hp, -8 + dx, -18 + dy);
      });
    } else if (look === 2) {
      withOutline(g, function (l) {
        l.stamp(HAIR_CAP, hp, -7 + dx, -24 + dy);
        l.stamp(LONG_LOCK_TALL, hp, -9 + dx, -19 + dy);
      });
    } else if (look === 3) {
      withOutline(g, function (l) {
        l.stamp(PONY3, hp, -12 + dx, -25 + dy);
        l.stamp(HAIR_CAP, hp, -7 + dx, -24 + dy);
        l.set(-8 + dx, -23 + dy, '#8fb7ff');
        l.set(-7 + dx, -23 + dy, '#4f78cf');
        l.set(-6 + dx, -23 + dy, '#8fb7ff');
        l.set(-8 + dx, -22 + dy, '#4f78cf');
        l.set(-7 + dx, -22 + dy, '#2c4a94');
      });
    } else if (look === 4) {
      withOutline(g, function (l) { l.stamp(HAIR_CAP, hp, -7 + dx, -24 + dy); });
    } else if (look === 5) {
      withOutline(g, function (l) { l.stamp(HAIR_BOB, hp, -7 + dx, -24 + dy); });
    } else if (look === 6) {
      withOutline(g, function (l) { l.stamp(HAIR_CAP, hp, -7 + dx, -24 + dy); });
    } else if (look === 7) {
      withOutline(g, function (l) { l.stamp(HAIR_CAP, hp, -7 + dx, -24 + dy); });
    } else if (look === 8) {
      drawJellyBack(g, dx, dy, t, seed, dead);
      withOutline(g, function (l) { l.stamp(HAIR_CAP, hp, -7 + dx, -24 + dy); });
    } else if (look === 9) {
      withOutline(g, function (l) {
        l.stamp(HAIR_CAP, hp, -7 + dx, -24 + dy);
        l.stamp(LONG_LOCK_MID, hp, -9 + dx, -19 + dy);
      });
    } else if (look === 10) {
      withOutline(g, function (l) {
        l.stamp(HAIR_CAP, hp, -7 + dx, -24 + dy);
        l.stamp(LONG_LOCK_MID, hp, -9 + dx, -19 + dy);
      });
    } else {
      withOutline(g, function (l) {
        l.stamp(HAIR_CAP, hp, -7 + dx, -24 + dy);
        l.stamp(LONG_LOCK_TALL, hp, -9 + dx, -19 + dy);
      });
    }
  }

  function drawBackOrnaments(g, look, dx, dy, t, seed, active, walk, dead) {
    const moving = active || walk;
    if (look === 7) {
      const flap = dead ? 1 : Math.round(Math.sin(t * (moving ? 7.5 : 4.5) + seed) * (moving ? 1.1 : 0.6));
      withOutline(g, function (l) {
        l.stamp(WING7, { h: '#3fa66c', l: '#8ee08e', d: '#23704e' }, -11 + dx, -16 + dy + flap);
      });
    } else if (look === 9) {
      const flap = dead ? 1 : Math.round(Math.sin(t * (moving ? 6.5 : 3.8) + seed) * (moving ? 1.1 : 0.6));
      withOutline(g, function (l) {
        l.stamp(WING9, { d: '#2a1424', c: '#5e1f33', a: '#8c2f45', b: '#d84a57' }, -11 + dx, -16 + dy + flap);
      });
      withOutline(g, function (l) {
        l.stamp(TAIL9, { h: '#ff7a63', r: '#c9343f', d: '#7d1f36' }, -12 + dx, -9 + dy);
      });
    } else if (look === 10) {
      const flap = dead ? 1 : Math.round(Math.sin(t * (moving ? 5.2 : 3.6) + seed) * (moving ? 1.1 : 0.7));
      withOutline(g, function (l) {
        l.stamp(WING10, {
          h: '#c5a2f2', a: '#8560c8', c: '#5b3d94', d: '#3a2866', w: '#f6ebff', g: '#f3d782'
        }, -13 + dx, -18 + dy + flap);
      });
    } else if (look === 11) {
      const flap = dead ? 1 : Math.round(Math.sin(t * (moving ? 4.2 : 3.0) + seed) * (moving ? 1.25 : 0.9));
      withOutline(g, function (l) {
        const wp = { g: '#f3c85a', w: '#ffffff', h: '#ffffff', a: '#f0f2fd', c: '#bcc7ea' };
        l.stamp(WING11A, wp, -15 + dx, -28 + dy + flap);
        l.stamp(WING11B, wp, -10 + dx, -12 + dy + flap);
      });
    }
  }

  function drawFrontExtras(g, look, dx, dy, t, seed, dead) {
    const hp = HAIR_PAL[look];
    if (look === 0) {
      withOutline(g, function (l) {
        l.stamp(HORN0, { l: '#fff0cf', h: '#e2c092', d: '#9c6a4c', k: '#c79a6a' }, -8 + dx, -24 + dy);
      });
    } else if (look === 1) {
      const layer = new Px();
      for (let x = -5; x <= 1; x++) {
        layer.set(x + dx, -21 + dy, x < -1 ? '#7a4a35' : '#9a6245');
        layer.set(x + dx, -20 + dy, x < -1 ? '#5a342b' : '#7a4a35');
      }
      layer.set(-4 + dx, -21 + dy, '#d9a441');
      layer.set(-4 + dx, -20 + dy, '#b9862e');
      const cx = 2 + dx;
      const cy = -21 + dy;
      for (let yy = -3; yy <= 3; yy++) {
        for (let xx = -3; xx <= 3; xx++) {
          const d = Math.sqrt(xx * xx + yy * yy);
          if (d > 2.55) continue;
          let col;
          if (d > 1.8) {
            col = (yy < 0 && xx <= 0.5) ? '#fff8e6' : (yy > 0.4 ? '#bda989' : '#ead9ba');
          } else {
            col = yy < 0 ? '#dff8ff' : (yy > 0 ? '#62b4d0' : '#93d8ea');
          }
          layer.set(cx + xx, cy + yy, col);
        }
      }
      layer.set(cx - 1, cy - 1, '#ffffff');
      layer.outline(OUTLINE);
      g.merge(layer);
    } else if (look === 2) {
      withOutline(g, function (l) {
        const pal = { a: '#6d4bb5', b: '#a17ee6', c: '#4b318a', g: '#78c79a' };
        l.stamp(HAT2_CONE, pal, -4 + dx, -32 + dy);
        l.stamp(HAT2_BRIM, pal, -7 + dx, -25 + dy);
      });
      g.set(1 + dx, -26 + dy, '#ffe27a');
      g.set(2 + dx, -26 + dy, '#fff3b5');
      g.set(3 + dx, -26 + dy, '#ffe27a');
      g.set(2 + dx, -27 + dy, '#ffe27a');
      g.set(2 + dx, -25 + dy, '#ffe27a');
    } else if (look === 3) {
      for (let x = -4; x <= 0; x++) {
        g.set(x + dx, -21 + dy, x % 2 === 0 ? '#aebdd3' : '#8fa4c2');
      }
      g.set(1 + dx, -21 + dy, '#e8eef7');
      g.set(2 + dx, -21 + dy, '#dfe7f2');
      g.set(3 + dx, -21 + dy, '#e8eef7');
      g.set(4 + dx, -21 + dy, '#3f8ef0');
      g.set(4 + dx, -22 + dy, '#9fd0ff');
    } else if (look === 4) {
      withOutline(g, function (l) {
        const ep = { h: hp.h, l: hp.l, p: '#e9a3a0', d: hp.d };
        const cp = { n: '#2b3c63', N: '#5271ad', g: '#f3c95a', G: '#fff0a8', k: '#18213c' };
        l.stamp(CAT_EAR, ep, -6 + dx, -29 + dy);
        l.stamp(CAT_EAR, ep, 2 + dx, -29 + dy);
        l.stamp(CAPTAIN_CAP, cp, -3 + dx, -28 + dy);
      });
    } else if (look === 5) {
      withOutline(g, function (l) {
        l.stamp(FEATHER5, { g: '#f2cf63', w: '#f5f0d8' }, 3 + dx, -28 + dy);
      });
    } else if (look === 6) {
      withOutline(g, function (l) {
        const ep = { h: hp.h, l: hp.l, p: hp.p, d: hp.d };
        l.stamp(RABBIT_EAR_STRAIGHT, ep, -6 + dx, -33 + dy);
        l.stamp(RABBIT_EAR_BENT, ep, 2 + dx, -33 + dy);
        l.set(4 + dx, -25 + dy, '#ffd36a');
        l.set(4 + dx, -24 + dy, '#ffd36a');
      });
    } else if (look === 7) {
      withOutline(g, function (l) {
        l.stamp(CREST7, { h: '#3ea56c', l: '#8ee08e', g: '#f2cf63' }, -3 + dx, -30 + dy);
      });
      withOutline(g, function (l) {
        l.set(4 + dx, -20 + dy, '#f2cf63');
        l.set(5 + dx, -20 + dy, '#f2cf63');
        l.set(4 + dx, -19 + dy, '#ffe9a6');
      });
    } else if (look === 8) {
      withOutline(g, function (l) {
        l.stamp(JELLY_DOME, {
          t: '#9fe9ff', w: '#effdff', a: '#55bfe8', c: '#2f80c2', s: '#f0fdff'
        }, -7 + dx, -31 + dy);
      });
      drawJellyFrontTentacle(g, dx, dy, t, seed, dead);
    } else if (look === 9) {
      withOutline(g, function (l) {
        const pal = { h: '#ff7a63', r: '#c9343f', d: '#7d1f36' };
        l.stamp(HORN9, pal, -6 + dx, -31 + dy);
        l.stamp(HORN9, pal, 0 + dx, -31 + dy, true);
      });
    } else if (look === 10) {
      withOutline(g, function (l) {
        const pal = { b: '#d9c0ff', d: '#9a78d8', g: '#ffe39a' };
        l.stamp(ANTENNA10, pal, -9 + dx, -33 + dy);
        l.stamp(ANTENNA10, pal, 0 + dx, -33 + dy, true);
      });
    } else if (look === 11) {
      withOutline(g, function (l) {
        l.stamp(CROWN11, { h: '#ffe9a6', g: '#f3c85a', d: '#b9862e', r: '#ff6f9e' }, -4 + dx, -29 + dy);
      });
    }
  }

  function drawFace(g, look, dx, dy, blink, dead) {
    const sp = SKINS[look];
    const ep = EYES[look];
    stampOutlined(g, SKIN_HEAD, { s: sp.s, l: sp.l, d: sp.d }, -5 + dx, -22 + dy);
    if (dead || blink) {
      g.set(1 + dx, -16 + dy, ep.k);
      g.set(2 + dx, -16 + dy, ep.k);
      g.set(3 + dx, -16 + dy, ep.k);
      if (dead) {
        g.set(4 + dx, -15 + dy, ep.k);
      }
    } else {
      g.stamp(EYE_ROWS, ep, 1 + dx, -18 + dy);
    }
    g.set(6 + dx, -16 + dy, sp.l);
    g.set(5 + dx, -15 + dy, sp.d);
    g.set(3 + dx, -15 + dy, sp.blush);
    g.set(4 + dx, -15 + dy, sp.blush);
    g.set(3 + dx, -13 + dy, sp.mouth);
    g.set(4 + dx, -13 + dy, sp.mouthL);
  }

  function moveMode(u) {
    if (u.side === 'e') return 'wand';
    if (u.job === 'gun') return 'brass';
    if (u.job === 'guard') return 'guard';
    if (u.job === 'medic') return 'medic';
    return 'wood';
  }

  function safeWandLook(look) {
    return look >= 6 ? look : 6;
  }

  function drawPuffs(g, mode, look, tip, hx, hy, rad, rec) {
    let cols;
    if (mode === 'brass') cols = ['#fff6dc', '#d7deea', '#aeb8ce'];
    else if (mode === 'guard') cols = ['#fff6dc', '#d7deea', '#9aa6c0'];
    else if (mode === 'medic') cols = ['#e8fff4', '#a8efd2', '#7fd3bd'];
    else if (mode === 'wood') cols = ['#fff0cf', '#dccfb8', '#b7a58d'];
    else {
      const c = WAND_CFG[safeWandLook(look)];
      cols = c ? c.spark : ['#ffffff', '#dcdff0', '#b8c0dc'];
    }
    const cs = Math.cos(rad);
    const sn = Math.sin(rad);
    const sOffs = [0.8, 1.8, 2.8];
    const pOffs = [0.25, -0.85, 0.75];
    const puffK = 0.45 + rec * 0.75;
    for (let i = 0; i < 3; i++) {
      const s = tip + sOffs[i] * puffK;
      const p = pOffs[i];
      const ix = Math.round(hx + s * cs - p * sn);
      const iy = Math.round(hy - s * sn - p * cs);
      g.set(ix, iy, cols[i % cols.length]);
      if (i === 0) {
        const s2 = s + 0.8;
        const p2 = p + 0.95;
        g.set(Math.round(hx + s2 * cs - p2 * sn), Math.round(hy - s2 * sn - p2 * cs), cols[1 % cols.length]);
      }
    }
  }

  function drawDroppedWeapon(g, mode, look) {
    if (mode === 'wand') {
      g.merge(weaponLayer(mode, look, 12, -5, 88, 0.6));
    } else if (mode === 'guard') {
      g.merge(weaponLayer(mode, look, 12, -6, 8, 0.6));
    } else {
      g.merge(weaponLayer(mode, look, 12, -4, 8, 0.6));
    }
  }

  function drawHeldWeapon(g, look, u, opt, rec, bodyDx, bodyDy, withArm) {
    const mode = moveMode(u);
    const wLook = mode === 'wand' ? safeWandLook(look) : look;
    const rawAngle = Number(u.angle);
    const baseAngle = clamp(Number.isFinite(rawAngle) ? rawAngle : 45, 5, 88);
    const angle = clamp(baseAngle + rec * 5, 5, 88);
    const rad = angle * Math.PI / 180;
    const cs = Math.cos(rad);
    const sn = Math.sin(rad);
    const rawScale = Number(opt.scale);
    const drawScale = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 1;
    const px = 2 * drawScale * (u && u.boss ? 1.35 : 1);
    // Physics.muzzle pivot (relative to the unit's feet) expressed in the
    // sprite's logical grid cells, matching Field.draw's blit scale.
    const pivotX = 5 / px - 0.5;
    const pivotY = 1.5 - 26 / px;
    const back = weaponGripBack(mode);
    const tip = weaponTip(mode, wLook);
    const k = (10 / px + back) / tip;
    let hx = pivotX - back * cs;
    let hy = pivotY + back * sn;
    if (rec > 0) {
      const kick = rec * 1.6;
      hx -= kick * cs;
      hy += kick * sn;
    }
    g.merge(weaponLayer(mode, wLook, hx, hy, angle, k));
    if (withArm) drawArm(g, look, 1 + bodyDx, -10 + bodyDy, Math.round(hx), Math.round(hy));
    if (rec > 0.22) {
      drawPuffs(g, mode, wLook, k * tip, hx, hy, rad, rec);
    }
  }

  // Weapon-only grid for custom pixel bodies: reuses the exact held-weapon
  // math above so the muzzle stays locked to Physics.muzzle, but never draws
  // the built-in body or arm on top of the custom sprite.
  function buildWeaponOnly(look, u, opt) {
    opt = opt || {};
    const dead = isDead(u);
    const rec = dead ? 0 : clamp(Number(opt.recoil) || 0, 0, 1);
    const g = new Px();
    const mode = moveMode(u);
    const wLook = mode === 'wand' ? safeWandLook(look) : look;
    if (dead) {
      drawDroppedWeapon(g, mode, wLook);
      g.dropBelow(1);
    } else {
      drawHeldWeapon(g, look, u, opt, rec, 0, 0, false);
    }
    return g;
  }

  function buildCharacter(look, u, t, opt, iconMode) {
    const dead = isDead(u);
    const active = !iconMode && !dead && !!opt.active;
    const walk = !iconMode && !dead && !!opt.walk;
    const rec = (iconMode || dead) ? 0 : clamp(Number(opt.recoil) || 0, 0, 1);
    const hit = (iconMode || dead) ? 0 : clamp(Number(opt.hit) || 0, 0, 1);
    const seed = look * 1.37 + 0.55;
    const g = new Px();

    let stride = 0;
    let bob = 0;
    if (!dead && !iconMode) {
      if (walk) {
        stride = Math.sin(t * 9.0 + seed);
        bob = Math.abs(stride) > 0.5 ? -1 : 0;
      } else {
        const rate = active ? 2.9 : 2.1;
        bob = Math.sin(t * rate + seed) > 0.1 ? -1 : 0;
      }
    }

    let bodyDx = 0;
    let bodyDy = 0;
    if (dead) {
      bodyDx = -1;
      bodyDy = 3;
    } else {
      bodyDx = -Math.round(rec * 1.5);
      bodyDy = bob;
    }

    let frontDx = 0;
    let frontDy = 0;
    let backDx = 0;
    let backDy = 0;
    if (walk) {
      if (stride > 0.25) {
        frontDx = 1;
        frontDy = -1;
        backDx = -1;
      } else if (stride < -0.25) {
        backDx = 1;
        backDy = -1;
        frontDx = -1;
      }
    }

    // Back layers: cape -> wings / tail -> long hair -> hood -> coat tails
    drawCape(g, CAPES[look], bodyDx, bodyDy, t, seed, active, walk, dead);
    drawBackOrnaments(g, look, bodyDx, bodyDy, t, seed, active, walk, dead);
    drawBackHair(g, look, bodyDx, bodyDy, t, seed, dead);
    if (look === 5) {
      withOutline(g, function (l) {
        const cp = CAPES[5];
        l.stamp(HOOD5, { a: cp.base, b: cp.light, c: cp.shadow, d: '#123327' }, -8 + bodyDx, -15 + bodyDy);
      });
    }
    drawTailPiece(g, look, bodyDx, bodyDy);

    // Torso, then legs/boots in front of the hem, then neck pieces
    stampOutlined(g, TORSOS[look], TORSO_PAL[look], -4 + bodyDx, -12 + bodyDy);
    if (dead) drawSittingLegs(g, look);
    else drawStandingLegs(g, look, frontDx, frontDy, backDx, backDy);
    if (look === 0) drawScarf0(g, bodyDx, bodyDy, t, seed, active, walk, dead);
    if (look === 10) drawCollar10(g, bodyDx, bodyDy);
    if (look === 11) {
      withOutline(g, function (l) {
        l.stamp(FRONT_LOCK11, HAIR_PAL[11], 4 + bodyDx, -18 + bodyDy);
      });
    }

    // Head, face, bangs, hats and head ornaments
    const blinkPhase = (t + look * 0.61) % 4.3;
    const blink = !iconMode && !dead && blinkPhase > 4.05;
    drawFace(g, look, bodyDx, bodyDy, blink, dead);
    const bangs = (look === 1 || look === 2 || look === 5 || look === 10 || look === 11) ? BANGS_B : BANGS_A;
    withOutline(g, function (l) {
      l.stamp(bangs, HAIR_PAL[look], -5 + bodyDx, -24 + bodyDy);
    });
    drawFrontExtras(g, look, bodyDx, bodyDy, t, seed, dead);

    // Weapon and arm
    const mode = moveMode(u);
    const wLook = mode === 'wand' ? safeWandLook(look) : look;
    if (iconMode) {
      drawArm(g, look, 1 + bodyDx, -10 + bodyDy, 3 + bodyDx, -7 + bodyDy);
    } else if (dead) {
      drawDroppedWeapon(g, mode, wLook);
      drawArm(g, look, 1 + bodyDx, -10 + bodyDy, 3 + bodyDx, -4 + bodyDy);
      g.dropBelow(1);
    } else {
      drawHeldWeapon(g, look, u, opt, rec, bodyDx, bodyDy, true);
    }
    return { grid: g, hit: hit };
  }

  // ---------------------------------------------------------------------------
  // Screen-space blitting: crisp logical pixels, mirroring, white hit flash
  // ---------------------------------------------------------------------------

  function blitGrid(ctx, g, ox, oy, px, dir, hit, alpha) {
    if (!g || !g.m.size) return;
    const buckets = new Map();
    for (const kv of g.m) {
      const k = kv[0];
      const comma = k.indexOf(',');
      const x = parseInt(k.slice(0, comma), 10);
      const y = parseInt(k.slice(comma + 1), 10);
      const lx = dir > 0 ? x : -x - 1;
      const col = hit > 0 ? flashColor(kv[1], hit) : kv[1];
      const bk = y + '|' + col;
      let arr = buckets.get(bk);
      if (!arr) {
        arr = [];
        buckets.set(bk, arr);
      }
      arr.push(lx);
    }
    const byColor = new Map();
    for (const kv of buckets) {
      const bk = kv[0];
      const arr = kv[1];
      const bar = bk.indexOf('|');
      const y = parseInt(bk.slice(0, bar), 10);
      const col = bk.slice(bar + 1);
      arr.sort(function (a, b) { return a - b; });
      let runs = byColor.get(col);
      if (!runs) {
        runs = [];
        byColor.set(col, runs);
      }
      let start = arr[0];
      let prev = arr[0];
      for (let i = 1; i < arr.length; i++) {
        const v = arr[i];
        if (v === prev) continue;
        if (v === prev + 1) {
          prev = v;
          continue;
        }
        runs.push([start, y, prev + 1]);
        start = v;
        prev = v;
      }
      runs.push([start, y, prev + 1]);
    }
    ctx.globalAlpha = (typeof alpha === 'number' && alpha >= 0 && alpha <= 1) ? alpha : 1;
    for (const kv of byColor) {
      ctx.fillStyle = kv[0];
      const runs = kv[1];
      for (let i = 0; i < runs.length; i++) {
        const r = runs[i];
        const x0 = Math.round(ox + r[0] * px);
        const x1 = Math.round(ox + r[2] * px);
        const y0 = Math.round(oy + r[1] * px);
        const y1 = Math.round(oy + (r[1] + 1) * px);
        if (x1 > x0 && y1 > y0) ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      }
    }
  }

  function drawShadow(ctx, x, y, px, alpha) {
    const rows = [
      { cx: -9, w: 19, row: 0, a: 0.19 },
      { cx: -6, w: 13, row: 1, a: 0.13 },
      { cx: -2, w: 5, row: 2, a: 0.075 }
    ];
    const base = y - px * 0.35;
    const a0 = (typeof alpha === 'number' && alpha >= 0 && alpha <= 1) ? alpha : 1;
    ctx.save();
    ctx.fillStyle = '#0b1022';
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      ctx.globalAlpha = r.a * a0;
      const x0 = Math.round(x + r.cx * px);
      const x1 = Math.round(x + (r.cx + r.w) * px);
      const y0 = Math.round(base + r.row * px);
      const y1 = Math.round(base + (r.row + 1) * px);
      if (x1 > x0 && y1 > y0) ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
    ctx.restore();
  }

  function normLook(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return clamp(Math.round(n), 0, 11);
  }

  function isDead(u) {
    if (u.hp === null || u.hp === undefined) return false;
    const hp = Number(u.hp);
    return Number.isFinite(hp) && hp <= 0;
  }

  // ---------------------------------------------------------------------------
  // Optional custom pixel sprites (W.Pixel.get(name) -> <=48x52 canvas or null)
  // ---------------------------------------------------------------------------

  // Built-in humanoid body spans grid rows -24..0 (25 cells); boots end one
  // cell below the blit origin, at screen y - px.
  const PIXEL_BODY_ROWS = 25;
  // 原图版像素小人的战场显示放大倍数（相对经典 48×52 像素小人）。
  // 1 = 与经典压缩版同高；过大会盖住地形与名牌，采用 1.5（普通 75px、首领约 101px）。
  const PIXEL_ART_ZOOM = 1.5;
  const pixelBoundsCache = new WeakMap();
  const pixelFlashCache = new WeakMap();

  function getCustomPixel(name) {
    if (name === null || name === undefined || name === '') return null;
    const key = typeof name === 'string' ? name : String(name);
    if (!key) return null;
    const P = W.Pixel;
    if (!P || typeof P.get !== 'function') return null;
    let cv = null;
    try { cv = P.get(key); } catch (err) { return null; }
    if (!cv || typeof cv !== 'object') return null;
    const w = Number(cv.width);
    const h = Number(cv.height);
    if (!(w > 0) || !(h > 0)) return null;
    return cv;
  }

  // 画质选项：'art' 时直接用生成的像素图（保留细节，显示时放大一倍身高）。
  function pixelArtOn() {
    try {
      return !!(W.Pixel && typeof W.Pixel.isArt === 'function' && W.Pixel.isArt());
    } catch (err) { return false; }
  }

  function pixelBounds(canvas) {
    const cached = pixelBoundsCache.get(canvas);
    if (cached) return cached;
    const w = Math.max(1, Math.round(Number(canvas.width) || 0));
    const h = Math.max(1, Math.round(Number(canvas.height) || 0));
    let bx = 0;
    let by = 0;
    let bw = w;
    let bh = h;
    try {
      const c2 = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
      if (c2 && typeof c2.getImageData === 'function') {
        const data = c2.getImageData(0, 0, w, h).data;
        let minX = w;
        let minY = h;
        let maxX = -1;
        let maxY = -1;
        for (let yy = 0; yy < h; yy++) {
          const rowOff = yy * w * 4;
          for (let xx = 0; xx < w; xx++) {
            if (data[rowOff + xx * 4 + 3] > 8) {
              if (xx < minX) minX = xx;
              if (xx > maxX) maxX = xx;
              if (yy < minY) minY = yy;
              if (yy > maxY) maxY = yy;
            }
          }
        }
        if (maxX >= minX && maxY >= minY) {
          bx = minX;
          by = minY;
          bw = maxX - minX + 1;
          bh = maxY - minY + 1;
        }
      }
    } catch (err) { /* unreadable canvas: fall back to its full frame */ }
    const out = { x: bx, y: by, w: bw, h: bh };
    pixelBoundsCache.set(canvas, out);
    return out;
  }

  // Small cached white-flash copies (same idea as flashColor for the grid),
  // at most 48x52 each, so hit feedback never allocates per frame.
  function pixelFlash(canvas, ctx, hit) {
    if (!(hit > 0)) return canvas;
    const q = Math.round(clamp(hit, 0, 1) * 16) / 16;
    if (q <= 0) return canvas;
    let map = pixelFlashCache.get(canvas);
    if (!map) {
      map = new Map();
      pixelFlashCache.set(canvas, map);
    }
    const fk = q.toFixed(4);
    const cached = map.get(fk);
    if (cached) return cached;
    const w = Math.max(1, Math.round(Number(canvas.width) || 0));
    const h = Math.max(1, Math.round(Number(canvas.height) || 0));
    if (w > 96 || h > 96) return canvas;
    const view = ctx && ctx.canvas ? ctx.canvas : null;
    const doc = (view && view.ownerDocument) || (typeof document !== 'undefined' ? document : null);
    if (!doc || typeof doc.createElement !== 'function') return canvas;
    let tmp = null;
    try {
      tmp = doc.createElement('canvas');
      tmp.width = w;
      tmp.height = h;
      const tc = tmp.getContext('2d');
      if (!tc) return canvas;
      tc.imageSmoothingEnabled = false;
      tc.clearRect(0, 0, w, h);
      tc.drawImage(canvas, 0, 0);
      tc.globalCompositeOperation = 'source-atop';
      tc.globalAlpha = q;
      tc.fillStyle = '#ffffff';
      tc.fillRect(0, 0, w, h);
      tc.globalAlpha = 1;
      tc.globalCompositeOperation = 'source-over';
    } catch (err) {
      return canvas;
    }
    map.set(fk, tmp);
    return tmp;
  }

  function drawCustomBody(ctx, canvas, x, y, px, dir, alpha, hit, shiftX, shiftY, zoom) {
    const b = pixelBounds(canvas);
    const z = (typeof zoom === 'number' && zoom > 0) ? zoom : 1;
    const targetH = PIXEL_BODY_ROWS * px * z;
    const source = pixelFlash(canvas, ctx, hit);
    const k = targetH / b.h;
    const dw = b.w * k;
    const footX = x + 0.5 * px + shiftX * px * dir;
    const footY = y - px + shiftY * px;
    ctx.save();
    try {
      // 原图版从高分辨率缩小绘制时开平滑，压缩像素小人保持硬边。
      ctx.imageSmoothingEnabled = z > 1;
      ctx.globalAlpha = alpha;
      ctx.translate(footX, footY);
      ctx.scale(dir, 1);
      ctx.drawImage(source, b.x, b.y, b.w, b.h, -dw / 2, -targetH, dw, targetH);
    } finally {
      ctx.restore();
    }
  }

  function drawCustomUnit(ctx, canvas, look, u, t, opt, x, y, px, dir, baseAlpha) {
    const dead = isDead(u);
    const active = !dead && !!opt.active;
    const walk = !dead && !!opt.walk;
    const rec = dead ? 0 : clamp(Number(opt.recoil) || 0, 0, 1);
    const hit = dead ? 0 : clamp(Number(opt.hit) || 0, 0, 1);
    const seed = look * 1.37 + 0.55;
    let bob = 0;
    if (!dead) {
      if (walk) {
        const stride = Math.sin(t * 9.0 + seed);
        bob = Math.abs(stride) > 0.5 ? -1 : 0;
      } else {
        const rate = active ? 2.9 : 2.1;
        bob = Math.sin(t * rate + seed) > 0.1 ? -1 : 0;
      }
    }
    // Fallen rotation lives in field.js; here only the alive recoil shifts.
    const shiftX = dead ? 0 : -Math.round(rec * 1.5);
    const art = pixelArtOn();
    drawCustomBody(ctx, canvas, x, y, px, dir, baseAlpha, hit, shiftX, bob, art ? PIXEL_ART_ZOOM : 1);
    if (!art) {
      const weapon = buildWeaponOnly(look, u, opt);
      if (weapon.m.size) blitGrid(ctx, weapon, x, y - 2 * px, px, dir, hit, baseAlpha);
    }
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  function draw(ctx, u, t, opt) {
    if (!ctx || !u) return;
    opt = opt || {};
    const look = normLook(u.look);
    const boss = !!u.boss;
    const rawScale = Number(opt.scale);
    const scale = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 1;
    const px = 2 * scale * (boss ? 1.35 : 1);
    const dir = u.dir === -1 ? -1 : 1;
    const rawX = Number(u.x);
    const rawY = Number(u.y);
    const x = Number.isFinite(rawX) ? rawX : 0;
    const y = Number.isFinite(rawY) ? rawY : 0;
    const rawT = Number(t);
    const tn = Number.isFinite(rawT) ? rawT : 0;
    const baseAlpha = (typeof ctx.globalAlpha === 'number' && ctx.globalAlpha >= 0 && ctx.globalAlpha <= 1) ? ctx.globalAlpha : 1;
    const custom = getCustomPixel(u.name);
    const artZoom = (custom && pixelArtOn()) ? PIXEL_ART_ZOOM : 1;
    ctx.save();
    try {
      ctx.imageSmoothingEnabled = false;
      drawShadow(ctx, x, y, px * artZoom, baseAlpha);
      if (custom) {
        drawCustomUnit(ctx, custom, look, u, tn, opt, x, y, px, dir, baseAlpha);
      } else {
        const res = buildCharacter(look, u, tn, opt, false);
        blitGrid(ctx, res.grid, x, y - 2 * px, px, dir, res.hit, baseAlpha);
      }
    } finally {
      ctx.restore();
    }
  }

  // 战场名牌 / 点选命中用的可视高度：原图版像素小人更高；其余返回 0 表示沿用默认值。
  function visualHeight(u) {
    if (!u) return 0;
    if (!pixelArtOn()) return 0;
    let cv = null;
    try { cv = getCustomPixel(u.name); } catch (err) { cv = null; }
    if (!cv) return 0;
    const baseH = PIXEL_BODY_ROWS * 2 * PIXEL_ART_ZOOM;
    return u.boss ? Math.round(baseH * 1.35) : baseH;
  }

  function icon(ctx, look, x, y, scale, name) {
    if (!ctx) return;
    const lk = normLook(look);
    const rawScale = Number(scale);
    const sc = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 1;
    const rawX = Number(x);
    const rawY = Number(y);
    const xv = Number.isFinite(rawX) ? rawX : 0;
    const yv = Number.isFinite(rawY) ? rawY : 0;
    const px = 2 * sc;
    const u = {
      id: 'icon', side: lk >= 6 ? 'e' : 'p', hp: 1, look: lk, job: null,
      dir: 1, angle: 45, boss: false
    };
    const baseAlpha = (typeof ctx.globalAlpha === 'number' && ctx.globalAlpha >= 0 && ctx.globalAlpha <= 1) ? ctx.globalAlpha : 1;
    const custom = getCustomPixel(name);
    ctx.save();
    try {
      ctx.imageSmoothingEnabled = false;
      drawShadow(ctx, xv, yv, px, baseAlpha);
      if (custom) {
        drawCustomBody(ctx, custom, xv, yv, px, 1, baseAlpha, 0, 0, 0);
      } else {
        const res = buildCharacter(lk, u, 0.35, { scale: sc, active: false, hit: 0, recoil: 0, walk: false }, true);
        blitGrid(ctx, res.grid, xv, yv - 2 * px, px, 1, 0, baseAlpha);
      }
    } finally {
      ctx.restore();
    }
  }

  W.Sprites = { draw: draw, icon: icon, visualHeight: visualHeight };
})();
