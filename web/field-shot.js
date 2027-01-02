(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.FieldParts ||= {};

  W.FieldParts.shot = function createShot({ drawing, terrain, units }) {
    const {
      HEIGHT, TAU, clamp, cssLuma, drawOutlinedText, easeOutCubic, fillEllipse, lerp,
      num, rnd, roundRectPath, safeColor, setFont, smooth01, textWidth
    } = drawing;
    const { groundYFromH } = terrain;
    const { makePath, samplePath, unitHeight } = units;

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

    const pathCache = new WeakMap();
    function shotPath(s) {
      if (!pathCache.has(s)) pathCache.set(s, makePath(s.points));
      return pathCache.get(s);
    }
    function flightPoint(shot, q) {
      const shots = shot.shots || [];
      const mid = shots[shots.length >> 1];
      const s = (mid && !mid.out) ? mid : shots.find(x => x && !x.out) || mid;
      const path = s && shotPath(s);
      return path ? { ...samplePath(path, path.total * q), total: path.total } : null;
    }

    function drawFlight(ctx, shot, q, t, actorU, units, pal, style, ww) {
      const shots = Array.isArray(shot.shots) ? shot.shots : [];
      if (shot.plane) {
        const pos = flightPoint(shot, q);
        if (!pos) return;
        ctx.save();
        ctx.beginPath();
        for (let i=10; i>=0; --i) {
          const p = flightPoint(shot, Math.max(0, q-i*.009));
          ctx.lineTo(p.x,p.y);
        }
        ctx.strokeStyle='#bffff7'; ctx.lineWidth=2; ctx.setLineDash([4,4]); ctx.stroke();
        ctx.setLineDash([]); ctx.translate(pos.x,pos.y); ctx.rotate(pos.ang);
        ctx.beginPath(); ctx.moveTo(15,0); ctx.lineTo(-13,-10); ctx.lineTo(-8,0); ctx.lineTo(-13,10); ctx.closePath();
        ctx.fillStyle='#fffced'; ctx.fill(); ctx.strokeStyle='#17455e'; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(15,0); ctx.lineTo(-8,0); ctx.lineTo(-11,8); ctx.closePath();
        ctx.fillStyle='#47cad4'; ctx.fill(); ctx.restore(); return;
      }
      const fx = shotColors(shot, actorU);
      const dirSign = actorU && num(actorU.dir, 1) < 0 ? -1 : 1;
      const oh = actorU ? unitHeight(actorU) : 44;
      const fallbackStart = actorU
        ? [num(actorU.x, ww / 2) + dirSign * 16, num(actorU.y, 430) - oh * 0.62]
        : [ww / 2, HEIGHT * 0.55];
      const paths = [];
      let startPoint = null;
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i];
        if (!s) continue;
        let path = shotPath(s);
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
          return x > -m && x < ww + m && y < HEIGHT + m;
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

    // 在屏幕坐标提示幕外弹体。越过世界 y=0 的高抛弹可能仍在镜头里，也可能落回地图。
    function drawOutIndicators(ctx, shot, q, t, view, ww) {
      const marks = [];
      for (const s of shot?.shots || []) {
        const path = s && shotPath(s);
        if (!path) continue;
        const p = samplePath(path, path.total * q);
        const y = (p.y - view.y) * view.zoom;
        const leaving = s.out && q >= .93;
        if (y >= 0 && !leaving) continue;
        marks.push({
          x: clamp((p.x - view.x) * view.zoom, 62, ww - 62),
          leaving, alpha: leaving ? smooth01((q-.93)/.035) : clamp(-y / 24, 0, 1)
        });
      }
      if (!marks.length) return;
      marks.sort(function (a, b) { return a.x - b.x; });
      for (let i = 1; i < marks.length; i++) {
        if (marks[i].x < marks[i - 1].x + 110) marks[i].x = Math.min(ww - 62, marks[i - 1].x + 110);
      }
      for (let i = marks.length - 2; i >= 0; i--) {
        if (marks[i].x > marks[i + 1].x - 110) marks[i].x = Math.max(62, marks[i + 1].x - 110);
      }
      for (let i = 0; i < marks.length; i++) {
        const m = marks[i];
        const show = m.alpha;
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
        drawOutlinedText(ctx, m.leaving ? '飞出边界' : '高抛飞行', cx, top + 12, 14, true, '#fff7dd', 'rgba(7,16,28,0.92)', 3, 'center');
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

    function drawExplosion(ctx, shot, e, t, pal, style, b, ww, color) {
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
            if (px < -10 || px > ww + 10 || py < -10 || py > HEIGHT + 10) continue;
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
          const gy = groundYFromH(b && b.h, clamp(px, 0, ww - 1), ww);
          if (py > gy + 2) py = gy + 2;
          if (px < -8 || px > ww + 8 || py < -8 || py > HEIGHT + 8) continue;
          const sz = 2 + Math.floor(rnd(k, B.seed + 413) * 3);
          ctx.globalAlpha = clamp(1.15 - e * 1.1, 0, 1);
          ctx.fillStyle = pal.debris[k % pal.debris.length];
          ctx.fillRect(Math.round(px - sz / 2), Math.round(py - sz), sz, sz + 1);
          ctx.fillStyle = 'rgba(255,240,215,0.28)';
          ctx.fillRect(Math.round(px - sz / 2), Math.round(py - sz), sz, 1);
        }
        ctx.restore();
      }
      if (color && W.FX && e < .94) {
        for (const B of list.slice(0, 3)) W.FX.drawBurst(ctx, B.x, B.y, Math.min(120, Math.max(46, B.r * 1.27)), e / .94, color, B.seed);
      }
    }

    function drawEvents(ctx, events, e, pal, ww) {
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
        const px = clamp(ev.x + ev.ox, 16 + ev.w / 2, ww - 16 - ev.w / 2);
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

    return { flightPoint, buildHitSet, drawFlight, drawExplosion, drawOutIndicators, drawEvents };
  };
})();
