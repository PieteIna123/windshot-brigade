(function () {
  'use strict';
  const W = globalThis.WG ||= {};

  const SCREEN_W = 1200;
  const SCREEN_H = 540;
  const WORLD_WIDTH_OLD = SCREEN_W;
  const WORLD_WIDTH_WIDE = 1440;
  const HEIGHT = SCREEN_H;
  const BEDROCK_Y = 512;
  const CACHE_M = 10;
  const FLIGHT = 0.65;
  const TAU = Math.PI * 2;
  const FONT = '"Microsoft YaHei UI","Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function num(v, fb) { const n = Number(v); return isFinite(n) ? n : fb; }
  function worldWidthOf(b) {
    const h = b && b.h;
    return h && h.length === WORLD_WIDTH_WIDE ? WORLD_WIDTH_WIDE : WORLD_WIDTH_OLD;
  }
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

  const drawing = {
    HEIGHT, SCREEN_W, TAU, createCanvas, fillEllipse, fillPoly, rgba, rnd, wrap,
    BEDROCK_Y, CACHE_M, PAL, WORLD_WIDTH_OLD, clamp, fbm1, lerp, num,
    worldWidthOf, drawOutlinedText, roundRectPath, setFont, textWidth, cssLuma,
    easeOutCubic, safeColor, smooth01
  };
  const { drawSky } = W.FieldParts.sky(drawing);
  const terrain = W.FieldParts.terrain(drawing);
  const { decorSeed, getTerrain, drawFlowers, drawDirectTerrain } = terrain;
  const units = W.FieldParts.units(drawing);
  const {
    findActiveUnit, findUnitByRef, EMPTY_SET, drawPreview, drawShadows,
    drawUnits, drawHitGlows, drawLabels, activeLabel
  } = units;
  const {
    flightPoint, buildHitSet, drawFlight, drawExplosion, drawOutIndicators,
    drawEvents
  } = W.FieldParts.shot({ drawing, terrain, units });

  /* ---------- 镜头视图：只做显示映射，不改变 1200×540 战场坐标 ---------- */
  function normalizeView(view, fallbackWorldWidth) {
    const rawW = view && view.worldWidth !== undefined && view.worldWidth !== null
      ? Number(view.worldWidth)
      : Number(fallbackWorldWidth);
    const worldW = rawW === WORLD_WIDTH_WIDE ? WORLD_WIDTH_WIDE : WORLD_WIDTH_OLD;
    const minZoom = SCREEN_W / worldW;
    const rawZoom = num(view && view.zoom, minZoom);
    const zoom = clamp(rawZoom, minZoom, 4);
    const vw = SCREEN_W / zoom;
    const vh = HEIGHT / zoom;
    const maxX = Math.max(0, worldW - vw);
    const minY = -4 * HEIGHT;
    const maxY = Math.max(0, HEIGHT - vh);
    return {
      x: clamp(num(view && view.x, 0), 0, maxX),
      y: clamp(num(view && view.y, 0), minY, maxY),
      zoom: zoom,
      width: vw,
      height: vh,
      worldWidth: worldW
    };
  }

  function projectPoint(x, y, view) {
    const v = normalizeView(view);
    return {
      x: (num(x, 0) - v.x) * v.zoom,
      y: (num(y, 0) - v.y) * v.zoom,
      zoom: v.zoom
    };
  }

  function unprojectPoint(x, y, view) {
    const v = normalizeView(view);
    return {
      x: v.x + num(x, 0) / v.zoom,
      y: v.y + num(y, 0) / v.zoom,
      zoom: v.zoom
    };
  }

  /* 绘制入口：W.Field.draw(ctx, r, b, t, opt) */
  function draw(ctx, r, b, t, opt = {}) {
    if (!ctx) return;
    opt = opt || {};
    b = b || {};
    const ww = worldWidthOf(b);
    const rawView = opt.view && typeof opt.view === 'object' ? opt.view : null;
    const view = normalizeView(rawView ? {
      x: rawView.x, y: rawView.y, zoom: rawView.zoom, worldWidth: ww
    } : { worldWidth: ww }, ww);
    const style = clamp(Math.floor(num(r && r.node && r.node.style, 0)), 0, 2);
    const pal = PAL[style];
    const time = num(t, 0);
    const units = Array.isArray(b.units) ? b.units : [];
    const shot = opt.shot || null;
    const prog = clamp(num(opt.progress, 0), 0, 1);
    const isFlight = !!shot && prog < FLIGHT;
    const q = isFlight ? clamp(prog / FLIGHT, 0, 1) : 0;
    const isExpl = !!shot && !shot.plane && prog >= FLIGHT;
    const e = isExpl ? clamp((prog - FLIGHT) / (1 - FLIGHT), 0, 1) : 0;
    const activeU = findActiveUnit(b, units);
    const actorU = shot ? findUnitByRef(units, shot.actor) : null;
    const hitSet = isExpl ? buildHitSet(shot) : EMPTY_SET;
    const seed = decorSeed(r, b, style);
    const wind = num(b.wind, 0);
    const focusT = smooth01(clamp((view.zoom - 1) / 1, 0, 1));
    const labelScale = 1 - 0.3 * focusT;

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
    ctx.fillRect(0, 0, SCREEN_W, HEIGHT);
    if (view.zoom !== 1 || view.x !== 0 || view.y !== 0) {
      ctx.translate(-view.x * view.zoom, -view.y * view.zoom);
      ctx.scale(view.zoom, view.zoom);
    }
    if (shx !== 0 || shy !== 0) ctx.translate(shx, shy);

    drawSky(ctx, style, pal, time, seed, 14, ww, view.y, view.height);

    const meta = getTerrain(style, b, r);
    if (meta) {
      ctx.drawImage(meta.canvas, -CACHE_M, -CACHE_M);
      drawFlowers(ctx, meta, time, wind, pal, style);
    } else {
      drawDirectTerrain(ctx, b, style, pal, ww);
    }

    if (opt.preview) drawPreview(ctx, opt.preview, time, ww);

    let recoil = 0;
    if (isFlight && !shot.plane && q < 0.42) recoil = Math.pow(1 - q / 0.42, 1.5);

    drawShadows(ctx, units, ww);
    drawUnits(ctx, units, time, opt, activeU, actorU, isFlight, recoil, hitSet, isExpl, e, ww);
    if (isExpl) drawHitGlows(ctx, units, hitSet, e, pal, ww);

    if (isFlight) drawFlight(ctx, shot, q, time, actorU, units, pal, style, ww);
    if (isExpl) {
      const color = {gun:'#ffb339', guard:'#6de4ff', medic:'#64edb7'}[actorU?.job] || '#ff785e';
      drawExplosion(ctx, shot, e, time, pal, style, b, ww, opt.reduced ? null : color);
    }

    drawLabels(ctx, b, units, activeU, time, ww, labelScale, opt.reduced,
      Math.max(0, view.x - shx), Math.min(ww, view.x + view.width - shx));

    if (isExpl) drawEvents(ctx, shot.events, e, pal, ww);

    ctx.restore();
    if (isFlight) drawOutIndicators(ctx, shot, q, opt.reduced ? 0 : time, view, SCREEN_W);
  }

  W.Field = {
    flightPoint,
    draw: draw,
    normalizeView: normalizeView,
    project: projectPoint,
    unproject: unprojectPoint,
    activeLabel: activeLabel
  };
})();
