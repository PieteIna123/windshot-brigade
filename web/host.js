(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const TITLE = '风铳旅团';
  const SCHEMA_VERSION = 1;
  const MAX_STATE_BYTES = 4 * 1024 * 1024;
  const READY_TIMEOUT_MS = 1500;
  const CONFLICT_STATUS = '存档冲突：已有更新进度，请选择保留当前并新开档或重新载入';
  const GAME_ID = 'windshot-brigade';
  const DEFAULT_PAINT_MODE = 'turbo';
  const DEFAULT_PAINT_PORT = 8188;
  const WEAR_MODES = ['normal', 'd75', 'damage', 'd25', 'ko'];
  const MAX_BRUSH_SEED = 2147483647;
  const EXT_CALL_ERROR = '调用绘图扩展失败，请更新或重启邻舍以加载本游戏扩展';
  const MAX_LORAS = 5;
  const MAX_LORA_PATH = 240;
  const LORA_SUFFIX = '.safetensors';
  const MIN_LORA_WEIGHT = -10;
  const MAX_LORA_WEIGHT = 10;
  const MAX_TRIGGER_LENGTH = 300;
  const LORA_LIST_FAIL = '获取本地 LoRA 列表失败，请确认邻舍已启动 ComfyUI 并检查绘画端口设置后重试';
  const LORA_LIST_FORMAT = '获取本地 LoRA 列表失败：宿主返回数据格式异常';
  const BINDINGS_FAIL = '读取角色 LoRA 绑定失败，请稍后重试';
  const BINDINGS_FORMAT = '读取角色 LoRA 绑定失败：宿主返回数据格式异常';
  let opened = false;
  let openPromise = null;
  let onlineFlag = false;
  let sdkRef = null;
  let rawSdk = null;
  let statusText = '尚未连接邻舍宿主';

  let sessionId = null;
  let revision = 0;
  let pendingNewId = null;
  let conflictFlag = false;
  let forking = false;
  let cachedResult = null;
  let savedSnapshot = null;
  let conflictLatest = null;

  let queue = [];
  let processing = false;
  let lastQueuedJob = null;
  let idleWaiters = [];

  function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function cloneJson(value) {
    if (value === null) return null;
    if (typeof value === 'undefined') return undefined;
    return JSON.parse(JSON.stringify(value));
  }

  function utf8Length(text) {
    let bytes = 0;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (code < 0x80) {
        bytes += 1;
      } else if (code < 0x800) {
        bytes += 2;
      } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
        const next = text.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          bytes += 4;
          i++;
        } else {
          bytes += 3;
        }
      } else {
        bytes += 3;
      }
    }
    return bytes;
  }

  function getSdk() {
    try {
      if (typeof window !== 'undefined' && window && window.LinSheGameSDK) return window.LinSheGameSDK;
    } catch (e) {}
    try {
      if (globalThis && globalThis.LinSheGameSDK) return globalThis.LinSheGameSDK;
    } catch (e) {}
    return null;
  }

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      let settled = false;
      const timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        const err = new Error('ready timeout');
        err.code = '__HOST_READY_TIMEOUT__';
        reject(err);
      }, ms);
      Promise.resolve(promise).then(function (value) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      }, function (reason) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(reason);
      });
    });
  }

  function unsafePathChar(ch) {
    const code = ch.charCodeAt(0);
    if (code <= 0x20 || code === 0x7f) return true;
    return ch === '<' || ch === '>' || ch === '"' || ch === "'" || ch === '`' ||
      ch === '\\' || ch === '#' || ch === ';' || ch === ':';
  }

  // 仅接受宿主同源的相对绝对路径，拒绝协议相对路径、第三方地址和路径穿越。
  function cleanUrl(value) {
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
      if (unsafePathChar(path.charAt(i))) return '';
    }
    let decoded;
    try {
      decoded = decodeURIComponent(path);
    } catch (e) {
      return '';
    }
    if (decoded.charAt(0) !== '/' || decoded.charAt(1) === '/' || decoded.length < 2) return '';
    for (let i = 0; i < decoded.length; i++) {
      const ch = decoded.charAt(i);
      if (unsafePathChar(ch) || ch === '?') return '';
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
      } catch (e) {
        return '';
      }
      if (/[\s\u0000-\u001f\u007f\\#<>"'`]/.test(decodedQuery)) return '';
    }
    return s;
  }

  // 绘图扩展返回的地址必须位于本游戏当前存档的媒体目录下，且为 png 文件。
  function paintResultUrl(value, sid) {
    const clean = cleanUrl(value);
    if (!clean || typeof sid !== 'string' || !sid) return '';
    const q = clean.indexOf('?');
    const rawPath = q === -1 ? clean : clean.slice(0, q);
    let path;
    try {
      path = decodeURIComponent(rawPath);
    } catch (e) {
      return '';
    }
    const prefix = '/game-media/' + GAME_ID + '/' + sid + '/';
    if (path.indexOf(prefix) !== 0) return '';
    const file = path.slice(prefix.length);
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]*\.png$/.test(file)) return '';
    return clean;
  }

  // 绘图扩展的业务失败只透传受限的短中文提示，避免回显底层错误细节。
  function shortChineseError(value) {
    if (typeof value !== 'string') return '';
    const prefix = '缺少模型文件：';
    const suffix = '，请在 ComfyUI 中安装后重试';
    if (value.length > prefix.length + suffix.length &&
      value.slice(0, prefix.length) === prefix &&
      value.slice(value.length - suffix.length) === suffix) {
      const detail = value.slice(prefix.length, value.length - suffix.length);
      if (detail === 'anima_turboV10.safetensors' ||
        detail === 'anima_baseV10.safetensors' ||
        detail === 'anima_baseV10_txt.safetensors' ||
        detail === 'qwen_image_vae.safetensors' ||
        detail === 'dungeon_squad_style_anima_v1.safetensors') {
        return value;
      }
    }
    const s = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!s || s.length > 48) return '';
    if (!/[\u4e00-\u9fff]/.test(s)) return '';
    if (!/^[\u4e00-\u9fffA-Za-z0-9（）()、，。；：！？…—·《》「」【】“”‘’?!,\-\s]+$/.test(s)) return '';
    return s;
  }

  function cleanName(value) {
    if (typeof value !== 'string') return '';
    return value.trim();
  }

  function normalizeKeys(raw) {
    if (W.Keys && typeof W.Keys.normalize === 'function') {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const out = W.Keys.normalize(attempt === 0 ? raw : null);
          if (!isPlainObject(out)) continue;
          const cloned = cloneJson(out);
          if (isPlainObject(cloned)) return cloned;
        } catch (e) {}
      }
      return {};
    }
    if (!isPlainObject(raw)) return {};
    try {
      const cloned = JSON.parse(JSON.stringify(raw));
      return isPlainObject(cloned) ? cloned : {};
    } catch (e) {
      return {};
    }
  }

  // 绘画设置只保留模式与本地端口，非法值回落到默认的涡轮模式 8188 端口。
  function normalizePaint(raw) {
    const src = isPlainObject(raw) ? raw : {};
    const mode = src.mode === 'turbo' || src.mode === 'base' || src.mode === 'host'
      ? src.mode
      : DEFAULT_PAINT_MODE;
    let port = DEFAULT_PAINT_PORT;
    if (typeof src.port === 'number' && Number.isInteger(src.port) &&
      src.port >= 1024 && src.port <= 65535) {
      port = src.port;
    }
    return { mode: mode, port: port };
  }

  function isLoraPlainText(value, min, max) {
    if (typeof value !== 'string' || value.length < min || value.length > max) return false;
    for (const ch of value) {
      const cp = ch.codePointAt(0);
      if (cp <= 0x1f || cp === 0x7f || (cp >= 0x80 && cp <= 0x9f)) return false;
      if (cp >= 0xd800 && cp <= 0xdfff) return false;
    }
    return true;
  }

  // 与绘图扩展的 LoRA 路径规范保持一致，允许正反斜线，不接受穿越和绝对路径。
  function validLoraRequestPath(value) {
    if (typeof value !== 'string') return '';
    const path = value.trim();
    if (!path || path.length > MAX_LORA_PATH) return '';
    if (path.length <= LORA_SUFFIX.length) return '';
    if (path.slice(-LORA_SUFFIX.length) !== LORA_SUFFIX) return '';
    if (/[\u0000-\u001f\u007f]/.test(path)) return '';
    if (/[<>:"|?*]/.test(path)) return '';
    if (path.charAt(0) === '/' || path.charAt(0) === '\\') return '';
    const parts = path.split(/[\\/]/);
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part || part === '.' || part === '..') return '';
      if (/[ .]$/.test(part)) return '';
    }
    const file = parts[parts.length - 1];
    if (file.length <= LORA_SUFFIX.length) return '';
    if (file.slice(-LORA_SUFFIX.length) !== LORA_SUFFIX) return '';
    return path;
  }

  function loraPathKey(value) {
    return String(value).trim().replace(/\\/g, '/');
  }

  function normalizeRequestLoras(raw) {
    if (raw === null || typeof raw === 'undefined') return [];
    if (!Array.isArray(raw)) {
      throw new Error('LoRA 绑定数据格式无效，请重新选择后重试');
    }
    if (raw.length > MAX_LORAS) {
      throw new Error('最多只能同时使用 5 个 LoRA，请减少后重试');
    }
    const out = [];
    const seen = new Set();
    for (let i = 0; i < raw.length; i++) {
      const item = raw[i];
      if (!isPlainObject(item)) {
        throw new Error('LoRA 绑定数据格式无效，请重新选择后重试');
      }
      const path = validLoraRequestPath(item.path);
      if (!path) {
        throw new Error('LoRA 文件路径无效，请重新选择后重试');
      }
      const key = loraPathKey(path);
      if (seen.has(key)) {
        throw new Error('LoRA 绑定存在重复文件，请重新选择后重试');
      }
      seen.add(key);
      const weight = item.weight;
      if (typeof weight !== 'number' || !Number.isFinite(weight) ||
        weight < MIN_LORA_WEIGHT || weight > MAX_LORA_WEIGHT) {
        throw new Error('LoRA 权重须为 -10 至 10 之间的数值，请调整后重试');
      }
      let triggerWord = '';
      if (typeof item.triggerWord === 'string') {
        triggerWord = item.triggerWord;
      } else if (item.triggerWord !== null && typeof item.triggerWord !== 'undefined') {
        throw new Error('LoRA 触发词格式无效，请重新选择后重试');
      }
      if (!isLoraPlainText(triggerWord, 0, MAX_TRIGGER_LENGTH)) {
        throw new Error('LoRA 触发词格式无效，请重新选择后重试');
      }
      out.push({ path: path, weight: weight, triggerWord: triggerWord });
    }
    return out;
  }

  // 完全不提供 options 时返回 null，以维持旧版 /paint 请求与返回值。
  function parseImageOptions(options) {
    if (options === null || typeof options === 'undefined') return null;
    if (!isPlainObject(options)) {
      throw new Error('绘图选项格式无效，请刷新页面后重试');
    }
    const loras = normalizeRequestLoras(options.loras);
    let seed = 0;
    if (options.seed !== null && typeof options.seed !== 'undefined') {
      if (typeof options.seed !== 'number' || !Number.isInteger(options.seed) ||
        options.seed < 0 || options.seed > MAX_BRUSH_SEED) {
        throw new Error('随机种子须为 0 至 2147483647 之间的整数');
      }
      seed = options.seed;
    }
    return {
      loras: loras,
      seed: seed,
      receipt: options.receipt === true
    };
  }

  // 核对宿主真实加载的 LoRA 数量、路径（正反斜线等价）与权重。
  function validateLoadedLoras(loaded, requested) {
    if (!Array.isArray(loaded)) {
      throw new Error('绘图返回的 LoRA 加载记录格式异常，请重试');
    }
    if (loaded.length !== requested.length) {
      throw new Error('绘图返回的 LoRA 加载数量与请求不符，请检查本地模型后重试');
    }
    const items = [];
    for (let i = 0; i < loaded.length; i++) {
      const raw = loaded[i];
      if (!isPlainObject(raw) || typeof raw.path !== 'string' || !raw.path.trim() ||
        typeof raw.weight !== 'number' || !Number.isFinite(raw.weight)) {
        throw new Error('绘图返回的 LoRA 加载记录格式异常，请重试');
      }
      items.push({ path: raw.path, weight: raw.weight });
    }
    const used = new Array(items.length).fill(false);
    for (let i = 0; i < requested.length; i++) {
      const want = requested[i];
      const wantKey = loraPathKey(want.path);
      let found = -1;
      for (let j = 0; j < items.length; j++) {
        if (used[j]) continue;
        if (loraPathKey(items[j].path) === wantKey) {
          found = j;
          break;
        }
      }
      if (found === -1) {
        throw new Error('绘图返回的 LoRA 加载路径与请求不符，请检查本地模型后重试');
      }
      if (items[found].weight !== want.weight) {
        throw new Error('绘图返回的 LoRA 加载权重与请求不符，请重试');
      }
      used[found] = true;
    }
    for (let j = 0; j < used.length; j++) {
      if (!used[j]) {
        throw new Error('绘图返回的 LoRA 加载路径与请求不符，请检查本地模型后重试');
      }
    }
    return items;
  }

  // 指定种子必须原样返回；0 表示随机，宿主应返回 1..2147483647 的有效种子。
  function validatePaintSeed(value, requestedSeed) {
    if (typeof value !== 'number' || !Number.isInteger(value) ||
      value < 1 || value > MAX_BRUSH_SEED) {
      throw new Error('绘图返回的随机种子无效，请重试');
    }
    if (requestedSeed !== 0 && value !== requestedSeed) {
      throw new Error('绘图返回的随机种子与请求不符，请重试');
    }
    return value;
  }

  function normalizeBindingItems(raw) {
    if (!Array.isArray(raw) || raw.length > MAX_LORAS) {
      throw new Error(BINDINGS_FORMAT);
    }
    const out = [];
    const seen = new Set();
    for (let i = 0; i < raw.length; i++) {
      const item = raw[i];
      if (!isPlainObject(item)) throw new Error(BINDINGS_FORMAT);
      const path = validLoraRequestPath(item.path);
      if (!path) throw new Error(BINDINGS_FORMAT);
      const key = loraPathKey(path);
      if (seen.has(key)) throw new Error(BINDINGS_FORMAT);
      seen.add(key);
      const weight = item.weight;
      if (typeof weight !== 'number' || !Number.isFinite(weight) ||
        weight < MIN_LORA_WEIGHT || weight > MAX_LORA_WEIGHT) {
        throw new Error(BINDINGS_FORMAT);
      }
      let triggerWord = '';
      if (typeof item.triggerWord === 'string') {
        triggerWord = item.triggerWord;
      } else if (item.triggerWord !== null && typeof item.triggerWord !== 'undefined') {
        throw new Error(BINDINGS_FORMAT);
      }
      if (!isLoraPlainText(triggerWord, 0, MAX_TRIGGER_LENGTH)) {
        throw new Error(BINDINGS_FORMAT);
      }
      out.push({ path: path, weight: weight, triggerWord: triggerWord });
    }
    return out;
  }

  function safeArrayClone(value) {
    if (!Array.isArray(value)) return null;
    try {
      const cloned = cloneJson(value);
      return Array.isArray(cloned) ? cloned : null;
    } catch (e) {
      return null;
    }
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
      const name = cleanName(rawName);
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
      const name = cleanName(raw.name);
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const loras = [];
      if (Array.isArray(raw.loras)) {
        for (let j = 0; j < raw.loras.length; j++) {
          const l = raw.loras[j];
          if (!isPlainObject(l)) continue;
          const path = cleanName(l.path);
          if (!path) continue;
          const weight = typeof l.weight === 'number' && Number.isFinite(l.weight) ? l.weight : 1;
          loras.push({
            path: path,
            weight: weight,
            triggerWord: cleanName(l.triggerWord)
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
      } catch (e) {}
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
      } catch (e) {}
    }
    return fallbackCleanBrush(input);
  }

  // 与 app.js / studio.js 共用码点计数规则，保留 0–11 的内置角色改名映射。
  function normalizeCastNames(raw) {
    const out = {};
    if (!isPlainObject(raw)) return out;
    for (let i = 0; i < 12; i += 1) {
      const value = raw[String(i)];
      if (typeof value !== 'string') continue;
      const name = Array.from(value.trim()).slice(0, 12).join('').trim();
      if (name) out[String(i)] = name;
    }
    return out;
  }

  function defaultProfile() {
    return {
      volume: 0.38,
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
      paint: normalizePaint(null),
      best: 0,
      keys: normalizeKeys()
    };
  }

  function normalizeProfile(raw) {
    const src = isPlainObject(raw) ? raw : {};

    let volume = 0.38;
    if (typeof src.volume === 'number' && Number.isFinite(src.volume)) {
      volume = Math.max(0, Math.min(1, src.volume));
    }
    let speed = 1;
    if (typeof src.speed === 'number' && Number.isFinite(src.speed) && src.speed > 0) {
      speed = src.speed;
    }
    const shake = typeof src.shake === 'boolean' ? src.shake : true;
    const pixelArt = src.pixelArt === 'classic' ? 'classic' : 'art';
    const portraitFit = src.portraitFit === 'tall' ? 'tall' : 'cover';

    const unlocked = [];
    if (Array.isArray(src.unlocked)) {
      const seen = new Set();
      for (let i = 0; i < src.unlocked.length; i++) {
        const name = cleanName(src.unlocked[i]);
        if (!name || seen.has(name)) continue;
        seen.add(name);
        unlocked.push(name);
      }
    }

    const custom = [];
    if (Array.isArray(src.custom)) {
      const seen = new Set();
      for (let i = 0; i < src.custom.length; i++) {
        const item = src.custom[i];
        if (!isPlainObject(item)) continue;
        const name = cleanName(item.name);
        if (!name || seen.has(name)) continue;
        seen.add(name);
        const look = typeof item.look === 'number' && Number.isInteger(item.look) &&
          item.look >= 0 && item.look <= 11 ? item.look : 0;
        const entry = {
          name: name,
          look: look,
          normal: cleanUrl(item.normal),
          damage: cleanUrl(item.damage)
        };
        if (Object.prototype.hasOwnProperty.call(item, 'pixel')) entry.pixel = cleanUrl(item.pixel);
        entry.d75 = cleanUrl(item.d75);
        entry.d25 = cleanUrl(item.d25);
        entry.cutin = cleanUrl(item.cutin);
        entry.ko = cleanUrl(item.ko);
        if (item.foe === true) {
          entry.foe = true;
          entry.boss = item.boss === true;
          entry.brief = typeof item.brief === 'string' ? item.brief.trim().slice(0, 2000) : '';
        }
        custom.push(entry);
      }
    }

    const edits = [];
    if (Array.isArray(src.edits)) {
      const seen = new Set();
      for (let i = 0; i < src.edits.length; i++) {
        const item = src.edits[i];
        if (!isPlainObject(item)) continue;
        const name = cleanName(item.name);
        if (!name || seen.has(name)) continue;
        seen.add(name);
        edits.push({
          name: name,
          normal: cleanUrl(item.normal),
          damage: cleanUrl(item.damage),
          pixel: cleanUrl(item.pixel),
          d75: cleanUrl(item.d75),
          d25: cleanUrl(item.d25),
          cutin: cleanUrl(item.cutin),
          ko: cleanUrl(item.ko)
        });
      }
    }

    let best = 0;
    if (typeof src.best === 'number' && Number.isFinite(src.best) && src.best >= 0) {
      best = src.best;
    }

    const out = {};
    out.volume = volume;
    out.speed = speed;
    out.shake = shake;
    out.cutin = src.cutin !== false;
    out.pixelArt = pixelArt;
    out.portraitFit = portraitFit;
    out.unlocked = unlocked;
    out.custom = custom;
    out.edits = edits;
    out.castNames = normalizeCastNames(src.castNames);
    out.wear = safeArrayClone(src.wear) || [];
    out.brush = [];
    out.paint = normalizePaint(src.paint);
    out.best = best;
    out.keys = normalizeKeys(src.keys);
    out.wear = cleanWearArray(out);
    out.brush = cleanBrushArray(src.brush);
    return out;
  }

  function buildSnapshot(profile, r) {
    let run;
    if (r === null || typeof r === 'undefined') {
      run = null;
    } else if (isPlainObject(r)) {
      run = r;
    } else {
      return { error: '单局数据格式无效，无法保存' };
    }

    let normalizedProfile;
    try {
      normalizedProfile = normalizeProfile(profile);
    } catch (e) {
      return { error: '存档数据无法序列化，无法保存' };
    }

    const state = {
      schemaVersion: SCHEMA_VERSION,
      profile: normalizedProfile,
      r: run
    };

    let json;
    try {
      json = JSON.stringify(state);
      if (typeof json !== 'string') return { error: '存档数据无法序列化，无法保存' };
    } catch (e) {
      return { error: '存档数据无法序列化，无法保存' };
    }

    const bytes = utf8Length(json);
    if (bytes > MAX_STATE_BYTES) {
      return { error: '存档数据超过4MiB上限，无法保存' };
    }

    let cloned;
    try {
      cloned = JSON.parse(json);
    } catch (e) {
      return { error: '存档数据无法序列化，无法保存' };
    }
    if (!isPlainObject(cloned) || cloned.schemaVersion !== SCHEMA_VERSION ||
      !isPlainObject(cloned.profile) || !(cloned.r === null || isPlainObject(cloned.r))) {
      return { error: '单局数据格式无效，无法保存' };
    }

    return { state: cloned, stateString: json, bytes: bytes };
  }

  function pickRevision(value) {
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return value;
    if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
      const n = Number(value.trim());
      if (Number.isSafeInteger(n) && n >= 0) return n;
    }
    return null;
  }

  function extractList(raw) {
    if (Array.isArray(raw)) return raw;
    if (isPlainObject(raw) && Array.isArray(raw.saves)) return raw.saves;
    return null;
  }

  function parseStoredSave(save, summary) {
    if (!isPlainObject(save)) return null;

    let sid = '';
    if (typeof save.sessionId === 'string' && save.sessionId.trim()) sid = save.sessionId;
    else if (isPlainObject(summary) && typeof summary.sessionId === 'string' && summary.sessionId.trim()) {
      sid = summary.sessionId;
    }
    if (!sid) return null;

    let rev = pickRevision(save.revision);
    if (rev === null && isPlainObject(summary)) rev = pickRevision(summary.revision);
    if (rev === null) rev = 0;

    if (!isPlainObject(save.state)) return null;
    let json;
    let cloned;
    try {
      json = JSON.stringify(save.state);
      if (typeof json !== 'string') return null;
      if (utf8Length(json) > MAX_STATE_BYTES) return null;
      cloned = JSON.parse(json);
    } catch (e) {
      return null;
    }
    if (!isPlainObject(cloned)) return null;
    if (cloned.schemaVersion !== SCHEMA_VERSION) return null;
    if (!isPlainObject(cloned.profile)) return null;
    if (!Object.prototype.hasOwnProperty.call(cloned, 'r')) return null;
    if (!(cloned.r === null || isPlainObject(cloned.r))) return null;

    let profile;
    try {
      profile = normalizeProfile(cloned.profile);
    } catch (e) {
      return null;
    }
    const title = typeof save.title === 'string' && save.title ? save.title : TITLE;
    return {
      sessionId: sid,
      title: title,
      revision: rev,
      profile: profile,
      r: cloned.r
    };
  }

  function errorText(err, depth) {
    const level = typeof depth === 'number' ? depth : 0;
    if (level > 3 || err === null || typeof err === 'undefined') return '';
    if (typeof err === 'string') return err;
    if (typeof err === 'number' || typeof err === 'boolean') return String(err);
    if (typeof err !== 'object') return '';
    const parts = [];
    const keys = ['name', 'code', 'type', 'status', 'statusCode', 'reason', 'message', 'error'];
    for (let i = 0; i < keys.length; i++) {
      let value;
      try {
        value = err[keys[i]];
      } catch (e) {
        continue;
      }
      if (typeof value === 'string' || typeof value === 'number') {
        parts.push(String(value));
      } else if (value && typeof value === 'object') {
        parts.push(errorText(value, level + 1));
      }
    }
    try {
      if (err.cause) parts.push(errorText(err.cause, level + 1));
    } catch (e) {}
    return parts.join(' ');
  }

  function isConflictError(err) {
    if (!err) return false;
    if (typeof err === 'object') {
      try {
        if (err.conflict === true) return true;
      } catch (e) {}
    }
    const text = errorText(err).toLowerCase();
    if (!text) return false;
    return /(^|[^a-z0-9])(409|412)([^0-9]|$)|conflict|revision|stale|outdated|precondition|if-match|etag|mismatch|version[_\s-]*(error|conflict|mismatch|stale|old|outdated|changed)|版本|修订|冲突|已被修改|已被更新|已过期|过旧/.test(text);
  }

  function isConflictValue(value) {
    if (value === null || typeof value === 'undefined') return false;
    if (typeof value === 'string') return isConflictError(value);
    if (typeof value !== 'object') return false;
    try {
      if (value.conflict === true) return true;
      if (value.ok === false || value.success === false || value.error) {
        if (isConflictError(value)) return true;
        if (value.error && isConflictError(value.error)) return true;
      }
    } catch (e) {}
    return false;
  }

  function parseWriteReturn(ret, sentRev) {
    if (ret === null || typeof ret === 'undefined' || ret === false) return { ok: false };
    if (typeof ret === 'number' || typeof ret === 'string') {
      const numericRev = pickRevision(ret);
      if (numericRev === null) return { ok: false };
      return { ok: true, revision: numericRev, sessionId: null };
    }
    if (!isPlainObject(ret)) return { ok: false };
    try {
      if (ret.conflict === true || ret.ok === false || ret.success === false || !!ret.error) {
        return { ok: false };
      }
    } catch (e) {
      return { ok: false };
    }
    let obj = ret;
    try {
      if (isPlainObject(ret.save)) obj = ret.save;
      else if (isPlainObject(ret.data)) obj = ret.data;
    } catch (e) {
      return { ok: false };
    }
    try {
      if (obj.conflict === true) return { ok: false };
    } catch (e) {
      return { ok: false };
    }
    let newRev = pickRevision(obj.revision);
    if (newRev === null) newRev = pickRevision(ret.revision);
    if (newRev === null) newRev = sentRev + 1;
    let sid = null;
    if (typeof obj.sessionId === 'string' && obj.sessionId.trim()) sid = obj.sessionId;
    else if (typeof ret.sessionId === 'string' && ret.sessionId.trim()) sid = ret.sessionId;
    return { ok: true, revision: newRev, sessionId: sid };
  }

  function makeUuid() {
    let c = null;
    try {
      if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') c = crypto;
    } catch (e) {}
    if (!c) {
      try {
        if (globalThis && globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
          c = globalThis.crypto;
        }
      } catch (e) {}
    }
    if (!c) {
      try {
        if (typeof window !== 'undefined' && window && window.crypto &&
          typeof window.crypto.randomUUID === 'function') {
          c = window.crypto;
        }
      } catch (e) {}
    }
    if (!c) throw new Error('crypto.randomUUID unavailable');
    const id = c.randomUUID();
    if (typeof id !== 'string' || !id) throw new Error('invalid uuid');
    return id;
  }

  async function handshake() {
    const sdk = getSdk();
    rawSdk = sdk;
    if (!sdk) {
      return {
        ok: false,
        status: '独立试玩模式（未检测到邻舍宿主）',
        notice: '未检测到邻舍宿主，当前为独立试玩模式，进度仅保存在内存中。'
      };
    }

    let readyValue;
    try {
      readyValue = sdk.ready;
    } catch (e) {
      return {
        ok: false,
        status: '独立试玩模式（握手失败）',
        notice: '连接邻舍宿主失败，当前为独立试玩模式，进度仅保存在内存中。'
      };
    }
    if (typeof readyValue === 'undefined' || readyValue === null) {
      return {
        ok: false,
        status: '独立试玩模式（握手失败）',
        notice: '邻舍宿主尚未就绪，当前为独立试玩模式，进度仅保存在内存中。'
      };
    }

    let readyPromise;
    try {
      readyPromise = typeof readyValue === 'function' ? readyValue.call(sdk) : readyValue;
    } catch (e) {
      return {
        ok: false,
        status: '独立试玩模式（握手失败）',
        notice: '连接邻舍宿主失败，当前为独立试玩模式，进度仅保存在内存中。'
      };
    }

    try {
      await withTimeout(Promise.resolve(readyPromise), READY_TIMEOUT_MS);
    } catch (err) {
      if (err && err.code === '__HOST_READY_TIMEOUT__') {
        return {
          ok: false,
          status: '独立试玩模式（连接超时）',
          notice: '连接邻舍宿主超时，当前为独立试玩模式，进度仅保存在内存中。'
        };
      }
      return {
        ok: false,
        status: '独立试玩模式（握手失败）',
        notice: '连接邻舍宿主失败，当前为独立试玩模式，进度仅保存在内存中。'
      };
    }

    let save = null;
    try {
      save = sdk.save;
    } catch (e) {
      save = null;
    }
    if (!save || typeof save.list !== 'function' || typeof save.load !== 'function' ||
      typeof save.write !== 'function') {
      return {
        ok: false,
        status: '独立试玩模式（宿主存档接口不可用）',
        notice: '邻舍宿主存档接口不可用，当前为独立试玩模式，进度仅保存在内存中。'
      };
    }

    sdkRef = sdk;
    onlineFlag = true;
    return { ok: true };
  }

  async function readLatestValid() {
    if (!sdkRef || !sdkRef.save) throw new Error('no sdk save');
    const rawList = await sdkRef.save.list();
    const list = extractList(rawList);
    if (!list) throw new Error('bad save list');

    const seen = new Set();
    let skipped = false;
    let loadFailed = false;
    for (let i = 0; i < list.length; i++) {
      const summary = list[i];
      if (!isPlainObject(summary)) {
        skipped = true;
        continue;
      }
      const sid = typeof summary.sessionId === 'string' ? summary.sessionId : '';
      if (!sid || !sid.trim()) {
        skipped = true;
        continue;
      }
      if (seen.has(sid)) continue;
      seen.add(sid);
      let loaded = null;
      try {
        loaded = await sdkRef.save.load(sid);
      } catch (e) {
        loadFailed = true;
        skipped = true;
        continue;
      }
      const parsed = parseStoredSave(loaded, summary);
      if (parsed) {
        return {
          found: true,
          save: parsed,
          skipped: skipped,
          loadFailed: loadFailed,
          count: list.length
        };
      }
      skipped = true;
    }
    return {
      found: false,
      skipped: skipped,
      loadFailed: loadFailed,
      count: list.length
    };
  }

  function adopt(save) {
    sessionId = save.sessionId;
    revision = save.revision;
    pendingNewId = null;
    conflictFlag = false;
    conflictLatest = null;
    savedSnapshot = null;
  }

  function cloneResult(result) {
    const base = result && typeof result === 'object' ? result : {
      profile: defaultProfile(),
      r: null,
      notice: ''
    };
    return {
      profile: cloneJson(base.profile),
      r: base.r === null || typeof base.r === 'undefined' ? null : cloneJson(base.r),
      notice: typeof base.notice === 'string' ? base.notice : ''
    };
  }

  function notifyIdle() {
    const waiters = idleWaiters;
    idleWaiters = [];
    for (let i = 0; i < waiters.length; i++) {
      try {
        waiters[i]();
      } catch (e) {}
    }
  }

  function waitQueueIdle() {
    if (!processing && queue.length === 0) return Promise.resolve();
    return new Promise(function (resolve) {
      idleWaiters.push(resolve);
    });
  }

  async function markConflict() {
    conflictFlag = true;
    pendingNewId = null;
    conflictLatest = null;
    statusText = CONFLICT_STATUS;
    if (onlineFlag && sdkRef) {
      try {
        const read = await readLatestValid();
        if (read && read.found) {
          conflictLatest = {
            sessionId: read.save.sessionId,
            revision: read.save.revision
          };
        }
      } catch (e) {}
    }
    return false;
  }

  async function detectRemoteRevisionChange(sid, sentRev) {
    if (!sdkRef || !sdkRef.save) return false;
    let list = null;
    try {
      list = extractList(await sdkRef.save.list());
    } catch (e) {
      list = null;
    }
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const summary = list[i];
        if (!isPlainObject(summary)) continue;
        if (summary.sessionId !== sid) continue;
        const remoteRev = pickRevision(summary.revision);
        if (remoteRev !== null && remoteRev !== sentRev) return true;
        break;
      }
    }
    try {
      const loaded = await sdkRef.save.load(sid);
      if (isPlainObject(loaded)) {
        const remoteRev = pickRevision(loaded.revision);
        if (remoteRev !== null && remoteRev !== sentRev) return true;
      }
    } catch (e) {}
    return false;
  }

  async function handleWriteFailure(sid, sentRev, err) {
    let isConflict = isConflictError(err);
    if (!isConflict) {
      try {
        isConflict = await detectRemoteRevisionChange(sid, sentRev);
      } catch (e) {
        isConflict = false;
      }
    }
    if (isConflict) return await markConflict();
    statusText = '保存失败，请稍后重试';
    return false;
  }

  async function executeJob(snap) {
    if (!onlineFlag || !sdkRef) {
      statusText = rawSdk ? '未连接邻舍宿主，无法保存' : '独立试玩模式无法保存';
      return false;
    }
    if (conflictFlag) {
      statusText = CONFLICT_STATUS;
      return false;
    }
    if (forking) {
      statusText = '正在新开存档，请稍候';
      return false;
    }

    const isNew = !sessionId;
    let sid;
    let sentRev;
    if (isNew) {
      if (!pendingNewId) {
        try {
          pendingNewId = makeUuid();
        } catch (e) {
          statusText = '无法生成存档编号，保存失败';
          return false;
        }
      }
      sid = pendingNewId;
      sentRev = 0;
    } else {
      sid = sessionId;
      sentRev = revision;
    }

    statusText = '正在保存…';
    let ret;
    try {
      ret = await sdkRef.save.write(sid, TITLE, snap.state, sentRev);
    } catch (err) {
      return await handleWriteFailure(sid, sentRev, err);
    }

    if (isConflictValue(ret)) {
      return await markConflict();
    }
    const parsed = parseWriteReturn(ret, sentRev);
    if (!parsed.ok) {
      return await handleWriteFailure(sid, sentRev, ret);
    }

    sessionId = parsed.sessionId || sid;
    revision = parsed.revision;
    pendingNewId = null;
    savedSnapshot = snap.stateString;
    conflictLatest = null;
    statusText = '已保存';
    cachedResult = {
      profile: snap.state.profile,
      r: snap.state.r,
      notice: ''
    };
    return true;
  }

  async function pump() {
    if (processing) return;
    processing = true;
    try {
      while (queue.length > 0) {
        const job = queue.shift();
        let ok = false;
        try {
          ok = await executeJob(job.snapshot);
        } catch (e) {
          ok = false;
          statusText = '保存失败，请稍后重试';
        }
        job.done = true;
        try {
          job.resolve(ok);
        } catch (e) {}
      }
    } finally {
      processing = false;
      if (queue.length > 0) {
        pump();
      } else {
        notifyIdle();
      }
    }
  }

  function enqueueSnapshot(snap) {
    if (!onlineFlag || !sdkRef) {
      statusText = rawSdk ? '未连接邻舍宿主，无法保存' : '独立试玩模式无法保存';
      return Promise.resolve(false);
    }
    if (forking) {
      statusText = '正在新开存档，请稍候';
      return Promise.resolve(false);
    }
    if (conflictFlag) {
      statusText = CONFLICT_STATUS;
      return Promise.resolve(false);
    }

    const last = lastQueuedJob;
    if (last && !last.done && last.snapshot.stateString === snap.stateString) {
      return last.promise;
    }
    if (!processing && queue.length === 0 && sessionId && savedSnapshot === snap.stateString) {
      statusText = '已保存';
      return Promise.resolve(true);
    }

    let resolveJob;
    const promise = new Promise(function (resolve) {
      resolveJob = resolve;
    });
    const job = {
      snapshot: snap,
      done: false,
      resolve: resolveJob,
      promise: promise
    };
    queue.push(job);
    lastQueuedJob = job;
    pump();
    return promise;
  }

  async function performInitialOpen() {
    statusText = '正在连接邻舍宿主…';
    let hs;
    try {
      hs = await handshake();
    } catch (e) {
      hs = {
        ok: false,
        status: '独立试玩模式（握手失败）',
        notice: '连接邻舍宿主失败，当前为独立试玩模式，进度仅保存在内存中。'
      };
    }

    if (!hs || !hs.ok) {
      onlineFlag = false;
      sdkRef = null;
      conflictFlag = false;
      sessionId = null;
      revision = 0;
      pendingNewId = null;
      savedSnapshot = null;
      conflictLatest = null;
      statusText = (hs && hs.status) || '独立试玩模式（握手失败）';
      cachedResult = {
        profile: defaultProfile(),
        r: null,
        notice: (hs && hs.notice) || '连接邻舍宿主失败，当前为独立试玩模式，进度仅保存在内存中。'
      };
      opened = true;
      return cloneResult(cachedResult);
    }

    let read = null;
    let failed = false;
    try {
      read = await readLatestValid();
    } catch (e) {
      failed = true;
    }

    pendingNewId = null;
    savedSnapshot = null;
    conflictLatest = null;

    if (failed) {
      conflictFlag = false;
      sessionId = null;
      revision = 0;
      statusText = '已连接邻舍宿主（读取存档失败）';
      cachedResult = {
        profile: defaultProfile(),
        r: null,
        notice: '读取存档失败，当前使用默认进度，原有存档不会被修改。'
      };
    } else if (read && read.found) {
      adopt(read.save);
      statusText = '已连接邻舍宿主';
      cachedResult = {
        profile: read.save.profile,
        r: read.save.r,
        notice: read.skipped ? '已跳过无法读取或格式异常的存档，载入较早的有效存档。' : ''
      };
    } else {
      conflictFlag = false;
      sessionId = null;
      revision = 0;
      statusText = '已连接邻舍宿主';
      const count = read ? read.count : 0;
      cachedResult = {
        profile: defaultProfile(),
        r: null,
        notice: count > 0 ? '存档格式异常或无法读取，已使用默认进度，原有存档未被修改。' : ''
      };
    }

    opened = true;
    return cloneResult(cachedResult);
  }

  async function performReopen() {
    await waitQueueIdle();
    if (!onlineFlag || !sdkRef) {
      conflictFlag = false;
      pendingNewId = null;
      savedSnapshot = null;
      conflictLatest = null;
      sessionId = null;
      revision = 0;
      statusText = rawSdk ? '未连接邻舍宿主，已返回默认进度' : '独立试玩模式（未检测到邻舍宿主）';
      cachedResult = {
        profile: defaultProfile(),
        r: null,
        notice: '未能连接邻舍宿主，已返回默认进度。'
      };
      opened = true;
      return cloneResult(cachedResult);
    }

    let read = null;
    let failed = false;
    try {
      read = await readLatestValid();
    } catch (e) {
      failed = true;
    }

    conflictFlag = false;
    pendingNewId = null;
    savedSnapshot = null;
    conflictLatest = null;

    if (failed) {
      sessionId = null;
      revision = 0;
      statusText = '重新载入存档失败，使用默认进度';
      cachedResult = {
        profile: defaultProfile(),
        r: null,
        notice: '重新载入存档失败，当前使用默认进度，原有存档不会被修改。'
      };
    } else if (read && read.found) {
      adopt(read.save);
      statusText = '已重新载入最新存档';
      cachedResult = {
        profile: read.save.profile,
        r: read.save.r,
        notice: read.skipped ? '已跳过无法读取或格式异常的存档，载入较早的有效存档。' : '已重新载入最新存档。'
      };
    } else {
      sessionId = null;
      revision = 0;
      statusText = '已连接邻舍宿主';
      const count = read ? read.count : 0;
      cachedResult = {
        profile: defaultProfile(),
        r: null,
        notice: count > 0 ? '存档格式异常或无法读取，已返回默认进度，原有存档未被修改。' : '未找到可读取的存档，已返回默认进度。'
      };
    }

    opened = true;
    return cloneResult(cachedResult);
  }

  // 初次调用完成握手与读档；冲突后再次调用会重新载入最新有效存档。
  function open() {
    if (openPromise) return openPromise;
    if (opened && !conflictFlag) {
      return Promise.resolve(cloneResult(cachedResult));
    }
    const reopen = opened && conflictFlag;
    let p;
    p = (async function () {
      try {
        return reopen ? await performReopen() : await performInitialOpen();
      } catch (e) {
        opened = true;
        conflictFlag = false;
        onlineFlag = false;
        sdkRef = null;
        sessionId = null;
        revision = 0;
        pendingNewId = null;
        savedSnapshot = null;
        conflictLatest = null;
        statusText = '读取存档失败，当前使用默认进度';
        cachedResult = {
          profile: defaultProfile(),
          r: null,
          notice: '读取出错，当前使用默认进度，原有存档不会被修改。'
        };
        return cloneResult(cachedResult);
      } finally {
        if (openPromise === p) openPromise = null;
      }
    })();
    openPromise = p;
    return p;
  }

  // 返回最近一次宿主连接状态。
  function online() {
    return !!onlineFlag;
  }

  // 返回简短中文状态。
  function status() {
    return statusText;
  }

  // 保存当前进度：调用时快照，串行写入并去重，冲突时不覆盖远端存档。
  function save(profile, r) {
    const snap = buildSnapshot(profile, r);
    if (!snap || snap.error) {
      statusText = (snap && snap.error) || '存档数据无效，无法保存';
      return Promise.resolve(false);
    }
    if (!opened) {
      if (openPromise) {
        const pending = openPromise;
        return pending.then(function () {
          return enqueueSnapshot(snap);
        }, function () {
          statusText = '尚未完成读档，无法保存';
          return false;
        });
      }
      statusText = '尚未完成读档，无法保存';
      return Promise.resolve(false);
    }
    return enqueueSnapshot(snap);
  }

  // 存档冲突时保留远端旧档，并以新的会话编号另存当前进度。
  async function fork(profile, r) {
    if (!opened) {
      statusText = '尚未完成读档，无法新开存档';
      return false;
    }
    if (!onlineFlag || !sdkRef) {
      statusText = rawSdk ? '未连接邻舍宿主，无法新开存档' : '独立试玩模式无法新开存档';
      return false;
    }
    if (!conflictFlag) {
      statusText = '当前没有存档冲突，无需新开存档';
      return false;
    }
    if (forking) {
      statusText = '正在新开存档，请稍候';
      return false;
    }

    const snap = buildSnapshot(profile, r);
    if (!snap || snap.error) {
      statusText = (snap && snap.error) || '存档数据无效，无法新开存档';
      return false;
    }

    forking = true;
    try {
      await waitQueueIdle();
      if (!conflictFlag) {
        statusText = '当前没有存档冲突，无需新开存档';
        return false;
      }
      statusText = '正在新开存档…';
      let id;
      try {
        id = makeUuid();
      } catch (e) {
        statusText = '无法生成存档编号，新开存档失败';
        return false;
      }

      let ret;
      try {
        ret = await sdkRef.save.write(id, TITLE, snap.state, 0);
      } catch (err) {
        if (isConflictError(err)) return await markConflict();
        statusText = '新开存档失败，冲突尚未解决';
        return false;
      }
      if (isConflictValue(ret)) return await markConflict();
      const parsed = parseWriteReturn(ret, 0);
      if (!parsed.ok) {
        statusText = '新开存档失败，冲突尚未解决';
        return false;
      }

      sessionId = parsed.sessionId || id;
      revision = parsed.revision;
      pendingNewId = null;
      conflictFlag = false;
      conflictLatest = null;
      savedSnapshot = null;
      statusText = '已新开存档并保存当前进度';
      cachedResult = {
        profile: snap.state.profile,
        r: snap.state.r,
        notice: ''
      };
      return true;
    } finally {
      forking = false;
    }
  }

  // 返回是否处于未解决的存档冲突状态。
  function conflict() {
    return !!conflictFlag;
  }

  // 用户明确操作后读取邻舍角色，仅返回姓名与净化后的本地立绘/头像地址并排除重名。
  async function people() {
    if (!onlineFlag || !sdkRef) throw new Error('未连接邻舍宿主，无法读取角色');
    const bridge = sdkRef.bridge;
    if (!bridge || typeof bridge.call !== 'function') throw new Error('当前宿主不支持读取邻舍角色');

    let res;
    try {
      res = await bridge.call('get_characters', {});
    } catch (e) {
      throw new Error('读取邻舍角色失败，请稍后重试');
    }

    let list = null;
    if (Array.isArray(res)) list = res;
    else if (isPlainObject(res) && Array.isArray(res.characters)) list = res.characters;
    if (!list) throw new Error('邻舍角色数据格式异常');

    const out = [];
    const seen = new Set();
    try {
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (!item || typeof item !== 'object') continue;

        let rawName = item.display_name;
        if (typeof rawName !== 'string' || !rawName.trim()) rawName = item.name;
        if (typeof rawName !== 'string') continue;
        const name = rawName.trim();
        if (!name || seen.has(name)) continue;
        seen.add(name);

        let normal = cleanUrl(item.standing_url);
        if (!normal) normal = cleanUrl(item.avatar_path);
        out.push({ name: name, normal: normal });
      }
    } catch (e) {
      throw new Error('邻舍角色数据格式异常');
    }
    return out;
  }

  // 邻舍工作流的回执来自成片 PNG 元数据：可能含全局/风格 LoRA，不再要求与请求逐项相等。
  function hostWorkflowLoaded(loaded) {
    if (!Array.isArray(loaded)) return [];
    const out = [];
    for (let i = 0; i < loaded.length && out.length < 50; i += 1) {
      const item = loaded[i];
      if (!isPlainObject(item)) continue;
      const p = typeof item.path === 'string' ? item.path.trim() : '';
      if (!p || p.length > 240 || /[\u0000-\u001f\u007f]/.test(p)) continue;
      const w = Number(item.weight);
      out.push({ path: p, weight: Number.isFinite(w) ? w : 0 });
    }
    return out;
  }

  // 区分成片元数据记录与本次请求：读不到就返回「未核实」，不再用请求值冒充实际加载。
  function hostWorkflowReceipt(res, opts) {
    const src = isPlainObject(res) ? res : {};
    const seedStatus = src.seedStatus === 'verified' || src.seedStatus === 'requested' || src.seedStatus === 'unverified'
      ? src.seedStatus : 'unverified';
    const loadedStatus = src.loadedStatus === 'verified' || src.loadedStatus === 'empty' ? src.loadedStatus : 'unverified';
    let seed = 0;
    let seedText = '';
    if (seedStatus === 'verified') {
      const v = Number(src.seed);
      if (Number.isInteger(v) && v > 0 && v <= MAX_BRUSH_SEED) seed = v;
      if (typeof src.seedText === 'string' && /^\d{1,24}$/.test(src.seedText)) seedText = src.seedText;
      else if (seed > 0) seedText = String(seed);
    } else if (seedStatus === 'requested') {
      if (typeof src.seedText === 'string' && /^\d{1,24}$/.test(src.seedText)) seedText = src.seedText;
    }
    return {
      seed: seed,
      seedText: seedText,
      seedStatus: seedStatus,
      loaded: loadedStatus === 'verified' ? hostWorkflowLoaded(src.loaded) : [],
      loadedStatus: loadedStatus,
      requested: {
        seed: opts && Number.isInteger(opts.seed) && opts.seed > 0 ? opts.seed : 0,
        loras: (opts && Array.isArray(opts.loras) ? opts.loras : []).map(function (item) {
          return { path: item.path, weight: item.weight };
        })
      }
    };
  }

  // 内置模板的回执按实际建图节点核对：像素档固定像素 LoRA 1.0，同名手选项不重复计入。
  function validateBuiltinLoaded(res, opts, kind) {
    const requested = opts && Array.isArray(opts.loras) ? opts.loras : [];
    const expected = [];
    if (kind === 'pixel') {
      const pixelPath = res && typeof res.pixelLora === 'string' ? res.pixelLora.trim() : '';
      if (!pixelPath) throw new Error('绘图返回的像素 LoRA 记录异常，请重试');
      expected.push({ path: pixelPath, weight: 1 });
      for (let i = 0; i < requested.length; i += 1) {
        if (loraPathKey(requested[i].path) === loraPathKey(pixelPath)) continue;
        expected.push({ path: requested[i].path, weight: requested[i].weight });
      }
    } else {
      for (let i = 0; i < requested.length; i += 1) {
        expected.push({ path: requested[i].path, weight: requested[i].weight });
      }
    }
    return validateLoadedLoras(res ? res.loaded : null, expected);
  }

  // 用户明确操作后生成插画：先保存进度，再按绘画设置调用宿主 ComfyUI 或本游戏绘图扩展。
  async function image(profile, r, prompt, negativePrompt, kind = 'normal', options) {
    if (!opened || !onlineFlag || !sdkRef) throw new Error('未连接邻舍宿主，无法生成图片');

    const paint = normalizePaint(isPlainObject(profile) ? profile.paint : null);
    const opts = parseImageOptions(options);
    const ok = await save(profile, r);
    if (!ok) {
      if (conflictFlag) throw new Error('存档存在冲突，无法生成图片，请先处理冲突');
      throw new Error('保存进度失败，无法生成图片');
    }
    const sid = sessionId;
    if (!sid) throw new Error('尚未建立存档，无法生成图片');

    const finalPrompt = typeof prompt === 'string' ? prompt :
      (prompt === null || typeof prompt === 'undefined' ? '' : String(prompt));
    const finalNegative = typeof negativePrompt === 'string' ? negativePrompt :
      (negativePrompt === null || typeof negativePrompt === 'undefined' ? '' : String(negativePrompt));
    let finalKind = 'normal';
    if (typeof kind === 'string') {
      const k = kind.trim().toLowerCase();
      if (/^[a-z][a-z0-9_-]{0,15}$/.test(k)) finalKind = k;
    }

    let ext = null;
    try {
      ext = sdkRef.ext;
    } catch (e) {
      ext = null;
    }
    if (!ext || typeof ext.request !== 'function') {
      throw new Error(EXT_CALL_ERROR);
    }

    const requestBody = {
      sessionId: sid,
      kind: finalKind,
      mode: paint.mode,
      port: paint.port,
      prompt: finalPrompt,
      negativePrompt: finalNegative,
      portraitFit: isPlainObject(profile) && profile.portraitFit === 'tall' ? 'tall' : 'cover'
    };
    if (opts) {
      requestBody.loras = opts.loras.map(function (item) {
        return { path: item.path, weight: item.weight, triggerWord: item.triggerWord };
      });
      requestBody.seed = opts.seed;
    }

    let res;
    try {
      res = await ext.request('/paint', {
        method: 'POST',
        body: requestBody
      });
    } catch (e) {
      throw new Error(EXT_CALL_ERROR);
    }
    if (!isPlainObject(res) || typeof res.ok !== 'boolean') {
      throw new Error(EXT_CALL_ERROR);
    }
    if (!res.ok) {
      const safe = shortChineseError(res.error);
      if (safe) throw new Error(safe);
      throw new Error('绘图失败，请检查绘画模式与端口设置后重试');
    }
    const hostWorkflow = paint.mode === 'host';
    const clean = hostWorkflow ? cleanUrl(res.url) : paintResultUrl(res.url, sid);
    if (!clean) {
      throw new Error('绘图返回的图片地址无效，请更新或重启邻舍以加载本游戏扩展后重试');
    }
    if (!opts) return clean;
    if (hostWorkflow) {
      const receipt = hostWorkflowReceipt(res, opts);
      receipt.url = clean;
      return opts.receipt ? receipt : clean;
    }
    const loaded = validateBuiltinLoaded(res, opts, finalKind);
    const seed = validatePaintSeed(res.seed, opts.seed);
    if (opts.receipt) {
      return {
        url: clean,
        seed: seed,
        seedText: String(seed),
        seedStatus: 'verified',
        loaded: loaded,
        loadedStatus: loaded.length ? 'verified' : 'empty',
        requested: {
          seed: Number.isInteger(opts.seed) ? opts.seed : 0,
          loras: opts.loras.map(function (item) { return { path: item.path, weight: item.weight }; })
        }
      };
    }
    return clean;
  }

  async function extPost(path, body, formatError, failError) {
    let ext = null;
    try {
      ext = sdkRef && sdkRef.ext;
    } catch (e) {
      ext = null;
    }
    if (!ext || typeof ext.request !== 'function') {
      throw new Error(EXT_CALL_ERROR);
    }
    let res;
    try {
      res = await ext.request(path, { method: 'POST', body: body });
    } catch (e) {
      throw new Error(EXT_CALL_ERROR);
    }
    if (!isPlainObject(res) || typeof res.ok !== 'boolean') {
      throw new Error(formatError);
    }
    if (!res.ok) {
      const safe = shortChineseError(res.error);
      if (safe) throw new Error(safe);
      throw new Error(failError);
    }
    return res;
  }

  // 查询扩展前先确保已有存档会话：已有会话直接复用，缺少 sessionId 时才保存一次。
  async function ensureExistingSession(profile, r, offlineError, saveError) {
    if (!opened) {
      try {
        await open();
      } catch (e) {}
    }
    if (!onlineFlag || !sdkRef) throw new Error(offlineError);
    if (typeof sessionId === 'string' && sessionId) return sessionId;
    const ok = await save(profile, r);
    if (ok && typeof sessionId === 'string' && sessionId) return sessionId;
    if (conflictFlag) throw new Error('存档存在冲突，请先处理冲突后重试');
    throw new Error(saveError);
  }

  // 获取本地 ComfyUI 可选的 LoRA 文件列表。
  async function loras(profile, r) {
    const port = normalizePaint(isPlainObject(profile) ? profile.paint : null).port;
    const sid = await ensureExistingSession(
      profile,
      r,
      '未连接邻舍宿主，无法获取本地 LoRA 列表',
      '保存进度失败，无法获取本地 LoRA 列表'
    );
    const res = await extPost(
      '/loras',
      { sessionId: sid, port: port },
      LORA_LIST_FORMAT,
      LORA_LIST_FAIL
    );
    if (!Array.isArray(res.files)) throw new Error(LORA_LIST_FORMAT);
    const files = [];
    for (let i = 0; i < res.files.length; i++) {
      const file = res.files[i];
      if (typeof file !== 'string' || !file.trim()) throw new Error(LORA_LIST_FORMAT);
      files.push(file);
    }
    return files;
  }

  // 按显示名取得本机仅绑定给该角色的 LoRA 列表。
  async function bindings(profile, r, name) {
    const key = cleanName(name);
    if (!key) throw new Error('角色名称无效，无法读取角色 LoRA 绑定');
    const sid = await ensureExistingSession(
      profile,
      r,
      '未连接邻舍宿主，无法读取角色 LoRA 绑定',
      '保存进度失败，无法读取角色 LoRA 绑定'
    );
    const res = await extPost(
      '/bindings',
      { sessionId: sid, name: key },
      BINDINGS_FORMAT,
      BINDINGS_FAIL
    );
    return normalizeBindingItems(res.loras);
  }

  // 请求邻舍宿主退出游戏。
  async function exitHost() {
    const sdk = sdkRef || rawSdk || getSdk();
    if (!sdk) return;
    let ui = null;
    try {
      ui = sdk.ui;
    } catch (e) {
      ui = null;
    }
    if (!ui || typeof ui.exit !== 'function') return;
    try {
      await ui.exit();
    } catch (e) {
      statusText = '退出请求失败，请手动关闭';
    }
  }

  // 读取邻舍 ComfyUI 的显存容量，用于战斗立绘画幅设置的推荐提示。
  async function gpuInfo() {
    const res = await extPost('/gpu-info', {}, '读取显存信息失败：邻舍返回数据格式异常', '读取显存信息失败，请稍后重试');
    return {
      ok: res.ok === true,
      vramTotal: typeof res.vramTotal === 'number' && Number.isFinite(res.vramTotal) ? res.vramTotal : 0,
      device: typeof res.device === 'string' ? res.device : '',
      error: typeof res.error === 'string' ? res.error : ''
    };
  }

  // 向 GitHub 仓库检查新版本：经游戏扩展转发，iframe 不直接连外网。
  async function checkUpdate() {
    const res = await extPost('/update-check', {}, '检查更新失败：邻舍返回数据格式异常', '检查更新失败，请稍后重试');
    return {
      ok: res.ok === true,
      current: typeof res.current === 'string' ? res.current : '',
      latest: typeof res.latest === 'string' ? res.latest : '',
      hasUpdate: res.hasUpdate === true,
      repo: typeof res.repo === 'string' ? res.repo : '',
      repoUrl: typeof res.repoUrl === 'string' ? res.repoUrl : '',
      note: typeof res.note === 'string' ? res.note : '',
      error: typeof res.error === 'string' ? res.error : ''
    };
  }

  // 净化本地宿主图片路径，非法或第三方地址返回空字符串。
  function url(value) {
    return cleanUrl(value);
  }

  W.Host = {
    open: open,
    online: online,
    status: status,
    save: save,
    conflict: conflict,
    fork: fork,
    exit: exitHost,
    people: people,
    url: url,
    image: image,
    loras: loras,
    bindings: bindings,
    gpuInfo: gpuInfo,
    checkUpdate: checkUpdate
  };

})();
