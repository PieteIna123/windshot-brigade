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

  const ALL_MODES = ['normal', 'd75', 'damage', 'd25', 'ko', 'pixel'];
  const WEAR_FILL_MODES = ['d75', 'damage', 'd25', 'ko'];
  const MODE_SHORT = { normal: '完好', d75: '75%', damage: '50%', d25: '25%', ko: '0%', pixel: '像素' };
  const MODE_LABEL = { normal: '完好', d75: '轻损', damage: '战损', d25: '重损', ko: '倒地', pixel: '像素小人' };
  const MODE_CARD_NOTE = { normal: '完整常服立绘', d75: '轻损立绘', damage: '受损立绘', d25: '重损立绘', ko: '倒地立绘', pixel: '战场像素形态' };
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
      +   '<section class="st-panel st-desk" aria-label="画室操作">'
      +     '<div class="st-dtabs" data-region="dtabs" role="tablist" aria-label="画室功能"></div>'
      +     '<div class="st-dbody scroll" data-region="dbody"></div>'
      +   '</section>'
      + '</main>';
    root.appendChild(app);

    const reg = {
      status: app.querySelector('[data-region="status"]'),
      gallery: app.querySelector('[data-region="gallery"]'),
      roster: app.querySelector('[data-region="roster"]'),
      dtabs: app.querySelector('[data-region="dtabs"]'),
      dbody: app.querySelector('[data-region="dbody"]')
    };

    const atelier = W.Atelier.create({
      a: a,
      desk: reg.dbody,
      current: ensureSelection,
      rerender: renderDesk,
      busy: function () { return isBusy() || !!state.preview; },
      alive: function () { return state.alive; },
      initial: initialPrompt,
      paint: paintView,
      toast: toast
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

    function castChars() {
      const D = W.D || {};
      const list = Array.isArray(D.cast) ? D.cast.slice(0, 12) : [];
      const out = [];
      list.forEach(function (c, i) {
        const name = c && c.name !== undefined && c.name !== null ? String(c.name) : '';
        if (!name) return;
        const look = Number(c.look);
        out.push({
          kind: 'cast',
          group: i < 6 ? 'team' : 'enemy',
          name: name,
          look: Number.isFinite(look) ? look : i
        });
      });
      return out;
    }

    function customChars() {
      const list = a.profile && Array.isArray(a.profile.custom) ? a.profile.custom : [];
      const seen = Object.create(null);
      const out = [];
      list.forEach(function (c, i) {
        if (!c || typeof c.name !== 'string') return;
        if (c.foe === true) return;
        const name = c.name.trim();
        if (!name) return;
        const key = nameKey(name);
        if (seen[key]) return;
        seen[key] = true;
        out.push({
          kind: 'custom',
          group: 'custom',
          name: name,
          look: clampLook(c.look),
          normal: typeof c.normal === 'string' ? c.normal : '',
          damage: typeof c.damage === 'string' ? c.damage : '',
          pixel: typeof c.pixel === 'string' ? c.pixel : '',
          d75: typeof c.d75 === 'string' ? c.d75 : '',
          d25: typeof c.d25 === 'string' ? c.d25 : '',
          ko: typeof c.ko === 'string' ? c.ko : '',
          rawIndex: i
        });
      });
      return out;
    }

    function foeChars() {
      const list = a.profile && Array.isArray(a.profile.custom) ? a.profile.custom : [];
      const seen = Object.create(null);
      const out = [];
      list.forEach(function (c, i) {
        if (!c || c.foe !== true || typeof c.name !== 'string') return;
        const name = c.name.trim();
        if (!name) return;
        const key = nameKey(name);
        if (seen[key]) return;
        seen[key] = true;
        out.push({
          kind: 'foe',
          group: 'enemy',
          name: name,
          look: clampFoeLook(c.look),
          normal: typeof c.normal === 'string' ? c.normal : '',
          damage: typeof c.damage === 'string' ? c.damage : '',
          pixel: typeof c.pixel === 'string' ? c.pixel : '',
          d75: typeof c.d75 === 'string' ? c.d75 : '',
          d25: typeof c.d25 === 'string' ? c.d25 : '',
          ko: typeof c.ko === 'string' ? c.ko : '',
          brief: typeof c.brief === 'string' ? c.brief : '',
          boss: c.boss === true,
          rawIndex: i
        });
      });
      return out;
    }

    function allChars() {
      return castChars().concat(customChars()).concat(foeChars());
    }

    function listByGroup(group) {
      if (group === 'custom') return customChars();
      const cast = castChars().filter(function (c) { return c.group === group; });
      if (group === 'enemy') return cast.concat(foeChars());
      return cast;
    }

    function charKindLabel(ch) {
      if (!ch) return '画册角色';
      if (ch.kind === 'foe') return ch.boss ? '自建敌人 · 首领' : '自建敌人';
      return GROUP_LABEL[ch.group] || '画册角色';
    }

    function teamKeys() {
      const set = Object.create(null);
      const team = a.r && Array.isArray(a.r.team) ? a.r.team : [];
      team.forEach(function (p) {
        if (!p || typeof p.name !== 'string') return;
        const key = nameKey(p.name);
        if (key) set[key] = true;
      });
      return set;
    }

    function isInTeam(name) {
      return !!teamKeys()[nameKey(name)];
    }

    function isLockedMode(name, mode) {
      if (!isWearMode(mode)) return false;
      const wear = W.Wear;
      if (!wear || typeof wear.unlocked !== 'function') return false;
      try { return !wear.unlocked(a.profile, name, mode); } catch (e) { return false; }
    }

    function wearOpenedCount(name) {
      let n = 0;
      WEAR_FILL_MODES.forEach(function (m) {
        if (!isLockedMode(name, m)) n += 1;
      });
      return n;
    }

    function wearSummary(name) {
      const n = wearOpenedCount(name);
      if (n >= 4) return '四档战损已全解锁';
      if (n > 0) return '战损已解锁 ' + (n + 1) + '/5 档';
      return '战损未解锁';
    }

    function findChar(name) {
      const list = allChars();
      for (let i = 0; i < list.length; i += 1) {
        if (list[i].name === name) return list[i];
      }
      return null;
    }

    function ensureSelection() {
      const list = allChars();
      if (!list.length) return null;
      let ch = null;
      for (let i = 0; i < list.length; i += 1) {
        if (list[i].name === state.sel) { ch = list[i]; break; }
      }
      if (!ch) {
        ch = list[0];
        state.sel = ch.name;
        state.mode = 'normal';
        state.genMode = 'normal';
      }
      return ch;
    }

    function editList() {
      return a.profile && Array.isArray(a.profile.edits) ? a.profile.edits : [];
    }

    function findEdit(name) {
      const key = nameKey(name);
      const list = editList();
      for (let i = 0; i < list.length; i += 1) {
        const entry = list[i];
        if (entry && typeof entry.name === 'string' && nameKey(entry.name) === key) return entry;
      }
      return null;
    }

    function editHasMode(name, mode) {
      const entry = findEdit(name);
      return !!(entry && typeof entry[mode] === 'string' && entry[mode]);
    }

    function editEntryWithModes(name, entry) {
      return {
        name: name,
        normal: entry && typeof entry.normal === 'string' ? entry.normal : '',
        damage: entry && typeof entry.damage === 'string' ? entry.damage : '',
        pixel: entry && typeof entry.pixel === 'string' ? entry.pixel : '',
        d75: entry && typeof entry.d75 === 'string' ? entry.d75 : '',
        d25: entry && typeof entry.d25 === 'string' ? entry.d25 : '',
        ko: entry && typeof entry.ko === 'string' ? entry.ko : ''
      };
    }

    function editEntryHasAny(entry) {
      if (!entry) return false;
      for (let i = 0; i < ALL_MODES.length; i += 1) {
        const m = ALL_MODES[i];
        if (typeof entry[m] === 'string' && entry[m]) return true;
      }
      return false;
    }

    function buildEditsWithMode(currentList, targetName, mode, url) {
      const next = [];
      let found = false;
      (Array.isArray(currentList) ? currentList : []).forEach(function (entry) {
        if (entry && typeof entry.name === 'string' && nameKey(entry.name) === nameKey(targetName)) {
          if (found) return;
          found = true;
          const copy = editEntryWithModes(targetName, entry);
          copy[mode] = url;
          next.push(copy);
        } else if (entry) {
          next.push(entry);
        }
      });
      if (!found) {
        const fresh = editEntryWithModes(targetName, null);
        fresh[mode] = url;
        next.push(fresh);
      }
      return next;
    }

    function hasModeImage(ch, mode) {
      if (!ch) return false;
      if (editHasMode(ch.name, mode)) return true;
      return (ch.kind === 'custom' || ch.kind === 'foe') && typeof ch[mode] === 'string' && ch[mode].trim() !== '';
    }

    function missingWearModes(ch) {
      if (!ch) return [];
      return WEAR_FILL_MODES.filter(function (m) { return !hasModeImage(ch, m); });
    }

    function allMissingJobs() {
      const jobs = [];
      const list = allChars();
      for (let i = 0; i < list.length; i += 1) {
        const ch = list[i];
        if (!ch) continue;
        for (let j = 0; j < ALL_MODES.length; j += 1) {
          const mode = ALL_MODES[j];
          if (!hasModeImage(ch, mode)) jobs.push({ name: ch.name, mode: mode });
        }
      }
      return jobs;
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

    function paintView() {
      const profile = a.profile && typeof a.profile === 'object' ? a.profile : null;
      const src = profile && profile.paint && typeof profile.paint === 'object' && !Array.isArray(profile.paint) ? profile.paint : null;
      const mode = normalizePaintMode(src ? src.mode : '');
      const hasPort = !!src && src.port !== undefined && src.port !== null;
      const rawPort = hasPort ? src.port : DEFAULT_PAINT_PORT;
      const parsed = parsePaintPort(rawPort);
      return {
        mode: mode,
        rawPort: rawPort,
        portText: String(rawPort),
        portOk: parsed.ok,
        port: parsed.ok ? parsed.value : DEFAULT_PAINT_PORT
      };
    }

    function bindPaint(mode, rawPort) {
      const profile = a.profile;
      if (!profile || typeof profile !== 'object') return;
      const safeMode = normalizePaintMode(mode);
      let portValue = rawPort;
      if (rawPort === undefined || rawPort === null) {
        portValue = DEFAULT_PAINT_PORT;
      } else if (typeof rawPort === 'string') {
        const trimmed = rawPort.trim();
        if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
          const num = Number(trimmed);
          portValue = Number.isFinite(num) ? num : '';
        } else {
          portValue = '';
        }
      } else if (typeof rawPort === 'number' && !Number.isFinite(rawPort)) {
        portValue = '';
      }
      profile.paint = { mode: safeMode, port: portValue };
    }

    function initPaintProfile() {
      const view = paintView();
      bindPaint(view.mode, view.mode === 'host' && !view.portOk ? DEFAULT_PAINT_PORT : view.rawPort);
    }

    function syncPaintFromDom() {
      const view = paintView();
      const sel = reg.dbody ? reg.dbody.querySelector('select[data-paint="mode"]') : null;
      const portEl = reg.dbody ? reg.dbody.querySelector('input[data-paint="port"]') : null;
      let mode = view.mode;
      let rawPort = view.rawPort;
      if (sel && PAINT_MODES.indexOf(sel.value) >= 0) mode = sel.value;
      if (portEl) rawPort = portEl.value;
      if (mode === 'host') {
        const parsedPort = parsePaintPort(rawPort);
        rawPort = parsedPort.ok ? parsedPort.value : DEFAULT_PAINT_PORT;
      }
      bindPaint(mode, rawPort);
      return paintView();
    }

    function paintForRequest() {
      const view = syncPaintFromDom();
      if (view.mode === 'host') {
        bindPaint('host', view.port);
        return { ok: true, mode: 'host', port: view.port };
      }
      if (!view.portOk) {
        return { ok: false, mode: view.mode, port: 0, message: '本机 ComfyUI 端口不合法：请输入 1024–65535 之间的整数（默认 8188）。' };
      }
      bindPaint(view.mode, view.port);
      return { ok: true, mode: view.mode, port: view.port };
    }

    function paintModeNote(mode, genMode) {
      const pixel = genMode === 'pixel';
      if (mode === 'host') {
        return '使用邻舍的 ComfyUI 与邻舍的工作流设置：所有档位（含带 LoRA 与像素小人）都走邻舍工作流，像素小人自动注入像素 LoRA（该档不叠加邻舍全局 LoRA，避免风格 LoRA 压掉像素风），成片归档到邻舍相册。';
      }
      const tmpl = mode === 'base' ? 'Anima Base' : 'Anima Turbo';
      return pixel ? '本机 ComfyUI 生图，内置 ' + tmpl + ' 独立模板；像素按画室设置套用模板与 LoRA，成片随游戏存档。' : '本机 ComfyUI 生图，内置 ' + tmpl + ' 独立模板，不读邻舍工作流；成片随游戏存档。';
    }

    function paintBlockHtml(genMode) {
      const view = paintView();
      const busy = hardBusy();
      let options = '';
      PAINT_MODES.forEach(function (m) {
        const label = m === 'turbo' ? '内置 Anima Turbo' : (m === 'base' ? '内置 Anima Base' : '跟随邻舍');
        options += '<option value="' + m + '"' + (view.mode === m ? ' selected' : '') + '>' + label + '</option>';
      });
      let portHtml = '';
      if (view.mode !== 'host') {
        portHtml = '<label class="st-paint-field st-paint-field-port"><span>本机端口</span>'
          + '<input type="number" class="st-paint-input" data-paint="port" min="' + PAINT_PORT_MIN + '" max="' + PAINT_PORT_MAX + '" step="1" inputmode="numeric" value="' + esc(view.portText) + '"' + (busy ? ' disabled' : '') + ' aria-label="本机 ComfyUI 端口" placeholder="8188"></label>';
      }
      const warnHidden = view.mode === 'host' || view.portOk;
      return '<div class="st-paint" data-role="paint">'
        + '<div class="st-paint-head"><span class="st-paint-title">绘图工作流</span><span class="st-paint-local">' + (view.mode === 'host' ? '使用邻舍的 ComfyUI' : '本机 ComfyUI 生图') + '</span></div>'
        + '<div class="st-paint-row">'
        +   '<label class="st-paint-field"><span>工作流</span><select class="st-paint-select" data-paint="mode" aria-label="绘图工作流"' + (busy ? ' disabled' : '') + '>' + options + '</select></label>'
        +   portHtml
        + '</div>'
        + '<p class="st-paint-note">' + esc(paintModeNote(view.mode, genMode)) + '</p>'
        + '<p class="st-paint-warn" data-role="paint-error" role="alert"' + (warnHidden ? ' hidden' : '') + '>端口不合法：请输入 1024–65535 之间的整数（默认 8188）。</p>'
        + '</div>';
    }

    function updatePaintWarning(ok) {
      const warn = reg.dbody.querySelector('[data-role="paint-error"]');
      if (!warn) return;
      if (ok) warn.setAttribute('hidden', '');
      else warn.removeAttribute('hidden');
    }

    function clearPaintError() {
      if (state.errorTitle !== '端口不合法') return;
      state.error = '';
      state.errorTitle = '';
      const box = reg.dbody.querySelector('.st-error');
      if (box && box.parentNode) box.parentNode.removeChild(box);
    }

    async function persistPaint() {
      if (typeof a.save !== 'function') return;
      const seq = ++state.paintSaveSeq;
      const saved = await trySave();
      if (!state.alive || seq !== state.paintSaveSeq) return;
      if (saved.ok) {
        if (state.errorTitle === '工作流设置未保存') {
          state.error = '';
          state.errorTitle = '';
          if (state.tab === 'redraw') renderDesk();
        }
        return;
      }
      if (!saved.ok) {
        state.error = (saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '绘图工作流设置未写入存档，请稍后重试。';
        state.errorTitle = '工作流设置未保存';
        if (state.tab === 'redraw') {
          renderDesk();
          scrollDeskBottom();
        }
        toast('工作流设置未保存');
      }
    }

    function handlePaintMode(value) {
      if (!state.alive || hardBusy()) return;
      if (PAINT_MODES.indexOf(value) < 0) return;
      const view = paintView();
      if (view.mode === value) return;
      let rawPort = view.rawPort;
      const parsed = parsePaintPort(rawPort);
      if (value === 'host' && !parsed.ok) rawPort = DEFAULT_PAINT_PORT;
      bindPaint(value, rawPort);
      if (state.errorTitle === '端口不合法') {
        state.error = '';
        state.errorTitle = '';
      }
      play('tap');
      const top = reg.dbody.scrollTop;
      renderDesk();
      reg.dbody.scrollTop = top;
      const sel = reg.dbody.querySelector('select[data-paint="mode"]');
      if (sel && typeof sel.focus === 'function') {
        try { sel.focus(); } catch (e) { /* focus is optional */ }
      }
      if (value === 'host' || parsePaintPort(rawPort).ok) persistPaint();
    }

    function handlePaintPortInput(value) {
      if (!state.alive || hardBusy()) return;
      const view = paintView();
      if (view.mode === 'host') return;
      bindPaint(view.mode, value);
      const parsed = parsePaintPort(value);
      updatePaintWarning(parsed.ok);
      if (parsed.ok) clearPaintError();
    }

    function handlePaintPortCommit(value, target) {
      if (!state.alive || hardBusy()) return;
      const view = paintView();
      if (view.mode === 'host') return;
      const parsed = parsePaintPort(value);
      bindPaint(view.mode, value);
      updatePaintWarning(parsed.ok);
      if (!parsed.ok) {
        toast('端口不合法：请输入 1024–65535 之间的整数');
        return;
      }
      clearPaintError();
      bindPaint(view.mode, parsed.value);
      if (target) {
        try { target.value = String(parsed.value); } catch (e) { /* ignore detached input */ }
      }
      persistPaint();
    }

    function pixelUrlFor(name) {
      try {
        const pixel = W.Pixel;
        if (!pixel || typeof pixel.url !== 'function') return '';
        const value = pixel.url(name);
        return typeof value === 'string' ? value.trim() : '';
      } catch (e) {
        return '';
      }
    }

    function drawingContext(canvas) {
      if (!canvas || typeof canvas.getContext !== 'function') return null;
      try { return canvas.getContext('2d'); } catch (e) { return null; }
    }

    function drawPixelFallback(canvas, look) {
      const ctx = drawingContext(canvas);
      if (!ctx) return;
      try {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = false;
        if (W.Sprites && typeof W.Sprites.icon === 'function') {
          const scale = Math.max(2, Math.round(Math.min(canvas.width / 45, canvas.height / 60)));
          W.Sprites.icon(ctx, clampLook(look), Math.round(canvas.width / 2), canvas.height - Math.round(scale * 2), scale);
        }
      } catch (e) {
        try { ctx.clearRect(0, 0, canvas.width, canvas.height); } catch (clearErr) { /* drawing is decorative */ }
      }
    }

    function mountAppliedPixel(canvas, name, look) {
      if (!canvas) return;
      const url = pixelUrlFor(name);
      if (!url) {
        drawPixelFallback(canvas, look);
        return;
      }
      const pixel = W.Pixel;
      if (!pixel || typeof pixel.mount !== 'function') {
        drawPixelFallback(canvas, look);
        return;
      }
      let result;
      try {
        result = pixel.mount(canvas, url);
      } catch (e) {
        drawPixelFallback(canvas, look);
        return;
      }
      Promise.resolve(result).then(function (ok) {
        if (!ok) drawPixelFallback(canvas, look);
      }).catch(function () {
        drawPixelFallback(canvas, look);
      });
    }

    function pendingForGallery(ch) {
      const p = state.preview;
      if (!p || !ch || !p.url) return null;
      if (p.name !== ch.name || p.mode !== state.mode) return null;
      if (p.mountFailed) return null;
      if (p.mode === 'pixel') {
        if (!p.pixelReady) return null;
      } else if (isLockedMode(p.name, p.mode)) {
        return null;
      }
      return p;
    }

    function mountGalleryPixel(ch) {
      if (!ch || state.mode !== 'pixel') return;
      const canvas = reg.gallery.querySelector('canvas[data-role="pixel-stage"]');
      if (!canvas) return;
      const pending = pendingForGallery(ch);
      if (pending) {
        const pixel = W.Pixel;
        if (!pixel || typeof pixel.mount !== 'function') return;
        function pendingMountFailed() {
          if (!state.alive || state.preview !== pending || state.mode !== 'pixel' || state.sel !== ch.name) return;
          finishPixelPreviewFailure(pending, '像素透明抠图失败，原画未改变；请放弃预览或重新生成。');
        }
        try {
          Promise.resolve(pixel.mount(canvas, pending.url)).then(function (ok) {
            if (!ok) pendingMountFailed();
          }).catch(pendingMountFailed);
        } catch (e) {
          pendingMountFailed();
        }
        return;
      }
      mountAppliedPixel(canvas, ch.name, ch.look);
    }

    function updatePixelPreviewReady(p) {
      if (!p || state.preview !== p) return;
      const btn = reg.dbody.querySelector('[data-action="apply-preview"]');
      if (btn) {
        btn.disabled = hardBusy();
        btn.textContent = state.saving ? '保存中…' : '确认使用';
      }
      const status = reg.dbody.querySelector('[data-role="preview-status"]');
      if (status) {
        status.textContent = p.pixelReady ? '透明抠图完成，可确认使用。' : '正在校验并透明抠图…';
        if (status.classList && typeof status.classList.remove === 'function') status.classList.remove('is-error');
      }
      const err = reg.dbody.querySelector('[data-role="preview-error"]');
      if (err) {
        err.textContent = p.error || '';
        if (p.error) err.removeAttribute('hidden');
        else err.setAttribute('hidden', '');
      }
      if (p.pixelReady && state.alive && state.mode === 'pixel' && state.sel === p.name) renderGallery();
    }

    function finishPixelPreviewFailure(p, message) {
      if (p.mountFailed) return;
      p.pixelReady = false;
      p.mountFailed = true;
      p.error = message;
      if (!state.alive || state.preview !== p) return;
      renderGallery();
      if (state.tab === 'redraw') {
        renderDesk();
        scrollDeskBottom();
      }
      toast('像素透明抠图失败，原画未改变');
    }

    async function mountPixelPreview(p) {
      if (!state.alive || !p || p.mode !== 'pixel' || state.preview !== p || p.mountFailed) return;
      const canvas = reg.dbody.querySelector('canvas[data-role="preview-canvas"]');
      if (!canvas) return;
      const pixel = W.Pixel;
      if (!pixel || typeof pixel.mount !== 'function') {
        finishPixelPreviewFailure(p, '像素透明抠图组件不可用，原画未改变；请放弃预览或重新生成。');
        return;
      }
      const token = (p.mountToken || 0) + 1;
      p.mountToken = token;
      let ok = false;
      try {
        ok = await pixel.mount(canvas, p.url);
      } catch (err) {
        if (!state.alive || state.preview !== p || p.mountToken !== token) return;
        finishPixelPreviewFailure(p, rawErrorMessage(err, '像素透明抠图失败，原画未改变；请放弃预览或重新生成。'));
        return;
      }
      if (!state.alive || state.preview !== p || p.mountToken !== token) return;
      if (!ok) {
        finishPixelPreviewFailure(p, '像素透明抠图失败，原画未改变；请放弃预览或重新生成。');
        return;
      }
      p.mountFailed = false;
      if (!p.pixelReady) {
        p.pixelReady = true;
        p.error = '';
        updatePixelPreviewReady(p);
      }
    }

    function mountDeskPixels() {
      if (!state.alive || state.tab !== 'redraw') return;
      const ch = ensureSelection();
      if (!ch) return;
      if (state.genMode === 'pixel') {
        const thumb = reg.dbody.querySelector('canvas[data-role="pixel-thumb"]');
        if (thumb) mountAppliedPixel(thumb, ch.name, ch.look);
      }
      const p = state.preview;
      if (p && p.mode === 'pixel' && !p.mountFailed && !state.saving && !state.generating) {
        mountPixelPreview(p);
      }
    }

    function previewNote(p) {
      if (p.mode !== 'pixel' && isLockedMode(p.name, p.mode)) {
        return '该档位尚未解锁：不显示预览图；封存后写入「' + (MODE_LABEL[p.mode] || '战损') + '」档并保存，战斗达到此档时使用，不会提前解锁图鉴。';
      }
      const archive = p.paintMode === 'host'
        ? (p.mode === 'pixel' ? '成片归档到邻舍相册，已自动注入像素 LoRA。' : '成片归档到邻舍相册。')
        : (p.mode === 'pixel' ? '像素成片随游戏存档保存，已自动注入像素 LoRA。' : '成片随游戏存档保存。');
      if (p.mode === 'pixel') return '确认后写入像素覆盖并保存，上战场自动使用；' + archive;
      return '确认后写入' + (MODE_LABEL[p.mode] || '立绘') + '覆盖并保存；' + archive;
    }

    function genNoteHtml(genMode) {
      if (genMode === 'pixel') return '确认预览后才会替换像素。';
      return '确认预览后才会替换立绘；未解锁档位只封存、不显示预览图。';
    }

    function restoreTargetText(mode, ch) {
      if (mode === 'pixel') return '备用像素外形（六款内置备用外形之一）';
      return ch.kind === 'custom' ? '导入原图或内置回退' : '内置原画';
    }

    function batchProgressHtml() {
      const b = state.batch;
      if (!b || !b.active) return '';
      const label = b.all ? String(b.current || '') : (MODE_LABEL[b.current] || '战损');
      const stopText = b.stopRequested ? '当前张完成后停止' : '停止后续';
      const verb = b.all ? '补齐缺失立绘' : (b.overwrite ? '重绘战损' : '补齐战损');
      return '<div class="st-batch" data-role="batch-progress" role="status">'
        + '<div class="st-batch-head"><span class="st-spin" aria-hidden="true"></span><strong>正在' + verb + ' ' + b.saved + ' / ' + b.total + '</strong></div>'
        + '<p class="st-batch-note">' + esc('正在处理：' + label + '（第 ' + b.index + ' / ' + b.total + ' 张）· 已保存 ' + b.saved + ' 张 · 未解锁档位仅封存、不显示预览图') + '</p>'
        + '<button type="button" class="st-ghost-btn" data-action="batch-stop"' + (b.stopRequested ? ' disabled' : '') + '>' + stopText + '</button>'
        + '</div>';
    }

    function renderHeaderStatus() {
      if (!reg.status) return;
      const online = hostOnline();
      const label = online ? '邻舍在线' : '离线 · 画册可用';
      reg.status.className = 'st-hostchip ' + (online ? 'is-online' : 'is-offline');
      reg.status.title = hostStatus() || label;
      reg.status.innerHTML = '<span class="st-hostdot" aria-hidden="true"></span><span>' + esc(label) + '</span>';
    }

    function galleryModeTab(ch, m) {
      const on = state.mode === m;
      const locked = isLockedMode(ch.name, m);
      let title;
      if (locked) title = lockHint(m) + '；可在右侧先预制封存';
      else if (m === 'pixel') title = '查看像素小人（应用后上战场自动使用）';
      else title = '查看' + (MODE_LABEL[m] || '') + '立绘';
      return '<button type="button" class="st-mode-tab' + (m === 'pixel' ? ' st-mode-tab-pix' : '')
        + (on ? ' is-on' : '') + (locked ? ' is-locked' : '')
        + '" data-action="mode" data-source="left" data-mode="' + m + '" aria-pressed="' + (on ? 'true' : 'false')
        + '" title="' + esc(title) + '">' + (locked ? icon('lock', 16) : '') + '<span>' + esc(MODE_SHORT[m]) + '</span></button>';
    }

    function renderGallery() {
      const ch = ensureSelection();
      if (!ch) {
        reg.gallery.innerHTML = '<div class="st-roster-empty"><strong>画册暂无角色</strong><p>请稍后重新进入旅团画册。</p></div>';
        return;
      }
      const all = allChars();
      let idx = 0;
      for (let i = 0; i < all.length; i += 1) {
        if (all[i].name === ch.name) { idx = i; break; }
      }
      const opened = !isLockedMode(ch.name, state.mode);
      const longName = Array.from(ch.name).length > 8;
      const pageNo = String(idx + 1).padStart(2, '0');
      const totalNo = String(all.length).padStart(2, '0');
      const wearCount = wearOpenedCount(ch.name);
      const wearText = wearSummary(ch.name);
      let modeTabs = '';
      ALL_MODES.forEach(function (m) { modeTabs += galleryModeTab(ch, m); });

      let stageHtml = '';
      if (state.mode === 'pixel') {
        const pixelPending = pendingForGallery(ch);
        stageHtml = '<div class="st-art-frame st-pixel-frame' + (pixelPending ? ' is-pending' : '') + '">'
          + '<canvas class="st-pixel-canvas" data-role="pixel-stage" width="360" height="480" aria-label="' + esc(ch.name) + (pixelPending ? '的待确认像素小人预览' : '的像素小人') + '"></canvas>'
          + (pixelPending ? '<span class="st-pending-badge" data-role="pending-badge" role="status">预览 · 未保存</span>' : '')
          + '</div>';
      } else if (!opened) {
        stageHtml = '<div class="st-lock" role="status">'
          + '<div class="st-lock-seal">' + icon('lock', 48) + '</div>'
          + '<strong>' + esc(MODE_LABEL[state.mode] || '战损') + '立绘未解锁</strong>'
          + '<p>' + esc(lockHint(state.mode)) + '</p>'
          + '<small>战斗中达到该血量档位后解锁；也可以点下方按钮主动解放本档立绘。</small>'
          + '<div class="st-lock-actions"><button type="button" class="btn sea slim st-unlock-btn" data-action="unlock" data-mode="' + state.mode + '"' + (hardBusy() ? ' disabled' : '') + '>' + icon('check', 16) + '<span>主动解放本档立绘</span></button></div>'
          + '</div>';
      } else {
        const pending = pendingForGallery(ch);
        if (pending) {
          stageHtml = '<div class="st-art-frame st-pending-frame">'
            + '<img class="st-big-img st-pending-img" data-role="gallery-pending-img" src="' + esc(pending.url) + '" alt="' + esc(ch.name) + ' · ' + esc(MODE_LABEL[pending.mode] || '待确认预览') + '待确认预览">'
            + '<span class="st-pending-badge" data-role="pending-badge" role="status">预览 · 未保存</span>'
            + '</div>';
        } else {
          stageHtml = '<div class="st-art-frame">' + a.portrait({ name: ch.name, look: ch.look }, state.mode, 'st-big-img') + '</div>';
        }
      }
      if (state.mode === 'ko' && opened) {
        stageHtml += '<div class="st-ko-replay"><button type="button" class="btn slim sea st-replay-ko" data-action="replay-ko">' + icon('flag', 18) + '<span>回看倒地演出</span></button></div>';
      }

      reg.gallery.innerHTML = ''
        + '<div class="st-gal-head">'
        +   '<div class="st-gal-top">'
        +     '<span class="st-kicker">' + esc(charKindLabel(ch)) + ' · 画册 ' + pageNo + '</span>'
        +     '<span class="st-unlock-tag ' + (wearCount > 0 ? 'is-open' : 'is-locked') + '">' + (wearCount > 0 ? icon('check', 15) : icon('lock', 15)) + '<span>' + esc(wearText) + '</span></span>'
        +   '</div>'
        +   '<h2 class="' + (longName ? 'is-long' : '') + '" title="' + esc(ch.name) + '">' + esc(ch.name) + '</h2>'
        + '</div>'
        + '<div class="st-mode-tabs at-tabs" role="group" aria-label="立绘形态">' + modeTabs + '</div>'
        + '<div class="st-stage"><span class="st-stage-no">画册 ' + pageNo + '</span>' + stageHtml + '</div>'
        + '<div class="st-gal-foot">'
        +   '<button type="button" class="st-nav" data-action="prev" aria-label="上一张">' + icon('left', 20) + '<span>上一张</span></button>'
        +   '<span class="st-page" aria-live="polite"><b>' + pageNo + '</b><span>/ ' + totalNo + '</span></span>'
        +   '<button type="button" class="st-nav" data-action="next" aria-label="下一张"><span>下一张</span><span class="st-flip" aria-hidden="true">' + icon('left', 20) + '</span></button>'
        + '</div>';
      mountGalleryPixel(ch);
    }

    function rosterRowHtml(ch, idx) {
      const selected = ch.name === state.sel;
      const wearCount = wearOpenedCount(ch.name);
      const inTeam = isInTeam(ch.name);
      const kindLabel = ch.kind === 'foe' ? (ch.boss ? '自建首领' : '自建敌人') : (ch.group === 'team' ? '内置队员' : (ch.group === 'enemy' ? '内置敌人' : '邻舍导入'));
      const meta = kindLabel + ' · ' + wearSummary(ch.name);
      return '<button type="button" class="st-char' + (selected ? ' is-sel' : '') + (ch.kind === 'foe' ? ' is-foe' : '') + '" data-action="select" data-kind="' + ch.group
        + '" data-idx="' + idx + '" aria-pressed="' + (selected ? 'true' : 'false') + '" title="' + esc(ch.name) + '">'
        + '<span class="st-char-face">' + a.portrait({ name: ch.name, look: ch.look }, 'face', 'st-face') + '</span>'
        + '<span class="st-char-info"><span class="st-char-name">' + esc(ch.name) + '</span>'
        + '<span class="st-char-meta">' + (wearCount > 0 ? '' : '<span class="st-meta-lock">' + icon('lock', 15) + '</span>') + esc(meta) + '</span></span>'
        + '<span class="st-char-side">' + (inTeam ? '<span class="st-mini-badge team">队伍</span>' : '')
        + (selected ? '<span class="st-sel-check">' + icon('check', 19) + '</span>' : '') + '</span>'
        + '</button>';
    }

    function renderRoster(options) {
      options = options || {};
      const oldScroll = reg.roster.querySelector('.st-roster-scroll');
      const prevTop = oldScroll ? oldScroll.scrollTop : 0;
      const list = listByGroup(state.cat);
      const foes = foeChars();
      const candidates = castChars();
      let teamCount = 0;
      let enemyCount = foes.length;
      candidates.forEach(function (c) {
        if (c.group === 'team') teamCount += 1;
        else enemyCount += 1;
      });
      const customCount = customChars().length;

      function catTab(cat, label, count) {
        const on = state.cat === cat;
        return '<button type="button" class="st-cat-tab' + (on ? ' is-on' : '') + '" role="tab" aria-selected="' + (on ? 'true' : 'false')
          + '" data-action="cat" data-cat="' + cat + '"><span>' + label + '</span><i>' + count + '</i></button>';
      }

      let itemsHtml = '';
      if (!list.length) {
        if (state.cat === 'custom') {
          itemsHtml = '<div class="st-roster-empty"><strong>还没有邻舍队员</strong>'
            + '<p>从右侧导入页主动读取邻舍角色名称与图片，再挑选备用像素外形；导入后首次选中会自动读取邻舍原词，AI 可按需整理，外观词也可手动修改。</p>'
            + '<button type="button" class="st-empty-btn" data-action="goto-import">' + icon('plus', 18) + '<span>去右侧导入邻舍角色</span></button></div>';
        } else {
          itemsHtml = '<div class="st-roster-empty"><strong>暂无可展示角色</strong><p>请稍后重新进入画册。</p></div>';
        }
      } else {
        list.forEach(function (ch, i) {
          itemsHtml += rosterRowHtml(ch, i);
        });
      }

      reg.roster.innerHTML = ''
        + '<div class="st-roster-head">'
        +   '<div><span class="st-kicker">角色名册</span><h3>' + esc(GROUP_TITLE[state.cat] || '角色名册') + '</h3></div>'
        +   '<span class="st-roster-side"><button type="button" class="st-batch-all" data-action="batch-all"' + (hardBusy() ? ' disabled' : '') + ' title="为画册里所有角色补齐缺失的立绘档位（完好/轻损/战损/重损/倒地/像素），不覆盖已有立绘；未解锁档位仅封存、不预览，可随时停止" aria-label="一键补齐所有缺失立绘">' + icon('refresh', 15) + '<span>一键补齐缺失立绘</span></button><span class="st-roster-count">共 ' + list.length + ' 位</span></span>'
        + '</div>'
        + '<div class="st-cat-tabs" role="tablist" aria-label="角色分类">'
        +   catTab('team', '队员', teamCount) + catTab('enemy', '敌人', enemyCount) + catTab('custom', '邻舍', customCount)
        + '</div>'
        + (state.cat === 'enemy'
          ? '<div class="st-foe-toolbar">'
            + '<button type="button" class="st-foe-new" data-action="foe-new"' + (hardBusy() ? ' disabled' : '') + '>' + icon('plus', 17) + '<span>新建敌人</span></button>'
            + '<span class="st-foe-toolbar-note">自建敌人只换立绘、爆衣与战败 CG</span>'
            + '</div>'
          : '')
        + '<div class="st-roster-scroll scroll" role="tabpanel">' + itemsHtml + '</div>'
        + '<div class="st-roster-foot">' + icon('book', 15) + '<span>滚动浏览头像 · 四档战损随血量逐档解锁</span></div>';

      const newScroll = reg.roster.querySelector('.st-roster-scroll');
      if (!newScroll) return;
      newScroll.scrollTop = options.resetScroll ? 0 : prevTop;
      if (options.scrollSel) {
        const row = newScroll.querySelector('.st-char.is-sel');
        if (row) {
          const top = row.offsetTop;
          const bottom = top + row.offsetHeight;
          if (top < newScroll.scrollTop) newScroll.scrollTop = top;
          else if (bottom > newScroll.scrollTop + newScroll.clientHeight) newScroll.scrollTop = bottom - newScroll.clientHeight;
        }
      }
    }

    function foePanelHtml(ch, busy) {
      if (!ch || ch.kind !== 'foe') return '';
      const brief = clampBrief(ch.brief || '');
      return '<div class="st-foe-panel">'
        + '<div class="st-foe-panel-head">'
        +   '<span class="st-foe-tag">' + icon('skull', 15) + '<span>自建敌人</span></span>'
        +   (ch.boss ? '<span class="st-foe-tag is-boss">' + icon('flag', 15) + '<span>首领</span></span>' : '')
        +   '<span class="st-foe-panel-note">只换立绘 / 爆衣 / 战败 CG，机制不变</span>'
        + '</div>'
        + '<p class="st-foe-brief' + (brief ? '' : ' is-empty') + '">' + (brief ? esc(brief) : '还没写设定。点「编辑设定」写下外观与气质，或让 AI 帮你扩写。') + '</p>'
        + '<div class="st-foe-panel-actions">'
        +   '<button type="button" class="st-foe-btn" data-action="foe-edit"' + (busy ? ' disabled' : '') + '>' + icon('gear', 15) + '<span>编辑设定</span></button>'
        +   '<button type="button" class="st-foe-btn' + (ch.boss ? ' is-on' : '') + '" data-action="foe-toggle-boss"' + (busy ? ' disabled' : '') + ' title="首领战时优先登场（沿用内置首领机制与数值规则）">' + (ch.boss ? icon('check', 15) + '<span>已设为首领</span>' : icon('flag', 15) + '<span>设为首领</span>') + '</button>'
        +   '<button type="button" class="st-foe-btn is-danger" data-action="foe-remove"' + (busy ? ' disabled' : '') + '>' + icon('close', 15) + '<span>删除敌人</span></button>'
        + '</div>'
        + '</div>';
    }

    function redrawHtml() {
      const ch = ensureSelection();
      if (!ch) return '';
      const genMode = ALL_MODES.indexOf(state.genMode) >= 0 ? state.genMode : 'normal';
      state.genMode = genMode;
      const modeTitle = MODE_LABEL[genMode];
      const lockedMode = isLockedMode(ch.name, genMode);
      const busy = hardBusy();
      const flowBusy = busy || !!state.preview;
      const hasEdit = editHasMode(ch.name, genMode);
      const paint = paintView();
      let atelierReady = false;
      try {
        atelierReady = !!(atelier && typeof atelier.ready === 'function' && atelier.ready(ch));
      } catch (e2) { atelierReady = false; }
      const missing = missingWearModes(ch);
      const targetFace = genMode === 'pixel'
        ? '<span class="st-target-face st-target-face-pix"><canvas class="st-pixel-canvas st-pixel-thumb" data-role="pixel-thumb" width="72" height="72" aria-label="' + esc(ch.name) + '当前像素小人"></canvas></span>'
        : '<span class="st-target-face">' + a.portrait({ name: ch.name, look: ch.look }, 'face', 'st-face') + '</span>';

      const errorHtml = state.error ? errorBoxHtml(state.errorTitle || '操作未完成', state.error) : '';

      let previewHtml = '';
      if (state.preview) {
        const p = state.preview;
        const pixelMode = p.mode === 'pixel';
        const sealed = !pixelMode && isLockedMode(p.name, p.mode);
        const canApply = !busy && (!pixelMode || !!p.pixelReady);
        let picHtml;
        if (pixelMode) {
          picHtml = '<div class="st-preview-pic st-preview-pic-pix"><canvas class="st-pixel-canvas" data-role="preview-canvas" width="180" height="240" aria-label="像素小人透明抠图预览"></canvas></div>';
        } else if (sealed) {
          picHtml = '<div class="st-preview-pic st-preview-sealed" role="img" aria-label="封存预览，不显示图片"><div class="st-sealed-seal">' + icon('lock', 48) + '<span>已封存 · 不显示预览图</span></div></div>';
        } else {
          picHtml = '<div class="st-preview-pic"><img data-role="preview-img" alt="重绘预览图"></div>';
        }
        const pixelStatus = pixelMode
          ? '<p class="st-pix-status' + (p.error ? ' is-error' : '') + '" data-role="preview-status">' + (p.pixelReady ? '透明抠图完成，可确认使用。' : (p.error ? '透明抠图未完成，暂不可使用。' : '正在校验并透明抠图…')) + '</p>'
          : '';
        const applyLabel = state.saving ? '保存中…' : (sealed ? '封存' : (pixelMode && !p.pixelReady ? (p.error ? '暂不可用' : '透明抠图中…') : '确认使用'));
        previewHtml = '<div class="st-preview' + (sealed ? ' is-sealed' : '') + '" data-role="preview">'
          + picHtml
          + '<div class="st-preview-info">'
          +   '<span class="st-kicker">' + (sealed ? '未解锁 · 封存预览' : '待确认预览') + '</span>'
          +   '<strong title="' + esc(p.name) + '">' + esc(p.name) + ' · ' + esc(MODE_LABEL[p.mode] || '完好') + '</strong>'
          +   '<p>' + esc(previewNote(p)) + '</p>'
          +   pixelStatus
          +   '<p class="st-preview-error" data-role="preview-error" role="alert"' + (p.error ? '' : ' hidden') + '>' + esc(p.error || '') + '</p>'
          +   '<div class="st-preview-actions">'
          +     '<button type="button" class="btn sea slim" data-action="apply-preview"' + (canApply ? '' : ' disabled') + '>' + applyLabel + '</button>'
          +     '<button type="button" class="st-ghost-btn" data-action="discard-preview"' + (busy ? ' disabled' : '') + '>' + (sealed ? '放弃' : '放弃预览') + '</button>'
          +   '</div>'
          + '</div>'
          + '</div>';
      }

      let modeCards = '';
      ALL_MODES.forEach(function (m) {
        const on = genMode === m;
        const locked = isLockedMode(ch.name, m);
        const note = locked ? '未解锁 · 可封存' : MODE_CARD_NOTE[m];
        const title = locked ? lockHint(m) + '；仍可先生成并封存' : ('生成' + MODE_LABEL[m] + '图');
        modeCards += '<button type="button" class="st-pick' + (on ? ' is-on' : '') + (locked ? ' is-locked' : '')
          + '" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" data-action="mode" data-source="right" data-mode="' + m + '"'
          + (busy ? ' disabled' : '') + ' title="' + esc(title) + '"><b>' + esc(MODE_SHORT[m]) + '</b><small>' + esc(note) + '</small></button>';
      });

      const genButton = state.generating
        ? '<span class="st-spin" aria-hidden="true"></span><span>' + (state.batch ? '补齐中…' : '绘制中…') + '</span>'
        : icon('fire', 20) + '<span>' + (genMode === 'pixel' ? '生成像素小人（1张）' : '生成' + esc(modeTitle) + '重绘（1张）') + '</span>';
      const genDisabled = flowBusy || !atelierReady;
      const batchDisabled = flowBusy || !atelierReady;
      const atelierHtml = atelier && typeof atelier.html === 'function' ? String(atelier.html(ch, genMode) || '') : '';
      const missingLabels = missing.map(function (m) { return MODE_LABEL[m] || m; }).join('、');
      const batchHint = missing.length
        ? '「补齐战损」还缺 ' + missing.length + ' 档（' + missingLabels + '），将逐张生成并保存，可随时停止。'
        : '四张战损图已齐全；改完提示词后点「重绘全部战损」可覆盖旧图。';

      return '<div class="st-redraw' + (ch.kind === 'foe' ? ' st-foe' : '') + '">'
        + '<div class="st-target">'
        +   targetFace
        +   '<div class="st-target-info">'
        +     '<span class="st-kicker">' + esc(charKindLabel(ch)) + ' · ' + esc(wearSummary(ch.name)) + '</span>'
        +     '<strong title="' + esc(ch.name) + '">' + esc(ch.name) + '</strong>'
        +   '</div>'
        +   '<div class="st-target-side">'
        +     (ch.kind === 'cast'
              ? '<button type="button" class="st-restore-btn" data-action="cast-rename"' + (flowBusy ? ' disabled' : '') + ' title="给内置角色改名：不删除内置角色；画册、角色偏好与存档里的队伍会同步改名">' + icon('gear', 15) + '<span>改名</span></button>'
              : '')
        +     (hasEdit
              ? '<span class="st-applied-tag">' + (lockedMode ? esc(modeTitle) + '已封存' : esc(modeTitle) + '已重绘') + '</span>'
                + '<button type="button" class="st-restore-btn" data-action="restore" data-mode="' + genMode + '"' + (busy ? ' disabled' : '') + ' title="恢复该档位的默认/备用外观（不影响其他档位）">' + icon('refresh', 15) + '<span>' + (genMode === 'pixel' ? '恢复备用' : '恢复默认') + '</span></button>'
              : '')
        +   '</div>'
        + '</div>'
        + foePanelHtml(ch, busy)
        + paintBlockHtml(genMode)
        + '<div class="st-step">'
        +   '<div class="st-step-head"><span class="st-step-no">1</span><span>选择重绘形态</span><span class="st-step-aside">' + (lockedMode ? '未解锁 · 可封存' : '每次生成一张') + '</span></div>'
        +   '<div class="st-mode-cards st-mode-cards-6 at-cards" role="radiogroup" aria-label="重绘形态">' + modeCards + '</div>'
        +   (lockedMode ? '<p class="st-inline-warn">' + icon('lock', 16) + '<span>' + esc(lockHint(genMode)) + '；可先生成并封存用于战斗，不显示预览图，也不会提前解锁图鉴。</span></p>' : '')
        + '</div>'
        + '<div class="st-step">'
        +   '<div class="st-step-head"><span class="st-step-no">2</span><span>外观与绘图设置</span><span class="st-step-aside">' + (lockedMode ? '封存不预览' : '确认后生效') + '</span></div>'
        +   atelierHtml
        + '</div>'
        + '<div class="st-gen-row">'
        +   '<button type="button" class="btn hot st-gen-btn" data-action="generate"' + (genDisabled ? ' disabled' : '') + ' aria-busy="' + (state.generating ? 'true' : 'false') + '>' + genButton + '</button>'
        +   '<button type="button" class="btn sea st-batch-btn" data-action="batch-wear"' + (batchDisabled ? ' disabled' : '') + ' title="只补 75%、50%、25%、0% 四档中缺失的图，不覆盖已有档位；未解锁档位仅封存、不预览" aria-label="补齐战损">' + icon('refresh', 18) + '<span>补齐战损</span></button>'
        +   '<button type="button" class="btn sea st-batch-btn st-reroll-btn" data-action="reroll-wear"' + (batchDisabled ? ' disabled' : '') + ' title="用当前外观词与各档提示词重新生成 75%、50%、25%、0% 四张战损图，覆盖旧图；未解锁档位仅封存、不预览" aria-label="重绘全部战损">' + icon('refresh', 18) + '<span>重绘全部战损</span></button>'
        +   '<p class="st-gen-note">' + esc(genNoteHtml(genMode)) + '</p>'
        + '</div>'
        + '<p class="st-batch-hint">' + esc(batchHint) + '</p>'
        + batchProgressHtml()
        + errorHtml
        + previewHtml
        + '</div>';
    }

    function importPageHtml() {
      const chars = customChars();
      const pages = Math.max(1, Math.ceil(chars.length / MANAGE_PAGE_SIZE));
      if (state.customPage > pages) state.customPage = pages;
      if (state.customPage < 1) state.customPage = 1;
      const start = (state.customPage - 1) * MANAGE_PAGE_SIZE;
      const pageItems = chars.slice(start, start + MANAGE_PAGE_SIZE);
      const busy = hardBusy();
      let listHtml = '';

      if (!pageItems.length) {
        listHtml = '<div class="st-manage-empty"><span>还没有导入角色。点击上方按钮读取名称和图片，再选择备用像素外形导入。</span></div>';
      } else {
        pageItems.forEach(function (ch, j) {
          const inTeam = isInTeam(ch.name);
          listHtml += '<div class="st-manage-row">'
            + '<span class="st-manage-face">' + a.portrait({ name: ch.name, look: ch.look }, 'face', 'st-face') + '</span>'
            + '<div class="st-manage-info"><strong title="' + esc(ch.name) + '">' + esc(ch.name) + '</strong><small>' + (inTeam ? '当前队伍中 · 不可移除' : '邻舍导入 · 可移除') + '</small></div>'
            + '<button type="button" class="st-remove-btn" data-action="remove-custom" data-idx="' + (start + j) + '"' + (inTeam || busy ? ' disabled' : '')
            + ' title="' + (inTeam ? '当前队伍中的角色不可移除' : '从画册移除此导入角色') + '">' + icon('close', 16) + '<span>移除</span></button>'
            + '</div>';
        });
      }

      let pagerHtml = '';
      if (pages > 1) {
        pagerHtml = '<div class="st-pager">'
          + '<button type="button" class="st-pager-btn" data-action="custom-page" data-dir="-1"' + (state.customPage <= 1 || busy ? ' disabled' : '') + '>' + icon('left', 16) + '<span>上一页</span></button>'
          + '<span class="st-pager-label">第 ' + state.customPage + ' / ' + pages + ' 页</span>'
          + '<button type="button" class="st-pager-btn" data-action="custom-page" data-dir="1"' + (state.customPage >= pages || busy ? ' disabled' : '') + '><span>下一页</span><span class="st-flip" aria-hidden="true">' + icon('left', 16) + '</span></button>'
          + '</div>';
      }

      const cta = state.loadingPeople
        ? '<span class="st-spin" aria-hidden="true"></span><span>正在读取邻舍角色…</span>'
        : icon('plus', 22) + '<span>从邻舍导入角色</span>';

      return '<div class="st-import-page">'
        + '<div class="st-import-head"><span class="st-kicker">邻舍角色</span><h3>导入成年原创角色</h3></div>'
        + '<div class="st-import-remind">' + icon('book', 20) + '<p><strong>读取范围提醒：</strong>点击后读取角色列表，导入所选角色的名称、图片地址和备用外形。首次选中时画室会读取人设外观与本机 LoRA 绑定，默认不调用 AI。仅限成年原创角色，名称不超过 12 字。</p></div>'
        + '<button type="button" class="btn hot st-import-cta" data-action="import-people"' + (busy || state.loadingPeople ? ' disabled' : '') + ' aria-busy="' + (state.loadingPeople ? 'true' : 'false') + '">' + cta + '</button>'
        + '<p class="st-import-cta-note">仅在你点击后读取；自动排除重名、过长名与已入队名。</p>'
        + (state.importError ? errorBoxHtml('读取或保存失败', state.importError) : '')
        + '<div class="st-divider"><span>已导入角色 ' + chars.length + ' 人</span></div>'
        + '<div class="st-manage-list">' + listHtml + '</div>'
        + pagerHtml
        + '</div>';
    }

    function renderDesk() {
      if (!state.alive) return;
      const customCount = customChars().length;
      reg.dtabs.innerHTML = ''
        + '<button type="button" class="st-dtab' + (state.tab === 'redraw' ? ' is-on' : '') + '" role="tab" aria-selected="' + (state.tab === 'redraw' ? 'true' : 'false') + '" data-action="tab" data-tab="redraw">' + icon('wings', 20) + '<span>重绘工坊</span></button>'
        + '<button type="button" class="st-dtab' + (state.tab === 'import' ? ' is-on' : '') + '" role="tab" aria-selected="' + (state.tab === 'import' ? 'true' : 'false') + '" data-action="tab" data-tab="import">' + icon('plus', 20) + '<span>邻舍导入</span><span class="st-tab-count">' + customCount + '</span></button>';

      if (state.tab === 'import') {
        reg.dbody.innerHTML = importPageHtml();
        return;
      }

      reg.dbody.innerHTML = redrawHtml();
      if (state.preview && state.preview.url && state.preview.mode !== 'pixel' && !isLockedMode(state.preview.name, state.preview.mode)) {
        const img = reg.dbody.querySelector('[data-role="preview-img"]');
        if (img) img.src = state.preview.url;
      }
      if (atelier && typeof atelier.after === 'function') atelier.after();
      mountDeskPixels();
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
      if (mode === 'normal' || mode === 'pixel') return;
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

    async function handleGenerate() {
      if (hardBusy()) return;
      if (state.loadingPeople) {
        toast('邻舍角色读取中，请稍候');
        return;
      }
      if (state.preview) {
        toast('请先确认或放弃当前预览');
        return;
      }
      const ch = ensureSelection();
      if (!ch) return;
      const mode = ALL_MODES.indexOf(state.genMode) >= 0 ? state.genMode : 'normal';
      if (!hostOnline()) {
        state.error = offlineError('连接 ComfyUI 重绘');
        state.errorTitle = '无法重绘';
        renderHeaderStatus();
        renderDesk();
        scrollDeskBottom();
        toast('当前离线，画册仍可正常浏览');
        return;
      }
      const host = W.Host;
      if (!host || typeof host.image !== 'function') {
        state.error = 'ComfyUI 重绘接口不可用，画册仍可正常浏览。';
        state.errorTitle = '无法重绘';
        renderDesk();
        scrollDeskBottom();
        toast('ComfyUI 重绘接口不可用');
        return;
      }
      const paint = paintForRequest();
      if (!paint.ok) {
        state.error = paint.message;
        state.errorTitle = '端口不合法';
        renderDesk();
        const portEl = reg.dbody.querySelector('input[data-paint="port"]');
        if (portEl && typeof portEl.focus === 'function') {
          try { portEl.focus(); } catch (e) { /* focus is optional */ }
        }
        toast('端口不合法，请填写 1024–65535 之间的整数');
        return;
      }

      let req;
      try {
        req = atelier.request(ch, mode);
      } catch (reqErr) {
        state.error = errorText(reqErr, '外观词或绘图设置尚未就绪，请检查后再生成。');
        state.errorTitle = '无法生成';
        renderDesk();
        scrollDeskBottom();
        toast('无法生成，请查看重绘工坊提示');
        return;
      }
      if (!req || typeof req.prompt !== 'string' || !req.prompt.trim()) {
        state.error = '外观词为空，请补全外观描述后再生成。';
        state.errorTitle = '无法生成';
        renderDesk();
        scrollDeskBottom();
        toast('外观词为空，无法生成');
        return;
      }

      const lockedMode = isLockedMode(ch.name, mode);
      const token = ++state.reqToken;
      const target = { name: ch.name, mode: mode, paintMode: paint.mode };
      state.generating = true;
      state.error = '';
      state.errorTitle = '';
      play('tap');
      renderDesk();

      let phase = 'image';
      try {
        const raw = await host.image(a.profile, a.r || null, req.prompt, req.negative, mode, {
          loras: req.loras,
          seed: req.seed,
          receipt: true
        });
        if (!state.alive || token !== state.reqToken) return;
        const receipt = normalizeReceipt(raw, req.seed);
        const safeUrl = safeHostUrl(receipt.url);
        if (!safeUrl) throw new Error('生成结果未返回有效的图片地址。');
        receipt.url = safeUrl;
        try {
          if (atelier && typeof atelier.receipt === 'function') atelier.receipt(ch, receipt);
        } catch (receiptErr) { /* receipt display must not block the generated image */ }
        if (mode === 'pixel') {
          phase = 'pixel';
          const pixel = W.Pixel;
          if (!pixel || typeof pixel.load !== 'function') throw new Error('像素小人组件不可用，原画未改变，请稍后重试。');
          const loaded = await pixel.load(safeUrl);
          if (!state.alive || token !== state.reqToken) return;
          if (loaded === false || loaded === null || (loaded && typeof loaded === 'object' && loaded.ok === false)) {
            throw new Error('像素图加载失败，原画未改变，请重新生成。');
          }
        }
        state.generating = false;
        state.error = '';
        state.errorTitle = '';
        state.preview = {
          name: target.name,
          mode: target.mode,
          url: safeUrl,
          error: '',
          pixelReady: mode !== 'pixel',
          paintMode: target.paintMode,
          mountToken: 0,
          mountFailed: false
        };
        if (mode !== 'pixel') renderGallery();
        renderDesk();
        scrollDeskBottom();
        if (mode === 'pixel' && state.preview && state.preview.mountFailed) {
          return;
        }
        play('choose');
        if (mode === 'pixel') {
          toast('像素小人已加载，正在抠图预览；确认后才会应用');
        } else if (lockedMode) {
          toast('已生成' + MODE_LABEL[mode] + '图；未解锁仅封存，不显示预览');
        } else if (target.paintMode === 'host') {
          toast('重绘完成，已归档到邻舍相册；请预览并确认使用');
        } else {
          toast('重绘完成，成片随游戏存档；请预览并确认使用');
        }
      } catch (err) {
        if (!state.alive || token !== state.reqToken) return;
        state.generating = false;
        state.error = errorText(err, phase === 'pixel' ? '像素处理失败，原画未改变，请重试。' : '重绘失败，请检查 ComfyUI 配置后重试。');
        state.errorTitle = phase === 'pixel' ? '像素处理失败' : '重绘失败';
        renderHeaderStatus();
        renderDesk();
        scrollDeskBottom();
        toast(phase === 'pixel' ? '像素处理失败，原画未改变' : '重绘失败，请查看重绘工坊提示');
      }
    }

    async function handleApplyPreview() {
      if (state.saving || state.generating || opPending()) return;
      const pending = state.preview;
      if (!pending) return;
      const target = findChar(pending.name);
      if (!target) {
        state.preview = null;
        state.error = '目标角色已不在画册中，本次预览已取消。';
        state.errorTitle = '无法应用';
        renderAll();
        scrollDeskBottom();
        toast('目标角色已不在画册中');
        return;
      }
      if (pending.mode === 'pixel' && !pending.pixelReady) {
        pending.error = '像素透明抠图尚未完成，暂不能应用；原画未改变。';
        renderDesk();
        scrollDeskBottom();
        return;
      }

      const sealedNow = pending.mode !== 'pixel' && isLockedMode(target.name, pending.mode);
      state.saving = true;
      pending.error = '';
      play('tap');
      renderDesk();

      const profile = a.profile;
      const prevEdits = cloneJson(Array.isArray(profile.edits) ? profile.edits : []);
      profile.edits = buildEditsWithMode(profile.edits, target.name, pending.mode, pending.url);

      const saved = await trySave();
      if (!saved.ok) {
        profile.edits = prevEdits;
        state.saving = false;
        pending.error = (saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '预览尚未应用，请检查存档连接后重试。';
        if (!state.alive) return;
        renderAll();
        scrollDeskBottom();
        toast('应用失败：存档未保存');
        return;
      }

      state.saving = false;
      if (!state.alive) return;
      state.preview = null;
      state.error = '';
      state.errorTitle = '';
      if (state.sel === target.name) {
        state.mode = pending.mode;
        state.genMode = pending.mode;
      }
      play('merge');
      renderAll();
      scrollDeskBottom();
      toast(pending.mode === 'pixel'
        ? '已将「' + esc(target.name) + '」的像素小人应用并保存，上战场自动使用'
        : (sealedNow
          ? '已将「' + esc(target.name) + '」的' + MODE_LABEL[pending.mode] + '图封存并保存，战斗中达到该档位时使用'
          : '已将「' + esc(target.name) + '」的' + MODE_LABEL[pending.mode] + '重绘应用并保存'));
    }

    function handleDiscardPreview() {
      if (state.saving || state.generating || opPending()) return;
      if (!state.preview) return;
      state.preview = null;
      play('drop');
      renderGallery();
      renderDesk();
      scrollDeskBottom();
      toast('已放弃本次预览，当前立绘未改变');
    }

    async function handleRestore(modeArg) {
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      const ch = ensureSelection();
      if (!ch) return;
      const mode = ALL_MODES.indexOf(modeArg) >= 0 ? modeArg : 'normal';
      if (!editHasMode(ch.name, mode)) {
        toast('当前形态没有可恢复的重绘覆盖');
        return;
      }
      const targetModeText = restoreTargetText(mode, ch);
      let confirmed = false;
      try {
        confirmed = await a.confirm(
          mode === 'pixel' ? '恢复备用像素外形' : '恢复默认立绘',
          '将移除「' + esc(ch.name) + '」的' + MODE_LABEL[mode] + '覆盖，恢复为' + targetModeText + '；不会影响其他形态的覆盖。已生成的图片不会被删除。',
          mode === 'pixel' ? '恢复备用' : '恢复默认'
        );
      } catch (e) {
        confirmed = false;
      }
      if (!state.alive || !confirmed) return;
      if (hardBusy()) return;
      const target = findChar(ch.name);
      if (!target || !editHasMode(target.name, mode)) return;

      state.saving = true;
      state.error = '';
      state.errorTitle = '';
      play('tap');
      renderDesk();

      const profile = a.profile;
      const prevEdits = cloneJson(Array.isArray(profile.edits) ? profile.edits : []);
      const current = Array.isArray(profile.edits) ? profile.edits : [];
      const next = [];
      let handled = false;
      current.forEach(function (entry) {
        if (entry && typeof entry.name === 'string' && nameKey(entry.name) === nameKey(target.name)) {
          if (handled) return;
          handled = true;
          const copy = editEntryWithModes(target.name, entry);
          copy[mode] = '';
          if (editEntryHasAny(copy)) next.push(copy);
        } else if (entry) {
          next.push(entry);
        }
      });
      profile.edits = next;

      const saved = await trySave();
      if (!saved.ok) {
        profile.edits = prevEdits;
        state.saving = false;
        if (!state.alive) return;
        state.error = (saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '未能恢复默认/备用外观，请重试。';
        state.errorTitle = '恢复失败';
        renderAll();
        scrollDeskBottom();
        toast('恢复失败：存档未保存');
        return;
      }

      state.saving = false;
      if (!state.alive) return;
      state.error = '';
      state.errorTitle = '';
      play('switch');
      renderAll();
      scrollDeskBottom();
      toast(mode === 'pixel'
        ? '已恢复「' + esc(target.name) + '」的像素小人备用外形'
        : '已恢复「' + esc(target.name) + '」的' + MODE_LABEL[mode] + '默认立绘');
    }

    async function runBatchAll(batch) {
      const token = batch.token;
      const host = W.Host;
      try {
        for (let i = 0; i < batch.jobs.length; i += 1) {
          if (!state.alive || token !== state.batchToken) return;
          if (batch.stopRequested) break;
          const job = batch.jobs[i];
          const target = findChar(job.name);
          if (!target) throw new Error('「' + job.name + '」已不在画册中，已停止补齐。');
          if (hasModeImage(target, job.mode)) continue;
          batch.current = job.name + ' · ' + (MODE_LABEL[job.mode] || job.mode);
          batch.index = i + 1;
          renderDesk();
          scrollDeskBottom();
          let req;
          try {
            req = atelier.request(target, job.mode);
          } catch (reqErr) {
            throw new Error('「' + job.name + ' · ' + (MODE_LABEL[job.mode] || job.mode) + '」准备失败：' + errorText(reqErr, '外观词或绘图设置尚未就绪'));
          }
          if (!req || typeof req.prompt !== 'string' || !req.prompt.trim()) {
            throw new Error('「' + job.name + '」外观词为空，已停止补齐。');
          }
          const raw = await host.image(a.profile, a.r || null, req.prompt, req.negative, job.mode, {
            loras: req.loras,
            seed: req.seed,
            receipt: true
          });
          if (!state.alive || token !== state.batchToken) return;
          const receipt = normalizeReceipt(raw, req.seed);
          const safeUrl = safeHostUrl(receipt.url);
          if (!safeUrl) throw new Error('生成结果未返回有效的图片地址，已停止补齐。');
          receipt.url = safeUrl;
          try {
            if (atelier && typeof atelier.receipt === 'function') atelier.receipt(target, receipt);
          } catch (receiptErr) { /* receipt display must not block saving */ }
          if (job.mode === 'pixel' && W.Pixel && typeof W.Pixel.load === 'function') {
            let pixelOk = false;
            try { pixelOk = !!(await W.Pixel.load(safeUrl)); } catch (pixErr) { pixelOk = false; }
            if (!state.alive || token !== state.batchToken) return;
            if (!pixelOk) throw new Error('「' + job.name + '」像素图加载失败，原像素未改变，已停止补齐。');
          }
          const now = findChar(job.name);
          if (!now) throw new Error('「' + job.name + '」已不在画册中，已停止补齐。');
          const profile = a.profile;
          const prevEdits = cloneJson(Array.isArray(profile.edits) ? profile.edits : []);
          profile.edits = buildEditsWithMode(profile.edits, now.name, job.mode, safeUrl);
          state.saving = true;
          let saved;
          try {
            saved = await trySave();
          } catch (saveErr) {
            saved = { ok: false, msg: errorText(saveErr, '') };
          } finally {
            state.saving = false;
          }
          if (!saved.ok) {
            profile.edits = prevEdits;
            throw new Error((saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '当前张未写入，此前已保存的图不受影响。');
          }
          if (!state.alive || token !== state.batchToken) return;
          batch.saved += 1;
        }

        if (!state.alive || token !== state.batchToken) return;
        const stoppedEarly = batch.stopRequested && batch.saved < batch.total;
        state.generating = false;
        state.batch = null;
        state.error = '';
        state.errorTitle = '';
        play('merge');
        renderHeaderStatus();
        renderAll();
        scrollDeskBottom();
        if (!state.alive) return;
        toast(stoppedEarly
          ? '已停止补齐缺失立绘：本次保存 ' + batch.saved + '/' + batch.total + ' 张，可稍后重试'
          : '已补齐缺失立绘 ' + batch.saved + ' 张并保存');
      } catch (err) {
        if (token !== state.batchToken) return;
        state.generating = false;
        state.batch = null;
        if (!state.alive) return;
        state.error = errorText(err, '一键补齐中断，已保存的图不受影响，可稍后重试。');
        state.errorTitle = '一键补齐未完成';
        renderHeaderStatus();
        renderAll();
        scrollDeskBottom();
        if (!state.alive) return;
        toast('一键补齐中断，已保存 ' + batch.saved + ' 张，可稍后重试');
      }
    }

    async function handleBatchAll() {
      if (hardBusy()) { toast('当前操作进行中，请稍候'); return; }
      if (state.preview) { toast('请先确认或放弃当前预览'); return; }
      const jobs = allMissingJobs();
      if (!jobs.length) { toast('画册里所有角色的立绘都已齐全'); return; }
      if (!hostOnline()) {
        state.error = offlineError('连接 ComfyUI 一键补齐立绘');
        state.errorTitle = '无法补齐缺失立绘';
        renderHeaderStatus();
        renderDesk();
        scrollDeskBottom();
        toast('当前离线，画册仍可正常浏览');
        return;
      }
      const host = W.Host;
      if (!host || typeof host.image !== 'function') {
        state.error = 'ComfyUI 重绘接口不可用，画册仍可正常浏览。';
        state.errorTitle = '无法补齐缺失立绘';
        renderDesk();
        scrollDeskBottom();
        toast('ComfyUI 重绘接口不可用');
        return;
      }
      const paint = paintForRequest();
      if (!paint.ok) {
        state.error = paint.message;
        state.errorTitle = '端口不合法';
        renderDesk();
        toast('端口不合法，请填写 1024–65535 之间的整数');
        return;
      }
      const names = [];
      const seen = {};
      jobs.forEach(function (job) {
        if (!seen[job.name]) { seen[job.name] = true; names.push(job.name); }
      });
      const skipped = [];
      let usableJobs = jobs;
      if (atelier && typeof atelier.prepare === 'function' && typeof atelier.check === 'function') {
        state.saving = true;
        try {
          for (let i = 0; i < names.length; i += 1) {
            const ch = findChar(names[i]);
            if (!ch) { skipped.push(names[i] + '（已不在画册中）'); continue; }
            try { await atelier.prepare(ch); } catch (prepErr) { /* 读取失败留给 check 判定 */ }
            if (!state.alive) return;
          }
          const readyNames = {};
          for (let i = 0; i < names.length; i += 1) {
            const ch = findChar(names[i]);
            if (!ch) continue;
            let firstMode = 'normal';
            for (let j = 0; j < jobs.length; j += 1) {
              if (jobs[j].name === names[i]) { firstMode = jobs[j].mode; break; }
            }
            const verdict = atelier.check(ch, firstMode);
            if (verdict && verdict.ok) readyNames[names[i]] = true;
            else skipped.push(names[i] + '（' + ((verdict && verdict.reason) || '外观词或绘图设置尚未就绪') + '）');
          }
          usableJobs = jobs.filter(function (job) { return readyNames[job.name] === true; });
        } finally {
          state.saving = false;
        }
        if (!state.alive) return;
      }
      if (!usableJobs.length) {
        state.error = '以下角色暂不能补齐：' + skipped.join('；') + '。请先填写外观词或修正设置后重试。';
        state.errorTitle = '无法补齐缺失立绘';
        renderDesk();
        scrollDeskBottom();
        toast('没有可补齐的立绘，请先填写外观词或修正设置');
        return;
      }
      let message = '将检查画册里 ' + names.length + ' 位角色，为缺失的立绘档位逐张生成并保存，共 ' + usableJobs.length + ' 张（完好、轻损、战损、重损、倒地、像素小人）。不会覆盖已有立绘，未解锁档位仅封存、不显示预览图；点「停止后续」后会在完成当前张时停止。是否继续？';
      if (skipped.length) {
        message += ' 以下 ' + skipped.length + ' 位暂不能补齐，将跳过：' + skipped.slice(0, 6).join('；') + (skipped.length > 6 ? '…' : '') + '。';
      }
      let confirmed = false;
      try {
        confirmed = await a.confirm('一键补齐缺失立绘', message, '开始补齐（' + usableJobs.length + ' 张）');
      } catch (e) {
        confirmed = false;
      }
      if (!state.alive) return;
      if (!confirmed) return;
      if (hardBusy()) { toast('当前操作进行中，请稍候'); return; }
      state.tab = 'redraw';
      state.error = '';
      state.errorTitle = '';
      const batch = {
        token: ++state.batchToken,
        all: true,
        jobs: usableJobs,
        current: usableJobs[0].name + ' · ' + (MODE_LABEL[usableJobs[0].mode] || usableJobs[0].mode),
        index: 1,
        total: usableJobs.length,
        saved: 0,
        stopRequested: false,
        active: true,
        overwrite: false
      };
      state.batch = batch;
      state.generating = true;
      play('tap');
      renderHeaderStatus();
      renderAll();
      scrollDeskBottom();
      runBatchAll(batch);
    }

    function handleBatchStop() {
      if (!state.batch || !state.batch.active || state.batch.stopRequested) return;
      state.batch.stopRequested = true;
      play('tap');
      renderDesk();
      scrollDeskBottom();
      toast('将在当前这一张完成后停止后续');
    }

    async function runBatch(batch) {
      const token = batch.token;
      const name = batch.name;
      const host = W.Host;
      try {
        for (let i = 0; i < batch.modes.length; i += 1) {
          if (!state.alive || token !== state.batchToken) return;
          if (batch.stopRequested) break;
          const mode = batch.modes[i];
          const target = findChar(name);
          if (!target) throw new Error('目标角色已不在画册中，补齐已停止。');
          if (!batch.overwrite && missingWearModes(target).indexOf(mode) < 0) continue;
          batch.current = mode;
          batch.index = i + 1;
          renderDesk();
          scrollDeskBottom();

          let req;
          try {
            req = atelier.request(target, mode);
          } catch (reqErr) {
            throw new Error(errorText(reqErr, '外观词或绘图设置尚未就绪，无法补齐战损。'));
          }
          if (!req || typeof req.prompt !== 'string' || !req.prompt.trim()) {
            throw new Error('外观词为空，无法补齐战损。');
          }
          const seedToUse = batch.seed > 0 ? batch.seed : req.seed;
          let raw;
          try {
            raw = await host.image(a.profile, a.r || null, req.prompt, req.negative, mode, {
              loras: req.loras,
              seed: seedToUse,
              receipt: true
            });
          } catch (imgErr) {
            throw new Error(errorText(imgErr, '生成失败，已停止补齐。'));
          }
          if (!state.alive || token !== state.batchToken) return;
          const receipt = normalizeReceipt(raw, seedToUse);
          const safeUrl = safeHostUrl(receipt.url);
          if (!safeUrl) throw new Error('生成结果未返回有效的图片地址，已停止补齐。');
          receipt.url = safeUrl;
          if (!(batch.seed > 0) && receipt.seed > 0) batch.seed = receipt.seed;
          try {
            if (atelier && typeof atelier.receipt === 'function') atelier.receipt(target, receipt);
          } catch (receiptErr) { /* receipt display must not block saving */ }

          const now = findChar(name);
          if (!now) throw new Error('目标角色已不在画册中，补齐已停止。');
          const profile = a.profile;
          const prevEdits = cloneJson(Array.isArray(profile.edits) ? profile.edits : []);
          profile.edits = buildEditsWithMode(profile.edits, now.name, mode, safeUrl);
          state.saving = true;
          let saved;
          try {
            saved = await trySave();
          } catch (saveErr) {
            saved = { ok: false, msg: errorText(saveErr, '') };
          } finally {
            state.saving = false;
          }
          if (!saved.ok) {
            profile.edits = prevEdits;
            throw new Error((saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '当前张未写入，此前已保存的图不受影响。');
          }
          if (!state.alive || token !== state.batchToken) return;
          batch.saved += 1;
        }

        if (!state.alive || token !== state.batchToken) return;
        const stoppedEarly = batch.stopRequested && batch.saved < batch.total;
        state.generating = false;
        state.batch = null;
        state.error = '';
        state.errorTitle = '';
        play('merge');
        renderHeaderStatus();
        renderAll();
        scrollDeskBottom();
        if (!state.alive) return;
        const verb = batch.overwrite ? '重绘' : '补齐';
        toast(stoppedEarly
          ? '已停止' + verb + '：本次保存 ' + batch.saved + '/' + batch.total + ' 张，可稍后重试'
          : '已' + verb + '「' + esc(name) + '」战损图 ' + batch.saved + ' 张并保存');
      } catch (err) {
        if (token !== state.batchToken) return;
        state.generating = false;
        state.batch = null;
        if (!state.alive) return;
        state.error = errorText(err, '补齐战损失败，已保存的图不受影响，可稍后重试。');
        state.errorTitle = '补齐战损未完成';
        renderHeaderStatus();
        renderAll();
        scrollDeskBottom();
        toast('补齐战损中断，已保存 ' + batch.saved + ' 张，可稍后重试');
      }
    }

    async function handleBatchWear() {
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      if (state.preview) {
        toast('请先确认或放弃当前预览');
        return;
      }
      const ch = ensureSelection();
      if (!ch) return;
      const missing = missingWearModes(ch);
      if (!missing.length) {
        toast('「' + esc(ch.name) + '」四张战损图已齐全，无需补齐');
        return;
      }
      if (!hostOnline()) {
        state.error = offlineError('连接 ComfyUI 补齐战损');
        state.errorTitle = '无法补齐战损';
        renderHeaderStatus();
        renderDesk();
        scrollDeskBottom();
        toast('当前离线，画册仍可正常浏览');
        return;
      }
      const host = W.Host;
      if (!host || typeof host.image !== 'function') {
        state.error = 'ComfyUI 重绘接口不可用，画册仍可正常浏览。';
        state.errorTitle = '无法补齐战损';
        renderDesk();
        scrollDeskBottom();
        toast('ComfyUI 重绘接口不可用');
        return;
      }
      const paint = paintForRequest();
      if (!paint.ok) {
        state.error = paint.message;
        state.errorTitle = '端口不合法';
        renderDesk();
        const portEl = reg.dbody.querySelector('input[data-paint="port"]');
        if (portEl && typeof portEl.focus === 'function') {
          try { portEl.focus(); } catch (e) { /* focus is optional */ }
        }
        toast('端口不合法，请填写 1024–65535 之间的整数');
        return;
      }

      const name = ch.name;
      const labels = missing.map(function (m) { return MODE_LABEL[m] || m; }).join('、');
      const lockCount = missing.filter(function (m) { return isLockedMode(name, m); }).length;
      let message = '将为「' + esc(name) + '」补齐 ' + missing.length + ' 张战损图（' + esc(labels) + '）；已有档位不覆盖。';
      if (lockCount > 0) {
        message += '其中 ' + lockCount + ' 档未解锁：生成后仅封存，不预览，也不提前解锁图鉴。';
      }
      message += '将逐张生成并保存，可随时停止；失败会保留已存图片，重试自动跳过已有档位。';

      let confirmed = false;
      try {
        confirmed = await a.confirm('补齐战损', message, '开始补齐（' + missing.length + ' 张）');
      } catch (e) {
        confirmed = false;
      }
      if (!state.alive || !confirmed) return;
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      if (state.preview) {
        toast('请先确认或放弃当前预览');
        return;
      }
      const target = findChar(name);
      if (!target) return;
      const freshMissing = missingWearModes(target);
      if (!freshMissing.length) {
        toast('四张战损图已齐全，无需补齐');
        return;
      }

      const token = ++state.batchToken;
      const batch = {
        token: token,
        name: target.name,
        modes: freshMissing,
        current: freshMissing[0],
        index: 1,
        total: freshMissing.length,
        saved: 0,
        seed: 0,
        stopRequested: false,
        active: true,
        overwrite: false
      };
      state.batch = batch;
      state.generating = true;
      state.error = '';
      state.errorTitle = '';
      play('tap');
      renderDesk();
      scrollDeskBottom();
      runBatch(batch);
    }

    async function handleRerollWear() {
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      if (state.preview) {
        toast('请先确认或放弃当前预览');
        return;
      }
      const ch = ensureSelection();
      if (!ch) return;
      if (!hostOnline()) {
        state.error = offlineError('连接 ComfyUI 重绘战损');
        state.errorTitle = '无法重绘战损';
        renderHeaderStatus();
        renderDesk();
        scrollDeskBottom();
        toast('当前离线，画册仍可正常浏览');
        return;
      }
      const host = W.Host;
      if (!host || typeof host.image !== 'function') {
        state.error = 'ComfyUI 重绘接口不可用，画册仍可正常浏览。';
        state.errorTitle = '无法重绘战损';
        renderDesk();
        scrollDeskBottom();
        toast('ComfyUI 重绘接口不可用');
        return;
      }
      const paint = paintForRequest();
      if (!paint.ok) {
        state.error = paint.message;
        state.errorTitle = '端口不合法';
        renderDesk();
        toast('端口不合法，请填写 1024–65535 之间的整数');
        return;
      }

      const name = ch.name;
      const modes = WEAR_FILL_MODES.slice();
      const labels = modes.map(function (m) { return MODE_LABEL[m] || m; }).join('、');
      const lockCount = modes.filter(function (m) { return isLockedMode(name, m); }).length;
      let message = '将用「' + esc(name) + '」当前的外观词、体型词与各档提示词，重新生成 ' + modes.length + ' 张战损图（' + esc(labels) + '），并覆盖已有旧图。';
      if (lockCount > 0) {
        message += '其中 ' + lockCount + ' 档未解锁：生成后仅封存，不预览，也不提前解锁图鉴。';
      }
      message += '将逐张生成并保存，可随时停止；失败会保留已存图片。';

      let confirmed = false;
      try {
        confirmed = await a.confirm('重绘全部战损', message, '开始重绘（' + modes.length + ' 张）');
      } catch (e) {
        confirmed = false;
      }
      if (!state.alive || !confirmed) return;
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      if (state.preview) {
        toast('请先确认或放弃当前预览');
        return;
      }
      const target = findChar(name);
      if (!target) return;

      const token = ++state.batchToken;
      const batch = {
        token: token,
        name: target.name,
        modes: modes,
        current: modes[0],
        index: 1,
        total: modes.length,
        saved: 0,
        seed: 0,
        stopRequested: false,
        active: true,
        overwrite: true
      };
      state.batch = batch;
      state.generating = true;
      state.error = '';
      state.errorTitle = '';
      play('tap');
      renderDesk();
      scrollDeskBottom();
      runBatch(batch);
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
      if (state.preview && state.preview.name === fresh.name) state.preview = null;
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

    function foeEntryIndex(name) {
      const list = a.profile && Array.isArray(a.profile.custom) ? a.profile.custom : [];
      const key = nameKey(name);
      for (let i = 0; i < list.length; i += 1) {
        const e = list[i];
        if (e && e.foe === true && typeof e.name === 'string' && nameKey(e.name) === key) return i;
      }
      return -1;
    }

    function validateFoeName(name, ignoreName) {
      const clean = String(name || '').trim();
      if (!clean) return '先给敌人起个名字。';
      if (Array.from(clean).length > MAX_NAME_LEN) return '敌人名称不能超过 ' + MAX_NAME_LEN + ' 字。';
      const key = nameKey(clean);
      if (ignoreName && nameKey(ignoreName) === key) return '';
      const list = allChars();
      for (let i = 0; i < list.length; i += 1) {
        if (nameKey(list[i].name) === key) return '画册里已经有同名角色或敌人了，换一个名字。';
      }
      if (teamKeys()[key]) return '这个名字正被你当前的队伍使用，换一个名字。';
      return '';
    }

    function nextFoeLook() {
      const used = Object.create(null);
      foeChars().forEach(function (c) { used[c.look] = true; });
      for (let i = 6; i <= 11; i += 1) {
        if (!used[i]) return i;
      }
      return 6;
    }

    function validateCastName(name, look, ignoreName) {
      const clean = String(name || '').trim();
      if (!clean) return '先给角色起个名字。';
      if (Array.from(clean).length > MAX_NAME_LEN) return '角色名称不能超过 ' + MAX_NAME_LEN + ' 字。';
      const key = nameKey(clean);
      if (!key) return '角色名称无效。';
      if (ignoreName && nameKey(ignoreName) === key) return '';
      const ignoreKey = ignoreName ? nameKey(ignoreName) : '';
      const list = allChars();
      for (let i = 0; i < list.length; i += 1) {
        const item = list[i];
        if (item && item.kind === 'cast' && Number(item.look) === Number(look)) continue;
        if (item && nameKey(item.name) === key) return '画册里已经有同名角色或敌人了，换一个名字。';
      }
      if (teamKeys()[key] && key !== ignoreKey) return '这个名字正被你当前的队伍使用，换一个名字。';
      return '';
    }

    function renameEntriesKey(list, oldName, newName) {
      const oldKey = nameKey(oldName);
      return (Array.isArray(list) ? list : []).map(function (entry) {
        if (entry && typeof entry.name === 'string' && nameKey(entry.name) === oldKey) {
          return Object.assign({}, entry, { name: newName });
        }
        return entry;
      });
    }

    const CAST_NAME_MARKS = ['·甲', '·乙', '·丙', '·丁', '·戊', '·己', '·庚', '·辛', '·青', '·赤', '·霜', '·焰', '·潮', '·雷', '·影', '·星', '·铁', '·雾', '·疾', '·重', '·先锋', '·后卫', '·左翼', '·右翼'];

    function castRunSuffix(name, oldName) {
      const n = String(name || '').trim();
      const o = String(oldName || '').trim();
      if (!n || !o) return null;
      if (nameKey(n) === nameKey(o)) return '';
      if (n.length <= o.length) return null;
      if (n.toLowerCase().slice(0, o.length) !== o.toLowerCase()) return null;
      const rest = n.slice(o.length);
      if (/^·\d+$/.test(rest)) return rest;
      if (CAST_NAME_MARKS.indexOf(rest) >= 0) return rest;
      return null;
    }

    function renameRunName(name, oldName, newName) {
      const suffix = castRunSuffix(name, oldName);
      if (suffix === null) return name;
      return newName + suffix;
    }

    function renameNodeEnemies(node, oldName, newName) {
      if (!node || typeof node !== 'object' || Array.isArray(node)) return;
      if (Array.isArray(node.enemies)) {
        for (let i = 0; i < node.enemies.length; i += 1) {
          const e = node.enemies[i];
          if (e && typeof e.name === 'string') e.name = renameRunName(e.name, oldName, newName);
        }
      }
      if (typeof node.name === 'string') node.name = renameRunName(node.name, oldName, newName);
    }

    // 只改“确定属于该内置角色身份”的引用，不碰 step、技能、物品与节点 id。
    function renameRunIdentity(r, oldName, newName) {
      if (!r || typeof r !== 'object' || Array.isArray(r)) return;
      const oldKey = nameKey(oldName);
      if (Array.isArray(r.team)) {
        for (let i = 0; i < r.team.length; i += 1) {
          const p = r.team[i];
          if (p && typeof p.name === 'string' && nameKey(p.name) === oldKey) p.name = newName;
        }
      }
      if (Array.isArray(r.usedNames)) {
        for (let i = 0; i < r.usedNames.length; i += 1) {
          if (typeof r.usedNames[i] === 'string') r.usedNames[i] = renameRunName(r.usedNames[i], oldName, newName);
        }
      }
      if (Array.isArray(r.route)) {
        for (let i = 0; i < r.route.length; i += 1) {
          const layer = r.route[i];
          if (Array.isArray(layer)) {
            for (let j = 0; j < layer.length; j += 1) renameNodeEnemies(layer[j], oldName, newName);
          } else {
            renameNodeEnemies(layer, oldName, newName);
          }
        }
      }
      if (r.node && typeof r.node === 'object') renameNodeEnemies(r.node, oldName, newName);
      if (r.last && typeof r.last === 'object' && typeof r.last.name === 'string') {
        r.last.name = renameRunName(r.last.name, oldName, newName);
      }
      if (Array.isArray(r.history)) {
        for (let i = 0; i < r.history.length; i += 1) {
          const h = r.history[i];
          if (h && typeof h.name === 'string') h.name = renameRunName(h.name, oldName, newName);
        }
      }
      const b = r.battle;
      if (b && typeof b === 'object' && !Array.isArray(b)) {
        const idMap = Object.create(null);
        if (Array.isArray(b.units)) {
          for (let i = 0; i < b.units.length; i += 1) {
            const u = b.units[i];
            if (!u || typeof u !== 'object') continue;
            if (typeof u.name === 'string') u.name = renameRunName(u.name, oldName, newName);
            if (typeof u.id === 'string') {
              const mapped = renameRunName(u.id, oldName, newName);
              if (mapped !== u.id) {
                idMap[u.id] = mapped;
                u.id = mapped;
              }
            }
          }
        }
        const mapId = function (v) { return typeof v === 'string' && idMap[v] ? idMap[v] : v; };
        if (typeof b.active === 'string') b.active = mapId(b.active);
        if (Array.isArray(b.extraQueue)) {
          for (let i = 0; i < b.extraQueue.length; i += 1) b.extraQueue[i] = mapId(b.extraQueue[i]);
        }
        if (Array.isArray(b.units)) {
          for (let i = 0; i < b.units.length; i += 1) {
            const u = b.units[i];
            if (u && typeof u.guardedBy === 'string') u.guardedBy = mapId(u.guardedBy);
          }
        }
      }
    }

    function handleCastRename() {
      if (hardBusy() || state.preview) { toast('当前操作进行中，请先确认或放弃当前预览'); return; }
      const ch = ensureSelection();
      if (!ch || ch.kind !== 'cast') { toast('请先选中一个内置角色'); return; }
      const oldName = ch.name;
      const look = Number(ch.look);
      const html = '<div class="st-foe-modal st-cast-modal">'
        + '<p class="st-foe-modal-lead">给内置角色「' + esc(oldName) + '」改名：只改显示名称，内置角色与机制全部保留；画册立绘、角色偏好、草稿与当前队伍会同步改名。</p>'
        + '<label class="st-foe-field"><span>角色名称 <small>最多 ' + MAX_NAME_LEN + ' 字</small></span>'
        + '<input type="text" class="st-foe-input" data-cast="name" maxlength="' + MAX_NAME_LEN + '" autocomplete="off" spellcheck="false" value="' + esc(oldName) + '"></label>'
        + '<p class="st-foe-modal-error" data-cast="error" role="alert" hidden></p>'
        + '<div class="st-modal-actions">'
        +   '<button type="button" class="btn hot" data-cast-act="save">保存改名</button>'
        +   '<button type="button" class="btn slim" data-cast-act="cancel">取消</button>'
        + '</div>'
        + '</div>';
      try {
        a.modal('内置角色改名', html, function (bodyEl, close) {
          const wrap = bodyEl && bodyEl.querySelector ? (bodyEl.querySelector('.st-cast-modal') || bodyEl) : bodyEl;
          if (!wrap) return;
          const nameInput = wrap.querySelector('[data-cast="name"]');
          const errEl = wrap.querySelector('[data-cast="error"]');
          const local = { busy: false };
          function setErr(msg) { if (!errEl) return; errEl.textContent = msg || ''; errEl.hidden = !msg; }
          function setBtns(on) {
            const btns = wrap.querySelectorAll('[data-cast-act]');
            for (let i = 0; i < btns.length; i += 1) btns[i].disabled = !!on;
          }
          async function doSave() {
            if (local.busy) return;
            const nm = nameInput ? String(nameInput.value || '').trim() : '';
            const invalid = validateCastName(nm, look, oldName);
            if (invalid) { setErr(invalid); if (nameInput) nameInput.focus(); return; }
            if (nm === oldName) { try { close(); } catch (e) { /* ignore */ } return; }
            if (!state.alive) return;
            if (hardBusy() || state.preview) { setErr('当前有生成、保存或预览操作进行中，请先处理后再试。'); return; }
            const target = findChar(oldName);
            if (!target || target.kind !== 'cast') { setErr('这个角色已不在画册里了，请关闭后重试。'); return; }
            local.busy = true;
            state.saving = true;
            setErr('');
            setBtns(true);
            const profile = a.profile;
            const prevEdits = cloneJson(Array.isArray(profile.edits) ? profile.edits : []);
            const prevWear = cloneJson(Array.isArray(profile.wear) ? profile.wear : []);
            const prevBrush = cloneJson(Array.isArray(profile.brush) ? profile.brush : []);
            const prevUnlocked = cloneJson(Array.isArray(profile.unlocked) ? profile.unlocked : []);
            const hadCastNames = Object.prototype.hasOwnProperty.call(profile, 'castNames');
            const prevCastNames = hadCastNames ? cloneJson(profile.castNames) : undefined;
            const prevRun = a.r ? cloneJson(a.r) : null;
            const D = W.D || {};
            const dCast = Array.isArray(D.cast) && D.cast[look] ? D.cast[look] : null;
            const prevDName = dCast ? dCast.name : '';
            profile.edits = renameEntriesKey(profile.edits, oldName, nm);
            profile.wear = renameEntriesKey(profile.wear, oldName, nm);
            profile.brush = renameEntriesKey(profile.brush, oldName, nm);
            if (Array.isArray(profile.unlocked)) {
              profile.unlocked = profile.unlocked.map(function (u) { return nameKey(u) === nameKey(oldName) ? nm : u; });
            }
            if (!profile.castNames || typeof profile.castNames !== 'object' || Array.isArray(profile.castNames)) profile.castNames = {};
            profile.castNames[String(look)] = nm;
            if (dCast) dCast.name = nm;
            if (a.r && typeof a.r === 'object') renameRunIdentity(a.r, oldName, nm);
            let saved;
            try { saved = await trySave(); } catch (saveErr) { saved = { ok: false, msg: errorText(saveErr, '') }; }
            state.saving = false;
            if (!saved.ok) {
              profile.edits = prevEdits;
              profile.wear = prevWear;
              if (Array.isArray(prevBrush)) profile.brush = prevBrush;
              else delete profile.brush;
              profile.unlocked = prevUnlocked;
              if (hadCastNames) profile.castNames = prevCastNames;
              else delete profile.castNames;
              if (prevRun) a.r = prevRun;
              if (dCast) dCast.name = prevDName;
              local.busy = false;
              if (!state.alive) return;
              setBtns(false);
              setErr((saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '改名未写入，存档没有被修改，请稍后重试。');
              return;
            }
            local.busy = false;
            if (!state.alive) return;
            try { if (atelier && typeof atelier.rename === 'function') atelier.rename(oldName, nm); } catch (e) { /* ignore */ }
            if (state.preview && (state.preview.name === oldName || state.preview.name === nm)) {
              state.preview.name = nm;
            }
            try { close(); } catch (e2) { /* ignore */ }
            if (state.cat === 'enemy' && look < 6) state.cat = 'team';
            if (state.cat === 'team' && look >= 6) state.cat = 'enemy';
            state.tab = 'redraw';
            state.sel = nm;
            state.mode = 'normal';
            state.genMode = 'normal';
            state.error = '';
            state.errorTitle = '';
            play('tap');
            toast('已把内置角色「' + oldName + '」改名为「' + nm + '」');
            renderAll({ scrollSel: true });
          }
          wrap.addEventListener('click', function (ev) {
            const btn = ev.target && ev.target.closest ? ev.target.closest('[data-cast-act]') : null;
            if (!btn) return;
            ev.preventDefault();
            const act = btn.getAttribute('data-cast-act');
            if (act === 'cancel') { try { close(); } catch (e) { /* ignore */ } return; }
            if (act === 'save') { doSave(); return; }
          });
          if (nameInput && typeof nameInput.focus === 'function') { try { nameInput.focus(); nameInput.select(); } catch (e) { /* ignore */ } }
        }, 520);
      } catch (e) {
        toast('无法打开改名窗口');
      }
    }

    function openFoeEditor(mode) {
      const editing = mode === 'edit';
      let ch = null;
      if (editing) {
        ch = findChar(state.sel);
        if (!ch || ch.kind !== 'foe') {
          toast('请先选中一个自建敌人');
          return;
        }
      }
      const startName = editing ? ch.name : '';
      const startBrief = editing ? ch.brief : '';
      const html = '<div class="st-foe-modal">'
        + '<p class="st-foe-modal-lead">敌人只替换立绘、爆衣与战败 CG —— 索敌规则、出招、变招与数值全部沿用原机制。设定写得越细，AI 填出来的立绘越贴近你的想法。</p>'
        + '<label class="st-foe-field"><span>敌人名称 <small>最多 ' + MAX_NAME_LEN + ' 字</small></span>'
        + '<input type="text" class="st-foe-input" data-foe="name" maxlength="' + MAX_NAME_LEN + '" autocomplete="off" spellcheck="false" placeholder="例如：蚀月魔女" value="' + esc(startName) + '"></label>'
        + '<label class="st-foe-field"><span>敌人设定 <small>外观 / 服装层次 / 武器 / 气质 / 战损时衣服怎么破…想写多细都行</small></span>'
        + '<textarea class="st-textarea st-foe-textarea" data-foe="brief" maxlength="' + MAX_BRIEF_LEN + '" spellcheck="false" placeholder="例如：银白长发、紫瞳，破损的黑纱礼裙，肩披残破披风，手持镂空骨杖……">' + esc(startBrief) + '</textarea></label>'
        + '<div class="st-foe-modal-tools">'
        +   '<button type="button" class="btn st-foe-ai-btn" data-foe-act="expand">✦ AI 扩写设定</button>'
        +   '<span class="st-foe-modal-count" data-foe="count">' + String(startBrief).length + '/' + MAX_BRIEF_LEN + '</span>'
        + '</div>'
        + '<p class="st-foe-modal-note" data-foe="note">AI 扩写只改写上方设定文本；点画室里的「AI 生成全套提示词」才会生成外观词、体型与六档提示词。</p>'
        + '<p class="st-foe-modal-error" data-foe="error" role="alert" hidden></p>'
        + '<div class="st-modal-actions">'
        +   '<button type="button" class="btn hot" data-foe-act="save">' + (editing ? '保存设定' : '创建敌人') + '</button>'
        +   '<button type="button" class="btn slim" data-foe-act="cancel">取消</button>'
        + '</div>'
        + '</div>';
      const defaultNote = 'AI 扩写只改写上方设定文本；点画室里的「AI 生成全套提示词」才会生成外观词、体型与六档提示词。';
      try {
        a.modal(editing ? '编辑敌人设定' : '新建敌人', html, function (bodyEl, close) {
          const wrap = bodyEl && bodyEl.querySelector ? (bodyEl.querySelector('.st-foe-modal') || bodyEl) : bodyEl;
          if (!wrap) return;
          const nameInput = wrap.querySelector('[data-foe="name"]');
          const briefInput = wrap.querySelector('[data-foe="brief"]');
          const errEl = wrap.querySelector('[data-foe="error"]');
          const cntEl = wrap.querySelector('[data-foe="count"]');
          const noteEl = wrap.querySelector('[data-foe="note"]');
          const local = { busy: false };
          function setErr(msg) {
            if (!errEl) return;
            errEl.textContent = msg || '';
            errEl.hidden = !msg;
          }
          function setNote(msg) {
            if (noteEl) noteEl.textContent = msg || defaultNote;
          }
          function syncCount() {
            if (cntEl && briefInput) cntEl.textContent = String(briefInput.value || '').length + '/' + MAX_BRIEF_LEN;
          }
          function setBtns(on) {
            const btns = wrap.querySelectorAll('[data-foe-act]');
            for (let i = 0; i < btns.length; i += 1) btns[i].disabled = !!on;
          }
          async function doExpand() {
            if (local.busy) return;
            const nm = nameInput ? String(nameInput.value || '').trim() : '';
            const bs = briefInput ? String(briefInput.value || '').trim() : '';
            if (!nm) { setErr('先给敌人起个名字。'); if (nameInput) nameInput.focus(); return; }
            if (!bs) { setErr('先写下几句初步设定（发色、服装、气质……），AI 才能帮你扩写。'); if (briefInput) briefInput.focus(); return; }
            if (!W.Pen || typeof W.Pen.expandBrief !== 'function') { setErr('AI 扩写暂不可用：提示词模块尚未就绪。'); return; }
            local.busy = true;
            setErr('');
            setBtns(true);
            setNote('AI 正在扩写设定，请稍候…');
            try {
              const expanded = await W.Pen.expandBrief(nm, bs);
              if (briefInput) briefInput.value = expanded;
              syncCount();
              setNote('AI 已扩写设定，可继续修改；保存前不会写入存档。');
            } catch (err) {
              setNote('');
              setErr('AI 扩写失败：' + errorText(err, '请稍后重试'));
            }
            local.busy = false;
            setBtns(false);
          }
          async function doSave() {
            if (local.busy) return;
            const nm = nameInput ? String(nameInput.value || '').trim() : '';
            const bs = briefInput ? clampBrief(String(briefInput.value || '')) : '';
            const invalid = validateFoeName(nm, editing ? startName : '');
            if (invalid) { setErr(invalid); if (nameInput) nameInput.focus(); return; }
            const oldName = editing ? startName : '';
            const idx = editing ? foeEntryIndex(oldName) : -1;
            if (editing && idx < 0) { setErr('这个敌人已不在存档里了，请关闭后重试。'); return; }
            if (!state.alive) return;
            if (hardBusy()) { setErr('当前有生成或保存操作进行中，请稍候。'); return; }
            local.busy = true;
            state.saving = true;
            setErr('');
            setBtns(true);
            setNote('正在保存设定…');
            const profile = a.profile;
            const prevCustom = cloneJson(Array.isArray(profile.custom) ? profile.custom : []);
            const prevEdits = cloneJson(Array.isArray(profile.edits) ? profile.edits : []);
            const prevWear = cloneJson(Array.isArray(profile.wear) ? profile.wear : []);
            const hadBrush = Object.prototype.hasOwnProperty.call(profile, 'brush');
            const prevBrush = hadBrush ? cloneJson(profile.brush) : undefined;
            const prevUnlocked = Array.isArray(profile.unlocked) ? profile.unlocked.slice() : null;
            const nextList = (Array.isArray(profile.custom) ? profile.custom : []).slice();
            if (!editing) {
              nextList.push({
                name: nm, look: nextFoeLook(), normal: '', damage: '', pixel: '', d75: '', d25: '', ko: '',
                foe: true, boss: false, brief: bs
              });
            } else {
              const entry = Object.assign({}, nextList[idx]);
              entry.name = nm;
              entry.brief = bs;
              entry.foe = true;
              entry.boss = entry.boss === true;
              nextList[idx] = entry;
              if (nm !== oldName) {
                const oldKey = nameKey(oldName);
                profile.edits = (Array.isArray(profile.edits) ? profile.edits : []).map(function (e) {
                  if (e && typeof e.name === 'string' && nameKey(e.name) === oldKey) return Object.assign({}, e, { name: nm });
                  return e;
                });
                profile.wear = (Array.isArray(profile.wear) ? profile.wear : []).map(function (w) {
                  if (w && typeof w.name === 'string' && nameKey(w.name) === oldKey) return Object.assign({}, w, { name: nm });
                  return w;
                });
                if (Array.isArray(profile.brush)) {
                  profile.brush = profile.brush.map(function (b) {
                    if (b && typeof b.name === 'string' && nameKey(b.name) === oldKey) return Object.assign({}, b, { name: nm });
                    return b;
                  });
                }
                if (Array.isArray(profile.unlocked)) {
                  profile.unlocked = profile.unlocked.map(function (u) { return nameKey(u) === oldKey ? nm : u; });
                }
              }
            }
            profile.custom = nextList;
            let saved;
            try { saved = await trySave(); } catch (saveErr) { saved = { ok: false, msg: errorText(saveErr, '') }; }
            state.saving = false;
            if (!state.alive) return;
            if (!saved.ok) {
              profile.custom = prevCustom;
              profile.edits = prevEdits;
              profile.wear = prevWear;
              if (hadBrush) profile.brush = prevBrush;
              else delete profile.brush;
              if (prevUnlocked) profile.unlocked = prevUnlocked;
              local.busy = false;
              setBtns(false);
              setNote('');
              setErr((saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '设定未写入，存档没有被修改，请稍后重试。');
              return;
            }
            local.busy = false;
            if (editing && nm !== oldName) {
              try { if (atelier && typeof atelier.forget === 'function') atelier.forget(oldName); } catch (e) { /* ignore */ }
            }
            try { close(); } catch (e2) { /* ignore */ }
            try { if (atelier && typeof atelier.syncBrief === 'function') atelier.syncBrief(nm, bs); } catch (e3) { /* ignore */ }
            if (state.preview && (state.preview.name === oldName || state.preview.name === nm)) state.preview = null;
            if (editing && nm !== oldName && state.sel === oldName) state.sel = '';
            state.cat = 'enemy';
            state.tab = 'redraw';
            state.sel = nm;
            state.mode = 'normal';
            state.genMode = 'normal';
            state.error = '';
            state.errorTitle = '';
            play('tap');
            toast(editing ? '已保存「' + nm + '」的设定' : '已创建敌人「' + nm + '」，去「AI 生成全套提示词」吧');
            renderAll({ scrollSel: true });
          }
          wrap.addEventListener('click', function (ev) {
            const btn = ev.target && ev.target.closest ? ev.target.closest('[data-foe-act]') : null;
            if (!btn) return;
            ev.preventDefault();
            const act = btn.getAttribute('data-foe-act');
            if (act === 'cancel') { try { close(); } catch (e) { /* ignore */ } return; }
            if (act === 'expand') { doExpand(); return; }
            if (act === 'save') { doSave(); return; }
          });
          if (briefInput) briefInput.addEventListener('input', syncCount);
          syncCount();
        }, 620);
      } catch (e) {
        toast('无法打开敌人编辑窗口');
      }
    }

    function handleFoeNew() {
      if (hardBusy()) { toast('当前操作进行中，请稍候'); return; }
      play('tap');
      openFoeEditor('new');
    }

    function handleFoeEdit() {
      if (hardBusy()) { toast('当前操作进行中，请稍候'); return; }
      play('tap');
      openFoeEditor('edit');
    }

    async function handleFoeToggleBoss() {
      if (hardBusy()) { toast('当前操作进行中，请稍候'); return; }
      const ch = ensureSelection();
      if (!ch || ch.kind !== 'foe') return;
      const idx = foeEntryIndex(ch.name);
      if (idx < 0) { toast('未在存档里找到这个敌人'); return; }
      const profile = a.profile;
      const prevCustom = cloneJson(Array.isArray(profile.custom) ? profile.custom : []);
      const next = cloneJson(Array.isArray(profile.custom) ? profile.custom : []);
      const nextBoss = !(next[idx] && next[idx].boss === true);
      if (!next[idx]) return;
      next[idx].boss = nextBoss;
      profile.custom = next;
      state.saving = true;
      play('tap');
      let saved;
      try { saved = await trySave(); } catch (err) { saved = { ok: false, msg: errorText(err, '') }; }
      state.saving = false;
      if (!state.alive) return;
      if (!saved.ok) {
        profile.custom = prevCustom;
        state.error = (saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '首领设置未改变。';
        state.errorTitle = '首领设置未保存';
        renderAll();
        toast('首领设置未保存');
        return;
      }
      state.error = '';
      state.errorTitle = '';
      toast(nextBoss
        ? '已把「' + ch.name + '」设为首领：首领战优先让她 / 他登场（沿用内置首领变招）'
        : '已取消「' + ch.name + '」的首领设置');
      renderAll();
    }

    async function handleFoeRemove() {
      if (hardBusy()) { toast('当前操作进行中，请稍候'); return; }
      const ch = ensureSelection();
      if (!ch || ch.kind !== 'foe') return;
      let confirmed = false;
      try {
        confirmed = await a.confirm(
          '删除自建敌人',
          '将删除敌人「' + ch.name + '」并清除它的六档重绘覆盖与绘图偏好；已生成的图片文件不会删除。确定要删除吗？',
          '确认删除'
        );
      } catch (e) { confirmed = false; }
      if (!state.alive || !confirmed) return;
      if (hardBusy()) return;
      const idx = foeEntryIndex(ch.name);
      if (idx < 0) return;
      const profile = a.profile;
      const prevCustom = cloneJson(Array.isArray(profile.custom) ? profile.custom : []);
      const prevEdits = cloneJson(Array.isArray(profile.edits) ? profile.edits : []);
      const hadBrush = Object.prototype.hasOwnProperty.call(profile, 'brush');
      const prevBrush = hadBrush ? cloneJson(profile.brush) : undefined;
      const prevWear = cloneJson(Array.isArray(profile.wear) ? profile.wear : []);
      const prevUnlocked = cloneJson(Array.isArray(profile.unlocked) ? profile.unlocked : []);
      profile.custom = (Array.isArray(profile.custom) ? profile.custom : []).filter(function (entry, i) { return i !== idx; });
      profile.edits = (Array.isArray(profile.edits) ? profile.edits : []).filter(function (entry) {
        return !(entry && typeof entry.name === 'string' && nameKey(entry.name) === nameKey(ch.name));
      });
      if (Array.isArray(profile.brush)) {
        profile.brush = profile.brush.filter(function (item) {
          return !(item && typeof item.name === 'string' && nameKey(item.name) === nameKey(ch.name));
        });
      }
      profile.wear = prevWear.filter(function (w) {
        return !(w && typeof w.name === 'string' && nameKey(w.name) === nameKey(ch.name));
      });
      profile.unlocked = prevUnlocked.filter(function (u) { return nameKey(u) !== nameKey(ch.name); });
      state.saving = true;
      play('tap');
      let saved;
      try { saved = await trySave(); } catch (err) { saved = { ok: false, msg: errorText(err, '') }; }
      state.saving = false;
      if (!state.alive) return;
      if (!saved.ok) {
        profile.custom = prevCustom;
        profile.edits = prevEdits;
        if (hadBrush) profile.brush = prevBrush;
        else delete profile.brush;
        profile.wear = prevWear;
        profile.unlocked = prevUnlocked;
        state.error = (saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '敌人没有被删除。';
        state.errorTitle = '删除失败';
        renderAll();
        toast('删除失败：存档未保存');
        return;
      }
      try { if (atelier && typeof atelier.forget === 'function') atelier.forget(ch.name); } catch (e) { /* ignore */ }
      if (state.preview && state.preview.name === ch.name) state.preview = null;
      if (state.sel === ch.name) {
        state.sel = '';
        state.mode = 'normal';
        state.genMode = 'normal';
      }
      state.error = '';
      state.errorTitle = '';
      play('drop');
      toast('已删除敌人「' + ch.name + '」');
      renderAll({ scrollSel: true });
    }

    function validateNeighbor(name) {
      const clean = String(name || '').trim();
      if (!clean) return '角色名称为空，无法导入。';
      if (Array.from(clean).length > MAX_NAME_LEN) return '角色名称超过12字，无法导入。';
      const key = nameKey(clean);
      const builtin = castChars();
      for (let i = 0; i < builtin.length; i += 1) {
        if (nameKey(builtin[i].name) === key) return '画册中已有同名内置角色，无法重复导入。';
      }
      const existing = customChars();
      for (let i = 0; i < existing.length; i += 1) {
        if (nameKey(existing[i].name) === key) return '画册中已有同名角色，无法重复导入。';
      }
      const foeList = foeChars();
      for (let i = 0; i < foeList.length; i += 1) {
        if (nameKey(foeList[i].name) === key) return '画册中已有同名敌人，无法重复导入。';
      }
      if (teamKeys()[key]) return '该角色已在当前队伍中，无法重复导入。';
      return '';
    }

    function filterNeighbors(list) {
      const counts = { total: list.length, empty: 0, invalid: 0, long: 0, duplicate: 0, inTeam: 0, valid: 0 };
      const builtin = Object.create(null);
      castChars().forEach(function (c) { builtin[nameKey(c.name)] = true; });
      const existing = Object.create(null);
      customChars().forEach(function (c) { existing[nameKey(c.name)] = true; });
      foeChars().forEach(function (c) { existing[nameKey(c.name)] = true; });
      const team = teamKeys();
      const seen = Object.create(null);
      const out = [];

      list.forEach(function (item) {
        if (!item || typeof item !== 'object') {
          counts.invalid += 1;
          return;
        }
        const rawName = typeof item.name === 'string' ? item.name : '';
        const name = rawName.trim();
        if (!name) {
          counts.empty += 1;
          return;
        }
        if (Array.from(name).length > MAX_NAME_LEN) {
          counts.long += 1;
          return;
        }
        const key = nameKey(name);
        if (seen[key]) {
          counts.duplicate += 1;
          return;
        }
        seen[key] = true;
        if (builtin[key] || existing[key]) {
          counts.duplicate += 1;
          return;
        }
        if (team[key]) {
          counts.inTeam += 1;
          return;
        }
        const rawImage = typeof item.normal === 'string' ? item.normal : '';
        out.push({ name: name, normal: safeHostUrl(rawImage) });
      });

      counts.valid = out.length;
      return { candidates: out, counts: counts };
    }

    function excludedSummary(counts) {
      if (!counts.total) {
        return '<p class="st-import-scan is-warn">' + icon('book', 16) + '<span>邻舍暂未返回任何角色。</span></p>';
      }
      const parts = [];
      if (counts.duplicate) parts.push('重名 ' + counts.duplicate + ' 人');
      if (counts.long) parts.push('名称过长 ' + counts.long + ' 人');
      if (counts.inTeam) parts.push('已入队 ' + counts.inTeam + ' 人');
      if (counts.empty) parts.push('空名称 ' + counts.empty + ' 人');
      if (counts.invalid) parts.push('无效条目 ' + counts.invalid + ' 人');
      if (!parts.length) {
        return '<p class="st-import-scan">' + icon('check', 16) + '<span>已读取 ' + Number(counts.total) + ' 位邻舍角色，未发现需要排除的条目。</span></p>';
      }
      return '<p class="st-import-scan is-warn">' + icon('lock', 16) + '<span>已排除：' + esc(parts.join('、')) + '；可导入 ' + Number(counts.valid) + ' 人。</span></p>';
    }

    function openImportPicker(candidates, counts) {
      const modalHtml = '<div class="st-import-modal"></div>';
      try {
        a.modal('导入邻舍成年原创角色', modalHtml, function (bodyEl, close) {
          const wrap = bodyEl && bodyEl.querySelector ? (bodyEl.querySelector('.st-import-modal') || bodyEl) : bodyEl;
          if (!wrap) return;

          const local = { page: 0, sel: candidates.length ? 0 : -1, look: 0, busy: false, error: '' };
          const pages = Math.max(1, Math.ceil(candidates.length / PICK_PAGE_SIZE));

          function drawCanvases() {
            const canvases = wrap.querySelectorAll('canvas[data-look-canvas]');
            for (let i = 0; i < canvases.length; i += 1) {
              drawLookOnCanvas(canvases[i], Number(canvases[i].getAttribute('data-look-canvas')));
            }
          }

          function setThumbs() {
            const imgs = wrap.querySelectorAll('img[data-thumb]');
            for (let i = 0; i < imgs.length; i += 1) {
              const img = imgs[i];
              const idx = Number(img.getAttribute('data-thumb'));
              const cand = candidates[idx];
              if (cand && cand.normal) {
                img.onerror = function () { img.style.display = 'none'; };
                img.src = cand.normal;
              } else {
                img.removeAttribute('src');
                img.style.display = 'none';
              }
            }
          }

          function buildHtml() {
            const start = local.page * PICK_PAGE_SIZE;
            const pageList = candidates.slice(start, start + PICK_PAGE_SIZE);
            let html = '<div class="st-import-remind">' + icon('book', 20) + '<p><strong>导入提醒：</strong>仅导入所选成年原创角色。画室可读取外观原词和本机 LoRA，绘图偏好随游戏存档保存。</p></div>';
            html += excludedSummary(counts);

            if (!candidates.length) {
              html += '<div class="st-import-empty"><strong>没有可导入的新角色</strong>'
                + '<p>邻舍角色因重名、名称过长或已入队被排除，可关闭窗口稍后再试。</p>'
                + '<button type="button" class="btn sea" data-im="close">关闭</button></div>';
              return html;
            }

            html += '<div class="st-import-grid">';
            html += '<section class="st-import-box"><div class="st-import-box-title"><h4>选择邻舍角色</h4><span>第 ' + (local.page + 1) + ' / ' + pages + ' 页 · 共 ' + candidates.length + ' 人</span></div><div class="st-cand-grid">';
            pageList.forEach(function (c, j) {
              const idx = start + j;
              const on = idx === local.sel;
              const initial = Array.from(c.name)[0] || '?';
              html += '<button type="button" class="st-cand' + (on ? ' is-on' : '') + '" data-im="pick" data-idx="' + idx + '"' + (local.busy ? ' disabled' : '') + ' aria-pressed="' + (on ? 'true' : 'false') + '">'
                + '<span class="st-cand-thumb"><span class="st-cand-initial">' + esc(initial) + '</span><img data-thumb="' + idx + '" alt=""></span>'
                + '<span class="st-cand-name">' + esc(c.name) + '</span>'
                + '</button>';
            });
            html += '</div>';
            if (pages > 1) {
              html += '<div class="st-modal-pager">'
                + '<button type="button" class="st-pager-btn" data-im="page" data-dir="-1"' + (local.page <= 0 || local.busy ? ' disabled' : '') + '>' + icon('left', 15) + '<span>上一页</span></button>'
                + '<span class="st-pager-label">第 ' + (local.page + 1) + ' / ' + pages + ' 页</span>'
                + '<button type="button" class="st-pager-btn" data-im="page" data-dir="1"' + (local.page >= pages - 1 || local.busy ? ' disabled' : '') + '><span>下一页</span><span class="st-flip" aria-hidden="true">' + icon('left', 15) + '</span></button>'
                + '</div>';
            }
            html += '</section>';

            const picked = local.sel >= 0 && local.sel < candidates.length ? candidates[local.sel] : null;
            html += '<section class="st-import-box"><div class="st-import-box-title"><h4>选择备用像素外形</h4><span>6 种内置备用</span></div>'
              + '<div class="st-look-picked"><span>将导入</span><strong title="' + (picked ? esc(picked.name) : '') + '">' + (picked ? esc(picked.name) : '请先选择角色') + '</strong></div>'
              + '<div class="st-look-grid">';
            for (let i = 0; i < LOOK_COUNT; i += 1) {
              const on = i === local.look;
              html += '<button type="button" class="st-look' + (on ? ' is-on' : '') + '" data-im="look" data-look="' + i + '"' + (local.busy || !picked ? ' disabled' : '') + ' aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="备用外形 ' + (i + 1) + '">'
                + '<canvas data-look-canvas="' + i + '" width="88" height="104"></canvas><span>备用外形 ' + (i + 1) + '</span>'
                + '</button>';
            }
            html += '</div>'
              + '<p class="st-modal-note">六款内置外形仅作备用像素与头像回退。导入后首次选中自动读取邻舍原词，AI 按需整理，外观词可手动修改；像素与五档战损均可重绘。</p>';
            if (local.error) {
              html += '<div class="st-error st-modal-error" role="alert">' + icon('close', 18) + '<div><strong>导入未完成</strong><p>' + esc(local.error) + '</p></div></div>';
            }
            html += '<div class="st-modal-actions">'
              + '<button type="button" class="btn hot" data-im="confirm"' + (local.busy || !picked ? ' disabled' : '') + '>' + (local.busy ? '<span class="st-spin" aria-hidden="true"></span><span>保存中…</span>' : icon('check', 20) + '<span>确认导入所选角色</span>') + '</button>'
              + '<button type="button" class="btn slim" data-im="close"' + (local.busy ? ' disabled' : '') + '>取消</button>'
              + '</div></section>';
            html += '</div>';
            return html;
          }

          function paint() {
            wrap.innerHTML = buildHtml();
            setThumbs();
            drawCanvases();
          }

          async function confirmLocal(closeModal) {
            if (local.busy) return;
            const cand = local.sel >= 0 && local.sel < candidates.length ? candidates[local.sel] : null;
            if (!cand) return;
            const invalidReason = validateNeighbor(cand.name);
            if (invalidReason) {
              local.error = invalidReason;
              paint();
              return;
            }
            local.busy = true;
            local.error = '';
            state.saving = true;
            paint();

            const profile = a.profile;
            const hadArray = Array.isArray(profile.custom);
            const prevCustom = cloneJson(hadArray ? profile.custom : []);
            const nextCustom = (hadArray ? profile.custom : []).slice();
            nextCustom.push({
              name: cand.name,
              look: clampLook(local.look),
              normal: typeof cand.normal === 'string' ? cand.normal : '',
              damage: '',
              pixel: '',
              d75: '',
              d25: '',
              ko: ''
            });
            profile.custom = nextCustom;

            const saved = await trySave();
            if (!saved.ok) {
              profile.custom = prevCustom;
              state.saving = false;
              local.busy = false;
              local.error = (saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '角色尚未导入，请检查存档连接后重试。';
              if (!state.alive) return;
              try { if (wrap.isConnected !== false) paint(); } catch (e) { /* modal may already be closed */ }
              toast('导入失败：存档未保存');
              return;
            }

            state.saving = false;
            if (!state.alive) return;
            local.busy = false;
            try {
              if (atelier && typeof atelier.forget === 'function') atelier.forget(cand.name);
            } catch (e) { /* draft cleanup must not block import */ }
            state.cat = 'custom';
            state.sel = cand.name;
            state.mode = 'normal';
            state.genMode = 'normal';
            state.tab = 'redraw';
            state.error = '';
            state.errorTitle = '';
            state.importError = '';
            state.customPage = Math.max(1, Math.ceil(customChars().length / MANAGE_PAGE_SIZE));
            play('choose');
            try { if (typeof closeModal === 'function') closeModal(); } catch (e) { /* modal already closing */ }
            renderAll({ scrollSel: true, resetScroll: true });
            toast('已导入「' + esc(cand.name) + '」，首次选中自动读取原词，可让 AI 整理或手动修改后重绘');
          }

          function onLocalClick(ev) {
            const target = ev.target && ev.target.closest ? ev.target.closest('[data-im]') : null;
            if (!target || !wrap.contains(target) || target.disabled) return;
            const cmd = target.getAttribute('data-im');
            if (local.busy && cmd !== 'close') return;
            if (cmd === 'pick') {
              const idx = Number(target.getAttribute('data-idx'));
              if (idx >= 0 && idx < candidates.length) {
                local.sel = idx;
                local.look = 0;
                local.error = '';
                play('switch');
                paint();
              }
            } else if (cmd === 'look') {
              local.look = clampLook(target.getAttribute('data-look'));
              local.error = '';
              play('tap');
              paint();
            } else if (cmd === 'page') {
              const dir = Number(target.getAttribute('data-dir')) < 0 ? -1 : 1;
              const nextPage = Math.min(pages - 1, Math.max(0, local.page + dir));
              if (nextPage !== local.page) {
                local.page = nextPage;
                local.error = '';
                play('switch');
                paint();
              }
            } else if (cmd === 'close') {
              if (local.busy) return;
              play('tap');
              try { if (typeof close === 'function') close(); } catch (e) { /* modal already closing */ }
            } else if (cmd === 'confirm') {
              play('tap');
              confirmLocal(close);
            }
          }

          if (wrap.addEventListener) wrap.addEventListener('click', onLocalClick);
          paint();
        }, 920);
      } catch (err) {
        state.importError = errorText(err, '无法打开导入窗口，请稍后重试。');
        renderDesk();
        scrollDeskBottom();
        toast('无法打开导入窗口');
      }
    }

    async function handleImportOpen() {
      if (state.loadingPeople || state.generating || state.saving || opPending()) return;
      const token = ++state.peopleToken;
      state.loadingPeople = true;
      state.importError = '';
      play('tap');
      renderDesk();
      reg.dbody.scrollTop = 0;

      try {
        const host = W.Host;
        if (!host || typeof host.people !== 'function') throw new Error('邻舍角色接口不可用，本地画册仍可正常浏览。');
        if (!hostOnline()) throw new Error(offlineError('读取邻舍角色'));
        const list = await host.people();
        if (!state.alive || token !== state.peopleToken) return;
        state.loadingPeople = false;
        if (!Array.isArray(list)) throw new Error('邻舍未返回有效的角色列表。');
        const result = filterNeighbors(list);
        renderHeaderStatus();
        renderDesk();
        openImportPicker(result.candidates, result.counts);
      } catch (err) {
        if (!state.alive || token !== state.peopleToken) return;
        state.loadingPeople = false;
        state.importError = errorText(err, '读取邻舍角色失败，请稍后重试。');
        renderHeaderStatus();
        renderDesk();
        scrollDeskBottom();
        toast('读取邻舍角色失败，请查看导入页提示');
      }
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
