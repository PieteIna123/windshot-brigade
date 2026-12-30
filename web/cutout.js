(function () {
  'use strict';

  const W = globalThis.WG ||= {};
  const MAX_OUT_W = 48;
  const MAX_OUT_H = 52;
  const ERROR_TEXT = '无法提取单人小人，请用单人纯色底重画';

  function fail() {
    throw new Error(ERROR_TEXT);
  }

  function medianOf(values) {
    values.sort(function (a, b) { return a - b; });
    const n = values.length;
    if (n === 0) return 0;
    const mid = n >> 1;
    if (n & 1) return values[mid];
    return Math.round((values[mid - 1] + values[mid]) * 0.5);
  }

  function estimateBackground(src, width, height) {
    const stepX = Math.max(1, Math.ceil(width / 320));
    const stepY = Math.max(1, Math.ceil(height / 320));
    const rs = [];
    const gs = [];
    const bs = [];

    function take(x, y) {
      const i = (y * width + x) * 4;
      if (src[i + 3] >= 128) {
        rs.push(src[i]);
        gs.push(src[i + 1]);
        bs.push(src[i + 2]);
      }
    }

    for (let x = 0; x < width; x += stepX) {
      take(x, 0);
      take(x, height - 1);
    }
    for (let y = 0; y < height; y += stepY) {
      take(0, y);
      take(width - 1, y);
    }
    take(0, 0);
    take(width - 1, 0);
    take(0, height - 1);
    take(width - 1, height - 1);

    const n = rs.length;
    if (n < 4) return null;

    const hist = new Int32Array(4096);
    for (let i = 0; i < n; i++) {
      const key = ((rs[i] >> 4) << 8) | ((gs[i] >> 4) << 4) | (bs[i] >> 4);
      hist[key]++;
    }

    const topKeys = [-1, -1, -1, -1, -1];
    const topCounts = [-1, -1, -1, -1, -1];
    for (let k = 0; k < 4096; k++) {
      const c = hist[k];
      if (c === 0) continue;
      for (let t = 0; t < 5; t++) {
        if (c > topCounts[t]) {
          for (let s = 4; s > t; s--) {
            topCounts[s] = topCounts[s - 1];
            topKeys[s] = topKeys[s - 1];
          }
          topCounts[t] = c;
          topKeys[t] = k;
          break;
        }
      }
    }

    const radius2 = 40 * 40;
    let bestScore = -1;
    let cr = 0;
    let cg = 0;
    let cb = 0;
    for (let t = 0; t < 5; t++) {
      const key = topKeys[t];
      if (key < 0) continue;
      const tr = (((key >> 8) & 15) << 4) + 8;
      const tg = (((key >> 4) & 15) << 4) + 8;
      const tb = ((key & 15) << 4) + 8;
      let score = 0;
      for (let i = 0; i < n; i++) {
        const dr = rs[i] - tr;
        const dg = gs[i] - tg;
        const db = bs[i] - tb;
        if (dr * dr + dg * dg + db * db <= radius2) score++;
      }
      if (score > bestScore) {
        bestScore = score;
        cr = tr;
        cg = tg;
        cb = tb;
      }
    }
    if (bestScore <= 0) return null;

    const refine2 = 36 * 36;
    for (let it = 0; it < 2; it++) {
      const ir = [];
      const ig = [];
      const ib = [];
      for (let i = 0; i < n; i++) {
        const dr = rs[i] - cr;
        const dg = gs[i] - cg;
        const db = bs[i] - cb;
        if (dr * dr + dg * dg + db * db <= refine2) {
          ir.push(rs[i]);
          ig.push(gs[i]);
          ib.push(bs[i]);
        }
      }
      if (ir.length < 4) break;
      cr = medianOf(ir);
      cg = medianOf(ig);
      cb = medianOf(ib);
    }

    const dist2s = [];
    const spreadLimit2 = 48 * 48;
    for (let i = 0; i < n; i++) {
      const dr = rs[i] - cr;
      const dg = gs[i] - cg;
      const db = bs[i] - cb;
      const d2 = dr * dr + dg * dg + db * db;
      if (d2 <= spreadLimit2) dist2s.push(d2);
    }
    if (dist2s.length === 0) dist2s.push(0);
    dist2s.sort(function (a, b) { return a - b; });
    const p80 = Math.sqrt(dist2s[Math.min(dist2s.length - 1, Math.floor((dist2s.length - 1) * 0.8))]);

    let tol = Math.round(22 + p80 * 2.2);
    if (tol < 28) tol = 28;
    if (tol > 64) tol = 64;
    let shadowRes = Math.round(12 + p80 * 0.6);
    if (shadowRes < 15) shadowRes = 15;
    if (shadowRes > 22) shadowRes = 22;

    return { r: cr, g: cg, b: cb, tol: tol, shadowRes: shadowRes };
  }

  function cropDirect(src, labels, width, x0, y0, bw, bh) {
    const out = new Uint8ClampedArray(bw * bh * 4);
    for (let y = 0; y < bh; y++) {
      const srow = (y + y0) * width + x0;
      for (let x = 0; x < bw; x++) {
        const sp = srow + x;
        if (labels[sp] !== 0) {
          const si = sp * 4;
          const oi = (y * bw + x) * 4;
          out[oi] = src[si];
          out[oi + 1] = src[si + 1];
          out[oi + 2] = src[si + 2];
          out[oi + 3] = 255;
        }
      }
    }
    return { width: bw, height: bh, data: out };
  }

  function extract(imageData, opts) {
    if (!imageData || typeof imageData !== 'object') fail();

    const width = imageData.width;
    const height = imageData.height;
    const src = imageData.data;

    // 可选输出上限：默认压缩到 48×52；传入 maxW/maxH 可保留原分辨率抠图。
    let limitW = MAX_OUT_W;
    let limitH = MAX_OUT_H;
    if (opts && typeof opts === 'object') {
      const nw = Number(opts.maxW);
      const nh = Number(opts.maxH);
      if (Number.isFinite(nw) && nw >= 8) limitW = Math.min(2048, Math.floor(nw));
      if (Number.isFinite(nh) && nh >= 8) limitH = Math.min(2048, Math.floor(nh));
    }

    if (!Number.isInteger(width) || !Number.isInteger(height)) fail();
    if (width < 8 || height < 8 || width > 4096 || height > 4096) fail();
    const N = width * height;
    if (N > 8388608) fail();
    if (!src || typeof src.length !== 'number' || src.length !== N * 4) fail();

    let alphaLow = 0;
    for (let i = 3; i < src.length; i += 4) {
      if (src[i] < 128) alphaLow++;
    }

    const borderStepX = Math.max(1, Math.ceil(width / 256));
    const borderStepY = Math.max(1, Math.ceil(height / 256));
    let borderTotal = 0;
    let borderTrans = 0;

    for (let x = 0; x < width; x += borderStepX) {
      let i = x * 4;
      borderTotal++;
      if (src[i + 3] < 128) borderTrans++;
      i = ((height - 1) * width + x) * 4;
      borderTotal++;
      if (src[i + 3] < 128) borderTrans++;
    }
    for (let y = 0; y < height; y += borderStepY) {
      let i = (y * width) * 4;
      borderTotal++;
      if (src[i + 3] < 128) borderTrans++;
      i = (y * width + width - 1) * 4;
      borderTotal++;
      if (src[i + 3] < 128) borderTrans++;
    }

    const transparentMode =
      (borderTotal > 0 && borderTrans / borderTotal >= 0.25) ||
      alphaLow / N >= 0.2;

    const bg = new Uint8Array(N);
    const queue = new Int32Array(N);
    const minFg = Math.max(16, Math.floor(N * 0.00005));

    if (transparentMode) {
      let fg = 0;
      for (let p = 0, i = 0; p < N; p++, i += 4) {
        if (src[i + 3] < 128) bg[p] = 1;
        else fg++;
      }
      if (fg === 0 || fg < minFg) fail();
    } else {
      const info = estimateBackground(src, width, height);
      if (!info) fail();

      const br = info.r;
      const bgc = info.g;
      const bb = info.b;
      const tol2 = info.tol * info.tol;
      const bgNorm = br * br + bgc * bgc + bb * bb;
      const shadowEnabled = bgNorm >= 1500;
      const kMinNum = bgNorm * 0.62;
      const kMaxNum = bgNorm * 1.03;
      const bgNormShadowRes2 = bgNorm * info.shadowRes * info.shadowRes;

      function isShadowRaw(r, g, b) {
        if (!shadowEnabled) return false;
        const num = r * br + g * bgc + b * bb;
        if (num < kMinNum || num > kMaxNum) return false;
        const c2 = r * r + g * g + b * b;
        return bgNorm * c2 - num * num <= bgNormShadowRes2;
      }

      let coreMinY = height;
      let coreMaxY = -1;
      for (let y = 0; y < height; y++) {
        const row = y * width;
        for (let x = 0; x < width; x++) {
          const p = row + x;
          const i = p * 4;
          if (src[i + 3] < 128) continue;
          const r = src[i];
          const g = src[i + 1];
          const b = src[i + 2];
          const dr = r - br;
          const dg = g - bgc;
          const db = b - bb;
          if (dr * dr + dg * dg + db * db <= tol2) continue;
          if (isShadowRaw(r, g, b)) continue;
          if (y < coreMinY) coreMinY = y;
          if (y > coreMaxY) coreMaxY = y;
        }
      }

      let shadowMinY = height;
      if (coreMaxY >= 0) {
        const coreH = coreMaxY - coreMinY + 1;
        let band = Math.round(coreH * 0.06);
        if (band < 4) band = 4;
        if (band > 28) band = 28;
        shadowMinY = coreMaxY - band;
        if (shadowMinY < 0) shadowMinY = 0;
      }

      function isBgCandidate(r, g, b, y) {
        const dr = r - br;
        const dg = g - bgc;
        const db = b - bb;
        if (dr * dr + dg * dg + db * db <= tol2) return true;
        if (y >= shadowMinY) return isShadowRaw(r, g, b);
        return false;
      }

      let bgCount = 0;
      let tail = 0;

      function seedPixel(p, y) {
        if (bg[p] !== 0) return;
        const i = p * 4;
        if (src[i + 3] < 128 || isBgCandidate(src[i], src[i + 1], src[i + 2], y)) {
          bg[p] = 1;
          queue[tail++] = p;
          bgCount++;
        }
      }

      const bottomRow = (height - 1) * width;
      for (let x = 0; x < width; x++) {
        seedPixel(x, 0);
        seedPixel(bottomRow + x, height - 1);
      }
      for (let y = 0; y < height; y++) {
        const row = y * width;
        seedPixel(row, y);
        seedPixel(row + width - 1, y);
      }

      let head = 0;
      while (head < tail) {
        const p = queue[head++];
        const py = (p / width) | 0;
        const px = p - py * width;

        if (px > 0) {
          const n = p - 1;
          if (bg[n] === 0) {
            const i = n * 4;
            if (src[i + 3] < 128 || isBgCandidate(src[i], src[i + 1], src[i + 2], py)) {
              bg[n] = 1;
              queue[tail++] = n;
              bgCount++;
            }
          }
        }
        if (px < width - 1) {
          const n = p + 1;
          if (bg[n] === 0) {
            const i = n * 4;
            if (src[i + 3] < 128 || isBgCandidate(src[i], src[i + 1], src[i + 2], py)) {
              bg[n] = 1;
              queue[tail++] = n;
              bgCount++;
            }
          }
        }
        if (py > 0) {
          const n = p - width;
          if (bg[n] === 0) {
            const i = n * 4;
            if (src[i + 3] < 128 || isBgCandidate(src[i], src[i + 1], src[i + 2], py - 1)) {
              bg[n] = 1;
              queue[tail++] = n;
              bgCount++;
            }
          }
        }
        if (py < height - 1) {
          const n = p + width;
          if (bg[n] === 0) {
            const i = n * 4;
            if (src[i + 3] < 128 || isBgCandidate(src[i], src[i + 1], src[i + 2], py + 1)) {
              bg[n] = 1;
              queue[tail++] = n;
              bgCount++;
            }
          }
        }
      }

      for (let p = 0, i = 3; p < N; p++, i += 4) {
        if (bg[p] === 0 && src[i] < 128) {
          bg[p] = 1;
          bgCount++;
        }
      }

      const fgCount = N - bgCount;
      if (fgCount === 0 || fgCount < minFg) fail();
      if (bgCount < N * 0.02 || fgCount > N * 0.90) fail();

      let trimTol = Math.round(info.tol * 2.2);
      if (trimTol < 52) trimTol = 52;
      if (trimTol > 96) trimTol = 96;
      const trimTol2 = trimTol * trimTol;
      let orig = bg.slice();

      for (let y = 0; y < height; y++) {
        const row = y * width;
        for (let x = 0; x < width; x++) {
          const p = row + x;
          if (orig[p] !== 0) continue;
          if (!(
            x === 0 || y === 0 || x === width - 1 || y === height - 1 ||
            orig[p - 1] !== 0 || orig[p + 1] !== 0 ||
            orig[p - width] !== 0 || orig[p + width] !== 0
          )) continue;

          const i = p * 4;
          const r = src[i];
          const g = src[i + 1];
          const b = src[i + 2];
          const dr = r - br;
          const dg = g - bgc;
          const db = b - bb;
          let cut = dr * dr + dg * dg + db * db <= trimTol2;
          if (!cut && y >= shadowMinY && isShadowRaw(r, g, b)) cut = true;
          if (cut) bg[p] = 1;
        }
      }
      orig = null;
    }

    const labels = new Int32Array(N);
    const counts = [];
    const minXs = [];
    const maxXs = [];
    const minYs = [];
    const maxYs = [];
    const MAX_COMPONENTS = 4096;
    let comps = 0;

    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const start = row + x;
        if (bg[start] !== 0 || labels[start] !== 0) continue;
        if (comps >= MAX_COMPONENTS) fail();

        const id = comps + 1;
        let qh = 0;
        let qt = 0;
        queue[qt++] = start;
        labels[start] = id;

        let cnt = 0;
        let mnx = x;
        let mxx = x;
        let mny = y;
        let mxy = y;

        while (qh < qt) {
          const p = queue[qh++];
          cnt++;
          const py = (p / width) | 0;
          const px = p - py * width;
          if (px < mnx) mnx = px;
          if (px > mxx) mxx = px;
          if (py < mny) mny = py;
          if (py > mxy) mxy = py;

          const ny0 = py > 0 ? py - 1 : py;
          const ny1 = py < height - 1 ? py + 1 : py;
          const nx0 = px > 0 ? px - 1 : px;
          const nx1 = px < width - 1 ? px + 1 : px;

          for (let ny = ny0; ny <= ny1; ny++) {
            const nrow = ny * width;
            for (let nx = nx0; nx <= nx1; nx++) {
              const n = nrow + nx;
              if (n === p) continue;
              if (bg[n] === 0 && labels[n] === 0) {
                labels[n] = id;
                queue[qt++] = n;
              }
            }
          }
        }

        counts.push(cnt);
        minXs.push(mnx);
        maxXs.push(mxx);
        minYs.push(mny);
        maxYs.push(mxy);
        comps++;
      }
    }

    if (comps === 0) fail();

    let main = 0;
    for (let c = 1; c < comps; c++) {
      if (counts[c] > counts[main]) main = c;
    }
    const mainCount = counts[main];
    const mainW = maxXs[main] - minXs[main] + 1;
    const mainH = maxYs[main] - minYs[main] + 1;
    if (mainCount < 12 || mainW < 3 || mainH < 4) fail();

    const mainId = main + 1;
    let gap = Math.round(Math.max(mainW, mainH) * 0.04);
    if (gap < 5) gap = 5;
    if (gap > 24) gap = 24;

    const near = new Uint8Array(N);
    let qh = 0;
    let qt = 0;
    for (let p = 0; p < N; p++) {
      if (labels[p] === mainId) {
        near[p] = 1;
        queue[qt++] = p;
      }
    }

    let levelEnd = qt;
    for (let d = 0; d < gap; d++) {
      while (qh < levelEnd) {
        const p = queue[qh++];
        const py = (p / width) | 0;
        const px = p - py * width;
        const ny0 = py > 0 ? py - 1 : py;
        const ny1 = py < height - 1 ? py + 1 : py;
        const nx0 = px > 0 ? px - 1 : px;
        const nx1 = px < width - 1 ? px + 1 : px;
        for (let ny = ny0; ny <= ny1; ny++) {
          const nrow = ny * width;
          for (let nx = nx0; nx <= nx1; nx++) {
            const n = nrow + nx;
            if (near[n] === 0) {
              near[n] = 1;
              queue[qt++] = n;
            }
          }
        }
      }
      levelEnd = qt;
      if (qh >= levelEnd) break;
    }

    const compNear = new Uint8Array(comps);
    for (let p = 0; p < N; p++) {
      const id = labels[p];
      if (id > 0 && id !== mainId && near[p] !== 0) compNear[id - 1] = 1;
    }

    const keep = new Uint8Array(comps);
    keep[main] = 1;
    let minSec = Math.round(mainCount * 0.0005);
    if (minSec < 6) minSec = 6;
    if (minSec > 10) minSec = 10;
    const cornerX = width * 0.10;
    const cornerY = height * 0.10;

    for (let c = 0; c < comps; c++) {
      if (c === main) continue;
      if (counts[c] > mainCount * 0.7) fail();

      const inCorner =
        (maxXs[c] < cornerX || minXs[c] > width - 1 - cornerX) &&
        (maxYs[c] < cornerY || minYs[c] > height - 1 - cornerY);
      if (inCorner && counts[c] < mainCount * 0.25) continue;

      if (compNear[c] !== 0 && counts[c] >= minSec) keep[c] = 1;
    }

    let keptCount = 0;
    let bx0 = width;
    let by0 = height;
    let bx1 = -1;
    let by1 = -1;
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const p = row + x;
        const id = labels[p];
        if (id > 0) {
          if (keep[id - 1] !== 0) {
            keptCount++;
            if (x < bx0) bx0 = x;
            if (x > bx1) bx1 = x;
            if (y < by0) by0 = y;
            if (y > by1) by1 = y;
          } else {
            labels[p] = 0;
          }
        }
      }
    }

    if (keptCount < 12 || bx1 < bx0 || by1 < by0) fail();
    const bw = bx1 - bx0 + 1;
    const bh = by1 - by0 + 1;
    if (bw < 3 || bh < 4) fail();

    if (bw <= limitW && bh <= limitH) {
      return cropDirect(src, labels, width, bx0, by0, bw, bh);
    }

    const scale = Math.min(limitW / bw, limitH / bh);
    let ow = Math.round(bw * scale);
    let oh = Math.round(bh * scale);
    if (ow > limitW) ow = limitW;
    if (oh > limitH) oh = limitH;
    if (ow < 1) ow = 1;
    if (oh < 1) oh = 1;

    const out = new Uint8ClampedArray(ow * oh * 4);
    const cellArea = (bw / ow) * (bh / oh);

    for (let oy = 0; oy < oh; oy++) {
      const fy0 = by0 + (oy * bh) / oh;
      const fy1 = by0 + ((oy + 1) * bh) / oh;
      const iy0 = Math.floor(fy0);
      let iy1 = Math.ceil(fy1);
      if (iy1 > by1 + 1) iy1 = by1 + 1;
      let cy = Math.floor((fy0 + fy1) * 0.5);
      if (cy < by0) cy = by0;
      if (cy > by1) cy = by1;

      for (let ox = 0; ox < ow; ox++) {
        const fx0 = bx0 + (ox * bw) / ow;
        const fx1 = bx0 + ((ox + 1) * bw) / ow;
        const ix0 = Math.floor(fx0);
        let ix1 = Math.ceil(fx1);
        if (ix1 > bx1 + 1) ix1 = bx1 + 1;
        let cx = Math.floor((fx0 + fx1) * 0.5);
        if (cx < bx0) cx = bx0;
        if (cx > bx1) cx = bx1;

        let covSum = 0;
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let wSum = 0;

        for (let sy = iy0; sy < iy1; sy++) {
          const yTop = sy > fy0 ? sy : fy0;
          const yBot = sy + 1 < fy1 ? sy + 1 : fy1;
          const wy = yBot - yTop;
          if (wy <= 0) continue;
          const row = sy * width;
          for (let sx = ix0; sx < ix1; sx++) {
            const pix = row + sx;
            if (labels[pix] === 0) continue;
            const xLeft = sx > fx0 ? sx : fx0;
            const xRight = sx + 1 < fx1 ? sx + 1 : fx1;
            const wx = xRight - xLeft;
            if (wx <= 0) continue;

            const w = wx * wy;
            covSum += w;
            const si = pix * 4;
            const r = src[si];
            const g = src[si + 1];
            const b = src[si + 2];
            const lum = (r * 77 + g * 150 + b * 29) >> 8;
            const dk = (255 - lum) / 255;
            const wd = w * (1 + 1.2 * dk * dk);
            rSum += wd * r;
            gSum += wd * g;
            bSum += wd * b;
            wSum += wd;
          }
        }

        const cov = covSum / cellArea;
        const centerFg = labels[cy * width + cx] !== 0;
        if ((cov >= 0.16 || centerFg) && wSum > 0) {
          const oi = (oy * ow + ox) * 4;
          out[oi] = Math.round(rSum / wSum);
          out[oi + 1] = Math.round(gSum / wSum);
          out[oi + 2] = Math.round(bSum / wSum);
          out[oi + 3] = 255;
        }
      }
    }

    let mx0 = ow;
    let my0 = oh;
    let mx1 = -1;
    let my1 = -1;
    for (let y = 0; y < oh; y++) {
      for (let x = 0; x < ow; x++) {
        if (out[(y * ow + x) * 4 + 3] !== 0) {
          if (x < mx0) mx0 = x;
          if (x > mx1) mx1 = x;
          if (y < my0) my0 = y;
          if (y > my1) my1 = y;
        }
      }
    }
    if (mx1 < mx0 || my1 < my0) fail();

    if (mx0 !== 0 || my0 !== 0 || mx1 !== ow - 1 || my1 !== oh - 1) {
      const nw = mx1 - mx0 + 1;
      const nh = my1 - my0 + 1;
      const trimmed = new Uint8ClampedArray(nw * nh * 4);
      for (let y = 0; y < nh; y++) {
        const from = ((y + my0) * ow + mx0) * 4;
        const to = y * nw * 4;
        trimmed.set(out.subarray(from, from + nw * 4), to);
      }
      return { width: nw, height: nh, data: trimmed };
    }

    return { width: ow, height: oh, data: out };
  }

  W.Cutout = W.Cutout || {};
  W.Cutout.extract = extract;
})();
