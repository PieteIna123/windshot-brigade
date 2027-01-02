(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const MAX_NAME_LEN = 12;
  const MAX_BRIEF_LEN = 2000;
  const MANAGE_PAGE_SIZE = 4;
  const PICK_PAGE_SIZE = 6;
  const LOOK_COUNT = 6;
  const PAINT_MODES = ['turbo', 'base', 'host'];
  const DEFAULT_PAINT_MODE = 'turbo';
  const DEFAULT_PAINT_PORT = 8188;
  const PAINT_PORT_MIN = 1024;
  const PAINT_PORT_MAX = 65535;

  const ALL_MODES = ['normal', 'd75', 'damage', 'd25', 'ko', 'pixel', 'cutin'];
  const WEAR_FILL_MODES = ['d75', 'damage', 'd25', 'ko'];
  const MODE_SHORT = { normal: '完好', d75: '75%', damage: '50%', d25: '25%', ko: '0%', pixel: '像素', cutin: '奥义' };
  const MODE_LABEL = { normal: '完好', d75: '轻损', damage: '战损', d25: '重损', ko: '倒地', pixel: '像素小人', cutin: '奥义特写' };
  const MODE_CARD_NOTE = { normal: '完整常服立绘', d75: '轻损立绘', damage: '受损立绘', d25: '重损立绘', ko: '倒地立绘', pixel: '战场像素形态', cutin: '战斗演出专用' };
  const GROUP_LABEL = { team: '内置队员', enemy: '内置敌人', custom: '邻舍队员' };
  const GROUP_TITLE = { team: '内置队员', enemy: '内置敌人', custom: '邻舍队员' };

  function esc(value) {
    const text = value === null || value === undefined ? '' : String(value);
    try {
      if (W.UI && typeof W.UI.esc === 'function') return String(W.UI.esc(text));
    } catch (e) { /* fall through to local escaping */ }
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function icon(key, size) {
    try {
      if (W.UI && typeof W.UI.icon === 'function') return String(W.UI.icon(key, size || 20) || '');
    } catch (e) { /* ignore broken icon */ }
    return '';
  }

  function clampLook(look) {
    const n = Number(look);
    if (!Number.isFinite(n)) return 0;
    return Math.min(LOOK_COUNT - 1, Math.max(0, Math.floor(n)));
  }

  function clampFoeLook(look) {
    const n = Number(look);
    if (!Number.isFinite(n)) return 6;
    return Math.min(11, Math.max(0, Math.floor(n)));
  }

  function clampBrief(value) {
    if (typeof value !== 'string') return '';
    return value.trim().slice(0, MAX_BRIEF_LEN);
  }

  function nameKey(name) {
    return String(name === null || name === undefined ? '' : name).trim().toLowerCase();
  }

  function cloneJson(value) {
    try {
      return JSON.parse(JSON.stringify(value));
    } catch (e) {
      return Array.isArray(value) ? value.slice() : value;
    }
  }

  function errorText(err, fallback) {
    let message = '';
    if (err && typeof err.message === 'string') message = err.message;
    else if (typeof err === 'string') message = err;
    message = message.replace(/\s+/g, ' ').trim();
    if (Array.from(message).length > 160) message = Array.from(message).slice(0, 160).join('') + '…';
    return message || fallback || '';
  }

  function rawErrorMessage(err, fallback) {
    if (err && typeof err.message === 'string' && err.message.trim()) return err.message.trim();
    if (typeof err === 'string' && err.trim()) return err.trim();
    return fallback || '';
  }

  function normalizePaintMode(value) {
    return PAINT_MODES.indexOf(value) >= 0 ? value : DEFAULT_PAINT_MODE;
  }

  function parsePaintPort(value) {
    let n = NaN;
    if (typeof value === 'number') {
      n = value;
    } else if (typeof value === 'string') {
      const text = value.trim();
      if (!/^\d+$/.test(text)) return { ok: false, value: 0 };
      n = Number(text);
    } else {
      return { ok: false, value: 0 };
    }
    if (!Number.isSafeInteger(n) || n < PAINT_PORT_MIN || n > PAINT_PORT_MAX) return { ok: false, value: 0 };
    return { ok: true, value: n };
  }

  function safeHostUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const host = W.Host;
      if (!host || typeof host.url !== 'function') return '';
      const result = host.url(value);
      return typeof result === 'string' ? result : '';
    } catch (e) {
      return '';
    }
  }

  function isWearMode(mode) {
    return mode === 'd75' || mode === 'damage' || mode === 'd25' || mode === 'ko';
  }

  function lockHint(mode) {
    if (mode === 'd75') return '血量降至75%以下解锁';
    if (mode === 'damage') return '血量降至50%以下解锁';
    if (mode === 'd25') return '血量降至25%以下解锁';
    if (mode === 'ko') return '血量降至0%（倒地）时解锁';
    return '达到对应血量档位后解锁';
  }

  function normalizeReceipt(raw, fallbackSeed) {
    const fb = Number.isInteger(fallbackSeed) && fallbackSeed > 0 && fallbackSeed <= 2147483647 ? fallbackSeed : 0;
    const out = {
      url: '',
      seed: fb,
      seedText: fb > 0 ? String(fb) : '',
      seedStatus: 'verified',
      loaded: [],
      loadedStatus: 'empty',
      requested: null
    };
    function cleanLoaded(list) {
      const items = [];
      if (!Array.isArray(list)) return items;
      list.forEach(function (item) {
        if (!item || typeof item.path !== 'string') return;
        const weight = Number(item.weight);
        items.push({ path: item.path, weight: Number.isFinite(weight) ? weight : 0 });
      });
      return items;
    }
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      out.url = typeof raw.url === 'string' ? raw.url : '';
      const seedStatus = raw.seedStatus === 'verified' || raw.seedStatus === 'requested' || raw.seedStatus === 'unverified' ? raw.seedStatus : '';
      if (seedStatus) {
        out.seedStatus = seedStatus;
        if (seedStatus === 'verified') {
          const seedNum = Number(raw.seed);
          out.seed = Number.isInteger(seedNum) && seedNum > 0 && seedNum <= 2147483647 ? seedNum : 0;
          out.seedText = typeof raw.seedText === 'string' && /^\d{1,24}$/.test(raw.seedText)
            ? raw.seedText
            : (out.seed > 0 ? String(out.seed) : '');
        } else if (seedStatus === 'requested') {
          out.seed = 0;
          out.seedText = typeof raw.seedText === 'string' && /^\d{1,24}$/.test(raw.seedText) ? raw.seedText : '';
        } else {
          out.seed = 0;
          out.seedText = '';
        }
      } else {
        const seedNum = Number(raw.seed);
        if (Number.isInteger(seedNum) && seedNum > 0 && seedNum <= 2147483647) {
          out.seed = seedNum;
          out.seedText = String(seedNum);
        }
      }
      const loadedStatus = raw.loadedStatus === 'verified' || raw.loadedStatus === 'empty' || raw.loadedStatus === 'unverified' ? raw.loadedStatus : '';
      if (loadedStatus) {
        out.loadedStatus = loadedStatus;
        out.loaded = loadedStatus === 'verified' ? cleanLoaded(raw.loaded) : [];
      } else {
        out.loaded = cleanLoaded(raw.loaded);
        out.loadedStatus = out.loaded.length ? 'verified' : 'empty';
      }
      if (raw.requested && typeof raw.requested === 'object' && !Array.isArray(raw.requested)) {
        const reqSeed = Number(raw.requested.seed);
        out.requested = {
          seed: Number.isInteger(reqSeed) && reqSeed >= 0 && reqSeed <= 2147483647 ? reqSeed : 0,
          loras: cleanLoaded(raw.requested.loras)
        };
      }
      return out;
    }
    if (typeof raw === 'string') out.url = raw;
    return out;
  }

  function drawLookOnCanvas(canvas, look) {
    if (!canvas || typeof canvas.getContext !== 'function') return;
    let ctx = null;
    try { ctx = canvas.getContext('2d'); } catch (e) { return; }
    if (!ctx) return;
    try {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      if (W.Sprites && typeof W.Sprites.icon === 'function') {
        W.Sprites.icon(ctx, clampLook(look), Math.round(canvas.width / 2), canvas.height - 6, 2);
        return;
      }
    } catch (e) {
      try { ctx.clearRect(0, 0, canvas.width, canvas.height); } catch (clearErr) { return; }
    }
    const palettes = [
      ['#cc4438', '#153c59', '#ffbf39'],
      ['#037e85', '#fff7dd', '#cc4438'],
      ['#7a4b12', '#6fead4', '#153c59'],
      ['#5b3c8a', '#fff7dd', '#ffbf39'],
      ['#b3432f', '#f5e6bd', '#037e85'],
      ['#1c5f8a', '#ffd36b', '#cc4438']
    ];
    const pal = palettes[clampLook(look)] || palettes[0];
    try {
      ctx.fillStyle = 'rgba(20,46,69,.18)';
      ctx.fillRect(20, 92, 48, 6);
      ctx.fillStyle = pal[1];
      ctx.fillRect(28, 58, 32, 32);
      ctx.fillStyle = pal[0];
      ctx.fillRect(24, 28, 40, 34);
      ctx.fillRect(18, 36, 8, 16);
      ctx.fillRect(62, 36, 8, 16);
      ctx.fillStyle = '#ffe0bd';
      ctx.fillRect(32, 40, 24, 22);
      ctx.fillStyle = '#142e45';
      ctx.fillRect(37, 48, 4, 4);
      ctx.fillRect(47, 48, 4, 4);
      ctx.fillStyle = pal[2];
      ctx.fillRect(36, 66, 16, 8);
      ctx.fillStyle = '#142e45';
      ctx.fillRect(30, 90, 10, 8);
      ctx.fillRect(48, 90, 10, 8);
    } catch (e) { /* drawing is decorative */ }
  }

  function mount(root, a) {
    if (!root || !a) return function () {};

    const state = {
      alive: true,
      sel: '',
      mode: 'normal',
      genMode: 'normal',
      cat: 'team',
      tab: 'redraw',
      preview: null,
      error: '',
      errorTitle: '',
      importError: '',
      loadingPeople: false,
      generating: false,
      saving: false,
      navBusy: false,
      customPage: 1,
      reqToken: 0,
      peopleToken: 0,
      paintSaveSeq: 0,
      batchToken: 0,
      batch: null,
      curtainCancel: null
    };

    root.innerHTML = '';
    const app = document.createElement('div');
    app.className = 'st-app';
    app.style.backgroundImage = 'linear-gradient(90deg, rgba(8,27,44,.84) 0%, rgba(8,27,44,.55) 44%, rgba(8,27,44,.82) 100%), url("art/market.webp")';
    app.innerHTML = ''
      + '<header class="st-head">'
      +   '<button type="button" class="btn slim st-head-back" data-action="nav-home">' + icon('left', 20) + '<span>返回主页</span></button>'
      +   '<div class="st-brand"><h1 class="st-title">旅团画册</h1><p class="st-subtitle">海风集市 · 立绘收藏与邻舍画室</p></div>'
      +   '<div class="st-head-spacer"></div>'
      +   '<span class="st-hostchip" data-region="status"></span>'
      +   '<button type="button" class="btn slim sea st-head-import" data-action="goto-import">' + icon('plus', 20) + '<span>导入邻舍</span></button>'
      +   '<button type="button" class="btn slim hot st-head-go" data-action="nav-select">' + icon('flag', 20) + '<span>去选人</span></button>'
      + '</header>'
      + '<main class="st-main">'
      +   '<section class="st-panel st-gallery" data-region="gallery" aria-label="角色大图"></section>'
      +   '<section class="st-panel st-roster" data-region="roster" aria-label="角色名册"></section>'
      +   '<section class="st-panel st-desk" data-region="desk" aria-label="画室操作">'
      +     '<div class="st-dtabs" data-region="dtabs" role="tablist" aria-label="画室功能"></div>'
      +     '<div class="st-dbody scroll" data-region="dbody"></div>'
      +     '<div class="st-gen-row" data-region="genrow" hidden></div>'
      +   '</section>'
      + '</main>';
    root.appendChild(app);

    const reg = {
      status: app.querySelector('[data-region="status"]'),
      gallery: app.querySelector('[data-region="gallery"]'),
      roster: app.querySelector('[data-region="roster"]'),
      desk: app.querySelector('[data-region="desk"]'),
      dtabs: app.querySelector('[data-region="dtabs"]'),
      dbody: app.querySelector('[data-region="dbody"]'),
      genrow: app.querySelector('[data-region="genrow"]')
    };

    const atelierDesk = {
      get scrollTop() { return reg.dbody.scrollTop; },
      set scrollTop(value) { reg.dbody.scrollTop = value; },
      addEventListener: function (type, fn, opts) { reg.dbody.addEventListener(type, fn, opts); },
      removeEventListener: function (type, fn, opts) { reg.dbody.removeEventListener(type, fn, opts); },
      querySelector: function (selector) { return reg.desk.querySelector(selector); },
      querySelectorAll: function (selector) { return reg.desk.querySelectorAll(selector); },
      contains: function (node) { return reg.desk.contains(node); }
    };

    // 先准备名册与画笔，供下方工坊初始化时直接使用。
    const desk = {
      a, reg, state, play, renderDesk, scrollDeskBottom, hardBusy, toast,
      trySave
    };
    const roster = W.StudioParts.roster(desk, {
      ALL_MODES, GROUP_LABEL, WEAR_FILL_MODES,
      clampFoeLook, clampLook, isWearMode, nameKey
    });
    const {
      ensureSelection, customChars, isLockedMode, allChars, listByGroup,
      isInTeam
    } = roster;
    const paint = W.StudioParts.paint(desk, {
      DEFAULT_PAINT_PORT, PAINT_MODES, PAINT_PORT_MAX,
      PAINT_PORT_MIN, esc, normalizePaintMode,
      parsePaintPort
    });
    const {
      paintView, handlePaintPortInput, handlePaintMode,
      handlePaintPortCommit, initPaintProfile
    } = paint;

    const atelier = W.Atelier.create({
      a: a,
      desk: atelierDesk,
      current: ensureSelection,
      rerender: renderDesk,
      busy: function () { return isBusy() || !!state.preview; },
      alive: function () { return state.alive; },
      initial: initialPrompt,
      paint: paintView,
      toast: toast
    });

    // 预览回调由用户操作触发，届时再读取面板和生成模块。
    const pixels = W.StudioParts.pixels({
      desk, roster,
      options: {
        handleApplyPreview: () => handleApplyPreview(),
        handleDiscardPreview: () => handleDiscardPreview(),
        renderGallery: () => renderGallery(), clampLook,
        rawErrorMessage
      }
    });
    const {
      mountDeskPixels, applyPixelReadyCue, autoOpenPixelCompare,
      closePixelCompare, handlePixelCompareOpen
    } = pixels;
    const edits = { atelier, cloneJson, errorText, esc, nameKey, renderAll };
    const images = { hostOnline, offlineError, safeHostUrl, normalizeReceipt };
    const panels = W.StudioParts.panels({
      desk, edits, images, roster, pixels, paint,
      options: {
        ALL_MODES, GROUP_TITLE, MANAGE_PAGE_SIZE,
        MODE_CARD_NOTE, MODE_LABEL, MODE_SHORT, clampBrief,
        errorBoxHtml, hostStatus, icon, lockHint
      }
    });
    const {
      importPageHtml, redrawHtml, genRowHtml, renderHeaderStatus,
      renderGallery, renderRoster
    } = panels;
    const {
      handleGenerate, handleApplyPreview, handleDiscardPreview,
      handleRestore
    } = W.StudioParts.generate({
      desk, edits, images, roster, pixels, paint, panels,
      options: { ALL_MODES, MODE_LABEL, opPending }
    });
    const {
      handleBatchWear, handleRerollWear, handleBatchStop,
      handleBatchAll
    } = W.StudioParts.batch({
      desk, edits, images, roster, paint, panels,
      options: { MODE_LABEL, WEAR_FILL_MODES }
    });
    const { handleCastRename } = W.StudioParts.rename({ desk, edits, roster, options: { MAX_NAME_LEN } });
    const {
      handleFoeNew, handleFoeEdit, handleFoeToggleBoss,
      handleFoeRemove
    } = W.StudioParts.foes({
      desk, edits, roster, pixels,
      options: { MAX_BRIEF_LEN, MAX_NAME_LEN, clampBrief }
    });
    const { handleImportOpen } = W.StudioParts.import({
      desk, edits, images, roster, panels,
      options: {
        LOOK_COUNT, MANAGE_PAGE_SIZE, MAX_NAME_LEN,
        PICK_PAGE_SIZE, clampLook, drawLookOnCanvas, icon,
        opPending
      }
    });

    function play(key) {
      try {
        if (typeof a.audio === 'function') a.audio(key);
      } catch (e) { /* sound must never block play */ }
    }

    function toast(text) {
      try {
        if (typeof a.toast === 'function') a.toast(text);
      } catch (e) { /* ignore toast errors */ }
    }

    function builtinPrompt(look) {
      const prompts = W.Prompts;
      if (!prompts) return '';
      let value;
      try { value = prompts[look]; } catch (e) { return ''; }
      return typeof value === 'string' ? value : '';
    }

    function initialPrompt(ch) {
      return ch && ch.kind === 'cast' ? builtinPrompt(ch.look) : '';
    }

    function hostOnline() {
      const host = W.Host;
      if (!host) return false;
      if (typeof host.online === 'function') {
        try { return !!host.online(); } catch (e) { return false; }
      }
      return typeof host.people === 'function' || typeof host.image === 'function';
    }

    function hostStatus() {
      const host = W.Host;
      if (!host || typeof host.status !== 'function') return '';
      try { return String(host.status() || '').trim(); } catch (e) { return ''; }
    }

    function offlineError(action) {
      const status = hostStatus();
      return '当前处于离线状态' + (status ? '（' + status + '）' : '') + '，无法' + action + '；本地画册仍可正常浏览。';
    }

    function baseBusy() {
      return !!(state.generating || state.saving || state.loadingPeople);
    }

    function isBusy() {
      return baseBusy();
    }

    function opPending() {
      try {
        if (atelier && typeof atelier.pending === 'function') return !!atelier.pending();
      } catch (e) { /* ignore atelier pending errors */ }
      return false;
    }

    function hardBusy() {
      return isBusy() || opPending();
    }

    function cancelCurtain() {
      const fn = state.curtainCancel;
      state.curtainCancel = null;
      if (typeof fn === 'function') {
        try { fn(); } catch (e) { /* ignore curtain cancel errors */ }
      }
    }

    async function trySave() {
      try {
        if (typeof a.save !== 'function') return { ok: false, msg: '存档接口不可用' };
        const result = await a.save();
        if (result === false) return { ok: false, msg: '' };
        return { ok: true, msg: '' };
      } catch (err) {
        return { ok: false, msg: errorText(err, '') };
      }
    }

    function errorBoxHtml(title, message) {
      return '<div class="st-error" role="alert">' + icon('close', 18)
        + '<div><strong>' + esc(title) + '</strong><p>' + esc(message) + '</p></div></div>';
    }

    function renderDesk() {
      if (!state.alive) return;
      const customCount = customChars().length;
      reg.dtabs.innerHTML = ''
        + '<button type="button" class="st-dtab' + (state.tab === 'redraw' ? ' is-on' : '') + '" role="tab" aria-selected="' + (state.tab === 'redraw' ? 'true' : 'false') + '" data-action="tab" data-tab="redraw">' + icon('wings', 20) + '<span>重绘工坊</span></button>'
        + '<button type="button" class="st-dtab' + (state.tab === 'import' ? ' is-on' : '') + '" role="tab" aria-selected="' + (state.tab === 'import' ? 'true' : 'false') + '" data-action="tab" data-tab="import">' + icon('plus', 20) + '<span>邻舍导入</span><span class="st-tab-count">' + customCount + '</span></button>';

      if (state.tab === 'import') {
        reg.dbody.innerHTML = importPageHtml();
        if (reg.genrow) {
          reg.genrow.innerHTML = '';
          reg.genrow.hidden = true;
        }
        return;
      }

      reg.dbody.innerHTML = redrawHtml();
      if (reg.genrow) {
        const ch = ensureSelection();
        const genMode = ALL_MODES.indexOf(state.genMode) >= 0 ? state.genMode : 'normal';
        reg.genrow.innerHTML = ch ? genRowHtml(ch, genMode) : '';
        reg.genrow.hidden = !ch;
      }
      if (state.preview && state.preview.url && state.preview.mode !== 'pixel' && !isLockedMode(state.preview.name, state.preview.mode)) {
        const img = reg.dbody.querySelector('[data-role="preview-img"]');
        if (img) img.src = state.preview.url;
      }
      if (atelier && typeof atelier.after === 'function') atelier.after();
      mountDeskPixels();
      applyPixelReadyCue(state.preview);
      const comparePreview = state.preview;
      if (comparePreview && comparePreview.mode === 'pixel' && comparePreview.pixelReady &&
        !comparePreview.mountFailed && !comparePreview.compareAutoOpened) {
        autoOpenPixelCompare(comparePreview);
      }
    }

    function renderAll(options) {
      if (!state.alive) return;
      ensureSelection();
      renderHeaderStatus();
      renderGallery();
      renderRoster(options || {});
      renderDesk();
    }

    function scrollDeskBottom() {
      reg.dbody.scrollTop = reg.dbody.scrollHeight;
    }

    function selectCharacter(ch) {
      if (!ch) return;
      state.sel = ch.name;
      state.mode = 'normal';
      state.genMode = 'normal';
      state.error = '';
      state.errorTitle = '';
      play('switch');
      renderAll({ scrollSel: true });
    }

    function handleLeave(screen) {
      if (state.navBusy) return;
      if (state.batch && state.batch.active) {
        toast('批量生成进行中：请先点「停止后续」，等当前张完成后再离开');
        return;
      }
      if (state.generating) {
        toast('正在生成，请稍候');
        return;
      }
      if (state.saving) {
        toast('正在保存，请稍候');
        return;
      }
      if (opPending()) {
        toast('外观填词或设置保存中，请稍候');
        return;
      }
      cancelCurtain();
      state.navBusy = true;
      play('tap');
      Promise.resolve()
        .then(function () {
          try {
            if (typeof a.save === 'function') return a.save();
          } catch (e) { /* navigation still follows controller rules */ }
          return null;
        })
        .catch(function () { return null; })
        .then(function () {
          if (!state.alive) return;
          state.navBusy = false;
          try { if (typeof a.go === 'function') a.go(screen); } catch (e) { /* controller handles navigation */ }
        });
    }

    function cycle(dir) {
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      const all = allChars();
      if (!all.length) return;
      let idx = 0;
      for (let i = 0; i < all.length; i += 1) {
        if (all[i].name === state.sel) { idx = i; break; }
      }
      idx = (idx + dir + all.length) % all.length;
      const ch = all[idx];
      state.sel = ch.name;
      state.cat = ch.group;
      state.mode = 'normal';
      state.genMode = 'normal';
      state.error = '';
      state.errorTitle = '';
      play('switch');
      renderAll({ scrollSel: true });
    }

    function handleMode(mode, source) {
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      if (ALL_MODES.indexOf(mode) < 0) return;
      const ch = ensureSelection();
      if (!ch) return;
      state.mode = mode;
      state.genMode = mode;
      state.error = '';
      state.errorTitle = '';
      play('switch');
      renderGallery();
      renderDesk();
    }

    function handleReplayKo() {
      if (!state.alive) return;
      const ch = ensureSelection();
      if (!ch) return;
      if (state.mode !== 'ko') {
        state.mode = 'ko';
        state.genMode = 'ko';
        renderGallery();
        renderDesk();
      }
      if (isLockedMode(ch.name, 'ko')) {
        toast(lockHint('ko'));
        return;
      }
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      const curtain = W.Curtain;
      if (!curtain || typeof curtain.show !== 'function') {
        toast('倒地演出组件不可用');
        return;
      }
      cancelCurtain();
      try {
        const cancel = curtain.show(a, [ch], function () {
          state.curtainCancel = null;
        }, { review: true });
        state.curtainCancel = typeof cancel === 'function' ? cancel : null;
      } catch (e) {
        state.curtainCancel = null;
        toast('无法播放倒地演出回看');
      }
    }

    async function handleUnlock(modeArg) {
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      const ch = ensureSelection();
      if (!ch) return;
      const mode = ALL_MODES.indexOf(modeArg) >= 0 ? modeArg : state.mode;
      if (!isWearMode(mode)) return;
      if (!isLockedMode(ch.name, mode)) {
        toast('「' + ch.name + '」的' + MODE_LABEL[mode] + '立绘已解锁');
        return;
      }
      const profile = a.profile;
      const prevWear = cloneJson(Array.isArray(profile.wear) ? profile.wear : []);
      const prevUnlocked = cloneJson(Array.isArray(profile.unlocked) ? profile.unlocked : []);
      const changed = W.Wear.record(profile, ch.name, mode);
      if (!changed) {
        renderGallery();
        return;
      }
      state.saving = true;
      state.error = '';
      state.errorTitle = '';
      play('tap');
      const saved = await trySave();
      state.saving = false;
      if (!state.alive) return;
      if (!saved.ok) {
        profile.wear = prevWear;
        profile.unlocked = prevUnlocked;
        state.error = (saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '立绘未解放，请检查存档连接后重试。';
        state.errorTitle = '解放失败';
        renderAll();
        toast('解放失败：存档未保存');
        return;
      }
      if (state.sel === ch.name) {
        state.mode = mode;
        state.genMode = mode;
      }
      play('merge');
      renderAll();
      toast('已解放「' + ch.name + '」的' + MODE_LABEL[mode] + '立绘');
    }

    function handleTab(tab) {
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      if (tab !== 'redraw' && tab !== 'import') return;
      if (state.tab === tab) return;
      state.tab = tab;
      state.error = '';
      state.errorTitle = '';
      state.importError = '';
      play('tap');
      renderDesk();
      reg.dbody.scrollTop = 0;
    }

    function handleCat(cat) {
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      if (cat !== 'team' && cat !== 'enemy' && cat !== 'custom') return;
      if (state.cat === cat) return;
      state.cat = cat;
      play('switch');
      renderRoster({ resetScroll: true });
    }

    function handleSelect(kind, idx) {
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      const list = listByGroup(kind);
      selectCharacter(list[idx] || null);
    }

    function onInput(ev) {
      if (!state.alive) return;
      const target = ev.target;
      if (!target || typeof target.getAttribute !== 'function') return;
      if (target.getAttribute('data-paint') === 'port') {
        handlePaintPortInput(target.value);
      }
    }

    function onChange(ev) {
      if (!state.alive) return;
      const target = ev.target;
      if (!target || typeof target.getAttribute !== 'function') return;
      const paintKey = target.getAttribute('data-paint');
      if (paintKey === 'mode') handlePaintMode(target.value);
      else if (paintKey === 'port') handlePaintPortCommit(target.value, target);
    }

    async function handleRemoveCustom(index) {
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      const chars = customChars();
      const picked = chars[index];
      if (!picked) return;
      if (isInTeam(picked.name)) {
        toast('当前队伍中的角色不可移除');
        return;
      }
      let confirmed = false;
      try {
        confirmed = await a.confirm(
          '移除导入角色',
          '将移除「' + esc(picked.name) + '」并清除其五档战损与像素的重绘覆盖、绘图偏好和草稿；已生成的图片不会删除。',
          '确认移除'
        );
      } catch (e) {
        confirmed = false;
      }
      if (!state.alive || !confirmed) return;
      if (hardBusy()) return;

      const freshList = customChars();
      let fresh = null;
      for (let i = 0; i < freshList.length; i += 1) {
        if (freshList[i].name === picked.name) { fresh = freshList[i]; break; }
      }
      if (!fresh) return;
      if (isInTeam(fresh.name)) {
        toast('当前队伍中的角色不可移除');
        return;
      }

      state.saving = true;
      state.importError = '';
      play('tap');
      renderDesk();

      const profile = a.profile;
      const prevCustom = cloneJson(Array.isArray(profile.custom) ? profile.custom : []);
      const prevEdits = cloneJson(Array.isArray(profile.edits) ? profile.edits : []);
      const hadBrush = Object.prototype.hasOwnProperty.call(profile, 'brush');
      const prevBrush = hadBrush ? cloneJson(profile.brush) : undefined;
      const nextCustom = (Array.isArray(profile.custom) ? profile.custom : []).filter(function (entry) {
        if (!entry || typeof entry.name !== 'string') return true;
        return nameKey(entry.name) !== nameKey(fresh.name);
      });
      const nextEdits = (Array.isArray(profile.edits) ? profile.edits : []).filter(function (entry) {
        return !(entry && typeof entry.name === 'string' && nameKey(entry.name) === nameKey(fresh.name));
      });
      profile.custom = nextCustom;
      profile.edits = nextEdits;
      if (Array.isArray(profile.brush)) {
        const cleaned = W.Wear && typeof W.Wear.cleanBrush === 'function' ? W.Wear.cleanBrush(profile.brush) : profile.brush.slice();
        profile.brush = cleaned.filter(function (item) {
          return !(item && typeof item.name === 'string' && nameKey(item.name) === nameKey(fresh.name));
        });
      }

      const saved = await trySave();
      if (!saved.ok) {
        profile.custom = prevCustom;
        profile.edits = prevEdits;
        if (hadBrush) profile.brush = prevBrush;
        else delete profile.brush;
        state.saving = false;
        if (!state.alive) return;
        state.importError = (saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '角色未被移除，请检查存档连接后重试。';
        renderAll();
        scrollDeskBottom();
        toast('移除失败：存档未保存');
        return;
      }

      state.saving = false;
      if (!state.alive) return;
      try {
        if (atelier && typeof atelier.forget === 'function') atelier.forget(fresh.name);
      } catch (e) { /* draft cleanup must not block removal */ }
      if (state.preview && state.preview.name === fresh.name) {
        state.preview = null;
        closePixelCompare();
      }
      if (state.sel === fresh.name) {
        state.sel = '';
        state.mode = 'normal';
        state.genMode = 'normal';
        state.error = '';
        state.errorTitle = '';
      }
      const fallbackCat = state.cat;
      if (state.cat === 'custom' && customChars().length === 0) state.cat = 'team';
      play('drop');
      toast('已移除导入角色「' + esc(fresh.name) + '」及其绘图偏好与草稿');
      renderAll({ scrollSel: true, resetScroll: state.cat !== fallbackCat });
    }

    function handleCustomPage(dir) {
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      const chars = customChars();
      const pages = Math.max(1, Math.ceil(chars.length / MANAGE_PAGE_SIZE));
      const next = Math.min(pages, Math.max(1, state.customPage + (dir < 0 ? -1 : 1)));
      if (next === state.customPage) return;
      state.customPage = next;
      play('switch');
      renderDesk();
      reg.dbody.scrollTop = 0;
    }

    function onClick(ev) {
      if (!state.alive) return;
      const target = ev.target && ev.target.closest ? ev.target.closest('[data-action]') : null;
      if (!target || !root.contains(target) || target.disabled) return;
      const action = target.getAttribute('data-action');
      if (action === 'nav-home') {
        handleLeave('home');
      } else if (action === 'nav-select') {
        handleLeave('select');
      } else if (action === 'prev') {
        cycle(-1);
      } else if (action === 'next') {
        cycle(1);
      } else if (action === 'mode') {
        handleMode(target.getAttribute('data-mode'), target.getAttribute('data-source') || 'left');
      } else if (action === 'replay-ko') {
        handleReplayKo();
      } else if (action === 'unlock') {
        handleUnlock(target.getAttribute('data-mode'));
      } else if (action === 'cat') {
        handleCat(target.getAttribute('data-cat'));
      } else if (action === 'select') {
        handleSelect(target.getAttribute('data-kind'), Number(target.getAttribute('data-idx')));
      } else if (action === 'tab') {
        handleTab(target.getAttribute('data-tab'));
      } else if (action === 'goto-import') {
        handleTab('import');
      } else if (action === 'generate') {
        handleGenerate();
      } else if (action === 'batch-wear') {
        handleBatchWear();
      } else if (action === 'reroll-wear') {
        handleRerollWear();
      } else if (action === 'batch-stop') {
        handleBatchStop();
      } else if (action === 'batch-all') {
        handleBatchAll();
      } else if (action === 'cast-rename') {
        handleCastRename();
      } else if (action === 'apply-preview') {
        handleApplyPreview();
      } else if (action === 'discard-preview') {
        handleDiscardPreview();
      } else if (action === 'pixel-compare') {
        handlePixelCompareOpen();
      } else if (action === 'restore') {
        handleRestore(target.getAttribute('data-mode'));
      } else if (action === 'import-people') {
        handleImportOpen();
      } else if (action === 'remove-custom') {
        handleRemoveCustom(Number(target.getAttribute('data-idx')));
      } else if (action === 'foe-new') {
        handleFoeNew();
      } else if (action === 'foe-edit') {
        handleFoeEdit();
      } else if (action === 'foe-toggle-boss') {
        handleFoeToggleBoss();
      } else if (action === 'foe-remove') {
        handleFoeRemove();
      } else if (action === 'custom-page') {
        handleCustomPage(Number(target.getAttribute('data-dir')));
      }
    }

    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    root.addEventListener('change', onChange);

    initPaintProfile();
    const initial = allChars();
    if (initial.length) state.sel = initial[0].name;
    renderAll();

    return function cleanup() {
      if (!state.alive) return;
      state.alive = false;
      state.reqToken += 1;
      state.peopleToken += 1;
      state.paintSaveSeq += 1;
      state.batchToken += 1;
      state.batch = null;
      closePixelCompare();
      cancelCurtain();
      try {
        if (atelier && typeof atelier.destroy === 'function') atelier.destroy();
      } catch (e) { /* ignore atelier destroy errors */ }
      try {
        root.removeEventListener('click', onClick);
        root.removeEventListener('input', onInput);
        root.removeEventListener('change', onChange);
      } catch (e) { /* ignore detached root */ }
      const own = root.querySelector('.st-app');
      if (own && own.parentNode) own.parentNode.removeChild(own);
    };
  }

  W.Studio = { mount: mount };
})();
