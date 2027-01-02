(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const ANGLE_MIN = 5;
  const ANGLE_MAX = 88;
  const ANGLE_STEP = 2;
  const MOVE_STEP = 16;
  const MOVE_PX_PER_SP = 4;
  const MOVE_STEP_COST = Math.ceil(MOVE_STEP / MOVE_PX_PER_SP);
  const CHARGE_UP_SECONDS = 2.0;
  const ENEMY_DELAY_BASE = 0.85;
  const IMPACT_AT = 0.65;
  const SHOT_DURATION_PLAYER = 1.35;
  const SHOT_DURATION_ENEMY = 1.5;
  const MAX_ORDER = 7;
  const AMMO_SWAP_COST = 12;
  const NO_JOB_SWITCH_REASON = '未转职，仅可使用普通弹';
  const FIELD_WIDTH = 1200;
  const FIELD_HEIGHT = 540;
  const WORLD_WIDTH_WIDE = 1440;
  const CAMERA_FOCUS_ZOOM = 2.0;
  const CAMERA_FOCUS_BODY = 0.72;
  const CAMERA_FOLLOW_RATE = 11;
  const CAMERA_PULLBACK_RATE = 16;
  const ACTOR_SP_WIDTH = 190;
  const ACTOR_SP_HEIGHT = 62;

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
    KeyV: { main: 'V', all: 'V' },
    KeyF: { main: 'F', all: 'F' },
    KeyL: { main: 'L', all: 'L' },
    KeyI: { main: 'I', all: 'I' },
    Digit4: { main: '4', all: '4' },
    Digit5: { main: '5', all: '5' },
    Digit6: { main: '6', all: '6' },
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
    if (/^小键盘.$/.test(compact)) return 'N' + compact.slice(-1);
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

  const gauge = W.FightParts.gauge({ ANGLE_MAX, ANGLE_MIN, clamp, num });
  const { buildGaugeSvg, buildChargeTicks, drawFallbackField } = gauge;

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
      walkFeedback: null,
      movePtrL: false,
      movePtrR: false,
      moveActorKey: '',
      focused: !document.hidden && (typeof document.hasFocus === 'function' ? document.hasFocus() : true),
      threatSig: '',
      threatFill: null,
      threatPoint: null,
      threatReticle: null,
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
      inspectUid: null,
      cam: { x: 0, y: 0, zoom: 1, worldWidth: FIELD_WIDTH, fullZoom: 1, fullY: 0 },
      camReady: false,
      camManual: null,
      camPhaseSig: '',
      reduceMotion: null
    };
    try {
      if (typeof window.matchMedia === 'function') state.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    } catch (err) { state.reduceMotion = null; }

    const gaugeHtml = buildGaugeSvg();
    root.classList.add('fg-root');
    root.innerHTML =
      '<div class="fg-chrome" aria-hidden="true"></div>' +
      '<header class="fg-top">' +
        '<div class="fg-order-wrap"><div class="fg-order" data-fg="order" role="list" aria-label="行动顺序"></div></div>' +
        '<button type="button" class="fg-logbtn" data-fg="log" data-tip-name="战斗记录">' + ico('book', 22) + '<span>记录</span></button>' +
        '<div class="fg-wind" data-fg="wind" aria-label="风速风向"></div>' +
        '<div class="fg-life" data-fg="life" aria-label="总生命"></div>' +
        '<div class="fg-stage" data-fg="stage" aria-label="关卡"></div>' +
      '</header>' +
      '<section class="fg-field" aria-label="像素战场">' +
        '<canvas class="fg-canvas" width="1200" height="540" data-fg="canvas"></canvas>' +
        '<div class="fg-actor-sp" data-fg="actor-sp" hidden>' +
          '<div class="fg-actor-sp-head"><span class="fg-actor-sp-lab">体力</span><span class="fg-actor-sp-num" data-fg="actor-sp-num">0 / 0</span></div>' +
          '<div class="fg-actor-sp-track" data-fg="actor-sp-bar" role="progressbar" aria-label="当前行动者体力" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0"><span class="fg-actor-sp-fill" data-fg="actor-sp-fill"></span></div>' +
          '<div class="fg-actor-sp-hint" data-fg="actor-sp-hint">整步 -' + MOVE_STEP_COST + '</div>' +
        '</div>' +
        '<button type="button" class="fg-cam-toggle" data-fg="cam" aria-label="切换全景与聚焦镜头" aria-pressed="true" data-tip-name="镜头">' +
          '<span class="fg-cam-opt" data-fg="cam-full">全景</span><span class="fg-cam-sep" aria-hidden="true">/</span><span class="fg-cam-opt" data-fg="cam-focus">聚焦</span>' +
        '</button>' +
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
            '<button type="button" class="fg-plane" data-fg="plane" data-tip-name="纸飞机"><span>纸飞机</span><small>100 体力</small></button>' +
            '<button type="button" class="fg-ammo" data-fg="ammo" aria-label="切换弹药"></button>' +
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

    function spViewOf(u) {
      const now = Math.max(0, Math.round(num(u && u.sp, 0)));
      const max = Math.max(0, Math.round(num(u && u.maxSp, 0)));
      return {
        now: now,
        max: max,
        ratio: max > 0 ? clamp(now / max, 0, 1) : 0
      };
    }

    // 每场战斗新建一组视图。状态与 DOM 引用只属于当前挂载。
    const battleView = {
      B, a, el, r, state, activeOf, activeSide, findUnit, isLowHp, portrait,
      num, clamp, esc, fmtNum, ico
    };
    const controls = { canAimNow, canPlayerAct, sfx, saveNow, toast };
    const wear = W.FightParts.wear({ battleView, controls, options: { prof } });
    const { scanUnlocks } = wear;
    const rules = W.FightParts.rules(battleView, { MAX_ORDER, RULE_LABELS, RULE_TIPS });
    const { unitKey, normalizeJoblessAmmo, unitHasJob } = rules;
    const camera = W.FightParts.camera({
      battleView, controls, rules,
      options: {
        ACTOR_SP_HEIGHT, ACTOR_SP_WIDTH, CAMERA_FOCUS_BODY,
        CAMERA_FOCUS_ZOOM, CAMERA_FOLLOW_RATE,
        CAMERA_PULLBACK_RATE, FIELD_HEIGHT, FIELD_WIDTH,
        IMPACT_AT, MOVE_STEP, MOVE_STEP_COST,
        WORLD_WIDTH_WIDE, deny, lockReason, spViewOf
      }
    });
    const {
      worldWidthOfBattle, fieldBattleNow, updateCamera,
      updateActorStamina, fullViewForWorld, unitVisualHeight,
      toggleCameraMode
    } = camera;
    const {
      renderOrder, renderWind, renderLife, renderStage, renderHero
    } = W.FightParts.status({ battleView, rules, wear, options: { MAX_ORDER } });
    const dash = W.FightParts.dash({
      battleView, controls, gauge, rules, camera,
      options: {
        AMMO_SWAP_COST, ANGLE_MAX, ANGLE_MIN,
        activeUnitNow, compactKeyLabel, fitKeyText,
        gNeedle, gPrev, gVal, isPaused, keyLabel,
        keyPhrase, lockReason, root
      }
    });
    const {
      renderDash, updateControls, updateAngleUI, updateChargeUI,
      applyStaticKeyLabels
    } = dash;
    const { renderThreat, renderForecast, updateThreatBar } = W.FightParts.threat({ battleView, rules, camera, options: { FIELD_WIDTH } });
    const { settleBattle } = W.FightParts.result({ battleView, controls, wear, dash, options: { stopAllHolds, syncAll } });
    const { openLog, openInspect } = W.FightParts.inspect({ battleView, controls, rules, wear });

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

    function syncAll() {
      if (state.disposed) return;
      if (!state.ended && r.battle) state.b = r.battle;
      const bb = state.busy ? state.busy.oldB : state.b;
      const phaseActor = activeOf(bb);
      const phaseSig = (phaseActor ? unitKey(phaseActor) : '') + '|' +
        String(num(bb && bb.turn, 0)) + '|' + (bb && bb.extra ? '1' : '0');
      if (state.camPhaseSig !== phaseSig) {
        state.camPhaseSig = phaseSig;
        state.camManual = null;
        state.walkFeedback = null;
      }
      const fieldWNow = worldWidthOfBattle(fieldBattleNow());
      if (!state.cam || num(state.cam.worldWidth, FIELD_WIDTH) !== fieldWNow) updateCamera(0);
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
      const actorNow = unitKey(activeOf(bb));
      if (state.moveActorKey && actorNow && state.moveActorKey !== actorNow) cancelMoveInputs();
      if (actorNow) state.moveActorKey = actorNow;
      updateActorStamina(bb, false);
    }

    // ---------- 玩家操作 ----------

    function refreshAimOnly() {
      const u = activeUnitNow();
      updateAngleUI(u);
      renderForecast();
    }

    function moveInputCount() {
      let count = (state.movePtrL ? 1 : 0) + (state.movePtrR ? 1 : 0);
      const keys = state.pressedKeys;
      if (keys) {
        for (const pid in keys) {
          const act = keys[pid];
          if (act === 'ArrowLeft' || act === 'ArrowRight') count += 1;
        }
      }
      return count;
    }

    function clearMoveKeys() {
      const keys = state.pressedKeys;
      if (!keys) return;
      for (const pid in keys) {
        const act = keys[pid];
        if (act === 'ArrowLeft' || act === 'ArrowRight') {
          delete keys[pid];
          if (state.keyRepeat) delete state.keyRepeat[pid];
        }
      }
    }

    function cancelMoveInputs() {
      stopMoveHolds();
      clearMoveKeys();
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

    function doMove(dx, repeat) {
      if (state.plane) return false;
      if (state.curtain) return false;
      if (!canAimNow()) { deny(lockReason()); return false; }
      if (!B || typeof B.move !== 'function') { toast('无法移动'); return false; }
      const actor = activeUnitNow();
      const before = actor.x;
      if (!repeat) state.walkFeedback = null;
      let res;
      try { res = B.move(r, dx); } catch (err) { toast('走位失败'); return false; }
      if (isErr(res)) { toast(res); sfx('drop'); return false; }
      if (typeof res === 'number' && !(res > 0)) return false;
      if (r.battle) state.b = r.battle;
      const last = state.walkFeedback;
      const start = last && last.actor === actor && last.end === before ? last.start : before;
      const distance = actor.x - start;
      if (distance) {
        const amount = Math.round(Math.abs(distance) * 10) / 10 || '<0.1';
        state.walkFeedback = {
          actor, start, end: actor.x, until: state.clock + 1.2,
          text: (distance > 0 ? '右移 ' : '左移 ') + amount + 'px'
        };
      }
      state.walkUntilClock = state.clock + 0.26;
      updateActorStamina(state.b, false);
      updateControls();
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
      if (state.plane) return false;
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
      if (state.plane) return false;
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
      if (state.plane) return false;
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
      clearMoveKeys();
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
      updateActorStamina(state.b, false);
    }

    function afterInstantAction() {
      if (!state.ended && r.battle) state.b = r.battle;
      if (state.b && state.b.result) { settleBattle(); return; }
      scanUnlocks(state.b);
      syncAll();
      ensureEnemyWait();
      saveNow();
    }

    const cutinPics = W.Cutin.prepare(a,state.b);
    function beginAnimation(oldB, result, isEnemy, power) {
      state.enemyWait = null;
      state.camManual = null;
      cancelMoveInputs();
      state.busy = {
        startCam: { ...state.cam },
        oldB: oldB,
        result: result,
        isEnemy: !!isEnemy,
        actorSide: isEnemy ? 'e' : 'p',
        baseDur: isEnemy ? SHOT_DURATION_ENEMY : SHOT_DURATION_PLAYER,
        elapsedBase: 0,
        progress: 0,
        impactDone: false
      };
      const actor = activeOf(oldB);
      if (result.plane) sfx('wind');
      else if (!isEnemy && prof.cutin !== false && !state.reduceMotion?.matches && W.Cutin.eligible(actor,power)) {
        const unit = state.b.units.find(u => u.id === actor.id);
        if (unit) unit.cutinUsed = true;
        state.busy.cutin = { actor, time:0 };
        sfx('cut-' + actor.job);
      } else sfx('shot');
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
      try { res = state.plane ? W.Paper.fly(r, power) : B.fire(r, power); } catch (err) { toast('发射失败，请稍后重试'); syncAll(); return; }
      if (isErr(res)) { toast(res); sfx('drop'); syncAll(); return; }
      if (!state.ended && r.battle) state.b = r.battle;
      if (!res || typeof res !== 'object') { toast('发射未生效'); afterInstantAction(); return; }
      scanUnlocks(state.b);
      state.plane = false;
      beginAnimation(oldB, res, false, power);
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
      if (!anim.result.plane) sfx('turn');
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

    // ---------- 绘制 ----------

    function drawScene(ts) {
      if (!ctx) return;
      const busy = state.busy;
      const curB = state.b;
      const bForField = busy ? (busy.progress >= IMPACT_AT ? curB : busy.oldB) : curB;
      const fieldW = worldWidthOfBattle(bForField);
      if (!state.cam || num(state.cam.worldWidth, FIELD_WIDTH) !== fieldW) updateCamera(0);
      const pausedNow = isPaused();
      const aiming = !busy && !state.ended && !pausedNow && state.focused && !document.hidden &&
        !!curB && !curB.result && canPlayerAct();
      let preview = null;
      if (aiming) {
        const u = activeOf(curB);
        const power = state.charge ? clamp(Math.round(state.charge.level), 1, 100) : clamp(Math.round(num(u && u.power, 50)), 1, 100);
        try {
          if (typeof B.preview === 'function') {
            const pv = state.plane ? W.Paper.preview(r, power) : B.preview(r, power);
            if (Array.isArray(pv)) preview = pv;
          }
        } catch (err) { preview = null; }
      }
      const opt = {
        preview: preview,
        walk: !busy && !state.ended && state.clock < state.walkUntilClock,
        shot: busy && !busy.cutin ? busy.result : null,
        progress: busy ? clamp(busy.progress, 0, 1) : 0,
        shake: prof.shake !== false && !state.reduceMotion?.matches,
        reduced: !!state.reduceMotion?.matches,
        view: {
          x: state.cam.x,
          y: state.cam.y,
          zoom: state.cam.zoom,
          worldWidth: state.cam.worldWidth,
          fullZoom: state.cam.fullZoom,
          fullY: state.cam.fullY
        }
      };
      try {
        ctx.save();
        if (W.Field && typeof W.Field.draw === 'function') W.Field.draw(ctx, r, bForField, state.clock, opt);
        else throw new Error('field');
        if (busy?.cutin) {
          const {actor,time} = busy.cutin;
          W.Cutin.draw(ctx,actor,cutinPics.get(actor.id),time);
        }
        ctx.restore();
      } catch (err) {
        try { ctx.restore(); } catch (errRestore) { /* 忽略 */ }
        if (!state.drawFault) {
          state.drawFault = true;
          toast('战场绘制异常，已切换备用画面');
        }
        const full = fullViewForWorld(fieldW);
        state.cam.x = full.x;
        state.cam.y = full.y;
        state.cam.zoom = full.zoom;
        state.cam.worldWidth = full.worldWidth;
        state.cam.fullZoom = full.fullZoom;
        state.cam.fullY = full.fullY;
        state.camReady = true;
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
        if (anim.cutin) {
          anim.cutin.time += dt * Math.min(spd,1.35) / .88;
          if (anim.cutin.time < 1 && prof.cutin !== false && !state.reduceMotion?.matches) return;
          anim.cutin = null;
          sfx('shot');
          return;
        }
        anim.elapsedBase += dt * spd;
        let p = anim.baseDur > 0 ? anim.elapsedBase / anim.baseDur : 1;
        if (p < 0) p = 0;
        if (p > 1) p = 1;
        anim.progress = p;
        if (!anim.impactDone && p >= IMPACT_AT) {
          anim.impactDone = true;
          sfx(anim.result.plane ? 'tap' : hitSoundOf(anim.result));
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
        updateCamera(dt);
      } else if (state.charge) {
        cancelCharge(false);
      }

      const pausedVisual = !live && !curtainNow;
      if (state.pausedVisual !== pausedVisual) {
        state.pausedVisual = pausedVisual;
        if (pausedVisual) cancelMoveInputs();
        if (root && root.classList) root.classList.toggle('is-paused', pausedVisual);
        updateControls();
      }
      if (!state.ended) {
        try { drawScene(ts); } catch (err) { /* 不让绘制异常中断循环 */ }
        try { updateActorStamina(state.busy ? state.busy.oldB : state.b, true); } catch (err) { /* 忽略体力条定位异常 */ }
      }
      rafId = requestAnimationFrame(frame);
    }

    // ---------- 按住连发按钮 ----------

    const holdStops = [];
    const moveHoldStops = [];

    function stopAllHolds() {
      for (let i = 0; i < holdStops.length; i++) {
        try { holdStops[i](); } catch (err) { /* 忽略 */ }
      }
    }

    function stopMoveHolds() {
      for (let i = 0; i < moveHoldStops.length; i++) {
        try { moveHoldStops[i](); } catch (err) { /* 忽略 */ }
      }
    }

    function bindHold(btn, fn, repeatMs, moveDir) {
      if (!btn) return;
      let timer = null;
      let pid = null;
      let held = false;

      function stop(e) {
        if (e && e.pointerId !== undefined && pid !== null && e.pointerId !== pid) return;
        if (held) {
          if (moveDir === -1) state.movePtrL = false;
          else if (moveDir === 1) state.movePtrR = false;
        }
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
        if (moveDir && moveInputCount() > 0) {
          cancelMoveInputs();
          deny('走位输入冲突，已停止');
          return;
        }
        stop();
        pid = e.pointerId;
        held = true;
        if (moveDir === -1) state.movePtrL = true;
        else if (moveDir === 1) state.movePtrR = true;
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
      if (moveDir) moveHoldStops.push(function () { stop(); });
    }

    // ---------- 事件绑定 ----------

    function performAction(action, isRepeat) {
      if (!action || state.curtain) return;
      if (action.type === 'angle') {
        const ok = adjustAngle(action.delta);
        if (ok && !isRepeat) sfx('tap');
      } else if (action.type === 'move') {
        const ok = doMove(action.dx, isRepeat);
        if (ok && !isRepeat) sfx('tap');
        return ok;
      } else if (action.type === 'flip') {
        doFlipDir(null);
      } else if (action.type === 'ammo') {
        switchAmmo();
      } else if (action.type === 'skill') {
        activateSkillSlot(action.index);
      } else if (action.type === 'button') {
        const btn = el[action.id];
        if (btn && !btn.disabled && !state.charge) btn.click();
      } else if (action.type === 'item') {
        const btn = el.items.querySelector('[data-item-action="' + action.id + '"]');
        if (btn && !btn.disabled) btn.click();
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
        case 'KeyV': return { type: 'button', id: 'cam' };
        case 'KeyF': return { type: 'button', id: 'plane' };
        case 'KeyL': return { type: 'button', id: 'log' };
        case 'KeyI': return { type: 'button', id: 'hero' };
        case 'Digit4':
        case 'Digit5':
        case 'Digit6': return { type: 'item', id: action };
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
        cancelMoveInputs();
        if (state.charge) {
          e.preventDefault();
          if (typeof e.stopPropagation === 'function') e.stopPropagation();
          cancelCharge(true);
        } else if (state.plane) {
          e.preventDefault(); e.stopPropagation(); togglePlane();
        } else if (!isLiteralEsc(e)) {
          e.preventDefault();
        }
        return;
      }

      e.preventDefault();
      const activeMoveInputs = moveInputCount();
      if (spec.type === 'move' && (e.repeat ? activeMoveInputs > 1 : activeMoveInputs > 0)) {
        cancelMoveInputs();
        deny('走位输入冲突，已停止');
        return;
      }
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
        const ok = performAction(spec, true);
        if (spec.type === 'move' && ok === false) {
          delete state.pressedKeys[pid];
          if (state.keyRepeat) delete state.keyRepeat[pid];
        }
        return;
      }
      state.pressedKeys[pid] = action;
      state.keyRepeat[pid] = nowMs();
      const ok = performAction(spec, false);
      if (spec.type === 'move' && ok === false) {
        delete state.pressedKeys[pid];
        if (state.keyRepeat) delete state.keyRepeat[pid];
      }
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
    bindHold(el.moveL, function (repeat) { return doMove(-MOVE_STEP, repeat); }, 96, -1);
    bindHold(el.moveR, function (repeat) { return doMove(MOVE_STEP, repeat); }, 96, 1);

    if (el.flipL) el.flipL.addEventListener('click', function (e) { if (e.detail > 0) el.flipL.blur(); doFlipDir(-1); });
    if (el.flipR) el.flipR.addEventListener('click', function (e) { if (e.detail > 0) el.flipR.blur(); doFlipDir(1); });
    function togglePlane() {
      if (!canAimNow() || (!state.plane && W.Paper.reason(r))) return;
      cancelMoveInputs();
      state.plane = !state.plane;
      sfx('switch');
      syncAll();
    }
    el.plane.addEventListener('click', e => { if (e.detail > 0) el.plane.blur(); togglePlane(); });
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
    function unitAtCanvasPoint(bb, cx, cy) {
      if (!bb || !Array.isArray(bb.units)) return null;
      const worldW = worldWidthOfBattle(bb);
      let best = null;
      let bestScore = Infinity;
      for (let i = 0; i < bb.units.length; i++) {
        const u = bb.units[i];
        if (!u) continue;
        const ux = num(u.x, worldW / 2);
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
      const worldW = worldWidthOfBattle(bb);
      if (!state.cam || num(state.cam.worldWidth, FIELD_WIDTH) !== worldW) updateCamera(0);
      const view = state.cam || { x: 0, y: 0, zoom: 1, worldWidth: worldW };
      const nx = cx * (FIELD_WIDTH / w);
      const ny = cy * (FIELD_HEIGHT / h);
      let wx = nx;
      let wy = ny;
      if (W.Field && typeof W.Field.unproject === 'function') {
        const world = W.Field.unproject(nx, ny, view);
        wx = world.x;
        wy = world.y;
      } else {
        const z = Math.max(0.01, num(view.zoom, 1));
        wx = num(view.x, 0) + nx / z;
        wy = num(view.y, 0) + ny / z;
      }
      const hit = unitAtCanvasPoint(bb, wx, wy);
      if (hit) {
        state.inspectUid = (typeof hit.name === 'string' && hit.name) ? hit.name : hit.id;
      } else {
        state.inspectUid = null;
      }
      renderHero(bb);
      updateActorStamina(bb, false);
    }
    if (el.canvas) el.canvas.addEventListener('click', onCanvasClick);
    if (el.cam) el.cam.addEventListener('click', function (e) {
      if (e.detail > 0) el.cam.blur();
      toggleCameraMode();
    });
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
    updateCamera(0);
    try { drawScene(nowMs()); } catch (err) { /* 忽略首帧异常 */ }
    try { updateActorStamina(state.busy ? state.busy.oldB : state.b, true); } catch (err) { /* 忽略首帧体力条异常 */ }
    rafId = requestAnimationFrame(frame);
    if (state.b && state.b.result) settleBattle();

    return cleanup;
  };
})();
