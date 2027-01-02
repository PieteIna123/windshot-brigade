(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.FieldParts ||= {};

  W.FieldParts.units = function createUnits(drawing) {
    const {
      HEIGHT, TAU, WORLD_WIDTH_OLD, clamp, drawOutlinedText, fillEllipse, lerp, num,
      rgba, rnd, roundRectPath, setFont, textWidth
    } = drawing;

    /* ---------- 预览轨迹、角色与头顶标记 ---------- */
    const EMPTY_SET = new Set();
    let lastActiveLabel = null;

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

    function drawPreview(ctx, preview, t, ww) {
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
          if (px < -8 || px > ww + 8 || py < -8 || py > HEIGHT + 8) continue;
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
    function fallDirFor(u, ww) {
      const worldW = num(ww, WORLD_WIDTH_OLD);
      const ux = num(u && u.x, worldW / 2);
      if (u && u.side === 'e') return ux > worldW - 58 ? -1 : 1;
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

    function buildLabelInfos(ctx, b, units, activeU, ww, labelScale, left, right) {
      const s = clamp(num(labelScale, 1), 0.5, 1);
      const guardianNames = {};
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (u && u.guardedBy != null && String(u.guardedBy) !== '') guardianNames[String(u.guardedBy)] = true;
      }
      const infos = [];
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (!u) continue;
        // 仅为镜头内的单位排布名牌，避免画外名牌挤占边缘或挡住可见单位。
        const ux = num(u.x, ww / 2), uy = num(u.y, 430);
        if (ux < left || ux > right) continue;
        const name = String(u.name != null ? u.name : (u.id != null ? u.id : '单位')) || '单位';
        const downed = isDownedUnit(u);
        const isActive = !downed && unitIsSame(u, activeU);
        const h = unitHeight(u);
        const info = {
          u: u, name: name, downed: downed, isActive: isActive,
          isBoss: !!u.boss && !downed, isPlayer: u.side === 'p',
          fallDir: fallDirFor(u, ww), s: s
        };
        const gap = 7 + (1 - s) * 24;
        if (downed) {
          const nameW = textWidth(ctx, name, 14, true);
          const downW = textWidth(ctx, '倒地', 13, true);
          info.baseW = Math.ceil(8 + 12 + nameW + 6 + downW + 8);
          info.baseH = 22;
          info.w = Math.ceil(info.baseW * s);
          info.h = Math.ceil(info.baseH * s);
          info.nameW = nameW; info.downW = downW;
          info.anchorX = clamp(ux + info.fallDir * h * 0.30, 12, ww - 12);
          info.anchorY = uy - 12;
          info.baseBottom = info.anchorY - (gap - 1);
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
          info.baseW = Math.ceil(8 + cw + 8);
          info.baseH = 25;
          info.w = Math.ceil(info.baseW * s);
          info.h = Math.ceil(info.baseH * s);
          info.nameW = nameW; info.hpW = hpW; info.hpText = hpText;
          info.hpNow = hpNow; info.maxHp = maxHp; info.ratio = ratio;
          info.guardTag = guardTag; info.shield = shield; info.shieldText = shieldText; info.shieldW = shieldW;
          info.effW = Math.ceil((info.isBoss ? Math.max(info.baseW, 128) : info.baseW) * s);
          info.anchorX = clamp(ux, 8, ww - 8);
          info.anchorY = uy - h - 2;
          info.baseBottom = info.anchorY - gap;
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
        inf.cx = clamp(Math.round(inf.ux), left + effW / 2 + 4, right - effW / 2 - 4);
        const bossExtra = inf.isBoss ? 16 * s : 0;
        const activeExtra = inf.isActive ? 18 * s : 0;
        const step = Math.max(16, 30 * s);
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
            bottom -= step;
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

    function drawBossGauge(ctx, inf, t) {
      const GW = 120;
      const gx = Math.round(-GW / 2);
      const gy = Math.round(-inf.baseH - 15);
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
        W.FX?.flow(ctx, gx, gy + 3, fw, 7, t);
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
      const cx = 0;
      const baseY = -inf.baseH - (inf.isBoss ? 16 : 0) - 5 + Math.sin(t * 5.5) * 2.0;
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

    function drawLabels(ctx, b, units, activeU, t, ww, labelScale, reduced, left = 0, right = ww) {
      lastActiveLabel = null;
      if (!units.length) return;
      const infos = buildLabelInfos(ctx, b, units, activeU, ww, labelScale, left, right);
      if (!infos.length) return;
      for (let i = 0; i < infos.length; i++) {
        const inf = infos[i];
        if (!inf.isActive) continue;
        const u = inf.u;
        const uid = u && u.id !== undefined && u.id !== null ? u.id : (u ? u.name : '');
        lastActiveLabel = {
          uid: String(uid === undefined || uid === null ? '' : uid),
          top: inf.top,
          pillTop: inf.pillTop,
          bottom: inf.bottom,
          cx: inf.cx,
          width: inf.effW || inf.w,
          worldWidth: ww,
          scale: inf.s
        };
        break;
      }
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
        ctx.save();
        ctx.translate(inf.cx, inf.bottom);
        ctx.scale(inf.s, inf.s);
        const l = -inf.baseW / 2;
        const top = -inf.baseH;
        const cy = top + inf.baseH / 2;
        if (inf.downed) {
          drawPillBase(ctx, l, top, inf.baseW, inf.baseH, '#263445', '#ff9b84');
          let cur = l + 8;
          drawXMark(ctx, cur + 4, cy, 8, '#ff9b84');
          cur += 12;
          drawOutlinedText(ctx, inf.name, cur, cy + 0.5, 14, true, '#e7eef5', 'rgba(6,14,24,0.92)', 3, 'left');
          cur += inf.nameW + 6;
          drawOutlinedText(ctx, '倒地', cur, cy + 0.5, 13, true, '#ffb9a8', 'rgba(6,14,24,0.92)', 3, 'left');
          ctx.restore();
          continue;
        }
        const accent = inf.isBoss ? '#ffd166' : (inf.isPlayer ? '#58e0cf' : '#ff8a75');
        const bg = inf.isPlayer ? '#123b56' : '#581d2e';
        drawPillBase(ctx, l, top, inf.baseW, inf.baseH, bg, accent);
        if (!inf.isBoss) {
          const x = l + 6, y = top + inf.baseH - 3, w = inf.baseW - 12;
          const hp = Math.round(w * clamp(inf.ratio, 0, 1));
          ctx.fillStyle = '#0b1e31';
          ctx.fillRect(x - 1, y - 1, w + 2, 7);
          ctx.fillStyle = inf.ratio < .3 ? '#ffb431' : accent;
          ctx.fillRect(x, y, hp, 5);
          W.FX?.flow(ctx, x, y, hp, 5, reduced ? null : t);
        }
        let cur = l + 8;
        if (inf.isBoss) { drawCrownIcon(ctx, cur, cy - 0.5); cur += 14; }
        if (inf.guardTag) { drawGuardBadge(ctx, cur + 9, cy, inf.guardTag); cur += 21; }
        drawOutlinedText(ctx, inf.name, cur, cy + 0.5, 15, true, '#fff7dd', 'rgba(7,16,28,0.95)', 3, 'left');
        cur += inf.nameW + 7;
        ctx.fillStyle = rgba(accent, 0.55);
        ctx.fillRect(Math.round(cur), Math.round(top + 6), 1, inf.baseH - 12);
        cur += 1 + 8;
        drawOutlinedText(ctx, inf.hpText, cur, cy + 0.5, 14, true, inf.ratio <= 0.3 ? '#ffd166' : '#f4fbff', 'rgba(7,16,28,0.95)', 3, 'left');
        cur += inf.hpW;
        if (inf.shield > 0) {
          cur += 7;
          drawShieldIcon(ctx, cur, cy - 5.5, '#8fe9ff', '#08233b');
          cur += 9 + 3;
          drawOutlinedText(ctx, inf.shieldText, cur, cy + 0.5, 13, true, '#b9f4ff', 'rgba(7,16,28,0.95)', 3, 'left');
        }
        ctx.restore();
      }
      for (let i = 0; i < infos.length; i++) {
        if (!infos[i].isBoss) continue;
        ctx.save();
        ctx.translate(infos[i].cx, infos[i].bottom);
        ctx.scale(infos[i].s, infos[i].s);
        drawBossGauge(ctx, infos[i], reduced ? null : t);
        ctx.restore();
      }
      for (let i = 0; i < infos.length; i++) {
        if (!infos[i].isActive) continue;
        ctx.save();
        ctx.translate(infos[i].cx, infos[i].bottom);
        ctx.scale(infos[i].s, infos[i].s);
        drawActiveTriangle(ctx, infos[i], t);
        ctx.restore();
      }
      ctx.restore();
    }

    function drawShadows(ctx, units, ww) {
      ctx.save();
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (!u) continue;
        const ux = num(u.x, ww / 2), uy = num(u.y, 430);
        const h = unitHeight(u);
        if (isDownedUnit(u)) {
          const dir = fallDirFor(u, ww);
          fillEllipse(ctx, ux + dir * h * 0.36, uy + 1, u.boss ? 24 : 19, 4.2, 'rgba(7,16,26,0.34)');
        } else {
          fillEllipse(ctx, ux, uy + 1, u.boss ? 17 : 13, 3.6, 'rgba(7,16,26,0.32)');
        }
      }
      ctx.restore();
    }

    function drawUnits(ctx, units, t, opt, activeU, actorU, isFlight, recoil, hitSet, isExpl, e, ww) {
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
        const ux = num(u.x, ww / 2), uy = num(u.y, 430);
        const h = unitHeight(u);
        if (downed) {
          const fdir = fallDirFor(u, ww);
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

    function drawHitGlows(ctx, units, hitSet, e, pal, ww) {
      if (!hitSet || !hitSet.size) return;
      const f = clamp(1 - e / 0.42, 0, 1);
      if (f <= 0.01) return;
      ctx.save();
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (!u) continue;
        if (!(hitSet.has(u.id) || hitSet.has(u.name))) continue;
        const ux = num(u.x, ww / 2), uy = num(u.y, 430);
        const h = unitHeight(u);
        let gx = ux, gy = uy - h * 0.52;
        if (isDownedUnit(u)) {
          const fd = fallDirFor(u, ww);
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

    return {
      makePath, samplePath, unitHeight, findActiveUnit, findUnitByRef, EMPTY_SET,
      drawPreview, drawShadows, drawUnits, drawHitGlows, drawLabels,
      activeLabel: () => lastActiveLabel
    };
  };
})();
