(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const GAME_W = 1440;
  const GAME_H = 810;
  const SCREENS = ['home', 'select', 'studio', 'codex', 'run'];
  const SPEEDS = [1, 1.5, 2];
  const PROFILE_VOLUME = 0.38;
  const WEAR_MODES = ['normal', 'd75', 'damage', 'd25', 'ko'];
  const MAX_BRUSH_SEED = 2147483647;
  const DEFAULT_TOAST_MS = 2200;
  const STARTUP_HINT_MS = 6000;
  const MAX_TOASTS = 3;
  const MEMORY_HINT_TEXT = '独立试玩 · 关闭页面后进度清空';

  const FALLBACK_PALETTE = [
    { bg: '#c8eee4', cloth: '#037e85', hair: '#173a58' },
    { bg: '#ffe5bd', cloth: '#cc4438', hair: '#5a2b23' },
    { bg: '#d7ebfa', cloth: '#2b6f95', hair: '#243a62' },
    { bg: '#f6e0ef', cloth: '#9a4b82', hair: '#3b294d' },
    { bg: '#e8efc9', cloth: '#67833d', hair: '#3f3a22' },
    { bg: '#d9f0d7', cloth: '#2d8a6b', hair: '#204b45' },
    { bg: '#ffe0d2', cloth: '#b94a36', hair: '#4b2430' },
    { bg: '#d8e9ff', cloth: '#3e5f9c', hair: '#1e2e56' },
    { bg: '#f7e4c7', cloth: '#b87728', hair: '#513724' },
    { bg: '#ffd7dc', cloth: '#b63b54', hair: '#5b2232' },
    { bg: '#e4dbf8', cloth: '#6650a4', hair: '#33285a' },
    { bg: '#fff0c2', cloth: '#c59019', hair: '#5c3c1d' }
  ];

  const FALLBACK_ICONS = {
    book: '<path d="M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 0-3 3V4Z"/><path d="M8 20a3 3 0 0 1 3-3h6"/>',
    volume: '<path d="M4 10h4l5-4v12l-5-4H4v-4Z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
    mute: '<path d="M4 10h4l5-4v12l-5-4H4v-4Z"/><path d="m16 9 5 6m0-6-5 6"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    play: '<path d="M7 5l12 7-12 7V5Z"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    flag: '<path d="M6 21V4"/><path d="M6 5h11l-2 4 2 4H6"/>',
    arrow: '<path d="M5 12h13M13 6l6 6-6 6"/>',
    speed: '<path d="M4 15a8 8 0 1 1 16 0"/><path d="m12 14 4-5"/><circle cx="12" cy="15" r="1.5"/>',
    wind: '<path d="M3 9h10a3 3 0 1 0-3-3"/><path d="M3 13h15a3 3 0 1 1-3 3"/><path d="M3 17h6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    retry: '<path d="M20 11a8 8 0 1 0-2 6"/><path d="M20 5v6h-6"/>',
    settings: '<path d="M4 7h8M16 7h4M4 17h4M12 17h8M4 12h2M10 12h10"/><circle cx="14" cy="7" r="2"/><circle cx="8" cy="17" r="2"/><circle cx="8" cy="12" r="2"/>'
  };

  let gameEl = null;
  let bootOverlayEl = null;
  let bootErrorEl = null;
  let bootErrorTextEl = null;
  let bootRetryBtn = null;
  let popupsLayer = null;
  let toastLayer = null;
  let toolbarEl = null;
  let volumeToolBtn = null;
  let pauseToolBtn = null;

  let booted = false;
  let booting = false;
  let pendingGo = null;
  let skipNextSave = false;
  let retryAction = null;

  let screenName = '';
  let sceneVersion = 0;
  let currentRoot = null;
  let currentCleanup = null;
  let currentAudioScene = 'off';

  let popups = [];
  let popupSeq = 0;
  const escTimers = new Set();
  const toastTimerMap = new WeakMap();

  let userInteracted = false;
  let audioUnlocked = false;
  let pointerIds = new Set();
  let escapeGuard = null;

  let lastNonZeroVolume = PROFILE_VOLUME;
  let memoryWarned = false;
  let startupToastEl = null;
  let lastToastText = '';
  let lastToastAt = 0;

  let saveQueue = [];
  let saveDraining = false;
  let conflictPromptOpen = false;
  let startBusy = false;

  const a = {
    r: null,
    profile: defaultProfile()
  };

  /* ------------------------------------------------------------
   * 基础工具
   * ---------------------------------------------------------- */

  function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function integer(value, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.trunc(n);
  }

  function clampInt(value, min, max, fallback) {
    return Math.min(max, Math.max(min, integer(value, fallback)));
  }

  function stringValue(value) {
    return value == null ? '' : String(value);
  }

  function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function errorText(err) {
    if (err && typeof err.message === 'string' && err.message.trim()) return err.message.trim();
    const text = stringValue(err).trim();
    return text || '未知错误';
  }

  function jsonClone(value) {
    try {
      const text = JSON.stringify(value);
      if (typeof text !== 'string') return null;
      return JSON.parse(text);
    } catch (err) {
      return null;
    }
  }

  function esc(value) {
    const text = stringValue(value);
    if (W.UI && typeof W.UI.esc === 'function') {
      try { return String(W.UI.esc(text)); } catch (err) { /* 使用下方后备转义 */ }
    }
    return text.replace(/[&<>"']/g, function (ch) {
      if (ch === '&') return '&amp;';
      if (ch === '<') return '&lt;';
      if (ch === '>') return '&gt;';
      if (ch === '"') return '&quot;';
      return '&#39;';
    });
  }

  function escapeXml(value) {
    return stringValue(value).replace(/[&<>"']/g, function (ch) {
      if (ch === '&') return '&amp;';
      if (ch === '<') return '&lt;';
      if (ch === '>') return '&gt;';
      if (ch === '"') return '&quot;';
      return '&apos;';
    });
  }

  function icon(key, size) {
    const s = clampInt(size, 12, 64, 24);
    if (W.UI && typeof W.UI.icon === 'function') {
      try {
        const out = W.UI.icon(String(key), s);
        if (typeof out === 'string' && out) return out;
      } catch (err) { /* 使用后备图标 */ }
    }
    const body = FALLBACK_ICONS[key] || '<circle cx="12" cy="12" r="7"/><path d="M12 8v5m0 3h.01"/>';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      body + '</svg>';
  }

  function normalizeSpeed(value) {
    const n = Number(value);
    let best = SPEEDS[0];
    let diff = Infinity;
    for (let i = 0; i < SPEEDS.length; i++) {
      const d = Math.abs(SPEEDS[i] - n);
      if (d < diff) {
        diff = d;
        best = SPEEDS[i];
      }
    }
    return best;
  }

  /* ------------------------------------------------------------
   * 设置与存档资料（只保留可 JSON 往返的字段）
   * ---------------------------------------------------------- */

  function normalizeKeys(raw) {
    if (W.Keys && typeof W.Keys.normalize === 'function') {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const out = W.Keys.normalize(attempt === 0 ? raw : null);
          if (!isPlainObject(out)) continue;
          const cloned = jsonClone(out);
          if (isPlainObject(cloned)) return cloned;
        } catch (err) { /* 继续后备 */ }
      }
      return {};
    }
    if (!isPlainObject(raw)) return {};
    const cloned = jsonClone(raw);
    return isPlainObject(cloned) ? cloned : {};
  }

  function defaultPaint() {
    return { mode: 'turbo', port: 8188 };
  }

  // 像素小人画质：'art' 直接用生成的像素图；'classic' 保留旧版 48×52 压缩像素小人。
  function normalizePixelArt(value) {
    return value === 'classic' ? 'classic' : 'art';
  }

  // 与宿主一致：绘画设置只保留模式与本地端口，非法值回落到默认的涡轮模式 8188 端口。
  function normalizePaint(raw) {
    const src = isPlainObject(raw) ? raw : {};
    const mode = src.mode === 'turbo' || src.mode === 'base' || src.mode === 'host' ? src.mode : 'turbo';
    let port = 8188;
    if (typeof src.port === 'number' && Number.isInteger(src.port) && src.port >= 1024 && src.port <= 65535) {
      port = src.port;
    }
    return { mode: mode, port: port };
  }

  function defaultProfile() {
    return {
      volume: PROFILE_VOLUME,
      speed: 1,
      shake: true,
      cutin: true,
      pixelArt: 'art',
      portraitFit: 'cover',
      unlocked: [],
      custom: [],
      edits: [],
      castNames: {},
      wear: [],
      brush: [],
      paint: defaultPaint(),
      best: 0,
      keys: normalizeKeys()
    };
  }

  function unsafeMediaChar(ch) {
    const code = ch.charCodeAt(0);
    if (code <= 0x20 || code === 0x7f) return true;
    return ch === '<' || ch === '>' || ch === '"' || ch === "'" || ch === '`' ||
      ch === '\\' || ch === '#' || ch === ';' || ch === ':';
  }

  // 与宿主一致的本地媒体路径校验：只接受同源绝对路径，拒绝外链、协议相对路径和路径穿越。
  function cleanMediaUrl(value) {
    if (typeof value !== 'string') return '';
    const s = value.trim();
    if (!s || s.length > 2048) return '';
    if (s.charAt(0) !== '/' || s.charAt(1) === '/') return '';
    const q = s.indexOf('?');
    const path = q === -1 ? s : s.slice(0, q);
    const query = q === -1 ? '' : s.slice(q + 1);
    if (q !== -1 && (query.length === 0 || query.indexOf('?') !== -1)) return '';
    if (path.length < 2) return '';
    for (let i = 0; i < path.length; i++) {
      if (unsafeMediaChar(path.charAt(i))) return '';
    }
    let decoded;
    try {
      decoded = decodeURIComponent(path);
    } catch (err) {
      return '';
    }
    if (decoded.charAt(0) !== '/' || decoded.charAt(1) === '/' || decoded.length < 2) return '';
    for (let i = 0; i < decoded.length; i++) {
      const ch = decoded.charAt(i);
      if (unsafeMediaChar(ch) || ch === '?') return '';
    }
    const segments = decoded.split('/');
    for (let i = 1; i < segments.length; i++) {
      const seg = segments[i];
      if (!seg || seg === '.' || seg === '..') return '';
    }
    if (q !== -1) {
      if (query.length > 512) return '';
      if (!/^[A-Za-z0-9._~%&=\-+\/]+$/.test(query)) return '';
      let decodedQuery;
      try {
        decodedQuery = decodeURIComponent(query);
      } catch (err) {
        return '';
      }
      if (/[\s\u0000-\u001f\u007f\\#<>"'`]/.test(decodedQuery)) return '';
    }
    return s;
  }

  function safeArrayClone(value) {
    if (!Array.isArray(value)) return null;
    const cloned = jsonClone(value);
    return Array.isArray(cloned) ? cloned : null;
  }

  function fallbackWearLevel(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    const level = Math.trunc(n);
    if (level < 1) return 0;
    return Math.min(WEAR_MODES.length - 1, level);
  }

  // 无 wear.js 时按共享合同合并规范历史档位，旧 unlocked 名单默认视为 50% 档。
  function fallbackCleanWear(profile) {
    const src = isPlainObject(profile) ? profile : {};
    const out = [];
    const byName = Object.create(null);
    function put(rawName, rawLevel) {
      const name = stringValue(rawName).trim();
      const level = fallbackWearLevel(rawLevel);
      if (!name || !level) return;
      if (byName[name]) {
        if (level > byName[name].level) byName[name].level = level;
        return;
      }
      const item = { name: name, level: level };
      byName[name] = item;
      out.push(item);
    }
    if (Array.isArray(src.wear)) {
      for (let i = 0; i < src.wear.length; i++) {
        const item = src.wear[i];
        if (!isPlainObject(item)) continue;
        put(item.name, item.level);
      }
    }
    if (Array.isArray(src.unlocked)) {
      for (let i = 0; i < src.unlocked.length; i++) put(src.unlocked[i], 2);
    }
    return out;
  }

  function fallbackCleanBrush(list) {
    const out = [];
    const seen = new Set();
    if (!Array.isArray(list)) return out;
    for (let i = 0; i < list.length; i++) {
      const raw = list[i];
      if (!isPlainObject(raw)) continue;
      const name = stringValue(raw.name).trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const loras = [];
      if (Array.isArray(raw.loras)) {
        for (let j = 0; j < raw.loras.length; j++) {
          const l = raw.loras[j];
          if (!isPlainObject(l)) continue;
          const path = stringValue(l.path).trim();
          if (!path) continue;
          const weight = typeof l.weight === 'number' && Number.isFinite(l.weight) ? l.weight : 1;
          loras.push({
            path: path,
            weight: weight,
            triggerWord: stringValue(l.triggerWord).trim()
          });
        }
      }
      let seed = 0;
      if (typeof raw.seed === 'number' && Number.isInteger(raw.seed) &&
        raw.seed >= 0 && raw.seed <= MAX_BRUSH_SEED) {
        seed = raw.seed;
      }
      out.push({
        name: name,
        prompt: typeof raw.prompt === 'string' ? raw.prompt.trim() : '',
        body: typeof raw.body === 'string' ? raw.body.trim().slice(0, 300) : '',
        loras: loras,
        seed: seed,
        negative: typeof raw.negative === 'string' ? raw.negative.trim().slice(0, 2000) : '',
        extras: fallbackCleanExtras(raw.extras)
      });
    }
    return out;
  }

  function fallbackCleanExtras(value) {
    const out = {};
    if (!isPlainObject(value)) return out;
    const keys = ['normal', 'd75', 'damage', 'd25', 'ko', 'pixel', 'cutin'];
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (typeof value[key] === 'string') out[key] = value[key].trim().slice(0, 600);
    }
    return out;
  }

  function cleanWearArray(profile) {
    const target = isPlainObject(profile) ? profile : {};
    if (!Array.isArray(target.wear)) target.wear = [];
    if (W.Wear && typeof W.Wear.cleanWear === 'function') {
      try {
        const ret = W.Wear.cleanWear(target);
        if (Array.isArray(ret)) {
          const cloned = safeArrayClone(ret);
          if (cloned) return cloned;
        }
        if (Array.isArray(target.wear)) {
          const cloned = safeArrayClone(target.wear);
          if (cloned) return cloned;
        }
      } catch (err) {}
    }
    return fallbackCleanWear(target);
  }

  function cleanBrushArray(list) {
    let input = safeArrayClone(list);
    if (!input) input = [];
    if (W.Wear && typeof W.Wear.cleanBrush === 'function') {
      try {
        const ret = W.Wear.cleanBrush(input);
        const picked = Array.isArray(ret) ? ret : input;
        const cloned = safeArrayClone(picked);
        if (cloned) return cloned;
      } catch (err) {}
    }
    return fallbackCleanBrush(input);
  }

  function normalizeNameList(value) {
    const out = [];
    const seen = new Set();
    if (!Array.isArray(value)) return out;
    for (let i = 0; i < value.length; i++) {
      if (typeof value[i] !== 'string') continue;
      const name = value[i].trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      out.push(name);
    }
    return out;
  }

  function normalizeCustomList(value) {
    const out = [];
    const seen = new Set();
    if (!Array.isArray(value)) return out;
    for (let i = 0; i < value.length; i++) {
      const raw = value[i];
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
      const name = stringValue(raw.name).trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const entry = {
        name: name,
        look: clampInt(raw.look, 0, 11, 0),
        normal: cleanMediaUrl(raw.normal),
        damage: cleanMediaUrl(raw.damage)
      };
      if (Object.prototype.hasOwnProperty.call(raw, 'pixel')) entry.pixel = cleanMediaUrl(raw.pixel);
      entry.d75 = cleanMediaUrl(raw.d75);
      entry.d25 = cleanMediaUrl(raw.d25);
      entry.cutin = cleanMediaUrl(raw.cutin);
        entry.ko = cleanMediaUrl(raw.ko);
      if (raw.foe === true) {
        entry.foe = true;
        entry.boss = raw.boss === true;
        entry.brief = typeof raw.brief === 'string' ? raw.brief.trim().slice(0, 2000) : '';
      }
      out.push(entry);
    }
    return out;
  }

  function normalizeEditList(value) {
    const out = [];
    const seen = new Set();
    if (!Array.isArray(value)) return out;
    for (let i = 0; i < value.length; i++) {
      const raw = value[i];
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
      const name = stringValue(raw.name).trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      out.push({
        name: name,
        normal: cleanMediaUrl(raw.normal),
        damage: cleanMediaUrl(raw.damage),
        pixel: cleanMediaUrl(raw.pixel),
        d75: cleanMediaUrl(raw.d75),
        d25: cleanMediaUrl(raw.d25),
        cutin: cleanMediaUrl(raw.cutin),
          ko: cleanMediaUrl(raw.ko)
      });
    }
    return out;
  }

  function normalizeCastNames(value) {
    const out = {};
    if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
    for (let i = 0; i < 12; i++) {
      const raw = value[String(i)];
      if (typeof raw !== 'string') continue;
      const name = Array.from(raw.trim()).slice(0, 12).join('').trim();
      if (name) out[String(i)] = name;
    }
    return out;
  }

  // 把存档里的内置角色改名映射应用到 D.cast（不改变外观编号与内置角色数量）。
  function applyCastNames(profile) {
    const D = W.D || {};
    const list = D && Array.isArray(D.cast) ? D.cast : [];
    const names = profile && profile.castNames && typeof profile.castNames === 'object' ? profile.castNames : {};
    const seen = Object.create(null);
    for (let i = 0; i < list.length && i < 12; i++) {
      const item = list[i];
      if (!item || typeof item.name !== 'string') continue;
      const custom = typeof names[String(i)] === 'string' ? names[String(i)].trim() : '';
      const key = custom.toLowerCase();
      if (custom && !seen[key]) {
        item.name = custom;
        seen[key] = true;
      } else {
        seen[String(item.name).toLowerCase()] = true;
      }
    }
  }

  const PORTRAIT_FIT_HINTS = {
    cover: '等比放大居中：现有 768×1152 立绘等比铺满右栏再居中，左右各裁掉约 64px（牺牲图片完整性）；出图稳定、不增加显存。',
    tall: '细长画幅：按右栏比例生成 768×1856 的整张立绘、不裁切；像素量约为 768×1152 的 1.6 倍，更吃显存、较慢或可能不稳（牺牲出图稳定性）。'
  };

  function normalizePortraitFit(value) {
    return value === 'tall' ? 'tall' : 'cover';
  }

  function portraitFitHintText(fit) {
    return PORTRAIT_FIT_HINTS[normalizePortraitFit(fit)];
  }

  function normalizeProfile(raw) {
    const base = defaultProfile();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
    const src = jsonClone(raw);
    if (!src || typeof src !== 'object' || Array.isArray(src)) return base;
    const out = {
      volume: Math.round(clampNumber(src.volume, 0, 1, base.volume) * 100) / 100,
      speed: normalizeSpeed(src.speed),
      cutin: src.cutin !== false,
      shake: typeof src.shake === 'boolean' ? src.shake : true,
      pixelArt: normalizePixelArt(src.pixelArt),
      portraitFit: normalizePortraitFit(src.portraitFit),
      unlocked: normalizeNameList(src.unlocked),
      custom: normalizeCustomList(src.custom),
      edits: normalizeEditList(src.edits),
      castNames: normalizeCastNames(src.castNames),
      wear: safeArrayClone(src.wear) || [],
      brush: [],
      paint: normalizePaint(src.paint),
      best: Math.max(0, integer(src.best, 0)),
      keys: normalizeKeys(src.keys)
    };
    out.wear = cleanWearArray(out);
    out.brush = cleanBrushArray(src.brush);
    return out;
  }

  function normalizeRun(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const clone = jsonClone(raw);
    if (!clone || typeof clone !== 'object' || Array.isArray(clone)) return null;
    if (!Array.isArray(clone.team) || clone.team.length !== 3) return null;
    if (['plan', 'route', 'battle', 'loot', 'camp', 'clear', 'end'].indexOf(clone.step) < 0) return null;
    for (let i = 0; i < 3; i++) {
      if (!clone.team[i] || typeof clone.team[i] !== 'object') return null;
    }
    return clone;
  }

  /* ------------------------------------------------------------
   * 图像回退与立绘
   * ---------------------------------------------------------- */

  function cleanImageUrl(input) {
    let s = typeof input === 'string' ? input.trim() : '';
    if (!s) return '';
    if (/[\u0000-\u001f\u007f<>"']/.test(s)) return '';
    if (/^data:/i.test(s)) {
      return /^data:image\/(?:png|jpe?g|webp|gif|avif);/i.test(s) ? s : '';
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return '';
    if (s.slice(0, 2) === '//') return '';
    return s;
  }

  function safeImageUrl(value) {
    if (typeof value !== 'string') return '';
    const raw = value.trim();
    if (!raw) return '';
    let hostUrl = '';
    if (W.Host && typeof W.Host.url === 'function') {
      try {
        const h = W.Host.url(raw);
        if (typeof h === 'string') hostUrl = h.trim();
      } catch (err) {
        hostUrl = '';
      }
    }
    if (hostUrl) {
      const cleanedHost = cleanImageUrl(hostUrl);
      if (cleanedHost) return cleanedHost;
    }
    return cleanImageUrl(raw);
  }

  function findProfileEntry(list, name) {
    if (!Array.isArray(list) || !name) return null;
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (item && typeof item === 'object' && item.name === name) return item;
    }
    return null;
  }

  function portraitModeKey(mode) {
    const raw = stringValue(mode).trim().toLowerCase();
    if (raw === 'face' || raw === 'pixel' || raw === 'cutin') return raw;
    return WEAR_MODES.indexOf(raw) >= 0 ? raw : 'normal';
  }

  function portraitAltText(name, kind) {
    const label = kind === 'face' ? '头像' :
      kind === 'cutin' ? '奥义特写' :
      kind === 'pixel' ? '像素立绘' :
      kind === 'damage' ? '战损立绘' :
      kind === 'd75' ? '轻伤立绘' :
      kind === 'd25' ? '重伤立绘' :
      kind === 'ko' ? '倒地立绘' : '立绘';
    return (name || '角色') + label;
  }

  function portraitCandidates(p, mode) {
    const prof = a.profile || defaultProfile();
    const rawName = p && typeof p === 'object' ? p.name : p;
    const name = stringValue(rawName).trim();
    const look = clampInt(p && typeof p === 'object' ? p.look : 0, 0, 11, 0);
    const wanted = portraitModeKey(mode);
    const edit = findProfileEntry(prof.edits, name);
    const custom = findProfileEntry(prof.custom, name);
    const list = [];
    const kinds = [];
    const add = function (raw, kind) {
      const url = safeImageUrl(raw);
      if (!url || list.indexOf(url) >= 0) return;
      list.push(url);
      kinds.push(kind || 'normal');
    };

    if (wanted === 'face') {
      if (edit) add(edit.normal, 'face');
      if (custom) add(custom.normal, 'face');
      add('art/a' + look + '.webp', 'face');
      add('art/p' + look + '.webp', 'face');
      return { list: list, kinds: kinds, kind: 'face', name: name, look: look };
    }

    if (wanted === 'pixel') {
      if (edit) add(edit.pixel, 'pixel');
      if (custom) add(custom.pixel, 'pixel');
      add('art/pixel-' + look + '.webp', 'pixel');
      if (edit) add(edit.normal, 'normal');
      if (custom) add(custom.normal, 'normal');
      add('art/p' + look + '.webp', 'normal');
      add('art/a' + look + '.webp', 'normal');
      return {
        list: list,
        kinds: kinds,
        kind: kinds.length ? kinds[0] : 'normal',
        name: name,
        look: look
      };
    }

    if (wanted === 'cutin') {
      if (edit) add(edit.cutin, 'cutin');
      if (custom) add(custom.cutin, 'cutin');
      add('art/cutin-' + look + '.webp', 'cutin');
    }
    const builtinByMode = {
      normal: ['art/p' + look + '.webp', 'art/a' + look + '.webp'],
      d75: ['art/d75-' + look + '.webp'],
      damage: ['art/d' + look + '.webp'],
      d25: ['art/d25-' + look + '.webp'],
      ko: ['art/ko-' + look + '.webp']
    };
    const startLevel = wanted === 'cutin' ? 0 : WEAR_MODES.indexOf(wanted);
    for (let level = startLevel; level >= 0; level--) {
      const key = WEAR_MODES[level];
      if (edit) add(edit[key], key);
      if (custom) add(custom[key], key);
    }
    for (let level = startLevel; level >= 0; level--) {
      const list2 = builtinByMode[WEAR_MODES[level]];
      if (!list2) continue;
      for (let i = 0; i < list2.length; i++) add(list2[i], WEAR_MODES[level]);
    }
    if (!list.length) add('art/a' + look + '.webp', 'normal');
    return {
      list: list,
      kinds: kinds,
      kind: kinds.length ? kinds[0] : 'normal',
      name: name,
      look: look
    };
  }

  function portraitHtml(p, mode = 'normal', cls = '') {
    const info = portraitCandidates(p, mode);
    const src = info.list[0] || '';
    const rest = info.list.slice(1);
    const restKinds = info.kinds.slice(1);
    const alt = portraitAltText(info.name, info.kind);
    const clsText = ('portrait ' + stringValue(cls)).trim();
    return '<img class="' + esc(clsText) + '" src="' + esc(src) + '" alt="' + esc(alt) +
      '" loading="lazy" decoding="async" draggable="false" data-portrait="1" data-pkind="' + esc(info.kind) +
      '" data-look="' + info.look + '" data-name="' + esc(info.name) + '" data-fallbacks="' + esc(JSON.stringify(rest)) +
      '" data-fallback-kinds="' + esc(JSON.stringify(restKinds)) + '">';
  }

  function fallbackPortraitDataUri(name, look, kind) {
    const idx = ((clampInt(look, 0, 11, 0) % 12) + 12) % 12;
    const pal = FALLBACK_PALETTE[idx % FALLBACK_PALETTE.length];
    const h = kind === 'face' ? 256 : 384;
    const initial = Array.from(stringValue(name).trim())[0] || '旅';
    const safeInitial = escapeXml(initial);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="' + h + '" viewBox="0 0 256 ' + h + '">' +
      '<rect width="256" height="' + h + '" fill="' + pal.bg + '"/>' +
      '<circle cx="38" cy="42" r="58" fill="#fff7dd" opacity=".55"/>' +
      '<path d="M0 ' + h + ' L0 ' + (h - 72) + ' L52 ' + (h - 116) + ' L92 ' + (h - 88) + ' L128 ' + (h - 70) +
      ' L164 ' + (h - 88) + ' L204 ' + (h - 116) + ' L256 ' + (h - 72) + ' L256 ' + h +
      ' Z" fill="' + pal.cloth + '" stroke="#142e45" stroke-width="6" stroke-linejoin="round"/>' +
      '<path d="M84 ' + (h - 56) + ' L172 ' + (h - 56) + ' L160 ' + (h - 98) + ' L96 ' + (h - 98) +
      ' Z" fill="#fff7dd" stroke="#142e45" stroke-width="6" stroke-linejoin="round"/>' +
      '<circle cx="128" cy="132" r="62" fill="#ffe2bd" stroke="#142e45" stroke-width="7"/>' +
      '<path d="M62 128 C62 66 96 44 132 44 C174 44 198 76 196 132 C184 108 168 92 148 88 C126 102 96 108 62 128 Z" fill="' +
      pal.hair + '" stroke="#142e45" stroke-width="7" stroke-linejoin="round"/>' +
      '<path d="M62 108 L198 74 L188 96 L150 102 L160 84 Z" fill="#cc4438" stroke="#142e45" stroke-width="5" stroke-linejoin="round"/>' +
      '<text x="128" y="164" text-anchor="middle" font-family="Microsoft YaHei UI, sans-serif" font-size="86" font-weight="900" fill="#142e45">' +
      safeInitial + '</text>' +
      '<text x="128" y="' + (h - 16) + '" text-anchor="middle" font-family="Microsoft YaHei UI, sans-serif" font-size="17" font-weight="700" fill="#fff7dd">风铳旅团</text>' +
      '</svg>';
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  function onImageError(ev) {
    const img = ev && ev.target;
    if (!img || img.tagName !== 'IMG' || !gameEl || !gameEl.contains(img)) return;
    if (img.dataset && img.dataset.fallbackFinal === '1') {
      img.style.visibility = 'hidden';
      return;
    }
    let list = [];
    const raw = img.getAttribute('data-fallbacks');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          list = parsed.filter(function (x) { return typeof x === 'string' && x; });
        }
      } catch (err) {
        list = [];
      }
    }
    let kinds = [];
    const rawKinds = img.getAttribute('data-fallback-kinds');
    if (rawKinds) {
      try {
        const parsedKinds = JSON.parse(rawKinds);
        if (Array.isArray(parsedKinds)) {
          kinds = parsedKinds.filter(function (x) { return typeof x === 'string' && x; });
        }
      } catch (err) {
        kinds = [];
      }
    }
    while (list.length) {
      const nextRaw = list.shift();
      const nextKind = kinds.length ? kinds.shift() : '';
      const next = cleanImageUrl(nextRaw);
      if (!next || next === img.getAttribute('src')) continue;
      img.setAttribute('data-fallbacks', JSON.stringify(list));
      if (rawKinds) img.setAttribute('data-fallback-kinds', JSON.stringify(kinds));
      if (nextKind) {
        img.setAttribute('data-pkind', nextKind);
        img.setAttribute('alt', portraitAltText(img.getAttribute('data-name') || '', nextKind));
      }
      img.removeAttribute('loading');
      img.src = next;
      return;
    }
    img.dataset.fallbackFinal = '1';
    img.removeAttribute('data-fallbacks');
    img.removeAttribute('data-fallback-kinds');
    img.classList.add('is-fallback');
    const name = img.getAttribute('data-name') || img.getAttribute('alt') || '旅';
    const look = clampInt(img.getAttribute('data-look'), 0, 11, 0);
    const kind = img.getAttribute('data-pkind') || 'face';
    img.removeAttribute('loading');
    img.src = fallbackPortraitDataUri(name, look, kind);
  }

  /* ------------------------------------------------------------
   * 轻提示
   * ---------------------------------------------------------- */

  function removeToast(el) {
    if (!el) return;
    if (startupToastEl === el) startupToastEl = null;
    const timer = toastTimerMap.get(el);
    if (timer) {
      try { clearTimeout(timer); } catch (err) { /* 忽略 */ }
      toastTimerMap.delete(el);
    }
    if (el.parentNode) el.parentNode.removeChild(el);
  }

  function scheduleToastRemoval(el, ms) {
    const old = toastTimerMap.get(el);
    if (old) {
      try { clearTimeout(old); } catch (err) { /* 忽略 */ }
    }
    const timer = window.setTimeout(function () {
      toastTimerMap.delete(el);
      if (startupToastEl === el) startupToastEl = null;
      if (el.parentNode) el.parentNode.removeChild(el);
    }, ms);
    toastTimerMap.set(el, timer);
  }

  function pushToast(text, duration) {
    if (!toastLayer) return;
    const msg = stringValue(text).trim();
    if (!msg) return;
    const ms = clampNumber(duration, 1200, 12000, DEFAULT_TOAST_MS);
    const existing = toastLayer.lastElementChild;
    if (existing && existing.textContent === msg) {
      scheduleToastRemoval(existing, ms);
      return;
    }
    while (toastLayer.children.length >= MAX_TOASTS) {
      removeToast(toastLayer.firstElementChild);
    }
    const el = document.createElement('div');
    el.className = 'shell-toast';
    el.textContent = msg;
    toastLayer.appendChild(el);
    scheduleToastRemoval(el, ms);
  }

  function removeStartupToast() {
    if (!startupToastEl) return;
    const el = startupToastEl;
    startupToastEl = null;
    removeToast(el);
  }

  function pushStartupToast() {
    if (!toastLayer) return;
    removeStartupToast();
    while (toastLayer.children.length >= MAX_TOASTS) {
      removeToast(toastLayer.firstElementChild);
    }
    const el = document.createElement('div');
    el.className = 'shell-toast shell-toast-startup';
    el.textContent = MEMORY_HINT_TEXT;
    toastLayer.appendChild(el);
    startupToastEl = el;
    scheduleToastRemoval(el, STARTUP_HINT_MS);
  }

  function toastThrottled(text, minGap) {
    const msg = stringValue(text).trim();
    if (!msg) return;
    const now = Date.now();
    if (msg === lastToastText && now - lastToastAt < (minGap || 3200)) return;
    lastToastText = msg;
    lastToastAt = now;
    pushToast(msg, DEFAULT_TOAST_MS);
  }

  function showMemoryReminderOnce() {
    if (memoryWarned) return;
    memoryWarned = true;
    if (screenName === 'home') pushStartupToast();
    else pushToast(MEMORY_HINT_TEXT, DEFAULT_TOAST_MS);
  }

  /* ------------------------------------------------------------
   * 音频与宿主状态
   * ---------------------------------------------------------- */

  function hostOnline() {
    try {
      if (W.Host && typeof W.Host.online === 'function') return !!W.Host.online();
      if (W.Host && typeof W.Host.online === 'boolean') return W.Host.online;
    } catch (err) { /* 视为未联机 */ }
    return false;
  }

  function hostConflict() {
    try {
      if (W.Host && typeof W.Host.conflict === 'function') return !!W.Host.conflict();
    } catch (err) { /* 视为无冲突 */ }
    return false;
  }

  function hostStatusText() {
    try {
      if (W.Host && typeof W.Host.status === 'function') {
        const s = stringValue(W.Host.status()).trim();
        if (s) return s;
      }
    } catch (err) { /* 使用后备状态 */ }
    return hostOnline() ? '本机存档可用' : '预览模式 · 仅保存在内存';
  }

  function applyAudioVolume() {
    if (W.Audio && typeof W.Audio.set === 'function') {
      try { W.Audio.set(a.profile.volume); } catch (err) { /* 忽略音频错误 */ }
    }
  }

  function applyAudioScene(key) {
    if (W.Audio && typeof W.Audio.scene === 'function') {
      try { W.Audio.scene(key); } catch (err) { /* 忽略音频错误 */ }
    }
  }

  function unlockAudio() {
    if (audioUnlocked || !userInteracted || !W.Audio) return;
    audioUnlocked = true;
    if (typeof W.Audio.unlock === 'function') {
      try { W.Audio.unlock(); } catch (err) { /* 忽略音频错误 */ }
    }
    applyAudioVolume();
    applyAudioScene(currentAudioScene);
  }

  function markInteraction() {
    userInteracted = true;
    unlockAudio();
  }

  /* ------------------------------------------------------------
   * 弹窗系统（modal / confirm / ask / 工具面板）
   * ---------------------------------------------------------- */

  function defaultCloseValue(entry) {
    if (!entry) return undefined;
    if (entry.kind === 'confirm') return false;
    if (entry.kind === 'ask') return -1;
    return undefined;
  }

  function openPopup(cfg) {
    if (!popupsLayer || !gameEl) return null;
    let kind = cfg && cfg.kind;
    if (kind !== 'confirm' && kind !== 'ask' && kind !== 'popover' && kind !== 'modal') kind = 'modal';
    const id = ++popupSeq;
    const closable = cfg.closable === true;
    const dismissBackdrop = cfg.dismissBackdrop !== false;
    const title = stringValue(cfg.title);
    const titleId = 'shell-popup-title-' + id;
    const width = kind === 'popover'
      ? clampNumber(cfg.width, 300, 440, 388)
      : clampNumber(cfg.width, 360, 1320, kind === 'confirm' ? 560 : (kind === 'ask' ? 620 : 720));

    let bodyHtml = '';
    if (kind === 'confirm') {
      bodyHtml = '<p class="shell-message" data-confirm-text></p>';
    } else if (kind === 'ask') {
      bodyHtml = cfg.html != null && stringValue(cfg.html) !== '' ? stringValue(cfg.html) : '<p class="shell-message">请选择一项继续。</p>';
    } else {
      bodyHtml = cfg.html != null ? stringValue(cfg.html) : '';
    }

    let footerHtml = '';
    if (kind === 'confirm') {
      const yesLabel = cfg.yesLabel != null && stringValue(cfg.yesLabel).trim() ? stringValue(cfg.yesLabel).trim() : '确定';
      footerHtml = '<footer class="shell-dialog-foot shell-confirm-foot">' +
        '<button type="button" class="btn shell-pop-btn" data-confirm="no">取消</button>' +
        '<button type="button" class="btn hot shell-pop-btn" data-confirm="yes">' + esc(yesLabel) + '</button>' +
        '</footer>';
    } else if (kind === 'ask') {
      const options = Array.isArray(cfg.options) ? cfg.options : [];
      footerHtml = '<footer class="shell-dialog-foot shell-options-foot">' +
        options.map(function (opt, i) {
          return '<button type="button" class="btn shell-pop-btn' + (i === 0 ? ' hot' : '') + '" data-option="' + i + '">' +
            esc(opt) + '</button>';
        }).join('') +
        '</footer>';
    }

    const layer = document.createElement('div');
    layer.className = 'shell-layer ' + (kind === 'popover' ? 'is-popover' : 'is-modal') + (kind === 'ask' ? ' is-ask' : '');
    layer.dataset.popupId = String(id);
    layer.innerHTML =
      '<div class="shell-backdrop" data-backdrop></div>' +
      '<section class="shell-dialog shell-' + kind + '-dialog" role="dialog" aria-modal="' + (kind === 'popover' ? 'false' : 'true') +
      '" aria-labelledby="' + titleId + '" tabindex="-1">' +
      '<header class="shell-dialog-head">' +
      '<span class="shell-dialog-ribbon" aria-hidden="true"></span>' +
      '<h2 class="shell-dialog-title" id="' + titleId + '">' + esc(title) + '</h2>' +
      (closable ? '<button type="button" class="shell-dialog-close" data-close aria-label="关闭" title="关闭">' + icon('close', 22) + '</button>' : '') +
      '</header>' +
      '<div class="shell-dialog-body scroll" data-body>' + bodyHtml + '</div>' +
      footerHtml +
      '</section>';

    const dialog = layer.querySelector('.shell-dialog');
    const bodyEl = layer.querySelector('[data-body]');
    const backdropEl = layer.querySelector('[data-backdrop]');
    dialog.style.setProperty('--shell-popup-w', width + 'px');

    if (kind === 'confirm' && bodyEl) {
      const p = bodyEl.querySelector('[data-confirm-text]');
      if (p) p.textContent = stringValue(cfg.message);
    }

    const entry = {
      id: id,
      gen: sceneVersion,
      kind: kind,
      layer: layer,
      dialog: dialog,
      bodyEl: bodyEl,
      backdropEl: backdropEl,
      cfg: cfg,
      closable: closable,
      dismissBackdrop: dismissBackdrop,
      active: true,
      settled: false,
      resolve: null,
      cleanup: null,
      timer: null,
      prevFocus: document.activeElement && typeof document.activeElement.focus === 'function' ? document.activeElement : null,
      close: null,
      clickHandler: null,
      promise: null
    };

    entry.promise = new Promise(function (resolve) { entry.resolve = resolve; });
    entry.close = function (value) { closePopup(entry, value); };
    entry.clickHandler = function (ev) {
      if (!entry.active) return;
      const target = ev.target;
      if (!target || typeof target.closest !== 'function') return;

      const closeBtn = target.closest('[data-close]');
      if (closeBtn && layer.contains(closeBtn)) {
        if (entry.closable) {
          ev.preventDefault();
          closePopup(entry, defaultCloseValue(entry));
        }
        return;
      }

      if (target === entry.backdropEl) {
        if (entry.closable && entry.dismissBackdrop) {
          ev.preventDefault();
          closePopup(entry, defaultCloseValue(entry));
        }
        return;
      }

      if (kind === 'confirm') {
        const confirmBtn = target.closest('[data-confirm]');
        if (confirmBtn && layer.contains(confirmBtn)) {
          ev.preventDefault();
          closePopup(entry, confirmBtn.getAttribute('data-confirm') === 'yes');
        }
        return;
      }

      if (kind === 'ask') {
        const optionBtn = target.closest('[data-option]');
        if (optionBtn && layer.contains(optionBtn)) {
          ev.preventDefault();
          const idx = integer(optionBtn.getAttribute('data-option'), -1);
          if (idx >= 0) closePopup(entry, idx);
        }
      }
    };

    layer.addEventListener('click', entry.clickHandler);
    popups.push(entry);
    popupsLayer.appendChild(layer);

    let bindError = null;
    if (typeof cfg.bind === 'function') {
      try {
        const ret = cfg.bind(bodyEl, entry.close);
        if (typeof ret === 'function') {
          if (entry.active) {
            entry.cleanup = ret;
          } else {
            try { ret(); } catch (err) { /* 忽略清理错误 */ }
          }
        }
      } catch (err) {
        bindError = err;
      }
    }
    if (bindError) {
      closePopup(entry, defaultCloseValue(entry));
      toastThrottled('弹窗加载失败：' + errorText(bindError), 2800);
      return entry;
    }
    if (!entry.active) return entry;

    let focusTarget = dialog;
    if (kind === 'confirm') focusTarget = layer.querySelector('[data-confirm="yes"]') || dialog;
    else if (kind === 'ask') focusTarget = layer.querySelector('[data-option="0"]') || dialog;
    try {
      entry.timer = window.setTimeout(function () {
        entry.timer = null;
        if (!entry.active || !entry.dialog.isConnected) return;
        const active = document.activeElement;
        if (active && entry.dialog.contains(active) && active !== entry.dialog) return;
        try { focusTarget.focus({ preventScroll: true }); } catch (err) { try { focusTarget.focus(); } catch (err2) { /* 忽略 */ } }
      }, 0);
    } catch (err) { /* 忽略 */ }

    return entry;
  }

  function closePopup(entry, value) {
    if (!entry || !entry.active) return;
    entry.active = false;
    if (entry.timer) {
      try { clearTimeout(entry.timer); } catch (err) { /* 忽略 */ }
      entry.timer = null;
    }
    const idx = popups.indexOf(entry);
    if (idx >= 0) popups.splice(idx, 1);
    if (entry.cleanup) {
      const fn = entry.cleanup;
      entry.cleanup = null;
      try { fn(); } catch (err) { /* 忽略清理错误 */ }
    }
    if (entry.layer && entry.clickHandler) entry.layer.removeEventListener('click', entry.clickHandler);
    if (entry.layer && entry.layer.parentNode) entry.layer.parentNode.removeChild(entry.layer);

    let out = value;
    if (entry.kind === 'confirm') out = value === true;
    else if (entry.kind === 'ask') {
      const n = Number(value);
      out = Number.isInteger(n) && n >= 0 ? n : -1;
    } else {
      out = undefined;
    }
    if (!entry.settled) {
      entry.settled = true;
      try { entry.resolve(out); } catch (err) { /* 忽略 */ }
    }

    const prev = entry.prevFocus;
    if (popups.length) {
      const top = popups[popups.length - 1];
      if (prev && prev.isConnected && top.layer.contains(prev) && typeof prev.focus === 'function') {
        try { prev.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ }
      } else if (top.dialog && top.dialog.isConnected) {
        try { top.dialog.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ }
      }
    } else if (prev && prev.isConnected && prev !== document.body && typeof prev.focus === 'function') {
      try { prev.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ }
    }
  }

  function purgePopups() {
    while (popups.length) {
      const top = popups[popups.length - 1];
      closePopup(top, defaultCloseValue(top));
    }
  }

  function trapFocus(ev, entry) {
    if (!entry || !entry.dialog) return;
    const dialog = entry.dialog;
    let nodes = [];
    try {
      nodes = Array.prototype.slice.call(dialog.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )).filter(function (el) { return el.offsetParent !== null || el === document.activeElement; });
    } catch (err) {
      nodes = [];
    }
    if (!nodes.length) {
      ev.preventDefault();
      try { dialog.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ }
      return;
    }
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const active = document.activeElement;
    if (ev.shiftKey) {
      if (active === first || !dialog.contains(active)) {
        ev.preventDefault();
        try { last.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ }
      }
    } else if (active === last || !dialog.contains(active)) {
      ev.preventDefault();
      try { first.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ }
    }
  }

  /* ------------------------------------------------------------
   * 通用设置、暂停菜单与音量面板
   * ---------------------------------------------------------- */

  function settingsHtml() {
    const p = a.profile;
    const pct = Math.round(clampNumber(p.volume, 0, 1, PROFILE_VOLUME) * 100);
    const speed = normalizeSpeed(p.speed);
    const cutin = p.cutin !== false;
    const shake = !!p.shake;
    const pixelArt = normalizePixelArt(p.pixelArt);
    const portraitFit = normalizePortraitFit(p.portraitFit);
    const status = hostStatusText();
    const volumeIcon = p.volume > 0.001 ? 'volume' : 'mute';
    const muteLabel = p.volume > 0.001 ? '静音' : '取消静音';

    return '<div class="shell-status" role="status">' +
      '<span class="shell-status-dot" aria-hidden="true"></span>' +
      '<span class="shell-status-label">存档状态</span>' +
      '<strong data-host-status-text>' + esc(status) + '</strong>' +
      '</div>' +
      '<div class="shell-setting-row shell-setting-inline">' +
      '<div class="shell-setting-head">' +
      '<span class="shell-setting-title">' + icon('settings', 22) + '<span>操作键位</span></span>' +
      '<span class="shell-setting-note">自定义战斗与整备按键</span>' +
      '</div>' +
      '<button type="button" class="btn sea shell-keys-btn" data-open-keys><span>按键设置</span></button>' +
      '</div>' +
      '<div class="shell-setting-row">' +
      '<div class="shell-setting-head">' +
      '<span class="shell-setting-title">' + icon('volume', 22) + '<span>音量</span></span>' +
      '<output class="shell-setting-value" data-vol-out>' + pct + '%</output>' +
      '</div>' +
      '<div class="shell-range-line">' +
      '<input type="range" class="shell-range" data-vol min="0" max="100" step="1" value="' + pct +
      '" style="--fill:' + pct + '%" aria-label="音量" aria-valuetext="' + pct + '%">' +
      '<button type="button" class="shell-mute-btn" data-mute aria-label="' + muteLabel + '" title="' + muteLabel + '">' +
      icon(volumeIcon, 22) + '</button>' +
      '</div>' +
      '</div>' +
      '<div class="shell-setting-row">' +
      '<div class="shell-setting-head">' +
      '<span class="shell-setting-title">' + icon('speed', 22) + '<span>动画速度</span></span>' +
      '<span class="shell-setting-note">1 / 1.5 / 2 倍</span>' +
      '</div>' +
      '<div class="shell-seg-group" role="group" aria-label="动画速度">' +
      SPEEDS.map(function (v) {
        const active = speed === v;
        return '<button type="button" class="shell-seg' + (active ? ' is-active' : '') + '" data-speed="' + v +
          '" aria-pressed="' + (active ? 'true' : 'false') + '">' + v + '×</button>';
      }).join('') +
      '</div>' +
      '</div>' +
      '<div class="shell-setting-row shell-setting-inline">' +
      '<div class="shell-setting-head">' +
      '<span class="shell-setting-title">' + icon('wind', 22) + '<span>震动反馈</span></span>' +
      '<span class="shell-setting-note">命中与开炮时的屏幕震动</span>' +
      '</div>' +
      '<button type="button" class="shell-toggle' + (shake ? ' is-on' : '') + '" data-shake role="switch" aria-checked="' +
      (shake ? 'true' : 'false') + '" aria-label="震动反馈">' +
      '<span class="shell-toggle-knob" aria-hidden="true"></span>' +
      '<span class="shell-toggle-text" data-shake-text>' + (shake ? '已开启' : '已关闭') + '</span>' +
      '</button>' +
      '</div>' +
      '<div class="shell-setting-row shell-setting-inline">' +
      '<div class="shell-setting-head">' +
      '<span class="shell-setting-title">' + icon('fire', 22) + '<span>奥义特写</span></span>' +
      '<span class="shell-setting-note">每人每战一次，职业弹搭配技能或蓄力达到 70</span>' +
      '</div>' +
      '<button type="button" class="shell-toggle' + (cutin ? ' is-on' : '') + '" data-cutin role="switch" aria-checked="' +
      (cutin ? 'true' : 'false') + '" aria-label="奥义特写">' +
      '<span class="shell-toggle-knob" aria-hidden="true"></span>' +
      '<span class="shell-toggle-text" data-cutin-text>' + (cutin ? '已开启' : '已关闭') + '</span>' +
      '</button>' +
      '</div>' +
      '<div class="shell-setting-row">' +
      '<div class="shell-setting-head">' +
      '<span class="shell-setting-title">' + icon('star', 22) + '<span>像素小人画质</span></span>' +
      '<span class="shell-setting-note">原图版直用成图；经典版压缩 48×52</span>' +
      '</div>' +
      '<div class="shell-seg-group" role="group" aria-label="像素小人画质">' +
      '<button type="button" class="shell-seg' + (pixelArt === 'art' ? ' is-active' : '') + '" data-pixelart="art" aria-pressed="' +
      (pixelArt === 'art' ? 'true' : 'false') + '">原图版</button>' +
      '<button type="button" class="shell-seg' + (pixelArt === 'classic' ? ' is-active' : '') + '" data-pixelart="classic" aria-pressed="' +
      (pixelArt === 'classic' ? 'true' : 'false') + '">经典压缩</button>' +
      '</div>' +
      '</div>' +
      '<div class="shell-setting-row" data-role="portraitfit-row">' +
      '<div class="shell-setting-head">' +
      '<span class="shell-setting-title">' + icon('wings', 22) + '<span>战斗立绘画幅</span></span>' +
      '</div>' +
      '<div class="shell-seg-group shell-seg-2" role="group" aria-label="战斗立绘画幅">' +
      '<button type="button" class="shell-seg' + (portraitFit === 'cover' ? ' is-active' : '') + '" data-portraitfit="cover" aria-pressed="' +
      (portraitFit === 'cover' ? 'true' : 'false') + '">等比放大居中</button>' +
      '<button type="button" class="shell-seg' + (portraitFit === 'tall' ? ' is-active' : '') + '" data-portraitfit="tall" aria-pressed="' +
      (portraitFit === 'tall' ? 'true' : 'false') + '">细长画幅</button>' +
      '</div>' +
      '<p class="shell-setting-note shell-portraitfit-note" data-role="portraitfit-hint">' + esc(portraitFitHintText(portraitFit)) + '</p>' +
      '</div>';
  }

  function syncSpeedUi(buttons) {
    const current = normalizeSpeed(a.profile.speed);
    for (let i = 0; i < buttons.length; i++) {
      const btn = buttons[i];
      const active = normalizeSpeed(btn.getAttribute('data-speed')) === current;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function syncShakeUi(btn, textEl) {
    if (!btn) return;
    const on = !!a.profile.shake;
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
    if (textEl) textEl.textContent = on ? '已开启' : '已关闭';
  }

  function setVolume(value, persist) {
    const v = Math.round(clampNumber(value, 0, 1, PROFILE_VOLUME) * 100) / 100;
    a.profile.volume = v;
    if (v > 0.001) lastNonZeroVolume = v;
    applyAudioVolume();
    if (persist) {
      try { a.save(); } catch (err) { /* 忽略 */ }
    }
    refreshVolumeButton();
  }

  function bindSettings(bodyEl) {
    if (!bodyEl) return;
    const range = bodyEl.querySelector('[data-vol]');
    const out = bodyEl.querySelector('[data-vol-out]');
    const mute = bodyEl.querySelector('[data-mute]');
    const segs = Array.prototype.slice.call(bodyEl.querySelectorAll('[data-speed]'));
    const shake = bodyEl.querySelector('[data-shake]');
    const shakeText = bodyEl.querySelector('[data-shake-text]');
    const keysBtn = bodyEl.querySelector('[data-open-keys]');
    const artBtns = Array.prototype.slice.call(bodyEl.querySelectorAll('[data-pixelart]'));
    const fitBtns = Array.prototype.slice.call(bodyEl.querySelectorAll('[data-portraitfit]'));
    const fitHint = bodyEl.querySelector('[data-role="portraitfit-hint"]');
    let fitVramNote = '';

    function syncVolumeUi() {
      const pct = Math.round(clampNumber(a.profile.volume, 0, 1, PROFILE_VOLUME) * 100);
      if (range) {
        range.value = String(pct);
        range.style.setProperty('--fill', pct + '%');
        range.setAttribute('aria-valuetext', pct + '%');
      }
      if (out) out.textContent = pct + '%';
      if (mute) {
        const on = a.profile.volume > 0.001;
        mute.innerHTML = icon(on ? 'volume' : 'mute', 22);
        const label = on ? '静音' : '取消静音';
        mute.setAttribute('aria-label', label);
        mute.setAttribute('title', label);
      }
    }

    if (range) {
      range.addEventListener('input', function () {
        setVolume(Number(range.value) / 100, false);
        syncVolumeUi();
      });
      range.addEventListener('change', function () {
        setVolume(Number(range.value) / 100, true);
        syncVolumeUi();
      });
    }

    if (mute) {
      mute.addEventListener('click', function () {
        const next = a.profile.volume > 0.001 ? 0 : (lastNonZeroVolume || PROFILE_VOLUME);
        setVolume(next, true);
        syncVolumeUi();
        a.audio('tap');
      });
    }

    segs.forEach(function (btn) {
      btn.addEventListener('click', function () {
        const s = normalizeSpeed(btn.getAttribute('data-speed'));
        if (a.profile.speed === s) return;
        a.profile.speed = s;
        syncSpeedUi(segs);
        a.audio('switch');
        try { a.save(); } catch (err) { /* 忽略 */ }
        refreshChrome();
      });
    });

    if (shake) {
      shake.addEventListener('click', function () {
        a.profile.shake = !a.profile.shake;
        syncShakeUi(shake, shakeText);
        a.audio('switch');
        try { a.save(); } catch (err) { /* 忽略 */ }
        refreshChrome();
      });
    }

    const cutin = bodyEl.querySelector('[data-cutin]');
    const cutinText = bodyEl.querySelector('[data-cutin-text]');
    if (cutin) {
      cutin.addEventListener('click', function () {
        a.profile.cutin = !a.profile.cutin;
        cutin.classList.toggle('is-on', a.profile.cutin);
        cutin.setAttribute('aria-checked', String(a.profile.cutin));
        cutinText.textContent = a.profile.cutin ? '已开启' : '已关闭';
        a.audio('switch');
        try { a.save(); } catch (err) { /* 忽略 */ }
        refreshChrome();
      });
    }

    if (keysBtn) {
      keysBtn.addEventListener('click', function (ev) {
        if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
        if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
        a.audio('tap');
        openKeysPanel();
      });
    }

    function syncPixelArtUi() {
      const cur = normalizePixelArt(a.profile.pixelArt);
      for (let i = 0; i < artBtns.length; i++) {
        const btn = artBtns[i];
        const on = btn.getAttribute('data-pixelart') === cur;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }

    artBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        const next = btn.getAttribute('data-pixelart') === 'classic' ? 'classic' : 'art';
        if (normalizePixelArt(a.profile.pixelArt) === next) return;
        a.profile.pixelArt = next;
        syncPixelArtUi();
        a.audio('switch');
        try { a.save(); } catch (err) { /* 忽略 */ }
        refreshChrome();
      });
    });

    function syncFitUi() {
      const cur = normalizePortraitFit(a.profile.portraitFit);
      for (let i = 0; i < fitBtns.length; i++) {
        const btn = fitBtns[i];
        const on = btn.getAttribute('data-portraitfit') === cur;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      if (fitHint) fitHint.textContent = portraitFitHintText(cur) + (fitVramNote ? ' ' + fitVramNote : '');
    }

    fitBtns.forEach(function (btn) {
      btn.addEventListener('click', async function (ev) {
        if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
        if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
        const next = btn.getAttribute('data-portraitfit') === 'tall' ? 'tall' : 'cover';
        if (normalizePortraitFit(a.profile.portraitFit) === next) return;
        // 切到细长画幅前先告知代价与重绘要求：确认才写入，取消保持原档。
        if (next === 'tall') {
          let agreed = false;
          try {
            agreed = await a.confirm(
              '切换到细长画幅？',
              '细长画幅会把之后新绘制的站姿立绘改成 768×1856。它更贴合右栏比例，但像素约为原来的 1.6 倍：生成更慢、更占显存，出图稳定性也会下降，画面出现异常的可能性更高。\n\n' +
              '已有立绘不会自动重新绘制：存档里现有的立绘保持原样，在战斗中仍按「等比放大居中」显示。\n\n' +
              '切换到细长画幅后，你需要自己到画室重新绘制：如果战斗中的立绘显示不正常或你不满意，也请到画室重新绘制，新图才会按细长画幅显示。\n\n' +
              '确定切换到细长画幅吗？',
              '仍要切换'
            );
          } catch (err) {
            agreed = false;
          }
          if (!agreed) return;
        }
        if (normalizePortraitFit(a.profile.portraitFit) === next) { syncFitUi(); return; }
        a.profile.portraitFit = next;
        syncFitUi();
        a.audio('switch');
        try { a.save(); } catch (err) { /* 忽略 */ }
        refreshChrome();
      });
    });

    syncFitUi();
    (function loadFitVram() {
      const host = W.Host;
      if (!host || typeof host.gpuInfo !== 'function') return;
      let pending;
      try { pending = host.gpuInfo(); } catch (err) { return; }
      if (!pending || typeof pending.then !== 'function') return;
      pending.then(function (info) {
        if (!fitHint || !fitHint.isConnected) return;
        if (!info || info.ok !== true) {
          fitVramNote = '未读到显存，默认推荐「等比放大居中」。';
        } else if (info.vramTotal > 0) {
          const gb = Math.round(info.vramTotal / 1024 / 1024 / 1024);
          fitVramNote = gb >= 12 ? ('检测到显存约 ' + gb + ' GB：可以尝试细长画幅。') : ('检测到显存约 ' + gb + ' GB：推荐等比放大居中。');
        } else {
          fitVramNote = '未读到显存容量，默认推荐「等比放大居中」。';
        }
        syncFitUi();
      }, function () {
        if (!fitHint || !fitHint.isConnected) return;
        fitVramNote = '未读到显存信息，默认推荐「等比放大居中」。';
        syncFitUi();
      });
    })();

    syncVolumeUi();
    syncSpeedUi(segs);
    syncShakeUi(shake, shakeText);
    syncPixelArtUi();
  }

  function openKeysPanel() {
    if (!W.Keys || typeof W.Keys.open !== 'function') {
      pushToast('按键设置尚未就绪');
      return;
    }
    try {
      W.Keys.open(a);
    } catch (err) {
      toastThrottled('按键设置打开失败：' + errorText(err), 3200);
    }
  }

  function openVolumePanel() {
    if (popups.length) return;
    const html = settingsHtml() +
      '<p class="shell-popover-tip">暂停菜单中还可以返回主页或退出宿主。</p>';
    openPopup({
      kind: 'popover',
      title: '设置',
      html: html,
      width: 388,
      closable: true,
      dismissBackdrop: true,
      bind: function (bodyEl) {
        bindSettings(bodyEl);
      }
    });
  }

  function askReturnHome() {
    const gen = sceneVersion;
    a.confirm('返回主页', '当前旅程会完整保留，之后可从主页继续。确定返回主页吗？', '返回主页').then(function (ok) {
      if (!ok || gen !== sceneVersion) return;
      a.go('home');
    });
  }

  function askExitHost() {
    const gen = sceneVersion;
    a.confirm('退出宿主', '将保存当前进度并离开《风铳旅团》，确定继续吗？', '退出').then(function (ok) {
      if (!ok || gen !== sceneVersion) return;
      let saved = false;
      Promise.resolve().then(function () { return a.save(); }).then(function (result) {
        saved = result === true;
        if (gen !== sceneVersion) return;
        if (!saved && hostConflict()) return;
        try {
          if (W.Host && typeof W.Host.exit === 'function') {
            const ret = W.Host.exit();
            if (ret && typeof ret.catch === 'function') {
              ret.catch(function (err) { toastThrottled('退出失败：' + errorText(err), 3200); });
            }
          } else {
            pushToast('当前环境不支持宿主退出');
          }
        } catch (err) {
          toastThrottled('退出失败：' + errorText(err), 3200);
        }
      }).catch(function (err) {
        toastThrottled('退出失败：' + errorText(err), 3200);
      });
    });
  }

  function openPauseMenu() {
    if (popups.length) return;
    const inRun = !!a.r;
    const canHome = screenName !== 'home';
    const canExit = !!(W.Host && typeof W.Host.exit === 'function');
    const note = canHome
      ? '回主页会保留当前旅程；切换页面时自动保存。'
      : (inRun ? '当前旅程会在切换页面时自动保存。' : '欢迎来到《风铳旅团》，随时可以再次启程。');
    const html = settingsHtml() +
      '<div class="shell-actions" role="group" aria-label="暂停菜单">' +
      '<button type="button" class="btn hot shell-pop-btn shell-act-main" data-pause-action="continue">' +
      icon('play', 22) + '<span>继续</span></button>' +
      '<button type="button" class="btn sea shell-pop-btn" data-pause-action="home"' + (canHome ? '' : ' disabled') + '>' +
      icon('flag', 22) + '<span>回主页</span></button>' +
      '<button type="button" class="btn danger shell-pop-btn" data-pause-action="exit"' + (canExit ? '' : ' disabled') + '>' +
      icon('arrow', 22) + '<span>宿主退出</span></button>' +
      '</div>' +
      '<p class="shell-pause-note">' + esc(note) + '</p>';
    openPopup({
      kind: 'modal',
      title: '暂停',
      html: html,
      width: 760,
      closable: true,
      dismissBackdrop: true,
      bind: function (bodyEl, closeFn) {
        bindSettings(bodyEl);
        const actions = bodyEl.querySelectorAll('[data-pause-action]');
        Array.prototype.forEach.call(actions, function (btn) {
          btn.addEventListener('click', function () {
            const act = btn.getAttribute('data-pause-action');
            a.audio('tap');
            if (act === 'continue') { closeFn(); return; }
            if (act === 'home') { askReturnHome(); return; }
            if (act === 'exit') { askExitHost(); return; }
          });
        });
      }
    });
  }

  /* ------------------------------------------------------------
   * 工具栏
   * ---------------------------------------------------------- */

  function buildToolbar() {
    if (!gameEl || toolbarEl) return;
    toolbarEl = document.createElement('div');
    toolbarEl.id = 'shell-toolbar';
    toolbarEl.className = 'shell-toolbar';
    toolbarEl.setAttribute('role', 'toolbar');
    toolbarEl.setAttribute('aria-label', '全局工具');
    toolbarEl.hidden = true;
    toolbarEl.innerHTML =
      '<button type="button" class="shell-tool-btn" data-tool="help" aria-label="帮助" title="帮助">' +
      '<span class="shell-tool-ico" aria-hidden="true">' + icon('book', 22) + '</span><span class="shell-tool-txt">帮助</span></button>' +
      '<button type="button" class="shell-tool-btn" data-tool="volume" aria-label="设置" title="设置">' +
      '<span class="shell-tool-ico" aria-hidden="true">' + icon('settings', 22) + '</span><span class="shell-tool-txt">设置</span></button>' +
      '<button type="button" class="shell-tool-btn" data-tool="pause" aria-label="暂停" title="暂停">' +
      '<span class="shell-tool-ico" aria-hidden="true">' + icon('pause', 22) + '</span><span class="shell-tool-txt">暂停</span></button>';
    toolbarEl.addEventListener('click', onToolbarClick);
    if (popupsLayer && popupsLayer.parentNode === gameEl) gameEl.insertBefore(toolbarEl, popupsLayer);
    else gameEl.appendChild(toolbarEl);
    volumeToolBtn = toolbarEl.querySelector('[data-tool="volume"]');
    pauseToolBtn = toolbarEl.querySelector('[data-tool="pause"]');
  }

  function onToolbarClick(ev) {
    const target = ev.target && typeof ev.target.closest === 'function' ? ev.target.closest('button[data-tool]') : null;
    if (!target || !toolbarEl || !toolbarEl.contains(target)) return;
    markInteraction();
    const tool = target.getAttribute('data-tool');
    if (tool === 'help') {
      a.audio('tap');
      a.help();
      return;
    }
    if (tool === 'volume') {
      a.audio('tap');
      if (!popups.length) openVolumePanel();
      return;
    }
    if (tool === 'pause') {
      a.audio('tap');
      if (!popups.length) openPauseMenu();
    }
  }

  function refreshVolumeButton() {
    if (!gameEl) return;
    if (volumeToolBtn) {
      volumeToolBtn.setAttribute('aria-label', '设置');
      volumeToolBtn.setAttribute('title', '设置');
    }
  }

  function refreshChrome() {
    if (!gameEl) return;
    const status = hostStatusText();
    const statusNodes = gameEl.querySelectorAll('[data-host-status-text]');
    for (let i = 0; i < statusNodes.length; i++) statusNodes[i].textContent = status;
    refreshVolumeButton();
  }

  /* ------------------------------------------------------------
   * 存档（串行、去重、冲突另存）
   * ---------------------------------------------------------- */

  function aSave() {
    if (!booted) return Promise.resolve(false);
    return new Promise(function (resolve) {
      saveQueue.push(resolve);
      if (!saveDraining) {
        saveDraining = true;
        Promise.resolve().then(drainSaveQueue);
      }
    });
  }

  function drainSaveQueue() {
    function next() {
      if (!saveQueue.length) {
        saveDraining = false;
        return;
      }
      const batch = saveQueue.splice(0, saveQueue.length);
      let pending;
      try {
        pending = Promise.resolve(performSave());
      } catch (err) {
        pending = Promise.resolve(false);
      }
      pending.then(function (result) {
        for (let i = 0; i < batch.length; i++) {
          try { batch[i](result === true); } catch (err) { /* 忽略回调错误 */ }
        }
        next();
      }, function (err) {
        toastThrottled('保存失败：' + errorText(err), 3200);
        for (let i = 0; i < batch.length; i++) {
          try { batch[i](false); } catch (e) { /* 忽略回调错误 */ }
        }
        next();
      });
    }
    next();
  }

  async function performSave() {
    if (conflictPromptOpen) return false;
    if (!W.Host || typeof W.Host.save !== 'function') {
      showMemoryReminderOnce();
      refreshChrome();
      return false;
    }
    let ok = false;
    try {
      ok = !!(await W.Host.save(a.profile, a.r));
    } catch (err) {
      toastThrottled('保存失败：' + errorText(err), 3600);
      refreshChrome();
      return false;
    }
    if (ok) {
      refreshChrome();
      return true;
    }

    if (hostConflict()) {
      if (conflictPromptOpen) return false;
      conflictPromptOpen = true;
      let choice = -1;
      try {
        choice = await a.ask(
          '存档冲突',
          '<p class="shell-message">检测到存档在别处发生了变化。为避免覆盖旧档，可以另存为新档，旧存档会完整保留。</p>',
          ['另存为新档', '稍后再说']
        );
      } catch (err) {
        choice = -1;
      } finally {
        conflictPromptOpen = false;
      }
      if (choice === 0) {
        if (typeof W.Host.fork === 'function') {
          try {
            const forked = await W.Host.fork(a.profile, a.r);
            if (forked) {
              pushToast('已另存为新档，旧存档保持不变', 3600);
              refreshChrome();
              return true;
            }
            toastThrottled('另存失败：' + hostStatusText(), 3600);
          } catch (err) {
            toastThrottled('另存失败：' + errorText(err), 3600);
          }
          refreshChrome();
          return false;
        }
        pushToast('当前宿主不支持另存新档');
        refreshChrome();
        return false;
      }
      pushToast('尚未保存，可稍后重试');
      refreshChrome();
      return false;
    }

    if (!hostOnline()) {
      showMemoryReminderOnce();
      refreshChrome();
      return false;
    }
    toastThrottled('保存失败：' + hostStatusText(), 3600);
    refreshChrome();
    return false;
  }

  /* ------------------------------------------------------------
   * 切屏与模块挂载
   * ---------------------------------------------------------- */

  function resolveScreen(screen) {
    if (screen === 'home') return { mod: W.Home, key: 'home', label: '主页' };
    if (screen === 'select') return { mod: W.Select, key: 'select', label: '出发准备' };
    if (screen === 'studio') return { mod: W.Studio, key: 'studio', label: '角色工坊' };
    if (screen === 'codex') return { mod: W.Codex, key: 'codex', label: '图鉴' };
    if (screen === 'run') {
      if (!a.r || typeof a.r !== 'object') return { error: '暂无进行中的旅程，请先开始新旅程' };
      const step = a.r.step;
      if (step === 'plan' || step === 'camp') return { mod: W.Camp, key: 'camp', label: '整备' };
      if (step === 'battle') return { mod: W.Fight, key: 'fight', label: '战斗' };
      if (step === 'route' || step === 'loot' || step === 'clear' || step === 'end') return { mod: W.Travel, key: 'travel', label: '航程' };
      return { error: '旅程阶段异常，无法进入：' + stringValue(step) };
    }
    return { error: '未知界面' };
  }

  function sceneFor(screen, key) {
    if (key === 'home' || key === 'select' || key === 'studio' || key === 'codex' || key === 'camp') return 'home';
    if (key === 'fight') {
      let boss = false;
      if (a.r) {
        if (a.r.node && a.r.node.kind === 'boss') boss = true;
        const b = a.r.battle;
        if (!boss && b && Array.isArray(b.units)) {
          for (let i = 0; i < b.units.length; i++) {
            const u = b.units[i];
            if (u && u.side === 'e' && u.boss === true) { boss = true; break; }
          }
        }
      }
      return boss ? 'boss' : 'battle';
    }
    if (key === 'travel') {
      const step = a.r && a.r.step;
      if (step === 'route') return 'travel';
      if (step === 'loot' || step === 'clear' || step === 'end') return 'victory';
      return 'travel';
    }
    return 'home';
  }

  function clearEscTimers() {
    escTimers.forEach(function (id) {
      try { clearTimeout(id); } catch (err) { /* 忽略 */ }
    });
    escTimers.clear();
  }

  function cleanupCurrentScreen() {
    const cleanup = currentCleanup;
    currentCleanup = null;
    if (typeof cleanup === 'function') {
      try { cleanup(); } catch (err) { /* 忽略清理错误 */ }
    }
    const old = currentRoot;
    currentRoot = null;
    a.root = null;
    if (old && old.parentNode) {
      try { old.parentNode.removeChild(old); } catch (err) { /* 忽略 */ }
    }
  }

  function mountResolved(target, resolved) {
    const gen = sceneVersion;
    const root = document.createElement('div');
    root.id = 'screen';
    root.className = 'screen screen-' + resolved.key;
    root.dataset.screen = target;
    root.dataset.view = resolved.key;
    root.dataset.step = a.r && a.r.step ? String(a.r.step) : '';
    currentRoot = root;
    if (popupsLayer && popupsLayer.parentNode === gameEl) gameEl.insertBefore(root, popupsLayer);
    else gameEl.appendChild(root);

    let ret = null;
    try {
      if (!resolved.mod || typeof resolved.mod.mount !== 'function') {
        throw new Error(resolved.label + '模块尚未载入');
      }
      ret = resolved.mod.mount(root, a);
    } catch (err) {
      if (gen !== sceneVersion) return false;
      currentRoot = null;
      a.root = null;
      if (root.parentNode) root.parentNode.removeChild(root);
      showFatalError('界面加载失败：' + errorText(err), function () { a.go(target); });
      return false;
    }

    if (gen !== sceneVersion) {
      if (typeof ret === 'function') { try { ret(); } catch (err) { /* 忽略旧屏清理错误 */ } }
      return false;
    }

    if (typeof ret === 'function') {
      currentCleanup = ret;
    } else if (ret && typeof ret.then === 'function') {
      currentCleanup = null;
      ret.then(function (fn) {
        if (gen !== sceneVersion) {
          if (typeof fn === 'function') { try { fn(); } catch (err) { /* 忽略 */ } }
        } else if (typeof fn === 'function') {
          currentCleanup = fn;
        }
      }, function (err) {
        if (gen === sceneVersion) {
          cleanupCurrentScreen();
          showFatalError('界面加载失败：' + errorText(err), function () { a.go(target); });
        }
      });
    }

    screenName = target;
    a.screen = target;
    a.root = root;
    gameEl.dataset.screen = target;
    gameEl.dataset.view = resolved.key;
    gameEl.dataset.step = a.r && a.r.step ? String(a.r.step) : '';
    gameEl.dataset.boot = 'ready';
    if (bootOverlayEl) bootOverlayEl.hidden = true;
    if (bootErrorEl) bootErrorEl.hidden = true;
    currentAudioScene = sceneFor(target, resolved.key);
    applyAudioScene(currentAudioScene);
    if (toolbarEl && booted) toolbarEl.hidden = false;
    refreshChrome();
    return true;
  }

  /* ------------------------------------------------------------
   * 启动、读档与出错回退
   * ---------------------------------------------------------- */

  function hideBootLayers() {
    if (bootOverlayEl) bootOverlayEl.hidden = true;
    if (bootErrorEl) bootErrorEl.hidden = true;
    if (gameEl) gameEl.dataset.boot = 'ready';
  }

  function showFatalError(message, action) {
    let msg = stringValue(message).trim() || '加载时遇到了一点问题。';
    if (msg.length > 280) msg = msg.slice(0, 277) + '…';
    if (toolbarEl) toolbarEl.hidden = true;
    if (bootOverlayEl) bootOverlayEl.hidden = true;
    if (bootErrorEl) bootErrorEl.hidden = false;
    if (bootErrorTextEl) bootErrorTextEl.textContent = msg;
    if (gameEl) gameEl.dataset.boot = 'error';
    currentAudioScene = 'off';
    applyAudioScene('off');
    retryAction = typeof action === 'function' ? action : function () {
      if (booted) a.go(screenName || 'home');
      else boot();
    };
  }

  function onRetryClick() {
    if (booting) return;
    const action = retryAction;
    retryAction = null;
    if (bootErrorEl) bootErrorEl.hidden = true;
    if (!action) {
      if (booted) a.go(screenName || 'home');
      else boot();
      return;
    }
    try {
      const ret = action();
      if (ret && typeof ret.catch === 'function') {
        ret.catch(function (err) { showFatalError('重试失败：' + errorText(err), boot); });
      }
      if (ret === false && gameEl && gameEl.dataset.boot === 'error' && bootErrorEl) {
        bootErrorEl.hidden = false;
      }
    } catch (err) {
      showFatalError('重试失败：' + errorText(err), boot);
    }
  }

  async function loadHostState() {
    let result = null;
    let openNotice = '';
    let attempted = false;
    if (W.Host && typeof W.Host.open === 'function') {
      attempted = true;
      try {
        result = await W.Host.open();
      } catch (err) {
        openNotice = '读取存档失败：' + errorText(err);
      }
    }
    const memory = !attempted || !hostOnline();
    let profile = null;
    let r = null;
    let hostNotice = '';
    if (result && typeof result === 'object') {
      profile = result.profile;
      r = result.r;
      hostNotice = stringValue(result.notice).trim();
    }
    return {
      profile: profile,
      r: r,
      notice: hostNotice || openNotice,
      memory: memory
    };
  }

  async function boot() {
    if (booting) return;
    booting = true;
    booted = false;
    if (toolbarEl) toolbarEl.hidden = true;
    if (bootOverlayEl) bootOverlayEl.hidden = false;
    if (bootErrorEl) bootErrorEl.hidden = true;
    if (gameEl) gameEl.dataset.boot = 'loading';
    try {
      purgePopups();
      cleanupCurrentScreen();
      const loaded = await loadHostState();
      a.profile = normalizeProfile(loaded.profile);
      applyCastNames(a.profile);
      a.r = normalizeRun(loaded.r);
      lastNonZeroVolume = a.profile.volume > 0.001 ? a.profile.volume : PROFILE_VOLUME;
      applyAudioVolume();
      booted = true;
      booting = false;
      hideBootLayers();
      if (toolbarEl) toolbarEl.hidden = false;
      const target = pendingGo || 'home';
      pendingGo = null;
      skipNextSave = true;
      const ok = a.go(target);
      if (ok || (gameEl && gameEl.dataset.boot === 'ready')) {
        if (loaded.notice && !(loaded.memory && /(预览|内存)/.test(loaded.notice))) {
          pushToast(loaded.notice, 4200);
        }
        if (loaded.memory) showMemoryReminderOnce();
      }
    } catch (err) {
      booting = false;
      booted = false;
      showFatalError('载入失败：' + errorText(err), boot);
    }
  }

  /* ------------------------------------------------------------
   * 缩放、竖屏提示与全局事件
   * ---------------------------------------------------------- */

  function fitGame() {
    if (!gameEl) return;
    const vw = Math.max(1, window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || GAME_W);
    const vh = Math.max(1, window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || GAME_H);
    const scale = Math.min(vw / GAME_W, vh / GAME_H);
    gameEl.style.transform = 'translate(-50%, -50%) scale(' + scale + ')';
    const portraitPhone = vh > vw && vw <= 760;
    if (document.body) document.body.classList.toggle('is-portrait-phone', portraitPhone);
  }

  function isChargeActive() {
    if (a.charging === true || a.fightCharging === true) return true;
    if (typeof escapeGuard === 'function') {
      try { if (escapeGuard()) return true; } catch (err) { /* 忽略守卫错误 */ }
    }
    if (typeof a.escapeGuard === 'function') {
      try { if (a.escapeGuard()) return true; } catch (err) { /* 忽略守卫错误 */ }
    }
    if (screenName === 'run' && a.r && a.r.step === 'battle') {
      if (pointerIds.size > 0) return true;
      const b = a.r.battle;
      if (b && (b.charging === true || b.charging === 1 || b.charging === '1')) return true;
      const root = currentRoot;
      if (root && root.dataset) {
        if (root.dataset.charging === '1' || root.dataset.charging === 'true' || root.dataset.charge === '1' || root.dataset.aiming === '1') return true;
      }
      if (root && typeof root.querySelector === 'function') {
        try {
          if (root.querySelector('[data-charging="1"],[data-charging="true"],.is-charging,.charging')) return true;
        } catch (err) { /* 忽略选择器错误 */ }
      }
    }
    return false;
  }

  function handleKeyDown(ev) {
    const key = ev && ev.key;
    if (key === 'Escape' || key === 'Esc') {
      if (popups.length) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        const top = popups[popups.length - 1];
        if (top && top.closable) closePopup(top, defaultCloseValue(top));
        return;
      }
      if (ev.defaultPrevented) return;
      const timer = window.setTimeout(function () {
        escTimers.delete(timer);
        if (!booted || popups.length) return;
        if (gameEl && gameEl.dataset.boot === 'error') return;
        if (ev.defaultPrevented || ev.cancelBubble) return;
        if (isChargeActive()) return;
        openPauseMenu();
      }, 0);
      escTimers.add(timer);
      return;
    }
    if (key === 'Tab' && popups.length) {
      trapFocus(ev, popups[popups.length - 1]);
    }
  }

  function onGlobalKeyCapture() {
    markInteraction();
  }

  function onGlobalKeyDown(ev) {
    handleKeyDown(ev);
  }

  function onGlobalPointerDown(ev) {
    markInteraction();
    if (ev && ev.pointerId !== undefined) pointerIds.add(ev.pointerId);
  }

  function onGlobalPointerUp(ev) {
    if (ev && ev.pointerId !== undefined) pointerIds.delete(ev.pointerId);
  }

  function onTouchStart() {
    markInteraction();
  }

  function onWindowBlur() {
    pointerIds.clear();
  }

  function bindGlobalEvents() {
    window.addEventListener('resize', fitGame, { passive: true });
    window.addEventListener('orientationchange', fitGame, { passive: true });
    if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
      window.visualViewport.addEventListener('resize', fitGame, { passive: true });
    }
    window.addEventListener('keydown', onGlobalKeyCapture, true);
    window.addEventListener('keydown', onGlobalKeyDown, false);
    window.addEventListener('pointerdown', onGlobalPointerDown, { passive: true, capture: true });
    window.addEventListener('pointerup', onGlobalPointerUp, { passive: true, capture: true });
    window.addEventListener('pointercancel', onGlobalPointerUp, { passive: true, capture: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true, capture: true, once: true });
    window.addEventListener('blur', onWindowBlur, false);
    if (gameEl) gameEl.addEventListener('error', onImageError, true);
  }

  /* ------------------------------------------------------------
   * 对外控制器 a（公开 API）
   * ---------------------------------------------------------- */

  // 切屏：home | select | studio | run。切屏前调用 a.save()，不阻塞渲染。
  a.go = function (screen) {
    if (typeof screen !== 'string' || SCREENS.indexOf(screen) < 0) {
      pushToast('无法切换到未知界面');
      return false;
    }
    if (!booted) {
      pendingGo = screen;
      return false;
    }
    let target = screen;
    if (target === 'run' && !a.r) {
      pushToast('暂无进行中的旅程，请先开始新旅程');
      if (screenName === 'home') return false;
      target = 'home';
    }
    const resolved = resolveScreen(target);
    if (resolved.error) {
      pushToast(resolved.error);
      return false;
    }
    if (target !== 'home') removeStartupToast();

    if (skipNextSave) {
      skipNextSave = false;
    } else {
      try {
        const p = a.save();
        if (p && typeof p.catch === 'function') p.catch(function () { /* 异步保存错误已由 a.save 提示 */ });
      } catch (err) { /* 忽略保存启动错误 */ }
    }

    sceneVersion++;
    const myVersion = sceneVersion;
    clearEscTimers();
    purgePopups();
    cleanupCurrentScreen();
    if (sceneVersion !== myVersion) return false;
    pointerIds = new Set();
    return mountResolved(target, resolved);
  };

  // 新旅程：构造 W.Run.create，处理覆盖询问，随后进入 run。
  a.start = async function (roster, jobs, skillJob, seed) {
    if (!booted) {
      pushToast('游戏尚在载入，请稍候');
      return null;
    }
    if (startBusy) return null;
    startBusy = true;
    try {
      const gen = sceneVersion;
      if (a.r) {
        const ok = await a.confirm(
          '覆盖现有旅程',
          '开始新旅程会覆盖当前的冒险进度，已解锁的图鉴、角色立绘与设置会保留。',
          '重新出发'
        );
        if (!ok || gen !== sceneVersion) return null;
      }
      if (!W.Run || typeof W.Run.create !== 'function') {
        pushToast('旅程模块尚未就绪，无法开始新旅程');
        return null;
      }
      let finalSeed = seed;
      if (finalSeed === undefined || finalSeed === null || finalSeed === '') finalSeed = Date.now() >>> 0;
      let run = null;
      try {
        run = W.Run.create(finalSeed, roster, jobs, skillJob);
      } catch (err) {
        pushToast('新旅程创建失败：' + errorText(err));
        return null;
      }
      if (!run || typeof run !== 'object') {
        pushToast('新旅程创建失败');
        return null;
      }
      a.r = run;
      a.go('run');
      return run;
    } finally {
      startBusy = false;
    }
  };

  // 续档入口：已有 a.r 时统一走 go('run')。
  a.resume = function () {
    if (!a.r) {
      pushToast('暂无可继续的旅程');
      return false;
    }
    return a.go('run');
  };

  // 音效
  a.audio = function (key) {
    if (userInteracted) unlockAudio();
    if (!key || !W.Audio || typeof W.Audio.sfx !== 'function') return;
    try { W.Audio.sfx(String(key)); } catch (err) { /* 忽略音频错误 */ }
  };

  // 短提示
  a.toast = function (text, duration) {
    pushToast(text, duration);
  };

  // 异步排队保存当前状态，返回 Promise<boolean>。
  a.save = function () {
    return aSave();
  };

  // 帮助手册
  a.help = function (page = 'battle') {
    const p = page === undefined || page === null || page === '' ? 'battle' : String(page);
    if (W.Help && typeof W.Help.open === 'function') {
      try {
        return W.Help.open(a, p);
      } catch (err) {
        pushToast('帮助加载失败：' + errorText(err));
      }
    } else {
      pushToast('帮助手册尚未装订完成');
    }
    return a.modal('操作手册', '<p class="shell-message">帮助手册暂时不可用，请稍后再试。</p>', null, 560);
  };

  // 是否有弹窗（含暂停、确认、询问、音量面板）。
  a.paused = function () {
    return popups.length > 0;
  };

  // 居中可关闭弹窗；返回关闭函数。bind(bodyElement, closeFunction) 同步调用。
  a.modal = function (title, html, bind = null, width = 720) {
    const entry = openPopup({
      kind: 'modal',
      title: title,
      html: html,
      width: width,
      closable: true,
      dismissBackdrop: true,
      bind: bind
    });
    if (!entry) return function () {};
    return function (result) { entry.close(result); };
  };

  // 确认对话框，返回 Promise<boolean>。
  a.confirm = function (title, message, yesLabel = '确定') {
    const entry = openPopup({
      kind: 'confirm',
      title: title,
      message: message,
      yesLabel: yesLabel,
      width: 560,
      closable: true,
      dismissBackdrop: true,
      bind: null
    });
    if (!entry) return Promise.resolve(false);
    return entry.promise.then(function (value) { return value === true; });
  };

  // 不可关闭的选项对话框，返回 Promise<从 0 开始的 index>。
  a.ask = function (title, html, options) {
    let opts = [];
    if (Array.isArray(options)) {
      opts = options.map(function (opt) { return stringValue(opt); });
    }
    if (!opts.length) opts = ['好的'];
    const entry = openPopup({
      kind: 'ask',
      title: title,
      html: html,
      options: opts,
      width: 620,
      closable: false,
      dismissBackdrop: false,
      bind: null
    });
    if (!entry) return Promise.resolve(-1);
    return entry.promise.then(function (value) {
      const n = Number(value);
      return Number.isInteger(n) && n >= 0 ? n : -1;
    });
  };

  // 安全立绘 img 标签；按损伤档逐级向轻档回退，先取角色自有图片（至常态），再用内置战损与常态图。
  a.portrait = function (p, mode = 'normal', cls = '') {
    return portraitHtml(p, mode, cls);
  };

  a.portraitHtml = function (p, mode = 'normal', cls = '') {
    return portraitHtml(p, mode, cls);
  };

  a.portraitCandidates = function (p, mode = 'normal') {
    return portraitCandidates(p, mode);
  };

  // 供 Fight 在蓄力/手瞄期间登记取消守卫，Esc 将先让 Fight 处理而不抢开暂停。
  a.setEscapeGuard = function (fn) {
    escapeGuard = typeof fn === 'function' ? fn : null;
  };

  W.App = a;
  W.app = a;

  /* ------------------------------------------------------------
   * 初始化
   * ---------------------------------------------------------- */

  function initApp() {
    gameEl = document.getElementById('game');
    if (!gameEl) return;
    bootOverlayEl = document.getElementById('shell-boot');
    bootErrorEl = document.getElementById('shell-boot-error');
    bootErrorTextEl = document.getElementById('shell-boot-error-text');
    bootRetryBtn = document.getElementById('shell-boot-retry');
    popupsLayer = document.getElementById('shell-popups');
    toastLayer = document.getElementById('shell-toasts');

    if (!popupsLayer) {
      popupsLayer = document.createElement('div');
      popupsLayer.id = 'shell-popups';
      popupsLayer.className = 'shell-popups';
      gameEl.appendChild(popupsLayer);
    }
    if (!toastLayer) {
      toastLayer = document.createElement('div');
      toastLayer.id = 'shell-toasts';
      toastLayer.className = 'shell-toasts';
      toastLayer.setAttribute('role', 'status');
      toastLayer.setAttribute('aria-live', 'polite');
      gameEl.appendChild(toastLayer);
    }
    buildToolbar();
    bindGlobalEvents();
    fitGame();
    if (bootRetryBtn) bootRetryBtn.addEventListener('click', onRetryClick);
    boot();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp, { once: true });
  } else {
    initApp();
  }
})();
