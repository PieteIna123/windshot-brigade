(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.FieldParts ||= {};

  W.FieldParts.sky = function createSky(drawing) {
    const { HEIGHT, SCREEN_W, TAU, createCanvas, fillEllipse, fillPoly, rgba, rnd, wrap } = drawing;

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
      const cv = createCanvas(SCREEN_W, HEIGHT);
      if (!cv) return null;
      const c = cv.getContext('2d');
      if (!c) return null;
      const g = c.createLinearGradient(0, 0, 0, HEIGHT);
      for (let i = 0; i < pal.skyFallback.length; i++) g.addColorStop(pal.skyFallback[i][0], pal.skyFallback[i][1]);
      c.fillStyle = g;
      c.fillRect(0, 0, SCREEN_W, HEIGHT);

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
        c.fillStyle = '#3aa9c8'; c.fillRect(0, 302, SCREEN_W, HEIGHT - 302);
        c.fillStyle = '#58bfd6'; c.fillRect(0, 302, SCREEN_W, 10);
        for (let i = 0; i < 16; i++) {
          const gx = rnd(i, 811) * SCREEN_W, gy = 316 + rnd(i, 812) * 64;
          c.fillStyle = i % 2 ? 'rgba(230,255,250,0.55)' : 'rgba(22,120,158,0.35)';
          c.fillRect(Math.round(gx), Math.round(gy), 14 + Math.floor(rnd(i, 813) * 30), 2);
        }
        fillPoly(c, [[0, 310], [70, 286], [150, 270], [232, 292], [310, 304], [310, 340], [0, 340]], '#247f9c');
        fillPoly(c, [[78, 286], [150, 270], [196, 280], [136, 284], [102, 296]], '#3996ad');
        fillPoly(c, [[900, 312], [978, 282], [1042, 262], [1118, 288], [1200, 300], [1200, 344], [900, 344]], '#226f8f');
        fillPoly(c, [[1002, 276], [1042, 262], [1088, 276], [1044, 282]], '#3b92a8');
        c.fillStyle = 'rgba(255,244,205,0.32)'; c.fillRect(0, 330, SCREEN_W, 42);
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
        c.fillStyle = '#382049'; c.fillRect(0, 432, SCREEN_W, HEIGHT - 432);
        drawTinyBalloon(c, 842, 130, 1.0, '#ffb347', '#7a3558', 0.86);
        drawTinyBalloon(c, 1012, 188, 0.72, '#ff7a62', '#5a2a55', 0.78);
        drawTinyBalloon(c, 692, 98, 0.55, '#f6d365', '#5a2a55', 0.68);
        c.fillStyle = 'rgba(255,205,130,0.18)'; c.fillRect(0, 320, SCREEN_W, 80);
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
          const sx = Math.floor(rnd(i, 921) * SCREEN_W), sy = Math.floor(8 + rnd(i, 922) * 300);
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

    function drawAirDecor(ctx, style, pal, t, seed, ww) {
      ctx.save();
      if (style === 0) {
        for (let k = 0; k < 3; k++) {
          const w = 120 + k * 30;
          const cx = wrap(80 + k * 390 + t * (2.2 + k * 0.55), -220, ww + 220);
          const cy = 74 + k * 56 + Math.sin(t * 0.12 + k) * 4;
          cloudBlocks(ctx, cx, cy, w, '#fff8e8', 0.22 - k * 0.03);
        }
        for (let k = 0; k < 3; k++) {
          const sp = k === 1 ? -4.8 : (5.2 + k * 1.4);
          const gx = wrap(160 + k * 390 + t * sp, -90, ww + 90);
          const gy = 112 + k * 62 + Math.sin(t * 0.55 + k * 1.7) * 8;
          drawGull(ctx, gx, gy, 0.78 + k * 0.10, t * (3.2 + k * 0.25) + k * 1.4, pal.gull);
        }
      } else if (style === 1) {
        for (let k = 0; k < 4; k++) {
          const w = 180 + k * 42;
          const cx = wrap(100 + k * 330 + t * (1.7 + k * 0.38), -300, ww + 300);
          const cy = 132 + k * 48 + Math.sin(t * 0.16 + k * 1.1) * 5;
          cloudBlocks(ctx, cx, cy, w, k % 2 ? '#ffd0a2' : '#e6a0ae', 0.15 - k * 0.018);
          cloudBlocks(ctx, cx + w * 0.18, cy + 12, w * 0.62, '#7a4b8a', 0.10);
        }
        for (let k = 0; k < 2; k++) {
          const bx = wrap(260 + k * 520 + t * (3.2 + k * 1.1), -70, ww + 70);
          const by = 128 + k * 58 + Math.sin(t * 0.4 + k * 2.1) * 7;
          const cols = k === 0 ? ['#ffbf58', '#91445f'] : ['#ff7d6a', '#6d3762'];
          drawTinyBalloon(ctx, bx, by, 0.82 - k * 0.2, cols[0], cols[1], 0.72);
        }
      } else {
        const starCols = ['#e6f6ff', '#bfe6ff', '#fff2cc', '#aefcf0'];
        for (let i = 0; i < 44; i++) {
          const sx = Math.round(20 + rnd(i, seed + 611) * (ww - 40));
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
          const cx = wrap(180 + k * 560 + t * (1.5 + k * 0.5), -340, ww + 340);
          const cy = 318 + k * 26 + Math.sin(t * 0.11 + k) * 4;
          cloudBlocks(ctx, cx, cy, 280 + k * 40, '#9cb8ff', 0.10);
        }
      }
      ctx.restore();
    }

    function drawSky(ctx, style, pal, t, seed, over, ww, viewY = 0, viewHeight = HEIGHT) {
      const st = skyState(style);
      const img = st.img;
      if (img && img.complete && img.naturalWidth > 0) st.ready = true;
      const src = st.ready && img && img.naturalWidth > 0 ? img : fallbackSky(style, pal);
      // 天空始终按全景覆盖。越过上边界的高抛镜头只平移整张图，避免拉长极光或变焦时起伏。
      const height = HEIGHT * Math.max(1, ww / SCREEN_W);
      const top = Math.min(viewY, Math.max(HEIGHT, viewY + viewHeight) - height);
      const x = -over, y = top - over, w = ww + 2 * over, h = height + 2 * over;
      if (src) {
        ctx.drawImage(src, x, y, w, h);
      } else {
        ctx.fillStyle = pal.skyFallback[pal.skyFallback.length - 1][1];
        try {
          const g = ctx.createLinearGradient(0, y, 0, y + h);
          for (const [offset, color] of pal.skyFallback) g.addColorStop(offset, color);
          ctx.fillStyle = g;
        } catch (e) { /* 无渐变能力时保留底色 */ }
        ctx.fillRect(x, y, w, h);
      }
      drawAirDecor(ctx, style, pal, t, seed, ww);
    }

    return { drawSky };
  };
})();
