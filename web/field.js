(function () {
  'use strict';
  const W = globalThis.WG ||= {};

  const WIDTH = 1200;
  const HEIGHT = 540;
  const BEDROCK_Y = 512;
  const CACHE_M = 10;
  const FLIGHT = 0.65;
  const TAU = Math.PI * 2;
  const FONT = '"Microsoft YaHei UI","Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function num(v, fb) { const n = Number(v); return isFinite(n) ? n : fb; }
  function smooth01(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function easeOutCubic(t) { t = clamp(t, 0, 1); const u = 1 - t; return 1 - u * u * u; }
  function easeOutQuad(t) { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); }
  function wrap(v, min, max) { const r = max - min; return ((v - min) % r + r) % r + min; }

  function hashInt(n) {
    let x = n | 0;
    x ^= x >>> 16; x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15; x = Math.imul(x, 0x846ca68b);
    x ^= x >>> 16;
    return x >>> 0;
  }
  function rnd(i, seed) {
    const h = Math.imul((i | 0) + 0x9e3779b9, 0x85ebca6b) ^ Math.imul((seed | 0) + 0x7f4a7c15, 0xc2b2ae35);
    return hashInt(h) / 4294967296;
  }
  function noise1(x, seed) {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    return lerp(rnd(i, seed), rnd(i + 1, seed), u);
  }
  function fbm1(x, seed) {
    return noise1(x, seed) * 0.62 + noise1(x * 2.13, seed + 17) * 0.26 + noise1(x * 4.31, seed + 41) * 0.12;
  }

  function hexRgb(hex) {
    if (typeof hex !== 'string') return null;
    let s = hex.trim();
    if (s.charAt(0) !== '#') return null;
    if (s.length === 4) s = '#' + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2) + s.charAt(3) + s.charAt(3);
    if (s.length !== 7) return null;
    const n = parseInt(s.slice(1), 16);
    if (!isFinite(n)) return null;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(hex, a) {
    const c = hexRgb(hex);
    return c ? 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + clamp(a, 0, 1).toFixed(3) + ')' : hex;
  }
  function safeColor(c, fb) {
    if (typeof c !== 'string') return fb;
    const s = c.trim();
    if (!s) return fb;
    if (s.charAt(0) === '#') return hexRgb(s) ? s : fb;
    if (/^rgba?\(\s*[\d.,%\s]+\)$/i.test(s)) return s;
    if (/^hsla?\(\s*[\d.,%\sdeg]+\)$/i.test(s)) return s;
    if (/^[a-z]+$/i.test(s)) return s;
    return fb;
  }
  function cssLuma(c) {
    if (typeof c !== 'string') return 1;
    const s = c.trim();
    let r = -1, g = -1, b = -1;
    const rgb = hexRgb(s);
    if (rgb) { r = rgb[0]; g = rgb[1]; b = rgb[2]; }
    else {
      const m = s.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
      if (m) { r = Number(m[1]); g = Number(m[2]); b = Number(m[3]); }
    }
    if (r < 0) return 1;
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }
  function fillEllipse(ctx, x, y, rx, ry, color) {
    if (rx <= 0 || ry <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(Math.max(rx, 0.01), Math.max(ry, 0.01));
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TAU);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }
  function fillPoly(ctx, pts, color) {
    if (!pts || pts.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  function setFont(ctx, size, bold) {
    ctx.font = (bold ? '700 ' : '500 ') + size + 'px ' + FONT;
  }
  function textWidth(ctx, text, size, bold) {
    const s = String(text == null ? '' : text);
    if (!s) return 0;
    let w = 0;
    setFont(ctx, size, bold);
    if (typeof ctx.measureText === 'function') {
      const m = ctx.measureText(s);
      if (m && typeof m.width === 'number' && isFinite(m.width)) w = m.width;
    }
    if (!w) {
      for (let i = 0; i < s.length; i++) w += s.charCodeAt(i) > 255 ? size : size * 0.58;
    }
    return Math.ceil(w * 10) / 10;
  }
  function drawOutlinedText(ctx, text, x, y, size, bold, fill, stroke, strokeW, align) {
    const s = String(text == null ? '' : text);
    setFont(ctx, size, bold);
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    if (stroke) {
      ctx.lineWidth = strokeW || 3;
      ctx.strokeStyle = stroke;
      ctx.strokeText(s, x, y);
    }
    ctx.fillStyle = fill;
    ctx.fillText(s, x, y);
  }

  /* 三套主题固定色板：0 海岛白昼 / 1 气球晚霞 / 2 极光夜宫 */
  const PAL = [
    {
      edge: '#3c98c2',
      skyFallback: [[0, '#127fbf'], [0.45, '#67c5e6'], [0.8, '#ffe4ac'], [1, '#f7d092']],
      baseGrad: [[0, '#94827a'], [0.38, '#766972'], [0.72, '#585062'], [1, '#223349']],
      layers: [
        ['#dca86b', '#d19b60', '#d7a267'],
        ['#c77959', '#bb6f56', '#cd805d'],
        ['#ad6f4d', '#a16549', '#b37652'],
        ['#875342', '#7c4a40', '#8f5b47'],
        ['#8f7d72', '#857269', '#9a887c'],
        ['#6d6069', '#665a66', '#75686f']
      ],
      seamHi: 'rgba(255,238,200,0.26)', seamLo: 'rgba(35,28,50,0.22)',
      slopeShade: 'rgba(18,38,68,0.17)', slopeLight: 'rgba(255,244,200,0.10)',
      grassSets: {
        light: ['#f3ffb5', '#dcf576', '#9be25d', '#63bf56'],
        normal: ['#dcf576', '#9be25d', '#5dbb52', '#2f8348'],
        shade: ['#9be25d', '#5dbb52', '#2f8348', '#1f5e40']
      },
      rock: ['#aa998c', '#80716d', '#5a515c'], rockOutline: '#382f42', rockHi: '#cdbba5',
      brick: ['#dc9e70', '#f4c995', '#8d594a'], brickOutline: '#4a3036',
      crystal: ['#a6ffff', '#3fdcf0', '#167e9f', '#e9ffff'], crystalGlow: '#48e4f2', crystalOutline: '#0f2c43',
      bed1: '#1c3445', bed2: '#0a1624', bedHi: '#45677a', bedSeam: '#050e17',
      wood: ['#a36639', '#6f422a', '#d59f63'], woodDark: '#3c241c', accent: '#1c96a2', accentHi: '#7ff0e4', nail: '#f0d18a',
      flower: ['#ff5a4e', '#ffd04a', '#fff4e0', '#ff7d9b'], flowerOutline: '#163b3a', flowerCenter: '#ffd34e',
      stem: '#2f7c44', leaf: '#58ad55',
      dust: ['#e6cda7', '#bb9974', '#816a56'], debris: ['#4f4657', '#7c4a40', '#8f7b70', '#3c3546'], spark: '#ffd36b',
      cloud: 'rgba(255,248,232,0.34)', gull: '#fffdf3'
    },
    {
      edge: '#5b3a72',
      skyFallback: [[0, '#2a235f'], [0.34, '#733b76'], [0.6, '#d76070'], [0.82, '#ffb45f'], [1, '#ffe2a1']],
      baseGrad: [[0, '#7d5f70'], [0.38, '#66465c'], [0.72, '#49314c'], [1, '#231833']],
      layers: [
        ['#b76855', '#ab5c4f', '#c1725a'],
        ['#d0845b', '#c67a58', '#d98f60'],
        ['#9b5547', '#914c45', '#a55e4c'],
        ['#703c43', '#66363f', '#7a4448'],
        ['#80616a', '#775964', '#896a71'],
        ['#5e4759', '#574153', '#664d5f']
      ],
      seamHi: 'rgba(255,224,180,0.24)', seamLo: 'rgba(42,22,48,0.24)',
      slopeShade: 'rgba(50,22,62,0.18)', slopeLight: 'rgba(255,226,160,0.11)',
      grassSets: {
        light: ['#fff3a6', '#ffd66b', '#eba64e', '#c47a43'],
        normal: ['#ffd66b', '#eba64e', '#c47a43', '#934c40'],
        shade: ['#eba64e', '#c47a43', '#934c40', '#6e3640']
      },
      rock: ['#b58d8d', '#846573', '#5d465a'], rockOutline: '#2e2037', rockHi: '#d8b0a8',
      brick: ['#c86753', '#f1a674', '#7e3b42'], brickOutline: '#3c1e2e',
      crystal: ['#ffe38f', '#ffa63d', '#d95859', '#fff5c4'], crystalGlow: '#ffac4a', crystalOutline: '#3d1b32',
      bed1: '#2a1f3a', bed2: '#120d22', bedHi: '#5a4262', bedSeam: '#0a0616',
      wood: ['#8c5140', '#5d3335', '#cf8c62'], woodDark: '#311b26', accent: '#ffbf39', accentHi: '#ffe6a3', nail: '#ffe3a6',
      flower: ['#ffb347', '#ff6f61', '#f6d365', '#c47ae8'], flowerOutline: '#351b35', flowerCenter: '#ffe27a',
      stem: '#8f6a3a', leaf: '#b18c4a',
      dust: ['#d8ab93', '#a9766f', '#664858'], debris: ['#49313e', '#7e3b42', '#80616a', '#35232f'], spark: '#ffbb55',
      cloud: 'rgba(255,196,160,0.24)', gull: '#ffe3c4'
    },
    {
      edge: '#07142e',
      skyFallback: [[0, '#03071c'], [0.4, '#0a1a44'], [0.76, '#143c5d'], [1, '#1f5b6b']],
      baseGrad: [[0, '#56639c'], [0.38, '#3d4881'], [0.72, '#293263'], [1, '#101532']],
      layers: [
        ['#4a5c90', '#425387', '#506498'],
        ['#40588d', '#385080', '#476095'],
        ['#364677', '#2f3f6e', '#3c4d7e'],
        ['#27305a', '#212952', '#2c3661'],
        ['#4a5589', '#434d80', '#525e93'],
        ['#343c6e', '#2e3666', '#3a4275']
      ],
      seamHi: 'rgba(190,240,255,0.20)', seamLo: 'rgba(7,10,34,0.30)',
      slopeShade: 'rgba(7,12,40,0.22)', slopeLight: 'rgba(170,240,255,0.11)',
      grassSets: {
        light: ['#eafffb', '#b9fff0', '#61d9d0', '#328da0'],
        normal: ['#b9fff0', '#61d9d0', '#328da0', '#235e7f'],
        shade: ['#61d9d0', '#328da0', '#235e7f', '#183f63']
      },
      rock: ['#8998cd', '#5c6798', '#373e6d'], rockOutline: '#0e1434', rockHi: '#b2c0ec',
      brick: ['#817cab', '#c9c5e6', '#514c7c'], brickOutline: '#1d2248',
      crystal: ['#b9fff4', '#54e0e6', '#4560c9', '#ffffff'], crystalGlow: '#79e9ff', crystalOutline: '#080e2e',
      bed1: '#121737', bed2: '#070a1f', bedHi: '#354380', bedSeam: '#030512',
      wood: ['#485585', '#2a3460', '#94a5dc'], woodDark: '#121a3c', accent: '#6fead4', accentHi: '#d9fff9', nail: '#d9c27f',
      flower: ['#aefcf0', '#d7b4ff', '#ffffff', '#67c9ff'], flowerOutline: '#0b1c42', flowerCenter: '#ffe680',
      stem: '#2f7f8d', leaf: '#3b8fa0',
      dust: ['#8ea7cf', '#6379a8', '#394775'], debris: ['#1c234b', '#3d4881', '#56639c', '#131936'], spark: '#9fefff',
      cloud: 'rgba(150,190,255,0.16)', gull: '#d7e8ff'
    }
  ];

  function createCanvas(w, h) {
    try {
      if (typeof document !== 'undefined' && document && typeof document.createElement === 'function') {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
      }
    } catch (e) { /* 无离屏画布环境时退回直接绘制 */ }
    return null;
  }

  /* ---------- 背景图缓存、程序化备用天空与空中缓慢动效 ---------- */
  const skyStates = [null, null, null];
  const fallbackSkies = [null, null, null];

  function skyState(style) {
    if (skyStates[style]) return skyStates[style];
    const st = { img: null, ready: false, failed: false };
    try {
      if (typeof Image === 'function') {
        const im = new Image();
        im.src = 'art/sky' + style + '.webp';
        st.img = im;
        if (im.complete && im.naturalWidth > 0) st.ready = true;
      } else {
        st.failed = true;
      }
    } catch (e) { st.failed = true; }
    skyStates[style] = st;
    return st;
  }

  function cloudBlocks(c, cx, cy, w, color, alpha) {
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = color;
    const x = Math.round(cx - w * 0.5), y = Math.round(cy);
    c.fillRect(x + w * 0.06, y + w * 0.10, w * 0.88, Math.max(4, w * 0.085));
    c.fillRect(x + w * 0.20, y + w * 0.045, w * 0.58, Math.max(4, w * 0.075));
    c.fillRect(x + w * 0.34, y, w * 0.30, Math.max(3, w * 0.060));
    c.fillRect(x + w * 0.52, y + w * 0.03, w * 0.22, Math.max(3, w * 0.050));
    c.restore();
  }

  function drawFallbackSkyCanvas(style, pal) {
    const cv = createCanvas(WIDTH, HEIGHT);
    if (!cv) return null;
    const c = cv.getContext('2d');
    if (!c) return null;
    const g = c.createLinearGradient(0, 0, 0, HEIGHT);
    for (let i = 0; i < pal.skyFallback.length; i++) g.addColorStop(pal.skyFallback[i][0], pal.skyFallback[i][1]);
    c.fillStyle = g;
    c.fillRect(0, 0, WIDTH, HEIGHT);

    if (style === 0) {
      const sg = c.createRadialGradient(978, 88, 6, 978, 88, 130);
      sg.addColorStop(0, 'rgba(255,252,214,0.95)');
      sg.addColorStop(0.28, 'rgba(255,244,180,0.50)');
      sg.addColorStop(1, 'rgba(255,240,170,0)');
      c.fillStyle = sg; c.fillRect(800, 0, 400, 260);
      fillEllipse(c, 978, 88, 31, 31, '#fff7cf');
      fillEllipse(c, 970, 81, 22, 22, '#fffbe6');
      cloudBlocks(c, 230, 118, 160, '#fff8e8', 0.58);
      cloudBlocks(c, 690, 78, 118, '#fff8e8', 0.48);
      cloudBlocks(c, 1040, 182, 142, '#fff4dc', 0.42);
      c.fillStyle = '#3aa9c8'; c.fillRect(0, 302, WIDTH, HEIGHT - 302);
      c.fillStyle = '#58bfd6'; c.fillRect(0, 302, WIDTH, 10);
      for (let i = 0; i < 16; i++) {
        const gx = rnd(i, 811) * WIDTH, gy = 316 + rnd(i, 812) * 64;
        c.fillStyle = i % 2 ? 'rgba(230,255,250,0.55)' : 'rgba(22,120,158,0.35)';
        c.fillRect(Math.round(gx), Math.round(gy), 14 + Math.floor(rnd(i, 813) * 30), 2);
      }
      fillPoly(c, [[0, 310], [70, 286], [150, 270], [232, 292], [310, 304], [310, 340], [0, 340]], '#247f9c');
      fillPoly(c, [[78, 286], [150, 270], [196, 280], [136, 284], [102, 296]], '#3996ad');
      fillPoly(c, [[900, 312], [978, 282], [1042, 262], [1118, 288], [1200, 300], [1200, 344], [900, 344]], '#226f8f');
      fillPoly(c, [[1002, 276], [1042, 262], [1088, 276], [1044, 282]], '#3b92a8');
      c.fillStyle = 'rgba(255,244,205,0.32)'; c.fillRect(0, 330, WIDTH, 42);
    } else if (style === 1) {
      const sg = c.createRadialGradient(316, 294, 10, 316, 294, 190);
      sg.addColorStop(0, 'rgba(255,238,168,0.95)');
      sg.addColorStop(0.30, 'rgba(255,186,96,0.50)');
      sg.addColorStop(1, 'rgba(255,150,90,0)');
      c.fillStyle = sg; c.fillRect(80, 80, 500, 440);
      fillEllipse(c, 316, 298, 56, 56, '#ffd27b');
      fillEllipse(c, 306, 288, 38, 38, '#fff0b5');
      cloudBlocks(c, 190, 112, 210, '#6c3d78', 0.55);
      cloudBlocks(c, 570, 84, 170, '#8d4b7c', 0.48);
      cloudBlocks(c, 900, 142, 250, '#ffb184', 0.34);
      cloudBlocks(c, 1090, 214, 190, '#ffd09b', 0.32);
      cloudBlocks(c, 430, 222, 180, '#b55d7a', 0.35);
      fillPoly(c, [[0, 338], [140, 308], [280, 322], [420, 300], [600, 326], [820, 304], [1010, 326], [1200, 298], [1200, 410], [0, 410]], '#4e2c5c');
      fillPoly(c, [[0, 356], [200, 336], [390, 350], [560, 334], [760, 352], [960, 338], [1200, 350], [1200, 440], [0, 440]], '#382049');
      c.fillStyle = '#382049'; c.fillRect(0, 432, WIDTH, HEIGHT - 432);
      drawTinyBalloon(c, 842, 130, 1.0, '#ffb347', '#7a3558', 0.86);
      drawTinyBalloon(c, 1012, 188, 0.72, '#ff7a62', '#5a2a55', 0.78);
      drawTinyBalloon(c, 692, 98, 0.55, '#f6d365', '#5a2a55', 0.68);
      c.fillStyle = 'rgba(255,205,130,0.18)'; c.fillRect(0, 320, WIDTH, 80);
    } else {
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 4; k++) {
        const y0 = 64 + k * 38;
        const col = k % 2 ? '#6d5de6' : '#35d7c2';
        c.strokeStyle = rgba(col, 0.16 - k * 0.02);
        c.lineWidth = 26 - k * 3;
        c.beginPath();
        c.moveTo(-40, y0 + 70);
        c.bezierCurveTo(240, y0 - 54 + k * 12, 560, y0 + 82 - k * 14, 820, y0 + 12);
        c.bezierCurveTo(1010, y0 - 36, 1130, y0 + 22, 1260, y0 + 46);
        c.stroke();
      }
      c.restore();
      for (let i = 0; i < 78; i++) {
        const sx = Math.floor(rnd(i, 921) * WIDTH), sy = Math.floor(8 + rnd(i, 922) * 300);
        const a = 0.25 + rnd(i, 923) * 0.65;
        c.fillStyle = 'rgba(224,244,255,' + a.toFixed(2) + ')';
        const sz = i % 11 === 0 ? 2 : 1;
        c.fillRect(sx, sy, sz, sz);
        if (i % 17 === 0) { c.fillRect(sx - 2, sy, 5, 1); c.fillRect(sx, sy - 2, 1, 5); }
      }
      const mg = c.createRadialGradient(972, 92, 6, 972, 92, 110);
      mg.addColorStop(0, 'rgba(190,225,255,0.55)');
      mg.addColorStop(0.4, 'rgba(120,175,240,0.20)');
      mg.addColorStop(1, 'rgba(80,120,220,0)');
      c.fillStyle = mg; c.fillRect(850, 0, 250, 220);
      fillEllipse(c, 972, 92, 29, 29, '#d8ebff');
      fillEllipse(c, 964, 86, 20, 20, '#eef7ff');
      fillEllipse(c, 982, 100, 8, 7, 'rgba(150,185,230,0.55)');
      fillEllipse(c, 961, 103, 5, 4, 'rgba(150,185,230,0.45)');
      c.fillStyle = '#09142f';
      c.fillRect(80, 326, 1040, 220);
      fillPoly(c, [[90, 330], [90, 292], [108, 270], [126, 292], [126, 330]], '#0c1a3b');
      fillPoly(c, [[150, 330], [150, 280], [176, 246], [202, 280], [202, 330]], '#0a1735');
      fillPoly(c, [[230, 330], [230, 300], [248, 286], [266, 300], [266, 330]], '#0d1c40');
      fillPoly(c, [[930, 330], [930, 284], [956, 252], [982, 284], [982, 330]], '#0b193a');
      fillPoly(c, [[1002, 330], [1002, 300], [1024, 276], [1046, 300], [1046, 330]], '#0e1e42');
      for (let i = 0; i < 9; i++) {
        c.fillStyle = 'rgba(111,234,212,0.55)';
        c.fillRect(110 + i * 118, 304 + (i % 3) * 5, 3, 7);
      }
      cloudBlocks(c, 250, 318, 240, '#9ebcff', 0.10);
      cloudBlocks(c, 860, 330, 320, '#86a8f0', 0.10);
    }
    return cv;
  }

  function drawTinyBalloon(c, x, y, s, col, dark, alpha) {
    c.save();
    c.globalAlpha = alpha;
    fillEllipse(c, x, y, 10 * s, 12 * s, dark);
    fillEllipse(c, x, y - 1 * s, 8 * s, 9.5 * s, col);
    fillPoly(c, [[x - 3 * s, y + 11 * s], [x + 3 * s, y + 11 * s], [x + 2 * s, y + 16 * s], [x - 2 * s, y + 16 * s]], '#4a2a44');
    c.fillStyle = 'rgba(255,255,255,0.30)';
    c.fillRect(Math.round(x - 4 * s), Math.round(y - 7 * s), Math.max(1, Math.round(3 * s)), Math.max(1, Math.round(5 * s)));
    c.restore();
  }

  function fallbackSky(style, pal) {
    if (!fallbackSkies[style]) {
      try {
        fallbackSkies[style] = drawFallbackSkyCanvas(style, pal) || false;
      } catch (e) {
        fallbackSkies[style] = false;
      }
    }
    return fallbackSkies[style] || null;
  }

  function drawGull(c, x, y, scale, flapPhase, color) {
    c.save();
    c.translate(Math.round(x), Math.round(y));
    c.scale(scale, scale);
    const f = Math.sin(flapPhase) * 3.0;
    c.lineCap = 'butt';
    c.lineJoin = 'miter';
    c.strokeStyle = 'rgba(14,42,66,0.42)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-10, 1 - f); c.lineTo(-4, -2 - f * 0.25); c.lineTo(0, 1.5); c.lineTo(4, -2 - f * 0.25); c.lineTo(10, 1 - f);
    c.stroke();
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-10, 1 - f); c.lineTo(-4, -2 - f * 0.25); c.lineTo(0, 1.5); c.lineTo(4, -2 - f * 0.25); c.lineTo(10, 1 - f);
    c.stroke();
    c.fillStyle = '#e9eef2';
    c.fillRect(-1, 0, 3, 3);
    c.fillStyle = 'rgba(20,48,72,0.60)';
    c.fillRect(1, -1, 2, 1);
    c.restore();
  }

  function drawAirDecor(ctx, style, pal, t, seed) {
    ctx.save();
    if (style === 0) {
      for (let k = 0; k < 3; k++) {
        const w = 120 + k * 30;
        const cx = wrap(80 + k * 390 + t * (2.2 + k * 0.55), -220, WIDTH + 220);
        const cy = 74 + k * 56 + Math.sin(t * 0.12 + k) * 4;
        cloudBlocks(ctx, cx, cy, w, '#fff8e8', 0.22 - k * 0.03);
      }
      for (let k = 0; k < 3; k++) {
        const sp = k === 1 ? -4.8 : (5.2 + k * 1.4);
        const gx = wrap(160 + k * 390 + t * sp, -90, WIDTH + 90);
        const gy = 112 + k * 62 + Math.sin(t * 0.55 + k * 1.7) * 8;
        drawGull(ctx, gx, gy, 0.78 + k * 0.10, t * (3.2 + k * 0.25) + k * 1.4, pal.gull);
      }
    } else if (style === 1) {
      for (let k = 0; k < 4; k++) {
        const w = 180 + k * 42;
        const cx = wrap(100 + k * 330 + t * (1.7 + k * 0.38), -300, WIDTH + 300);
        const cy = 132 + k * 48 + Math.sin(t * 0.16 + k * 1.1) * 5;
        cloudBlocks(ctx, cx, cy, w, k % 2 ? '#ffd0a2' : '#e6a0ae', 0.15 - k * 0.018);
        cloudBlocks(ctx, cx + w * 0.18, cy + 12, w * 0.62, '#7a4b8a', 0.10);
      }
      for (let k = 0; k < 2; k++) {
        const bx = wrap(260 + k * 520 + t * (3.2 + k * 1.1), -70, WIDTH + 70);
        const by = 128 + k * 58 + Math.sin(t * 0.4 + k * 2.1) * 7;
        const cols = k === 0 ? ['#ffbf58', '#91445f'] : ['#ff7d6a', '#6d3762'];
        drawTinyBalloon(ctx, bx, by, 0.82 - k * 0.2, cols[0], cols[1], 0.72);
      }
    } else {
      const starCols = ['#e6f6ff', '#bfe6ff', '#fff2cc', '#aefcf0'];
      for (let i = 0; i < 44; i++) {
        const sx = Math.round(20 + rnd(i, seed + 611) * (WIDTH - 40));
        const sy = Math.round(8 + rnd(i, seed + 612) * 292);
        const ph = rnd(i, seed + 613) * TAU;
        const sp = 0.5 + rnd(i, seed + 614) * 1.4;
        const tw = 0.5 + 0.5 * Math.sin(t * sp + ph);
        const a = 0.22 + tw * 0.68 * (0.55 + 0.45 * rnd(i, seed + 615));
        const bright = i % 9 === 0;
        ctx.fillStyle = starCols[i % starCols.length];
        ctx.globalAlpha = a;
        const sz = bright ? 2 : 1;
        ctx.fillRect(sx, sy, sz, sz);
        if (bright) {
          ctx.globalAlpha = a * 0.55;
          ctx.fillRect(sx - 2, sy, 6, 1);
          ctx.fillRect(sx, sy - 2, 1, 6);
        }
      }
      ctx.globalAlpha = 1;
      for (let k = 0; k < 2; k++) {
        const cx = wrap(180 + k * 560 + t * (1.5 + k * 0.5), -340, WIDTH + 340);
        const cy = 318 + k * 26 + Math.sin(t * 0.11 + k) * 4;
        cloudBlocks(ctx, cx, cy, 280 + k * 40, '#9cb8ff', 0.10);
      }
    }
    ctx.restore();
  }

  function drawSky(ctx, style, pal, t, seed, over) {
    const st = skyState(style);
    const img = st.img;
    if (img && img.complete && img.naturalWidth > 0) st.ready = true;
    if (st.ready && img && img.naturalWidth > 0) {
      ctx.drawImage(img, -over, -over, WIDTH + over * 2, HEIGHT + over * 2);
    } else {
      const fb = fallbackSky(style, pal);
      if (fb) {
        ctx.drawImage(fb, -over, -over, WIDTH + over * 2, HEIGHT + over * 2);
      } else {
        ctx.fillStyle = pal.skyFallback[pal.skyFallback.length - 1][1];
        ctx.fillRect(-over, -over, WIDTH + over * 2, HEIGHT + over * 2);
        try {
          const g = ctx.createLinearGradient(0, 0, 0, HEIGHT);
          for (let i = 0; i < pal.skyFallback.length; i++) g.addColorStop(pal.skyFallback[i][0], pal.skyFallback[i][1]);
          ctx.fillStyle = g;
          ctx.fillRect(-over, -over, WIDTH + over * 2, HEIGHT + over * 2);
        } catch (e) { /* 无渐变能力时保留底色 */ }
      }
    }
    drawAirDecor(ctx, style, pal, t, seed);
  }

  /* ---------- 地形缓存（内容签名变化才重建，炮击/读档自动刷新） ---------- */
  const terrainCache = { key: '', meta: null };

  function groundYFromH(h, x) {
    if (!h || !h.length) return 430;
    const n = h.length;
    let xi = 0;
    if (n > 1) xi = Math.round(clamp(x, 0, WIDTH - 1) * (n - 1) / (WIDTH - 1));
    else xi = 0;
    let v = h[xi];
    if (v && typeof v === 'object') {
      if (typeof v.y === 'number') v = v.y;
      else if (typeof v.top === 'number') v = v.top;
      else if (typeof v.height === 'number') v = HEIGHT - v.height;
      else v = 430;
    }
    if (typeof v !== 'number' || !isFinite(v)) return 430;
    return clamp(v, 22, HEIGHT - 2);
  }

  function terrainSignature(h) {
    let hash = 2166136261 >>> 0;
    for (let x = 0; x < WIDTH; x++) {
      const v = Math.round(groundYFromH(h, x) * 16) | 0;
      hash ^= v & 255; hash = Math.imul(hash, 16777619);
      hash ^= (v >>> 8) & 255; hash = Math.imul(hash, 16777619);
      hash ^= (v >>> 16) & 255; hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function decorSeed(r, b, style) {
    let s = NaN;
    if (r && r.node && typeof r.node === 'object') {
      if (isFinite(Number(r.node.seed))) s = Number(r.node.seed);
      else if (typeof r.node.id === 'string' && r.node.id) {
        let hsh = 5381;
        for (let i = 0; i < r.node.id.length; i++) hsh = (Math.imul(hsh, 33) + r.node.id.charCodeAt(i)) | 0;
        s = Math.abs(hsh);
      }
    }
    if (!isFinite(s) && b && isFinite(Number(b.seed))) s = Number(b.seed);
    if (!isFinite(s)) s = style * 131 + 17;
    return ((Math.floor(Math.abs(s)) % 1000003) + style * 7919 + 31) | 0;
  }

  function alignAwayFromSigns(x, signs, gap) {
    let px = x;
    for (let i = 0; i < signs.length; i++) {
      if (Math.abs(px - signs[i]) < gap) {
        px = px < signs[i] ? signs[i] - gap : signs[i] + gap;
      }
    }
    return clamp(px, 24, WIDTH - 24);
  }

  function signPositions(style) {
    return [
      [124, 140, 120][style] || 124,
      [1082, 1064, 1086][style] || 1082
    ];
  }

  function terrainClipPath(c, gy) {
    c.beginPath();
    c.moveTo(0, HEIGHT);
    c.lineTo(0, gy[0]);
    for (let x = 1; x < WIDTH; x++) c.lineTo(x, gy[x]);
    c.lineTo(WIDTH, gy[WIDTH - 1]);
    c.lineTo(WIDTH, HEIGHT);
    c.closePath();
  }

  function drawPixelRock(c, cx, cy, rx, ry, pal, seed, clipLike) {
    const pts = [];
    const n = 7;
    const rot = rnd(seed, 17) * TAU;
    for (let k = 0; k < n; k++) {
      const a = rot + k / n * TAU;
      const rr = 0.82 + rnd(k, seed + 5) * 0.26;
      pts.push([cx + Math.cos(a) * rx * rr, cy + Math.sin(a) * ry * (0.82 + rnd(k, seed + 9) * 0.30)]);
    }
    const outer = [];
    for (let k = 0; k < pts.length; k++) {
      outer.push([cx + (pts[k][0] - cx) * 1.14, cy + (pts[k][1] - cy) * 1.14 + 1]);
    }
    fillPoly(c, outer, pal.rockOutline);
    fillPoly(c, pts, pal.rock[1]);
    const hi = [
      [cx - rx * 0.66, cy - ry * 0.12],
      [cx - rx * 0.20, cy - ry * 0.66],
      [cx + rx * 0.30, cy - ry * 0.46],
      [cx - rx * 0.02, cy - ry * 0.08],
      [cx - rx * 0.44, cy + ry * 0.14]
    ];
    fillPoly(c, hi, pal.rock[0]);
    fillPoly(c, [[cx - rx * 0.30, cy - ry * 0.36], [cx - rx * 0.04, cy - ry * 0.54], [cx + rx * 0.08, cy - ry * 0.34], [cx - rx * 0.14, cy - ry * 0.22]], pal.rockHi);
    fillPoly(c, [[cx + rx * 0.16, cy + ry * 0.12], [cx + rx * 0.72, cy + ry * 0.04], [cx + rx * 0.42, cy + ry * 0.64], [cx + rx * 0.04, cy + ry * 0.54]], pal.rock[2]);
    c.fillStyle = pal.rockOutline;
    c.fillRect(Math.round(cx + rx * 0.08), Math.round(cy + ry * 0.10), Math.round(rx * 0.42), 1);
    if (!clipLike) {
      c.fillStyle = pal.rockOutline;
      c.fillRect(Math.round(cx - rx * 0.72), Math.round(cy + ry * 0.76), Math.round(rx * 1.46), 2);
    }
  }

  function drawBrick(c, x, y, w, h, ang, pal, seed) {
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    c.fillStyle = pal.brickOutline;
    c.fillRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2);
    c.fillStyle = pal.brick[0];
    c.fillRect(-w / 2, -h / 2, w, h);
    c.fillStyle = pal.brick[1];
    c.fillRect(-w / 2, -h / 2, w, 1.5);
    c.fillStyle = pal.brick[2];
    c.fillRect(-w / 2, h / 2 - 1, w, 1);
    if (rnd(1, seed) > 0.45) {
      c.fillStyle = pal.brickOutline;
      c.fillRect(Math.round(w * 0.12), -h / 2, 1, Math.round(h * 0.55));
    }
    c.restore();
  }

  function expandPoly(pts, scale, center, cy) {
    const cx = center[0], yy0 = center[1];
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      out.push([cx + (pts[i][0] - cx) * scale, yy0 + (pts[i][1] - yy0) * scale]);
    }
    return out;
  }

  function drawCrystalShard(c, bx, by, w, h, lean, col, outline) {
    const tip = [bx + lean * h, by - h];
    const ml = [bx - w * 0.5 + lean * h * 0.45, by - h * 0.55];
    const mr = [bx + w * 0.5 + lean * h * 0.45, by - h * 0.55];
    const bl = [bx - w * 0.5, by];
    const br = [bx + w * 0.5, by];
    const bc = [bx, by];
    const shape = [bl, br, mr, tip, ml];
    fillPoly(c, expandPoly(shape, 1.16, [bx, by - h * 0.45]), outline);
    fillPoly(c, [bc, br, mr, tip], col[2]);
    fillPoly(c, [bl, ml, tip, bc], col[1]);
    fillPoly(c, [bl, ml, tip, [lerp(bl[0], bc[0], 0.60), lerp(bl[1], tip[1], 0.52)]], col[0]);
    c.save();
    c.strokeStyle = rgba(col[3], 0.85);
    c.lineWidth = Math.max(1, w * 0.14);
    c.beginPath();
    c.moveTo(bc[0] + (tip[0] - bc[0]) * 0.30, bc[1] + (tip[1] - bc[1]) * 0.30);
    c.lineTo(tip[0], tip[1]);
    c.stroke();
    c.fillStyle = rgba(col[0], 0.92);
    c.fillRect(Math.round(tip[0] - 3), Math.round(tip[1] + h * 0.18), 2, Math.max(3, Math.round(h * 0.24)));
    c.restore();
  }

  function drawCrystalCluster(c, x, baseY, scale, pal, seed) {
    const col = pal.crystal;
    const glowR = 27 * scale;
    c.save();
    try {
      const gg = c.createRadialGradient(x, baseY - 9 * scale, 1, x, baseY - 9 * scale, glowR);
      gg.addColorStop(0, rgba(pal.crystalGlow, 0.34));
      gg.addColorStop(0.45, rgba(pal.crystalGlow, 0.14));
      gg.addColorStop(1, rgba(pal.crystalGlow, 0));
      c.fillStyle = gg;
      c.fillRect(x - glowR, baseY - 9 * scale - glowR, glowR * 2, glowR * 2);
    } catch (e) { /* 渐变不可用时保留实体晶体 */ }
    c.restore();
    c.save();
    fillEllipse(c, x, baseY + 1, 14 * scale, 4.2 * scale, rgba(pal.crystalOutline, 0.42));
    const shards = [
      { dx: -7.5 * scale, dy: 1, w: 5.0 * scale, h: 15 * scale, lean: -0.34, j: 0 },
      { dx: 6.8 * scale, dy: 2, w: 4.4 * scale, h: 12.5 * scale, lean: 0.38, j: 1 },
      { dx: 0.0 * scale, dy: 0, w: 6.8 * scale, h: 24 * scale, lean: 0.04, j: 2 },
      { dx: -3.2 * scale, dy: 2, w: 4.2 * scale, h: 17.5 * scale, lean: -0.13, j: 3 },
      { dx: 3.6 * scale, dy: 2, w: 3.9 * scale, h: 14.5 * scale, lean: 0.20, j: 4 }
    ];
    for (let i = 0; i < shards.length; i++) {
      const s = shards[i];
      drawCrystalShard(c, x + s.dx, baseY + s.dy, s.w, s.h, s.lean, col, pal.crystalOutline);
    }
    c.fillStyle = rgba(col[3], 0.9);
    const spx = Math.round(x - 1 * scale), spy = Math.round(baseY - 25 * scale);
    c.fillRect(spx - 3, spy, 7, 1);
    c.fillRect(spx, spy - 3, 1, 7);
    c.fillStyle = rgba(col[0], 0.85);
    c.fillRect(spx - 1, spy - 1, 2, 2);
    c.restore();
  }

  function drawSignpost(c, x, baseY, pal, style, small, variantSeed) {
    const dir = small ? -1 : 1;
    const postH = small ? 25 : 43;
    const px = Math.round(x) - 2;
    c.save();
    fillEllipse(c, x + 4, baseY + 2, small ? 11 : 17, small ? 2.5 : 3.5, 'rgba(8,18,30,0.28)');
    c.fillStyle = pal.woodDark;
    c.fillRect(px - 1, baseY - postH - 1, 7, postH + 2);
    c.fillStyle = pal.wood[1];
    c.fillRect(px, baseY - postH, 5, postH);
    c.fillStyle = pal.wood[0];
    c.fillRect(px, baseY - postH, 2, postH);
    c.fillStyle = pal.wood[2];
    c.fillRect(px + 2, baseY - postH, 1, postH);
    c.fillStyle = pal.woodDark;
    for (let k = 0; k < (small ? 2 : 4); k++) {
      c.fillRect(px + 1 + ((k + variantSeed) % 2), baseY - 8 - k * 10, 2, 1);
    }
    if (!small) {
      const topY = baseY - postH + 3;
      c.fillStyle = pal.woodDark;
      c.beginPath();
      c.moveTo(x - 21, topY - 2);
      c.lineTo(x + 10, topY - 2);
      c.lineTo(x + 22, topY + 6);
      c.lineTo(x + 10, topY + 14);
      c.lineTo(x - 21, topY + 14);
      c.closePath();
      c.fill();
      c.fillStyle = pal.wood[0];
      c.beginPath();
      c.moveTo(x - 19, topY);
      c.lineTo(x + 9, topY);
      c.lineTo(x + 18, topY + 6);
      c.lineTo(x + 9, topY + 12);
      c.lineTo(x - 19, topY + 12);
      c.closePath();
      c.fill();
      c.fillStyle = pal.wood[2];
      c.fillRect(x - 17, topY + 1, 24, 2);
      c.fillStyle = pal.wood[1];
      c.fillRect(x - 13, topY + 6, 16, 2);
      c.fillRect(x - 6, topY + 9, 11, 1);
      c.fillStyle = pal.accent;
      c.fillRect(x + 5, topY + 4, 6, 4);
      c.fillStyle = pal.accentHi;
      c.fillRect(x + 7, topY + 5, 2, 2);
      c.fillStyle = pal.nail;
      c.fillRect(x - 2, topY + 4, 2, 2);
      c.fillRect(x - 2, topY + 9, 2, 2);

      const y2 = baseY - postH + 22;
      c.fillStyle = pal.woodDark;
      c.beginPath();
      c.moveTo(x + 13, y2 - 2);
      c.lineTo(x - 10, y2 - 2);
      c.lineTo(x - 19, y2 + 5);
      c.lineTo(x - 10, y2 + 12);
      c.lineTo(x + 13, y2 + 12);
      c.closePath();
      c.fill();
      c.fillStyle = pal.wood[1];
      c.beginPath();
      c.moveTo(x + 11, y2);
      c.lineTo(x - 9, y2);
      c.lineTo(x - 16, y2 + 5);
      c.lineTo(x - 9, y2 + 10);
      c.lineTo(x + 11, y2 + 10);
      c.closePath();
      c.fill();
      c.fillStyle = pal.wood[2];
      c.fillRect(x - 8, y2 + 2, 17, 1.5);
      c.fillStyle = pal.wood[0];
      c.fillRect(x - 6, y2 + 6, 11, 1.5);
      c.fillStyle = pal.nail;
      c.fillRect(x - 2, y2 + 4, 2, 2);
    } else {
      const ty = baseY - postH + 3;
      c.fillStyle = pal.woodDark;
      c.beginPath();
      c.moveTo(x - 9, ty - 2);
      c.lineTo(x + 11, ty - 2);
      c.lineTo(x + 11, ty + 9);
      c.lineTo(x - 13, ty + 9);
      c.lineTo(x - 20, ty + 4);
      c.closePath();
      c.fill();
      c.fillStyle = pal.wood[0];
      c.beginPath();
      c.moveTo(x - 8, ty);
      c.lineTo(x + 9, ty);
      c.lineTo(x + 9, ty + 7);
      c.lineTo(x - 11, ty + 7);
      c.lineTo(x - 16, ty + 3.5);
      c.closePath();
      c.fill();
      c.fillStyle = pal.wood[2];
      c.fillRect(x - 10, ty + 1, 18, 1.5);
      c.fillStyle = pal.wood[1];
      c.fillRect(x - 4, ty + 4, 10, 2);
    }
    c.fillStyle = pal.woodDark;
    c.fillRect(px - 2, baseY - postH - 4, 9, 4);
    c.fillStyle = pal.wood[2];
    c.fillRect(px - 1, baseY - postH - 4, 7, 1.5);
    if (style === 0) {
      c.fillStyle = pal.woodDark;
      c.fillRect(px + 5, baseY - postH + 16, 2, 8);
      c.fillStyle = pal.accent;
      c.beginPath();
      c.moveTo(px + 7, baseY - postH + 16);
      c.lineTo(px + 20, baseY - postH + 19);
      c.lineTo(px + 7, baseY - postH + 23);
      c.closePath();
      c.fill();
      c.fillStyle = pal.accentHi;
      c.fillRect(px + 8, baseY - postH + 18, 6, 1.5);
    } else if (style === 1) {
      c.fillStyle = '#4a2a1e';
      c.fillRect(Math.round(x) - 4, baseY - postH - 10, 8, 7);
      c.fillStyle = '#ffbf39';
      c.fillRect(Math.round(x) - 3, baseY - postH - 10, 6, 5);
      c.fillStyle = '#fff0b8';
      c.fillRect(Math.round(x) - 2, baseY - postH - 9, 2, 2);
      c.fillStyle = pal.accent;
      c.fillRect(px + 5, baseY - postH + 17, 7, 3);
      c.fillRect(px + 5, baseY - postH + 20, 4, 3);
    } else {
      const cx0 = Math.round(x), cy0 = Math.round(baseY - postH - 7);
      c.fillStyle = pal.crystalOutline;
      c.beginPath(); c.moveTo(cx0, cy0 - 6); c.lineTo(cx0 + 6, cy0); c.lineTo(cx0, cy0 + 7); c.lineTo(cx0 - 6, cy0); c.closePath(); c.fill();
      c.fillStyle = pal.accent; c.beginPath(); c.moveTo(cx0, cy0 - 4); c.lineTo(cx0 + 4, cy0); c.lineTo(cx0, cy0 + 5); c.lineTo(cx0 - 4, cy0); c.closePath(); c.fill();
      c.fillStyle = pal.accentHi; c.fillRect(cx0 - 1, cy0 - 3, 2, 3);
      c.fillStyle = pal.accent;
      c.fillRect(px - 1, baseY - postH + 18, 7, 2);
      c.fillRect(px - 1, baseY - postH + 28, 7, 1);
    }
    c.restore();
  }

  function drawGrassTuft(c, x, baseY, pal, seed) {
    const blades = 1 + Math.floor(rnd(seed, 5) * 3);
    for (let b = 0; b < blades; b++) {
      const bx = Math.round(x) + b * 2 - 1;
      const bh = 2 + Math.floor(rnd(seed * 7 + b, 11) * 4);
      const gs = pal.grassSets;
      c.fillStyle = b === 0 ? gs.light[1] : (b === 1 ? gs.normal[1] : gs.shade[1]);
      c.fillRect(bx, baseY - bh, 1, bh + 1);
      if (b === 0) {
        c.fillStyle = gs.shade[2];
        c.fillRect(bx + 1, baseY - 2, 1, 2);
        c.fillStyle = gs.light[0];
        c.fillRect(bx, baseY - bh, 1, 1);
      }
    }
  }

  function buildFlowerList(gy, pal, seed, style, signs) {
    const arr = [];
    const clusters = 9;
    for (let k = 0; k < clusters; k++) {
      let fx = ((k + 0.5 + (rnd(k, seed + 901) - 0.5) * 0.42) / clusters) * WIDTH;
      fx = alignAwayFromSigns(fx, signs, 30);
      const count = 1 + Math.floor(rnd(k, seed + 902) * 3);
      for (let j = 0; j < count; j++) {
        let x = Math.round(fx + (j === 0 ? 0 : (rnd(k * 13 + j, seed + 903) - 0.5) * 24));
        x = clamp(x, 18, WIDTH - 18);
        const xi = clamp(x, 0, WIDTH - 1);
        arr.push({
          x: x,
          y: gy[xi],
          h: 5 + Math.floor(rnd(k * 17 + j, seed + 904) * 7),
          size: rnd(k * 19 + j, seed + 905) > 0.58 ? 2 : 1,
          color: Math.floor(rnd(k * 23 + j, seed + 906) * 4),
          phase: rnd(k * 29 + j, seed + 907) * TAU,
          sway: 0.65 + rnd(k * 31 + j, seed + 908) * 0.8,
          lean: (rnd(k * 37 + j, seed + 909) - 0.5) * 1.7,
          style: style
        });
      }
    }
    return arr;
  }

  function buildTerrain(style, h, seed) {
    const cv = createCanvas(WIDTH + CACHE_M * 2, HEIGHT + CACHE_M * 2);
    if (!cv) return null;
    const c = cv.getContext('2d');
    if (!c) return null;
    const pal = PAL[style];
    const gy = new Array(WIDTH);
    for (let x = 0; x < WIDTH; x++) gy[x] = Math.round(groundYFromH(h, x));
    const signs = signPositions(style);

    c.save();
    c.translate(CACHE_M, CACHE_M);

    let baseGrad = null;
    try {
      baseGrad = c.createLinearGradient(0, 190, 0, HEIGHT);
      for (let i = 0; i < pal.baseGrad.length; i++) baseGrad.addColorStop(pal.baseGrad[i][0], pal.baseGrad[i][1]);
    } catch (e) { baseGrad = null; }

    for (let x = 0; x < WIDTH; x++) {
      c.fillStyle = baseGrad || pal.rock[2];
      c.fillRect(x, gy[x], 1, HEIGHT - gy[x]);
    }

    c.save();
    terrainClipPath(c, gy);
    c.clip();

    c.fillStyle = pal.bed1;
    c.fillRect(0, BEDROCK_Y, WIDTH, HEIGHT - BEDROCK_Y);
    const pitch = 56, bandW = 22, slant = 14;
    for (let bx = -70; bx < WIDTH + 90; bx += pitch) {
      c.beginPath();
      c.moveTo(bx, BEDROCK_Y);
      c.lineTo(bx + bandW, BEDROCK_Y);
      c.lineTo(bx + bandW - slant, HEIGHT);
      c.lineTo(bx - slant, HEIGHT);
      c.closePath();
      c.fillStyle = pal.bed2;
      c.fill();
      c.beginPath();
      c.moveTo(bx + bandW - 2, BEDROCK_Y);
      c.lineTo(bx + bandW, BEDROCK_Y);
      c.lineTo(bx + bandW - slant, HEIGHT);
      c.lineTo(bx + bandW - slant - 2, HEIGHT);
      c.closePath();
      c.fillStyle = rgba(pal.bedHi, 0.55);
      c.fill();
      c.beginPath();
      c.moveTo(bx + bandW + 5, BEDROCK_Y);
      c.lineTo(bx + bandW + 8, BEDROCK_Y);
      c.lineTo(bx + bandW + 8 - slant, HEIGHT);
      c.lineTo(bx + bandW + 5 - slant, HEIGHT);
      c.closePath();
      c.fillStyle = rgba(pal.bed1, 0.85);
      c.fill();
    }
    c.fillStyle = pal.bedSeam;
    c.fillRect(0, BEDROCK_Y, WIDTH, 3);
    c.fillStyle = rgba(pal.bedHi, 0.72);
    c.fillRect(0, BEDROCK_Y + 3, WIDTH, 1);
    c.fillStyle = pal.bed2;
    c.fillRect(0, 526, WIDTH, 3);
    c.fillStyle = rgba(pal.bedHi, 0.28);
    c.fillRect(0, 529, WIDTH, 1);
    c.fillStyle = pal.bed2;
    c.fillRect(0, 536, WIDTH, 4);
    for (let j = 0; j < 7; j++) {
      const jx = Math.floor((j + 0.5 + (rnd(j, seed + 41) - 0.5) * 0.35) * WIDTH / 7);
      c.fillStyle = pal.bedSeam;
      c.fillRect(jx, BEDROCK_Y, 2, HEIGHT - BEDROCK_Y);
      c.fillStyle = rgba(pal.bedHi, 0.30);
      c.fillRect(jx + 2, BEDROCK_Y + 5, 1, HEIGHT - BEDROCK_Y - 7);
    }
    c.restore();

    for (let x = 0; x < WIDTH; x++) {
      const y0 = gy[x];
      const n1 = fbm1(x * 0.026, seed + 101);
      const n2 = fbm1(x * 0.041, seed + 211);
      const n3 = fbm1(x * 0.019, seed + 307);
      const lens = [
        3 + n1 * 4,
        4 + n2 * 6,
        4 + n3 * 6,
        4 + fbm1(x * 0.033, seed + 409) * 7,
        5 + fbm1(x * 0.022, seed + 503) * 7,
        6 + fbm1(x * 0.029, seed + 601) * 8
      ];
      const blockId = Math.floor(x / 27);
      let yy = y0 + 3;
      for (let k = 0; k < lens.length; k++) {
        if (yy >= BEDROCK_Y) break;
        let end = yy + lens[k];
        if (end > BEDROCK_Y) end = BEDROCK_Y;
        if (end > HEIGHT) end = HEIGHT;
        if (end > yy) {
          const cols = pal.layers[k];
          const ci = Math.floor(rnd(blockId + k * 13, seed + 701 + k * 37) * cols.length) % cols.length;
          c.fillStyle = cols[ci];
          c.fillRect(x, yy, 1, end - yy);
          if (k > 0) {
            c.fillStyle = pal.seamHi;
            c.fillRect(x, yy, 1, 1);
            c.fillStyle = pal.seamLo;
            c.fillRect(x, end - 1, 1, 1);
          }
        }
        yy = end;
      }
      const slope = (gy[Math.min(WIDTH - 1, x + 1)] - gy[Math.max(0, x - 1)]) * 0.5;
      if (y0 + 3 < BEDROCK_Y) {
        if (slope > 0.65) {
          c.fillStyle = pal.slopeShade;
          c.fillRect(x, y0 + 3, 1, Math.min(44, BEDROCK_Y - y0 - 3));
        } else if (slope < -0.55) {
          c.fillStyle = pal.slopeLight;
          c.fillRect(x, y0 + 3, 1, Math.min(26, BEDROCK_Y - y0 - 3));
        }
      }
      let gs = pal.grassSets.normal;
      if (slope < -0.55) gs = pal.grassSets.light;
      else if (slope > 0.68) gs = pal.grassSets.shade;
      c.fillStyle = gs[0]; c.fillRect(x, y0, 1, 1);
      c.fillStyle = gs[1]; c.fillRect(x, y0 + 1, 1, 1);
      c.fillStyle = gs[2]; c.fillRect(x, y0 + 2, 1, 1);
      c.fillStyle = gs[3]; c.fillRect(x, y0 + 3, 1, 1);
    }

    c.save();
    terrainClipPath(c, gy);
    c.clip();

    /* 大片土色沉积，不做满屏随机噪点 */
    for (let i = 0; i < 8; i++) {
      const fx = (0.06 + i * 0.123 + (rnd(i, seed + 801) - 0.5) * 0.06) * WIDTH;
      const xi = clamp(Math.round(fx), 0, WIDTH - 1);
      const fy = gy[xi] + 20 + rnd(i, seed + 802) * 26;
      const rx = 34 + rnd(i, seed + 803) * 52;
      const ry = 5 + rnd(i, seed + 804) * 5;
      if (fy + ry > BEDROCK_Y - 2) continue;
      const useDark = i % 2 === 0;
      fillEllipse(c, fx, fy, rx, ry, useDark ? rgba(pal.layers[3][0], 0.24) : rgba(pal.layers[0][2], 0.23));
      fillEllipse(c, fx - rx * 0.36, fy - ry * 0.28, rx * 0.48, ry * 0.52, useDark ? rgba(pal.layers[2][0], 0.20) : rgba(pal.layers[1][0], 0.22));
    }

    /* 地表裂纹 */
    for (let i = 0; i < 7; i++) {
      let cx = Math.round((0.07 + i * 0.138 + (rnd(i, seed + 821) - 0.5) * 0.05) * WIDTH);
      let cy = gy[clamp(cx, 0, WIDTH - 1)] + 5;
      const steps = 4 + Math.floor(rnd(i, seed + 822) * 4);
      c.fillStyle = pal.seamLo;
      for (let s = 0; s < steps; s++) {
        const dx = Math.round((rnd(i * 9 + s, seed + 823) - 0.5) * 9);
        const len = 3 + Math.floor(rnd(i * 9 + s, seed + 824) * 4);
        c.fillStyle = pal.rockOutline;
        c.fillRect(cx + dx, cy, 1, len);
        c.fillStyle = rgba(pal.rockHi, 0.35);
        c.fillRect(cx + dx + 1, cy + 1, 1, len - 1);
        cy += len;
        cx += dx;
        if (cy > BEDROCK_Y - 3) break;
      }
    }

    /* 嵌入泥土的岩块 */
    for (let i = 0; i < 14; i++) {
      const cx = clamp(Math.round(((i + 0.5 + (rnd(i, seed + 831) - 0.5) * 0.66) / 14) * WIDTH), 16, WIDTH - 16);
      const gyx = gy[cx];
      const depth = 13 + rnd(i, seed + 832) * 42;
      const cy = gyx + depth;
      if (cy > BEDROCK_Y - 4) continue;
      const rx = 5 + rnd(i, seed + 833) * 7;
      const ry = 3.2 + rnd(i, seed + 834) * 4.4;
      drawPixelRock(c, cx, cy, rx, ry, pal, i * 31 + 7, true);
    }

    /* 碎砖堆 */
    for (let i = 0; i < 7; i++) {
      const bx = ((0.08 + i * 0.135 + (rnd(i, seed + 841) - 0.5) * 0.05) * WIDTH);
      const xi = clamp(Math.round(bx), 0, WIDTH - 1);
      const by = gy[xi] + 9 + rnd(i, seed + 842) * 22;
      if (by > BEDROCK_Y - 11) continue;
      const pieces = 2 + Math.floor(rnd(i, seed + 843) * 3);
      for (let j = 0; j < pieces; j++) {
        const dx = (j - (pieces - 1) / 2) * (11 + rnd(i * 5 + j, seed + 844) * 5);
        const dy = (rnd(i * 7 + j, seed + 845) - 0.5) * 9;
        const ang = (rnd(i * 11 + j, seed + 846) - 0.5) * 0.9 + (j === 0 ? 0.35 : 0);
        const w = 9 + rnd(i * 13 + j, seed + 847) * 7;
        const h = 4.5 + rnd(i * 17 + j, seed + 848) * 2.8;
        drawBrick(c, bx + dx, by + dy, w, h, ang, pal, i * 23 + j);
      }
    }

    /* 碎石堆，稀疏成簇 */
    for (let i = 0; i < 11; i++) {
      const gx = ((i + 0.5 + (rnd(i, seed + 851) - 0.5) * 0.62) / 11) * WIDTH;
      const xi = clamp(Math.round(gx), 0, WIDTH - 1);
      const top = gy[xi];
      const pebbles = 5 + Math.floor(rnd(i, seed + 852) * 5);
      for (let j = 0; j < pebbles; j++) {
        const dx = (rnd(i * 19 + j, seed + 853) - 0.5) * 30;
        const dy = 2 + rnd(i * 23 + j, seed + 854) * 12;
        const px = Math.round(gx + dx), py = Math.round(top + dy);
        const sz = 2 + Math.floor(rnd(i * 29 + j, seed + 855) * 2);
        c.fillStyle = pal.rockOutline;
        c.fillRect(px - 1, py - 1, sz + 2, sz + 2);
        c.fillStyle = j % 3 === 0 ? pal.rockHi : pal.rock[j % 2];
        c.fillRect(px, py, sz, sz);
      }
    }
    c.restore();

    /* 地表露头岩石 */
    for (let i = 0; i < 3; i++) {
      let ox = Math.round((0.25 + i * 0.285 + (rnd(i, seed + 861) - 0.5) * 0.055) * WIDTH);
      ox = alignAwayFromSigns(ox, signs, 44);
      const by = gy[clamp(ox, 0, WIDTH - 1)];
      const rx = 11 + rnd(i, seed + 862) * 8;
      const ry = 6 + rnd(i, seed + 863) * 4;
      drawPixelRock(c, ox, by - ry * 0.46 + 2, rx, ry, pal, i * 41 + 19, false);
    }

    /* 散落在草面上的半埋碎砖 */
    for (let i = 0; i < 3; i++) {
      let bx = Math.round((0.30 + i * 0.19 + (rnd(i, seed + 865) - 0.5) * 0.05) * WIDTH);
      bx = alignAwayFromSigns(bx, signs, 40);
      const by = gy[clamp(bx, 0, WIDTH - 1)] - 1;
      fillEllipse(c, bx + 2, by + 2, 10, 2.4, 'rgba(8,18,30,0.24)');
      drawBrick(c, bx, by, 10 + rnd(i, seed + 866) * 5, 4.6 + rnd(i, seed + 867) * 2.2, (rnd(i, seed + 868) - 0.5) * 0.55, pal, seed + i * 7);
    }

    /* 稀有矿石晶簇 */
    const crystalFracs = [0.155, 0.355, 0.555, 0.775, 0.925];
    for (let i = 0; i < crystalFracs.length; i++) {
      let cx = Math.round((crystalFracs[i] + (rnd(i, seed + 871) - 0.5) * 0.032) * WIDTH);
      cx = alignAwayFromSigns(cx, signs, 44);
      const xi = clamp(cx, 0, WIDTH - 1);
      const depth = 13 + rnd(i, seed + 872) * 10;
      let baseY = gy[xi] + depth;
      if (baseY > BEDROCK_Y - 3) baseY = BEDROCK_Y - 3;
      const scale = 0.84 + rnd(i, seed + 873) * 0.34;
      if (i === 3) {
        c.fillStyle = rgba(pal.crystal[1], 0.85);
        for (let f = 0; f < 4; f++) {
          const fx = Math.round(cx - 22 + f * 13 + rnd(f, seed + 874) * 5);
          const fy = Math.round(gy[clamp(fx, 0, WIDTH - 1)] + 11 + rnd(f, seed + 875) * 12);
          c.fillRect(fx, fy, 2, 2);
        }
      }
      drawCrystalCluster(c, cx, baseY, scale, pal, seed + i * 17);
    }

    /* 木制路牌：主路牌 + 远处小标桩 */
    drawSignpost(c, signs[0], gy[clamp(signs[0], 0, WIDTH - 1)], pal, style, false, 1);
    drawSignpost(c, signs[1], gy[clamp(signs[1], 0, WIDTH - 1)], pal, style, true, 0);

    /* 静态草簇 */
    let tx = 10 + Math.floor(rnd(0, seed + 881) * 14);
    let idx = 0;
    while (tx < WIDTH - 10 && idx < 58) {
      let nearSign = false;
      for (let s = 0; s < signs.length; s++) if (Math.abs(tx - signs[s]) < 15) nearSign = true;
      if (!nearSign) {
        const baseY = gy[clamp(Math.round(tx), 0, WIDTH - 1)];
        drawGrassTuft(c, tx, baseY, pal, idx * 7 + 3);
      }
      tx += 18 + Math.floor(rnd(idx, seed + 882) * 22);
      idx++;
    }

    c.restore();

    try {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(cv, CACHE_M, CACHE_M + HEIGHT - 1, WIDTH, 1, CACHE_M, CACHE_M + HEIGHT, WIDTH, CACHE_M);
      c.drawImage(cv, CACHE_M, 0, 1, HEIGHT + CACHE_M * 2, 0, 0, CACHE_M, HEIGHT + CACHE_M * 2);
      c.drawImage(cv, CACHE_M + WIDTH - 1, 0, 1, HEIGHT + CACHE_M * 2, CACHE_M + WIDTH, 0, CACHE_M, HEIGHT + CACHE_M * 2);
    } catch (e) { /* 忽略边缘扩展失败 */ }

    const flowers = buildFlowerList(gy, pal, seed, style, signs);
    return { canvas: cv, gy: gy, flowers: flowers, style: style, seed: seed };
  }

  function getTerrain(style, b, r) {
    const seed = decorSeed(r, b, style);
    const key = style + '|' + seed + '|' + terrainSignature(b && b.h);
    if (terrainCache.meta && terrainCache.key === key) return terrainCache.meta;
    const meta = buildTerrain(style, b && b.h, seed);
    terrainCache.key = key;
    terrainCache.meta = meta;
    return meta;
  }

  function drawPixelFlower(ctx, x, y, size, petal, pal, style) {
    const outline = pal.flowerOutline;
    if (style === 2) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.16;
      fillEllipse(ctx, x, y, 9 * size + 2, 9 * size + 2, pal.crystalGlow);
      ctx.restore();
    }
    if (size >= 2) {
      ctx.fillStyle = outline;
      ctx.fillRect(x - 5, y - 2, 11, 5);
      ctx.fillRect(x - 2, y - 5, 5, 11);
      ctx.fillStyle = petal;
      ctx.fillRect(x - 4, y - 2, 3, 4);
      ctx.fillRect(x + 2, y - 2, 3, 4);
      ctx.fillRect(x - 2, y - 4, 4, 3);
      ctx.fillRect(x - 2, y + 2, 4, 3);
      ctx.fillStyle = rgba('#ffffff', 0.55);
      ctx.fillRect(x - 3, y - 2, 1, 2);
      ctx.fillRect(x - 1, y - 3, 2, 1);
      ctx.fillStyle = pal.flowerCenter;
      ctx.fillRect(x - 1, y - 1, 3, 3);
      ctx.fillStyle = outline;
      ctx.fillRect(x, y, 1, 1);
    } else {
      ctx.fillStyle = outline;
      ctx.fillRect(x - 4, y - 1, 9, 3);
      ctx.fillRect(x - 1, y - 4, 3, 9);
      ctx.fillStyle = petal;
      ctx.fillRect(x - 3, y - 1, 2, 2);
      ctx.fillRect(x + 2, y - 1, 2, 2);
      ctx.fillRect(x - 1, y - 3, 2, 2);
      ctx.fillRect(x - 1, y + 2, 2, 2);
      ctx.fillStyle = pal.flowerCenter;
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  }

  function drawFlowers(ctx, meta, t, wind, pal, style) {
    if (!meta || !meta.flowers) return;
    const windLean = clamp(wind * 0.30, -1.9, 1.9);
    const list = meta.flowers;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      const sway = Math.sin(t * (1.15 + f.sway * 0.25) + f.phase + f.x * 0.017) * (1.25 + f.sway) + Math.sin(t * 0.55 + f.x * 0.01) * 0.75;
      const lean = f.lean * 0.3 + sway + windLean * f.sway;
      ctx.save();
      for (let s = 0; s <= f.h; s += 2) {
        const u = s / f.h;
        const sx = Math.round(f.x + lean * u * u);
        const sy = Math.round(f.y - s);
        ctx.fillStyle = s % 4 === 0 ? rgba('#102a22', 0.35) : pal.stem;
        ctx.fillRect(sx, sy - 1, 1, 2);
      }
      const ly = Math.round(f.y - Math.max(2, f.h * 0.36));
      const lx = Math.round(f.x + lean * 0.18);
      ctx.fillStyle = pal.flowerOutline;
      ctx.fillRect(lx - 4, ly - 1, 3, 3);
      ctx.fillRect(lx + 1, ly, 4, 3);
      ctx.fillStyle = pal.leaf;
      ctx.fillRect(lx - 3, ly, 2, 2);
      ctx.fillRect(lx + 2, ly + 1, 2, 2);
      const tipX = Math.round(f.x + lean);
      const tipY = Math.round(f.y - f.h);
      drawPixelFlower(ctx, tipX, tipY, f.size, pal.flower[f.color % 4], pal, style);
      ctx.restore();
    }
  }

  /* ---------- 预览轨迹、角色与头顶标记 ---------- */
  const EMPTY_SET = new Set();

  function makePath(points) {
    if (!Array.isArray(points)) return null;
    const pts = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (!p || p.length < 2) continue;
      const x = Number(p[0]), y = Number(p[1]);
      if (isFinite(x) && isFinite(y)) pts.push([x, y]);
    }
    if (pts.length < 2) return null;
    const cum = [0];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      cum.push(total);
    }
    if (total < 0.01) return null;
    return { pts: pts, cum: cum, total: total };
  }

  function samplePath(path, d) {
    if (!path || !path.pts.length) return { x: 0, y: 0, ang: 0 };
    if (path.pts.length === 1) return { x: path.pts[0][0], y: path.pts[0][1], ang: 0 };
    const dist = clamp(d, 0, path.total);
    let lo = 0, hi = path.cum.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (path.cum[mid] <= dist) lo = mid; else hi = mid;
    }
    const seg = path.cum[hi] - path.cum[lo] || 1;
    const tt = clamp((dist - path.cum[lo]) / seg, 0, 1);
    const a = path.pts[lo], b = path.pts[hi];
    return {
      x: lerp(a[0], b[0], tt),
      y: lerp(a[1], b[1], tt),
      ang: Math.atan2(b[1] - a[1], b[0] - a[0])
    };
  }

  function drawPreview(ctx, preview, t) {
    if (!Array.isArray(preview)) return;
    ctx.save();
    for (let li = 0; li < preview.length; li++) {
      const path = makePath(preview[li]);
      if (!path) continue;
      const total = path.total;
      const count = Math.max(2, Math.ceil(total / 8));
      for (let i = 0; i <= count; i++) {
        const f = i / count;
        const pt = samplePath(path, f * total);
        const px = Math.round(pt.x), py = Math.round(pt.y);
        if (px < -8 || px > WIDTH + 8 || py < -8 || py > HEIGHT + 8) continue;
        const fade = clamp(1 - f * 0.38, 0.62, 1);
        const tw = 0.96 + 0.04 * Math.sin(t * 5.2 - i * 0.65 + li * 1.7);
        const alpha = clamp(fade * tw, 0.5, 1);
        ctx.fillStyle = 'rgba(42,30,14,' + (alpha * 0.90).toFixed(3) + ')';
        ctx.fillRect(px - 2, py - 2, 5, 5);
        const cr = 255;
        const cg = Math.round(lerp(251, 220, f));
        const cb = Math.round(lerp(230, 128, f));
        ctx.fillStyle = 'rgba(' + cr + ',' + cg + ',' + cb + ',' + alpha.toFixed(3) + ')';
        ctx.fillRect(px - 1, py - 1, 3, 3);
      }
    }
    ctx.restore();
  }

  function unitHeight(u) {
    const base = u && u.boss ? 62 : 44;
    try {
      if (W.Sprites && typeof W.Sprites.visualHeight === 'function') {
        const vh = Number(W.Sprites.visualHeight(u));
        if (Number.isFinite(vh) && vh > base) return vh;
      }
    } catch (err) { /* 忽略：沿用默认高度 */ }
    return base;
  }
  function isDownedUnit(u) { return !u || num(u.hp, 1) <= 0; }
  function fallDirFor(u) {
    const ux = num(u && u.x, WIDTH / 2);
    if (u && u.side === 'e') return ux > WIDTH - 58 ? -1 : 1;
    return ux < 58 ? 1 : -1;
  }

  function findUnitByRef(units, ref) {
    if (ref == null) return null;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (u && (u === ref || u.id === ref || u.name === ref)) return u;
    }
    return null;
  }
  function findActiveUnit(b, units) {
    if (!b) return null;
    return findUnitByRef(units, b.active);
  }
  function unitIsSame(a, b) {
    if (!a || !b) return false;
    return a === b || (a.id != null && a.id === b.id) || (a.name != null && a.name === b.name);
  }

  function drawPillBase(ctx, l, top, w, h, bg, accent) {
    ctx.save();
    roundRectPath(ctx, l + 1, top + 2, w, h, 8);
    ctx.fillStyle = 'rgba(5,14,26,0.42)';
    ctx.fill();
    roundRectPath(ctx, l, top, w, h, 8);
    ctx.fillStyle = '#091827';
    ctx.fill();
    roundRectPath(ctx, l + 2, top + 2, w - 4, h - 4, 6);
    ctx.fillStyle = bg;
    ctx.fill();
    roundRectPath(ctx, l + 1.25, top + 1.25, w - 2.5, h - 2.5, 7);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(l + 8, top + 4, Math.max(0, w - 16), 1);
    ctx.restore();
  }

  function drawCrownIcon(ctx, x, cy) {
    ctx.save();
    ctx.fillStyle = '#081523';
    ctx.beginPath();
    ctx.moveTo(x - 1, cy + 5); ctx.lineTo(x - 1, cy - 3); ctx.lineTo(x + 2, cy);
    ctx.lineTo(x + 5.5, cy - 5); ctx.lineTo(x + 9, cy); ctx.lineTo(x + 12, cy - 3);
    ctx.lineTo(x + 12, cy + 5); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(x + 0.5, cy + 3.5); ctx.lineTo(x + 0.5, cy - 0.8); ctx.lineTo(x + 3, cy + 1.6);
    ctx.lineTo(x + 5.5, cy - 2.6); ctx.lineTo(x + 8, cy + 1.6); ctx.lineTo(x + 10.5, cy - 0.8);
    ctx.lineTo(x + 10.5, cy + 3.5); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff3bc';
    ctx.fillRect(x + 1, cy + 2, 9, 1.2);
    ctx.restore();
  }

  function drawGuardBadge(ctx, cx, cy, ch) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, 9.6, 0, TAU); ctx.fillStyle = '#0a1727'; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, 7.8, 0, TAU); ctx.fillStyle = '#ffbf39'; ctx.fill();
    ctx.beginPath(); ctx.arc(cx - 0.5, cy - 0.5, 5.8, Math.PI * 1.02, Math.PI * 1.58);
    ctx.strokeStyle = 'rgba(255,248,212,0.85)'; ctx.lineWidth = 1.4; ctx.stroke();
    setFont(ctx, 12, true);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2a1b12';
    ctx.fillText(ch, cx, cy + 0.6);
    ctx.restore();
  }

  function drawShieldIcon(ctx, x, top, fill, outline) {
    ctx.save();
    ctx.translate(x, top);
    ctx.beginPath();
    ctx.moveTo(4.5, 0);
    ctx.lineTo(9, 1.6);
    ctx.lineTo(8.3, 6.2);
    ctx.quadraticCurveTo(7.1, 9.1, 4.5, 11);
    ctx.quadraticCurveTo(1.9, 9.1, 0.7, 6.2);
    ctx.lineTo(0, 1.6);
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = outline; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.58)';
    ctx.fillRect(2, 2.2, 1.5, 4.2);
    ctx.fillRect(3.4, 2.1, 2.6, 1);
    ctx.restore();
  }

  function drawXMark(ctx, cx, cy, size, color) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#081523';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - size / 2, cy - size / 2); ctx.lineTo(cx + size / 2, cy + size / 2);
    ctx.moveTo(cx + size / 2, cy - size / 2); ctx.lineTo(cx - size / 2, cy + size / 2);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - size / 2, cy - size / 2); ctx.lineTo(cx + size / 2, cy + size / 2);
    ctx.moveTo(cx + size / 2, cy - size / 2); ctx.lineTo(cx - size / 2, cy + size / 2);
    ctx.stroke();
    ctx.restore();
  }

  function buildLabelInfos(ctx, b, units, activeU) {
    const guardianNames = {};
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (u && u.guardedBy != null && String(u.guardedBy) !== '') guardianNames[String(u.guardedBy)] = true;
    }
    const infos = [];
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u) continue;
      const name = String(u.name != null ? u.name : (u.id != null ? u.id : '单位')) || '单位';
      const downed = isDownedUnit(u);
      const isActive = !downed && unitIsSame(u, activeU);
      const h = unitHeight(u);
      const ux = num(u.x, WIDTH / 2), uy = num(u.y, 430);
      const info = {
        u: u, name: name, downed: downed, isActive: isActive,
        isBoss: !!u.boss && !downed, isPlayer: u.side === 'p',
        fallDir: fallDirFor(u)
      };
      if (downed) {
        const nameW = textWidth(ctx, name, 14, true);
        const downW = textWidth(ctx, '倒地', 13, true);
        info.w = Math.ceil(8 + 12 + nameW + 6 + downW + 8);
        info.h = 22;
        info.nameW = nameW; info.downW = downW;
        info.anchorX = clamp(ux + info.fallDir * h * 0.30, 12, WIDTH - 12);
        info.anchorY = uy - 12;
        info.baseBottom = info.anchorY - 6;
        info.effW = info.w;
      } else {
        const hpNow = Math.max(0, Math.round(num(u.hp, 0)));
        const maxHp = Math.max(1, Math.round(num(u.maxHp, Math.max(1, num(u.hp, 1)))));
        const ratio = clamp(hpNow / maxHp, 0, 1);
        let guardTag = '';
        if (u.guardedBy != null && String(u.guardedBy) !== '') guardTag = '护';
        else if (guardianNames[name] || (u.id != null && guardianNames[String(u.id)])) guardTag = '卫';
        const shield = Math.max(0, Math.round(num(u.shield, 0)));
        const nameW = textWidth(ctx, name, 15, true);
        const hpText = hpNow + '/' + maxHp;
        const hpW = textWidth(ctx, hpText, 14, true);
        const shieldText = shield > 0 ? String(shield) : '';
        const shieldW = shield > 0 ? textWidth(ctx, shieldText, 13, true) : 0;
        let cw = 0;
        if (info.isBoss) cw += 14;
        if (guardTag) cw += 21;
        cw += nameW + 7 + 1 + 8 + hpW;
        if (shield > 0) cw += 7 + 9 + 3 + shieldW;
        info.w = Math.ceil(8 + cw + 8);
        info.h = 25;
        info.nameW = nameW; info.hpW = hpW; info.hpText = hpText;
        info.hpNow = hpNow; info.maxHp = maxHp; info.ratio = ratio;
        info.guardTag = guardTag; info.shield = shield; info.shieldText = shieldText; info.shieldW = shieldW;
        info.effW = info.isBoss ? Math.max(info.w, 128) : info.w;
        info.anchorX = clamp(ux, 8, WIDTH - 8);
        info.anchorY = uy - h - 2;
        info.baseBottom = info.anchorY - 7;
      }
      info.ux = ux;
      infos.push(info);
    }

    const placed = [];
    const sorted = infos.slice().sort(function (a, b) {
      return (b.baseBottom - a.baseBottom) || (a.ux - b.ux);
    });
    for (let n = 0; n < sorted.length; n++) {
      const inf = sorted[n];
      const effW = inf.effW || inf.w;
      inf.cx = clamp(Math.round(inf.ux), effW / 2 + 4, WIDTH - effW / 2 - 4);
      const bossExtra = inf.isBoss ? 16 : 0;
      const activeExtra = inf.isActive ? 18 : 0;
      let bottom = inf.baseBottom;
      let ok = false;
      for (let tries = 0; tries < 6 && !ok; tries++) {
        const pillTop = bottom - inf.h;
        const top = pillTop - bossExtra - activeExtra;
        const rect = {
          l: inf.cx - effW / 2 - 4, r: inf.cx + effW / 2 + 4,
          t: top - 2, b: bottom + 2
        };
        let hit = false;
        for (let p = 0; p < placed.length; p++) {
          const q = placed[p];
          if (!(rect.r < q.l || rect.l > q.r || rect.b < q.t || rect.t > q.b)) { hit = true; break; }
        }
        if (!hit) {
          inf.bottom = bottom;
          inf.pillTop = pillTop;
          inf.top = top;
          placed.push(rect);
          ok = true;
        } else {
          bottom -= 30;
        }
      }
      if (!ok) {
        inf.bottom = bottom;
        inf.pillTop = bottom - inf.h;
        inf.top = inf.pillTop - bossExtra - activeExtra;
        placed.push({
          l: inf.cx - effW / 2 - 4, r: inf.cx + effW / 2 + 4,
          t: inf.top - 2, b: bottom + 2
        });
      }
    }
    return infos;
  }

  function drawBossGauge(ctx, inf) {
    const GW = 120;
    const gx = Math.round(inf.cx - GW / 2);
    const gy = inf.pillTop - 15;
    ctx.save();
    roundRectPath(ctx, gx - 4, gy + 1, GW + 8, 13, 4);
    ctx.fillStyle = 'rgba(5,12,24,0.45)';
    ctx.fill();
    roundRectPath(ctx, gx - 4, gy, GW + 8, 13, 4);
    ctx.fillStyle = '#081523';
    ctx.fill();
    roundRectPath(ctx, gx - 2.5, gy + 1.5, GW + 5, 10, 3);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#3b1e2e';
    ctx.fillRect(gx, gy + 3, GW, 7);
    const ratio = clamp(inf.ratio, 0, 1);
    if (ratio > 0.004) {
      const fw = Math.max(2, GW * ratio);
      ctx.fillStyle = '#ff775d';
      ctx.fillRect(gx, gy + 3, fw, 7);
      ctx.fillStyle = '#ffbd4a';
      ctx.fillRect(gx, gy + 3, fw, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.36)';
      ctx.fillRect(gx, gy + 3, fw, 1);
      ctx.fillStyle = '#fff3c4';
      ctx.fillRect(Math.round(gx + fw) - 1, gy + 2, 2, 9);
    }
    for (let k = 1; k < 8; k++) {
      const tx = Math.round(gx + GW * k / 8);
      ctx.fillStyle = 'rgba(8,21,35,0.82)';
      ctx.fillRect(tx, gy + 3, 1, 7);
    }
    for (let k = 1; k <= 2; k++) {
      const tx = Math.round(gx + GW * k / 3);
      ctx.fillStyle = '#081523';
      ctx.fillRect(tx - 2, gy, 4, 13);
      ctx.fillStyle = '#ffe6a3';
      ctx.fillRect(tx - 1, gy + 1, 2, 11);
    }
    ctx.restore();
  }

  function drawActiveTriangle(ctx, inf, t) {
    if (!inf.isActive) return;
    const cx = inf.cx;
    const baseY = inf.pillTop - (inf.isBoss ? 16 : 0) - 5 + Math.sin(t * 5.5) * 2.0;
    const topY = baseY - 12;
    ctx.save();
    ctx.fillStyle = 'rgba(6,15,28,0.40)';
    ctx.beginPath();
    ctx.moveTo(cx + 1, baseY + 2); ctx.lineTo(cx - 8, topY + 2); ctx.lineTo(cx + 8, topY + 2); ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx, baseY); ctx.lineTo(cx - 8, topY); ctx.lineTo(cx + 8, topY); ctx.closePath();
    ctx.fillStyle = '#ffcf3f'; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#081523'; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,250,214,0.85)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 5.5, topY + 1.6); ctx.lineTo(cx - 1, topY + 1.6);
    ctx.stroke();
    ctx.fillStyle = '#fff6c2';
    ctx.fillRect(Math.round(cx) - 1, Math.round(topY) + 3, 2, 2);
    ctx.restore();
  }

  function drawLabels(ctx, b, units, activeU, t) {
    if (!units.length) return;
    const infos = buildLabelInfos(ctx, b, units, activeU);
    if (!infos.length) return;
    ctx.save();
    for (let i = 0; i < infos.length; i++) {
      const inf = infos[i];
      ctx.save();
      ctx.strokeStyle = 'rgba(7,16,28,0.62)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(inf.cx, inf.bottom);
      ctx.lineTo(inf.anchorX, inf.anchorY);
      ctx.stroke();
      ctx.restore();
    }
    for (let i = 0; i < infos.length; i++) {
      const inf = infos[i];
      const l = Math.round(inf.cx - inf.w / 2);
      const top = inf.pillTop;
      const cy = top + inf.h / 2;
      if (inf.downed) {
        drawPillBase(ctx, l, top, inf.w, inf.h, '#263445', '#ff9b84');
        let cur = l + 8;
        drawXMark(ctx, cur + 4, cy, 8, '#ff9b84');
        cur += 12;
        drawOutlinedText(ctx, inf.name, cur, cy + 0.5, 14, true, '#e7eef5', 'rgba(6,14,24,0.92)', 3, 'left');
        cur += inf.nameW + 6;
        drawOutlinedText(ctx, '倒地', cur, cy + 0.5, 13, true, '#ffb9a8', 'rgba(6,14,24,0.92)', 3, 'left');
        continue;
      }
      const accent = inf.isBoss ? '#ffd166' : (inf.isPlayer ? '#58e0cf' : '#ff8a75');
      const bg = inf.isPlayer ? '#123b56' : '#581d2e';
      drawPillBase(ctx, l, top, inf.w, inf.h, bg, accent);
      let cur = l + 8;
      if (inf.isBoss) { drawCrownIcon(ctx, cur, cy - 0.5); cur += 14; }
      if (inf.guardTag) { drawGuardBadge(ctx, cur + 9, cy, inf.guardTag); cur += 21; }
      drawOutlinedText(ctx, inf.name, cur, cy + 0.5, 15, true, '#fff7dd', 'rgba(7,16,28,0.95)', 3, 'left');
      cur += inf.nameW + 7;
      ctx.fillStyle = rgba(accent, 0.55);
      ctx.fillRect(Math.round(cur), Math.round(top + 6), 1, inf.h - 12);
      cur += 1 + 8;
      drawOutlinedText(ctx, inf.hpText, cur, cy + 0.5, 14, true, inf.ratio <= 0.3 ? '#ffd166' : '#f4fbff', 'rgba(7,16,28,0.95)', 3, 'left');
      cur += inf.hpW;
      if (inf.shield > 0) {
        cur += 7;
        drawShieldIcon(ctx, cur, cy - 5.5, '#8fe9ff', '#08233b');
        cur += 9 + 3;
        drawOutlinedText(ctx, inf.shieldText, cur, cy + 0.5, 13, true, '#b9f4ff', 'rgba(7,16,28,0.95)', 3, 'left');
      }
    }
    for (let i = 0; i < infos.length; i++) {
      if (infos[i].isBoss) drawBossGauge(ctx, infos[i]);
    }
    for (let i = 0; i < infos.length; i++) drawActiveTriangle(ctx, infos[i], t);
    ctx.restore();
  }

  function drawShadows(ctx, units) {
    ctx.save();
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u) continue;
      const ux = num(u.x, WIDTH / 2), uy = num(u.y, 430);
      const h = unitHeight(u);
      if (isDownedUnit(u)) {
        const dir = fallDirFor(u);
        fillEllipse(ctx, ux + dir * h * 0.36, uy + 1, u.boss ? 24 : 19, 4.2, 'rgba(7,16,26,0.34)');
      } else {
        fillEllipse(ctx, ux, uy + 1, u.boss ? 17 : 13, 3.6, 'rgba(7,16,26,0.32)');
      }
    }
    ctx.restore();
  }

  function drawUnits(ctx, units, t, opt, activeU, actorU, isFlight, recoil, hitSet, isExpl, e) {
    const sorted = units.slice().sort(function (a, b) {
      const ay = a ? num(a.y, 430) : 0, by = b ? num(b.y, 430) : 0;
      return (ay - by) || ((a && isDownedUnit(a) ? 0 : 1) - (b && isDownedUnit(b) ? 0 : 1));
    });
    const hasSprites = !!(W.Sprites && typeof W.Sprites.draw === 'function');
    const flash = isExpl ? clamp(1 - e / 0.30, 0, 1) : 0;
    for (let i = 0; i < sorted.length; i++) {
      const u = sorted[i];
      if (!u) continue;
      const downed = isDownedUnit(u);
      const isActive = !downed && unitIsSame(u, activeU);
      const hit = (flash > 0 && hitSet && (hitSet.has(u.id) || hitSet.has(u.name))) ? flash : 0;
      const ux = num(u.x, WIDTH / 2), uy = num(u.y, 430);
      const h = unitHeight(u);
      if (downed) {
        const fdir = fallDirFor(u);
        const ang = fdir * 1.13;
        ctx.save();
        ctx.translate(ux, uy);
        ctx.rotate(ang);
        ctx.translate(-ux, -uy);
        ctx.globalAlpha = 0.56;
        if (hasSprites) {
          W.Sprites.draw(ctx, u, t, { active: false, hit: hit, recoil: 0, walk: false });
        } else {
          fillEllipse(ctx, ux, uy - h * 0.32, h * 0.18, h * 0.38, (u.side === 'e' ? '#a85555' : '#3c8f98'));
        }
        ctx.restore();
        drawXMark(ctx, ux + fdir * h * 0.34, uy - 9, 8, 'rgba(255,150,128,0.9)');
      } else {
        const isActor = !!(actorU && unitIsSame(u, actorU));
        ctx.save();
        ctx.globalAlpha = 1;
        const so = {
          active: isActive,
          hit: hit,
          recoil: (isFlight && isActor) ? recoil : 0,
          walk: !!(opt && opt.walk) && isActive
        };
        if (hasSprites) {
          W.Sprites.draw(ctx, u, t, so);
        } else {
          const col = u.side === 'e' ? '#c45a55' : '#3795a0';
          fillEllipse(ctx, ux, uy - h * 0.5, h * 0.16, h * 0.5, col);
          fillEllipse(ctx, ux, uy - h * 0.86, h * 0.15, h * 0.15, '#fff1d6');
        }
        ctx.restore();
      }
    }
  }

  function drawHitGlows(ctx, units, hitSet, e, pal) {
    if (!hitSet || !hitSet.size) return;
    const f = clamp(1 - e / 0.42, 0, 1);
    if (f <= 0.01) return;
    ctx.save();
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u) continue;
      if (!(hitSet.has(u.id) || hitSet.has(u.name))) continue;
      const ux = num(u.x, WIDTH / 2), uy = num(u.y, 430);
      const h = unitHeight(u);
      let gx = ux, gy = uy - h * 0.52;
      if (isDownedUnit(u)) {
        const fd = fallDirFor(u);
        gx = ux + fd * h * 0.42;
        gy = uy - h * 0.24;
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      fillEllipse(ctx, gx, gy, h * 0.50, h * 0.48, rgba('#fff0c8', 0.28 * f));
      fillEllipse(ctx, gx, gy, h * 0.28, h * 0.30, rgba('#ffffff', 0.36 * f));
      ctx.globalAlpha = clamp(f * 0.92, 0, 1);
      ctx.strokeStyle = '#fff8dc';
      ctx.lineWidth = Math.max(1.5, 3.2 * f);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * TAU + 0.28 + (rnd(k, 77) - 0.5) * 0.2;
        const r0 = h * 0.20;
        const r1 = h * (0.42 + 0.20 * rnd(k, 79));
        ctx.moveTo(gx + Math.cos(a) * r0, gy + Math.sin(a) * r0);
        ctx.lineTo(gx + Math.cos(a) * r1, gy + Math.sin(a) * r1);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /* ---------- 炮击：飞行段（粒子、后坐、发光尾迹、出界提示） ---------- */
  function buildHitSet(shot) {
    const set = new Set();
    if (shot && Array.isArray(shot.shots)) {
      for (let i = 0; i < shot.shots.length; i++) {
        const s = shot.shots[i];
        if (s && s.hit != null && s.hit !== '') set.add(s.hit);
      }
    }
    return set;
  }

  function shotColors(shot, actorU) {
    const side = actorU && actorU.side === 'e' ? 'e' : 'p';
    if (shot && shot.support) {
      return { glow: '#32e0d2', trail: '#84f8ea', core: '#dcfffb', head: '#ffffff', spark: '#bcfff5' };
    }
    if (side === 'e') {
      return { glow: '#ff5a48', trail: '#ff9560', core: '#ffe2a4', head: '#fff8e6', spark: '#ffd27a' };
    }
    return { glow: '#ff9f2e', trail: '#ffc64f', core: '#fff0a8', head: '#fffbe6', spark: '#ffe6a0' };
  }

  function drawFlight(ctx, shot, q, t, actorU, units, pal, style) {
    const shots = Array.isArray(shot.shots) ? shot.shots : [];
    const fx = shotColors(shot, actorU);
    const dirSign = actorU && num(actorU.dir, 1) < 0 ? -1 : 1;
    const oh = actorU ? unitHeight(actorU) : 44;
    const fallbackStart = actorU
      ? [num(actorU.x, WIDTH / 2) + dirSign * 16, num(actorU.y, 430) - oh * 0.62]
      : [WIDTH / 2, HEIGHT * 0.55];
    const paths = [];
    let startPoint = null;
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i];
      if (!s) continue;
      let path = makePath(s.points);
      if (!path && isFinite(Number(s.x)) && isFinite(Number(s.y))) {
        path = makePath([fallbackStart, [Number(s.x), Number(s.y)]]);
      }
      if (path) {
        paths.push({ s: s, path: path, idx: i });
        if (!startPoint) startPoint = path.pts[0];
      }
    }
    const mx = startPoint ? startPoint[0] : fallbackStart[0];
    const my = startPoint ? startPoint[1] : fallbackStart[1];

    /* 炮口火光与发射碎屑 */
    const qF = clamp(q / 0.42, 0, 1);
    if (qF < 0.999) {
      const fade = Math.pow(1 - qF, 1.25);
      ctx.save();
      for (let k = 0; k < 5; k++) {
        const ang = (dirSign > 0 ? 0 : Math.PI) + (rnd(k, 901) - 0.5) * 1.45;
        const dist = 7 + qF * (16 + rnd(k, 902) * 26);
        const px = mx + Math.cos(ang) * dist;
        const py = my + Math.sin(ang) * dist * 0.62 - qF * 9 - k * 1.6;
        const rad = 3.0 + 5.0 * qF + rnd(k, 903) * 2;
        ctx.globalAlpha = clamp(fade * (0.20 + 0.15 * rnd(k, 904)), 0, 1);
        fillEllipse(ctx, px, py, rad, rad * 0.82, k % 2 === 0 ? pal.dust[0] : '#c9c1b2');
      }
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 12; k++) {
        const ang = (dirSign > 0 ? 0 : Math.PI) + (rnd(k, 911) - 0.5) * 1.65;
        const dist = (8 + rnd(k, 912) * 48) * Math.pow(qF, 0.62);
        const px = mx + Math.cos(ang) * dist;
        const py = my + Math.sin(ang) * dist + 16 * qF * qF;
        ctx.globalAlpha = clamp(fade * (0.75 + 0.25 * rnd(k, 913)), 0, 1);
        ctx.fillStyle = k % 3 === 0 ? fx.core : fx.spark;
        const sz = k % 4 === 0 ? 3 : 2;
        ctx.fillRect(Math.round(px - sz / 2), Math.round(py - sz / 2), sz, sz);
      }
      ctx.restore();

      if (q < 0.23) {
        const mf = clamp(1 - q / 0.23, 0, 1);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp(0.55 * mf, 0, 1);
        ctx.fillStyle = fx.glow;
        ctx.beginPath(); ctx.arc(mx, my, 9 + 13 * mf, 0, TAU); ctx.fill();
        ctx.globalAlpha = clamp(0.72 * mf, 0, 1);
        ctx.fillStyle = fx.trail;
        ctx.beginPath(); ctx.arc(mx, my, 5 + 7 * mf, 0, TAU); ctx.fill();
        ctx.globalAlpha = clamp(0.95 * mf, 0, 1);
        ctx.fillStyle = fx.head;
        const lw = Math.round(10 + 18 * mf), lh = Math.round(8 + 14 * mf);
        ctx.fillRect(Math.round(mx - lw / 2), Math.round(my - 1.5), lw, 3);
        ctx.fillRect(Math.round(mx - 1.5), Math.round(my - lh / 2), 3, lh);
        ctx.fillRect(Math.round(mx - lw * 0.20), Math.round(my - lh * 0.20), Math.round(lw * 0.40), Math.round(lh * 0.40));
        ctx.restore();
      }
    }

    const qc = clamp(q, 0, 1);
    for (let p = 0; p < paths.length; p++) {
      const item = paths[p];
      const path = item.path;
      const idx = item.idx;
      const headD = path.total * qc;
      const trailLen = Math.min(path.total, 100 + 18 * Math.sin(t * 11 + idx * 1.7));
      const startD = Math.max(0, headD - trailLen);
      const span = headD - startD;
      const ns = Math.max(3, Math.ceil(span / 5));
      const samples = [];
      for (let j = 0; j <= ns; j++) {
        const u = j / ns;
        const pt = samplePath(path, startD + span * u);
        samples.push({ x: pt.x, y: pt.y, u: u });
      }
      const inView = function (x, y, m) {
        return x > -m && x < WIDTH + m && y > -m && y < HEIGHT + m;
      };

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let j = 0; j < samples.length; j++) {
        const sm = samples[j];
        if (!inView(sm.x, sm.y, 24)) continue;
        const a = Math.pow(sm.u, 1.55);
        ctx.globalAlpha = clamp(0.10 + 0.50 * a, 0, 1);
        ctx.fillStyle = fx.glow;
        const gr = 2.2 + 4.2 * sm.u;
        ctx.beginPath(); ctx.arc(sm.x, sm.y, gr, 0, TAU); ctx.fill();
        ctx.globalAlpha = clamp(0.16 + 0.68 * a, 0, 1);
        ctx.fillStyle = fx.trail;
        const tr = 1.0 + 2.0 * sm.u;
        ctx.beginPath(); ctx.arc(sm.x, sm.y, tr, 0, TAU); ctx.fill();
      }
      ctx.restore();

      ctx.save();
      for (let j = 0; j < samples.length; j++) {
        const sm = samples[j];
        if (!inView(sm.x, sm.y, 8)) continue;
        const a = Math.pow(sm.u, 1.5);
        const sz = sm.u > 0.74 ? 3 : (sm.u > 0.30 ? 2 : 1);
        ctx.globalAlpha = clamp(0.12 + 0.84 * a, 0, 1);
        ctx.fillStyle = sm.u > 0.58 ? fx.core : fx.trail;
        const px = Math.round(sm.x - sz / 2), py = Math.round(sm.y - sz / 2);
        ctx.fillRect(px, py, sz, sz);
      }
      ctx.restore();

      const head = samplePath(path, headD);
      if (inView(head.x, head.y, 30)) {
        const pulse = 0.9 + 0.1 * Math.sin(t * 25 + idx * 1.3);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        let drewGrad = false;
        try {
          if (typeof ctx.createRadialGradient === 'function') {
            const hg = ctx.createRadialGradient(head.x, head.y, 1, head.x, head.y, 24 * pulse);
            hg.addColorStop(0, 'rgba(255,255,255,1)');
            hg.addColorStop(0.22, fx.trail);
            hg.addColorStop(0.55, fx.glow);
            hg.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.globalAlpha = 0.62;
            ctx.fillStyle = hg;
            ctx.beginPath(); ctx.arc(head.x, head.y, 24 * pulse, 0, TAU); ctx.fill();
            drewGrad = true;
          }
        } catch (err) { drewGrad = false; }
        if (!drewGrad) {
          ctx.globalAlpha = 0.42;
          ctx.fillStyle = fx.glow;
          ctx.beginPath(); ctx.arc(head.x, head.y, 18 * pulse, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 0.68;
        ctx.fillStyle = fx.trail;
        ctx.beginPath(); ctx.arc(head.x, head.y, 9.5 * pulse, 0, TAU); ctx.fill();
        ctx.restore();

        const hx = Math.round(head.x), hy = Math.round(head.y);
        ctx.save();
        ctx.fillStyle = '#0b1a2b';
        ctx.fillRect(hx - 4, hy - 4, 8, 8);
        ctx.fillStyle = fx.core;
        ctx.fillRect(hx - 3, hy - 3, 6, 6);
        ctx.fillStyle = fx.head;
        ctx.fillRect(hx - 2, hy - 2, 4, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(hx - 1, hy - 1, 2, 2);
        ctx.restore();

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 4; k++) {
          const ang = t * (6 + k * 1.25) * (k % 2 ? 1 : -1) + k * 1.57 + idx * 0.9;
          const rr = 8 + 2.2 * Math.sin(t * 17 + k * 1.9);
          ctx.globalAlpha = 0.8;
          ctx.fillStyle = fx.spark;
          ctx.fillRect(Math.round(head.x + Math.cos(ang) * rr), Math.round(head.y + Math.sin(ang) * rr), 2, 2);
        }
        ctx.restore();
      }
    }
  }

  function drawOutIndicators(ctx, shot, q, t, pal) {
    if (!shot || !Array.isArray(shot.shots)) return;
    const marks = [];
    for (let i = 0; i < shot.shots.length; i++) {
      const s = shot.shots[i];
      if (!s || !s.out) continue;
      const path = makePath(s.points);
      let exitQ = 0.62;
      let ix = num(s.x, WIDTH / 2);
      let crossed = false;
      if (path) {
        for (let k = 1; k < path.pts.length; k++) {
          const y0 = path.pts[k - 1][1], y1 = path.pts[k][1];
          if (y1 <= 2 && y0 > 2) {
            const tt = clamp((y0 - 2) / Math.max(0.0001, y0 - y1), 0, 1);
            ix = lerp(path.pts[k - 1][0], path.pts[k][0], tt);
            const dd = lerp(path.cum[k - 1], path.cum[k], tt);
            exitQ = clamp(dd / Math.max(1, path.total), 0.05, 0.98);
            crossed = true;
            break;
          }
          if (k === 1 && y0 <= 2) {
            ix = path.pts[0][0];
            exitQ = 0.06;
            crossed = true;
            break;
          }
        }
        if (!crossed) {
          if (isFinite(Number(s.y)) && Number(s.y) < HEIGHT * 0.35) {
            ix = num(s.x, ix);
            exitQ = 0.50;
          } else {
            exitQ = 0.62;
          }
        }
      } else {
        exitQ = 0.55;
      }
      marks.push({ x: clamp(ix, 62, WIDTH - 62), exitQ: exitQ });
    }
    if (!marks.length) return;
    marks.sort(function (a, b) { return a.x - b.x; });
    for (let i = 1; i < marks.length; i++) {
      if (marks[i].x < marks[i - 1].x + 110) marks[i].x = Math.min(WIDTH - 62, marks[i - 1].x + 110);
    }
    for (let i = marks.length - 2; i >= 0; i--) {
      if (marks[i].x > marks[i + 1].x - 110) marks[i].x = Math.max(62, marks[i + 1].x - 110);
    }
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      const show = smooth01((q - (m.exitQ - 0.16)) / 0.12);
      if (show <= 0.01) continue;
      const alpha = clamp(show * (0.84 + 0.16 * (0.5 + 0.5 * Math.sin(t * 9 + i))), 0, 1);
      const cx = Math.round(m.x);
      const w = 104, h = 23, top = 18, l = cx - w / 2;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(8,21,35,0.55)';
      ctx.fillRect(cx - 34, 0, 68, 3);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(cx - 30, 0, 60, 2);
      const bob = Math.sin(t * 8 + i) * 1.4;
      for (let k = 0; k < 2; k++) {
        const yy = 3 + k * 5 + bob;
        ctx.fillStyle = '#081523';
        ctx.beginPath();
        ctx.moveTo(cx, yy); ctx.lineTo(cx - 7.5, yy + 6.5); ctx.lineTo(cx - 4.2, yy + 6.5);
        ctx.lineTo(cx, yy + 2.8); ctx.lineTo(cx + 4.2, yy + 6.5); ctx.lineTo(cx + 7.5, yy + 6.5);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffcf3f';
        ctx.beginPath();
        ctx.moveTo(cx, yy + 0.9); ctx.lineTo(cx - 5.2, yy + 5.2); ctx.lineTo(cx - 2.6, yy + 5.2);
        ctx.lineTo(cx, yy + 2.9); ctx.lineTo(cx + 2.6, yy + 5.2); ctx.lineTo(cx + 5.2, yy + 5.2);
        ctx.closePath(); ctx.fill();
      }
      roundRectPath(ctx, l + 1, top + 2, w, h, 8);
      ctx.fillStyle = 'rgba(5,14,26,0.42)'; ctx.fill();
      roundRectPath(ctx, l, top, w, h, 8);
      ctx.fillStyle = '#091827'; ctx.fill();
      roundRectPath(ctx, l + 2, top + 2, w - 4, h - 4, 6);
      ctx.fillStyle = '#4a2030'; ctx.fill();
      roundRectPath(ctx, l + 1.25, top + 1.25, w - 2.5, h - 2.5, 7);
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.5; ctx.stroke();
      drawOutlinedText(ctx, '飞出幕顶', cx, top + 12, 14, true, '#fff7dd', 'rgba(7,16,28,0.92)', 3, 'center');
      ctx.restore();
    }
  }

  /* ---------- 炮击：爆炸段（火球、冲击波、尘土、碎屑、飘字） ---------- */
  function buildBurstList(shot) {
    const list = [];
    const src = Array.isArray(shot.bursts) ? shot.bursts : [];
    for (let i = 0; i < src.length; i++) {
      const bu = src[i];
      if (!bu) continue;
      const x = Number(bu.x), y = Number(bu.y);
      if (!isFinite(x) || !isFinite(y)) continue;
      list.push({
        x: x, y: y,
        r: clamp(num(bu.r, 44), 16, 150),
        col: safeColor(bu.color, '#ffc05a'),
        seed: (Math.abs(Math.floor(x * 7 + y * 13)) + i * 911 + (shot.support ? 53 : 0)) | 0
      });
    }
    if (list.length) return list;
    const shots = Array.isArray(shot.shots) ? shot.shots : [];
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i];
      if (!s) continue;
      if (s.out && !s.hit) continue;
      const x = Number(s.x), y = Number(s.y);
      if (!isFinite(x) || !isFinite(y)) continue;
      list.push({
        x: x, y: y, r: 42,
        col: shot.support ? '#6fead4' : '#ffc05a',
        seed: (Math.abs(Math.floor(x * 7 + y * 13)) + i * 911 + 17) | 0
      });
    }
    if (!list.length && Array.isArray(shot.events)) {
      for (let i = 0; i < shot.events.length; i++) {
        const ev = shot.events[i];
        if (!ev) continue;
        const x = Number(ev.x), y = Number(ev.y);
        if (!isFinite(x) || !isFinite(y)) continue;
        list.push({
          x: x, y: y, r: 38,
          col: safeColor(ev.color, shot.support ? '#6fead4' : '#ffc05a'),
          seed: (Math.abs(Math.floor(x * 7 + y * 13)) + i * 733 + 29) | 0
        });
      }
    }
    return list;
  }

  function drawPixelRing(ctx, x, y, r, color, alpha, thick, dashed) {
    if (alpha <= 0.008 || r <= 1) return;
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = clamp(alpha, 0, 1);
    const count = Math.max(28, Math.min(112, Math.floor(r * 0.86)));
    const size = Math.max(2, Math.round(thick));
    for (let k = 0; k < count; k++) {
      if (dashed && k % 5 === 0) continue;
      const a = k / count * TAU;
      const rr = r + (rnd(k, dashed ? 71 : 53) - 0.5) * 1.6;
      const px = Math.round(x + Math.cos(a) * rr - size / 2);
      const py = Math.round(y + Math.sin(a) * rr * 0.92 - size / 2);
      const sz = (k % 4 === 0) ? size + 1 : size;
      ctx.fillRect(px, py, sz, sz);
    }
    ctx.restore();
  }

  function drawExplosion(ctx, shot, e, t, pal, style, b) {
    if (!shot || e >= 0.999) return;
    const list = buildBurstList(shot);
    if (!list.length) return;
    const eb = easeOutCubic(e);

    /* 尘土与烟雾 */
    for (let bi = 0; bi < list.length; bi++) {
      const B = list[bi];
      for (let k = 0; k < 14; k++) {
        const isSide = k >= 10;
        const r1 = rnd(k, B.seed + 11), r2 = rnd(k, B.seed + 23), r3 = rnd(k, B.seed + 37);
        let ang;
        if (isSide) ang = (k % 2 === 0 ? 0 : Math.PI) + (r2 - 0.5) * 0.45;
        else ang = lerp(-Math.PI * 0.94, -Math.PI * 0.06, r1) + (r2 - 0.5) * 0.5;
        const dist = isSide
          ? B.r * (0.20 + 0.85 * eb) * (0.55 + 0.5 * r2)
          : B.r * (0.18 + 0.82 * eb) * (0.35 + 0.65 * r2);
        const px = B.x + Math.cos(ang) * dist;
        const py = isSide
          ? (B.y + 6 + r3 * 4 - 2 * e)
          : (B.y + Math.sin(ang) * dist * 0.64 - 12 * e * (0.4 + r3) + 8 * e);
        const rad = (isSide ? 5 : 4 + B.r * 0.16 * (0.4 + r3)) * (0.55 + 0.9 * eb);
        const a = clamp(e * 10, 0, 1) * Math.pow(1 - e, 1.15) * (isSide ? 0.26 : 0.34) * (0.75 + 0.5 * r3);
        if (a <= 0.006) continue;
        ctx.save();
        ctx.globalAlpha = clamp(a, 0, 0.8);
        const c1 = k % 3 === 0 ? '#4a3b45' : pal.dust[k % 3];
        fillEllipse(ctx, px, py, rad * 1.22, rad * 0.84, c1);
        fillEllipse(ctx, px - rad * 0.62, py + rad * 0.18, rad * 0.74, rad * 0.55, c1);
        fillEllipse(ctx, px + rad * 0.64, py + rad * 0.12, rad * 0.70, rad * 0.50, pal.dust[(k + 1) % 3]);
        fillEllipse(ctx, px - rad * 0.10, py - rad * 0.25, rad * 0.52, rad * 0.34, pal.dust[0]);
        ctx.restore();
      }
    }

    /* 爆心强光、火球与放射闪光 */
    for (let bi = 0; bi < list.length; bi++) {
      const B = list[bi];
      const alpha = Math.pow(1 - e, 1.45);
      if (alpha <= 0.01) continue;
      const maxR = B.r * (0.82 + 0.34 * eb);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      let grad = null;
      try {
        if (typeof ctx.createRadialGradient === 'function') {
          grad = ctx.createRadialGradient(B.x, B.y, 1, B.x, B.y, maxR);
          grad.addColorStop(0, 'rgba(255,255,246,1)');
          grad.addColorStop(0.22, B.col);
          grad.addColorStop(0.58, B.col);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
        }
      } catch (err) { grad = null; }
      if (grad) {
        ctx.globalAlpha = clamp(0.88 * alpha, 0, 1);
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(B.x, B.y, maxR, 0, TAU); ctx.fill();
      } else {
        ctx.globalAlpha = clamp(0.42 * alpha, 0, 1);
        ctx.fillStyle = B.col;
        ctx.beginPath(); ctx.arc(B.x, B.y, maxR * 0.72, 0, TAU); ctx.fill();
      }
      const coreA = Math.pow(1 - e, 2.2);
      if (coreA > 0.01) {
        ctx.globalAlpha = clamp(coreA, 0, 1);
        ctx.fillStyle = '#fffdf2';
        ctx.beginPath();
        ctx.arc(B.x, B.y, Math.max(2, B.r * 0.25 * (1 - 0.55 * e)), 0, TAU);
        ctx.fill();
      }
      if (e < 0.35) {
        const sf = Math.pow(1 - e / 0.35, 1.5);
        ctx.globalAlpha = clamp(0.92 * sf, 0, 1);
        ctx.strokeStyle = '#fff6d2';
        ctx.lineWidth = Math.max(1.5, 3.2 * sf);
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let k = 0; k < 9; k++) {
          const a = k / 9 * TAU + (rnd(k, B.seed + 201) - 0.5) * 0.25;
          const r0 = B.r * (0.18 + 0.16 * eb);
          const r1 = B.r * (0.62 + 0.52 * rnd(k, B.seed + 202)) * eb;
          ctx.moveTo(B.x + Math.cos(a) * r0, B.y + Math.sin(a) * r0);
          ctx.lineTo(B.x + Math.cos(a) * r1, B.y + Math.sin(a) * r1 * 0.9);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    /* 冲击波双环：外环像素块 + 淡光晕，内环虚线 */
    for (let bi = 0; bi < list.length; bi++) {
      const B = list[bi];
      const ring1 = B.r * (0.24 + 1.06 * eb);
      const a1 = Math.pow(1 - e, 1.05) * 0.92;
      const ring2 = B.r * (0.10 + 0.82 * easeOutCubic(clamp((e - 0.08) / 0.92, 0, 1)));
      const a2 = Math.pow(1 - e, 1.35) * 0.58;
      if (a1 > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp(a1 * 0.30, 0, 1);
        ctx.strokeStyle = B.col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(B.x, B.y, ring1, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      drawPixelRing(ctx, B.x, B.y, ring1, B.col, a1, Math.max(2, Math.round(4.2 * (1 - 0.5 * e))), false);
      if (e > 0.06) drawPixelRing(ctx, B.x, B.y, ring2, '#fff1c2', a2, 2, true);
    }

    /* 火花、碎屑与重块 */
    for (let bi = 0; bi < list.length; bi++) {
      const B = list[bi];
      const fade = Math.pow(1 - e, 1.15) * 0.95;
      if (fade > 0.008) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 18; k++) {
          const a = rnd(k, B.seed + 301) * TAU;
          const sp = 0.45 + rnd(k, B.seed + 302) * 0.85;
          const dist = B.r * (0.24 + 0.96 * eb) * sp;
          const px = B.x + Math.cos(a) * dist * 1.05;
          const py = B.y + Math.sin(a) * dist * 0.78 - 20 * Math.sin(Math.PI * e) * (0.4 + rnd(k, B.seed + 303)) + 22 * e * e;
          if (px < -10 || px > WIDTH + 10 || py < -10 || py > HEIGHT + 10) continue;
          const col = k % 3 === 0 ? '#fff7d6' : (k % 3 === 1 ? B.col : pal.spark);
          ctx.globalAlpha = clamp(fade, 0, 1);
          ctx.fillStyle = col;
          const sz = k % 4 === 0 ? 3 : 2;
          ctx.fillRect(Math.round(px - sz / 2), Math.round(py - sz / 2), sz, sz);
          if (k % 2 === 0) {
            ctx.globalAlpha = clamp(fade * 0.45, 0, 1);
            ctx.fillRect(Math.round(px - Math.cos(a) * 3), Math.round(py - Math.sin(a) * 3 - 1), 2, 2);
          }
        }
        ctx.restore();
      }
      ctx.save();
      for (let k = 0; k < 7; k++) {
        const a = -Math.PI * (0.15 + 0.70 * rnd(k, B.seed + 411));
        const sp = B.r * (0.9 + 1.0 * rnd(k, B.seed + 412));
        const vx = Math.cos(a) * sp, vy = Math.sin(a) * sp;
        let px = B.x + vx * e * 1.12;
        let py = B.y + vy * e * 1.02 + B.r * 2.35 * e * e;
        const gy = groundYFromH(b && b.h, clamp(px, 0, WIDTH - 1));
        if (py > gy + 2) py = gy + 2;
        if (px < -8 || px > WIDTH + 8 || py < -8 || py > HEIGHT + 8) continue;
        const sz = 2 + Math.floor(rnd(k, B.seed + 413) * 3);
        ctx.globalAlpha = clamp(1.15 - e * 1.1, 0, 1);
        ctx.fillStyle = pal.debris[k % pal.debris.length];
        ctx.fillRect(Math.round(px - sz / 2), Math.round(py - sz), sz, sz + 1);
        ctx.fillStyle = 'rgba(255,240,215,0.28)';
        ctx.fillRect(Math.round(px - sz / 2), Math.round(py - sz), sz, 1);
      }
      ctx.restore();
    }
  }

  function drawEvents(ctx, events, e, pal) {
    if (!Array.isArray(events) || e >= 0.999) return;
    const arr = [];
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!ev) continue;
      const text = String(ev.text == null ? '' : ev.text).trim();
      if (!text) continue;
      const x = Number(ev.x), y = Number(ev.y);
      if (!isFinite(x) || !isFinite(y)) continue;
      const col = safeColor(ev.color, '#fff3c4');
      const w = textWidth(ctx, text, 22, true);
      arr.push({ x: x, y: y, text: text, col: col, w: w, ox: 0, oy: 0 });
    }
    for (let i = 0; i < arr.length; i++) {
      let tries = 0;
      while (tries < 7) {
        let coll = false;
        for (let j = 0; j < i; j++) {
          const dx = Math.abs((arr[i].x + arr[i].ox) - (arr[j].x + arr[j].ox));
          const dy = Math.abs((arr[i].y + arr[i].oy) - (arr[j].y + arr[j].oy));
          if (dx < (arr[i].w + arr[j].w) / 2 + 12 && dy < 26) { coll = true; break; }
        }
        if (!coll) break;
        arr[i].oy -= 28;
        tries++;
      }
    }
    ctx.save();
    for (let i = 0; i < arr.length; i++) {
      const ev = arr[i];
      const delay = Math.min(0.09, i * 0.018);
      const ee = clamp((e - delay) / (1 - delay), 0, 1);
      if (ee <= 0) continue;
      const pop = smooth01(clamp(ee / 0.18, 0, 1));
      const rise = easeOutCubic(ee) * 30;
      const alpha = smooth01(clamp(ee / 0.10, 0, 1)) * (1 - smooth01(clamp((ee - 0.72) / 0.28, 0, 1)));
      if (alpha <= 0.01) continue;
      const size = Math.round(19 + 5 * pop);
      const px = clamp(ev.x + ev.ox, 16 + ev.w / 2, WIDTH - 16 - ev.w / 2);
      const py = Math.max(20, ev.y + ev.oy - rise);
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      if (cssLuma(ev.col) < 0.46) {
        const w = textWidth(ctx, ev.text, size, true) + 18;
        const h = size + 12;
        roundRectPath(ctx, px - w / 2 + 1, py - h / 2 + 2, w, h, 8);
        ctx.fillStyle = 'rgba(5,14,26,0.45)'; ctx.fill();
        roundRectPath(ctx, px - w / 2, py - h / 2, w, h, 8);
        ctx.fillStyle = '#091827'; ctx.fill();
        roundRectPath(ctx, px - w / 2 + 2, py - h / 2 + 2, w - 4, h - 4, 6);
        ctx.fillStyle = '#fff7dd'; ctx.fill();
        setFont(ctx, size, true);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = ev.col;
        ctx.fillText(ev.text, px, py + 0.5);
      } else {
        drawOutlinedText(ctx, ev.text, px, py + 0.5, size, true, ev.col, 'rgba(8,19,34,0.94)', 5, 'center');
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawDirectTerrain(ctx, b, style, pal) {
    ctx.save();
    for (let x = 0; x < WIDTH; x++) {
      const y = Math.round(groundYFromH(b && b.h, x));
      ctx.fillStyle = pal.layers[2][0];
      ctx.fillRect(x, y, 1, HEIGHT - y);
      ctx.fillStyle = pal.grassSets.normal[1];
      ctx.fillRect(x, y, 1, 2);
      ctx.fillStyle = pal.grassSets.normal[2];
      ctx.fillRect(x, y + 2, 1, 2);
    }
    ctx.fillStyle = pal.bed1;
    ctx.fillRect(0, BEDROCK_Y, WIDTH, HEIGHT - BEDROCK_Y);
    for (let bx = -70; bx < WIDTH + 90; bx += 56) {
      ctx.beginPath();
      ctx.moveTo(bx, BEDROCK_Y); ctx.lineTo(bx + 22, BEDROCK_Y);
      ctx.lineTo(bx + 8, HEIGHT); ctx.lineTo(bx - 14, HEIGHT); ctx.closePath();
      ctx.fillStyle = pal.bed2; ctx.fill();
    }
    ctx.fillStyle = pal.bedSeam;
    ctx.fillRect(0, BEDROCK_Y, WIDTH, 3);
    ctx.restore();
  }

  /* 绘制入口：W.Field.draw(ctx, r, b, t, opt) */
  function draw(ctx, r, b, t, opt = {}) {
    if (!ctx) return;
    opt = opt || {};
    b = b || {};
    const style = clamp(Math.floor(num(r && r.node && r.node.style, 0)), 0, 2);
    const pal = PAL[style];
    const time = num(t, 0);
    const units = Array.isArray(b.units) ? b.units : [];
    const shot = opt.shot || null;
    const prog = clamp(num(opt.progress, 0), 0, 1);
    const isFlight = !!shot && prog < FLIGHT;
    const q = isFlight ? clamp(prog / FLIGHT, 0, 1) : 0;
    const isExpl = !!shot && prog >= FLIGHT;
    const e = isExpl ? clamp((prog - FLIGHT) / (1 - FLIGHT), 0, 1) : 0;
    const activeU = findActiveUnit(b, units);
    const actorU = shot ? findUnitByRef(units, shot.actor) : null;
    const hitSet = isExpl ? buildHitSet(shot) : EMPTY_SET;
    const seed = decorSeed(r, b, style);
    const wind = num(b.wind, 0);

    let shx = 0, shy = 0;
    if (isExpl && opt.shake !== false && e < 0.62) {
      const amp = 9 * Math.pow(1 - e / 0.62, 1.55);
      shx = Math.sin(time * 97 + 1.3) * amp * 0.82 + Math.sin(time * 43 + 0.4) * amp * 0.18;
      shy = Math.cos(time * 83 + 0.7) * amp * 0.62;
    }

    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);
    ctx.fillStyle = pal.edge;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    if (shx !== 0 || shy !== 0) ctx.translate(shx, shy);

    drawSky(ctx, style, pal, time, seed, 14);

    const meta = getTerrain(style, b, r);
    if (meta) {
      ctx.drawImage(meta.canvas, -CACHE_M, -CACHE_M);
      drawFlowers(ctx, meta, time, wind, pal, style);
    } else {
      drawDirectTerrain(ctx, b, style, pal);
    }

    if (opt.preview) drawPreview(ctx, opt.preview, time);

    let recoil = 0;
    if (isFlight && q < 0.42) recoil = Math.pow(1 - q / 0.42, 1.5);

    drawShadows(ctx, units);
    drawUnits(ctx, units, time, opt, activeU, actorU, isFlight, recoil, hitSet, isExpl, e);
    if (isExpl) drawHitGlows(ctx, units, hitSet, e, pal);

    if (isFlight) drawFlight(ctx, shot, q, time, actorU, units, pal, style);
    if (isExpl) drawExplosion(ctx, shot, e, time, pal, style, b);

    drawLabels(ctx, b, units, activeU, time);

    if (isFlight) drawOutIndicators(ctx, shot, q, time, pal);
    if (isExpl) drawEvents(ctx, shot.events, e, pal);

    ctx.restore();
  }

  W.Field = { draw: draw };
})();
