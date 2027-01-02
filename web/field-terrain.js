(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.FieldParts ||= {};

  W.FieldParts.terrain = function createTerrain(drawing) {
    const {
      BEDROCK_Y, CACHE_M, HEIGHT, PAL, TAU, WORLD_WIDTH_OLD, clamp, createCanvas,
      fbm1, fillEllipse, fillPoly, lerp, num, rgba, rnd, worldWidthOf
    } = drawing;

    /* ---------- 地形缓存（内容签名变化才重建，炮击/读档自动刷新） ---------- */
    const terrainCaches = Object.create(null);

    function groundYFromH(h, x, ww) {
      if (!h || !h.length) return 430;
      const n = h.length;
      const worldW = Math.max(1, num(ww, WORLD_WIDTH_OLD));
      let xi = 0;
      if (n > 1) xi = Math.round(clamp(x, 0, worldW - 1) * (n - 1) / (worldW - 1));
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

    function terrainSignature(h, ww) {
      let hash = 2166136261 >>> 0;
      for (let x = 0; x < ww; x++) {
        const v = Math.round(groundYFromH(h, x, ww) * 16) | 0;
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

    function alignAwayFromSigns(x, signs, gap, ww) {
      let px = x;
      for (let i = 0; i < signs.length; i++) {
        if (Math.abs(px - signs[i]) < gap) {
          px = px < signs[i] ? signs[i] - gap : signs[i] + gap;
        }
      }
      return clamp(px, 24, ww - 24);
    }

    function signPositions(style, ww) {
      const shift = Math.max(0, (ww - WORLD_WIDTH_OLD) / 2);
      return [
        ([124, 140, 120][style] || 124) + shift,
        ([1082, 1064, 1086][style] || 1082) + shift
      ];
    }

    function terrainClipPath(c, gy, ww) {
      c.beginPath();
      c.moveTo(0, HEIGHT);
      c.lineTo(0, gy[0]);
      for (let x = 1; x < ww; x++) c.lineTo(x, gy[x]);
      c.lineTo(ww, gy[ww - 1]);
      c.lineTo(ww, HEIGHT);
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

    function buildFlowerList(gy, pal, seed, style, signs, ww) {
      const arr = [];
      const clusters = 9;
      for (let k = 0; k < clusters; k++) {
        let fx = ((k + 0.5 + (rnd(k, seed + 901) - 0.5) * 0.42) / clusters) * ww;
        fx = alignAwayFromSigns(fx, signs, 30, ww);
        const count = 1 + Math.floor(rnd(k, seed + 902) * 3);
        for (let j = 0; j < count; j++) {
          let x = Math.round(fx + (j === 0 ? 0 : (rnd(k * 13 + j, seed + 903) - 0.5) * 24));
          x = clamp(x, 18, ww - 18);
          const xi = clamp(x, 0, ww - 1);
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

    function buildTerrain(style, h, seed, ww) {
      const cv = createCanvas(ww + CACHE_M * 2, HEIGHT + CACHE_M * 2);
      if (!cv) return null;
      const c = cv.getContext('2d');
      if (!c) return null;
      const pal = PAL[style];
      const gy = new Array(ww);
      for (let x = 0; x < ww; x++) gy[x] = Math.round(groundYFromH(h, x, ww));
      const signs = signPositions(style, ww);

      c.save();
      c.translate(CACHE_M, CACHE_M);

      let baseGrad = null;
      try {
        baseGrad = c.createLinearGradient(0, 190, 0, HEIGHT);
        for (let i = 0; i < pal.baseGrad.length; i++) baseGrad.addColorStop(pal.baseGrad[i][0], pal.baseGrad[i][1]);
      } catch (e) { baseGrad = null; }

      for (let x = 0; x < ww; x++) {
        c.fillStyle = baseGrad || pal.rock[2];
        c.fillRect(x, gy[x], 1, HEIGHT - gy[x]);
      }

      c.save();
      terrainClipPath(c, gy, ww);
      c.clip();

      c.fillStyle = pal.bed1;
      c.fillRect(0, BEDROCK_Y, ww, HEIGHT - BEDROCK_Y);
      const pitch = 56, bandW = 22, slant = 14;
      for (let bx = -70; bx < ww + 90; bx += pitch) {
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
      c.fillRect(0, BEDROCK_Y, ww, 3);
      c.fillStyle = rgba(pal.bedHi, 0.72);
      c.fillRect(0, BEDROCK_Y + 3, ww, 1);
      c.fillStyle = pal.bed2;
      c.fillRect(0, 526, ww, 3);
      c.fillStyle = rgba(pal.bedHi, 0.28);
      c.fillRect(0, 529, ww, 1);
      c.fillStyle = pal.bed2;
      c.fillRect(0, 536, ww, 4);
      for (let j = 0; j < 7; j++) {
        const jx = Math.floor((j + 0.5 + (rnd(j, seed + 41) - 0.5) * 0.35) * ww / 7);
        c.fillStyle = pal.bedSeam;
        c.fillRect(jx, BEDROCK_Y, 2, HEIGHT - BEDROCK_Y);
        c.fillStyle = rgba(pal.bedHi, 0.30);
        c.fillRect(jx + 2, BEDROCK_Y + 5, 1, HEIGHT - BEDROCK_Y - 7);
      }
      c.restore();

      for (let x = 0; x < ww; x++) {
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
        const slope = (gy[Math.min(ww - 1, x + 1)] - gy[Math.max(0, x - 1)]) * 0.5;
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
      terrainClipPath(c, gy, ww);
      c.clip();

      /* 大片土色沉积，不做满屏随机噪点 */
      for (let i = 0; i < 8; i++) {
        const fx = (0.06 + i * 0.123 + (rnd(i, seed + 801) - 0.5) * 0.06) * ww;
        const xi = clamp(Math.round(fx), 0, ww - 1);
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
        let cx = Math.round((0.07 + i * 0.138 + (rnd(i, seed + 821) - 0.5) * 0.05) * ww);
        let cy = gy[clamp(cx, 0, ww - 1)] + 5;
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
        const cx = clamp(Math.round(((i + 0.5 + (rnd(i, seed + 831) - 0.5) * 0.66) / 14) * ww), 16, ww - 16);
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
        const bx = ((0.08 + i * 0.135 + (rnd(i, seed + 841) - 0.5) * 0.05) * ww);
        const xi = clamp(Math.round(bx), 0, ww - 1);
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
        const gx = ((i + 0.5 + (rnd(i, seed + 851) - 0.5) * 0.62) / 11) * ww;
        const xi = clamp(Math.round(gx), 0, ww - 1);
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
        let ox = Math.round((0.25 + i * 0.285 + (rnd(i, seed + 861) - 0.5) * 0.055) * ww);
        ox = alignAwayFromSigns(ox, signs, 44, ww);
        const by = gy[clamp(ox, 0, ww - 1)];
        const rx = 11 + rnd(i, seed + 862) * 8;
        const ry = 6 + rnd(i, seed + 863) * 4;
        drawPixelRock(c, ox, by - ry * 0.46 + 2, rx, ry, pal, i * 41 + 19, false);
      }

      /* 散落在草面上的半埋碎砖 */
      for (let i = 0; i < 3; i++) {
        let bx = Math.round((0.30 + i * 0.19 + (rnd(i, seed + 865) - 0.5) * 0.05) * ww);
        bx = alignAwayFromSigns(bx, signs, 40, ww);
        const by = gy[clamp(bx, 0, ww - 1)] - 1;
        fillEllipse(c, bx + 2, by + 2, 10, 2.4, 'rgba(8,18,30,0.24)');
        drawBrick(c, bx, by, 10 + rnd(i, seed + 866) * 5, 4.6 + rnd(i, seed + 867) * 2.2, (rnd(i, seed + 868) - 0.5) * 0.55, pal, seed + i * 7);
      }

      /* 稀有矿石晶簇 */
      const crystalFracs = [0.155, 0.355, 0.555, 0.775, 0.925];
      for (let i = 0; i < crystalFracs.length; i++) {
        let cx = Math.round((crystalFracs[i] + (rnd(i, seed + 871) - 0.5) * 0.032) * ww);
        cx = alignAwayFromSigns(cx, signs, 44, ww);
        const xi = clamp(cx, 0, ww - 1);
        const depth = 13 + rnd(i, seed + 872) * 10;
        let baseY = gy[xi] + depth;
        if (baseY > BEDROCK_Y - 3) baseY = BEDROCK_Y - 3;
        const scale = 0.84 + rnd(i, seed + 873) * 0.34;
        if (i === 3) {
          c.fillStyle = rgba(pal.crystal[1], 0.85);
          for (let f = 0; f < 4; f++) {
            const fx = Math.round(cx - 22 + f * 13 + rnd(f, seed + 874) * 5);
            const fy = Math.round(gy[clamp(fx, 0, ww - 1)] + 11 + rnd(f, seed + 875) * 12);
            c.fillRect(fx, fy, 2, 2);
          }
        }
        drawCrystalCluster(c, cx, baseY, scale, pal, seed + i * 17);
      }

      /* 木制路牌：主路牌 + 远处小标桩 */
      drawSignpost(c, signs[0], gy[clamp(signs[0], 0, ww - 1)], pal, style, false, 1);
      drawSignpost(c, signs[1], gy[clamp(signs[1], 0, ww - 1)], pal, style, true, 0);

      /* 静态草簇 */
      let tx = 10 + Math.floor(rnd(0, seed + 881) * 14);
      let idx = 0;
      while (tx < ww - 10 && idx < 58) {
        let nearSign = false;
        for (let s = 0; s < signs.length; s++) if (Math.abs(tx - signs[s]) < 15) nearSign = true;
        if (!nearSign) {
          const baseY = gy[clamp(Math.round(tx), 0, ww - 1)];
          drawGrassTuft(c, tx, baseY, pal, idx * 7 + 3);
        }
        tx += 18 + Math.floor(rnd(idx, seed + 882) * 22);
        idx++;
      }

      c.restore();

      try {
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.drawImage(cv, CACHE_M, CACHE_M + HEIGHT - 1, ww, 1, CACHE_M, CACHE_M + HEIGHT, ww, CACHE_M);
        c.drawImage(cv, CACHE_M, 0, 1, HEIGHT + CACHE_M * 2, 0, 0, CACHE_M, HEIGHT + CACHE_M * 2);
        c.drawImage(cv, CACHE_M + ww - 1, 0, 1, HEIGHT + CACHE_M * 2, CACHE_M + ww, 0, CACHE_M, HEIGHT + CACHE_M * 2);
      } catch (e) { /* 忽略边缘扩展失败 */ }

      const flowers = buildFlowerList(gy, pal, seed, style, signs, ww);
      return { canvas: cv, gy: gy, flowers: flowers, style: style, seed: seed, width: ww };
    }

    function getTerrain(style, b, r) {
      const ww = worldWidthOf(b);
      const h = b && b.h;
      const seed = decorSeed(r, b, style);
      const key = ww + '|' + seed + '|' + terrainSignature(h, ww);
      const slotKey = style + '|' + ww;
      const slot = terrainCaches[slotKey];
      if (slot && slot.key === key) return slot.meta;
      const meta = buildTerrain(style, h, seed, ww);
      terrainCaches[slotKey] = { key: key, meta: meta };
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

    function drawDirectTerrain(ctx, b, style, pal, ww) {
      ctx.save();
      for (let x = 0; x < ww; x++) {
        const y = Math.round(groundYFromH(b && b.h, x, ww));
        ctx.fillStyle = pal.layers[2][0];
        ctx.fillRect(x, y, 1, HEIGHT - y);
        ctx.fillStyle = pal.grassSets.normal[1];
        ctx.fillRect(x, y, 1, 2);
        ctx.fillStyle = pal.grassSets.normal[2];
        ctx.fillRect(x, y + 2, 1, 2);
      }
      ctx.fillStyle = pal.bed1;
      ctx.fillRect(0, BEDROCK_Y, ww, HEIGHT - BEDROCK_Y);
      for (let bx = -70; bx < ww + 90; bx += 56) {
        ctx.beginPath();
        ctx.moveTo(bx, BEDROCK_Y); ctx.lineTo(bx + 22, BEDROCK_Y);
        ctx.lineTo(bx + 8, HEIGHT); ctx.lineTo(bx - 14, HEIGHT); ctx.closePath();
        ctx.fillStyle = pal.bed2; ctx.fill();
      }
      ctx.fillStyle = pal.bedSeam;
      ctx.fillRect(0, BEDROCK_Y, ww, 3);
      ctx.restore();
    }

    return { groundYFromH, decorSeed, getTerrain, drawFlowers, drawDirectTerrain };
  };
})();
