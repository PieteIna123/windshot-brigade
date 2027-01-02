(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const FIGHT_ACTIONS = [
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'KeyQ', 'KeyE', 'Digit1', 'Digit2', 'Digit3', 'Space', 'Escape',
    'KeyV', 'KeyF', 'KeyL', 'KeyI', 'Digit4', 'Digit5', 'Digit6'
  ];
  const CAMP_ACTIONS = ['roll'];
  const ACTION_ORDER = FIGHT_ACTIONS.concat(CAMP_ACTIONS);

  const ACTION_META = {
    ArrowUp: { name: '仰角升', note: '抬高炮口' },
    ArrowDown: { name: '仰角降', note: '压低炮口' },
    ArrowLeft: { name: '向左移动', note: '向左走位' },
    ArrowRight: { name: '向右移动', note: '向右走位' },
    KeyQ: { name: '翻向', note: '调转朝向' },
    KeyE: { name: '切弹', note: '轮换弹药' },
    Space: { name: '蓄力发射', note: '按住蓄力，松开开炮' },
    Escape: { name: '取消蓄力或飞行', note: 'Esc 固定，可添副键' },
    Digit1: { name: '技能一', note: '切换一号技能' },
    Digit2: { name: '技能二', note: '切换二号技能' },
    Digit3: { name: '技能三', note: '切换三号技能' },
    KeyV: { name: '切换镜头', note: '全景与聚焦' },
    KeyF: { name: '纸飞机', note: '选择或取消飞行' },
    KeyL: { name: '战斗记录', note: '查看行动记录' },
    KeyI: { name: '单位详情', note: '查看右栏单位' },
    Digit4: { name: '枪油', note: '强化下一炮' },
    Digit5: { name: '飞靴', note: '恢复体力' },
    Digit6: { name: '折风扇', note: '本炮风力归零' },
    roll: { name: '商店刷新', note: '仅整备；可复用战斗键' }
  };

  const GROUPS = [
    {
      title: '航向与机动',
      tag: '战斗',
      actions: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE', 'KeyF', 'KeyV', 'KeyI', 'KeyL']
    },
    {
      title: '射击、道具与整备',
      tag: '战斗 / 整备',
      actions: ['Space', 'Escape', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'roll']
    }
  ];

  const DEFAULTS = {
    ArrowUp: ['ArrowUp', 'KeyW'],
    ArrowDown: ['ArrowDown', 'KeyS'],
    ArrowLeft: ['ArrowLeft', 'KeyA'],
    ArrowRight: ['ArrowRight', 'KeyD'],
    KeyQ: ['KeyQ'],
    KeyE: ['KeyE'],
    Digit1: ['Digit1', 'Numpad1'],
    Digit2: ['Digit2', 'Numpad2'],
    Digit3: ['Digit3', 'Numpad3'],
    Space: ['Space'],
    Escape: ['Escape'],
    KeyV: ['KeyV'],
    KeyF: ['KeyF'],
    KeyL: ['KeyL'],
    KeyI: ['KeyI'],
    Digit4: ['Digit4', 'Numpad4'],
    Digit5: ['Digit5', 'Numpad5'],
    Digit6: ['Digit6', 'Numpad6'],
    roll: ['KeyD']
  };

  const KEY_LABELS = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Space: '空格',
    Escape: 'Esc',
    Enter: '回车',
    Backspace: '退格',
    Delete: '删除',
    Insert: '插入',
    Home: '行首',
    End: '行尾',
    PageUp: '上页',
    PageDown: '下页',
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Semicolon: ';',
    Quote: "'",
    Backquote: '`',
    Comma: ',',
    Period: '.',
    Slash: '/',
    IntlBackslash: '\\',
    NumpadAdd: '小键盘+',
    NumpadSubtract: '小键盘-',
    NumpadMultiply: '小键盘*',
    NumpadDivide: '小键盘/',
    NumpadDecimal: '小键盘.',
    NumpadEnter: '小键盘回车',
    NumpadEqual: '小键盘=',
    NumpadComma: '小键盘,'
  };

  for (let li = 0; li < 26; li++) {
    const letter = String.fromCharCode(65 + li);
    KEY_LABELS['Key' + letter] = letter;
  }
  for (let di = 0; di < 10; di++) {
    KEY_LABELS['Digit' + di] = String(di);
    KEY_LABELS['Numpad' + di] = '小键盘' + di;
  }

  const CODE_LOOKUP = Object.create(null);
  const ALLOWED_CODES = new Set();
  Object.keys(KEY_LABELS).forEach(function (code) {
    CODE_LOOKUP[code.toLowerCase()] = code;
    if (code !== 'Escape') ALLOWED_CODES.add(code);
  });
  CODE_LOOKUP.escape = 'Escape';
  CODE_LOOKUP.esc = 'Escape';

  const FALLBACK_CODES = [];
  (function buildFallbackPool() {
    const push = function (code) {
      if (ALLOWED_CODES.has(code) && FALLBACK_CODES.indexOf(code) < 0) FALLBACK_CODES.push(code);
    };
    for (let i = 0; i < 26; i++) push('Key' + String.fromCharCode(70 + ((i + 6) % 26)));
    for (let i = 0; i < 26; i++) push('Key' + String.fromCharCode(65 + i));
    for (let i = 0; i < 10; i++) push('Digit' + i);
    for (let i = 0; i < 10; i++) push('Numpad' + i);
    ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'Backspace',
      'Comma', 'Period', 'Slash', 'Semicolon', 'Quote', 'Minus', 'Equal'].forEach(push);
  })();

  const SINGLE_KEY_CODES = {
    '-': 'Minus',
    '=': 'Equal',
    '[': 'BracketLeft',
    ']': 'BracketRight',
    '\\': 'Backslash',
    ';': 'Semicolon',
    "'": 'Quote',
    '`': 'Backquote',
    ',': 'Comma',
    '.': 'Period',
    '/': 'Slash',
    '!': 'Digit1',
    '@': 'Digit2',
    '#': 'Digit3',
    '$': 'Digit4',
    '%': 'Digit5',
    '^': 'Digit6',
    '&': 'Digit7',
    '*': 'Digit8',
    '(': 'Digit9',
    ')': 'Digit0',
    '_': 'Minus',
    '+': 'Equal',
    '{': 'BracketLeft',
    '}': 'BracketRight',
    '|': 'Backslash',
    ':': 'Semicolon',
    '"': 'Quote',
    '~': 'Backquote',
    '<': 'Comma',
    '>': 'Period',
    '?': 'Slash'
  };

  const ALT_KEY_CODES = {
    '*': 'NumpadMultiply',
    '+': 'NumpadAdd',
    '-': 'NumpadSubtract',
    '/': 'NumpadDivide',
    '.': 'NumpadDecimal',
    '=': 'NumpadEqual',
    'Enter': 'NumpadEnter'
  };

  const MODIFIER_KEYS = {
    Shift: true,
    Control: true,
    Alt: true,
    Meta: true,
    AltGraph: true,
    CapsLock: true,
    NumLock: true,
    ScrollLock: true,
    OS: true,
    Fn: true,
    FnLock: true,
    Symbol: true
  };

  /* ------------------------------------------------------------
   * 纯规则：规范化、匹配与标签
   * ---------------------------------------------------------- */

  function canonicalCode(value, allowEscape) {
    if (typeof value !== 'string') return '';
    const s = value.trim();
    if (!s) return '';
    const hit = CODE_LOOKUP[s.toLowerCase()];
    if (!hit) return '';
    if (hit === 'Escape') return allowEscape ? 'Escape' : '';
    return ALLOWED_CODES.has(hit) ? hit : '';
  }

  function sanitizeExplicit(value) {
    if (!Array.isArray(value)) return null;
    const out = [];
    for (let i = 0; i < value.length && out.length < 2; i++) {
      const code = canonicalCode(value[i], false);
      if (!code || code === 'Escape') continue;
      if (out.indexOf(code) < 0) out.push(code);
    }
    return out.length ? out : null;
  }

  function normalize(raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
    const explicit = Object.create(null);
    const candidates = Object.create(null);
    let escapeCustom = '';

    if (src) {
      for (let i = 0; i < ACTION_ORDER.length; i++) {
        const action = ACTION_ORDER[i];
        if (!Object.prototype.hasOwnProperty.call(src, action)) continue;
        if (action === 'Escape') {
          const arr = src.Escape;
          if (Array.isArray(arr)) {
            for (let j = 0; j < arr.length; j++) {
              const code = canonicalCode(arr[j], true);
              if (code && code !== 'Escape' && ALLOWED_CODES.has(code)) {
                escapeCustom = code;
                break;
              }
            }
          }
          continue;
        }
        const clean = sanitizeExplicit(src[action]);
        if (clean) {
          explicit[action] = true;
          candidates[action] = clean;
        }
      }
    }

    const work = Object.create(null);
    const primaryIndex = Object.create(null);
    const usedFight = new Set(['Escape']);
    const usedCamp = new Set();

    function usedFor(action) {
      return action === 'roll' ? usedCamp : usedFight;
    }

    // 第一轮：先保留明确配置的主键，避免被默认副键挤占。
    for (let i = 0; i < ACTION_ORDER.length; i++) {
      const action = ACTION_ORDER[i];
      if (action === 'Escape' || !explicit[action]) continue;
      const list = candidates[action];
      const used = usedFor(action);
      for (let j = 0; j < list.length; j++) {
        const code = list[j];
        if (code === 'Escape' || used.has(code)) continue;
        work[action] = [code];
        primaryIndex[action] = j;
        used.add(code);
        break;
      }
    }

    // 第二轮：再补各动作明确配置的副键。
    for (let i = 0; i < ACTION_ORDER.length; i++) {
      const action = ACTION_ORDER[i];
      if (action === 'Escape' || !explicit[action]) continue;
      if (!work[action] || work[action].length !== 1) continue;
      const list = candidates[action];
      const used = usedFor(action);
      for (let j = 0; j < list.length; j++) {
        if (j === primaryIndex[action]) continue;
        const code = list[j];
        if (code === 'Escape' || used.has(code)) continue;
        work[action].push(code);
        used.add(code);
        break;
      }
    }

    // 旧档也可能给取消操作设了副键，新动作的默认键必须让位。
    work.Escape = ['Escape'];
    if (escapeCustom && escapeCustom !== 'Escape' && !usedFight.has(escapeCustom)) {
      work.Escape.push(escapeCustom);
      usedFight.add(escapeCustom);
    }

    // 第三轮：缺失或损坏的条目用默认键补齐；已清空的副键不会被自动补回。
    for (let i = 0; i < ACTION_ORDER.length; i++) {
      const action = ACTION_ORDER[i];
      if (action === 'Escape') continue;
      if (work[action] && work[action].length) continue;
      const used = usedFor(action);
      const defs = DEFAULTS[action];
      const picked = [];
      for (let j = 0; j < defs.length && picked.length < 2; j++) {
        const code = defs[j];
        if (used.has(code)) continue;
        used.add(code);
        picked.push(code);
      }
      if (picked.length) work[action] = picked;
    }

    // 第四轮：极端冲突时从常见空闲键中补一个主键，保证每项至少有一键。
    for (let i = 0; i < ACTION_ORDER.length; i++) {
      const action = ACTION_ORDER[i];
      if (action === 'Escape') continue;
      if (work[action] && work[action].length) continue;
      const used = usedFor(action);
      for (let j = 0; j < FALLBACK_CODES.length; j++) {
        const code = FALLBACK_CODES[j];
        if (used.has(code)) continue;
        work[action] = [code];
        used.add(code);
        break;
      }
      if (!work[action]) work[action] = [DEFAULTS[action][0]];
    }

    const out = {};
    for (let i = 0; i < ACTION_ORDER.length; i++) {
      const action = ACTION_ORDER[i];
      out[action] = work[action].slice(0, 2);
    }
    return out;
  }

  function cloneMap(map) {
    const out = {};
    for (let i = 0; i < ACTION_ORDER.length; i++) {
      const action = ACTION_ORDER[i];
      out[action] = Array.isArray(map[action]) ? map[action].slice(0, 2) : [];
    }
    return out;
  }

  function keyLabel(code) {
    if (!code) return '';
    return KEY_LABELS[code] || String(code);
  }

  function readLiveMap(app) {
    const ctrl = app && typeof app === 'object' ? app : (W.App || W.app);
    const raw = ctrl && ctrl.profile && typeof ctrl.profile === 'object' ? ctrl.profile.keys : null;
    return normalize(raw);
  }

  function findActionByCode(map, context, code) {
    if (!code) return '';
    const list = context === 'camp' ? CAMP_ACTIONS : FIGHT_ACTIONS;
    for (let i = 0; i < list.length; i++) {
      const action = list[i];
      const keys = map[action];
      if (!Array.isArray(keys)) continue;
      for (let j = 0; j < keys.length; j++) {
        if (keys[j] === code) return action;
      }
    }
    return '';
  }

  function keyToCode(key) {
    if (typeof key !== 'string' || !key) return '';
    if (key === ' ') return 'Space';
    if (key === 'Esc') return 'Escape';
    if (key === 'Spacebar') return 'Space';
    if (key.length === 1) {
      const cc = key.charCodeAt(0);
      if (cc >= 65 && cc <= 90) return 'Key' + key;
      if (cc >= 97 && cc <= 122) return 'Key' + key.toUpperCase();
      if (cc >= 48 && cc <= 57) return 'Digit' + key;
      if (SINGLE_KEY_CODES[key]) return SINGLE_KEY_CODES[key];
      return '';
    }
    const hit = CODE_LOOKUP[key.toLowerCase()];
    return hit || '';
  }

  function keyToAltCode(key) {
    if (typeof key !== 'string' || !key) return '';
    if (key.length === 1) {
      const cc = key.charCodeAt(0);
      if (cc >= 48 && cc <= 57) return 'Numpad' + key;
    }
    return ALT_KEY_CODES[key] || '';
  }

  function match(ev, context) {
    if (!ev || typeof ev !== 'object') return '';
    let ctx = context;
    if (ctx === undefined || ctx === null || ctx === '') ctx = 'fight';
    if (ctx !== 'fight' && ctx !== 'camp') return '';
    if (ev.isComposing || ev.keyCode === 229 || ev.which === 229) return '';
    if (ev.ctrlKey || ev.altKey || ev.metaKey) return '';
    if (ev.code === 'Process' || ev.key === 'Process') return '';

    const map = readLiveMap(W.App || W.app);
    const rawCode = typeof ev.code === 'string' ? ev.code : '';
    if (rawCode) {
      const code = canonicalCode(rawCode, true);
      if (!code) return '';
      return findActionByCode(map, ctx, code);
    }

    const key = typeof ev.key === 'string' ? ev.key : '';
    if (!key) return '';
    const first = keyToCode(key);
    if (!first) return '';
    const hit = findActionByCode(map, ctx, first);
    if (hit) return hit;
    const alt = keyToAltCode(key);
    if (alt && alt !== first) return findActionByCode(map, ctx, alt);
    return '';
  }

  function label(action, all) {
    if (typeof action !== 'string' || !ACTION_META[action]) return '';
    const map = readLiveMap(W.App || W.app);
    const keys = map[action];
    if (!Array.isArray(keys) || !keys.length) return '';
    let text = keyLabel(keys[0]);
    if (all && keys.length > 1) text += ' / ' + keyLabel(keys[1]);
    return text;
  }

  /* ------------------------------------------------------------
   * 设置弹窗（仅此部分接触 DOM 与事件）
   * ---------------------------------------------------------- */

  function escHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      if (ch === '&') return '&amp;';
      if (ch === '<') return '&lt;';
      if (ch === '>') return '&gt;';
      if (ch === '"') return '&quot;';
      return '&#39;';
    });
  }

  function slotHtml(draft, action, slot) {
    const meta = ACTION_META[action];
    const keys = draft[action] || [];
    const code = keys[slot] || '';
    const locked = action === 'Escape' && slot === 0;
    const empty = !code;
    const cls = 'keys-slot' + (slot === 1 ? ' keys-slot-alt' : '') +
      (empty ? ' is-empty' : '') + (locked ? ' is-locked' : '');
    const shown = empty ? (slot === 1 ? '添加' : '未设') : keyLabel(code);
    let aria = '';
    if (locked) aria = meta.name + '的主键，固定为 ' + keyLabel('Escape');
    else if (empty) aria = '为' + meta.name + '添加副键';
    else aria = '修改' + meta.name + '的' + (slot === 0 ? '主键' : '副键') + '，当前为' + keyLabel(code);
    return '<button type="button" class="' + cls + '" data-bind="' + action + '" data-slot="' + slot +
      '" data-key="' + escHtml(code) + '"' + (locked ? ' disabled aria-disabled="true"' : '') +
      ' aria-label="' + escHtml(aria) + '" title="' + escHtml(aria) + '">' +
      '<span class="keys-slot-tag" aria-hidden="true">' + (slot === 0 ? '主' : '副') + '</span>' +
      '<span class="keys-slot-key" data-slot-text>' + escHtml(shown) + '</span>' +
      '</button>';
  }

  function rowHtml(draft, action) {
    const meta = ACTION_META[action];
    return '<div class="keys-row" data-row="' + action + '">' +
      '<div class="keys-info">' +
      '<span class="keys-name">' + escHtml(meta.name) + '</span>' +
      '<span class="keys-note" title="' + escHtml(meta.note) + '">' + escHtml(meta.note) + '</span>' +
      '</div>' +
      '<div class="keys-slots">' +
      slotHtml(draft, action, 0) +
      slotHtml(draft, action, 1) +
      '<button type="button" class="keys-clear" data-clear="' + action + '" disabled aria-label="清除' +
      escHtml(meta.name) + '的副键" title="当前没有可清除的副键">清除</button>' +
      '</div>' +
      '</div>';
  }

  function panelHtml(draft) {
    const groupsHtml = GROUPS.map(function (group) {
      const rows = group.actions.map(function (action) { return rowHtml(draft, action); }).join('');
      return '<section class="keys-group" aria-label="' + escHtml(group.title) + '">' +
        '<header class="keys-group-head">' +
        '<h3 class="keys-group-title"><span class="keys-group-mark" aria-hidden="true"></span>' +
        escHtml(group.title) + '</h3>' +
        '<span class="keys-group-tag">' + escHtml(group.tag) + '</span>' +
        '</header>' +
        '<div class="keys-rows">' + rows + '</div>' +
        '</section>';
    }).join('');

    return '<div class="keys-panel" data-keys-panel>' +
      '<div class="keys-top">' +
      '<p class="keys-status" data-keys-status role="status" aria-live="polite">点选键位后直接按新键，Esc 退出录入；保存应用后才会生效。</p>' +
      '<button type="button" class="keys-reset" data-keys="reset">恢复默认</button>' +
      '</div>' +
      '<div class="keys-grid">' + groupsHtml + '</div>' +
      '<div class="keys-conflict" data-keys-conflict role="alert" hidden>' +
      '<p class="keys-conflict-text" data-keys-conflict-text></p>' +
      '<div class="keys-conflict-acts">' +
      '<button type="button" class="keys-choice keys-choice-confirm" data-keys="swap">确认交换</button>' +
      '<button type="button" class="keys-choice keys-choice-cancel" data-keys="conflict-cancel">取消</button>' +
      '</div>' +
      '</div>' +
      '<div class="keys-foot">' +
      '<p class="keys-foot-note">Esc 固定用于取消蓄力；整备键只影响商店刷新。取消或关闭不会改动已生效键位。</p>' +
      '<div class="keys-foot-btns">' +
      '<button type="button" class="btn keys-btn keys-btn-cancel" data-keys="cancel">取消</button>' +
      '<button type="button" class="btn hot keys-btn keys-btn-save" data-keys="save">保存应用</button>' +
      '</div>' +
      '</div>' +
      '</div>';
  }

  function isModifierKeyCode(code) {
    if (!code) return false;
    return /^(Shift|Control|Alt|Meta|OS|AltGraph|CapsLock|NumLock|ScrollLock|Fn)/.test(code);
  }

  function isSystemCode(code, key) {
    if (!code && !key) return false;
    if (code === 'Tab' || key === 'Tab') return true;
    if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code) || /^F([1-9]|1[0-9]|2[0-4])$/.test(key)) return true;
    if (code === 'ContextMenu' || code === 'PrintScreen' || code === 'ScrollLock' || code === 'Pause' ||
      code === 'NumLock' || code === 'CapsLock' || code === 'BrowserBack' || code === 'BrowserForward' ||
      code === 'BrowserRefresh' || code === 'BrowserStop' || code === 'BrowserSearch' || code === 'BrowserFavorites' ||
      code === 'BrowserHome' || code === 'MediaPlayPause' || code === 'MediaStop' || code === 'MediaTrackNext' ||
      code === 'MediaTrackPrevious' || code === 'AudioVolumeUp' || code === 'AudioVolumeDown' || code === 'AudioVolumeMute') {
      return true;
    }
    return false;
  }

  function emitKeysChanged() {
    if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
    try {
      let ev = null;
      if (typeof Event === 'function') {
        ev = new Event('wg-keys-changed');
      } else if (typeof document !== 'undefined' && typeof document.createEvent === 'function') {
        ev = document.createEvent('Event');
        ev.initEvent('wg-keys-changed', false, false);
      }
      if (ev) window.dispatchEvent(ev);
    } catch (err) { /* 忽略事件派发环境差异 */ }
  }

  function open(controller) {
    const app = controller && typeof controller === 'object' ? controller : (W.App || W.app);
    if (!app || typeof app.modal !== 'function') return null;

    let draft = readLiveMap(app);
    const html = panelHtml(draft);

    return app.modal('键位设置', html, function (bodyEl, closeModal) {
      if (!bodyEl || typeof bodyEl.querySelector !== 'function') {
        return function () {};
      }
      const root = bodyEl.querySelector('[data-keys-panel]');
      if (!root) return function () {};

      const win = typeof window !== 'undefined' ? window : null;
      const statusEl = root.querySelector('[data-keys-status]');
      const conflictEl = root.querySelector('[data-keys-conflict]');
      const conflictTextEl = root.querySelector('[data-keys-conflict-text]');
      const swapBtn = root.querySelector('[data-keys="swap"]');
      const conflictCancelBtn = root.querySelector('[data-keys="conflict-cancel"]');

      const rowEls = {};
      const slotEls = {};
      const clearEls = {};
      for (let i = 0; i < ACTION_ORDER.length; i++) {
        const action = ACTION_ORDER[i];
        rowEls[action] = root.querySelector('[data-row="' + action + '"]');
        slotEls[action] = [
          root.querySelector('[data-bind="' + action + '"][data-slot="0"]'),
          root.querySelector('[data-bind="' + action + '"][data-slot="1"]')
        ];
        clearEls[action] = root.querySelector('[data-clear="' + action + '"]');
      }

      let liveDraft = cloneMap(draft);
      let listening = null;
      let pending = null;
      let closed = false;

      function focusEl(el) {
        if (!el || el.disabled || !el.isConnected) return;
        try { el.focus({ preventScroll: true }); } catch (err) {
          try { el.focus(); } catch (err2) { /* 忽略 */ }
        }
      }

      function focusBind(action, slot) {
        const pair = slotEls[action];
        if (!pair) return;
        let btn = pair[slot === 1 ? 1 : 0];
        if (btn && btn.disabled) btn = pair[1] || pair[0];
        focusEl(btn);
      }

      function focusConflict() {
        focusEl(swapBtn);
      }

      function toast(text) {
        if (typeof app.toast === 'function') {
          try { app.toast(text); } catch (err) { /* 忽略提示错误 */ }
        }
      }

      function setStatus(text, kind) {
        if (!statusEl) return;
        statusEl.textContent = text;
        statusEl.classList.toggle('is-live', kind === 'live');
        statusEl.classList.toggle('is-warn', kind === 'warn');
        statusEl.classList.toggle('is-ok', kind === 'ok');
      }

      function render() {
        if (closed) return;
        for (let i = 0; i < ACTION_ORDER.length; i++) {
          const action = ACTION_ORDER[i];
          const meta = ACTION_META[action];
          const keys = liveDraft[action] || [];
          const row = rowEls[action];
          if (row) {
            const isTarget = !!((listening && listening.action === action) ||
              (pending && pending.action === action));
            const isOwner = !!(pending && pending.owner === action && pending.action !== action);
            row.classList.toggle('is-target', isTarget);
            row.classList.toggle('is-owner', isOwner);
          }
          for (let slot = 0; slot < 2; slot++) {
            const btn = slotEls[action] && slotEls[action][slot];
            if (!btn) continue;
            const code = keys[slot] || '';
            const locked = action === 'Escape' && slot === 0;
            const isListening = !!(listening && listening.action === action && listening.slot === slot);
            const isConflict = !!(pending && pending.action === action && pending.slot === slot);
            const isOwnerKey = !!(pending && pending.owner === action && pending.ownerSlot === slot &&
              (pending.type === 'swap' || pending.type === 'take'));
            btn.disabled = locked;
            btn.classList.toggle('is-empty', !code);
            btn.classList.toggle('is-locked', locked);
            btn.classList.toggle('is-listening', isListening);
            btn.classList.toggle('is-conflict', isConflict);
            btn.classList.toggle('is-owner-key', isOwnerKey);
            btn.setAttribute('data-key', code);
            if (isListening) btn.setAttribute('data-listening', '1');
            else btn.removeAttribute('data-listening');
            const textEl = btn.querySelector('[data-slot-text]');
            const shown = isListening ? '按新键…' : (code ? keyLabel(code) : (slot === 1 ? '添加' : '未设'));
            if (textEl && textEl.textContent !== shown) textEl.textContent = shown;
            let aria = '';
            if (locked) aria = meta.name + '的主键，固定为 ' + keyLabel('Escape');
            else if (isListening) aria = '正在为' + meta.name + '录入' + (slot === 0 ? '主键' : '副键') + '，请按新键';
            else if (!code) aria = '为' + meta.name + '添加副键';
            else aria = '修改' + meta.name + '的' + (slot === 0 ? '主键' : '副键') + '，当前为' + keyLabel(code);
            btn.setAttribute('aria-label', aria);
            btn.title = aria;
          }
          const clearBtn = clearEls[action];
          if (clearBtn) {
            const hasSecondary = keys.length > 1;
            clearBtn.disabled = !hasSecondary;
            const clearLabel = hasSecondary ? '清除' + meta.name + '的副键' : '当前没有可清除的副键';
            clearBtn.setAttribute('aria-label', clearLabel);
            clearBtn.title = clearLabel;
          }
        }

        if (pending) {
          conflictEl.hidden = false;
          conflictTextEl.textContent = pending.message;
          swapBtn.textContent = pending.type === 'blocked' ? '重新录入' : (pending.type === 'take' ? '确认改用' : '确认交换');
          conflictCancelBtn.textContent = '取消';
        } else {
          conflictEl.hidden = true;
          conflictTextEl.textContent = '';
          swapBtn.textContent = '确认交换';
          conflictCancelBtn.textContent = '取消';
        }
      }

      function intercept(ev) {
        try { ev.preventDefault(); } catch (err) { /* 忽略 */ }
        try { ev.stopPropagation(); } catch (err) { /* 忽略 */ }
        if (typeof ev.stopImmediatePropagation === 'function') {
          try { ev.stopImmediatePropagation(); } catch (err) { /* 忽略 */ }
        }
      }

      function exitListening(message) {
        if (!listening) return;
        const target = { action: listening.action, slot: listening.slot };
        listening = null;
        setStatus(message || '已退出录入，键位未更改。', 'normal');
        render();
        focusBind(target.action, target.slot);
      }

      function cancelPending(message) {
        if (!pending) return;
        const target = { action: pending.action, slot: pending.slot };
        pending = null;
        listening = null;
        setStatus(message || '已取消，键位保持不变。', 'normal');
        render();
        focusBind(target.action, target.slot);
      }

      function startListening(action, slot) {
        const meta = ACTION_META[action];
        const wantedSlot = slot === 1 ? 1 : 0;
        if (!meta) return;
        if (action === 'Escape' && wantedSlot === 0) {
          setStatus('Esc 固定用于取消蓄力，不可更改。', 'warn');
          return;
        }
        if (!pending && listening && listening.action === action && listening.slot === wantedSlot) {
          exitListening('已退出录入，键位未更改。');
          return;
        }
        pending = null;
        listening = { action: action, slot: wantedSlot };
        setStatus('正在为「' + meta.name + '」录入' + (wantedSlot === 0 ? '主键' : '副键') +
          '：请直接按新键，Esc 退出。', 'live');
        render();
        focusBind(action, wantedSlot);
      }

      function doReset() {
        listening = null;
        pending = null;
        liveDraft = normalize(null);
        setStatus('已恢复默认键位，保存应用后生效。', 'ok');
        render();
      }

      function doClear(action) {
        if (!ACTION_META[action]) return;
        const keys = liveDraft[action];
        if (!keys || keys.length < 2) return;
        listening = null;
        pending = null;
        liveDraft[action] = [keys[0]];
        liveDraft = normalize(liveDraft);
        setStatus('已清除「' + ACTION_META[action].name + '」的副键，保存应用后生效。', 'ok');
        render();
        focusBind(action, 1);
      }

      function confirmPending() {
        if (!pending) return;
        const p = pending;
        if (p.type === 'blocked') {
          pending = null;
          startListening(p.action, p.slot);
          return;
        }
        if (p.type === 'swap') {
          const targetKeys = liveDraft[p.action];
          const ownerKeys = liveDraft[p.owner];
          if (!targetKeys || !ownerKeys || targetKeys[p.slot] === undefined ||
            targetKeys[p.slot] === '' || ownerKeys[p.ownerSlot] !== p.code) {
            pending = null;
            setStatus('键位状态已变化，请重新录入。', 'warn');
            render();
            return;
          }
          const oldKey = targetKeys[p.slot];
          targetKeys[p.slot] = p.code;
          ownerKeys[p.ownerSlot] = oldKey;
          liveDraft = normalize(liveDraft);
          pending = null;
          listening = null;
          setStatus('已交换「' + ACTION_META[p.action].name + '」与「' + ACTION_META[p.owner].name +
            '」的键位，保存应用后生效。', 'ok');
          render();
          focusBind(p.action, p.slot);
          return;
        }
        if (p.type === 'take') {
          const targetKeys = liveDraft[p.action];
          const ownerKeys = liveDraft[p.owner];
          if (!targetKeys || targetKeys.length > 1 || !ownerKeys || ownerKeys.length < 2 ||
            ownerKeys[p.ownerSlot] !== p.code) {
            pending = null;
            setStatus('键位状态已变化，请重新录入。', 'warn');
            render();
            return;
          }
          ownerKeys.splice(p.ownerSlot, 1);
          targetKeys.push(p.code);
          liveDraft = normalize(liveDraft);
          pending = null;
          listening = null;
          const remain = liveDraft[p.owner] && liveDraft[p.owner][0];
          setStatus('已取用「' + keyLabel(p.code) + '」；「' + ACTION_META[p.owner].name +
            '」现在使用「' + keyLabel(remain) + '」。保存应用后生效。', 'ok');
          render();
          focusBind(p.action, p.slot);
        }
      }

      function requestClose() {
        cleanup();
        if (typeof closeModal === 'function') {
          try { closeModal(); } catch (err) { /* 忽略关闭异常 */ }
        }
      }

      function doSave() {
        listening = null;
        pending = null;
        const next = normalize(liveDraft);
        let profile = app.profile;
        if (!profile || typeof profile !== 'object') {
          profile = {};
          app.profile = profile;
        }
        const prev = normalize(profile.keys);
        const changed = JSON.stringify(prev) !== JSON.stringify(next);
        profile.keys = next;
        liveDraft = cloneMap(next);
        if (changed) emitKeysChanged();

        let ret;
        let failed = null;
        try {
          ret = typeof app.save === 'function' ? app.save() : undefined;
        } catch (err) {
          failed = err;
        }
        if (failed) {
          toast('键位已应用，但保存失败');
        } else if (ret && typeof ret.then === 'function') {
          toast('键位已保存并生效');
          ret.then(function (ok) {
            if (ok === false) toast('存档尚未写入，键位已在本次会话生效');
          }, function () {
            toast('存档写入失败，键位已在本次会话生效');
          });
        } else if (ret === false) {
          toast('键位已应用；存档尚未写入');
        } else {
          toast('键位已保存并生效');
        }
        requestClose();
      }

      function onCaptureKeyDown(ev) {
        if (closed) return;
        if (!listening) {
          if (pending && (ev.key === 'Escape' || ev.key === 'Esc' || ev.code === 'Escape')) {
            intercept(ev);
            cancelPending('已取消，键位保持不变。');
          }
          return;
        }
        intercept(ev);
        if (ev.repeat) return;

        const key = typeof ev.key === 'string' ? ev.key : '';
        const rawCode = typeof ev.code === 'string' ? ev.code : '';

        if (key === 'Escape' || key === 'Esc' || rawCode === 'Escape') {
          exitListening('已退出录入，键位未更改。');
          return;
        }
        if (ev.isComposing || ev.keyCode === 229 || ev.which === 229 ||
          rawCode === 'Process' || key === 'Process') {
          setStatus('输入法正在组合，请切换到英文输入或单按一个按键。', 'warn');
          return;
        }
        if (ev.ctrlKey || ev.altKey || ev.metaKey) {
          setStatus('不支持 Ctrl、Alt、Meta 组合键，请单按一个按键。', 'warn');
          return;
        }

        let code = '';
        if (rawCode) {
          code = canonicalCode(rawCode, false);
          if (!code) {
            if (isModifierKeyCode(rawCode)) {
              setStatus('修饰键不能单独绑定，请直接按一个目标按键。', 'warn');
            } else if (isSystemCode(rawCode, key)) {
              setStatus('Tab、F 功能键等系统按键不可绑定，请换一个单键。', 'warn');
            } else {
              setStatus('这个按键不可绑定，请换一个常见单键。', 'warn');
            }
            return;
          }
        } else {
          if (MODIFIER_KEYS[key] || isModifierKeyCode(key)) {
            setStatus('修饰键不能单独绑定，请直接按一个目标按键。', 'warn');
            return;
          }
          if (isSystemCode('', key)) {
            setStatus('Tab、F 功能键等系统按键不可绑定，请换一个单键。', 'warn');
            return;
          }
          code = keyToCode(key);
          if (!code || code === 'Escape' || !ALLOWED_CODES.has(code)) {
            setStatus('这个按键不可绑定，请换一个常见单键。', 'warn');
            return;
          }
        }
        resolveRecordedKey(code);
      }

      function resolveRecordedKey(code) {
        if (!listening) return;
        const action = listening.action;
        const slot = listening.slot === 1 ? 1 : 0;
        const meta = ACTION_META[action];
        if (action === 'Escape' && slot === 0) {
          exitListening('Esc 固定用于取消蓄力，不可更改。');
          return;
        }
        const keys = liveDraft[action] || [];
        const current = keys[slot] || '';

        if (current === code) {
          listening = null;
          setStatus('按键未变化。', 'normal');
          render();
          focusBind(action, slot);
          return;
        }

        const otherSlot = slot === 0 ? 1 : 0;
        const other = keys[otherSlot] || '';
        if (other === code) {
          if (slot === 1 && !current) {
            setStatus('该键已是本动作的主键，请另选一个副键。', 'warn');
            return;
          }
          const old = keys[slot];
          const nextKeys = [keys[0], keys[1]];
          nextKeys[slot] = code;
          nextKeys[otherSlot] = old;
          liveDraft[action] = nextKeys;
          liveDraft = normalize(liveDraft);
          listening = null;
          setStatus('已交换「' + meta.name + '」的主副键，保存应用后生效。', 'ok');
          render();
          focusBind(action, slot);
          return;
        }

        const ctx = action === 'roll' ? 'camp' : 'fight';
        const owner = findActionByCode(liveDraft, ctx, code);
        if (!owner) {
          if (slot === 0) {
            liveDraft[action][0] = code;
          } else if (liveDraft[action].length > 1) {
            liveDraft[action][1] = code;
          } else {
            liveDraft[action].push(code);
          }
          liveDraft = normalize(liveDraft);
          listening = null;
          setStatus('已将「' + meta.name + '」' + (slot === 0 ? '主键' : '副键') + '设为「' +
            keyLabel(code) + '」，保存应用后生效。', 'ok');
          render();
          focusBind(action, slot);
          return;
        }

        const ownerKeys = liveDraft[owner];
        const ownerSlot = ownerKeys.indexOf(code);
        const ownerName = ACTION_META[owner].name;
        const codeText = keyLabel(code);
        const targetEmptySecondary = slot === 1 && liveDraft[action].length < 2;

        if (targetEmptySecondary && ownerKeys.length < 2) {
          listening = null;
          pending = {
            type: 'blocked',
            action: action,
            slot: slot,
            code: code,
            owner: owner,
            ownerSlot: ownerSlot,
            message: '「' + codeText + '」是「' + ownerName + '」唯一的按键，直接占用会让对方无键可用，请换一个键。'
          };
          setStatus('发现重复按键，请为当前动作另选一个键。', 'warn');
          render();
          focusConflict();
          return;
        }

        if (targetEmptySecondary) {
          const remainCode = ownerKeys[ownerSlot === 0 ? 1 : 0];
          listening = null;
          pending = {
            type: 'take',
            action: action,
            slot: slot,
            code: code,
            owner: owner,
            ownerSlot: ownerSlot,
            message: '「' + codeText + '」已是「' + ownerName + '」的按键，取用后对方只留「' +
              keyLabel(remainCode) + '」。确认改用吗？'
          };
          setStatus('该键已被占用，请确认是否改用。', 'warn');
          render();
          focusConflict();
          return;
        }

        listening = null;
        pending = {
          type: 'swap',
          action: action,
          slot: slot,
          code: code,
          owner: owner,
          ownerSlot: ownerSlot,
          message: '「' + codeText + '」已是「' + ownerName + '」的按键，与本项原键「' +
            keyLabel(current) + '」交换吗？'
        };
        setStatus('该键已被占用，请确认交换或取消。', 'warn');
        render();
        focusConflict();
      }

      function onCaptureKeyUp(ev) {
        if (closed || !listening) return;
        intercept(ev);
      }

      function onPanelClick(ev) {
        if (closed) return;
        const rawTarget = ev.target;
        const button = rawTarget && typeof rawTarget.closest === 'function' ? rawTarget.closest('button') : null;
        if (!button || !root.contains(button)) {
          if (listening) exitListening('已退出录入，键位未更改。');
          return;
        }

        const control = button.getAttribute('data-keys');
        const clearAction = button.getAttribute('data-clear');
        const bindAction = button.getAttribute('data-bind');

        if (control === 'swap') {
          ev.preventDefault();
          confirmPending();
          return;
        }
        if (control === 'conflict-cancel') {
          ev.preventDefault();
          cancelPending('已取消，键位保持不变。');
          return;
        }
        if (control === 'reset') {
          ev.preventDefault();
          doReset();
          return;
        }
        if (control === 'cancel') {
          ev.preventDefault();
          requestClose();
          return;
        }
        if (control === 'save') {
          ev.preventDefault();
          doSave();
          return;
        }
        if (clearAction) {
          if (button.disabled) return;
          ev.preventDefault();
          doClear(clearAction);
          return;
        }
        if (bindAction) {
          if (button.disabled) {
            setStatus('Esc 固定用于取消蓄力，不可更改。', 'warn');
            return;
          }
          ev.preventDefault();
          const slot = button.getAttribute('data-slot') === '1' ? 1 : 0;
          startListening(bindAction, slot);
        }
      }

      function cleanup() {
        if (closed) return;
        closed = true;
        if (win) {
          try { win.removeEventListener('keydown', onCaptureKeyDown, true); } catch (err) { /* 忽略 */ }
          try { win.removeEventListener('keyup', onCaptureKeyUp, true); } catch (err) { /* 忽略 */ }
        }
        try { root.removeEventListener('click', onPanelClick); } catch (err) { /* 忽略 */ }
        listening = null;
        pending = null;
      }

      render();
      if (win) {
        win.addEventListener('keydown', onCaptureKeyDown, true);
        win.addEventListener('keyup', onCaptureKeyUp, true);
      }
      root.addEventListener('click', onPanelClick);

      return cleanup;
    }, 1100);
  }

  function syncExistingProfile() {
    const ctrl = W.App || W.app;
    if (!ctrl || !ctrl.profile || typeof ctrl.profile !== 'object') return;
    try { ctrl.profile.keys = normalize(ctrl.profile.keys); } catch (err) { /* 忽略 */ }
  }

  W.Keys = {
    normalize: normalize,
    match: match,
    label: label,
    open: open
  };

  syncExistingProfile();
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    if (typeof document !== 'undefined' && document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', syncExistingProfile, { once: true });
    } else {
      syncExistingProfile();
    }
    window.addEventListener('load', syncExistingProfile, { once: true });
  }
})();
