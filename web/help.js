(function () {
  'use strict';

  const W = globalThis.WG ||= {};
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const CODEX_PAGE_SIZE = 6;
  const CODEX_OVERRIDES = {
    items: {
      voucher: {
        name: '补给券',
        tag: '整备消耗',
        desc: '在整备中使用一张：仅本轮整备金币上限与余额各 +3，不延续到下一轮；可留到以后再用。'
      }
    },
    relics: {
      purse: {
        name: '聚宝袋',
        tag: '本局经济',
        desc: '本局整备金币上限 +2，获得即刻生效。'
      }
    }
  };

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
    Escape: { main: 'Esc', all: 'Esc' },
    roll: { main: 'D', all: 'D' }
  };

  const PAD_DESC = {
    ArrowUp: '调高角度',
    ArrowDown: '调低角度',
    ArrowLeft: '向左走位',
    ArrowRight: '向右走位',
    KeyQ: '翻向',
    KeyE: '切换普通弹与职业弹，耗 12 体力',
    Digit1: '激活或取消第一个技能',
    Digit2: '激活或取消第二个技能',
    Digit3: '激活或取消第三个技能',
    Space: '按住蓄力，松手发射',
    Escape: '取消蓄力、发射或技能选择'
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

  function pressPhrase(action, all) {
    const text = keyLabel(action, all);
    return /^[\x21-\x7e]/.test(text) ? '按 ' + text + ' ' : '按' + text;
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

  function fitKeyCap(action) {
    const full = keyLabel(action, true);
    if (visualUnits(full) <= 7.4) return full;
    const main = keyLabel(action, false);
    if (visualUnits(main) <= 6.2) return main;
    return compactKeyLabel(action);
  }

  const TABS = [
    { id: 'battle', label: '开炮' },
    { id: 'jobs', label: '职业' },
    { id: 'prep', label: '整备' },
    { id: 'route', label: '航线' }
  ];

  const RULE_DEFS = [
    { key: 'high', fallback: '血量最高', desc: '当前血量最高' },
    { key: 'low', fallback: '血量最低', desc: '当前血量最低' },
    { key: 'weak', fallback: '攻击最低', desc: '攻击最低' },
    { key: 'strong', fallback: '攻击最高', desc: '攻击最高' },
    { key: 'ratio', fallback: '血比最低', desc: '剩余血量占比最低' },
    { key: 'near', fallback: '距离最近', desc: '距离最近' },
    { key: 'summit', fallback: '站位最高', desc: '站得最高的队员' },
    { key: 'valley', fallback: '站位最低', desc: '站得最低的队员' }
  ];

  const FALLBACK_JOBS = {
    gun: {
      name: '风铳手',
      ammo: '分裂弹',
      desc: '输出分裂弹，专长直击爆发。',
      color: '#e56b4a'
    },
    guard: {
      name: '重装卫',
      ammo: '重装护卫弹',
      desc: '输出重装护卫弹，可为友方代挡伤害，基础减伤12%。',
      color: '#4d8fd6'
    },
    medic: {
      name: '疗愈师',
      ammo: '辅助治疗弹',
      desc: '发射治疗弹，可治疗队友或打脚边自疗，治疗倍率1.25。',
      color: '#3fb984'
    }
  };

  function getD() {
    return (W.D && typeof W.D === 'object') ? W.D : {};
  }

  function normalizePage(page) {
    const v = String(page == null ? '' : page).trim().toLowerCase();
    if (!v || v === 'battle' || v === 'fire' || v === 'combat' || v === 'shoot' || v === 'tutorial' || v === 'first' || v === 'start' || v === '开炮' || v === '第一战') return 'battle';
    if (v === 'job' || v === 'jobs' || v === 'class' || v === 'classes' || v === '职业') return 'jobs';
    if (v === 'prep' || v === 'camp' || v === 'shop' || v === 'market' || v === 'equip' || v === '整备' || v === '商店') return 'prep';
    if (v === 'route' || v === 'map' || v === 'path' || v === 'route-map' || v === '航线' || v === '路线') return 'route';
    return 'battle';
  }

  function nowMs() {
    if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') return performance.now();
    return Date.now();
  }

  function numOr(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function safeColor(value, fallback) {
    return (typeof value === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(value)) ? value : fallback;
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = String(text);
    return node;
  }

  function svgEl(tag, attrs) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        node.setAttribute(k, attrs[k]);
      });
    }
    return node;
  }

  function setSvgHidden(node, hidden) {
    if (!node) return;
    if (hidden) node.setAttribute('hidden', '');
    else node.removeAttribute('hidden');
  }

  function tap(a) {
    try {
      if (a && typeof a.audio === 'function') a.audio('tap');
    } catch (err) {}
  }

  function ruleLabel(key, fallback) {
    try {
      if (W.UI && typeof W.UI.rule === 'function') {
        const t = W.UI.rule(key);
        if (typeof t === 'string' && t.trim()) return t.trim();
      }
    } catch (err) {}
    return fallback;
  }

  function jobGlyph(job) {
    if (job === 'gun') {
      return '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 28V15M16 15L7 6M16 15l9-9" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="16" cy="15" r="4.5" fill="currentColor"/><path d="M8 28h16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
    }
    if (job === 'guard') {
      return '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4l10 4v8c0 6-4.2 10-10 12C10.2 26 6 22 6 16V8z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M11 16l4 4 6-7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    return '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 5c7 4 10 8 10 13a10 10 0 0 1-20 0c0-5 3-9 10-13z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M16 12v10M11 17h10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
  }

  const { buildBattlePanel } = W.HelpParts.demo({
    PAD_DESC, RULE_DEFS, compactKeyLabel, el, fitKeyCap,
    keyLabel, keyPhrase, matchKey, nowMs, numOr,
    physicalKeyId, pressPhrase, ruleLabel, setSvgHidden,
    svgEl
  });
  const { buildJobsPanel, buildPrepPanel, buildRoutePanel } = W.HelpParts.panels({
    CODEX_OVERRIDES, CODEX_PAGE_SIZE, FALLBACK_JOBS, el,
    jobGlyph, numOr, safeColor, tap
  });

  function applyKeyNodes(container) {
    if (!container || typeof container.querySelectorAll !== 'function') return;
    const nodes = container.querySelectorAll('[data-wgh-key]');
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const action = node.getAttribute('data-wgh-key');
      if (!action) continue;
      const all = node.getAttribute('data-wgh-key-all') === 'true';
      node.textContent = keyLabel(action, all);
    }
  }

  function bindBook(root, body, a, initial) {
    const D = getD();
    const tabOrder = TABS.map(function (t) { return t.id; });
    const tabBtns = {};
    let activeTab = null;
    let dead = false;

    const nav = el('nav', 'wgh-nav');
    nav.setAttribute('aria-label', '炮术手册分类');
    const panelsWrap = el('div', 'wgh-panels');

    const battleCtrl = buildBattlePanel(D, body);
    const panels = {
      battle: battleCtrl.panel,
      jobs: buildJobsPanel(D),
      prep: buildPrepPanel(),
      route: buildRoutePanel()
    };

    function onTabKey(e) {
      const k = e.key;
      if (k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'Home' && k !== 'End') return;
      const cur = e.currentTarget.getAttribute('data-wgh-tab');
      const idx = tabOrder.indexOf(cur);
      let ni = idx;
      if (k === 'ArrowLeft') ni = (idx + tabOrder.length - 1) % tabOrder.length;
      else if (k === 'ArrowRight') ni = (idx + 1) % tabOrder.length;
      else if (k === 'Home') ni = 0;
      else if (k === 'End') ni = tabOrder.length - 1;
      e.preventDefault();
      e.stopPropagation();
      if (ni !== idx) {
        tap(a);
        setTab(tabOrder[ni], { focusTab: true, focusStage: false });
      }
    }

    function setTab(id, opts) {
      if (!panels[id]) return;
      opts = opts || {};
      if (activeTab === 'battle' && id !== 'battle') battleCtrl.deactivate();
      activeTab = id;
      TABS.forEach(function (t) {
        const on = t.id === id;
        const b = tabBtns[t.id];
        b.setAttribute('aria-selected', on ? 'true' : 'false');
        b.classList.toggle('is-on', on);
        b.tabIndex = on ? 0 : -1;
        panels[t.id].hidden = !on;
      });
      if (id === 'battle') battleCtrl.activate(!!opts.focusStage);
      if (opts.focusTab && tabBtns[id]) {
        try { tabBtns[id].focus({ preventScroll: true }); } catch (err) { tabBtns[id].focus(); }
      }
    }

    TABS.forEach(function (t) {
      const b = el('button', 'wgh-tab', t.label);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', 'false');
      b.setAttribute('data-wgh-tab', t.id);
      b.tabIndex = -1;
      b.addEventListener('click', function () {
        if (activeTab === t.id) return;
        tap(a);
        setTab(t.id, { focusTab: false, focusStage: true });
      });
      b.addEventListener('keydown', onTabKey);
      nav.appendChild(b);
      tabBtns[t.id] = b;
    });

    TABS.forEach(function (t) {
      const p = panels[t.id];
      p.setAttribute('role', 'tabpanel');
      p.setAttribute('aria-label', t.label);
      p.hidden = true;
      panelsWrap.appendChild(p);
    });
    applyKeyNodes(panelsWrap);

    root.appendChild(nav);
    root.appendChild(panelsWrap);

    setTab(initial, { focusTab: false, focusStage: initial === 'battle' });

    let raf = 0;
    let lastTs = 0;
    let wasConnected = !!(body && body.isConnected);

    function onBookKeysChanged() {
      if (dead) return;
      applyKeyNodes(panelsWrap);
      battleCtrl.onKeysChanged();
    }

    function cleanup() {
      if (dead) return;
      dead = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      window.removeEventListener('wg-keys-changed', onBookKeysChanged);
      battleCtrl.destroy();
    }

    function frame(now) {
      if (dead) return;
      if (!body.isConnected) {
        if (wasConnected) {
          cleanup();
          return;
        }
      } else {
        wasConnected = true;
      }
      const dt = lastTs ? Math.min(0.05, Math.max(0, (now - lastTs) / 1000)) : 0;
      lastTs = now;
      if (activeTab === 'battle') battleCtrl.update(now, dt);
      raf = requestAnimationFrame(frame);
    }
    window.addEventListener('wg-keys-changed', onBookKeysChanged);
    raf = requestAnimationFrame(frame);

    return cleanup;
  }

  // 公开接口：打开炮术手册；page 可为开炮、职业、整备、航线或对应英文短名。
  function open(a, page) {
    if (!a || typeof a.modal !== 'function') return;
    const initial = normalizePage(page);
    const html = '<div class="wgh-book" data-wgh-book></div>';
    a.modal('炮术手册', html, function (body) {
      const root = body && body.querySelector ? body.querySelector('[data-wgh-book]') : null;
      if (!root) return;
      return bindBook(root, body, a, initial);
    }, 990);
  }

  const H = W.Help ||= {};
  H.open = open;
})();
