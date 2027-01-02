/* 旅团图鉴 · 独立图鉴屏：我方立绘与战败、敌方角色与立绘 */
(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const ALL_MODES = ['normal', 'd75', 'damage', 'd25', 'ko', 'pixel', 'cutin'];
  const MODE_LABEL = { normal: '完好', d75: '轻损 75%', damage: '战损 50%', d25: '重损 25%', ko: '倒地', pixel: '像素', cutin: '奥义' };
  const MODE_NOTE = {
    normal: '完整立绘',
    d75: '生命 75% 以下',
    damage: '生命 50% 以下 · 战损',
    d25: '生命 25% 以下',
    ko: '生命归零 · 倒地留影',
    cutin: '奥义特写',
    pixel: '像素形态'
  };
  const GROUP_LABEL = { team: '我方角色', enemy: '敌方角色' };
  const KIND_LABEL = { team: '内置队员', custom: '邻舍队员', enemy: '内置敌人', foe: '自建敌人' };

  function esc(value) {
    const text = value === null || value === undefined ? '' : String(value);
    try {
      if (W.UI && typeof W.UI.esc === 'function') return String(W.UI.esc(text));
    } catch (err) { /* fall through to local escaping */ }
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function icon(key, size) {
    try {
      if (W.UI && typeof W.UI.icon === 'function') return W.UI.icon(key, size);
    } catch (err) { /* ignore */ }
    return '';
  }

  function clampLook(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(11, Math.round(n)));
  }

  function play(a, key) {
    try { if (a && typeof a.audio === 'function') a.audio(key); } catch (err) { /* ignore */ }
  }

  function buildData(a) {
    const D = W.D || {};
    const cast = Array.isArray(D.cast) ? D.cast : [];
    const team = [];
    const enemy = [];
    const seen = Object.create(null);
    for (let i = 0; i < 12 && i < cast.length; i++) {
      const c = cast[i];
      if (!c || typeof c.name !== 'string' || !c.name.trim()) continue;
      const name = c.name.trim();
      if (seen[name]) continue;
      seen[name] = true;
      const look = Number.isFinite(Number(c.look)) ? clampLook(c.look) : clampLook(i);
      const entry = { name: name, look: look, kind: i < 6 ? 'team' : 'enemy', boss: false };
      if (i < 6) team.push(entry);
      else enemy.push(entry);
    }
    const profile = a && a.profile ? a.profile : {};
    const custom = Array.isArray(profile.custom) ? profile.custom : [];
    for (let j = 0; j < custom.length; j++) {
      const item = custom[j];
      if (!item || typeof item.name !== 'string') continue;
      const name = item.name.trim();
      if (!name || seen[name]) continue;
      seen[name] = true;
      const foe = item.foe === true;
      const entry = { name: name, look: clampLook(item.look), kind: foe ? 'foe' : 'custom', boss: foe && item.boss === true };
      if (foe) enemy.push(entry);
      else team.push(entry);
    }
    return { team: team, enemy: enemy };
  }

  // 只显示该角色真正有独立图片的形态（避免同一张图在多个档位重复）。
  function modesFor(a, ch) {
    if (!ch) return ['normal'];
    if (!a || typeof a.portraitCandidates !== 'function') return ALL_MODES.slice();
    const out = [];
    const seen = Object.create(null);
    for (let i = 0; i < ALL_MODES.length; i++) {
      const mode = ALL_MODES[i];
      let info = null;
      try {
        info = a.portraitCandidates({ name: ch.name, look: ch.look }, mode);
      } catch (err) {
        info = null;
      }
      const list = info && Array.isArray(info.list) ? info.list : [];
      if (!list.length) {
        if (mode === 'normal') out.push(mode);
        continue;
      }
      const sig = String(list[0]);
      if (seen[sig]) continue;
      seen[sig] = true;
      out.push(mode);
    }
    if (out.indexOf('normal') < 0) out.unshift('normal');
    return out;
  }

  function portraitOf(a, ch, mode, cls) {
    try {
      if (typeof a.portraitHtml === 'function') return a.portraitHtml({ name: ch.name, look: ch.look }, mode, cls);
    } catch (err) { /* ignore */ }
    return '';
  }

  function mount(root, a) {
    if (!root || !a) return function () {};

    const data = buildData(a);
    const state = { alive: true, group: 'team', sel: { team: '', enemy: '' }, mode: 'normal' };

    root.innerHTML = '';
    const app = document.createElement('div');
    app.className = 'cx-app';
    app.style.backgroundImage = 'linear-gradient(90deg, rgba(8,27,44,.88) 0%, rgba(8,27,44,.62) 46%, rgba(8,27,44,.86) 100%), url("art/market.webp")';
    app.innerHTML = ''
      + '<header class="cx-head">'
      +   '<button type="button" class="btn slim cx-back" data-cx="home">' + icon('left', 20) + '<span>返回主页</span></button>'
      +   '<div class="cx-brand"><h1 class="cx-title">旅团图鉴</h1><p class="cx-subtitle">我方立绘与战败 · 敌方角色与立绘</p></div>'
      +   '<div class="cx-head-spacer"></div>'
      +   '<div class="cx-tabs" role="tablist" aria-label="图鉴分类" data-region="tabs"></div>'
      + '</header>'
      + '<main class="cx-main">'
      +   '<aside class="cx-list" data-region="list" aria-label="角色列表"></aside>'
      +   '<section class="cx-stage-wrap" data-region="stage" aria-label="立绘欣赏" aria-live="polite"></section>'
      + '</main>';
    root.appendChild(app);

    const reg = {
      tabs: app.querySelector('[data-region="tabs"]'),
      list: app.querySelector('[data-region="list"]'),
      stage: app.querySelector('[data-region="stage"]')
    };

    function groupList() {
      return data[state.group] || [];
    }

    function currentChar() {
      const list = groupList();
      if (!list.length) return null;
      const name = state.sel[state.group];
      for (let i = 0; i < list.length; i++) {
        if (list[i].name === name) return list[i];
      }
      return list[0];
    }

    function ensureSel() {
      const list = groupList();
      if (!list.length) return;
      const name = state.sel[state.group];
      for (let i = 0; i < list.length; i++) {
        if (list[i].name === name) return;
      }
      state.sel[state.group] = list[0].name;
    }

    function renderTabs() {
      let html = '';
      const groups = ['team', 'enemy'];
      for (let i = 0; i < groups.length; i++) {
        const g = groups[i];
        const on = state.group === g;
        const count = (data[g] || []).length;
        html += '<button type="button" class="cx-tab' + (on ? ' is-on' : '') + '" role="tab" aria-selected="' + (on ? 'true' : 'false')
          + '" data-cx="group" data-group="' + g + '"><span>' + esc(GROUP_LABEL[g]) + '</span><b>' + count + '</b></button>';
      }
      reg.tabs.innerHTML = html;
    }

    function renderList() {
      const list = groupList();
      ensureSel();
      const cur = currentChar();
      if (!list.length) {
        reg.list.innerHTML = '<p class="cx-empty">暂无角色</p>';
        return;
      }
      let html = '';
      for (let i = 0; i < list.length; i++) {
        const ch = list[i];
        const on = !!(cur && ch.name === cur.name);
        html += '<button type="button" class="cx-char' + (on ? ' is-sel' : '') + (ch.kind === 'foe' ? ' is-foe' : '')
          + '" data-cx="char" data-idx="' + i + '" aria-pressed="' + (on ? 'true' : 'false') + '" title="' + esc(ch.name) + '">'
          + '<span class="cx-face">' + portraitOf(a, ch, 'face', 'cx-face-img') + '</span>'
          + '<span class="cx-char-info"><span class="cx-char-name">' + esc(ch.name) + '</span>'
          + '<span class="cx-char-sub">' + esc(KIND_LABEL[ch.kind] || '角色') + (ch.boss ? ' · 首领' : '') + '</span></span>'
          + (on ? '<span class="cx-selcheck">' + icon('check', 18) + '</span>' : '')
          + '</button>';
      }
      reg.list.innerHTML = html;
      try {
        const selEl = reg.list.querySelector('.cx-char.is-sel');
        if (selEl && typeof selEl.scrollIntoView === 'function') selEl.scrollIntoView({ block: 'nearest' });
      } catch (err) { /* ignore */ }
    }

    function renderStage() {
      const list = groupList();
      const ch = currentChar();
      if (!ch) {
        reg.stage.innerHTML = '<div class="cx-empty-frame">暂无角色</div>';
        return;
      }
      ensureSel();
      const idx = list.indexOf(ch);
      const modes = modesFor(a, ch);
      let mode = state.mode;
      if (modes.indexOf(mode) < 0) mode = 'normal';
      state.mode = mode;
      let html = '<div class="cx-stage">';
      html += '<div class="cx-stage-head">'
        + '<div class="cx-who"><h2 class="cx-name">' + esc(ch.name) + '</h2>'
        + '<p class="cx-tags"><span class="cx-tag">' + esc(KIND_LABEL[ch.kind] || '角色') + '</span>'
        + (ch.boss ? '<span class="cx-tag is-boss">首领</span>' : '')
        + '<span class="cx-tag is-mode">' + esc(MODE_NOTE[mode] || '') + '</span></p></div>'
        + '<div class="cx-nav">'
        + '<button type="button" class="btn slim cx-navbtn" data-cx="prev" aria-label="上一位角色">' + icon('left', 18) + '<span>上一位</span></button>'
        + '<span class="cx-page">' + (idx + 1) + ' / ' + list.length + '</span>'
        + '<button type="button" class="btn slim cx-navbtn" data-cx="next" aria-label="下一位角色"><span>下一位</span><span class="cx-flip" aria-hidden="true">' + icon('left', 18) + '</span></button>'
        + '</div></div>';
      html += '<div class="cx-frame' + (mode === 'pixel' ? ' is-pixel' : '') + '">' + portraitOf(a, ch, mode, 'cx-stage-img') + '</div>';
      html += '<div class="cx-modes" role="tablist" aria-label="立绘形态">';
      for (let i = 0; i < modes.length; i++) {
        const m = modes[i];
        const on = m === mode;
        html += '<button type="button" class="cx-mode' + (on ? ' is-on' : '') + '" role="tab" aria-selected="' + (on ? 'true' : 'false')
          + '" data-cx="mode" data-mode="' + m + '">' + esc(MODE_LABEL[m] || m) + '</button>';
      }
      html += '</div></div>';
      reg.stage.innerHTML = html;
    }

    function renderAll() {
      if (!state.alive) return;
      ensureSel();
      renderTabs();
      renderList();
      renderStage();
    }

    function cycle(dir) {
      const list = groupList();
      if (!list.length) return;
      const cur = currentChar();
      let idx = 0;
      if (cur) {
        for (let i = 0; i < list.length; i++) {
          if (list[i].name === cur.name) { idx = i; break; }
        }
      }
      const next = ((idx + dir) % list.length + list.length) % list.length;
      state.sel[state.group] = list[next].name;
      state.mode = 'normal';
      play(a, 'tap');
      renderAll();
    }

    function onClick(ev) {
      if (!state.alive) return;
      const target = ev && ev.target && typeof ev.target.closest === 'function' ? ev.target.closest('[data-cx]') : null;
      if (!target || !app.contains(target)) return;
      const action = target.getAttribute('data-cx');
      if (action === 'home') {
        play(a, 'tap');
        try { if (typeof a.go === 'function') a.go('home'); } catch (err) { /* ignore */ }
      } else if (action === 'group') {
        const g = target.getAttribute('data-group');
        if (g !== 'team' && g !== 'enemy') return;
        if (state.group === g) return;
        state.group = g;
        state.mode = 'normal';
        play(a, 'switch');
        renderAll();
      } else if (action === 'char') {
        const idx = Number(target.getAttribute('data-idx'));
        const list = groupList();
        if (!list[idx]) return;
        state.sel[state.group] = list[idx].name;
        state.mode = 'normal';
        play(a, 'switch');
        renderAll();
      } else if (action === 'mode') {
        const m = target.getAttribute('data-mode');
        if (ALL_MODES.indexOf(m) < 0) return;
        state.mode = m;
        play(a, 'tap');
        renderStage();
      } else if (action === 'prev' || action === 'next') {
        cycle(action === 'next' ? 1 : -1);
      }
    }

    app.addEventListener('click', onClick);
    renderAll();

    return function cleanup() {
      if (!state.alive) return;
      state.alive = false;
      try { app.removeEventListener('click', onClick); } catch (err) { /* ignore */ }
      try { if (app.parentNode) app.parentNode.removeChild(app); } catch (err) { /* ignore */ }
    };
  }

  W.Codex = { mount: mount };
})();
