(function () {
  'use strict';
  function shotView(x, y, vx, vy, t, w, h, ww, wh, start) {
    function num(v, fallback) {
      return typeof v === "number" && isFinite(v) ? v : fallback;
    }

    function clamp(v, lo, hi) {
      return v < lo ? lo : (v > hi ? hi : v);
    }

    function ease(u) {
      u = clamp(u, 0, 1);
      return u * u * u * (u * (u * 6 - 15) + 10);
    }

    function mix(a, b, p) {
      return a + (b - a) * p;
    }

    w = Math.max(1, num(w, 1));
    h = Math.max(1, num(h, 1));
    ww = Math.max(1, num(ww, w));
    wh = Math.max(1, num(wh, h));

    x = num(x, ww * 0.5);
    y = num(y, wh * 0.5);
    vx = num(vx, 0);
    vy = num(vy, 0);
    t = clamp(num(t, 0), 0, 1);
    start = start && typeof start === "object" ? start : {};

    // 保持与视场归一化一致。
    var zMax = 4;
    var baseZoom = Math.min(1.3, zMax);
    var closeZoom = Math.min(baseZoom + 0.08, zMax);

    var initialZoom = num(start.zoom, 1);
    if (initialZoom < 0.02) initialZoom = 0.02;
    var z0 = clamp(initialZoom, w / ww, zMax);

    // 所有进度只由归一化时间 t 决定，不依赖帧率或累计状态。
    var zoomIn = ease(t / 0.36);
    var nearImpact = ease((t - 0.70) / 0.24);
    var zoom = mix(z0, mix(baseZoom, closeZoom, nearImpact), zoomIn);

    var leadX = clamp(vx * 0.09 * zoom / w, -0.18, 0.18);
    var leadY = clamp(vy * 0.06 * zoom / h, -0.08, 0.08);

    // 弹心目标屏幕比例：水平朝速度方向留出预判空间，垂直略偏下并随升降调整。
    var anchorX = 0.5 - leadX;
    var anchorY = 0.61 - leadY;

    var visW = w / zoom;
    var visH = h / zoom;

    var targetX = x - anchorX * visW;
    var targetY = y - anchorY * visH;

    // 水平世界边界；垂直只限制底部，顶部允许为负值以跟随高抛。
    var maxX = ww - visW;
    if (maxX < 0) maxX = 0;
    var maxY = wh - visH;

    var startX = clamp(num(start.x, targetX), 0, maxX);
    var startY = Math.min(num(start.y, targetY), maxY);

    var follow = ease(t / 0.30);
    var camX = mix(startX, targetX, follow);
    var camY = mix(startY, targetY, follow);

    // 先满足世界边界：左右不露边，底部不露边。
    camX = clamp(camX, 0, maxX);
    camY = Math.min(camY, maxY);

    // 再尽量把弹心约束在视窗安全区内；仅当安全区与边界冲突时以边界为准。
    var SAFE_MIN = 0.12;
    var SAFE_MAX = 0.88;

    var safeXLo = x - SAFE_MAX * visW;
    var safeXHi = x - SAFE_MIN * visW;
    var xLo = Math.max(0, safeXLo);
    var xHi = Math.min(maxX, safeXHi);
    if (xLo <= xHi) {
      camX = clamp(camX, xLo, xHi);
    }

    var safeYLo = y - SAFE_MAX * visH;
    var safeYHi = y - SAFE_MIN * visH;
    if (safeYLo <= maxY) {
      camY = clamp(camY, safeYLo, Math.min(safeYHi, maxY));
    } else {
      camY = maxY;
    }

    return { x: camX, y: camY, zoom: zoom };
  }

  function tooltipPlacement(rect, width, height, viewportW, viewportH, gap = 10) {
    function isNum(v) {
      return typeof v === "number" && isFinite(v);
    }

    function num(v, fallback) {
      return isNum(v) ? v : fallback;
    }

    function clamp(v, lo, hi) {
      return v < lo ? lo : (v > hi ? hi : v);
    }

    rect = rect || {};

    var vw = Math.max(0, num(viewportW, 0));
    var vh = Math.max(0, num(viewportH, 0));
    var tw = Math.max(0, num(width, 0));
    var th = Math.max(0, num(height, 0));
    var g = Math.max(0, num(gap, 10));

    var rl = num(rect.left, num(rect.x, NaN));
    var rt = num(rect.top, num(rect.y, NaN));
    var rr = num(rect.right, NaN);
    var rb = num(rect.bottom, NaN);
    var rw = num(rect.width, NaN);
    var rh = num(rect.height, NaN);

    if (!isNum(rw)) rw = isNum(rr) && isNum(rl) ? rr - rl : 0;
    if (!isNum(rh)) rh = isNum(rb) && isNum(rt) ? rb - rt : 0;
    if (!isNum(rl)) rl = isNum(rr) ? rr - rw : 0;
    if (!isNum(rt)) rt = isNum(rb) ? rb - rh : 0;
    if (!isNum(rr)) rr = rl + rw;
    if (!isNum(rb)) rb = rt + rh;

    var maxLeft = Math.max(0, vw - tw);
    var maxTop = Math.max(0, vh - th);

    var centerLeft = clamp((rl + rr) * 0.5 - tw * 0.5, 0, maxLeft);
    var centerTop = clamp((rt + rb) * 0.5 - th * 0.5, 0, maxTop);

    function inside(left, top) {
      return tw <= vw && th <= vh &&
        left >= 0 && left + tw <= vw &&
        top >= 0 && top + th <= vh;
    }

    function missesTarget(left, top) {
      return left + tw <= rl || left >= rr || top + th <= rt || top >= rb;
    }

    // 优先级：上、下、左、右。
    var pLeft, pTop;

    pLeft = centerLeft;
    pTop = rt - g - th;
    if (inside(pLeft, pTop) && missesTarget(pLeft, pTop)) {
      return { left: pLeft, top: pTop };
    }

    pLeft = centerLeft;
    pTop = rb + g;
    if (inside(pLeft, pTop) && missesTarget(pLeft, pTop)) {
      return { left: pLeft, top: pTop };
    }

    pLeft = rl - g - tw;
    pTop = centerTop;
    if (inside(pLeft, pTop) && missesTarget(pLeft, pTop)) {
      return { left: pLeft, top: pTop };
    }

    pLeft = rr + g;
    pTop = centerTop;
    if (inside(pLeft, pTop) && missesTarget(pLeft, pTop)) {
      return { left: pLeft, top: pTop };
    }

    // 四个方向都放不下时，在视口内选择与目标重叠面积最小的位置。
    var fallback = [
      { left: centerLeft, top: clamp(rt - g - th, 0, maxTop) },
      { left: centerLeft, top: clamp(rb + g, 0, maxTop) },
      { left: clamp(rl - g - tw, 0, maxLeft), top: centerTop },
      { left: clamp(rr + g, 0, maxLeft), top: centerTop }
    ];

    function overlapArea(pos) {
      var ox = Math.min(pos.left + tw, rr) - Math.max(pos.left, rl);
      var oy = Math.min(pos.top + th, rb) - Math.max(pos.top, rt);
      return Math.max(0, ox) * Math.max(0, oy);
    }

    var best = fallback[0];
    var bestArea = overlapArea(best);

    for (var i = 1; i < fallback.length; i++) {
      var area = overlapArea(fallback[i]);
      if (area < bestArea - 1e-9) {
        best = fallback[i];
        bestArea = area;
      }
    }

    return { left: best.left, top: best.top };
  }

  function drawBurst(ctx, x, y, r, t, color, seed) {
    if (!(t >= 0 && t < 1)) return;
    const n = parseInt(color.slice(1), 16) || 0, R = n >> 16 & 255, G = n >> 8 & 255, B = n & 255;
    const lr = R + (255 - R) * .6, lg = G + (255 - G) * .55, lb = B + (255 - B) * .48, dr = R * .24, dg = G * .24, db = B * .28;
    const hr = R * .36 + 255 * .64, hg = G * .36 + 226 * .64, hb = B * .3 + 138 * .7;
    const rgba = (r, g, b, a) => `rgba(${r | 0},${g | 0},${b | 0},${Math.max(0, Math.min(1, a)).toFixed(3)})`, TAU = Math.PI * 2;
    let s = (seed >>> 0) || 0x9e3779b9;
    const rnd = () => {
      s = (s + 0x6d2b79f5) | 0;
      let u = Math.imul(s ^ s >>> 15, s | 1);
      u ^= u + Math.imul(u ^ u >>> 7, u | 61);
      return ((u ^ u >>> 14) >>> 0) / 4294967296;
    };
    const dir = -1.08 - rnd() * 1.0, go = 1 - Math.pow(1 - t, 3);
    ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
    // soft core flash
    const fl = Math.pow(1 - Math.min(1, t / .34), 2.2);
    if (fl > .002) {
      const rad = r * (.5 + .85 * go), fg = ctx.createRadialGradient(x, y, 0, x, y, rad);
      fg.addColorStop(0, rgba(lr, lg, lb, .52 * fl)); fg.addColorStop(.38, rgba(R, G, B, .36 * fl)); fg.addColorStop(1, rgba(R, G, B, 0));
      ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
    }
    // layered shockwave: halo, dark-backed main ring, inner ring
    const wave = (k, w, a, c, ox, oy) => {
      const e = 1 - Math.pow(1 - t, 2.35), rr = r * (.1 + k * 1.58 * e);
      ctx.strokeStyle = rgba(c[0], c[1], c[2], a * Math.pow(1 - t, 1.8)); ctx.lineWidth = Math.max(.65, (r * .1 + 1) * w * (1 - t) + .6);
      ctx.beginPath(); ctx.ellipse(x + ox * r * e, y + oy * r * e, rr, rr * .88, dir * .14, 0, TAU); ctx.stroke();
    };
    wave(1.07, .72, .2, [lr, lg, lb], 0, 0);
    wave(.94, .26, .5, [dr, dg, db], 0, 0);
    wave(.94, .14, .78, [R, G, B], 0, 0);
    wave(.64, .12, .42, [lr, lg, lb], Math.cos(dir) * .12, Math.sin(dir) * .12);
    // 10 spinning metal shards with streaks
    const shFade = Math.min(1, .35 + t * 9) * Math.pow(1 - t, 1.05);
    for (let i = 0; i < 10; i++) {
      const a = dir + (rnd() + rnd() - 1) * .95, dist = r * (.58 + rnd() * 1.08), spin = (rnd() - .5) * 16, rot = rnd() * TAU;
      const len = r * (.15 + rnd() * .11), wid = len * (.26 + rnd() * .22), ca = Math.cos(a), sa = Math.sin(a), tp = Math.max(0, t - .075);
      const e0 = 1 - Math.pow(1 - t, 2.65), e1 = 1 - Math.pow(1 - tp, 2.65);
      const px = x + ca * dist * e0, py = y + sa * dist * e0 + r * 1.08 * t * t, qx = x + ca * dist * e1, qy = y + sa * dist * e1 + r * 1.08 * tp * tp;
      ctx.globalAlpha = shFade;
      if (Math.hypot(px - qx, py - qy) > .35) {
        const tg = ctx.createLinearGradient(qx, qy, px, py);
        tg.addColorStop(0, rgba(lr, lg, lb, 0)); tg.addColorStop(1, rgba(lr, lg, lb, .72));
        ctx.strokeStyle = tg; ctx.lineWidth = wid * .72; ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(px, py); ctx.stroke();
        ctx.strokeStyle = rgba(R, G, B, .74); ctx.lineWidth = Math.max(.7, wid * .22); ctx.beginPath(); ctx.moveTo(qx + (px - qx) * .18, qy + (py - qy) * .18); ctx.lineTo(px, py); ctx.stroke();
      }
      ctx.save(); ctx.translate(px, py); ctx.rotate(rot + spin * t);
      const mg = ctx.createLinearGradient(0, -wid, 0, wid);
      mg.addColorStop(0, rgba(lr, lg, lb, 1)); mg.addColorStop(.43, rgba(R, G, B, 1)); mg.addColorStop(1, rgba(dr, dg, db, 1));
      ctx.fillStyle = mg; ctx.beginPath(); ctx.moveTo(len * .62, 0); ctx.lineTo(-len * .12, wid * .5); ctx.lineTo(-len * .56, 0); ctx.lineTo(-len * .12, -wid * .5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba((lr + 255) / 2, (lg + 255) / 2, (lb + 255) / 2, .8); ctx.lineWidth = Math.max(.65, len * .05);
      ctx.beginPath(); ctx.moveTo(len * .48, -wid * .06); ctx.lineTo(-len * .3, -wid * .16); ctx.stroke();
      ctx.restore();
    }
    // 20 gravity-bound sparks and embers
    ctx.shadowColor = rgba(hr, hg, hb, .85); 
    for (let i = 0; i < 20; i++) {
      const a = dir + (rnd() - .5) * 2.5, dist = r * (.38 + rnd() * 1.5), grav = 1.05 + rnd() * 1.15, ph = rnd() * TAU, w = Math.max(.8, r * .012 * (.55 + rnd() * 1.15));
      const tp = Math.max(0, t - .07), e0 = 1 - Math.pow(1 - t, 2.15), e1 = 1 - Math.pow(1 - tp, 2.15), ca = Math.cos(a), sa = Math.sin(a);
      const px = x + ca * dist * e0, py = y + sa * dist * e0 + r * grav * t * t, qx = x + ca * dist * e1, qy = y + sa * dist * e1 + r * grav * tp * tp;
      const al = Math.min(1, .3 + t * 12) * Math.pow(1 - t, 1.45 + (i % 3) * .22) * (.72 + .28 * Math.sin(ph + t * 26));
      const sg = ctx.createLinearGradient(qx, qy, px, py); sg.addColorStop(0, rgba(hr, hg, hb, 0)); sg.addColorStop(1, rgba(hr, hg, hb, .95));
      ctx.globalAlpha = al; ctx.strokeStyle = sg; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(px, py); ctx.stroke();
      ctx.fillStyle = rgba(hr, hg, hb, 1); ctx.beginPath(); ctx.arc(px, py, w * .72 + .35, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawStreaks(ctx, w, h, t, ink, seed) {
    const TAU = Math.PI * 2, cx = w / 2, cy = h / 2, px = w * .2, py = h * .2;
    let s = seed | 0;
    const rnd = () => { s = (s + 0x6D2B79F5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x ^= x + Math.imul(x ^ (x >>> 7), 61 | x); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.rect(px - 2, py - 2, w * .6 + 4, h * .6 + 4);
    ctx.clip('evenodd');
    ctx.fillStyle = ink;
    const slabs = [
      [.42 * w, .085 * h, -.16, .86 * w, .075 * h, 0],
      [.925 * w, .44 * h, 1.3, .7 * h, .07 * w, .33],
      [.2 * w, .885 * h, -.48, .58 * w, .07 * h, .67]
    ];
    for (const [x, y, ang, len, th, ph] of slabs) {
      const o = Math.sin(TAU * (t + ph)), ca = Math.cos(ang), sa = Math.sin(ang);
      ctx.save();
      ctx.globalAlpha = .16 + .09 * Math.abs(o);
      ctx.translate(x + (ca * len * .035 - sa * th * .75) * o, y + (sa * len * .035 + ca * th * .75) * o);
      ctx.rotate(ang);
      ctx.fillRect(-len / 2, -th / 2, len, th);
      ctx.restore();
    }
    for (let i = 0; i < 60; i++) {
      const an = i / 60 * TAU + (rnd() - .5) * .075, co = Math.cos(an), si = Math.sin(an);
      const wf = .022 + .085 * rnd() * rnd(), ph = i / 60 + (rnd() - .5) * .14;
      const ax = Math.abs(co) || 1e-9, ay = Math.abs(si) || 1e-9;
      const rIn = Math.min(w * .3 / ax, h * .3 / ay), rOut = Math.min(cx / ax, cy / ay), ring = rOut - rIn;
      const q = .64 - .36 * Math.cos(TAU * (t + ph)), pad = Math.min(3, ring * .2);
      const ra = rIn + pad + (ring - pad) * (1 - q), rb = rOut + 3, hw = ring * wf * (.4 + .6 * q);
      const vx = -si * hw, vy = co * hw, bx = cx + co * rb, by = cy + si * rb, tx = cx + co * ra, ty = cy + si * ra;
      ctx.globalAlpha = .5 + .47 * q;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(bx + vx, by + vy); ctx.lineTo(bx - vx, by - vy); ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  function flow(ctx, x, y, width, h, t) {
    if (width <= 0 || t == null) return;
    const cx = x + (width + 66) * ((t / 2.35 + x * .002) % 1) - 33;
    const grad = ctx.createLinearGradient(cx - 27, y, cx + 27, y + h);
    grad.addColorStop(0, '#ffffff00');
    grad.addColorStop(.52, '#ffffffac');
    grad.addColorStop(.66, '#ffffff35');
    grad.addColorStop(1, '#ffffff00');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, width, h);
  }
  globalThis.WG.FX = { shotView, drawStreaks, drawBurst, flow, tooltipPlacement };
  if (typeof document === 'undefined' || !document.body) return;
  const box = document.createElement('div');
  box.className = 'wg-tip';
  box.id = 'wg-tip';
  box.setAttribute('role', 'tooltip');
  box.hidden = true;
  document.body.appendChild(box);
  let owner;
  function hide() {
    if (owner) owner.removeAttribute('aria-describedby');
    owner = null;
    box.hidden = true;
    watch.disconnect();
  }
  function show(e) {
    const target = e.target.closest?.('[data-tip]');
    if (!target) return hide();
    if (owner !== target) hide();
    owner = target;
    owner.setAttribute('aria-describedby', box.id);
    const d = owner.dataset;
    box.replaceChildren();
    for (const [key, tag] of [['tipName', 'strong'], ['tip', 'span'], ['tipReason', 'em']]) {
      if (d[key]) {
        const row = document.createElement(tag);
        row.textContent = d[key];
        box.appendChild(row);
      }
    }
    box.hidden = false;
    const p = tooltipPlacement(owner.getBoundingClientRect(), box.offsetWidth, box.offsetHeight, innerWidth, innerHeight, 8);
    box.style.left = p.left + 'px';
    box.style.top = p.top + 'px';
    watch.observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter:['data-tip-name', 'data-tip', 'data-tip-reason']});
  }
  const watch = new MutationObserver(changes => {
    if (!owner?.isConnected || !owner.getClientRects().length) return hide();
    if (changes.some(m => m.target === owner && m.type === 'attributes')) show({target:owner});
  });
  for (const name of ['pointerover','focusin']) document.addEventListener(name, show, true);
  for (const name of ['pointerout','focusout']) document.addEventListener(name, e => {
    if (owner && !owner.contains(e.relatedTarget)) hide();
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && owner) { e.preventDefault(); hide(); } }, true);
  for (const n of ['blur','resize','scroll']) window.addEventListener(n, hide, true);
})();

