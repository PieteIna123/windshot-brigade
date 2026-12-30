(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const ANGLE_MIN = 5;
  const ANGLE_MAX = 88;
  const ANGLE_STEP = 2;
  const MOVE_STEP = 16;
  const CHARGE_UP_SECONDS = 2.0;
  const ENEMY_DELAY_BASE = 0.85;
  const IMPACT_AT = 0.65;
  const SHOT_DURATION_PLAYER = 1.35;
  const SHOT_DURATION_ENEMY = 1.5;
  const MAX_ORDER = 7;
  const AMMO_SWAP_COST = 12;
  const NO_JOB_SWITCH_REASON = '未转职，仅可使用普通弹';

  const RULE_LABELS = {
    high: '血量最高',
    low: '血量最低',
    weak: '攻击最低',
    strong: '攻击最高',
    ratio: '血比最低',
    near: '距离最近',
    summit: '站位最高',
    valley: '站位最低'
  };

  const RULE_TIPS = {
    high: '优先锁定生命值最高的我方单位',
    low: '优先锁定生命值最低的我方单位',
    weak: '优先锁定攻击力最低的我方单位',
    strong: '优先锁定攻击力最高的我方单位',
    ratio: '优先锁定生命比例最低的我方单位',
    near: '优先锁定距离最近的我方单位',
    summit: '优先锁定站位最高的我方单位',
    valley: '优先锁定站位最低的我方单位'
  };

  const UI_ICON_KEYS = new Set((
    'gun guard medic empty heart sp speed gold gems star plus arrow left refresh bag card skill trait relic item lock gear ' +
    'book volume mute close pause check flag skull target wind cross trophy map play retry wings shop up down fire swap boots oil fan silk slot'
  ).split(' '));

  const FALLBACK_ICONS = {
    book: '<path d="M4 5.5c2.8-.9 5.4-.6 8 1v13c-2.6-1.6-5.2-1.9-8-1z"/><path d="M20 5.5c-2.8-.9-5.4-.6-8 1v13c2.6-1.6 5.2-1.9 8-1z"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    minus: '<path d="M5 12h14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    wind: '<path d="M3 8h10a3 3 0 1 0-3-3"/><path d="M3 12h15a3 3 0 1 1-3 3"/><path d="M3 16h7a2.5 2.5 0 1 1-2.5 2.5"/>',
    heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
    fire: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.3 2 1.2 2.8 2 3 .5-3-.5-5.5 1-8.5z"/><path d="M12 13c.7 1.5 2 2 2 4a2 2 0 0 1-4 0c0-2 1.3-2.5 2-4z"/>',
    gun: '<path d="M3 10h13l4-3v8l-4-2H3z"/><circle cx="8" cy="16" r="2.2"/>',
    sp: '<path d="M13 3L5 13h6l-1 8 8-11h-6z"/>',
    shield: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/>',
    swap: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
    skill: '<path d="M12 3l2.2 5.2L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.8-.8z"/>',
    item: '<path d="M5 9h14l-1 11H6z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/>',
    target: '<circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/>',
    oil: '<path d="M12 3c3 4.2 5.5 7 5.5 10.5a5.5 5.5 0 0 1-11 0C6.5 10 9 7.2 12 3z"/>',
    boots: '<path d="M8 4v10l7 3v3H5V4z"/><path d="M8 8h5"/>',
    fan: '<path d="M12 12L4 6a10 10 0 0 1 16 0z"/><path d="M12 12v8"/><path d="M8 13l4-1 4 1"/>',
    silk: '<path d="M5 6c4-3 10-3 14 0-2 4-6 6-9 6 2 2 3 5 2 8-3-2-5-5-7-8 3 0 5-2 6-4-2 0-4 0-6-2z"/>',
    slot: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 8v8M8 12h8"/>'
  };

  function clamp(v, lo, hi) {
    let n = Number(v);
    if (!isFinite(n)) n = lo;
    if (n < lo) n = lo;
    if (n > hi) n = hi;
    return n;
  }

  function num(v, def) {
    const n = Number(v);
    if (isFinite(n)) return n;
    return def === undefined ? 0 : def;
  }

  function deepClone(value) {
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) {
      const arr = [];
      for (let i = 0; i < value.length; i++) arr.push(deepClone(value[i]));
      return arr;
    }
    const out = {};
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i++) out[keys[i]] = deepClone(value[keys[i]]);
    return out;
  }

  function esc(value) {
    const text = value === null || value === undefined ? '' : String(value);
    try {
      if (W.UI && typeof W.UI.esc === 'function') return W.UI.esc(text);
    } catch (err) { /* 回退到本地转义 */ }
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fallbackIcon(key, size) {
    const body = FALLBACK_ICONS[key] || FALLBACK_ICONS.item;
    const s = Math.max(12, Math.round(num(size, 22)));
    return '<svg class="fg-svg" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
  }

  function ico(key, size) {
    const k = String(key || 'item');
    const s = Math.max(12, Math.round(num(size, 22)));
    if (UI_ICON_KEYS.has(k)) {
      try {
        if (W.UI && typeof W.UI.icon === 'function') {
          const out = W.UI.icon(k, s);
          if (typeof out === 'string' && out.trim()) return out;
        }
      } catch (err) { /* 回退到内置轮廓图标 */ }
    }
    return fallbackIcon(k, s);
  }

  function fmtNum(v) {
    const n = num(v, 0);
    const r = Math.round(n * 10) / 10;
    return Number.isInteger(r) ? String(r) : r.toFixed(1);
  }

  function isErr(res) {
    return typeof res === 'string' && res.length > 0;
  }

  const DEFAULT_KEY_LABELS = {
    ArrowUp: { main: '↑', all: '↑ / W' },
    ArrowDown: { main: '↓', all: '↓ / S' },
    ArrowLeft: { main: '←', all: '← / A' },
    ArrowRight: { main: '→', all: '→ / D' },
    KeyQ: { main: 'Q', all: 'Q' },
    KeyE: { main: 'E', all: 'E' },
    Digit1: { main: '1', all: '1' },
    Digit2: { main: '2', all: '2' },
    Digit3: { main: '3', all: '3' },
    Space: { main: '空格', all: '空格' },
    Escape: { main: 'Esc', all: 'Esc' }
  };

  function keyLabel(action, all) {
    try {
      const K = W.Keys;
      if (K && typeof K.label === 'function') {
        const out = K.label(action, !!all);
        if (typeof out === 'string' && out.trim()) return out.trim();
      }
    } catch (err) { /* 使用内置简写 */ }
    const fb = DEFAULT_KEY_LABELS[action];
    if (!fb) return '按键';
    return all ? fb.all : fb.main;
  }

  function keyPhrase(action, all) {
    const text = keyLabel(action, all);
    return /^[\x21-\x7e]/.test(text) ? ' ' + text + ' ' : text;
  }

  function matchKey(ev) {
    try {
      const K = W.Keys;
      if (K && typeof K.match === 'function') {
        const action = K.match(ev, 'fight');
        return typeof action === 'string' ? action : '';
      }
    } catch (err) { /* 键位模块不可用时保持空闲 */ }
    return '';
  }

  function physicalKeyId(e) {
    if (!e) return '';
    return String(e.code || e.key || '');
  }

  function visualUnits(text) {
    const chars = Array.from(String(text || ''));
    let n = 0;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (ch === ' ') n += 0.35;
      else if (ch.charCodeAt(0) < 128) n += 0.56;
      else n += 1;
    }
    return n;
  }

  function fitKeyText(text, maxUnits) {
    const raw = String(text || '');
    if (visualUnits(raw) <= maxUnits) return raw;
    const chars = Array.from(raw);
    let out = '';
    let used = 0;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const u = ch === ' ' ? 0.35 : (ch.charCodeAt(0) < 128 ? 0.56 : 1);
      if (used + u > maxUnits - 0.6) break;
      out += ch;
      used += u;
    }
    return (out || (chars[0] || '')) + '…';
  }

  function compactKeyLabel(action) {
    const raw = keyLabel(action, false);
    const compact = raw.replace(/\s+/g, '');
    if (!compact) return '?';
    if (compact === '空格') return '空';
    if (compact === '回车') return '回';
    if (/^[A-Za-z0-9]{1,3}$/.test(compact)) return compact;
    if (/^[A-Za-z0-9]{4,}$/.test(compact)) return compact.slice(0, 3);
    return Array.from(compact)[0] || '?';
  }

  function nowMs() {
    try {
      if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
    } catch (err) { /* 使用系统时钟 */ }
    return Date.now();
  }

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

  W.Fight = W.Fight || {};

  W.Fight.mount = function mount(root, a) {
    if (!root) return function () {};

    function showFatal(message) {
      try {
        root.classList.add('fg-root');
        root.innerHTML = '<div class="fg-fatal"><b>战斗界面无法启动</b><span>' + esc(message) + '</span></div>';
      } catch (err) { /* 忽略宿主根节点异常 */ }
      try { if (a && typeof a.toast === 'function') a.toast(message); } catch (err) { /* 忽略 */ }
    }

    if (!a || !a.r || !a.r.battle) {
      showFatal('战斗数据缺失，请返回整备后重试');
      return function () {
        try { root.innerHTML = ''; root.classList.remove('fg-root'); } catch (err) { /* 忽略 */ }
      };
    }

    const B = W.Battle;
    if (!B || typeof B.fire !== 'function' || typeof B.enemy !== 'function' || typeof B.active !== 'function') {
      showFatal('战斗模块不可用，请稍后重试');
      return function () {
        try { root.innerHTML = ''; root.classList.remove('fg-root'); } catch (err) { /* 忽略 */ }
      };
    }

    const r = a.r;
    let prof = a.profile;
    if (!prof || typeof prof !== 'object') {
      prof = {};
      try { a.profile = prof; } catch (err) { /* 忽略 */ }
    }
    if (!Array.isArray(prof.unlocked)) prof.unlocked = [];

    function toast(text) {
      if (!text) return;
      try { if (typeof a.toast === 'function') a.toast(String(text)); } catch (err) { /* 忽略 */ }
    }

    function sfx(key) {
      try { if (typeof a.audio === 'function') a.audio(key); } catch (err) { /* 忽略 */ }
    }

    function isPaused() {
      try { return !!(typeof a.paused === 'function' && a.paused()); } catch (err) { return false; }
    }

    function saveNow() {
      try { if (typeof a.save === 'function') a.save(); } catch (err) { /* 忽略 */ }
    }

    const state = {
      disposed: false,
      ended: false,
      endHandled: false,
      navigated: false,
      b: r.battle,
      busy: null,
      charge: null,
      enemyWait: null,
      enemyAttempts: 0,
      clock: 0,
      walkUntilClock: 0,
      focused: !document.hidden && (typeof document.hasFocus === 'function' ? document.hasFocus() : true),
      threatSig: '',
      threatFill: null,
      forecastSig: '',
      pausedVisual: null,
      drawFault: false,
      lastDenyAt: -9999,
      lastDenyText: '',
      keyRepeat: Object.create(null),
      pressedKeys: Object.create(null),
      timers: [],
      endSoundPlayed: false,
      curtain: null,
      curtainSeal: false,
      curtainSealTimer: null,
      curtainEvent: null,
      curtainKeys: Object.create(null),
      inspectUid: null
    };

    const gaugeHtml = buildGaugeSvg();
    root.classList.add('fg-root');
    root.innerHTML =
      '<div class="fg-chrome" aria-hidden="true"></div>' +
      '<header class="fg-top">' +
        '<div class="fg-order-wrap"><div class="fg-order" data-fg="order" role="list" aria-label="行动顺序"></div></div>' +
        '<button type="button" class="fg-logbtn" data-fg="log" title="查看战斗记录">' + ico('book', 22) + '<span>记录</span></button>' +
        '<div class="fg-wind" data-fg="wind" aria-label="风速风向"></div>' +
        '<div class="fg-life" data-fg="life" aria-label="总生命"></div>' +
        '<div class="fg-stage" data-fg="stage" aria-label="关卡"></div>' +
      '</header>' +
      '<section class="fg-field" aria-label="像素战场">' +
        '<canvas class="fg-canvas" width="1200" height="540" data-fg="canvas"></canvas>' +
        '<div class="fg-threat" data-fg="threat" hidden></div>' +
        '<div class="fg-forecast" data-fg="forecast" aria-live="polite" hidden></div>' +
        '<div class="fg-turnhint" data-fg="hint"></div>' +
      '</section>' +
      '<button type="button" class="fg-hero" data-fg="hero" aria-label="查看当前单位详情"></button>' +
      '<footer class="fg-dash" aria-label="主炮操作台">' +
        '<div class="fg-gaugecol">' +
          '<div class="fg-gauge" data-fg="gauge">' + gaugeHtml + '</div>' +
          '<div class="fg-angle-btns">' +
            '<button type="button" class="fg-angle-btn" data-fg="angle-down" aria-label="调低角度" title="调低角度">' + ico('minus', 22) + '</button>' +
            '<button type="button" class="fg-angle-btn" data-fg="angle-up" aria-label="调高角度" title="调高角度">' + ico('plus', 22) + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="fg-main">' +
          '<div class="fg-charge-row">' +
            '<button type="button" class="fg-flip fg-flip-l" data-fg="flip-l" aria-label="炮口翻向左侧" title="翻向左侧">' + ico('left', 22) + '<span>翻向</span></button>' +
            '<div class="fg-chargebox">' +
              '<div class="fg-charge-head">' +
                '<span class="fg-charge-title">' + ico('sp', 17) + '<span>蓄力</span></span>' +
                '<span class="fg-prev-read is-empty" data-fg="prev-read">尚无上次记录</span>' +
                '<span class="fg-power-wrap"><span class="fg-power-num" data-fg="power-num">000</span><span class="fg-power-den">/100</span></span>' +
              '</div>' +
              '<div class="fg-chargebar" data-fg="chargebar" role="progressbar" aria-label="蓄力值" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">' +
                '<div class="fg-charge-fill" data-fg="charge-fill"></div>' +
                '<div class="fg-charge-ticks">' + buildChargeTicks() + '</div>' +
                '<div class="fg-charge-knob" data-fg="charge-knob"></div>' +
                '<div class="fg-prev-power" data-fg="prev-power" style="display:none"></div>' +
              '</div>' +
            '</div>' +
            '<button type="button" class="fg-flip fg-flip-r" data-fg="flip-r" aria-label="炮口翻向右侧" title="翻向右侧">' + ico('right', 22) + '<span>翻向</span></button>' +
          '</div>' +
          '<div class="fg-ctl-row">' +
            '<div class="fg-movegroup">' +
              '<button type="button" class="fg-movebtn" data-fg="move-l" aria-label="向左走位" title="向左走位">' + ico('left', 20) + '<span>走位</span></button>' +
              '<button type="button" class="fg-movebtn" data-fg="move-r" aria-label="向右走位" title="向右走位"><span>走位</span>' + ico('right', 20) + '</button>' +
            '</div>' +
            '<button type="button" class="fg-ammo" data-fg="ammo" style="flex:0 0 166px;width:166px;padding:0 6px;gap:5px" aria-label="切换弹药" title="切换弹药"></button>' +
            '<div class="fg-items">' +
              '<div class="fg-items-head"><span>道具</span><span class="fg-items-hint">有限</span></div>' +
              '<div class="fg-items-list" data-fg="items"></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="fg-skills" data-fg="skills" aria-label="技能"></div>' +
        '<button type="button" class="fg-launch" data-fg="launch" aria-label="发射键，长按蓄力，松开发射">' +
          '<span class="fg-launch-fill" data-fg="launch-fill"></span>' +
          '<span class="fg-launch-top" data-fg="launch-top">长按蓄力</span>' +
          '<span class="fg-launch-mid">' + ico('fire', 36) + '<span class="fg-launch-word">发射</span></span>' +
          '<span class="fg-launch-bot" data-fg="launch-bot">松开发射</span>' +
        '</button>' +
      '</footer>';

    const el = {};
    const refNodes = root.querySelectorAll('[data-fg]');
    for (let i = 0; i < refNodes.length; i++) {
      const node = refNodes[i];
      const key = node.getAttribute('data-fg');
      if (!key) continue;
      el[key] = node;
      el[key.replace(/-([a-z])/g, function (_, ch) { return ch.toUpperCase(); })] = node;
    }

    const gNeedle = el.gauge ? el.gauge.querySelector('[data-gauge="needle"]') : null;
    const gPrev = el.gauge ? el.gauge.querySelector('[data-gauge="prev"]') : null;
    const gVal = el.gauge ? el.gauge.querySelector('[data-gauge="val"]') : null;

    let ctx = null;
    try { ctx = el.canvas ? el.canvas.getContext('2d') : null; } catch (err) { ctx = null; }
    if (!ctx) toast('无法初始化战场画布');

    // ---------- 数据与规则辅助 ----------

    function findUnit(bb, uid) {
      if (!bb || !Array.isArray(bb.units)) return null;
      for (let i = 0; i < bb.units.length; i++) {
        const u = bb.units[i];
        if (u && (u.id === uid || u.name === uid)) return u;
      }
      return null;
    }

    function activeOf(bb) {
      if (!bb) return null;
      let u = null;
      try { u = B.active(bb); } catch (err) { u = null; }
      if (!u) u = findUnit(bb, bb.active);
      if (!u && Array.isArray(bb.units) && bb.units.length) u = bb.units[0];
      return u || null;
    }

    function activeUnitNow() {
      return activeOf(state.b);
    }

    function activeSide() {
      if (state.busy) return 'p';
      const u = activeUnitNow();
      return u && u.side === 'e' ? 'e' : 'p';
    }

    function isLowHp(u) {
      if (!u) return false;
      const maxHp = num(u.maxHp, 0);
      const hp = num(u.hp, 0);
      return maxHp > 0 && hp * 5 <= maxHp * 2;
    }

    const WEAR_MODES = ['normal', 'd75', 'damage', 'd25', 'ko'];
    const WEAR_LEVELS = { normal: 0, d75: 1, damage: 2, d25: 3, ko: 4, pixel: 0 };
    const WEAR_LABELS = {
      normal: '完好',
      d75: '轻损',
      damage: '战损',
      d25: '重伤',
      ko: '倒下',
      pixel: '像素'
    };

    function hasWearApi() {
      const wear = W.Wear;
      if (!wear || (typeof wear !== 'object' && typeof wear !== 'function')) return false;
      return typeof wear.mode === 'function' || typeof wear.record === 'function' ||
        typeof wear.label === 'function' || Array.isArray(wear.modes);
    }

    function validWearMode(mode) {
      return typeof mode === 'string' && WEAR_MODES.indexOf(mode) !== -1;
    }

    function fallbackWearLevel(mode) {
      const key = mode === null || mode === undefined ? '' : String(mode);
      return Object.prototype.hasOwnProperty.call(WEAR_LEVELS, key) ? WEAR_LEVELS[key] : 0;
    }

    function fallbackWearMode(hp, maxHp) {
      const h = num(hp, 0);
      const m = num(maxHp, 0);
      if (!(h > 0)) return 'ko';
      if (!(m > 0)) return 'normal';
      if (h * 100 > m * 75) return 'normal';
      if (h * 100 > m * 50) return 'd75';
      if (h * 100 > m * 25) return 'damage';
      return 'd25';
    }

    // W.Wear 缺失时沿用旧的常态/战损两档，避免旧宿主不认识新图键。
    function wearModeOf(u) {
      if (!u) return 'normal';
      const wear = W.Wear;
      if (wear && typeof wear.mode === 'function') {
        try {
          const mode = wear.mode(num(u.hp, 0), num(u.maxHp, 0));
          if (validWearMode(mode)) return mode;
        } catch (err) { /* 回退内置血量档 */ }
        return fallbackWearMode(u.hp, u.maxHp);
      }
      if (hasWearApi()) return fallbackWearMode(u.hp, u.maxHp);
      return isLowHp(u) ? 'damage' : 'normal';
    }

    function wearLabelOf(mode) {
      const wear = W.Wear;
      if (wear && typeof wear.label === 'function') {
        try {
          const text = wear.label(mode);
          if (text !== null && text !== undefined && String(text).trim()) return String(text);
        } catch (err) { /* 回退内置中文标签 */ }
      }
      const key = mode === null || mode === undefined ? '' : String(mode);
      return Object.prototype.hasOwnProperty.call(WEAR_LABELS, key) ? WEAR_LABELS[key] : WEAR_LABELS.normal;
    }

    function wearViewOf(u) {
      const mode = wearModeOf(u);
      return {
        mode: mode,
        label: wearLabelOf(mode),
        show: hasWearApi() || mode !== 'normal'
      };
    }

    // 以下为缺失 W.Wear.record 时的本地兜底；仅提升历史档位，75% 不写入旧 unlocked 名单。
    function fallbackCleanWear(profile) {
      if (!profile || typeof profile !== 'object') return [];
      const merged = Object.create(null);
      const order = [];
      function add(rawName, rawLevel, legacy) {
        const nm = rawName === null || rawName === undefined ? '' : String(rawName).trim();
        if (!nm) return;
        let lv = Math.floor(Number(rawLevel));
        if (!isFinite(lv) || lv < 1) lv = legacy ? 2 : 0;
        if (lv < 1) return;
        if (lv > 4) lv = 4;
        if (!Object.prototype.hasOwnProperty.call(merged, nm)) {
          merged[nm] = lv;
          order.push(nm);
        } else if (lv > merged[nm]) {
          merged[nm] = lv;
        }
      }
      if (Array.isArray(profile.wear)) {
        for (let i = 0; i < profile.wear.length; i++) {
          const it = profile.wear[i];
          if (!it || typeof it !== 'object') continue;
          add(it.name, it.level, false);
        }
      }
      if (Array.isArray(profile.unlocked)) {
        for (let i = 0; i < profile.unlocked.length; i++) {
          const raw = profile.unlocked[i];
          if (typeof raw !== 'string') continue;
          add(raw, 2, true);
        }
      }
      const out = [];
      for (let i = 0; i < order.length; i++) out.push({ name: order[i], level: merged[order[i]] });
      profile.wear = out;
      return out;
    }

    function fallbackWearLevelOf(profile, name) {
      if (!profile || typeof profile !== 'object') return 0;
      const nm = name === null || name === undefined ? '' : String(name).trim();
      if (!nm) return 0;
      let best = 0;
      if (Array.isArray(profile.wear)) {
        for (let i = 0; i < profile.wear.length; i++) {
          const it = profile.wear[i];
          if (!it || typeof it !== 'object') continue;
          if (String(it.name === null || it.name === undefined ? '' : it.name).trim() !== nm) continue;
          const lv = Math.floor(Number(it.level));
          if (isFinite(lv) && lv > best) best = lv > 4 ? 4 : lv;
        }
      }
      if (Array.isArray(profile.unlocked) && best < 2) {
        for (let i = 0; i < profile.unlocked.length; i++) {
          const oldName = profile.unlocked[i];
          if (typeof oldName === 'string' && oldName.trim() === nm) {
            best = 2;
            break;
          }
        }
      }
      return best < 0 ? 0 : best;
    }

    function fallbackRecord(profile, name, mode) {
      if (!profile || typeof profile !== 'object') return false;
      const nm = name === null || name === undefined ? '' : String(name).trim();
      if (!nm) return false;
      const target = fallbackWearLevel(mode);
      if (target <= 0) return false;
      const current = fallbackWearLevelOf(profile, nm);
      if (target <= current) return false;
      const list = fallbackCleanWear(profile);
      let hit = null;
      for (let i = 0; i < list.length; i++) {
        if (list[i].name === nm) { hit = list[i]; break; }
      }
      if (hit) hit.level = Math.max(hit.level, target);
      else list.push({ name: nm, level: target });
      profile.wear = list;
      if (target >= 2) {
        if (!Array.isArray(profile.unlocked)) profile.unlocked = [];
        if (profile.unlocked.indexOf(nm) === -1) profile.unlocked.push(nm);
      }
      return true;
    }

    function recordWear(name, mode) {
      const wear = W.Wear;
      if (wear && typeof wear.record === 'function') {
        try { return !!wear.record(prof, name, mode); } catch (err) { /* 回退本地记录 */ }
      }
      return fallbackRecord(prof, name, mode);
    }

    function scanUnlocks(bb) {
      if (!bb || !Array.isArray(bb.units)) return;
      let changed = false;
      if (!hasWearApi()) {
        for (let i = 0; i < bb.units.length; i++) {
          const u = bb.units[i];
          if (!u || !u.name) continue;
          if (isLowHp(u)) {
            const nm = String(u.name);
            if (prof.unlocked.indexOf(nm) === -1) {
              prof.unlocked.push(nm);
              changed = true;
            }
          }
        }
        if (changed) saveNow();
        return;
      }
      for (let i = 0; i < bb.units.length; i++) {
        const u = bb.units[i];
        if (!u) continue;
        const nm = u.name === null || u.name === undefined ? '' : String(u.name);
        if (!nm || !nm.trim()) continue;
        const mode = wearModeOf(u);
        if (mode === 'normal') continue;
        if (recordWear(nm, mode)) changed = true;
      }
      if (changed) saveNow();
    }

    function jobKeyOf(u) {
      if (!u) return null;
      let key = u.job !== undefined && u.job !== null ? u.job : null;
      try {
        if (!key && W.D && typeof W.D.job === 'function') key = W.D.job(u);
      } catch (err) { /* 忽略 */ }
      return key || null;
    }

    function unitHasJob(u) {
      if (!u || u.side === 'e') return false;
      if (Object.prototype.hasOwnProperty.call(u, 'job')) return !!u.job;
      return !!jobKeyOf(u);
    }

    function normalizeJoblessAmmo(bb) {
      if (!bb || !Array.isArray(bb.units)) return false;
      let changed = false;
      for (let i = 0; i < bb.units.length; i++) {
        const u = bb.units[i];
        if (!u || u.side === 'e' || unitHasJob(u)) continue;
        if (Number(u.ammo) !== 0) {
          u.ammo = 0;
          changed = true;
        }
      }
      return changed;
    }

    function jobDef(key) {
      try {
        if (key && W.D && W.D.jobs && W.D.jobs[key]) return W.D.jobs[key];
      } catch (err) { /* 忽略 */ }
      return null;
    }

    function jobAmmoNameByKey(key) {
      const def = jobDef(key);
      return def && def.ammo ? String(def.ammo) : '职业弹';
    }

    function unitKey(u) {
      if (!u) return '';
      if (u.id !== undefined && u.id !== null) return String(u.id);
      if (u.name !== undefined && u.name !== null) return String(u.name);
      return '';
    }

    function isAliveUnit(u) {
      return !!u && num(u.hp, 1) > 0;
    }

    function normRule(rule) {
      return rule === null || rule === undefined ? '' : String(rule).toLowerCase();
    }

    function ruleLabel(rule) {
      if (!rule) return '';
      const key = normRule(rule);
      try {
        if (W.UI && typeof W.UI.rule === 'function') {
          const text = W.UI.rule(rule);
          if (text) return String(text);
        }
      } catch (err) { /* 忽略 */ }
      return RULE_LABELS[key] || '常规索敌';
    }

    // 仅在战斗模块未提供 target 时兜底：嘲讽优先，再按八种规则取目标。
    function resolveTauntRef(bb, ref, depth) {
      if (ref === null || ref === undefined || ref === true || ref === false) return null;
      if (typeof ref === 'string' || typeof ref === 'number') return findUnit(bb, ref);
      if (typeof ref !== 'object' || num(depth, 0) > 2) return null;
      const direct = [ref.id, ref.uid, ref.name];
      for (let i = 0; i < direct.length; i++) {
        const v = direct[i];
        if (typeof v !== 'string' && typeof v !== 'number') continue;
        const u = findUnit(bb, v);
        if (u) return u;
      }
      const linked = [ref.target, ref.unit, ref.by, ref.source, ref.tauntBy];
      for (let i = 0; i < linked.length; i++) {
        const u = resolveTauntRef(bb, linked[i], num(depth, 0) + 1);
        if (u) return u;
      }
      return null;
    }

    function tauntTargetOf(bb, enemy) {
      if (!bb || !enemy) return null;
      const keys = ['taunt', 'tauntBy', 'tauntedBy', 'tauntTarget', 'forcedTarget', 'lure'];
      for (let i = 0; i < keys.length; i++) {
        const ref = enemy[keys[i]];
        const refs = Array.isArray(ref) ? ref : [ref];
        for (let j = 0; j < refs.length; j++) {
          const t = resolveTauntRef(bb, refs[j], 0);
          if (t && t.side !== 'e' && isAliveUnit(t)) return t;
        }
      }
      return null;
    }

    function fallbackTarget(bb, enemy) {
      if (!bb || !enemy || !Array.isArray(bb.units)) return null;
      const allies = [];
      for (let i = 0; i < bb.units.length; i++) {
        const u = bb.units[i];
        if (u && u.side !== 'e' && isAliveUnit(u)) allies.push(u);
      }
      if (!allies.length) return null;
      const taunt = tauntTargetOf(bb, enemy);
      if (taunt) return taunt;
      const rule = normRule(enemy.rule) || 'high';
      let best = null;
      let bestScore = Infinity;
      for (let i = 0; i < allies.length; i++) {
        const u = allies[i];
        let score;
        if (rule === 'low') score = num(u.hp, 0);
        else if (rule === 'weak') score = num(u.atk, 0);
        else if (rule === 'strong') score = -num(u.atk, 0);
        else if (rule === 'ratio') {
          const maxHp = num(u.maxHp, 0);
          score = maxHp > 0 ? Math.max(0, num(u.hp, 0)) / maxHp : 0;
        } else if (rule === 'near') {
          const dx = num(u.x, 0) - num(enemy.x, 0);
          const dy = num(u.y, 0) - num(enemy.y, 0);
          score = dx * dx + dy * dy;
        } else if (rule === 'summit') score = num(u.y, 0);
        else if (rule === 'valley') score = -num(u.y, 0);
        else score = -num(u.hp, 0);
        if (best === null || score < bestScore) {
          best = u;
          bestScore = score;
        }
      }
      return best;
    }

    function predictTarget(bb, enemy) {
      if (!bb || !enemy) return null;
      if (B && typeof B.target === 'function') {
        let target = null;
        let faulted = false;
        try { target = B.target(bb, enemy); } catch (err) { faulted = true; }
        if (typeof target === 'string') target = findUnit(bb, target);
        if (!target || typeof target !== 'object') {
          const ref = enemy.id !== undefined && enemy.id !== null ? enemy.id : enemy.name;
          try {
            target = B.target(bb, ref);
          } catch (err2) {
            faulted = true;
            target = null;
          }
          if (typeof target === 'string') target = findUnit(bb, target);
        }
        if (target && typeof target === 'object') return target;
        if (!faulted) return null;
      }
      return fallbackTarget(bb, enemy);
    }

    function nextEnemyForForecast(bb) {
      if (!bb || !Array.isArray(bb.units) || bb.result) return null;
      const current = activeOf(bb);
      const currentId = unitKey(current);
      const seen = Object.create(null);
      let list = null;
      try { if (typeof B.order === 'function') list = B.order(bb, MAX_ORDER); } catch (err) { list = null; }
      if (Array.isArray(list)) {
        for (let i = 0; i < list.length; i++) {
          let u = list[i];
          if (typeof u === 'string') u = findUnit(bb, u);
          if (!u || typeof u !== 'object') continue;
          const uid = unitKey(u);
          if (!uid || seen[uid] || uid === currentId) continue;
          seen[uid] = true;
          const canonical = findUnit(bb, uid);
          const unit = canonical || u;
          if (unit.side === 'e' && isAliveUnit(unit)) return unit;
        }
      }
      const rest = [];
      for (let i = 0; i < bb.units.length; i++) {
        const u = bb.units[i];
        if (!u || typeof u !== 'object' || u.side !== 'e' || !isAliveUnit(u)) continue;
        const uid = unitKey(u);
        if (!uid || uid === currentId || seen[uid]) continue;
        rest.push({ u: u, at: num(u.at, 0), idx: i });
      }
      rest.sort(function (x, y) {
        if (x.at !== y.at) return x.at - y.at;
        return x.idx - y.idx;
      });
      return rest.length ? rest[0].u : null;
    }

    function jobLabel(u) {
      if (!u) return '未知';
      if (u.side === 'e') {
        const rule = ruleLabel(u.rule);
        if (u.boss) return rule ? '首领 · ' + rule : '首领';
        return rule || '敌军';
      }
      if (!unitHasJob(u)) return '未转职';
      const def = jobDef(jobKeyOf(u));
      return def && def.name ? String(def.name) : '基础炮';
    }

    function ruleTip(rule) {
      const key = normRule(rule);
      return RULE_TIPS[key] || '按当前索敌规则选择我方目标';
    }

    // 右侧立绘信息栏用的简短职业/索敌标签；首领身份已由左上角标展示。
    function heroJobLabel(u) {
      if (!u) return '未知';
      if (u.side === 'e') {
        return ruleLabel(u.rule) || (u.boss ? '首领' : '敌军');
      }
      if (!unitHasJob(u)) return '未转职';
      const def = jobDef(jobKeyOf(u));
      return def && def.name ? String(def.name) : '基础炮';
    }

    // 标签悬浮时的完整解释。
    function heroJobTitle(u) {
      if (!u) return '';
      if (u.side === 'e') {
        const ruleText = ruleLabel(u.rule) || '常规索敌';
        return (u.boss ? '首领 · ' : '') + '索敌规则：' + ruleText + '（' + ruleTip(u.rule) + '）';
      }
      if (!unitHasJob(u)) return '未转职，仅可使用普通弹';
      const def = jobDef(jobKeyOf(u));
      const nm = def && def.name ? String(def.name) : '基础炮';
      const desc = def && def.desc ? String(def.desc) : '';
      return desc ? nm + '：' + desc : nm;
    }

    function skillDef(key) {
      try {
        if (key && W.D && W.D.skills && W.D.skills[key]) return W.D.skills[key];
      } catch (err) { /* 忽略 */ }
      return null;
    }

    function itemsDict() {
      try {
        if (W.D && W.D.items && typeof W.D.items === 'object') return W.D.items;
      } catch (err) { /* 忽略 */ }
      return {};
    }

    function portrait(p, mode, cls) {
      try {
        if (typeof a.portrait === 'function') {
          const out = a.portrait(p, mode, cls);
          if (typeof out === 'string' && out) return out;
        }
      } catch (err) { /* 回退到文字徽记 */ }
      const ch = esc(String(p && p.name ? p.name : '？').slice(0, 1));
      const sideCls = p && p.side === 'e' ? ' is-enemy' : '';
      return '<span class="fg-face-fb ' + esc(cls || '') + sideCls + '" aria-hidden="true">' + ch + '</span>';
    }

    function canActIdle() {
      return !state.disposed && !state.ended && !state.busy && !state.curtain && !isPaused() &&
        state.focused && !document.hidden && !!state.b && !state.b.result;
    }

    function canPlayerAct() {
      if (!canActIdle()) return false;
      const u = activeUnitNow();
      return !!u && u.side !== 'e';
    }

    function canAimNow() {
      return canPlayerAct() && !state.charge;
    }

    function lockReason() {
      if (state.curtain) return '阵亡演出播放中，请稍候';
      if (state.ended || (state.b && state.b.result)) return '战斗已结束';
      if (state.busy) return '炮弹出膛中，请稍候';
      if (state.charge) return '蓄力中，松开' + keyPhrase('Space', false) + '可发射';
      if (isPaused()) return '弹窗打开中，暂时无法操作';
      if (!state.focused || document.hidden) return '窗口未激活，暂时无法操作';
      const u = activeUnitNow();
      if (u && u.side === 'e') return '敌方行动中，请稍候';
      return '当前无法操作';
    }

    function deny(message) {
      const text = message || '当前无法操作';
      const now = nowMs();
      if (state.lastDenyText === text && now - state.lastDenyAt < 650) return;
      state.lastDenyAt = now;
      state.lastDenyText = text;
      toast(text);
      sfx('drop');
    }

    function getSpeed() {
      let s = 1;
      try { s = Number(prof.speed); } catch (err) { s = 1; }
      if (!isFinite(s) || s <= 0) s = 1;
      return clamp(s, 0.25, 4);
    }

    function hitSoundOf(result) {
      if (!result || typeof result !== 'object') return 'wind';
      let hit = false;
      let heal = false;
      let guard = false;
      let burst = false;
      if (Array.isArray(result.shots)) {
        for (let i = 0; i < result.shots.length; i++) {
          if (result.shots[i] && result.shots[i].hit) hit = true;
        }
      }
      if (Array.isArray(result.bursts) && result.bursts.length) burst = true;
      if (Array.isArray(result.events)) {
        for (let i = 0; i < result.events.length; i++) {
          const ev = result.events[i];
          const text = String(ev && ev.text ? ev.text : '');
          if (/治疗|回复|恢复/.test(text)) heal = true;
          if (/护盾|格挡|护卫|代挡|嘲讽/.test(text)) guard = true;
        }
      }
      if (heal) return 'heal';
      if (guard && !hit) return 'guard';
      if (hit || burst) return 'hit';
      if (result.support) return 'heal';
      return 'wind';
    }

    // ---------- 顶栏 ----------

    function fallbackOrder(bb) {
      if (!bb || !Array.isArray(bb.units)) return [];
      const list = bb.units.filter(function (u) { return u && num(u.hp, 1) > 0; });
      list.sort(function (a1, b1) { return num(a1.at, 0) - num(b1.at, 0); });
      return list.slice(0, MAX_ORDER);
    }

    function renderOrder(bb) {
      if (!el.order) return;
      let list = null;
      try { if (typeof B.order === 'function') list = B.order(bb, MAX_ORDER); } catch (err) { list = null; }
      if (!Array.isArray(list) || !list.length) list = fallbackOrder(bb);
      const seen = Object.create(null);
      let html = '';
      let count = 0;
      for (let i = 0; i < list.length && count < MAX_ORDER; i++) {
        let u = list[i];
        if (typeof u === 'string') u = findUnit(bb, u);
        if (!u || typeof u !== 'object') continue;
        const uid = String(u.id !== undefined ? u.id : (u.name !== undefined ? u.name : ''));
        if (!uid || seen[uid]) continue;
        seen[uid] = true;
        const name = String(u.name !== undefined ? u.name : uid);
        const cur = bb && uid === String(bb.active);
        const side = u.side === 'e' ? 'e' : 'p';
        const label = '第' + (count + 1) + '位，' + (side === 'e' ? '敌方' : '我方') + name + (cur ? '，当前行动' : '');
        html += '<button type="button" role="listitem" class="fg-order-btn fg-' + (side === 'e' ? 'enemy' : 'ally') + (cur ? ' is-current' : '') + '"' +
          ' data-order-uid="' + esc(uid) + '"' +
          ' title="' + esc((count + 1) + ' · ' + name) + '"' +
          ' aria-label="' + esc(label) + '"' + (cur ? ' aria-current="true"' : '') + '>' +
          '<span class="fg-order-face">' + portrait(u, 'face', 'fg-face') + '</span>' +
          '<span class="fg-order-no">' + (count + 1) + '</span>' +
          (cur ? '<span class="fg-order-now">行动</span>' : '') +
          '</button>';
        count++;
      }
      el.order.innerHTML = html || '<span class="fg-order-empty">暂无行动单位</span>';
    }

    function renderWind(bb) {
      if (!el.wind) return;
      const w = num(bb && bb.wind, 0);
      let dir = '静风';
      let arrow = ico('target', 18);
      if (w > 0.05) { dir = '向右'; arrow = ico('right', 18); }
      else if (w < -0.05) { dir = '向左'; arrow = ico('left', 18); }
      const mag = fmtNum(Math.abs(w));
      el.wind.innerHTML =
        '<span class="fg-wind-ico">' + ico('wind', 24) + '</span>' +
        '<span class="fg-wind-txt">' +
          '<span class="fg-wind-lab">风速 · ' + dir + '</span>' +
          '<span class="fg-wind-val">' + arrow + '<b>' + mag + '</b><small>级</small></span>' +
        '</span>';
      el.wind.setAttribute('aria-label', '风速' + mag + '级，' + dir);
    }

    function renderLife() {
      if (!el.life) return;
      const now = Math.max(0, num(r.life, 0));
      const cap = Math.max(0, num(r.cap, 0));
      const pct = cap > 0 ? clamp(now / cap, 0, 1) * 100 : 0;
      el.life.innerHTML =
        '<span class="fg-life-ico">' + ico('heart', 24) + '</span>' +
        '<span class="fg-life-txt">' +
          '<span class="fg-life-top"><span>总生命</span><b>' + Math.round(now) + '<small> / ' + Math.round(cap) + '</small></b></span>' +
          '<span class="fg-life-bar"><span style="width:' + pct.toFixed(1) + '%"></span></span>' +
        '</span>';
      el.life.setAttribute('aria-label', '总生命' + Math.round(now) + '，上限' + Math.round(cap));
    }

    function renderStage() {
      if (!el.stage) return;
      let stage = num(r.stage, 0);
      if (!stage && r.node) stage = num(r.node.stage, 0);
      if (!stage) stage = 1;
      const nodeName = r.node && r.node.name ? String(r.node.name) : '战场';
      const rawKind = r.node && r.node.kind ? String(r.node.kind) : 'normal';
      const kind = rawKind === 'boss' ? 'boss' : (rawKind === 'elite' ? 'elite' : 'normal');
      const kindLabel = kind === 'boss' ? '首领战' : (kind === 'elite' ? '精英战' : '遭遇战');
      el.stage.innerHTML =
        '<span class="fg-stage-top">第 ' + Math.round(stage) + ' 关 <em class="fg-stage-kind fg-kind-' + kind + '">' + kindLabel + '</em></span>' +
        '<span class="fg-stage-name">' + esc(nodeName) + '</span>';
      el.stage.setAttribute('aria-label', '第' + Math.round(stage) + '关，' + nodeName + '，' + kindLabel);
    }

    // ---------- 右侧当前角色 ----------

    function renderHero(bb) {
      if (!el.hero) return;
      const picked = state.inspectUid ? findUnit(bb, state.inspectUid) : null;
      if (state.inspectUid && !picked) state.inspectUid = null;
      const u = picked || activeOf(bb);
      if (!u) {
        el.hero.classList.remove('is-low', 'is-enemy', 'is-picked');
        el.hero.removeAttribute('data-wear-mode');
        el.hero.removeAttribute('data-wear-label');
        el.hero.innerHTML = '<span class="fg-hero-empty">暂无当前单位</span>';
        el.hero.setAttribute('aria-label', '当前单位不可用');
        return;
      }
      scanUnlocks(bb);
      const side = u.side === 'e' ? 'e' : 'p';
      const low = isLowHp(u);
      const wear = wearViewOf(u);
      const mode = wear.mode;
      const maxHp = Math.max(0, num(u.maxHp, 0));
      const hp = clamp(num(u.hp, 0), 0, maxHp);
      const hpRatio = maxHp > 0 ? hp / maxHp : 0;
      const hpNow = Math.max(0, Math.ceil(num(u.hp, 0)));
      const hpMax = Math.max(0, Math.ceil(num(u.maxHp, 0)));
      const shield = Math.max(0, Math.round(num(u.shield, 0)));
      const spNow = Math.max(0, Math.round(num(u.sp, 0)));
      const spMax = Math.max(0, Math.round(num(u.maxSp, 0)));
      const spRatio = spMax > 0 ? clamp(spNow / spMax, 0, 1) : 0;
      const sideText = side === 'e' ? '敌方' : '我方';
      const jobText = heroJobLabel(u);
      const jobTitle = heroJobTitle(u);

      let html = '';
      html += '<span class="fg-hero-side' + (side === 'e' ? ' fg-side-e' : '') + '">' + sideText + (u.boss ? ' · 首领' : '') + (picked ? ' · 已选' : '') + '</span>';
      html += '<span class="fg-hero-frame fg-wear-' + esc(mode) + '" data-wear-mode="' + esc(mode) + '"><span class="fg-hero-inner">' +
        portrait(u, mode, 'fg-art-img') +
        (wear.show ? '<span class="fg-hero-dmg fg-wear-tag" data-wear-mode="' + esc(mode) + '">' + esc(wear.label) + '</span>' : '') +
        '</span></span>';
      html += '<span class="fg-hero-zoom" aria-hidden="true">' + ico('target', 18) + '</span>';
      html += '<span class="fg-hero-info">' +
        '<span class="fg-hero-name-row">' +
          '<span class="fg-hero-name">' + esc(u.name) + '</span>' +
          '<span class="fg-hero-job" title="' + esc(jobTitle) + '" aria-label="' + esc(jobTitle) + '">' + esc(jobText) + '</span>' +
        '</span>' +
        '<span class="fg-hero-hprow"><span>生命</span><span class="fg-hero-hpnum">' + hpNow + ' / ' + hpMax + '</span></span>' +
        '<span class="fg-hero-hpbar"><span class="fg-hero-hpfill" style="width:' + (hpRatio * 100).toFixed(1) + '%"></span></span>' +
        '<span class="fg-hero-meta">' +
          '<span class="fg-hero-chip fg-atk"><span class="fg-hero-chip-lab">攻击</span><b>' + esc(fmtNum(num(u.atk, 0))) + '</b></span>' +
          '<span class="fg-hero-chip fg-spd"><span class="fg-hero-chip-lab">速度</span><b>' + esc(fmtNum(num(u.speed, 0))) + '</b></span>' +
          '<span class="fg-hero-chip fg-arm"><span class="fg-hero-chip-lab">护甲</span><b>' + esc(Math.round(num(u.armor, 0) * 100) + '%') + '</b></span>' +
          '<span class="fg-hero-more">' + ico('right', 14) + '<span>详情</span></span>' +
        '</span>' +
        '<span class="fg-hero-spbar"><span class="fg-hero-spfill" style="width:' + (spRatio * 100).toFixed(1) + '%"></span></span>' +
        '</span>';

      el.hero.innerHTML = html;
      el.hero.classList.toggle('is-low', low);
      el.hero.classList.toggle('is-enemy', side === 'e');
      el.hero.classList.toggle('is-picked', !!picked);
      el.hero.setAttribute('data-wear-mode', mode);
      el.hero.setAttribute('data-wear-label', wear.label);
      el.hero.setAttribute('aria-label', '查看' + sideText + '单位' + String(u.name || '') + '详情' +
        (wear.show ? '，状态：' + wear.label : ''));
      el.hero.setAttribute('title', picked ? '已选中该单位，点击查看完整属性' : '点击查看完整属性（默认显示当前行动单位）');
    }

    // ---------- 仪表盘 ----------

    function updateAngleUI(u) {
      if (el.gauge) el.gauge.classList.toggle('is-locked', !canAimNow());
      const angle = clamp(num(u && u.angle, 45), ANGLE_MIN, ANGLE_MAX);
      const dir = num(u && u.dir, 1) >= 0 ? 1 : -1;
      if (gNeedle) gNeedle.setAttribute('transform', 'rotate(' + gaugeDeg(angle).toFixed(2) + ' 80 104)');
      if (gVal) gVal.textContent = Math.round(angle) + '°';
      if (el.flipL) el.flipL.classList.toggle('is-active', dir < 0);
      if (el.flipR) el.flipR.classList.toggle('is-active', dir > 0);
      if (el.flipL) el.flipL.setAttribute('aria-pressed', dir < 0 ? 'true' : 'false');
      if (el.flipR) el.flipR.setAttribute('aria-pressed', dir > 0 ? 'true' : 'false');

      const prev = u && u.prev && typeof u.prev === 'object' ? u.prev : null;
      const hasPrev = !!prev && isFinite(Number(prev.angle)) && isFinite(Number(prev.power));
      if (hasPrev) {
        const pa = clamp(Number(prev.angle), ANGLE_MIN, ANGLE_MAX);
        const pp = clamp(Number(prev.power), 0, 100);
        if (gPrev) {
          gPrev.setAttribute('transform', 'rotate(' + gaugeDeg(pa).toFixed(2) + ' 80 104)');
          gPrev.style.display = '';
        }
        if (el.prevPower) {
          el.prevPower.style.display = 'block';
          el.prevPower.style.left = pp.toFixed(1) + '%';
          el.prevPower.setAttribute('title', '上次力度 ' + Math.round(pp));
        }
        if (el.prevRead) {
          el.prevRead.textContent = '上次 力度 ' + Math.round(pp) + ' · 角度 ' + Math.round(pa) + '°';
          el.prevRead.classList.remove('is-empty');
        }
      } else {
        if (gPrev) gPrev.style.display = 'none';
        if (el.prevPower) el.prevPower.style.display = 'none';
        if (el.prevRead) {
          el.prevRead.textContent = '尚无上次记录';
          el.prevRead.classList.add('is-empty');
        }
      }
    }

    function updateChargeUI(level) {
      const raw = clamp(num(level, 0), 0, 100);
      const v = Math.round(raw);
      const txt = v === 0 ? '000' : String(v).padStart(3, '0');
      if (el.powerNum && el.powerNum.textContent !== txt) el.powerNum.textContent = txt;
      const pct = raw.toFixed(2) + '%';
      if (el.chargeFill && el.chargeFill.style.width !== pct) el.chargeFill.style.width = pct;
      if (el.chargeKnob && el.chargeKnob.style.left !== pct) el.chargeKnob.style.left = pct;
      if (el.launchFill) {
        const lh = raw > 0 ? raw.toFixed(1) + '%' : '0%';
        if (el.launchFill.style.height !== lh) el.launchFill.style.height = lh;
      }
      if (el.chargebar) el.chargebar.setAttribute('aria-valuenow', String(v));
    }

    function renderAmmo(u) {
      if (!el.ammo) return;
      const eMain = keyLabel('KeyE', false);
      const eAll = keyLabel('KeyE', true);
      let name = '普通弹';
      let keyHint = eMain + ' 切弹 · 耗' + AMMO_SWAP_COST + '体力';
      let keyHtml = '';
      let iconKey = 'gun';
      let title = '切换弹药（' + eAll + '）';
      let aria = '切换弹药，按键' + eAll;
      let untrained = false;
      let mode = 'job';
      if (!u) {
        name = '无弹药';
        keyHint = '待机';
        iconKey = 'empty';
        title = '当前无法切换弹药';
        aria = title;
        mode = 'none';
      } else if (u.side === 'e') {
        name = '敌方弹';
        keyHint = '敌方';
        iconKey = 'target';
        title = '敌方弹药';
        aria = title;
        mode = 'enemy';
      } else if (!unitHasJob(u)) {
        name = '普通弹';
        keyHint = '未转职';
        iconKey = 'gun';
        title = '未转职，仅可使用普通弹，无法切换弹药（' + eAll + '）';
        aria = '未转职，仅可使用普通弹，无法切换弹药';
        untrained = true;
        mode = 'untrained';
      } else {
        const jk = jobKeyOf(u);
        const jobAmmoName = jk ? jobAmmoNameByKey(jk) : '职业弹';
        const onJob = Number(u.ammo) === 1;
        name = onJob ? jobAmmoName : '普通弹';
        iconKey = onJob ? (jk || 'gun') : 'gun';
        title = onJob
          ? '当前为' + jobAmmoName + '，按' + keyPhrase('KeyE', true) + '切回普通弹，每次消耗 ' + AMMO_SWAP_COST + ' 体力'
          : '当前为普通弹，按' + keyPhrase('KeyE', true) + '切换' + jobAmmoName + '，每次消耗 ' + AMMO_SWAP_COST + ' 体力';
        aria = '当前' + name + '，按' + keyPhrase('KeyE', true) + '切换弹药，每次消耗 ' + AMMO_SWAP_COST + ' 体力';
        mode = 'job';
      }
      if (mode === 'job') {
        keyHtml = esc(eMain) + ' 切弹 · <b class="fg-ammo-cost" style="color:#ffbf39;font-weight:900">耗' + AMMO_SWAP_COST + '体力</b>';
      } else if (mode === 'untrained') {
        keyHtml = '<b class="fg-ammo-nojob" style="color:#ffbf39;font-weight:900">' + esc(keyHint) + '</b>';
      } else {
        keyHtml = esc(keyHint);
      }
      el.ammo.innerHTML =
        '<span class="fg-ammo-ico">' + ico(iconKey, 18) + '</span>' +
        '<span class="fg-ammo-txt">' +
          '<span class="fg-ammo-key">' + keyHtml + '</span>' +
          '<span class="fg-ammo-name">' + esc(name) + '</span>' +
        '</span>';
      el.ammo.title = title;
      el.ammo.setAttribute('aria-label', aria);
      el.ammo.setAttribute('data-ammo-mode', mode);
      el.ammo.setAttribute('data-ammo-cost', String(AMMO_SWAP_COST));
      el.ammo.classList.toggle('is-untrained', untrained);
      if (untrained) {
        el.ammo.setAttribute('aria-disabled', 'true');
        el.ammo.style.opacity = '0.84';
        el.ammo.style.filter = 'saturate(0.55)';
      } else {
        el.ammo.removeAttribute('aria-disabled');
        el.ammo.style.opacity = '';
        el.ammo.style.filter = '';
      }
    }

    function buildSkillsDOM(u, canAim) {
      if (!el.skills) return;
      const keys = u && Array.isArray(u.skills) ? u.skills.slice(0, 3) : [];
      const selected = u && Array.isArray(u.selected) ? u.selected : [];
      let html = '';
      for (let i = 0; i < 3; i++) {
        const key = keys[i];
        const action = 'Digit' + (i + 1);
        const slotFull = keyLabel(action, true);
        const slotCap = compactKeyLabel(action);
        if (!key) {
          html += '<button type="button" class="fg-skill is-empty" disabled aria-label="技能位' + (i + 1) + '为空，按键' + esc(slotFull) + '">' +
            '<span class="fg-skill-slot" aria-hidden="true" title="' + esc(slotFull) + '">' + esc(slotCap) + '</span><span class="fg-skill-empty">空技能位</span></button>';
          continue;
        }
        const def = skillDef(key);
        const name = def && def.name ? String(def.name) : '技能';
        const cost = def && def.cost !== undefined && def.cost !== null ? String(def.cost) : '—';
        const desc = def && def.desc ? String(def.desc) : name;
        const on = selected.indexOf(key) !== -1;
        html += '<button type="button" class="fg-skill' + (on ? ' is-on' : '') + '"' +
          ' data-skill="' + esc(key) + '" data-slot="' + (i + 1) + '"' +
          ' aria-pressed="' + (on ? 'true' : 'false') + '"' +
          ' aria-label="' + esc('技能' + (i + 1) + '：' + name + '，按键' + slotFull + '，体力 ' + cost + (on ? '，已选' : '')) + '"' +
          ' title="' + esc(desc + '（' + slotFull + '）') + '"' + (canAim ? '' : ' disabled') + '>' +
          '<span class="fg-skill-slot" aria-hidden="true" title="' + esc(slotFull) + '">' + esc(slotCap) + '</span>' +
          '<span class="fg-skill-main">' +
            '<span class="fg-skill-name">' + esc(name) + '</span>' +
            '<span class="fg-skill-cost">' + ico('sp', 14) + '<span>体力 ' + esc(cost) + '</span></span>' +
          '</span>' +
          (on ? '<span class="fg-skill-on">已选</span>' : '') +
          '</button>';
      }
      el.skills.innerHTML = html;
    }

    function buildItemsDOM(canAim) {
      if (!el.items) return;
      const inv = r.items && typeof r.items === 'object' ? r.items : {};
      const defs = itemsDict();
      const keys = Object.keys(defs).filter(function (k) { return num(inv[k], 0) > 0; });
      if (!keys.length) {
        el.items.innerHTML = '<span class="fg-items-empty">暂无可用道具</span>';
        return;
      }
      let html = '';
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        const def = defs[key] || {};
        const count = Math.max(0, Math.floor(num(inv[key], 0)));
        const name = def.name ? String(def.name) : '道具';
        const desc = def.desc ? String(def.desc) : name;
        const disabled = !canAim || count <= 0;
        html += '<button type="button" class="fg-item" data-item="' + esc(key) + '" data-count="' + count + '"' +
          ' title="' + esc(desc) + '" aria-label="使用' + esc(name) + '，剩余' + count + '个"' + (disabled ? ' disabled' : '') + '>' +
          '<span class="fg-item-ico">' + ico(key, 16) + '</span>' +
          '<span class="fg-item-name">' + esc(name) + '</span>' +
          '<span class="fg-item-n">×' + count + '</span>' +
          '</button>';
      }
      el.items.innerHTML = html;
    }

    function renderDash(bb) {
      const u = activeOf(bb);
      const canAim = canPlayerAct() && !state.charge;
      updateAngleUI(u);
      renderAmmo(u);
      buildSkillsDOM(u, canAim);
      buildItemsDOM(canAim);
      updateChargeUI(state.charge ? state.charge.level : 0);
    }

    function applyStaticKeyLabels() {
      const upAll = keyLabel('ArrowUp', true);
      const downAll = keyLabel('ArrowDown', true);
      const leftAll = keyLabel('ArrowLeft', true);
      const rightAll = keyLabel('ArrowRight', true);
      const flipAll = keyLabel('KeyQ', true);
      const spaceAll = keyLabel('Space', true);
      const escAll = keyLabel('Escape', true);
      if (el.angleDown) {
        el.angleDown.title = '调低角度（' + downAll + '，按住连续调整）';
        el.angleDown.setAttribute('aria-label', '调低角度，按键' + downAll + '，按住连续调整');
      }
      if (el.angleUp) {
        el.angleUp.title = '调高角度（' + upAll + '，按住连续调整）';
        el.angleUp.setAttribute('aria-label', '调高角度，按键' + upAll + '，按住连续调整');
      }
      if (el.flipL) {
        el.flipL.title = '翻向左侧（' + flipAll + '）';
        el.flipL.setAttribute('aria-label', '炮口翻向左侧，按键' + flipAll);
      }
      if (el.flipR) {
        el.flipR.title = '翻向右侧（' + flipAll + '）';
        el.flipR.setAttribute('aria-label', '炮口翻向右侧，按键' + flipAll);
      }
      if (el.moveL) {
        el.moveL.title = '向左走位（' + leftAll + '，按住连续移动）';
        el.moveL.setAttribute('aria-label', '向左走位，按键' + leftAll + '，按住连续移动');
      }
      if (el.moveR) {
        el.moveR.title = '向右走位（' + rightAll + '，按住连续移动）';
        el.moveR.setAttribute('aria-label', '向右走位，按键' + rightAll + '，按住连续移动');
      }
      if (el.launch) {
        el.launch.title = '长按' + spaceAll + '蓄力，松开' + spaceAll + '发射；蓄力中按' + escAll + '取消';
        el.launch.setAttribute('aria-label', '发射键，长按蓄力，松开发射，按键' + spaceAll + '；蓄力中按' + escAll + '取消');
      }
      if (el.skills) {
        const list = keyLabel('Digit1', true) + '、' + keyLabel('Digit2', true) + '、' + keyLabel('Digit3', true);
        el.skills.setAttribute('aria-label', '技能，按键' + list);
      }
    }

    function refreshKeyLabels() {
      if (state.disposed) return;
      applyStaticKeyLabels();
      const bb = state.busy ? state.busy.oldB : state.b;
      const u = activeOf(bb);
      renderAmmo(u);
      buildSkillsDOM(u, canPlayerAct() && !state.charge);
      updateLaunchText();
      updateTurnHint();
    }

    function updateLaunchText() {
      if (!el.launchTop || !el.launchBot) return;
      let top = '长按蓄力';
      let bot = '松开发射 · ' + fitKeyText(keyLabel('Space', false), 5.5);
      if (state.curtain) {
        top = '演出中';
        bot = '操作锁定';
      } else if (state.ended) {
        top = '战斗结束';
        bot = '等待结算';
      } else if (state.charge) {
        top = '蓄力中';
        bot = '松开发射 · ' + fitKeyText(keyLabel('Escape', false), 5.5) + '取消';
      } else if (state.busy) {
        top = '炮弹出膛';
        bot = '操作锁定';
      } else if (!state.focused || document.hidden) {
        top = '窗口失焦';
        bot = '操作已锁定';
      } else if (isPaused()) {
        top = '已暂停';
        bot = '操作锁定';
      } else if (activeSide() === 'e') {
        top = '敌方行动中';
        bot = '敌方索敌 · 请稍候';
      } else if (!canPlayerAct()) {
        top = '待机';
        bot = '操作锁定';
      }
      if (el.launchTop.textContent !== top) el.launchTop.textContent = top;
      if (el.launchBot.textContent !== bot) el.launchBot.textContent = bot;
    }

    function updateTurnHint() {
      if (!el.hint) return;
      let text = '我方行动 · 手动瞄准';
      let enemy = false;
      if (state.curtain) {
        text = '阵亡演出 · 播放中';
      } else if (state.ended || (state.b && state.b.result)) {
        text = '战斗结束 · 等待结算';
      } else if (state.busy) {
        text = state.busy.isEnemy ? '敌方炮弹出膛中' : '我方炮弹出膛中';
        enemy = !!state.busy.isEnemy;
      } else if (state.charge) {
        text = '我方蓄力中 · 松开' + keyPhrase('Space', false) + '发射';
      } else if (isPaused()) {
        text = '已暂停 · 操作锁定';
      } else if (!state.focused || document.hidden) {
        text = '窗口失焦 · 操作锁定';
      } else if (state.enemyWait) {
        text = '敌方行动 · 索敌预告';
        enemy = true;
      } else if (activeSide() === 'e') {
        text = '敌方行动中';
        enemy = true;
      }
      if (el.hint.textContent !== text) el.hint.textContent = text;
      el.hint.className = 'fg-turnhint' + (enemy ? ' is-enemy' : '');
    }

    function updateControls() {
      const canAim = canPlayerAct() && !state.charge;
      const staticBtns = [el.angleDown, el.angleUp, el.moveL, el.moveR, el.flipL, el.flipR];
      for (let i = 0; i < staticBtns.length; i++) {
        if (staticBtns[i]) staticBtns[i].disabled = !canAim;
      }
      if (el.ammo) {
        const ammoUnit = state.busy ? activeOf(state.busy.oldB) : activeUnitNow();
        const noJobAlly = !!ammoUnit && ammoUnit.side !== 'e' && !unitHasJob(ammoUnit);
        el.ammo.disabled = !canAim || noJobAlly;
      }
      if (root && root.classList) {
        root.classList.toggle('is-charging', !!state.charge);
        root.classList.toggle('fg-enemy-turn', !state.ended && !state.busy && !state.curtain && activeSide() === 'e');
        root.classList.toggle('fg-player-turn', canAim);
      }
      if (el.launch) {
        const usable = canPlayerAct() || !!state.charge;
        el.launch.classList.toggle('is-off', !usable);
        el.launch.classList.toggle('is-charging', !!state.charge);
        el.launch.setAttribute('aria-disabled', usable ? 'false' : 'true');
        el.launch.setAttribute('aria-pressed', state.charge ? 'true' : 'false');
      }
      if (el.skills) {
        const skillBtns = el.skills.querySelectorAll('button[data-skill]');
        for (let i = 0; i < skillBtns.length; i++) skillBtns[i].disabled = !canAim;
      }
      if (el.items) {
        const itemBtns = el.items.querySelectorAll('button[data-item]');
        for (let i = 0; i < itemBtns.length; i++) {
          itemBtns[i].disabled = !canAim || num(itemBtns[i].getAttribute('data-count'), 0) <= 0;
        }
      }
      if (el.gauge) el.gauge.classList.toggle('is-locked', !canAim);
      updateLaunchText();
      updateTurnHint();
    }

    function syncAll() {
      if (state.disposed) return;
      if (!state.ended && r.battle) state.b = r.battle;
      const bb = state.busy ? state.busy.oldB : state.b;
      scanUnlocks(bb);
      if (!state.busy && state.b) scanUnlocks(state.b);
      if (!state.busy && state.b && normalizeJoblessAmmo(state.b)) saveNow();
      renderOrder(bb);
      renderWind(bb);
      renderLife();
      renderStage();
      renderHero(bb);
      renderDash(bb);
      renderThreat();
      renderForecast();
      updateControls();
    }

    // ---------- 敌方索敌预告 ----------

    function updateThreatBar() {
      const ew = state.enemyWait;
      const fill = state.threatFill;
      if (!ew || !fill) return;
      const pct = clamp(1 - ew.baseRemaining / ew.baseTotal, 0, 1) * 100;
      const w = pct.toFixed(1) + '%';
      if (fill.style.width !== w) fill.style.width = w;
    }

    function hideThreat() {
      if (el.threat && !el.threat.hidden) el.threat.hidden = true;
      if (el.threat) el.threat.innerHTML = '';
      state.threatSig = '';
      state.threatFill = null;
    }

    function renderThreat() {
      if (!el.threat) return;
      const bb = state.b;
      const show = !!state.enemyWait && !state.busy && !state.ended && !state.curtain && !!bb && !bb.result && activeSide() === 'e';
      if (!show) {
        hideThreat();
        return;
      }
      hideForecast();
      const enemy = activeOf(bb);
      const target = predictTarget(bb, enemy);
      const enemyId = unitKey(enemy);
      const targetId = unitKey(target);
      const tx = target ? clamp(num(target.x, 600), 30, 1170) : -1;
      const ty = target ? clamp(num(target.y, 360), 80, 520) : -1;
      const sig = [enemyId, targetId, tx, ty, state.enemyWait.key || ''].join('|');
      if (state.threatSig !== sig) {
        state.threatSig = sig;
        let inner = '';
        if (target) {
          const ry = clamp(ty - 44, 46, 500);
          inner += '<span class="fg-reticle" style="left:' + tx.toFixed(0) + 'px;top:' + ry.toFixed(0) + 'px">' +
            '<span class="fg-reticle-ring"></span><span class="fg-reticle-core"></span></span>';
        }
        const text = target
          ? esc((enemy && enemy.name ? enemy.name : '敌方') + ' 锁定 ' + (target.name || '目标'))
          : '正在搜索目标';
        inner += '<div class="fg-threat-tag">' +
          '<span class="fg-threat-face">' + portrait(target || enemy, 'face', 'fg-face') + '</span>' +
          '<span class="fg-threat-txt">' +
            '<b>敌方索敌预告</b>' +
            '<span>' + text + '</span>' +
            '<span class="fg-threat-bar"><i data-fg="threat-fill"></i></span>' +
          '</span>' +
          '</div>';
        el.threat.innerHTML = inner;
        el.threat.hidden = false;
        state.threatFill = el.threat.querySelector('[data-fg="threat-fill"]');
      }
      updateThreatBar();
    }

    // ---------- 玩家操作时的实时短预告 ----------

    function hideForecast() {
      if (el.forecast && !el.forecast.hidden) el.forecast.hidden = true;
      if (el.forecast && el.forecast.innerHTML) el.forecast.innerHTML = '';
      state.forecastSig = '';
    }

    function renderForecast() {
      if (!el.forecast) return;
      const bb = state.b;
      const active = activeOf(bb);
      const show = !!bb && !bb.result && !state.ended && !state.busy && !state.curtain && !state.enemyWait &&
        !!active && active.side !== 'e';
      if (!show) {
        hideForecast();
        return;
      }
      const enemy = nextEnemyForForecast(bb);
      if (!enemy) {
        hideForecast();
        return;
      }
      const target = predictTarget(bb, enemy);
      const shortRule = ruleLabel(enemy.rule) || '常规索敌';
      const enemyName = enemy.name !== undefined && enemy.name !== null && String(enemy.name) ? String(enemy.name) : '敌方';
      const targetName = target && target.name !== undefined && target.name !== null ? String(target.name) : '';
      const sig = [unitKey(enemy), enemyName, shortRule, unitKey(target), targetName].join('|');
      if (state.forecastSig === sig && !el.forecast.hidden) return;
      state.forecastSig = sig;
      const faceHtml = '<span class="fg-forecast-face">' + portrait(enemy, 'face', 'fg-face') + '</span>';
      const targetFaceHtml = target
        ? '<span class="fg-forecast-tface">' + portrait(target, 'face', 'fg-face') + '</span>'
        : '';
      const targetHtml = target
        ? '<b class="fg-forecast-target">' + esc(targetName || '我方单位') + '</b>'
        : '<span class="fg-forecast-none">暂无可用目标</span>';
      el.forecast.innerHTML =
        '<div class="fg-forecast-tag">' +
          faceHtml +
          '<span class="fg-forecast-main">' +
            '<span class="fg-forecast-head">' +
              '<b>下一步敌方预告</b>' +
              '<em class="fg-forecast-rule">规则 · ' + esc(shortRule) + '</em>' +
            '</span>' +
            '<span class="fg-forecast-line">' +
              '<b class="fg-forecast-enemy">' + esc(enemyName) + '</b>' +
              '<span class="fg-forecast-verb">预计打</span>' +
              targetHtml +
            '</span>' +
          '</span>' +
          targetFaceHtml +
        '</div>';
      el.forecast.hidden = false;
      el.forecast.setAttribute('aria-label',
        '下一步敌方预告，' + enemyName + '按' + shortRule + '规则' +
        (target ? '预计攻击' + (targetName || '我方单位') : '暂无可用目标'));
    }

    // ---------- 玩家操作 ----------

    function refreshAimOnly() {
      const u = activeUnitNow();
      updateAngleUI(u);
      renderForecast();
    }

    function adjustAngle(delta) {
      if (state.curtain) return false;
      if (!canAimNow()) { deny(lockReason()); return false; }
      if (!B || typeof B.aim !== 'function') { toast('无法调整角度'); return false; }
      const u = activeUnitNow();
      if (!u) { toast('未找到当前单位'); return false; }
      const next = clamp(num(u.angle, 45) + num(delta, 0), ANGLE_MIN, ANGLE_MAX);
      const dir = num(u.dir, 1) >= 0 ? 1 : -1;
      let res;
      try { res = B.aim(r, next, dir); } catch (err) { toast('调整角度失败'); return false; }
      if (isErr(res)) { toast(res); sfx('drop'); return false; }
      if (r.battle) state.b = r.battle;
      refreshAimOnly();
      return true;
    }

    function doMove(dx) {
      if (state.curtain) return false;
      if (!canAimNow()) { deny(lockReason()); return false; }
      if (!B || typeof B.move !== 'function') { toast('无法移动'); return false; }
      let res;
      try { res = B.move(r, dx); } catch (err) { toast('走位失败'); return false; }
      if (isErr(res)) { toast(res); sfx('drop'); return false; }
      if (typeof res === 'number' && !(res > 0)) return false;
      if (r.battle) state.b = r.battle;
      state.walkUntilClock = state.clock + 0.26;
      renderForecast();
      return true;
    }

    function doFlipDir(targetDir) {
      if (state.curtain) return false;
      if (!canAimNow()) { deny(lockReason()); return false; }
      if (!B || typeof B.aim !== 'function') { toast('无法调整方向'); return false; }
      const u = activeUnitNow();
      if (!u) { toast('未找到当前单位'); return false; }
      const cur = num(u.dir, 1) >= 0 ? 1 : -1;
      const next = targetDir === null || targetDir === undefined ? -cur : (targetDir < 0 ? -1 : 1);
      let res;
      try { res = B.aim(r, clamp(num(u.angle, 45), ANGLE_MIN, ANGLE_MAX), next); } catch (err) { toast('调整方向失败'); return false; }
      if (isErr(res)) { toast(res); sfx('drop'); return false; }
      if (r.battle) state.b = r.battle;
      sfx(next === cur ? 'tap' : 'switch');
      refreshAimOnly();
      return true;
    }

    function switchAmmo() {
      if (state.curtain) return;
      if (!canAimNow()) { deny(lockReason()); return; }
      const actor = activeUnitNow();
      if (!actor || actor.side === 'e') { deny(lockReason()); return; }
      if (!unitHasJob(actor)) { deny(NO_JOB_SWITCH_REASON); return; }
      if (!B || typeof B.swap !== 'function') { toast('无法切换弹药'); return; }
      let res;
      try { res = B.swap(r); } catch (err) { toast('切换弹药失败'); return; }
      if (isErr(res)) { toast(res); sfx('drop'); return; }
      if (r.battle) state.b = r.battle;
      sfx('switch');
      syncAll();
    }

    function activateSkill(key) {
      if (state.curtain) return;
      if (!canAimNow()) { deny(lockReason()); return; }
      if (!key) return;
      if (!B || typeof B.skill !== 'function') { toast('无法使用技能'); return; }
      let res;
      try { res = B.skill(r, key); } catch (err) { toast('技能操作失败'); return; }
      if (isErr(res)) { toast(res); sfx('drop'); return; }
      if (r.battle) state.b = r.battle;
      sfx('choose');
      syncAll();
    }

    function activateSkillSlot(index) {
      if (state.curtain) return;
      if (!canAimNow()) { deny(lockReason()); return; }
      const u = activeUnitNow();
      const keys = u && Array.isArray(u.skills) ? u.skills : [];
      const key = keys[index];
      if (!key) { deny('技能位 ' + (index + 1) + ' 为空'); return; }
      activateSkill(key);
    }

    function useItem(key) {
      if (state.curtain) return;
      if (!canAimNow()) { deny(lockReason()); return; }
      if (!key) return;
      if (!B || typeof B.item !== 'function') { toast('无法使用道具'); return; }
      let res;
      try { res = B.item(r, key); } catch (err) { toast('使用道具失败'); return; }
      if (isErr(res)) { toast(res); sfx('drop'); return; }
      if (r.battle) state.b = r.battle;
      sfx('choose');
      syncAll();
    }

    // ---------- 蓄力与发射 ----------

    function startCharge(source, pointerId, keyId, rawKey) {
      if (state.charge) return false;
      if (state.curtain) return false;
      if (!canPlayerAct() || !canActIdle()) return false;
      stopAllHolds();
      const pid = pointerId === undefined || pointerId === null ? null : pointerId;
      state.charge = {
        source: source,
        pointerId: pid,
        keyId: keyId === undefined || keyId === null ? '' : String(keyId),
        rawKey: rawKey === undefined || rawKey === null ? '' : String(rawKey),
        start: nowMs(),
        level: 1,
        power: 1
      };
      updateChargeUI(1);
      updateControls();
      sfx('charge');
      return true;
    }

    function cancelCharge(feedback) {
      if (!state.charge) return;
      state.charge = null;
      updateChargeUI(0);
      if (feedback) sfx('drop');
      updateControls();
    }

    function afterInstantAction() {
      if (!state.ended && r.battle) state.b = r.battle;
      if (state.b && state.b.result) { settleBattle(); return; }
      scanUnlocks(state.b);
      syncAll();
      ensureEnemyWait();
      saveNow();
    }

    function beginAnimation(oldB, result, isEnemy) {
      state.enemyWait = null;
      state.busy = {
        oldB: oldB,
        result: result,
        isEnemy: !!isEnemy,
        actorSide: isEnemy ? 'e' : 'p',
        baseDur: isEnemy ? SHOT_DURATION_ENEMY : SHOT_DURATION_PLAYER,
        elapsedBase: 0,
        progress: 0,
        impactDone: false
      };
      sfx('shot');
      updateChargeUI(0);
      syncAll();
    }

    function doFire(power) {
      if (state.curtain) { updateControls(); return; }
      if (!B || typeof B.fire !== 'function') { deny('战斗模块不可用'); updateControls(); return; }
      const cur = state.b;
      if (!cur) { deny('战斗数据缺失'); updateControls(); return; }
      normalizeJoblessAmmo(cur);
      let oldB;
      try { oldB = deepClone(cur); } catch (err) { toast('无法准备发射动画'); updateControls(); return; }
      let res;
      try { res = B.fire(r, power); } catch (err) { toast('发射失败，请稍后重试'); syncAll(); return; }
      if (isErr(res)) { toast(res); sfx('drop'); syncAll(); return; }
      if (!state.ended && r.battle) state.b = r.battle;
      if (!res || typeof res !== 'object') { toast('发射未生效'); afterInstantAction(); return; }
      scanUnlocks(state.b);
      beginAnimation(oldB, res, false);
    }

    function releaseFire() {
      const ch = state.charge;
      if (!ch) return;
      if (state.curtain) { cancelCharge(false); return; }
      if (!state.focused || document.hidden || isPaused()) { cancelCharge(false); return; }
      if (!canPlayerAct()) { cancelCharge(false); syncAll(); return; }
      const power = clamp(Math.round(ch.level), 1, 100);
      state.charge = null;
      updateChargeUI(0);
      doFire(power);
    }

    // ---------- 敌方自动行动 ----------

    function ensureEnemyWait() {
      if (state.ended || state.busy || state.charge || state.curtain) return;
      const bb = state.b;
      if (!bb || bb.result) {
        if (state.enemyWait) state.enemyWait = null;
        state.enemyAttempts = 0;
        renderThreat();
        renderForecast();
        updateControls();
        return;
      }
      const u = activeOf(bb);
      if (u && u.side === 'e') {
        const key = [String(u.id !== undefined ? u.id : u.name), num(bb.turn, 0), bb.extra ? 1 : 0].join('|');
        if (!state.enemyWait || state.enemyWait.key !== key) {
          state.enemyWait = {
            key: key,
            uid: String(u.id !== undefined ? u.id : u.name),
            baseTotal: ENEMY_DELAY_BASE,
            baseRemaining: ENEMY_DELAY_BASE,
            attempt: 0
          };
          state.enemyAttempts = 0;
        }
      } else {
        state.enemyWait = null;
        state.enemyAttempts = 0;
      }
      renderThreat();
      renderForecast();
      updateControls();
    }

    function triggerEnemyAction(ew) {
      if (state.ended || state.busy || state.charge || state.curtain) return;
      if (isPaused() || !state.focused || document.hidden) return;
      const bb = state.b;
      if (!bb || bb.result) { state.enemyWait = null; return; }
      const enemy = activeOf(bb);
      if (!enemy || enemy.side !== 'e') { state.enemyWait = null; ensureEnemyWait(); return; }
      if (!B || typeof B.enemy !== 'function') { state.enemyWait = null; deny('战斗模块不可用'); return; }
      let oldB;
      try { oldB = deepClone(bb); } catch (err) { state.enemyWait = null; toast('无法准备敌方行动动画'); syncAll(); return; }
      let res;
      try { res = B.enemy(r); } catch (err) { state.enemyWait = null; toast('敌方行动失败，请稍后重试'); syncAll(); return; }
      if (isErr(res) || res === null || res === undefined || typeof res !== 'object') {
        if (isErr(res)) toast(res);
        else toast('敌方行动未生效');
        sfx('drop');
        state.enemyAttempts = num(ew.attempt, 0) + 1;
        if (state.enemyAttempts <= 2) {
          ew.attempt = state.enemyAttempts;
          ew.baseTotal = 0.6;
          ew.baseRemaining = 0.6;
          updateThreatBar();
          return;
        }
        state.enemyWait = null;
        syncAll();
        return;
      }
      if (!state.ended && r.battle) state.b = r.battle;
      state.enemyWait = null;
      scanUnlocks(state.b);
      beginAnimation(oldB, res, true);
    }

    function findFallenAllies(oldB, newB) {
      if (!oldB || !Array.isArray(oldB.units) || !newB || !Array.isArray(newB.units)) return [];
      const fresh = Object.create(null);
      for (let i = 0; i < newB.units.length; i++) {
        const u = newB.units[i];
        if (!u) continue;
        const key = unitKey(u);
        if (key && !Object.prototype.hasOwnProperty.call(fresh, key)) fresh[key] = u;
      }
      const out = [];
      const seen = Object.create(null);
      for (let i = 0; i < oldB.units.length; i++) {
        const oldU = oldB.units[i];
        if (!oldU) continue;
        const key = unitKey(oldU);
        if (!key || seen[key]) continue;
        seen[key] = true;
        const newU = fresh[key];
        if (!newU) continue;
        if (num(oldU.hp, 0) > 0 && num(newU.hp, 1) <= 0) out.push(newU);
      }
      return out;
    }

    function markCurtainKey(e) {
      const pid = physicalKeyId(e);
      if (pid) state.curtainKeys[pid] = true;
    }

    function clearCurtainSeal() {
      if (state.curtainSealTimer) {
        try { clearTimeout(state.curtainSealTimer); } catch (err) { /* 忽略 */ }
        state.curtainSealTimer = null;
      }
      state.curtainSeal = false;
      state.curtainEvent = null;
    }

    function closeCurtain(entry) {
      if (!entry) return;
      entry.doneCalled = true;
      entry.finished = true;
      if (state.curtain === entry) state.curtain = null;
      entry.cancel = null;
      if (root && root.classList) root.classList.remove('is-curtain');
      if (state.curtainSealTimer) {
        try { clearTimeout(state.curtainSealTimer); } catch (err) { /* 忽略 */ }
        state.curtainSealTimer = null;
      }
      state.curtainSeal = true;
      state.curtainSealTimer = setTimeout(function () {
        state.curtainSealTimer = null;
        state.curtainSeal = false;
        state.curtainEvent = null;
      }, 0);
    }

    function abortCurtainSilently() {
      const entry = state.curtain;
      state.curtain = null;
      if (entry) {
        entry.doneCalled = true;
        entry.finished = true;
        const cancel = entry.cancel;
        entry.cancel = null;
        try { if (typeof cancel === 'function') cancel(); } catch (err) { /* 忽略 */ }
      }
      if (root && root.classList) root.classList.remove('is-curtain');
      clearCurtainSeal();
    }

    function startDeathCurtain(units, onDone) {
      if (!Array.isArray(units) || !units.length) {
        try { onDone(); } catch (err) { /* 忽略 */ }
        return;
      }
      if (state.disposed) return;
      const entry = {
        units: units.slice(),
        cancel: null,
        finished: false,
        doneCalled: false
      };
      if (state.curtain) {
        const previous = state.curtain;
        previous.doneCalled = true;
        previous.finished = true;
        const previousCancel = previous.cancel;
        previous.cancel = null;
        try { if (typeof previousCancel === 'function') previousCancel(); } catch (err) { /* 忽略 */ }
      }
      state.curtain = entry;
      state.curtainKeys = Object.create(null);
      clearCurtainSeal();
      if (state.charge) cancelCharge(false);
      stopAllHolds();
      clearTrackedKeys();
      if (root && root.classList) root.classList.add('is-curtain');
      syncAll();

      function finishOnce() {
        if (entry.doneCalled || entry.finished) return;
        closeCurtain(entry);
        if (state.disposed) return;
        try {
          onDone();
        } catch (err) {
          try { if (!state.disposed) syncAll(); } catch (err2) { /* 忽略 */ }
        }
      }

      const api = W.Curtain;
      if (!api || typeof api.show !== 'function') {
        finishOnce();
        return;
      }
      let cancelRet = null;
      let failed = false;
      try {
        cancelRet = api.show(a, entry.units.slice(), finishOnce);
      } catch (err) {
        failed = true;
        cancelRet = null;
      }
      if (entry.doneCalled || entry.finished) return;
      if (failed || typeof cancelRet !== 'function') {
        finishOnce();
        return;
      }
      entry.cancel = cancelRet;
    }

    function finishAnimation(anim) {
      if (!anim || anim.finalized) return;
      anim.finalized = true;
      if (state.disposed) return;
      if (!state.ended && r.battle) state.b = r.battle;
      const bb = state.b;
      if (!bb || bb.result) {
        if (bb && bb.result) settleBattle();
        else { syncAll(); saveNow(); }
        return;
      }
      scanUnlocks(bb);
      syncAll();
      sfx('turn');
      ensureEnemyWait();
      saveNow();
    }

    function completeAnimation() {
      const anim = state.busy;
      if (!anim || anim.completing) return;
      anim.completing = true;
      state.busy = null;
      if (!state.ended && r.battle) state.b = r.battle;
      const fallen = findFallenAllies(anim.oldB, state.b);
      if (fallen.length) {
        try {
          startDeathCurtain(fallen, function () { finishAnimation(anim); });
        } catch (err) {
          abortCurtainSilently();
          finishAnimation(anim);
        }
        return;
      }
      finishAnimation(anim);
    }

    // ---------- 战斗结算 ----------

    function buildResultHtml(win, cost, lifeNow, cap, lost, turns, stage, nodeName, bonus, finishError) {
      const lifeBefore = Math.max(0, lifeNow + cost);
      const pct = cap > 0 ? clamp(lifeNow / cap, 0, 1) * 100 : 0;
      const stamp = win ? '胜利' : '失败';
      const title = '第 ' + Math.round(stage) + ' 关 · ' + (nodeName || '战场');
      let desc;
      if (win) desc = lost > 0 ? '击退敌军，队伍凯旋。' : '敌方全员失去战力，航线重新畅通。';
      else desc = '炮火未能压制敌军，撤回整备后再战。';
      let html = '<div class="fg-result ' + (win ? 'fg-result-win' : 'fg-result-loss') + '">';
      html += '<div class="fg-result-banner">' +
        '<span class="fg-result-stamp">' + stamp + '</span>' +
        '<div><h3>' + esc(title) + '</h3><p>' + esc(desc) + '</p></div>' +
        '</div>';
      html += '<div class="fg-result-life">' +
        '<div class="fg-result-life-row"><span>扣除总生命</span><strong class="' + (cost > 0 ? 'fg-minus' : '') + '">' + (cost > 0 ? '−' + Math.round(cost) : '0') + '</strong></div>' +
        '<div class="fg-result-lifebar"><span style="width:' + pct.toFixed(1) + '%"></span></div>' +
        '<div class="fg-result-life-row"><span>剩余总生命</span><strong>' + Math.round(lifeNow) + ' / ' + Math.round(cap) + '</strong></div>' +
        '<div class="fg-result-lifesub">战前 ' + Math.round(lifeBefore) + ' → 战后 ' + Math.round(lifeNow) + '</div>' +
        '</div>';
      html += '<dl class="fg-result-grid">' +
        '<div><dt>战斗结果</dt><dd>' + stamp + '</dd></div>' +
        '<div><dt>阵亡队友</dt><dd>' + Math.round(lost) + ' 人</dd></div>' +
        '<div><dt>投弹回合</dt><dd>' + Math.round(turns) + ' 回合</dd></div>' +
        '<div><dt>所在关卡</dt><dd>第 ' + Math.round(stage) + ' 关</dd></div>' +
        '</dl>';
      if (bonus) html += '<p class="fg-result-bonus"><b>额外奖励</b>' + esc(bonus) + '</p>';
      if (finishError) html += '<p class="fg-result-warn">结算提示：' + esc(finishError) + '</p>';
      html += '</div>';
      return html;
    }

    function openResultFallback(title, html, goBack) {
      let opened = false;
      try {
        if (typeof a.modal !== 'function') return false;
        a.modal(title, html + '<div class="fg-result-actions"><button type="button" class="fg-result-go" data-fg-go>继续</button></div>', function (body, close) {
          const btn = body ? body.querySelector('[data-fg-go]') : null;
          if (btn) {
            btn.addEventListener('click', function () {
              try { if (typeof close === 'function') close(); } catch (err) { /* 忽略 */ }
              goBack();
            });
          }
          const poll = setInterval(function () {
            if (state.disposed) { clearInterval(poll); return; }
            if (body && !body.isConnected) {
              clearInterval(poll);
              if (btn) btn.blur();
              goBack();
            }
          }, 120);
          state.timers.push(poll);
        }, 640);
        opened = true;
      } catch (err) { opened = false; }
      return opened;
    }

    function settleBattle() {
      if (state.endHandled || state.navigated) return;
      const bb = state.b;
      if (!bb || !bb.result) return;
      state.endHandled = true;
      state.ended = true;
      state.busy = null;
      state.enemyWait = null;
      state.enemyAttempts = 0;
      if (state.charge) {
        state.charge = null;
        updateChargeUI(0);
      }
      stopAllHolds();

      const rawResult = bb.result === 'win' ? 'win' : 'loss';
      let finishError = '';
      if (bb.uiSettled !== true) {
        bb.uiSettled = true;
        try {
          if (W.Run && typeof W.Run.finish === 'function') {
            const fr = W.Run.finish(r);
            if (typeof fr === 'string' && fr) finishError = fr;
          } else {
            finishError = '结算模块不可用';
          }
        } catch (err) {
          finishError = '结算时出现异常，请返回整备查看';
        }
      }

      const last = r.last && typeof r.last === 'object' ? r.last : {};
      const win = typeof last.win === 'boolean' ? last.win : rawResult === 'win';
      let lost = num(last.lost, NaN);
      if (!isFinite(lost)) {
        lost = 0;
        if (Array.isArray(bb.units)) {
          for (let i = 0; i < bb.units.length; i++) {
            const u = bb.units[i];
            if (u && u.side !== 'e' && num(u.hp, 0) <= 0) lost++;
          }
        }
      }
      const cost = Math.max(0, num(last.cost, 0));
      const turns = Math.max(0, num(last.turns, num(bb.turn, 0)));
      let stage = num(last.stage, num(r.stage, 0));
      if (!stage && r.node) stage = num(r.node.stage, 1);
      if (!stage) stage = 1;
      const nodeName = last.name ? String(last.name) : (r.node && r.node.name ? String(r.node.name) : '战场');
      const bonus = last.bonus ? String(last.bonus) : '';
      const lifeNow = Math.max(0, num(r.life, 0));
      const cap = Math.max(0, num(r.cap, 0));
      const title = win ? '战斗胜利' : '战斗失败';
      const html = buildResultHtml(win, cost, lifeNow, cap, lost, turns, stage, nodeName, bonus, finishError);

      scanUnlocks(bb);
      syncAll();
      if (!state.endSoundPlayed) {
        state.endSoundPlayed = true;
        sfx(win ? 'win' : 'loss');
      }
      if (finishError) toast('结算提示：' + finishError);
      saveNow();

      function goBack() {
        if (state.navigated || state.disposed) return;
        state.navigated = true;
        saveNow();
        try {
          if (typeof a.go === 'function') a.go('run');
          else toast('无法返回整备界面');
        } catch (err) {
          toast('无法返回整备界面');
        }
      }

      let asked = false;
      if (typeof a.ask === 'function') {
        try {
          const promise = a.ask(title, html, ['继续']);
          if (promise && typeof promise.then === 'function') {
            asked = true;
            promise.then(function () {
              goBack();
            }, function () {
              if (!state.disposed && !state.navigated) {
                if (!openResultFallback(title, html, goBack)) {
                  toast('无法显示结算面板');
                  goBack();
                }
              }
            });
          }
        } catch (err) { asked = false; }
      }
      if (!asked) {
        if (!openResultFallback(title, html, goBack)) {
          toast('无法显示结算面板');
          goBack();
        }
      }
    }

    // ---------- 绘制 ----------

    function drawScene(ts) {
      if (!ctx) return;
      const busy = state.busy;
      const curB = state.b;
      const bForField = busy ? (busy.progress >= IMPACT_AT ? curB : busy.oldB) : curB;
      const pausedNow = isPaused();
      const aiming = !busy && !state.ended && !pausedNow && state.focused && !document.hidden &&
        !!curB && !curB.result && canPlayerAct();
      let preview = null;
      if (aiming) {
        const u = activeOf(curB);
        const power = state.charge ? clamp(Math.round(state.charge.level), 1, 100) : clamp(Math.round(num(u && u.power, 50)), 1, 100);
        try {
          if (typeof B.preview === 'function') {
            const pv = B.preview(r, power);
            if (Array.isArray(pv)) preview = pv;
          }
        } catch (err) { preview = null; }
      }
      const opt = {
        preview: preview,
        walk: !busy && !state.ended && state.clock < state.walkUntilClock,
        shot: busy ? busy.result : null,
        progress: busy ? clamp(busy.progress, 0, 1) : 0,
        shake: prof.shake !== false
      };
      try {
        ctx.save();
        if (W.Field && typeof W.Field.draw === 'function') W.Field.draw(ctx, r, bForField, state.clock, opt);
        else throw new Error('field');
        ctx.restore();
      } catch (err) {
        try { ctx.restore(); } catch (errRestore) { /* 忽略 */ }
        if (!state.drawFault) {
          state.drawFault = true;
          toast('战场绘制异常，已切换备用画面');
        }
        try {
          ctx.save();
          drawFallbackField(ctx, bForField);
          ctx.restore();
        } catch (err2) { /* 忽略备用绘制异常 */ }
      }
    }

    // ---------- 主循环 ----------

    function step(ts, dt) {
      if (state.curtain) return;
      const spd = getSpeed();
      if (state.busy) {
        const anim = state.busy;
        anim.elapsedBase += dt * spd;
        let p = anim.baseDur > 0 ? anim.elapsedBase / anim.baseDur : 1;
        if (p < 0) p = 0;
        if (p > 1) p = 1;
        anim.progress = p;
        if (!anim.impactDone && p >= IMPACT_AT) {
          anim.impactDone = true;
          sfx(hitSoundOf(anim.result));
        }
        if (p >= 1) completeAnimation();
        return;
      }
      if (state.charge) {
        // 手动蓄力只按真实时间往返，不受倍速影响
        const elapsed = Math.max(0, (ts - state.charge.start) / 1000);
        const phase = (elapsed / CHARGE_UP_SECONDS) % 2;
        const raw = phase <= 1 ? phase : 2 - phase;
        const level = 1 + 99 * clamp(raw, 0, 1);
        state.charge.level = level;
        state.charge.power = clamp(Math.round(level), 1, 100);
        updateChargeUI(level);
      }
      if (state.enemyWait && !state.charge) {
        const ew = state.enemyWait;
        ew.baseRemaining -= dt * spd;
        if (ew.baseRemaining < 0) ew.baseRemaining = 0;
        updateThreatBar();
        if (ew.baseRemaining <= 0) triggerEnemyAction(ew);
      }
    }

    let rafId = 0;
    let lastTs = 0;

    function frame(ts) {
      if (state.disposed) return;
      if (!lastTs) lastTs = ts;
      let dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (!isFinite(dt) || dt < 0) dt = 0;
      if (dt > 0.08) dt = 0.08;

      const pausedNow = isPaused();
      const curtainNow = !!state.curtain;
      const live = !pausedNow && !curtainNow && state.focused && !document.hidden && !state.ended;
      if (live) {
        state.clock += dt;
        step(ts, dt);
      } else if (state.charge) {
        cancelCharge(false);
      }

      const pausedVisual = !live && !curtainNow;
      if (state.pausedVisual !== pausedVisual) {
        state.pausedVisual = pausedVisual;
        if (root && root.classList) root.classList.toggle('is-paused', pausedVisual);
        updateControls();
      }
      if (!state.ended) {
        try { drawScene(ts); } catch (err) { /* 不让绘制异常中断循环 */ }
      }
      rafId = requestAnimationFrame(frame);
    }

    // ---------- 按住连发按钮 ----------

    const holdStops = [];

    function stopAllHolds() {
      for (let i = 0; i < holdStops.length; i++) {
        try { holdStops[i](); } catch (err) { /* 忽略 */ }
      }
    }

    function bindHold(btn, fn, repeatMs) {
      if (!btn) return;
      let timer = null;
      let pid = null;
      let held = false;

      function stop(e) {
        if (e && e.pointerId !== undefined && pid !== null && e.pointerId !== pid) return;
        held = false;
        if (timer !== null) { clearInterval(timer); timer = null; }
        if (btn) btn.classList.remove('is-held');
      }

      function down(e) {
        if (state.curtain) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (btn.disabled) return;
        e.preventDefault();
        if (!canAimNow()) { deny(lockReason()); return; }
        stop();
        pid = e.pointerId;
        held = true;
        try { btn.setPointerCapture(pid); } catch (err) { /* 忽略 */ }
        btn.classList.add('is-held');
        sfx('tap');
        const first = fn(false);
        if (first === false) { stop(); return; }
        timer = setInterval(function () {
          if (!held) return;
          if (state.curtain || !canAimNow() || isPaused()) { stop(); return; }
          const res = fn(true);
          if (res === false) stop();
        }, repeatMs);
      }

      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', stop);
      btn.addEventListener('pointercancel', stop);
      btn.addEventListener('lostpointercapture', stop);
      btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      holdStops.push(function () { stop(); });
    }

    // ---------- 弹窗与查看 ----------

    function openLog() {
      if (state.disposed || state.curtain) return;
      const bb = (r.battle && !state.ended) ? r.battle : state.b;
      const logs = bb && Array.isArray(bb.log) ? bb.log.map(function (x) { return String(x); }) : [];
      let html = '<div class="fg-log">' +
        '<div class="fg-log-head"><span>战斗记录</span><span>共 ' + logs.length + ' 条 · 最新在上</span></div>';
      if (!logs.length) {
        html += '<div class="fg-log-empty">暂无战斗记录</div>';
      } else {
        html += '<ol class="fg-log-list">';
        const total = logs.length;
        for (let i = total - 1, row = 0; i >= 0 && row < 80; i--, row++) {
          html += '<li class="' + (row === 0 ? 'is-latest' : '') + '">' +
            '<span class="fg-log-no">' + (i + 1) + '</span><span>' + esc(logs[i]) + '</span></li>';
        }
        html += '</ol>';
      }
      html += '</div>';
      sfx('tap');
      try {
        if (typeof a.modal === 'function') a.modal('战斗记录', html, null, 640);
        else toast('无法打开战斗记录');
      } catch (err) {
        toast('无法打开战斗记录');
      }
    }

    function openInspect(uid) {
      if (state.disposed || state.curtain) return;
      const latest = (r.battle && !state.ended) ? r.battle : state.b;
      let u = findUnit(latest, uid);
      if (!u) u = findUnit(state.busy ? state.busy.oldB : state.b, uid);
      if (!u) { toast('未找到该单位'); return; }
      scanUnlocks(latest);
      const side = u.side === 'e' ? 'e' : 'p';
      const low = isLowHp(u);
      const wear = wearViewOf(u);
      const mode = wear.mode;
      const maxHp = Math.max(0, num(u.maxHp, 0));
      const hp = clamp(num(u.hp, 0), 0, maxHp);
      const ratio = maxHp > 0 ? hp / maxHp : 0;
      const hpNow = Math.max(0, Math.ceil(num(u.hp, 0)));
      const hpMax = Math.max(0, Math.ceil(num(u.maxHp, 0)));
      const shield = Math.max(0, Math.round(num(u.shield, 0)));
      const spNow = Math.max(0, Math.round(num(u.sp, 0)));
      const spMax = Math.max(0, Math.round(num(u.maxSp, 0)));
      const jk = jobKeyOf(u);
      const isEnemy = side === 'e';
      const noJobAlly = !isEnemy && !unitHasJob(u);
      let ammoText = '普通弹';
      if (isEnemy) ammoText = '敌方弹';
      else if (!noJobAlly && Number(u.ammo) === 1) ammoText = jk ? jobAmmoNameByKey(jk) : '职业弹';

      let html = '<div class="fg-inspect' + (low ? ' is-low' : '') + ' fg-wear-' + esc(mode) + '" data-wear-mode="' + esc(mode) + '">';
      html += '<div class="fg-inspect-top">' +
        '<div class="fg-inspect-art' + (isEnemy ? ' fg-side-e' : '') + ' fg-wear-' + esc(mode) + '" data-wear-mode="' + esc(mode) + '"><div class="fg-inspect-art-in">' + portrait(u, mode, 'fg-inspect-img') + '</div></div>' +
        '<div class="fg-inspect-main">' +
          '<div class="fg-inspect-tags">' +
            '<span class="fg-tag' + (isEnemy ? ' fg-tag-enemy' : '') + '">' + (isEnemy ? '敌方单位' : '我方单位') + '</span>' +
            (isEnemy ? '<span class="fg-tag fg-tag-job">' + esc(ruleLabel(u.rule) || '敌军') + '</span>' : '<span class="fg-tag fg-tag-job">' + esc(jobLabel(u)) + '</span>') +
            (u.boss ? '<span class="fg-tag fg-tag-boss">首领</span>' : '') +
            (wear.show ? '<span class="fg-tag fg-wear-tag' + (mode === 'normal' ? '' : ' fg-tag-boss') + '" data-wear-mode="' + esc(mode) + '">' + esc(wear.label) + '</span>' : '') +
          '</div>' +
          '<h3 class="fg-inspect-name">' + esc(u.name) + '</h3>' +
          '<div class="fg-inspect-hpbar"><span style="width:' + (ratio * 100).toFixed(1) + '%"></span></div>' +
          '<div class="fg-inspect-hptext"><span>生命</span><b>' + hpNow + ' / ' + hpMax + '</b></div>' +
          '<div class="fg-inspect-stats">' +
            statBox('生命', hpNow + ' / ' + hpMax) +
            statBox('护盾', String(shield)) +
            statBox('体力', spNow + ' / ' + spMax) +
            statBox('攻击', fmtNum(num(u.atk, 0))) +
            statBox('速度', fmtNum(num(u.speed, 0))) +
            statBox('护甲', Math.round(num(u.armor, 0) * 100) + '%') +
            statBox('暴击', Math.round(num(u.crit, 0) * 100) + '%') +
            statBox('治疗', Math.round(num(u.heal, 1) * 100) + '%') +
            statBox('弹药', ammoText) +
          '</div>' +
        '</div>' +
        '</div>';
      let noteText;
      if (isEnemy) noteText = '索敌规则：' + esc(ruleLabel(u.rule) || '常规索敌');
      else if (noJobAlly) noteText = '未转职 · 仅可使用普通弹';
      else noteText = '职业：' + esc(jobLabel(u));
      noteText += ' · 炮口角度 ' + Math.round(clamp(num(u.angle, 45), 5, 88)) + '°，朝向' + (num(u.dir, 1) >= 0 ? '右' : '左');
      html += '<p class="fg-inspect-note">' + noteText + '</p>';
      if (isEnemy) {
        const predicted = predictTarget(latest, u);
        const predRule = ruleLabel(u.rule) || '常规索敌';
        const predName = predicted && predicted.name !== undefined && predicted.name !== null ? String(predicted.name) : '';
        html += '<div class="fg-inspect-pred' + (predicted ? '' : ' is-empty') + '">' +
          (predicted
            ? '<span class="fg-inspect-pred-face">' + portrait(predicted, 'face', 'fg-face') + '</span>'
            : '<span class="fg-inspect-pred-face is-empty">' + ico('target', 24) + '</span>') +
          '<span class="fg-inspect-pred-main">' +
            '<small>预估目标 · 按当前状态</small>' +
            '<b>' + (predicted ? esc(predName || '我方单位') : '暂无可用目标') + '</b>' +
          '</span>' +
          '<span class="fg-inspect-pred-rule">' +
            '<small>索敌规则</small>' +
            '<b>' + esc(predRule) + '</b>' +
          '</span>' +
          '</div>';
      }

      const keys = Array.isArray(u.skills) ? u.skills : [];
      const selected = Array.isArray(u.selected) ? u.selected : [];
      html += '<div class="fg-inspect-skills"><h4>技能</h4>';
      if (!keys.length) {
        html += '<div class="fg-inspect-empty">未装备技能。</div>';
      } else {
        for (let i = 0; i < keys.length; i++) {
          const key = keys[i];
          const def = skillDef(key);
          const nm = def && def.name ? String(def.name) : '技能';
          const ds = def && def.desc ? String(def.desc) : '暂无说明';
          const cost = def && def.cost !== undefined && def.cost !== null ? String(def.cost) : '—';
          const on = selected.indexOf(key) !== -1;
          html += '<div class="fg-inspect-skill' + (on ? ' is-on' : '') + '">' +
            '<b>' + esc(nm) + '</b><span>' + esc(ds) + '</span>' +
            '<em>' + (on ? '已选 · ' : '') + '体力 ' + esc(cost) + '</em></div>';
        }
      }
      html += '</div></div>';

      sfx('tap');
      try {
        if (typeof a.modal === 'function') a.modal('单位检查 · ' + String(u.name || ''), html, null, 680);
        else toast('无法打开单位面板');
      } catch (err) {
        toast('无法打开单位面板');
      }
    }

    function statBox(label, value) {
      return '<div class="fg-stat"><small>' + esc(label) + '</small><b>' + esc(value) + '</b></div>';
    }

    // ---------- 事件绑定 ----------

    function performAction(action, isRepeat) {
      if (!action || state.curtain) return;
      if (action.type === 'angle') {
        const ok = adjustAngle(action.delta);
        if (ok && !isRepeat) sfx('tap');
      } else if (action.type === 'move') {
        const ok = doMove(action.dx);
        if (ok && !isRepeat) sfx('tap');
      } else if (action.type === 'flip') {
        doFlipDir(null);
      } else if (action.type === 'ammo') {
        switchAmmo();
      } else if (action.type === 'skill') {
        activateSkillSlot(action.index);
      }
    }

    function isEditableTarget(t) {
      if (!t || !t.tagName) return false;
      const tag = String(t.tagName).toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable === true;
    }

    function keyActionSpec(action) {
      switch (action) {
        case 'ArrowUp': return { type: 'angle', delta: ANGLE_STEP, repeatMs: 65 };
        case 'ArrowDown': return { type: 'angle', delta: -ANGLE_STEP, repeatMs: 65 };
        case 'ArrowLeft': return { type: 'move', dx: -MOVE_STEP, repeatMs: 95 };
        case 'ArrowRight': return { type: 'move', dx: MOVE_STEP, repeatMs: 95 };
        case 'KeyQ': return { type: 'flip' };
        case 'KeyE': return { type: 'ammo' };
        case 'Digit1': return { type: 'skill', index: 0 };
        case 'Digit2': return { type: 'skill', index: 1 };
        case 'Digit3': return { type: 'skill', index: 2 };
        case 'Space': return { type: 'fire' };
        case 'Escape': return { type: 'cancel' };
        default: return null;
      }
    }

    function isLiteralEsc(e) {
      const key = String((e && e.key) || '');
      const code = String((e && e.code) || '');
      return code === 'Escape' || key === 'Escape' || key === 'Esc';
    }

    function clearTrackedKeys() {
      state.keyRepeat = Object.create(null);
      state.pressedKeys = Object.create(null);
    }

    // 仅记录演出期间按下的物理键，不拦截事件，确保 W.Curtain 能收到跳过键。
    function onWindowKeyCapture(e) {
      if (state.disposed) return;
      if (!state.curtain) return;
      markCurtainKey(e);
      state.curtainEvent = e;
    }

    function onKeyDown(e) {
      if (state.disposed || e.isComposing) return;
      const curtainPid = physicalKeyId(e);
      if (state.curtain) {
        if (curtainPid) state.curtainKeys[curtainPid] = true;
        return;
      }
      if (state.curtainSeal && state.curtainEvent && e === state.curtainEvent) {
        if (curtainPid) state.curtainKeys[curtainPid] = true;
        return;
      }
      if (curtainPid && state.curtainKeys[curtainPid]) {
        if (e.repeat) return;
        delete state.curtainKeys[curtainPid];
      }
      if (isPaused()) {
        if (state.charge) cancelCharge(false);
        return;
      }
      const t = e.target;
      if (isEditableTarget(t)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const action = matchKey(e);
      if (!action) return;
      const spec = keyActionSpec(action);
      if (!spec) return;
      const pid = physicalKeyId(e);

      if (spec.type === 'cancel') {
        if (state.charge) {
          e.preventDefault();
          if (typeof e.stopPropagation === 'function') e.stopPropagation();
          cancelCharge(true);
        } else if (!isLiteralEsc(e)) {
          e.preventDefault();
        }
        return;
      }

      e.preventDefault();
      if (spec.type === 'fire') {
        if (e.repeat) return;
        state.pressedKeys[pid] = action;
        if (state.charge) return;
        if (!canPlayerAct()) { deny(lockReason()); return; }
        startCharge('space', null, pid, String(e.key || ''));
        return;
      }

      const tracked = state.pressedKeys[pid] || '';
      if (e.repeat) {
        if (spec.type !== 'angle' && spec.type !== 'move') return;
        if (!tracked || tracked !== action) return;
        const now = nowMs();
        const last = num(state.keyRepeat[pid], -9999);
        if (now - last < spec.repeatMs) return;
        state.keyRepeat[pid] = now;
        performAction(spec, true);
        return;
      }
      state.pressedKeys[pid] = action;
      state.keyRepeat[pid] = nowMs();
      performAction(spec, false);
    }

    function releaseMatchesChargeKey(ch, e, pid) {
      if (!ch || ch.source !== 'space') return false;
      if (ch.keyId && pid && ch.keyId === pid) return true;
      if (!e.code && ch.rawKey && String(e.key || '') === ch.rawKey) return true;
      return false;
    }

    function onKeyUp(e) {
      if (state.disposed) return;
      const pid = physicalKeyId(e);
      if (pid && state.curtainKeys[pid]) {
        delete state.curtainKeys[pid];
        return;
      }
      if (state.curtain) return;
      const tracked = state.pressedKeys[pid] || '';
      const fireRelease = !!(state.charge && releaseMatchesChargeKey(state.charge, e, pid));
      if (!tracked && !fireRelease && (isPaused() || isEditableTarget(e.target))) return;
      const action = matchKey(e);
      if (!tracked && !fireRelease) {
        if (!action) return;
        if (action === 'Escape') return;
        if (keyActionSpec(action)) e.preventDefault();
        return;
      }
      if (tracked) delete state.pressedKeys[pid];
      if (state.keyRepeat) delete state.keyRepeat[pid];
      if (fireRelease) {
        e.preventDefault();
        if (!state.focused || document.hidden || isPaused()) {
          cancelCharge(false);
          return;
        }
        releaseFire();
        return;
      }
      if (tracked) e.preventDefault();
    }

    function onKeysChanged() {
      if (state.disposed) return;
      if (state.charge) cancelCharge(false);
      state.keyRepeat = Object.create(null);
      applyStaticKeyLabels();
      syncAll();
    }

    function onWindowPointerUp(e) {
      if (state.disposed || state.curtain || !state.charge) return;
      if (state.charge.source !== 'pointer' || e.pointerId !== state.charge.pointerId) return;
      if (e.type === 'pointercancel') cancelCharge(true);
      else releaseFire();
    }

    function onLaunchDown(e) {
      if (state.disposed || state.curtain) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      if (state.charge) return;
      if (isPaused()) return;
      if (!canPlayerAct()) { deny(lockReason()); return; }
      const pid = e.pointerId;
      try { el.launch.setPointerCapture(pid); } catch (err) { /* 忽略 */ }
      const started = startCharge('pointer', pid);
      if (!started) {
        try { el.launch.releasePointerCapture(pid); } catch (err2) { /* 忽略 */ }
      }
    }

    function onLaunchLostCapture(e) {
      if (state.disposed || !state.charge) return;
      if (state.charge.source === 'pointer' && e.pointerId === state.charge.pointerId) cancelCharge(false);
    }

    function onWindowBlur() {
      if (state.disposed) return;
      state.focused = false;
      if (state.charge) cancelCharge(false);
      stopAllHolds();
      clearTrackedKeys();
    }

    function onWindowFocus() {
      if (state.disposed) return;
      state.focused = true;
    }

    function onVisibilityChange() {
      if (state.disposed) return;
      if (document.hidden) {
        if (state.charge) cancelCharge(false);
        stopAllHolds();
        clearTrackedKeys();
      } else {
        state.focused = typeof document.hasFocus === 'function' ? document.hasFocus() : state.focused;
      }
    }

    function onDocFocusIn(e) {
      if (state.disposed || !state.charge) return;
      const target = e && e.target;
      if (target && root && typeof root.contains === 'function' && root.contains(target)) return;
      cancelCharge(false);
    }

    bindHold(el.angleDown, function (repeat) { return adjustAngle(-ANGLE_STEP); }, 62);
    bindHold(el.angleUp, function (repeat) { return adjustAngle(ANGLE_STEP); }, 62);
    bindHold(el.moveL, function (repeat) { return doMove(-MOVE_STEP); }, 96);
    bindHold(el.moveR, function (repeat) { return doMove(MOVE_STEP); }, 96);

    if (el.flipL) el.flipL.addEventListener('click', function (e) { if (e.detail > 0) el.flipL.blur(); doFlipDir(-1); });
    if (el.flipR) el.flipR.addEventListener('click', function (e) { if (e.detail > 0) el.flipR.blur(); doFlipDir(1); });
    if (el.ammo) el.ammo.addEventListener('click', function (e) { if (e.detail > 0) el.ammo.blur(); switchAmmo(); });
    if (el.log) el.log.addEventListener('click', function (e) { if (e.detail > 0) el.log.blur(); openLog(); });
    if (el.hero) el.hero.addEventListener('click', function (e) {
      if (e.detail > 0) el.hero.blur();
      const bb = state.busy ? state.busy.oldB : state.b;
      const picked = state.inspectUid ? findUnit(bb, state.inspectUid) : null;
      const u = picked || activeOf(bb);
      if (!u) { toast('未找到当前单位'); return; }
      openInspect(u.id !== undefined ? u.id : u.name);
    });
    function unitVisualHeight(u) {
      const base = u && u.boss ? 62 : 44;
      try {
        if (W.Sprites && typeof W.Sprites.visualHeight === 'function') {
          const v = Number(W.Sprites.visualHeight(u));
          if (Number.isFinite(v) && v > base) return v;
        }
      } catch (err) { /* ignore */ }
      return base;
    }
    function unitAtCanvasPoint(bb, cx, cy) {
      if (!bb || !Array.isArray(bb.units)) return null;
      let best = null;
      let bestScore = Infinity;
      for (let i = 0; i < bb.units.length; i++) {
        const u = bb.units[i];
        if (!u) continue;
        const ux = num(u.x, 600);
        const uy = num(u.y, 430);
        const h = unitVisualHeight(u);
        const rx = h * 0.9;
        const ry = h * 1.1;
        const dx = (cx - ux) / rx;
        const dy = (cy - (uy - h * 0.5)) / ry;
        const score = dx * dx + dy * dy;
        if (score <= 1 && score < bestScore) {
          bestScore = score;
          best = u;
        }
      }
      return best;
    }
    function onCanvasClick(e) {
      if (state.disposed || state.curtain) return;
      if (e && e.button !== undefined && e.button !== 0) return;
      if (!el.canvas || !el.canvas.getBoundingClientRect) return;
      const bb = state.busy ? state.busy.oldB : state.b;
      if (!bb || !Array.isArray(bb.units)) return;
      const rect = el.canvas.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const w = el.canvas.width || 1200;
      const h = el.canvas.height || 540;
      const cx = (e.clientX - rect.left) * (w / rect.width);
      const cy = (e.clientY - rect.top) * (h / rect.height);
      const hit = unitAtCanvasPoint(bb, cx, cy);
      if (hit) {
        state.inspectUid = (typeof hit.name === 'string' && hit.name) ? hit.name : hit.id;
      } else {
        state.inspectUid = null;
      }
      renderHero(bb);
    }
    if (el.canvas) el.canvas.addEventListener('click', onCanvasClick);
    if (el.order) el.order.addEventListener('click', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('[data-order-uid]') : null;
      if (!btn) return;
      if (e.detail > 0) btn.blur();
      openInspect(btn.getAttribute('data-order-uid'));
    });
    if (el.skills) el.skills.addEventListener('click', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('[data-skill]') : null;
      if (!btn || btn.disabled) return;
      if (e.detail > 0) btn.blur();
      activateSkill(btn.getAttribute('data-skill'));
    });
    if (el.items) el.items.addEventListener('click', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('[data-item]') : null;
      if (!btn || btn.disabled) return;
      if (e.detail > 0) btn.blur();
      useItem(btn.getAttribute('data-item'));
    });

    if (el.launch) {
      el.launch.addEventListener('pointerdown', onLaunchDown);
      el.launch.addEventListener('lostpointercapture', onLaunchLostCapture);
      el.launch.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }

    window.addEventListener('keydown', onWindowKeyCapture, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('focusin', onDocFocusIn);
    window.addEventListener('wg-keys-changed', onKeysChanged);

    // ---------- 清理 ----------

    function cleanup() {
      if (state.disposed) return;
      state.disposed = true;
      state.charge = null;
      state.busy = null;
      abortCurtainSilently();
      state.curtainKeys = Object.create(null);
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      stopAllHolds();
      for (let i = 0; i < state.timers.length; i++) {
        try { clearInterval(state.timers[i]); } catch (err) { /* 忽略 */ }
      }
      state.timers = [];
      window.removeEventListener('keydown', onWindowKeyCapture, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('focusin', onDocFocusIn);
      window.removeEventListener('wg-keys-changed', onKeysChanged);
      try {
        root.innerHTML = '';
        root.classList.remove('fg-root', 'is-paused', 'is-charging', 'fg-enemy-turn', 'fg-player-turn', 'is-curtain');
      } catch (err) { /* 忽略 */ }
    }

    // ---------- 首次渲染 ----------

    applyStaticKeyLabels();
    syncAll();
    ensureEnemyWait();
    try { drawScene(nowMs()); } catch (err) { /* 忽略首帧异常 */ }
    rafId = requestAnimationFrame(frame);
    if (state.b && state.b.result) settleBattle();

    return cleanup;
  };
})();
