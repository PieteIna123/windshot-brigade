(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.FightParts ||= {};

  W.FightParts.gauge = function createGauge(options) {
    const { ANGLE_MAX, ANGLE_MIN, clamp, num } = options;

    function gaugeDeg(value) {
      const t = (clamp(value, ANGLE_MIN, ANGLE_MAX) - ANGLE_MIN) / (ANGLE_MAX - ANGLE_MIN);
      return -100 + t * 200;
    }

    function gaugePoint(value, radius) {
      const rad = gaugeDeg(value) * Math.PI / 180;
      return [80 + Math.sin(rad) * radius, 104 - Math.cos(rad) * radius];
    }

    function gaugeArc(aVal, bVal, radius, large) {
      const p1 = gaugePoint(aVal, radius);
      const p2 = gaugePoint(bVal, radius);
      return 'M ' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) +
        ' A ' + radius + ' ' + radius + ' 0 ' + (large ? 1 : 0) + ' 1 ' +
        p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }

    function buildGaugeSvg() {
      let s = '<svg viewBox="0 0 160 126" aria-hidden="true" focusable="false">';
      s += '<path d="' + gaugeArc(ANGLE_MIN, ANGLE_MAX, 64, true) + '" fill="none" stroke="#142e45" stroke-width="16" stroke-linecap="round"/>';
      s += '<path d="' + gaugeArc(ANGLE_MIN, 38, 64, false) + '" fill="none" stroke="#19a79e" stroke-width="8" stroke-linecap="butt"/>';
      s += '<path d="' + gaugeArc(38, 66, 64, false) + '" fill="none" stroke="#ffbf39" stroke-width="8" stroke-linecap="butt"/>';
      s += '<path d="' + gaugeArc(66, ANGLE_MAX, 64, false) + '" fill="none" stroke="#e25b4d" stroke-width="8" stroke-linecap="butt"/>';

      const ticks = [];
      for (let v = 5; v <= 85; v += 5) ticks.push(v);
      ticks.push(88);
      for (let i = 0; i < ticks.length; i++) {
        const v = ticks[i];
        const major = v === 5 || v === 25 || v === 45 || v === 65 || v === 88;
        const p1 = gaugePoint(v, major ? 51 : 55);
        const p2 = gaugePoint(v, 61);
        s += '<line x1="' + p1[0].toFixed(1) + '" y1="' + p1[1].toFixed(1) + '" x2="' + p2[0].toFixed(1) + '" y2="' + p2[1].toFixed(1) + '" stroke="#fff7dd" stroke-width="' + (major ? '2.4' : '1.6') + '" stroke-linecap="round" opacity="' + (major ? '0.95' : '0.68') + '"/>';
      }

      const labels = [10, 45, 80];
      for (let i = 0; i < labels.length; i++) {
        const lv = labels[i];
        const p = gaugePoint(lv, 40);
        s += '<text x="' + p[0].toFixed(1) + '" y="' + (p[1] + 5).toFixed(1) + '" text-anchor="middle" font-size="15" font-weight="800" fill="#142e45" font-family="Microsoft YaHei UI, system-ui, sans-serif">' + lv + '</text>';
      }

      s += '<g data-gauge="prev" transform="rotate(0 80 104)" style="display:none">' +
        '<polygon points="80,34 74,24 86,24" fill="#e25344" stroke="#fff7dd" stroke-width="2" stroke-linejoin="round"/>' +
        '</g>';

      s += '<g data-gauge="needle" transform="rotate(' + gaugeDeg(45).toFixed(2) + ' 80 104)">' +
        '<line x1="80" y1="104" x2="80" y2="50" stroke="#142e45" stroke-width="7" stroke-linecap="round"/>' +
        '<line x1="80" y1="104" x2="80" y2="50" stroke="#e25344" stroke-width="3.4" stroke-linecap="round"/>' +
        '</g>';
      s += '<circle cx="80" cy="104" r="9" fill="#ffbf39" stroke="#142e45" stroke-width="3"/>';
      s += '<circle cx="80" cy="104" r="3" fill="#142e45"/>';
      s += '</svg>';
      s += '<span class="fg-angle-val" data-gauge="val">45°</span>';
      return s;
    }

    function buildChargeTicks() {
      let s = '';
      for (let v = 0; v <= 100; v += 10) {
        s += '<i class="' + (v % 50 === 0 ? 'is-major' : '') + '" style="left:' + v + '%"></i>';
      }
      return s;
    }

    function drawFallbackField(ctx, bb) {
      if (!ctx) return;
      const g = ctx.createLinearGradient(0, 0, 0, 540);
      g.addColorStop(0, '#8ed8e8');
      g.addColorStop(0.55, '#d8f3f0');
      g.addColorStop(0.551, '#188d9c');
      g.addColorStop(1, '#0b4d6b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1200, 540);

      ctx.fillStyle = '#ffbf39';
      ctx.beginPath();
      ctx.arc(938, 118, 52, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 253, 242, 0.88)';
      ctx.beginPath();
      ctx.ellipse(252, 128, 112, 32, 0, 0, Math.PI * 2);
      ctx.ellipse(334, 108, 76, 26, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 253, 242, 0.58)';
      ctx.beginPath();
      ctx.ellipse(724, 78, 90, 22, 0, 0, Math.PI * 2);
      ctx.ellipse(786, 68, 56, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(7, 45, 66, 0.22)';
      for (let i = 0; i < 9; i++) {
        ctx.fillRect(40 + i * 142, 330 + (i % 3) * 26, 74, 5);
      }

      if (bb && Array.isArray(bb.units)) {
        for (let i = 0; i < bb.units.length; i++) {
          const u = bb.units[i];
          if (!u) continue;
          const x = clamp(num(u.x, 600), 20, 1180);
          const y = clamp(num(u.y, 380), 40, 520);
          ctx.beginPath();
          ctx.arc(x, y - 22, num(u.radius, 20) + 8, 0, Math.PI * 2);
          ctx.fillStyle = u.side === 'e' ? 'rgba(204, 68, 56, 0.88)' : 'rgba(3, 126, 133, 0.9)';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#142e45';
          ctx.stroke();
          ctx.fillStyle = '#fff7dd';
          ctx.font = 'bold 15px "Microsoft YaHei UI", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(String(u.name || ''), x, y + 6);
        }
      }

      ctx.fillStyle = '#fff7dd';
      ctx.font = 'bold 24px "Microsoft YaHei UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('战场绘制暂不可用', 600, 500);
    }

    return { gaugeDeg, buildGaugeSvg, buildChargeTicks, drawFallbackField };
  };
})();
