(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const MAX_PROMPT_LENGTH = 3200;
  const MAX_LORAS = 5;
  const MAX_SEED = 2147483647;
  const MAX_TRIGGER_LENGTH = 300;
  const MAX_PATH_LENGTH = 240;
  const MIN_LORA_WEIGHT = -10;
  const MAX_LORA_WEIGHT = 10;
  const DEFAULT_LORA_WEIGHT = 0.6;
  const LORA_SUFFIX = '.safetensors';
  const MAX_NEGATIVE_LENGTH = 2000;
  const MAX_MODE_EXTRA_LENGTH = 600;
  const MAX_BODY_LENGTH = 300;
  const EXTRA_MODES = ['normal', 'd75', 'damage', 'd25', 'ko', 'pixel', 'cutin'];
  const MODE_LABEL = { normal: '完好', d75: '轻损', damage: '战损', d25: '重损', ko: '倒地', pixel: '像素', cutin: '奥义' };
  const DEFAULT_MODE_EXTRAS = {
    normal: 'full body, confident smile, looking at viewer, clean intact outfit, bright lighting, simple light grey background',
    d75: 'battle damage, torn clothes, ripped open top, bare breasts, nipples, breasts out, bra, exposed midriff, torn skirt, panties, torn stockings, bare thighs, sweat, dirt, bruises, pained expression, messy hair, nsfw, explicit, simple light grey background',
    damage: 'heavy battle damage, clothes in tatters, torn open top, bare breasts, nipples, breasts out, torn bra, exposed midriff, torn skirt, exposed panties, torn thigh-highs, bare thighs, sweat, dirt, bruises, pained expression, messy hair, nsfw, explicit, simple light grey background',
    d25: 'heavy battle damage, clothes in tatters, topless, bare breasts, nipples, bare torso, torn skirt, exposed panties, torn thigh-highs, bare thighs, sweat, dirt, bruises, exhausted expression, messy hair, nsfw, explicit, simple light grey background',
    ko: 'completely nude, naked, no clothes, no shirt, no skirt, no panties, clothes shredded and gone, shredded fabric scraps on the ground, bare shoulders, bare torso, bare breasts, breasts out, nipples, bare crotch, exposed pussy, pussy, bare legs, defeated, exhausted, hair spread out, empty eyes, sweat, dirt, bruises, nsfw, explicit, simple light grey background',
    cutin: 'adult, intact buttoned travel coat, complete outfit, dynamic heroic action pose, determined eyes, windblown hair, head and shoulders, centered face, clear silhouette, dramatic rim lighting, no text, no logo',
    pixel: 'pixel art, solo, full body, standing, white background, centered'
  };
  // 1.0.5 及更早的默认附加词；旧偏好若原样未改，加载时迁移为 1.0.6+ 的默认值。
  const LEGACY_DEFAULT_EXTRAS = {
    normal: '',
    d75: 'light dust on clothes, scuffed sleeves, uneasy expression',
    damage: 'dusty clothes, scuffed sleeves, pained expression',
    d25: 'heavily dusty clothes, torn sleeves, strained expression, staggered pose',
    ko: 'lying on the ground, exhausted, dusty clothes, scuffed outfit',
    pixel: 'pixel art, solo, full body, standing, white background, centered'
  };

  function isLegacyDefaultExtras(value) {
    if (!isRecord(value)) return false;
    for (let i = 0; i < EXTRA_MODES.length; i += 1) {
      const key = EXTRA_MODES[i];
      if (key === 'cutin' && value[key] === undefined) continue;
      if (typeof value[key] !== 'string' || value[key] !== LEGACY_DEFAULT_EXTRAS[key]) return false;
    }
    return true;
  }

  const PROMPT_SOURCE_LABEL = {
    initial: '内置默认',
    saved: '已存偏好',
    original: '邻舍原词',
    ai: 'AI 草稿',
    manual: '手填草稿',
    empty: '尚未填写'
  };

  const LORA_SOURCE_LABEL = {
    official: '官方 LoRA',
    bindings: '本机绑定',
    saved: '已存偏好',
    manual: '手动设置',
    none: '无 LoRA',
    error: '绑定读取失败'
  };

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function hasOwn(obj, key) {
    return !!obj && Object.prototype.hasOwnProperty.call(obj, key);
  }

  function cleanName(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function esc(value) {
    const text = value === null || value === undefined ? '' : String(value);
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function shortError(err, fallback, maxChars) {
    let message = '';
    if (err && typeof err.message === 'string') message = err.message;
    else if (typeof err === 'string') message = err;
    message = message.replace(/\s+/g, ' ').trim();
    const chars = Array.from(message);
    const limit = typeof maxChars === 'number' && maxChars > 0 ? maxChars : 160;
    if (chars.length > limit) message = chars.slice(0, limit).join('') + '…';
    return message || fallback || '';
  }

  function cloneJson(value) {
    if (typeof value === 'undefined') return undefined;
    try {
      return JSON.parse(JSON.stringify(value));
    } catch (e) {
      if (Array.isArray(value)) return value.slice();
      if (isRecord(value)) return Object.assign({}, value);
      return value;
    }
  }

  function normalizeMode(mode) {
    if (typeof mode !== 'string') return 'normal';
    const text = mode.trim();
    return text || 'normal';
  }

  function isValidWeight(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= MIN_LORA_WEIGHT && value <= MAX_LORA_WEIGHT;
  }

  function isValidSeed(value) {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_SEED;
  }

  function isValidPositiveSeed(value) {
    return isValidSeed(value) && value > 0;
  }

  function isValidLoraPath(value) {
    if (typeof value !== 'string') return false;
    const path = value.trim();
    if (!path || path.length > MAX_PATH_LENGTH) return false;
    if (path.slice(-LORA_SUFFIX.length) !== LORA_SUFFIX) return false;
    if (path.length <= LORA_SUFFIX.length) return false;
    if (/[\u0000-\u001f\u007f]/.test(path)) return false;
    if (/[<>:"|?*]/.test(path)) return false;
    if (path.charAt(0) === '/' || path.charAt(0) === '\\') return false;
    const parts = path.split(/[\\/]/);
    for (let i = 0; i < parts.length; i += 1) {
      const seg = parts[i];
      if (!seg || seg === '.' || seg === '..') return false;
      const last = seg.charAt(seg.length - 1);
      if (last === '.' || last === ' ') return false;
    }
    const file = parts[parts.length - 1];
    if (file.length <= LORA_SUFFIX.length || file.slice(-LORA_SUFFIX.length) !== LORA_SUFFIX) return false;
    return true;
  }

  function cleanTriggerWord(value) {
    if (typeof value !== 'string') return '';
    return value.trim().slice(0, MAX_TRIGGER_LENGTH);
  }

  function normalizeLorasExternal(value) {
    const out = [];
    if (!Array.isArray(value)) return out;
    const seen = Object.create(null);
    for (let i = 0; i < value.length && out.length < MAX_LORAS; i += 1) {
      const item = value[i];
      if (!isRecord(item)) continue;
      const path = typeof item.path === 'string' ? item.path.trim() : '';
      if (!isValidLoraPath(path) || seen[path]) continue;
      seen[path] = true;
      out.push({
        path: path,
        weight: isValidWeight(item.weight) ? item.weight : DEFAULT_LORA_WEIGHT,
        triggerWord: cleanTriggerWord(item.triggerWord)
      });
    }
    return out;
  }

  function cloneLoras(list) {
    const out = [];
    if (!Array.isArray(list)) return out;
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i] && typeof list[i] === 'object' ? list[i] : {};
      out.push({
        path: item.path === null || item.path === undefined ? '' : String(item.path),
        weight: item.weight,
        triggerWord: item.triggerWord === null || item.triggerWord === undefined ? '' : String(item.triggerWord)
      });
    }
    return out;
  }

  function clipPrompt3200(text) {
    const value = text === null || text === undefined ? '' : String(text);
    if (value.length <= MAX_PROMPT_LENGTH) return value;
    let out = value.slice(0, MAX_PROMPT_LENGTH);
    if (/[\uD800-\uDBFF]$/.test(out)) out = out.slice(0, -1);
    return out;
  }

  function cleanPromptFallback(value) {
    if (typeof value !== 'string') return '';
    return value.trim().slice(0, MAX_PROMPT_LENGTH);
  }

  function cleanTextLength(value, max) {
    if (typeof value !== 'string') return '';
    return value.trim().slice(0, max);
  }

  function cleanExtrasExternal(value) {
    const out = {};
    if (!isRecord(value)) return out;
    for (let i = 0; i < EXTRA_MODES.length; i += 1) {
      const key = EXTRA_MODES[i];
      if (typeof value[key] === 'string') out[key] = cleanTextLength(value[key], MAX_MODE_EXTRA_LENGTH);
    }
    return out;
  }

  function mergeModeExtras(value) {
    const out = {};
    for (let i = 0; i < EXTRA_MODES.length; i += 1) {
      const key = EXTRA_MODES[i];
      out[key] = DEFAULT_MODE_EXTRAS[key];
    }
    if (isRecord(value)) {
      for (let i = 0; i < EXTRA_MODES.length; i += 1) {
        const key = EXTRA_MODES[i];
        if (typeof value[key] === 'string') out[key] = cleanTextLength(value[key], MAX_MODE_EXTRA_LENGTH);
      }
    }
    return out;
  }

  function normalizeBrushItemFallback(item) {
    if (!isRecord(item)) return null;
    const name = cleanName(item.name);
    if (!name) return null;
    return {
      name: name,
      prompt: cleanPromptFallback(item.prompt),
      body: cleanTextLength(item.body, MAX_BODY_LENGTH),
      loras: normalizeLorasExternal(item.loras),
      seed: isValidSeed(item.seed) ? item.seed : 0,
      negative: cleanTextLength(item.negative, MAX_NEGATIVE_LENGTH),
      extras: isLegacyDefaultExtras(item.extras) ? {} : cleanExtrasExternal(item.extras)
    };
  }

  function getSavedBrush(profile, name) {
    if (!isRecord(profile)) return null;
    const key = cleanName(name);
    if (!key) return null;
    const wear = W.Wear;
    if (wear && typeof wear.brush === 'function') {
      try {
        const found = wear.brush(profile, key);
        if (!found) return null;
        return {
          name: key,
          prompt: typeof found.prompt === 'string' ? found.prompt.slice(0, MAX_PROMPT_LENGTH) : '',
          body: cleanTextLength(found.body, MAX_BODY_LENGTH),
          loras: normalizeLorasExternal(found.loras),
          seed: isValidSeed(found.seed) ? found.seed : 0,
          negative: cleanTextLength(found.negative, MAX_NEGATIVE_LENGTH),
          extras: isLegacyDefaultExtras(found.extras) ? {} : cleanExtrasExternal(found.extras)
        };
      } catch (e) { /* fall through to local clean */ }
    }
    const list = Array.isArray(profile.brush) ? profile.brush : [];
    for (let i = 0; i < list.length; i += 1) {
      const normalized = normalizeBrushItemFallback(list[i]);
      if (normalized && normalized.name === key) return normalized;
    }
    return null;
  }

  function putProfileBrush(profile, item) {
    if (!isRecord(profile)) return null;
    const wear = W.Wear;
    if (wear && typeof wear.putBrush === 'function') {
      try {
        return wear.putBrush(profile, item);
      } catch (e) {
        return null;
      }
    }
    const normalized = normalizeBrushItemFallback(item);
    if (!normalized) return null;
    const list = [];
    const current = Array.isArray(profile.brush) ? profile.brush : [];
    let replaced = false;
    for (let i = 0; i < current.length; i += 1) {
      const entry = normalizeBrushItemFallback(current[i]);
      if (!entry) continue;
      if (entry.name === normalized.name) {
        if (!replaced) {
          list.push(normalized);
          replaced = true;
        }
      } else {
        list.push(entry);
      }
    }
    if (!replaced) list.push(normalized);
    try {
      profile.brush = list;
    } catch (e) {
      return null;
    }
    return normalized;
  }

  function parseSeedText(value) {
    const raw = String(value === null || value === undefined ? '' : value).trim();
    if (!/^\d+$/.test(raw)) return null;
    const num = Number(raw);
    if (!Number.isSafeInteger(num) || num < 0 || num > MAX_SEED) return null;
    return num;
  }

  function parseWeightText(value) {
    const raw = String(value === null || value === undefined ? '' : value).trim();
    if (!raw) return null;
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(raw)) return null;
    const num = Number(raw);
    if (!Number.isFinite(num)) return null;
    return num;
  }

  function formatWeight(value) {
    return typeof value === 'number' && Number.isFinite(value) ? String(value) : String(DEFAULT_LORA_WEIGHT);
  }

  function receiptHtml(receipt) {
    if (!receipt) return '';
    const loaded = Array.isArray(receipt.loaded) ? receipt.loaded : [];
    const loadedStatus = receipt.loadedStatus === 'verified' || receipt.loadedStatus === 'empty' || receipt.loadedStatus === 'unverified'
      ? receipt.loadedStatus
      : (loaded.length > 0 ? 'verified' : 'empty');
    const seedStatus = receipt.seedStatus === 'verified' || receipt.seedStatus === 'requested' || receipt.seedStatus === 'unverified'
      ? receipt.seedStatus
      : (isValidPositiveSeed(receipt.seed) ? 'verified' : 'unverified');
    let loadedHtml = '';
    if (loadedStatus === 'verified' && loaded.length > 0) {
      loadedHtml = '<div class="at-receipt-loaded"><b>工作流记录 LoRA（' + loaded.length + ' 项）</b><ul class="at-receipt-list">';
      for (let i = 0; i < loaded.length; i += 1) {
        const item = loaded[i] || {};
        const weightText = typeof item.weight === 'number' && Number.isFinite(item.weight)
          ? ' × ' + esc(String(item.weight))
          : '（权重未提供）';
        loadedHtml += '<li><code>' + esc(item.path) + '</code>' + weightText + '</li>';
      }
      loadedHtml += '</ul></div>';
    } else if (loadedStatus === 'empty') {
      loadedHtml = '<p class="at-receipt-empty">工作流记录未包含 LoRA 节点（未加载 LoRA）。</p>';
    } else {
      loadedHtml = '<p class="at-receipt-empty">实际加载 LoRA：未核实（成片元数据不可读）。</p>';
    }
    let seedChip = '';
    if (seedStatus === 'verified') {
      const rawText = typeof receipt.seedText === 'string' && /^\d{1,24}$/.test(receipt.seedText) ? receipt.seedText : '';
      const shown = rawText || (isValidPositiveSeed(receipt.seed) ? String(receipt.seed) : '');
      const reusable = isValidPositiveSeed(receipt.seed);
      seedChip = '<span class="at-chip">工作流记录 seed ' + esc(shown || '未知') + (reusable || !shown ? '' : '（超出可复用范围，仅展示）') + '</span>';
    } else if (seedStatus === 'requested') {
      const reqText = typeof receipt.seedText === 'string' && /^\d{1,24}$/.test(receipt.seedText) ? receipt.seedText : '';
      seedChip = '<span class="at-chip">实际 seed 未核实（已请求固定 ' + esc(reqText || '未知') + '）</span>';
    } else {
      seedChip = '<span class="at-chip">实际 seed 未核实（成片元数据不可读）</span>';
    }
    let reqHtml = '';
    if (receipt.requested && typeof receipt.requested === 'object') {
      const req = receipt.requested;
      const reqLoras = Array.isArray(req.loras) ? req.loras : [];
      const reqPaths = [];
      for (let i = 0; i < reqLoras.length; i += 1) {
        const item = reqLoras[i] || {};
        if (item.path) reqPaths.push(String(item.path) + ' × ' + formatWeight(item.weight));
      }
      reqHtml = '<p class="at-receipt-req">本次请求（不代表实际加载）：seed ' + esc(String(isValidSeed(req.seed) ? req.seed : 0))
        + '；LoRA ' + (reqPaths.length ? esc(reqPaths.join('；')) : '无') + '</p>';
    }
    return '<div class="at-receipt" data-at="receipt" role="status">'
      + '<div class="at-receipt-head"><b>上次成功回执（工作流记录 / 请求对照）</b>' + seedChip + '</div>'
      + loadedHtml
      + reqHtml
      + '<p class="at-receipt-url"><b>图片地址</b><code>' + esc(receipt.url || '（未返回地址）') + '</code></p>'
      + '</div>';
  }

  function addInvalidClass(node) {
    if (!node) return;
    try {
      if (node.classList && typeof node.classList.add === 'function') {
        node.classList.add('is-invalid');
        return;
      }
    } catch (e) { /* fall through */ }
    try {
      const cls = typeof node.className === 'string' ? node.className : '';
      if (cls.indexOf('is-invalid') < 0) node.className = (cls ? cls + ' ' : '') + 'is-invalid';
    } catch (e) { /* ignore detached node */ }
  }

  function removeInvalidClass(node) {
    if (!node) return;
    try {
      if (node.classList && typeof node.classList.remove === 'function') {
        node.classList.remove('is-invalid');
        return;
      }
    } catch (e) { /* fall through */ }
    try {
      const cls = typeof node.className === 'string' ? node.className : '';
      node.className = cls.replace(/\bis-invalid\b/g, '').replace(/\s+/g, ' ').trim();
    } catch (e) { /* ignore detached node */ }
  }

  function setDisabled(node, disabled) {
    if (!node) return;
    const flag = disabled === true;
    try { node.disabled = flag; } catch (e) { /* custom node */ }
    try {
      if (flag) node.setAttribute('disabled', '');
      else node.removeAttribute('disabled');
    } catch (e) { /* ignore detached node */ }
  }

  function isDisabledNode(node) {
    if (!node) return false;
    if (node.disabled === true) return true;
    try {
      return typeof node.hasAttribute === 'function' && node.hasAttribute('disabled');
    } catch (e) {
      return false;
    }
  }

  function create(api) {
    api = api || {};
    const a = api.a || {};
    const desk = api.desk || null;
    const drafts = Object.create(null);
    const scrollCache = Object.create(null);
    let destroyed = false;
    let bound = false;
    let aiActive = false;
    let aiDraft = null;
    let aiToken = 0;
    let aiSeq = 0;
    let aiStartPromptRev = 0;
    let aiStartBody = '';
    let aiStartExtras = null;
    let saveActive = false;
    let saveSeq = 0;
    let rereadConfirming = false;
    let displayed = { name: '', mode: 'normal' };

    function profile() {
      return isRecord(a.profile) ? a.profile : null;
    }

    function sessionArgs() {
      return a.r || null;
    }

    function isAlive() {
      if (destroyed) return false;
      if (typeof api.alive !== 'function') return true;
      try { return !!api.alive(); } catch (e) { return false; }
    }

    function readBusy() {
      if (typeof api.busy !== 'function') return false;
      try { return !!api.busy(); } catch (e) { return false; }
    }

    function pendingNow() {
      return !!(aiActive || saveActive);
    }

    function currentChar() {
      if (typeof api.current !== 'function') return null;
      try {
        const ch = api.current();
        return ch && typeof ch === 'object' ? ch : null;
      } catch (e) {
        return null;
      }
    }

    function paintMode() {
      if (typeof api.paint !== 'function') return '';
      try {
        const view = api.paint();
        if (typeof view === 'string') return view;
        if (view && typeof view.mode === 'string') return view.mode;
      } catch (e) { /* ignore broken paint view */ }
      return '';
    }

    function isHostMode() {
      return paintMode() === 'host';
    }

    function toastSafe(text) {
      if (typeof api.toast !== 'function') return;
      try { api.toast(text); } catch (e) { /* toast must not block play */ }
    }

    function confirmSafe(title, message, okLabel) {
      if (typeof a.confirm !== 'function') return Promise.resolve(false);
      try {
        const result = a.confirm(title, message, okLabel);
        return Promise.resolve(result).then(function (value) { return value === true; }, function () { return false; });
      } catch (e) {
        return Promise.resolve(false);
      }
    }

    function penReady() {
      return !!(W.Pen && typeof W.Pen.fill === 'function');
    }

    function hasTempInvalid(draft) {
      return !!(draft && draft.invalidFields && Object.keys(draft.invalidFields).length > 0);
    }

    function clearWeightInvalid(draft) {
      if (!draft || !draft.invalidFields) return;
      const keys = Object.keys(draft.invalidFields);
      for (let i = 0; i < keys.length; i += 1) {
        if (keys[i].indexOf('w:') === 0) delete draft.invalidFields[keys[i]];
      }
    }

    function newDraft(ch, name, pref) {
      const kind = ch && ch.kind === 'foe' ? 'foe' : (ch && ch.kind === 'custom' ? 'custom' : 'cast');
      const brief = ch && typeof ch.brief === 'string' ? ch.brief.trim() : '';
      if (pref) {
        return {
          name: name,
          kind: kind,
          brief: brief,
          prompt: pref.prompt,
          body: cleanTextLength(pref.body, MAX_BODY_LENGTH),
          loras: pref.loras,
          seed: pref.seed,
          negative: cleanTextLength(pref.negative, MAX_NEGATIVE_LENGTH),
          extras: mergeModeExtras(isLegacyDefaultExtras(pref.extras) ? null : pref.extras),
          promptSource: 'saved',
          loraSource: pref.loras.length ? 'saved' : 'none',
          fromPref: true,
          autoStarted: true,
          autoDone: true,
          reading: false,
          readToken: 0,
          manualRead: false,
          promptRev: 0,
          loraRev: 0,
          status: { tone: 'ok', text: '已载入保存的绘图偏好。' },
          receipt: null,
          loraList: null,
          loraListLoading: false,
          loraListError: '',
          invalidFields: Object.create(null)
        };
      }
      let initialText = '';
      if (kind === 'cast' && typeof api.initial === 'function') {
        try {
          const value = api.initial(ch);
          if (typeof value === 'string') initialText = value;
        } catch (e) {
          initialText = '';
        }
      }
      const hasInitial = initialText.trim().length > 0;
      return {
        name: name,
        kind: kind,
        brief: brief,
        prompt: initialText,
        body: '',
        loras: [],
        seed: 0,
        negative: '',
        extras: mergeModeExtras(null),
        promptSource: hasInitial ? 'initial' : 'empty',
        loraSource: 'none',
        fromPref: false,
        autoStarted: kind === 'cast' || kind === 'foe',
        autoDone: kind === 'cast' || kind === 'foe',
        reading: false,
        readToken: 0,
        manualRead: false,
        promptRev: 0,
        loraRev: 0,
        status: kind === 'custom'
          ? { tone: 'info', text: '待读取邻舍原词与本机绑定，也可手动填写。' }
          : (kind === 'foe'
            ? { tone: 'info', text: '写下敌人的详细设定后点「AI 生成全套提示词」，也可以手动填写外观词。' }
            : (hasInitial
              ? { tone: 'info', text: '已载入内置默认外观词，可补充修改。' }
              : { tone: 'warn', text: '内置外观词为空，可手动填写。' })),
        receipt: null,
        loraList: null,
        loraListLoading: false,
        loraListError: '',
        invalidFields: Object.create(null)
      };
    }

    function ensureDraft(ch) {
      const name = cleanName(ch && ch.name);
      if (!name) return null;
      if (drafts[name]) return drafts[name];
      const pref = getSavedBrush(profile(), name);
      const draft = newDraft(ch, name, pref);
      drafts[name] = draft;
      return draft;
    }

    function callPenOriginal(name) {
      const pen = W.Pen;
      if (!pen || typeof pen.original !== 'function') {
        return Promise.reject(new Error('邻舍原词接口不可用'));
      }
      return Promise.resolve(pen.original(name, { allowBuiltin: false }));
    }

    function callHostBindings(name) {
      const host = W.Host;
      if (!host || typeof host.bindings !== 'function') {
        return Promise.reject(new Error('邻舍本机绑定接口不可用'));
      }
      return Promise.resolve(host.bindings(profile(), sessionArgs(), name));
    }

    function isReadCurrent(draft, token) {
      return !destroyed && !!draft && drafts[draft.name] === draft && draft.readToken === token;
    }

    function finishReadFailure(draft, token, manual, detail) {
      if (!isReadCurrent(draft, token)) return;
      draft.reading = false;
      draft.autoDone = true;
      draft.autoStarted = true;
      draft.status = {
        tone: 'error',
        text: (manual ? '重读失败：' : '读取邻舍原词失败：') + (detail || '未知错误') + '。已保留当前草稿'
          + (draft.loras.length > 0 ? '与 LoRA' : '') + '，可手动填写。'
      };
      refreshVisible(draft.name, {});
    }

    function applyReadData(draft, token, promptRevStart, loraRevStart, manual, first, rawPrompt, chosenLoras, source, bindError) {
      if (!isReadCurrent(draft, token)) return;
      draft.reading = false;
      draft.autoDone = true;
      draft.autoStarted = true;
      const promptEdited = draft.promptRev !== promptRevStart;
      const loraEdited = draft.loraRev !== loraRevStart;
      const hasPrompt = rawPrompt.trim().length > 0;
      const validLoras = Array.isArray(chosenLoras) && chosenLoras.length > 0;
      let promptApplied = false;
      let lorasApplied = false;
      if (hasPrompt && !promptEdited) {
        draft.prompt = rawPrompt;
        draft.promptSource = 'original';
        promptApplied = true;
      }
      if (!loraEdited && validLoras && (first || manual)) {
        clearWeightInvalid(draft);
        draft.loras = cloneLoras(chosenLoras);
        draft.loraSource = source;
        lorasApplied = true;
      } else if (!loraEdited && draft.loras.length === 0 && (source === 'error' || source === 'none')) {
        draft.loraSource = source;
      }

      const prefix = manual ? '已重读' : '已读取';
      const errText = source === 'error' ? shortError(bindError, '未知错误', 40) : '';
      const keptCount = draft.loras.length;
      const keptLora = keptCount > 0 ? '已保留现有 LoRA（' + keptCount + ' 项）。' : '';
      const noApplyNote = validLoras
        ? (keptCount > 0 ? '已保留现有 LoRA（' + keptCount + ' 项）。' : '本次未导入 LoRA。')
        : (keptCount > 0 ? '无有效绑定，已保留现有 LoRA（' + keptCount + ' 项）。' : '未配置或绑定 LoRA。');
      let tone = 'ok';
      let text = '';

      if (!hasPrompt) {
        if (lorasApplied) {
          tone = 'info';
          const loraName = source === 'official' ? '官方' : '本机绑定';
          text = '邻舍暂无原词；已载入' + loraName + ' LoRA（' + keptCount + ' 项），外观草稿已保留。';
        } else if (source === 'error') {
          tone = 'warn';
          text = '邻舍暂无原词，本机绑定读取失败：' + errText + '。'
            + (loraEdited ? '已保留手动编辑的内容。' : (keptCount > 0 ? '已保留当前草稿与现有 LoRA。' : '已保留当前外观草稿。'));
        } else if (loraEdited) {
          tone = 'warn';
          text = validLoras
            ? '邻舍暂无原词；已保留读取期间手动修改的 LoRA。'
            : '邻舍暂无原词与绑定结果；已保留读取期间编辑的内容。';
        } else {
          tone = 'info';
          text = keptCount > 0
            ? '邻舍暂无原词与绑定结果，已保留当前草稿与现有 LoRA。'
            : '邻舍暂无原词与绑定结果，已保留当前外观草稿，可手动填写。';
        }
      } else if (promptApplied && lorasApplied) {
        tone = 'ok';
        if (source === 'official') text = prefix + '邻舍原词与官方 LoRA（' + keptCount + ' 项）。';
        else text = prefix + '邻舍原词，并载入本机绑定 LoRA（' + keptCount + ' 项）。';
      } else if (promptApplied) {
        if (loraEdited) {
          tone = 'warn';
          text = prefix + '邻舍原词；已保留读取期间手动修改的 LoRA' + (keptCount > 0 ? '（' + keptCount + ' 项）' : '') + '。';
        } else if (source === 'error') {
          tone = 'warn';
          text = prefix + '邻舍原词；本机绑定读取失败：' + errText + '。' + (keptCount > 0 ? keptLora : '可手动设置 LoRA。');
        } else {
          tone = 'ok';
          text = prefix + '邻舍原词；' + noApplyNote;
        }
      } else if (lorasApplied) {
        tone = 'warn';
        const loraName = source === 'official' ? '官方' : '本机绑定';
        text = '已保留读取期间编辑的外观词；已载入' + loraName + ' LoRA（' + keptCount + ' 项）。';
      } else if (loraEdited) {
        tone = 'warn';
        text = source === 'error'
          ? '本机绑定读取失败：' + errText + '。已保留读取期间编辑的外观词与 LoRA。'
          : '已保留读取期间手动编辑的外观词与 LoRA。';
      } else if (source === 'error') {
        tone = 'warn';
        text = '已保留读取期间编辑的外观词；本机绑定读取失败：' + errText + '。' + keptLora;
      } else {
        tone = 'warn';
        text = '已保留读取期间编辑的外观词；' + noApplyNote;
      }
      draft.status = { tone: tone, text: text };
      refreshVisible(draft.name, {
        rebuildLoras: lorasApplied,
        syncPrompt: promptApplied,
        rebuildLoraTools: false
      });
    }

    async function runOriginalRead(draft, token, promptRevStart, loraRevStart, manual, first) {
      let originalValue;
      try {
        originalValue = await callPenOriginal(draft.name);
      } catch (err) {
        finishReadFailure(draft, token, manual, shortError(err, '邻舍原词接口不可用', 60));
        return;
      }
      if (!isReadCurrent(draft, token)) return;
      let rawPrompt = '';
      let rawLoras = null;
      if (typeof originalValue === 'string') {
        rawPrompt = originalValue;
      } else if (isRecord(originalValue)) {
        if (typeof originalValue.prompt === 'string') rawPrompt = originalValue.prompt;
        rawLoras = originalValue.loras;
      }

      const official = normalizeLorasExternal(rawLoras);
      let chosen = official;
      let source = official.length > 0 ? 'official' : 'none';
      let bindError = null;
      if (official.length === 0) {
        try {
          const bindingsValue = await callHostBindings(draft.name);
          if (!isReadCurrent(draft, token)) return;
          const bindings = normalizeLorasExternal(bindingsValue);
          if (bindings.length > 0) {
            chosen = bindings;
            source = 'bindings';
          } else {
            chosen = [];
            source = 'none';
          }
        } catch (err) {
          if (!isReadCurrent(draft, token)) return;
          bindError = err;
          chosen = [];
          source = 'error';
        }
      }
      if (!isReadCurrent(draft, token)) return;
      applyReadData(draft, token, promptRevStart, loraRevStart, manual, first, rawPrompt, chosen, source, bindError);
    }

    function startOriginalRead(draft, opts) {
      if (!draft || draft.reading) return Promise.resolve();
      opts = opts || {};
      const manual = opts.manual === true;
      const first = !manual && !draft.autoStarted && !draft.autoDone;
      const token = ++draft.readToken;
      const promptRevStart = draft.promptRev;
      const loraRevStart = draft.loraRev;
      draft.reading = true;
      draft.manualRead = manual;
      draft.autoStarted = true;
      draft.status = {
        tone: 'loading',
        text: manual ? '正在重读邻舍原词与本机绑定…' : '正在读取邻舍原词与本机绑定…'
      };
      if (!opts.fromEnsure) refreshVisible(draft.name, {});
      const task = runOriginalRead(draft, token, promptRevStart, loraRevStart, manual, first).catch(function (err) {
        finishReadFailure(draft, token, manual, shortError(err, '未知错误', 60));
      }).then(function () {
        if (draft.readPromise === task) draft.readPromise = null;
      });
      draft.readPromise = task;
      return task;
    }

    function findRoot() {
      if (!desk || typeof desk.querySelector !== 'function') return null;
      try { return desk.querySelector('[data-at="root"]'); } catch (e) { return null; }
    }

    function queryIn(root, selector) {
      if (!root || typeof root.querySelector !== 'function') return null;
      try { return root.querySelector(selector); } catch (e) { return null; }
    }

    function queryAllIn(root, selector) {
      const out = [];
      if (!root || typeof root.querySelectorAll !== 'function') return out;
      try {
        const list = root.querySelectorAll(selector);
        for (let i = 0; i < list.length; i += 1) out.push(list[i]);
      } catch (e) { /* ignore bad selector */ }
      return out;
    }

    function withDeskScroll(fn) {
      let top = 0;
      let hasTop = false;
      try {
        if (desk && typeof desk.scrollTop === 'number') {
          top = desk.scrollTop;
          hasTop = true;
        }
      } catch (e) { /* ignore */ }
      const result = fn();
      try {
        if (hasTop && desk && typeof desk.scrollTop === 'number') desk.scrollTop = top;
      } catch (e) { /* ignore */ }
      return result;
    }

    function preferenceItemFromDraft(draft) {
      const rawLoras = Array.isArray(draft.loras) ? draft.loras : [];
      const loras = [];
      for (let i = 0; i < rawLoras.length; i += 1) {
        const item = rawLoras[i] && typeof rawLoras[i] === 'object' ? rawLoras[i] : {};
        loras.push({
          path: item.path === null || item.path === undefined ? '' : String(item.path).trim(),
          weight: item.weight,
          triggerWord: item.triggerWord === null || item.triggerWord === undefined ? '' : String(item.triggerWord).trim()
        });
      }
      return {
        name: draft.name,
        prompt: draft.prompt === null || draft.prompt === undefined ? '' : String(draft.prompt),
        body: draft.body === null || draft.body === undefined ? '' : String(draft.body),
        loras: loras,
        seed: draft.seed,
        negative: draft.negative === null || draft.negative === undefined ? '' : String(draft.negative),
        extras: mergeModeExtras(draft.extras)
      };
    }

    function composeWithInk(item, mode) {
      const ink = W.Ink;
      if (!ink || typeof ink.compose !== 'function') {
        throw new Error('外观词拼装组件不可用，请稍后重试。');
      }
      let raw;
      try {
        raw = ink.compose(item, normalizeMode(mode));
      } catch (err) {
        if (err instanceof Error) throw err;
        throw new Error(shortError(err, '外观词校验未通过，请检查外观描述与 LoRA 设置。'));
      }
      if (!isRecord(raw)) throw new Error('外观词拼装结果无效，请稍后重试。');
      if (typeof raw.prompt !== 'string' || !raw.prompt.trim()) {
        throw new Error('外观词拼装结果缺少完整正词，请检查外观描述。');
      }
      if (typeof raw.negative !== 'string') {
        throw new Error('外观词拼装结果缺少完整负词，请稍后重试。');
      }
      if (!Array.isArray(raw.loras)) {
        throw new Error('外观词拼装结果的 LoRA 列表无效，请稍后重试。');
      }
      if (!isValidSeed(raw.seed)) {
        throw new Error('外观词拼装结果的 seed 不合法，请稍后重试。');
      }
      return {
        prompt: raw.prompt,
        negative: raw.negative,
        loras: normalizeLorasExternal(raw.loras),
        seed: raw.seed
      };
    }

    function composeDraft(draft, mode) {
      if (hasTempInvalid(draft)) {
        throw new Error('输入框中有待修正的 seed 或 LoRA 权重，请先修正。');
      }
      const item = preferenceItemFromDraft(draft);
      const seen = Object.create(null);
      for (let i = 0; i < item.loras.length; i += 1) {
        const path = item.loras[i].path;
        if (!path) continue;
        if (seen[path]) throw new Error('LoRA 路径重复：' + path + '，请删除重复项。');
        seen[path] = true;
      }
      return composeWithInk(item, mode);
    }

    function previewData(draft, mode) {
      try {
        const res = composeDraft(draft, mode);
        return { ok: true, prompt: res.prompt, negative: res.negative, loras: res.loras, seed: res.seed, error: '' };
      } catch (err) {
        return {
          ok: false,
          prompt: draft.prompt === null || draft.prompt === undefined ? '' : String(draft.prompt),
          negative: '',
          loras: [],
          seed: draft.seed,
          error: shortError(err, '外观设置未通过校验')
        };
      }
    }

    function promptSourceLabel(draft) {
      return PROMPT_SOURCE_LABEL[draft.promptSource] || PROMPT_SOURCE_LABEL.empty;
    }

    function loraSourceLabel(draft) {
      return LORA_SOURCE_LABEL[draft.loraSource] || LORA_SOURCE_LABEL.none;
    }

    function statusHtml(status) {
      if (!status || !status.text) return '';
      if (status.tone === 'loading') {
        return '<span class="at-spin" aria-hidden="true"></span><span>' + esc(status.text) + '</span>';
      }
      return esc(status.text);
    }

    function loraRowsHtml(draft) {
      if (!draft.loras.length) {
        return '<p class="at-empty">未配置 LoRA（0/5）。可读取本机列表后选择，或点「添加手填」输入相对路径。</p>';
      }
      let html = '';
      for (let i = 0; i < draft.loras.length; i += 1) {
        const item = draft.loras[i] || {};
        const invalidWeight = !!(draft.invalidFields && draft.invalidFields['w:' + i]);
        html += '<div class="at-lora-row" data-at="lora-row" data-idx="' + i + '">'
          + '<input type="text" class="at-input at-lora-path" data-at="lora-path" data-idx="' + i + '" maxlength="' + MAX_PATH_LENGTH + '" value="' + esc(item.path) + '" placeholder="中文目录\\服装.safetensors" spellcheck="false" autocomplete="off" aria-label="LoRA 相对路径 ' + (i + 1) + '">'
          + '<input type="text" class="at-input at-lora-trigger" data-at="lora-trigger" data-idx="' + i + '" maxlength="' + MAX_TRIGGER_LENGTH + '" value="' + esc(item.triggerWord) + '" placeholder="触发词（可选）" spellcheck="false" autocomplete="off" aria-label="LoRA 触发词 ' + (i + 1) + '">'
          + '<input type="number" class="at-input at-lora-weight' + (invalidWeight ? ' is-invalid' : '') + '" data-at="lora-weight" data-idx="' + i + '" value="' + esc(formatWeight(item.weight)) + '" min="' + MIN_LORA_WEIGHT + '" max="' + MAX_LORA_WEIGHT + '" step="0.05" inputmode="decimal" aria-label="LoRA 权重 ' + (i + 1) + '">'
          + '<button type="button" class="at-icon-btn" data-at="lora-remove" data-idx="' + i + '" title="移除此 LoRA" aria-label="移除第 ' + (i + 1) + ' 项 LoRA">删</button>'
          + '</div>';
      }
      return html;
    }

    function loraPickHtml(draft) {
      const list = Array.isArray(draft.loraList) ? draft.loraList : [];
      const loading = !!draft.loraListLoading;
      const disabled = loading || list.length === 0 || draft.loras.length >= MAX_LORAS;
      let label = '尚未读取本机列表';
      if (loading) label = '读取中…';
      else if (list.length) label = '从本机列表选择（' + list.length + ' 项）';
      let options = '<option value="">' + esc(label) + '</option>';
      for (let i = 0; i < list.length; i += 1) {
        options += '<option value="' + esc(list[i]) + '">' + esc(list[i]) + '</option>';
      }
      return '<select class="at-select" data-at="lora-pick" aria-label="本机 LoRA 列表"' + (disabled ? ' disabled' : '') + '>' + options + '</select>';
    }

    function headHtml(draft) {
      const len = String(draft.prompt === null || draft.prompt === undefined ? '' : draft.prompt).length;
      return '<div class="at-head">'
        + '<strong class="at-title">外观与绘图设置</strong>'
        + '<span class="at-chip" data-at="source-chip">来源：' + esc(promptSourceLabel(draft)) + '</span>'
        + '<span class="at-chip at-chip-teal" data-at="lora-chip">LoRA：' + esc(loraSourceLabel(draft)) + '（' + draft.loras.length + '/' + MAX_LORAS + '）</span>'
        + '<span class="at-chip" data-at="length-chip">词长：' + len + '/' + MAX_PROMPT_LENGTH + '</span>'
        + '</div>';
    }

    function aiRowHtml(draft) {
      const filling = aiActive && aiDraft === draft;
      const disabled = readBusy() || pendingNow() || draft.reading || filling;
      const rereadDisabled = readBusy() || pendingNow() || draft.reading;
      const isFoe = draft.kind === 'foe';
      const isCast = draft.kind === 'cast';
      return '<div class="at-ai-row">'
        + '<button type="button" class="btn sea at-ai-btn" data-action="ai-fill"' + (disabled ? ' disabled' : '') + ' aria-busy="' + (filling ? 'true' : 'false') + '" title="' + (isFoe ? '仅主动点击时调用；按「敌人设定」由 AI 生成外观、体型与六个档位的提示词；不会自动生图或保存' : (isCast ? '仅主动点击时调用；以内置默认外观词为来源，由 AI 生成外观、体型与六个档位的提示词；不会自动生图或保存' : '仅主动点击时调用；读取邻舍人设外观，由 AI 生成外观、体型与六个档位的提示词；不会自动生图或保存')) + '">'
        + (filling ? '<span class="at-spin" aria-hidden="true"></span><span>AI 填词中…</span>' : '<span>AI 生成全套提示词</span>')
        + '</button>'
        + (isFoe ? '' : '<button type="button" class="at-btn" data-at="reread"' + (rereadDisabled ? ' disabled' : '') + ' title="' + (isCast ? '重读内置默认外观词：恢复角色默认外观描述（覆盖前确认，LoRA 与 DIY 提示词保留）' : '重读邻舍原词与本机绑定：覆盖前确认，保留读取期间的编辑、seed 与 DIY 提示词') + '">' + (isCast ? '重读内置外观词' : '重读邻舍原词和绑定') + '</button>')
        + '<p class="at-ai-note">' + (isFoe
          ? '自建敌人的提示词只来自你在「编辑设定」里写的设定文字（不读邻舍人设）。点 AI 会把这份设定发给邻舍游戏模型（默认跟随主 API，可能联网），一次填好：外观词、体型/体态、完好/轻损/战损/重损/倒地/像素六档提示词。结果只填入草稿。'
          : (isCast
            ? '默认使用内置外观词（不读邻舍人设）。点 AI 会把内置外观词发给邻舍游戏模型（默认跟随主 API，可能联网），一次填好：外观词、体型/体态、完好/轻损/战损/重损/倒地/像素六档提示词。结果只填入草稿。'
            : '默认使用人设原词。点 AI 后会读取邻舍人设的外观片段（默认跟随主 API，可能联网），一次填好：外观词、体型/体态、完好/轻损/战损/重损/倒地/像素六档提示词。结果只填入草稿。')) + '</p>'
        + '</div>';
    }

    function hostNoteHtml() {
      return '<p class="at-host-note" data-at="host-note" role="note">当前为「跟随邻舍」工作流：所有生成（含角色 LoRA 与像素小人）都走邻舍的工作流设置，角色 LoRA 与全局 LoRA 一并载入，像素小人自动注入像素 LoRA，成片归档到邻舍相册。像素档不叠加邻舍全局 LoRA（避免风格 LoRA 压掉像素风）；其余档位照常载入全局 LoRA。</p>';
    }

    function loraFoldHtml(draft) {
      const openAttr = draft.loras.length ? ' open' : '';
      const loadDisabled = draft.loraListLoading;
      const addDisabled = draft.loras.length >= MAX_LORAS;
      return '<details class="at-fold at-lora"' + openAttr + '>'
        + '<summary><span>LoRA 设置</span><span class="at-sum" data-at="lora-summary">' + esc(draft.loras.length + '/' + MAX_LORAS + ' 项 · ' + loraSourceLabel(draft)) + '</span></summary>'
        + '<div class="at-fold-body">'
        +   '<div class="at-lora-tools">'
        +     '<div class="at-lora-pick-wrap" data-at="lora-pick-wrap">' + loraPickHtml(draft) + '</div>'
        +     '<button type="button" class="at-btn at-btn-sm" data-at="load-loras"' + (loadDisabled ? ' disabled' : '') + ' title="点击后才读取本机可选 LoRA 列表">' + (draft.loraListLoading ? '读取中…' : '读取本机 LoRA 列表') + '</button>'
        +     '<button type="button" class="at-btn at-btn-sm" data-at="lora-add"' + (addDisabled ? ' disabled' : '') + ' title="手动添加一条相对路径 LoRA">添加手填</button>'
        +   '</div>'
        +   '<p class="at-lora-note">本机列表只在点击后读取；也可手填相对路径（保留中文目录与反斜线），最多 5 项，权重 -10–10（支持负权重）。</p>'
        +   '<div class="at-lora-cols" aria-hidden="true"><span>相对路径（.safetensors）</span><span>触发词（可选）</span><span>权重</span><span>操作</span></div>'
        +   '<div class="at-lora-list" data-at="lora-list">' + loraRowsHtml(draft) + '</div>'
        + '</div>'
        + '</details>';
    }

    function optsHtml(draft) {
      const saveDisabled = readBusy() || pendingNow();
      const seedInvalid = !!(draft.invalidFields && draft.invalidFields.seed);
      return '<div class="at-opts">'
        + '<label class="at-field at-seed-field"><span><span>seed</span><small>0 = 首次随机</small></span>'
        + '<input type="number" class="at-input at-seed' + (seedInvalid ? ' is-invalid' : '') + '" data-at="seed" min="0" max="' + MAX_SEED + '" step="1" inputmode="numeric" value="' + esc(String(draft.seed)) + '" aria-label="随机种子 seed">'
        + '</label>'
        + '<button type="button" class="btn hot at-save-btn" data-at="save"' + (saveDisabled ? ' disabled' : '') + ' title="保存设置：把当前外观与绘图偏好写入存档">' + (saveActive ? '保存中…' : '保存偏好') + '</button>'
        + '</div>'
        + '<p class="at-seed-note">seed 填 0 时首次生成随机；成功后会把实际 seed 锁定到当前草稿与偏好，供下一张沿用。清零即可换新随机。</p>';
    }

    function diyFoldHtml(draft, mode) {
      const neg = typeof draft.negative === 'string' ? draft.negative : '';
      const extra = isRecord(draft.extras) && typeof draft.extras[mode] === 'string' ? draft.extras[mode] : '';
      const label = MODE_LABEL[mode] || MODE_LABEL.normal;
      return '<details class="at-fold at-diy">'
        + '<summary><span>DIY 提示词（可选）</span><span class="at-sum" data-at="diy-summary">负词 ' + neg.length + ' 字 · 本档附加词 ' + extra.length + ' 字</span></summary>'
        + '<div class="at-fold-body">'
        +   '<label class="at-diy-field"><span>负面提示词 <small>留空：跟随邻舍官方默认；本机模式用内置默认</small></span>'
        +   '<textarea class="st-textarea at-negative" data-at="negative" maxlength="' + MAX_NEGATIVE_LENGTH + '" spellcheck="false" placeholder="留空即可沿用官方默认；填入想排除的内容，如 lowres, blurry" aria-label="负面提示词">' + esc(neg) + '</textarea></label>'
        +   '<div class="at-prompt-meta"><span data-at="negative-hint">只替换你填写的这一项，不改工作流其他节点。</span><span data-at="negative-count">' + neg.length + '/' + MAX_NEGATIVE_LENGTH + '</span></div>'
        +   '<label class="at-diy-field"><span>本档附加词（' + label + '） <small>留空：不追加任何词；完好档仍会自动补 full body</small></span>'
        +   '<textarea class="st-textarea at-extra" data-at="extra" maxlength="' + MAX_MODE_EXTRA_LENGTH + '" spellcheck="false" placeholder="可填写本档想追加的画面词；不需要就留空" aria-label="本档附加词">' + esc(extra) + '</textarea></label>'
        +   '<div class="at-prompt-meta"><span data-at="extra-hint">只追加到本档正词末尾；不改角色原词。</span><span data-at="extra-count">' + extra.length + '/' + MAX_MODE_EXTRA_LENGTH + '</span></div>'
        + '</div>'
        + '</details>';
    }

    function previewBodyHtml(data) {
      const pos = data.ok ? data.prompt : (data.prompt.trim() ? data.prompt : '（尚未填写外观描述）');
      const negEmpty = data.ok && !data.negative.trim();
      const neg = data.ok ? (negEmpty ? '（留空：跟随邻舍官方默认负词）' : data.negative) : '（校验通过后显示完整负词：' + data.error + '）';
      let html = '<div class="at-prev-block"><b>完整正词（' + pos.length + ' 字）</b><pre data-at="preview-pos">' + esc(pos) + '</pre></div>'
        + '<div class="at-prev-block"><b>完整负词' + (data.ok ? '（' + (negEmpty ? 0 : neg.length) + ' 字）' : '') + '</b><pre data-at="preview-neg">' + esc(neg) + '</pre></div>';
      if (data.ok && Array.isArray(data.loras) && data.loras.length) {
        const parts = [];
        for (let i = 0; i < data.loras.length; i += 1) {
          const item = data.loras[i] || {};
          parts.push(String(item.path) + ' × ' + formatWeight(item.weight));
        }
        html += '<p class="at-prev-meta">将传入 LoRA：' + esc(parts.join('；')) + '</p>';
      }
      return html;
    }

    function previewStateText(data) {
      if (!data.ok) return '待校验：' + data.error;
      return '已拼装 · 正词 ' + data.prompt.length + ' 字 / 负词 ' + data.negative.length + ' 字';
    }

    function previewFoldHtml(data) {
      return '<details class="at-fold at-preview">'
        + '<summary><span>完整词预览（正词 / 负词）</span><span class="at-sum" data-at="preview-state">' + esc(previewStateText(data)) + '</span></summary>'
        + '<div class="at-preview-body" data-at="preview-body">' + previewBodyHtml(data) + '</div>'
        + '</details>';
    }

    function bodyHtml(draft, mode) {
      const data = previewData(draft, mode);
      const tone = draft.status && draft.status.tone ? draft.status.tone : 'info';
      const host = isHostMode();
      return headHtml(draft)
        + '<div class="at-status is-' + esc(tone) + '" data-at="status" role="status" aria-live="polite">' + statusHtml(draft.status) + '</div>'
        + (host ? hostNoteHtml() : '')
        + aiRowHtml(draft)
        + '<textarea class="st-textarea at-prompt" data-role="prompt" data-at="prompt" maxlength="' + MAX_PROMPT_LENGTH + '" spellcheck="false" placeholder="请填写该角色的外观描述（英文更佳）：发型、眼睛、服饰轮廓、气质等。" aria-label="外观描述">' + esc(draft.prompt) + '</textarea>'
        + '<div class="at-prompt-meta"><span data-at="prompt-hint">原样使用你的描述；拼装时只追加体型、下方 DIY 附加词与 LoRA 触发词；完好档缺 full body 时在合成时自动补一次，不注入风格词或安全底线词。</span><span data-at="prompt-count">' + String(draft.prompt).length + '/' + MAX_PROMPT_LENGTH + '</span></div>'
        + '<label class="at-diy-field at-body-field"><span>体型 / 体态（可选） <small>追加到外观词之后；重读邻舍原词不会覆盖</small></span>'
        + '<textarea class="st-textarea at-body" data-role="body" data-at="body" maxlength="' + MAX_BODY_LENGTH + '" spellcheck="false" placeholder="如 adult, mature female, tall, voluptuous, large breasts；或 adult, petite, short stature, flat chest, small breasts" aria-label="体型与体态描述">' + esc(draft.body === null || draft.body === undefined ? '' : draft.body) + '</textarea></label>'
        + '<div class="at-prompt-meta"><span data-at="body-hint">按角色体型填写（成年）；留空不追加。AI 填词会一并生成。</span><span data-at="body-count">' + String(draft.body === null || draft.body === undefined ? '' : draft.body).length + '/' + MAX_BODY_LENGTH + '</span></div>'
        + diyFoldHtml(draft, mode)
        + loraFoldHtml(draft)
        + optsHtml(draft)
        + '<div data-at="receipt-slot">' + receiptHtml(draft.receipt) + '</div>'
        + previewFoldHtml(data);
    }

    function isValidForGenerate(draft, mode) {
      if (!draft) return false;
      if (hasTempInvalid(draft)) return false;
      let res;
      try {
        res = composeDraft(draft, mode);
      } catch (e) {
        return false;
      }
      if (!res || typeof res.prompt !== 'string' || !res.prompt.trim()) return false;
      return true;
    }

    function updateActionButtons(draft, mode) {
      if (!desk) return;
      const buttons = queryAllIn(desk, '[data-action="generate"], [data-action="batch-wear"], [data-action="reroll-wear"]');
      if (!buttons.length) return;
      const disabled = readBusy() || pendingNow() || !isValidForGenerate(draft, mode);
      for (let i = 0; i < buttons.length; i += 1) setDisabled(buttons[i], disabled);
    }

    function updateControls(root, draft) {
      const busyNow = readBusy();
      const pend = pendingNow();
      const reading = !!draft.reading;
      const aiBtn = queryIn(root, '[data-action="ai-fill"]');
      if (aiBtn) {
        const filling = aiActive && aiDraft === draft;
        setDisabled(aiBtn, busyNow || pend || reading || filling);
        try { aiBtn.setAttribute('aria-busy', filling ? 'true' : 'false'); } catch (e) { /* ignore */ }
        aiBtn.innerHTML = filling
          ? '<span class="at-spin" aria-hidden="true"></span><span>AI 填词中…</span>'
          : '<span>AI 生成全套提示词</span>';
      }
      const reread = queryIn(root, '[data-at="reread"]');
      setDisabled(reread, busyNow || pend || reading);
      const saveBtn = queryIn(root, '[data-at="save"]');
      if (saveBtn) {
        setDisabled(saveBtn, busyNow || pend);
        saveBtn.textContent = saveActive ? '保存中…' : '保存偏好';
      }
      const loadBtn = queryIn(root, '[data-at="load-loras"]');
      if (loadBtn) {
        setDisabled(loadBtn, draft.loraListLoading);
        loadBtn.textContent = draft.loraListLoading ? '读取中…' : '读取本机 LoRA 列表';
        try { loadBtn.setAttribute('title', '点击后才读取本机可选 LoRA 列表'); } catch (e) { /* ignore */ }
      }
      const pick = queryIn(root, '[data-at="lora-pick"]');
      if (pick) {
        const hasList = Array.isArray(draft.loraList) && draft.loraList.length > 0;
        setDisabled(pick, draft.loraListLoading || !hasList || draft.loras.length >= MAX_LORAS);
      }
      const addBtn = queryIn(root, '[data-at="lora-add"]');
      setDisabled(addBtn, draft.loras.length >= MAX_LORAS);
    }

    function refreshLive(root, draft, opts) {
      opts = opts || {};
      const mode = normalizeMode((root && root.getAttribute && root.getAttribute('data-at-mode')) || displayed.mode);
      const ta = queryIn(root, '[data-role="prompt"]');
      if (ta && opts.syncPrompt) {
        const next = draft.prompt === null || draft.prompt === undefined ? '' : String(draft.prompt);
        if (ta.value !== next) ta.value = next;
      }
      const bodyEl = queryIn(root, '[data-role="body"]');
      if (bodyEl && opts.syncBody) {
        const nextBody = draft.body === null || draft.body === undefined ? '' : String(draft.body);
        if (bodyEl.value !== nextBody) bodyEl.value = nextBody;
      }
      const seedEl = queryIn(root, '[data-at="seed"]');
      if (seedEl && opts.syncSeed) {
        const nextSeed = String(draft.seed);
        if (seedEl.value !== nextSeed) seedEl.value = nextSeed;
        try {
          seedEl.className = 'at-input at-seed' + (draft.invalidFields && draft.invalidFields.seed ? ' is-invalid' : '');
        } catch (e) { /* ignore */ }
      }
      const listEl = queryIn(root, '[data-at="lora-list"]');
      if (listEl && opts.rebuildLoras) listEl.innerHTML = loraRowsHtml(draft);
      const loraSum = queryIn(root, '[data-at="lora-summary"]');
      if (loraSum) loraSum.textContent = draft.loras.length + '/' + MAX_LORAS + ' 项 · ' + loraSourceLabel(draft);
      const sourceChip = queryIn(root, '[data-at="source-chip"]');
      if (sourceChip) sourceChip.textContent = '来源：' + promptSourceLabel(draft);
      const loraChip = queryIn(root, '[data-at="lora-chip"]');
      if (loraChip) loraChip.textContent = 'LoRA：' + loraSourceLabel(draft) + '（' + draft.loras.length + '/' + MAX_LORAS + '）';
      const lengthChip = queryIn(root, '[data-at="length-chip"]');
      if (lengthChip) lengthChip.textContent = '词长：' + String(draft.prompt === null || draft.prompt === undefined ? '' : draft.prompt).length + '/' + MAX_PROMPT_LENGTH;
      const promptCount = queryIn(root, '[data-at="prompt-count"]');
      if (promptCount) promptCount.textContent = String(draft.prompt === null || draft.prompt === undefined ? '' : draft.prompt).length + '/' + MAX_PROMPT_LENGTH;
      const bodyText = draft.body === null || draft.body === undefined ? '' : String(draft.body);
      const bodyCount = queryIn(root, '[data-at="body-count"]');
      if (bodyCount) bodyCount.textContent = bodyText.length + '/' + MAX_BODY_LENGTH;
      const negative = typeof draft.negative === 'string' ? draft.negative : '';
      const extra = isRecord(draft.extras) && typeof draft.extras[mode] === 'string' ? draft.extras[mode] : '';
      const negativeCount = queryIn(root, '[data-at="negative-count"]');
      if (negativeCount) negativeCount.textContent = negative.length + '/' + MAX_NEGATIVE_LENGTH;
      const extraCount = queryIn(root, '[data-at="extra-count"]');
      if (extraCount) extraCount.textContent = extra.length + '/' + MAX_MODE_EXTRA_LENGTH;
      const extraEl = queryIn(root, '[data-at="extra"]');
      if (extraEl && opts.syncExtras && extraEl.value !== extra) extraEl.value = extra;
      const diySummary = queryIn(root, '[data-at="diy-summary"]');
      if (diySummary) diySummary.textContent = '负词 ' + negative.length + ' 字 · 本档附加词 ' + extra.length + ' 字';
      const statusEl = queryIn(root, '[data-at="status"]');
      if (statusEl) {
        const tone = draft.status && draft.status.tone ? draft.status.tone : 'info';
        statusEl.className = 'at-status is-' + tone;
        statusEl.innerHTML = statusHtml(draft.status);
      }
      const data = previewData(draft, mode);
      const previewBody = queryIn(root, '[data-at="preview-body"]');
      if (previewBody) previewBody.innerHTML = previewBodyHtml(data);
      const previewState = queryIn(root, '[data-at="preview-state"]');
      if (previewState) previewState.textContent = previewStateText(data);
      const receiptSlot = queryIn(root, '[data-at="receipt-slot"]');
      if (receiptSlot) receiptSlot.innerHTML = receiptHtml(draft.receipt);
      if (opts.rebuildLoraTools) {
        const pickWrap = queryIn(root, '[data-at="lora-pick-wrap"]');
        if (pickWrap) pickWrap.innerHTML = loraPickHtml(draft);
      }
      updateControls(root, draft);
      updateActionButtons(draft, mode);
    }

    // 刷新当前可见输入区；仅当目标草稿就是当前显示角色时才应用同步选项。
    function refreshVisible(name, opts) {
      if (!isAlive() || !desk) return;
      const root = findRoot();
      if (!root) return;
      const rootName = cleanName(root.getAttribute('data-at-name') || '');
      if (!rootName) return;
      const mode = normalizeMode(root.getAttribute('data-at-mode') || displayed.mode);
      if (rootName !== name) {
        const other = drafts[rootName];
        if (!other) {
          updateActionButtons(null, mode);
          return;
        }
        withDeskScroll(function () { refreshLive(root, other, {}); });
        return;
      }
      const target = drafts[name];
      if (!target) {
        updateActionButtons(null, mode);
        return;
      }
      withDeskScroll(function () { refreshLive(root, target, opts || {}); });
    }

    function normalizeAiResult(result) {
      if (!isRecord(result)) return null;
      const appearance = typeof result.appearance === 'string'
        ? result.appearance
        : (typeof result.prompt === 'string' ? result.prompt : '');
      const text = appearance.trim();
      if (!text) return null;
      const body = typeof result.body === 'string' ? result.body.trim().slice(0, MAX_BODY_LENGTH) : '';
      const extras = isRecord(result.modes) ? cleanExtrasExternal(result.modes) : null;
      return { prompt: clipPrompt3200(text), body: body, extras: extras };
    }

    function clearAiToken(token) {
      if (aiToken !== token) return;
      aiActive = false;
      aiDraft = null;
      aiToken = 0;
      aiStartPromptRev = 0;
      aiStartBody = '';
      aiStartExtras = null;
    }

    function validateDraftFields(draft, requirePrompt) {
      if (hasTempInvalid(draft)) throw new Error('输入框中有待修正的 seed 或 LoRA 权重，请先修正。');
      const prompt = draft.prompt === null || draft.prompt === undefined ? '' : String(draft.prompt);
      if (requirePrompt && !prompt.trim()) throw new Error('外观描述不能为空。');
      if (prompt.length > MAX_PROMPT_LENGTH) throw new Error('外观描述不能超过 3200 字符。');
      const body = draft.body === null || draft.body === undefined ? '' : String(draft.body);
      if (body.length > MAX_BODY_LENGTH) throw new Error('体型描述不能超过 300 字符。');
      const negative = draft.negative === null || draft.negative === undefined ? '' : String(draft.negative);
      if (negative.length > MAX_NEGATIVE_LENGTH) throw new Error('负面提示词不能超过 2000 字符。');
      if (!isRecord(draft.extras)) throw new Error('本档附加词设置无效。');
      for (let i = 0; i < EXTRA_MODES.length; i += 1) {
        const key = EXTRA_MODES[i];
        const text = draft.extras[key];
        if (typeof text !== 'string') throw new Error('本档附加词必须是文本。');
        if (text.length > MAX_MODE_EXTRA_LENGTH) throw new Error('本档附加词不能超过 600 字符。');
      }
      if (!isValidSeed(draft.seed)) throw new Error('seed 需为 0 或 1–2147483647 的整数。');
      if (!Array.isArray(draft.loras) || draft.loras.length > MAX_LORAS) throw new Error('LoRA 最多 5 项。');
      const seen = Object.create(null);
      for (let i = 0; i < draft.loras.length; i += 1) {
        const item = draft.loras[i];
        if (!isRecord(item)) throw new Error('LoRA 第 ' + (i + 1) + ' 项格式无效。');
        const path = typeof item.path === 'string' ? item.path.trim() : '';
        if (!isValidLoraPath(path)) {
          throw new Error('LoRA 第 ' + (i + 1) + ' 项路径不合法：需为相对 .safetensors，不能含 .. 或非法字符。');
        }
        if (seen[path]) throw new Error('LoRA 路径重复：' + path + '，请删除重复项。');
        seen[path] = true;
        if (!isValidWeight(item.weight)) {
          throw new Error('LoRA 第 ' + (i + 1) + ' 项权重需在 -10–10 之间。');
        }
        const trigger = typeof item.triggerWord === 'string' ? item.triggerWord.trim() : '';
        if (trigger.length > MAX_TRIGGER_LENGTH) {
          throw new Error('LoRA 第 ' + (i + 1) + ' 项触发词不能超过 300 字符。');
        }
      }
    }

    function setStatus(draft, tone, text) {
      draft.status = { tone: tone, text: text };
    }

    async function handleAiFill(ctx) {
      if (!isAlive() || aiActive) return;
      const draft = ctx.draft;
      if (draft.reading) {
        toastSafe('正在读取邻舍原词和绑定，请稍候');
        return;
      }
      if (readBusy()) {
        toastSafe('当前操作进行中，请稍候');
        return;
      }
      if (pendingNow()) return;
      if (!penReady()) {
        setStatus(draft, 'error', 'AI 不可用：邻舍模型接口未就绪，原草稿已保留。');
        refreshVisible(draft.name, {});
        toastSafe('邻舍模型接口不可用');
        return;
      }
      const isFoe = draft.kind === 'foe';
      if (isFoe && !String(draft.brief || '').trim()) {
        setStatus(draft, 'warn', '请先在「敌人设定」里写下几句设定，再点「AI 生成全套提示词」。');
        refreshVisible(draft.name, {});
        toastSafe('请先填写敌人设定');
        return;
      }
      const hasText = String(draft.prompt || '').trim().length > 0;
      const token = ++aiSeq;
      {
        aiActive = true;
        aiDraft = draft;
        aiToken = token;
        setStatus(draft, 'loading', '等待确认是否用 AI 替换当前外观草稿…');
        refreshVisible(draft.name, {});
        const confirmed = await confirmSafe(
          hasText ? 'AI 替换外观草稿' : 'AI 填写外观草稿',
          (isFoe
            ? '将把「' + esc(draft.name) + '」的敌人设定（你手写的内容）发送给邻舍游戏模型（默认跟随主 API，可能联网）。'
            : (draft.kind === 'cast'
              ? '将把内置角色「' + esc(draft.name) + '」的默认外观词发送给邻舍游戏模型（默认跟随主 API，可能联网）。不会发送手写草稿。'
              : '将重新读取「' + esc(draft.name) + '」的人设，把提取出的外观片段发送给邻舍游戏模型（默认跟随主 API，可能联网）。不会发送手写草稿。'))
            + (hasText ? '结果将替换当前草稿。' : '结果将填入草稿。') + '不会自动保存或生图。',
          hasText ? '确认替换' : '确认填词'
        );
        if (!isAlive() || drafts[draft.name] !== draft || aiToken !== token) {
          if (aiToken === token) clearAiToken(token);
          refreshVisible(draft.name, {});
          return;
        }
        if (!confirmed) {
          clearAiToken(token);
          setStatus(draft, 'info', '已取消 AI 填词，草稿未改变。');
          refreshVisible(draft.name, {});
          return;
        }
        if (readBusy() || draft.reading) {
          clearAiToken(token);
          setStatus(draft, 'warn', '当前有其他操作，已取消 AI 填词。');
          refreshVisible(draft.name, {});
          return;
        }
        if (!penReady()) {
          clearAiToken(token);
          setStatus(draft, 'error', 'AI 不可用：邻舍模型接口未就绪，原草稿已保留。');
          refreshVisible(draft.name, {});
          toastSafe('邻舍模型接口不可用');
          return;
        }
        aiStartPromptRev = draft.promptRev;
        aiStartBody = draft.body;
        aiStartExtras = mergeModeExtras(draft.extras);
      }

      setStatus(draft, 'loading', '正在请求邻舍游戏模型生成外观草稿…');
      refreshVisible(draft.name, {});
      try {
        const result = isFoe
        ? await W.Pen.fill(draft.name, draft.brief)
        : (draft.kind === 'cast'
          ? await W.Pen.fill(draft.name)
          : await W.Pen.fill(draft.name, '', { allowBuiltin: false }));
        if (!isAlive() || drafts[draft.name] !== draft || aiToken !== token) {
          if (aiToken === token) clearAiToken(token);
          refreshVisible(draft.name, {});
          return;
        }
        const parsed = normalizeAiResult(result);
        if (!parsed) throw new Error('AI 未返回可用的提示词');
        const promptEdited = draft.promptRev !== aiStartPromptRev;
        const bodyEdited = draft.body !== aiStartBody;
        const startExtras = aiStartExtras || mergeModeExtras(null);
        const merged = mergeModeExtras(draft.extras);
        clearAiToken(token);
        let applied = false;
        const keptParts = [];
        if (promptEdited) keptParts.push('外观词');
        if (bodyEdited) keptParts.push('体型');
        let keptExtras = 0;
        if (!promptEdited) {
          draft.prompt = parsed.prompt;
          draft.promptRev += 1;
          draft.promptSource = 'ai';
          applied = true;
        }
        if (!bodyEdited) {
          draft.body = parsed.body;
          applied = true;
        }
        if (parsed.extras) {
          for (let i = 0; i < EXTRA_MODES.length; i += 1) {
            const key = EXTRA_MODES[i];
            if (typeof parsed.extras[key] !== 'string') continue;
            if (merged[key] !== startExtras[key]) { keptExtras += 1; continue; }
            merged[key] = cleanTextLength(parsed.extras[key], MAX_MODE_EXTRA_LENGTH);
            applied = true;
          }
        }
        draft.extras = merged;
        if (keptExtras > 0) keptParts.push('附加词');
        if (keptParts.length > 0) {
          setStatus(draft, 'warn', 'AI 已返回：未手动修改的字段已填好，已保留等待期间手动编辑的' + keptParts.join('、') + '。');
        } else {
          setStatus(draft, 'ok', 'AI 已填入外观、体型与六档提示词。奥义特写独立保留，尚未保存或生成。');
        }
        refreshVisible(draft.name, { syncPrompt: applied, syncBody: applied, syncExtras: applied });
        toastSafe(keptParts.length > 0 ? '已填入未手动修改的字段' : 'AI 已填入全套提示词，尚未保存或生图');
      } catch (err) {
        if (!isAlive() || drafts[draft.name] !== draft || aiToken !== token) {
          if (aiToken === token) clearAiToken(token);
          refreshVisible(draft.name, {});
          return;
        }
        clearAiToken(token);
        setStatus(draft, 'error', 'AI 填词失败：' + shortError(err, '请稍后重试', 60) + '。已保留原草稿。');
        refreshVisible(draft.name, {});
        toastSafe('AI 填词失败，已保留原草稿');
      }
    }

    async function handleReread(ctx) {
      if (!isAlive()) return;
      const draft = ctx.draft;
      if (draft.kind === 'foe') {
        toastSafe('自建敌人的提示词来自「敌人设定」，没有邻舍原词可重读');
        return;
      }
      if (draft.kind === 'cast') {
        if (readBusy()) {
          toastSafe('当前操作进行中，请稍候');
          return;
        }
        if (pendingNow()) {
          toastSafe('当前有 AI 或保存操作进行中，请稍候');
          return;
        }
        if (draft.reading) {
          toastSafe('正在读取邻舍原词和绑定，请稍候');
          return;
        }
        const now = currentChar();
        const builtin = now && typeof api.initial === 'function' ? String(api.initial(now) || '').trim() : '';
        if (!builtin) {
          setStatus(draft, 'warn', '未找到该内置角色的默认外观词，可手动填写。');
          refreshVisible(draft.name, {});
          return;
        }
        if (rereadConfirming) return;
        rereadConfirming = true;
        let castConfirmed = false;
        try {
          castConfirmed = await confirmSafe(
            '重读内置外观词',
            '将把「' + esc(draft.name) + '」的外观词重置为内置默认，当前外观草稿会被覆盖。体型、seed、负面提示词、各档附加词与 LoRA 设置保留。是否继续？',
            '确认重读'
          );
        } catch (e) {
          castConfirmed = false;
        }
        rereadConfirming = false;
        if (!isAlive() || drafts[draft.name] !== draft) return;
        if (!castConfirmed) {
          setStatus(draft, 'info', '已取消重读，草稿未改变。');
          refreshVisible(draft.name, {});
          return;
        }
        draft.prompt = builtin;
        draft.promptRev += 1;
        draft.promptSource = 'initial';
        setStatus(draft, 'ok', '已重读内置默认外观词，可继续修改。');
        refreshVisible(draft.name, { syncPrompt: true });
        return;
      }
      if (readBusy()) {
        toastSafe('当前操作进行中，请稍候');
        return;
      }
      if (pendingNow()) {
        toastSafe('当前有 AI 或保存操作进行中，请稍候');
        return;
      }
      if (draft.reading) {
        toastSafe('正在读取邻舍原词和绑定，请稍候');
        return;
      }
      if (rereadConfirming) return;
      rereadConfirming = true;
      let confirmed = false;
      try {
        confirmed = await confirmSafe(
          '重读邻舍原词和绑定',
          '将重读「' + esc(draft.name) + '」的邻舍原词与本机绑定；有原词或有效绑定时会覆盖当前外观词草稿，读取期间的编辑不受影响。seed、体型、负面提示词与各档附加词保留。是否继续？',
          '确认重读'
        );
      } catch (e) {
        confirmed = false;
      }
      rereadConfirming = false;
      if (!isAlive() || drafts[draft.name] !== draft) return;
      if (!confirmed) {
        setStatus(draft, 'info', '已取消重读，草稿未改变。');
        refreshVisible(draft.name, {});
        return;
      }
      if (draft.reading || pendingNow() || readBusy()) return;
      startOriginalRead(draft, { manual: true });
    }

    async function handleSave(ctx) {
      if (!isAlive() || saveActive) return;
      const draft = ctx.draft;
      if (readBusy()) {
        toastSafe('当前操作进行中，请稍候');
        return;
      }
      if (pendingNow()) return;
      let validationError = '';
      try {
        validateDraftFields(draft, false);
      } catch (err) {
        validationError = shortError(err, '外观设置不合法');
      }
      if (validationError) {
        setStatus(draft, 'error', '无法保存偏好：' + validationError);
        toastSafe('保存偏好前请先修正设置');
        refreshVisible(draft.name, {});
        return;
      }
      const prof = profile();
      if (!prof) {
        setStatus(draft, 'error', '存档不可用，无法保存偏好。');
        refreshVisible(draft.name, {});
        return;
      }
      if (typeof a.save !== 'function') {
        setStatus(draft, 'error', '存档接口不可用，无法保存偏好。');
        refreshVisible(draft.name, {});
        toastSafe('存档接口不可用');
        return;
      }

      const hadBrush = hasOwn(prof, 'brush');
      const prevBrush = cloneJson(hadBrush ? prof.brush : undefined);
      const item = preferenceItemFromDraft(draft);
      const savedItem = putProfileBrush(prof, item);
      if (!savedItem) {
        setStatus(draft, 'error', '保存失败：偏好内容无效，未写入存档。');
        refreshVisible(draft.name, {});
        return;
      }

      saveActive = true;
      const token = ++saveSeq;
      setStatus(draft, 'loading', '正在保存偏好…');
      refreshVisible(draft.name, {});
      let saveOk = false;
      let saveMsg = '';
      try {
        const result = await a.save();
        saveOk = result !== false;
      } catch (err) {
        saveOk = false;
        saveMsg = shortError(err, '');
      }
      const stillCurrent = saveSeq === token && !destroyed;
      if (saveActive && stillCurrent) saveActive = false;

      if (saveOk) {
        if (stillCurrent && isAlive() && drafts[draft.name] === draft) {
          setStatus(draft, 'ok', '已保存「' + draft.name + '」的绘图偏好。');
          refreshVisible(draft.name, {});
          toastSafe('已保存「' + esc(draft.name) + '」的绘图偏好');
        }
        return;
      }

      if (hadBrush) {
        try { prof.brush = prevBrush; } catch (e) { /* ignore rollback failure */ }
      } else {
        try { delete prof.brush; } catch (e) { /* ignore rollback failure */ }
      }
      if (stillCurrent && isAlive() && drafts[draft.name] === draft) {
        setStatus(draft, 'error', '保存失败' + (saveMsg ? '：' + saveMsg : '') + '。已回滚偏好，草稿仍保留。');
        refreshVisible(draft.name, {});
        toastSafe('保存偏好失败，已回滚修改');
      }
    }

    function contextForNode() {
      if (!isAlive() || !desk) return null;
      const root = findRoot();
      if (!root) return null;
      const name = cleanName(root.getAttribute('data-at-name') || '');
      if (!name) return null;
      let draft = drafts[name];
      if (!draft) {
        const ch = currentChar();
        if (ch && cleanName(ch.name) === name) draft = ensureDraft(ch);
      }
      if (!draft) return null;
      return {
        root: root,
        draft: draft,
        mode: normalizeMode(root.getAttribute('data-at-mode') || displayed.mode)
      };
    }

    function handlePromptInput(ctx, node) {
      const draft = ctx.draft;
      let text = typeof node.value === 'string' ? node.value : String(node.value === null || node.value === undefined ? '' : node.value);
      if (text.length > MAX_PROMPT_LENGTH) {
        text = clipPrompt3200(text);
        try { node.value = text; } catch (e) { /* ignore */ }
      }
      if (draft.prompt === text) return;
      draft.prompt = text;
      draft.promptRev += 1;
      draft.promptSource = text.trim() ? 'manual' : 'empty';
      if (!draft.reading) {
        setStatus(draft, 'info', '已手动修改外观草稿；生成时自动记录，保存偏好可立即写入。');
      }
      refreshVisible(draft.name, {});
    }

    function handleLoraPathInput(ctx, node) {
      const idx = Number(node.getAttribute('data-idx'));
      const draft = ctx.draft;
      const item = Number.isInteger(idx) ? draft.loras[idx] : null;
      if (!item) return;
      const value = typeof node.value === 'string' ? node.value : String(node.value === null || node.value === undefined ? '' : node.value);
      if (item.path === value) return;
      item.path = value;
      draft.loraRev += 1;
      draft.loraSource = 'manual';
      if (!draft.reading) {
        setStatus(draft, 'info', '已修改 LoRA 路径；需为相对 .safetensors，不能含 ..。');
      }
      refreshVisible(draft.name, {});
    }

    function handleLoraTriggerInput(ctx, node) {
      const idx = Number(node.getAttribute('data-idx'));
      const draft = ctx.draft;
      const item = Number.isInteger(idx) ? draft.loras[idx] : null;
      if (!item) return;
      const value = typeof node.value === 'string' ? node.value : String(node.value === null || node.value === undefined ? '' : node.value);
      if (item.triggerWord === value) return;
      item.triggerWord = value;
      draft.loraRev += 1;
      draft.loraSource = 'manual';
      if (!draft.reading) setStatus(draft, 'info', '已修改 LoRA 触发词（可选，最多 300 字）。');
      refreshVisible(draft.name, {});
    }

    function handleLoraWeightInput(ctx, node) {
      const idx = Number(node.getAttribute('data-idx'));
      const draft = ctx.draft;
      const item = Number.isInteger(idx) ? draft.loras[idx] : null;
      if (!item) return;
      const parsed = parseWeightText(node.value);
      const key = 'w:' + idx;
      if (parsed !== null && parsed >= MIN_LORA_WEIGHT && parsed <= MAX_LORA_WEIGHT) {
        item.weight = parsed;
        delete draft.invalidFields[key];
        removeInvalidClass(node);
        draft.loraRev += 1;
        draft.loraSource = 'manual';
        if (!draft.reading) setStatus(draft, 'info', '已设置 LoRA 权重 ' + formatWeight(parsed) + '。');
      } else {
        draft.invalidFields[key] = '权重';
        addInvalidClass(node);
        draft.loraRev += 1;
        draft.loraSource = 'manual';
        if (!draft.reading) setStatus(draft, 'error', 'LoRA 权重需在 -10–10 之间。');
      }
      refreshVisible(draft.name, {});
    }

    function handleLoraWeightChange(ctx, node) {
      const idx = Number(node.getAttribute('data-idx'));
      const draft = ctx.draft;
      const item = Number.isInteger(idx) ? draft.loras[idx] : null;
      if (!item) return;
      const parsed = parseWeightText(node.value);
      const key = 'w:' + idx;
      delete draft.invalidFields[key];
      removeInvalidClass(node);
      draft.loraRev += 1;
      draft.loraSource = 'manual';
      if (parsed !== null && parsed >= MIN_LORA_WEIGHT && parsed <= MAX_LORA_WEIGHT) {
        item.weight = parsed;
        try { node.value = formatWeight(parsed); } catch (e) { /* ignore */ }
        if (!draft.reading) setStatus(draft, 'info', '已设置 LoRA 权重 ' + formatWeight(parsed) + '。');
      } else {
        try { node.value = formatWeight(item.weight); } catch (e) { /* ignore */ }
        setStatus(draft, 'error', '权重需在 -10–10 之间，已恢复为 ' + formatWeight(item.weight) + '。');
      }
      refreshVisible(draft.name, {});
    }

    function handleLoraPathChange(ctx, node) {
      const idx = Number(node.getAttribute('data-idx'));
      const draft = ctx.draft;
      const item = Number.isInteger(idx) ? draft.loras[idx] : null;
      if (!item) return;
      const cleaned = String(node.value === null || node.value === undefined ? '' : node.value).trim();
      if (item.path !== cleaned) {
        item.path = cleaned;
        draft.loraRev += 1;
      }
      draft.loraSource = 'manual';
      try { node.value = cleaned; } catch (e) { /* ignore */ }
      if (!cleaned) {
        setStatus(draft, 'error', '请填写 LoRA 相对路径（.safetensors 结尾）。');
      } else if (!isValidLoraPath(cleaned)) {
        setStatus(draft, 'error', 'LoRA 路径不合法：需为相对 .safetensors，不能含 .. 或非法字符。');
      } else if (!draft.reading) {
        setStatus(draft, 'info', 'LoRA 路径有效；权重 -10–10，触发词可选。');
      }
      refreshVisible(draft.name, {});
    }

    function handleLoraTriggerChange(ctx, node) {
      const idx = Number(node.getAttribute('data-idx'));
      const draft = ctx.draft;
      const item = Number.isInteger(idx) ? draft.loras[idx] : null;
      if (!item) return;
      const cleaned = String(node.value === null || node.value === undefined ? '' : node.value).trim().slice(0, MAX_TRIGGER_LENGTH);
      item.triggerWord = cleaned;
      try { node.value = cleaned; } catch (e) { /* ignore */ }
      draft.loraRev += 1;
      draft.loraSource = 'manual';
      if (!draft.reading) setStatus(draft, 'info', '已修改 LoRA 触发词（可选，最多 300 字）。');
      refreshVisible(draft.name, {});
    }

    function handleSeedInput(ctx, node) {
      const draft = ctx.draft;
      const parsed = parseSeedText(node.value);
      if (parsed === null) {
        draft.invalidFields.seed = 'seed';
        addInvalidClass(node);
        if (!draft.reading) setStatus(draft, 'error', 'seed 需为 0 或 1–2147483647 的整数。');
      } else {
        draft.seed = parsed;
        delete draft.invalidFields.seed;
        removeInvalidClass(node);
        if (!draft.reading) {
          setStatus(draft, 'info', parsed === 0
            ? 'seed 已设为 0：下次随机，成功后锁定实际 seed。'
            : '已设置固定 seed：' + parsed + '。');
        }
      }
      refreshVisible(draft.name, {});
    }

    function handleSeedChange(ctx, node) {
      const draft = ctx.draft;
      const parsed = parseSeedText(node.value);
      delete draft.invalidFields.seed;
      removeInvalidClass(node);
      if (parsed === null) {
        try { node.value = String(draft.seed); } catch (e) { /* ignore */ }
        setStatus(draft, 'error', 'seed 需为 0 或 1–2147483647 的整数，已恢复为 ' + draft.seed + '。');
      } else {
        draft.seed = parsed;
        try { node.value = String(parsed); } catch (e) { /* ignore */ }
        if (!draft.reading) {
          setStatus(draft, 'info', parsed === 0
            ? 'seed 已设为 0：下次随机，成功后锁定实际 seed。'
            : '已设置固定 seed：' + parsed + '。');
        }
      }
      refreshVisible(draft.name, {});
    }

    function handleNegativeInput(ctx, node) {
      const draft = ctx.draft;
      const raw = typeof node.value === 'string' ? node.value : '';
      draft.negative = raw.replace(/\r/g, '').slice(0, MAX_NEGATIVE_LENGTH);
      if (!draft.reading) {
        setStatus(draft, 'info', draft.negative.trim()
          ? '已修改负面提示词：只替换这一项，不改工作流其他节点。'
          : '负面提示词已留空：跟随邻舍官方默认。');
      }
      refreshVisible(draft.name, {});
    }

    function handleExtraInput(ctx, node) {
      const draft = ctx.draft;
      const mode = ctx.mode || normalizeMode(displayed.mode);
      const raw = typeof node.value === 'string' ? node.value : '';
      const text = raw.replace(/\r/g, '').slice(0, MAX_MODE_EXTRA_LENGTH);
      if (!isRecord(draft.extras)) draft.extras = mergeModeExtras(null);
      draft.extras[mode] = text;
      const label = MODE_LABEL[mode] || MODE_LABEL.normal;
      if (!draft.reading) {
        setStatus(draft, 'info', text.trim()
          ? '已修改「' + label + '」附加词：只在本档追加，不改原词。'
          : '「' + label + '」附加词已留空：' + (mode === 'normal' ? '完好档合成时仍会自动补 full body。' : '本档不追加。'));
      }
      refreshVisible(draft.name, {});
    }

    function handleBodyInput(ctx, node) {
      const draft = ctx.draft;
      const raw = typeof node.value === 'string' ? node.value : '';
      draft.body = raw.replace(/\r/g, '').slice(0, MAX_BODY_LENGTH);
      if (!draft.reading) {
        setStatus(draft, 'info', draft.body.trim()
          ? '已修改体型/体态：追加到外观词之后，重读邻舍原词不会覆盖。'
          : '体型/体态已留空：不追加。');
      }
      refreshVisible(draft.name, {});
    }

    function focusLoraPath(name, idx) {
      if (!desk) return;
      const root = findRoot();
      if (!root || cleanName(root.getAttribute('data-at-name') || '') !== name) return;
      const input = queryIn(root, '[data-at="lora-path"][data-idx="' + idx + '"]');
      if (input && typeof input.focus === 'function') {
        try { input.focus(); } catch (e) { /* focus optional */ }
      }
    }

    function handleLoraAdd(ctx) {
      const draft = ctx.draft;
      if (draft.loras.length >= MAX_LORAS) {
        setStatus(draft, 'warn', '最多 5 项 LoRA，请先移除一项。');
        toastSafe('LoRA 最多 5 项');
        refreshVisible(draft.name, {});
        return;
      }
      clearWeightInvalid(draft);
      draft.loras.push({ path: '', weight: DEFAULT_LORA_WEIGHT, triggerWord: '' });
      draft.loraRev += 1;
      draft.loraSource = 'manual';
      setStatus(draft, 'info', '已添加 LoRA 行（' + draft.loras.length + '/' + MAX_LORAS + '），请填写路径、触发词与权重。');
      refreshVisible(draft.name, { rebuildLoras: true });
      focusLoraPath(draft.name, draft.loras.length - 1);
    }

    function handleLoraRemove(ctx, idx) {
      const draft = ctx.draft;
      if (!Number.isInteger(idx) || idx < 0 || idx >= draft.loras.length) return;
      draft.loras.splice(idx, 1);
      clearWeightInvalid(draft);
      draft.loraRev += 1;
      draft.loraSource = draft.loras.length ? 'manual' : 'none';
      setStatus(draft, 'info', '已移除 LoRA；当前 ' + draft.loras.length + '/' + MAX_LORAS + ' 项。');
      refreshVisible(draft.name, { rebuildLoras: true });
    }

    function handleLoraPick(ctx, node) {
      const draft = ctx.draft;
      const value = String(node.value === null || node.value === undefined ? '' : node.value).trim();
      const reset = function () {
        try { node.value = ''; } catch (e) { /* ignore */ }
      };
      if (!value) return;
      if (draft.loras.length >= MAX_LORAS) {
        setStatus(draft, 'warn', '最多 5 项 LoRA，请先移除一项。');
        toastSafe('LoRA 最多 5 项');
        reset();
        refreshVisible(draft.name, {});
        return;
      }
      if (!isValidLoraPath(value)) {
        setStatus(draft, 'error', '所选 LoRA 路径不合法，需为相对 .safetensors。');
        reset();
        refreshVisible(draft.name, {});
        return;
      }
      for (let i = 0; i < draft.loras.length; i += 1) {
        if (String(draft.loras[i].path || '').trim() === value) {
          setStatus(draft, 'warn', '该 LoRA 已在列表中。');
          toastSafe('该 LoRA 已在列表中');
          reset();
          refreshVisible(draft.name, {});
          return;
        }
      }
      clearWeightInvalid(draft);
      draft.loras.push({ path: value, weight: DEFAULT_LORA_WEIGHT, triggerWord: '' });
      draft.loraRev += 1;
      draft.loraSource = 'manual';
      setStatus(draft, 'ok', '已从本机列表添加 LoRA（' + draft.loras.length + '/' + MAX_LORAS + '），可继续修改。');
      reset();
      refreshVisible(draft.name, { rebuildLoras: true });
    }

    function handleLoraListLoad(ctx) {
      const draft = ctx.draft;
      if (draft.loraListLoading) return;
      const host = W.Host;
      if (!host || typeof host.loras !== 'function') {
        setStatus(draft, 'error', '本机 LoRA 列表接口不可用；仍可手动填写路径。');
        toastSafe('本机 LoRA 列表接口不可用');
        refreshVisible(draft.name, {});
        return;
      }
      draft.loraListLoading = true;
      draft.loraListError = '';
      setStatus(draft, 'loading', '正在读取本机可选 LoRA 列表…');
      refreshVisible(draft.name, { rebuildLoraTools: true });
      let request;
      try {
        request = Promise.resolve(host.loras(profile(), sessionArgs()));
      } catch (err) {
        request = Promise.reject(err);
      }
      request.then(function (list) {
        if (destroyed || drafts[draft.name] !== draft) return;
        draft.loraListLoading = false;
        const rawList = Array.isArray(list) ? list : [];
        const cleaned = [];
        const seen = Object.create(null);
        for (let i = 0; i < rawList.length; i += 1) {
          let path = '';
          if (typeof rawList[i] === 'string') path = rawList[i].trim();
          else if (isRecord(rawList[i]) && typeof rawList[i].path === 'string') path = rawList[i].path.trim();
          if (!path || seen[path] || !isValidLoraPath(path)) continue;
          seen[path] = true;
          cleaned.push(path);
        }
        draft.loraList = cleaned;
        if (cleaned.length) {
          setStatus(draft, 'ok', '已读取本机 LoRA 列表（' + cleaned.length + ' 项），可选择或手动填写。');
        } else {
          setStatus(draft, 'info', '本机 LoRA 列表为空或路径不合法；仍可手动填写。');
        }
        refreshVisible(draft.name, { rebuildLoraTools: true });
      }, function (err) {
        if (destroyed || drafts[draft.name] !== draft) return;
        draft.loraListLoading = false;
        draft.loraListError = shortError(err, '读取失败', 60);
        setStatus(draft, 'error', '读取本机 LoRA 列表失败：' + draft.loraListError + '。仍可手动填写。');
        toastSafe('读取本机 LoRA 列表失败');
        refreshVisible(draft.name, { rebuildLoraTools: true });
      });
    }

    function stopEvent(ev) {
      if (ev && typeof ev.stopPropagation === 'function') {
        try { ev.stopPropagation(); } catch (e) { /* ignore */ }
      }
    }

    function withinDesk(node) {
      if (!desk || !node) return false;
      if (typeof desk.contains === 'function') {
        try { return desk.contains(node); } catch (e) { return true; }
      }
      return true;
    }

    function closestEventNode(target, predicate) {
      let node = target;
      let guard = 0;
      while (node && guard < 40) {
        if (typeof node.getAttribute === 'function' && predicate(node)) return node;
        node = node.parentNode;
        guard += 1;
      }
      return null;
    }

    function onClick(ev) {
      if (!isAlive() || !desk) return;
      const node = closestEventNode(ev.target, function (el) {
        return el.hasAttribute && (el.hasAttribute('data-action') || el.hasAttribute('data-at'));
      });
      if (!node || !withinDesk(node) || isDisabledNode(node)) return;
      const action = node.getAttribute('data-action');
      if (action === 'ai-fill') {
        stopEvent(ev);
        const ctx = contextForNode();
        if (ctx) handleAiFill(ctx);
        return;
      }
      const at = node.getAttribute('data-at');
      if (at === 'reread' || at === 'save' || at === 'load-loras' || at === 'lora-add' || at === 'lora-remove') {
        stopEvent(ev);
        const ctx = contextForNode();
        if (!ctx) return;
        if (at === 'reread') handleReread(ctx);
        else if (at === 'save') handleSave(ctx);
        else if (at === 'load-loras') handleLoraListLoad(ctx);
        else if (at === 'lora-add') handleLoraAdd(ctx);
        else if (at === 'lora-remove') handleLoraRemove(ctx, Number(node.getAttribute('data-idx')));
      }
    }

    function onInput(ev) {
      if (!isAlive() || !desk) return;
      const node = closestEventNode(ev.target, function (el) {
        const role = el.getAttribute('data-role');
        const at = el.getAttribute('data-at');
        return role === 'prompt' || role === 'body' || at === 'seed' || at === 'negative' || at === 'extra' || at === 'lora-path' || at === 'lora-trigger' || at === 'lora-weight';
      });
      if (!node || !withinDesk(node)) return;
      const ctx = contextForNode();
      if (!ctx) return;
      const role = node.getAttribute('data-role');
      const at = node.getAttribute('data-at');
      if (role === 'prompt') {
        stopEvent(ev);
        handlePromptInput(ctx, node);
      } else if (role === 'body' || at === 'body') {
        stopEvent(ev);
        handleBodyInput(ctx, node);
      } else if (at === 'seed') {
        stopEvent(ev);
        handleSeedInput(ctx, node);
      } else if (at === 'negative') {
        stopEvent(ev);
        handleNegativeInput(ctx, node);
      } else if (at === 'extra') {
        stopEvent(ev);
        handleExtraInput(ctx, node);
      } else if (at === 'lora-path') {
        stopEvent(ev);
        handleLoraPathInput(ctx, node);
      } else if (at === 'lora-trigger') {
        stopEvent(ev);
        handleLoraTriggerInput(ctx, node);
      } else if (at === 'lora-weight') {
        stopEvent(ev);
        handleLoraWeightInput(ctx, node);
      }
    }

    function onChange(ev) {
      if (!isAlive() || !desk) return;
      const node = closestEventNode(ev.target, function (el) {
        const at = el.getAttribute('data-at');
        return at === 'seed' || at === 'lora-path' || at === 'lora-trigger' || at === 'lora-weight' || at === 'lora-pick';
      });
      if (!node || !withinDesk(node)) return;
      const ctx = contextForNode();
      if (!ctx) return;
      const at = node.getAttribute('data-at');
      if (at === 'seed') {
        stopEvent(ev);
        handleSeedChange(ctx, node);
      } else if (at === 'lora-path') {
        stopEvent(ev);
        handleLoraPathChange(ctx, node);
      } else if (at === 'lora-trigger') {
        stopEvent(ev);
        handleLoraTriggerChange(ctx, node);
      } else if (at === 'lora-weight') {
        stopEvent(ev);
        handleLoraWeightChange(ctx, node);
      } else if (at === 'lora-pick') {
        stopEvent(ev);
        handleLoraPick(ctx, node);
      }
    }

    function onScroll() {
      if (!isAlive() || !desk) return;
      const root = findRoot();
      if (!root) return;
      const name = cleanName(root.getAttribute('data-at-name') || '');
      if (!name) return;
      const mode = normalizeMode(root.getAttribute('data-at-mode') || displayed.mode);
      try {
        if (typeof desk.scrollTop === 'number' && desk.scrollTop > 0) {
          scrollCache[name + '|' + mode] = desk.scrollTop;
        }
      } catch (e) { /* ignore */ }
    }

    function whenReadSettled(draft) {
      const task = draft && draft.readPromise;
      if (task && typeof task.then === 'function') return task;
      return Promise.resolve();
    }

    // 后台准备草稿：确保导入角色的原词/绑定读取完成（供一键补齐预检）。
    function prepare(ch) {
      if (!isAlive() || !ch) return Promise.resolve(false);
      const draft = ensureDraft(ch);
      if (!draft) return Promise.resolve(false);
      if (!draft.reading && draft.kind === 'custom' && !draft.fromPref && !draft.autoStarted) {
        startOriginalRead(draft, { manual: false, fromEnsure: true });
      }
      const task = draft.reading ? whenReadSettled(draft) : Promise.resolve();
      return task.then(function () {
        if (!isAlive() || !draft) return false;
        return !draft.reading && (draft.autoDone === true || draft.fromPref === true);
      });
    }

    function check(ch, mode) {
      if (!isAlive() || !ch) return { ok: false, reason: '角色无效' };
      const draft = ensureDraft(ch);
      if (!draft) return { ok: false, reason: '草稿不可用' };
      if (draft.reading) return { ok: false, reason: '正在读取邻舍原词' };
      if (pendingNow()) return { ok: false, reason: '正在 AI 填词或保存' };
      try {
        composeDraft(draft, normalizeMode(mode || 'normal'));
      } catch (err) {
        return { ok: false, reason: shortError(err, '外观词或绘图设置尚未就绪', 60) };
      }
      return { ok: true, reason: '' };
    }

    // 改名时迁移草稿与滚动位置，避免丢失尚未保存的编辑（含等待中的 AI 填词）。
    function rename(oldName, newName) {
      if (!isAlive()) return false;
      const from = cleanName(oldName && typeof oldName === 'object' ? oldName.name : oldName);
      const to = cleanName(newName && typeof newName === 'object' ? newName.name : newName);
      if (!from || !to || from === to) return true;
      const draft = drafts[from];
      if (draft) {
        draft.readToken += 1;
        draft.reading = false;
        if (aiActive && aiDraft === draft) {
          aiSeq += 1;
          aiActive = false;
          aiDraft = null;
          aiToken = 0;
          aiStartPromptRev = 0;
          aiStartBody = '';
          aiStartExtras = null;
        }
        draft.name = to;
        drafts[to] = draft;
        delete drafts[from];
      }
      const keys = Object.keys(scrollCache);
      for (let i = 0; i < keys.length; i += 1) {
        const key = keys[i];
        if (key.indexOf(from + '|') === 0) {
          scrollCache[to + '|' + key.slice(from.length + 1)] = scrollCache[key];
          delete scrollCache[key];
        }
      }
      if (displayed && displayed.name === from) displayed.name = to;
      return true;
    }

    function html(ch, mode) {
      if (!ch) return '';
      const draft = ensureDraft(ch);
      if (!draft) return '';
      const m = normalizeMode(mode);
      displayed = { name: draft.name, mode: m };
      return '<div class="at-panel" data-at="root" data-at-name="' + esc(draft.name) + '" data-at-mode="' + esc(m) + '">'
        + bodyHtml(draft, m)
        + '</div>';
    }

    function after() {
      if (!isAlive() || !desk) return;
      const root = findRoot();
      if (!root) return;
      const name = cleanName(root.getAttribute('data-at-name') || displayed.name);
      if (!name) return;
      const mode = normalizeMode(root.getAttribute('data-at-mode') || displayed.mode);
      displayed = { name: name, mode: mode };
      let draft = drafts[name];
      if (!draft) {
        const ch = currentChar();
        if (ch && cleanName(ch.name) === name) draft = ensureDraft(ch);
      }
      if (!draft) {
        updateActionButtons(null, mode);
        return;
      }
      if (draft.kind === 'custom' && !draft.fromPref && !draft.autoStarted) {
        startOriginalRead(draft, { manual: false });
      }
      const key = name + '|' + mode;
      if (typeof scrollCache[key] === 'number') {
        try {
          if (!(desk.scrollTop > 0)) desk.scrollTop = scrollCache[key];
        } catch (e) { /* ignore */ }
      }
      withDeskScroll(function () {
        refreshLive(root, draft, {
          rebuildLoras: false,
          syncPrompt: false,
          syncSeed: false,
          rebuildLoraTools: true
        });
      });
    }

    function ready(ch) {
      if (destroyed || !ch) return false;
      const draft = ensureDraft(ch);
      if (!draft) return false;
      return !draft.reading && (draft.autoDone === true || draft.fromPref === true);
    }

    function pending() {
      return !!(aiActive || saveActive);
    }

    function request(ch, mode) {
      const name = cleanName(ch && ch.name);
      if (!name) throw new Error('未选择角色，无法生成外观词。');
      const draft = drafts[name] || ensureDraft(ch);
      if (!draft) throw new Error('未找到该角色的外观草稿。');
      if (pendingNow()) throw new Error('当前有 AI 或保存操作进行中，请稍候。');
      if (hasTempInvalid(draft)) throw new Error('输入框中有待修正的 seed 或 LoRA 权重，请先修正。');
      const item = preferenceItemFromDraft(draft);
      if (item.loras.length > MAX_LORAS) throw new Error('LoRA 最多 5 项。');
      const seenPaths = Object.create(null);
      for (let i = 0; i < item.loras.length; i += 1) {
        const path = item.loras[i].path;
        if (!path) continue;
        if (seenPaths[path]) throw new Error('LoRA 路径重复：' + path + '，请删除重复项。');
        seenPaths[path] = true;
      }
      const res = composeWithInk(item, normalizeMode(mode));
      const prof = profile();
      if (!prof) throw new Error('存档不可用，无法记录绘图偏好。');
      const saved = putProfileBrush(prof, {
        name: draft.name,
        prompt: item.prompt,
        body: item.body,
        loras: res.loras,
        seed: draft.seed,
        negative: item.negative,
        extras: item.extras
      });
      if (!saved) throw new Error('绘图偏好保存失败：外观词或 LoRA 设置不合法。');
      return {
        prompt: res.prompt,
        negative: res.negative,
        loras: cloneLoras(res.loras),
        seed: res.seed
      };
    }

    function normalizeReceipt(result) {
      const raw = isRecord(result) ? result : {};
      const url = typeof raw.url === 'string' ? raw.url : (typeof result === 'string' ? result : '');
      const loaded = [];
      if (Array.isArray(raw.loaded)) {
        for (let i = 0; i < raw.loaded.length && loaded.length < 50; i += 1) {
          const item = raw.loaded[i];
          if (typeof item === 'string') {
            const path = item.trim();
            if (path) loaded.push({ path: path, weight: null });
          } else if (isRecord(item)) {
            const path = typeof item.path === 'string' ? item.path.trim() : '';
            if (!path) continue;
            loaded.push({
              path: path,
              weight: typeof item.weight === 'number' && Number.isFinite(item.weight) ? item.weight : null
            });
          }
        }
      }
      let seedStatus;
      if (raw.seedStatus === 'verified' || raw.seedStatus === 'requested' || raw.seedStatus === 'unverified') {
        seedStatus = raw.seedStatus;
      } else {
        seedStatus = isValidPositiveSeed(raw.seed) ? 'verified' : 'unverified';
      }
      let seed = 0;
      let seedText = '';
      if (seedStatus === 'verified' && isValidSeed(raw.seed)) seed = raw.seed;
      if (seedStatus !== 'unverified') {
        if (typeof raw.seedText === 'string' && /^\d{1,24}$/.test(raw.seedText)) seedText = raw.seedText;
        else if (seed > 0) seedText = String(seed);
      }
      let loadedStatus;
      if (raw.loadedStatus === 'verified' || raw.loadedStatus === 'empty' || raw.loadedStatus === 'unverified') {
        loadedStatus = raw.loadedStatus;
      } else {
        loadedStatus = loaded.length > 0 ? 'verified' : 'empty';
      }
      if (loadedStatus !== 'verified') loaded.length = 0;
      let requested = null;
      if (isRecord(raw.requested)) {
        const reqSeed = Number(raw.requested.seed);
        const reqLoras = [];
        if (Array.isArray(raw.requested.loras)) {
          for (let i = 0; i < raw.requested.loras.length && reqLoras.length < 50; i += 1) {
            const item = raw.requested.loras[i];
            if (!isRecord(item) || typeof item.path !== 'string' || !item.path.trim()) continue;
            const w = Number(item.weight);
            reqLoras.push({ path: item.path.trim(), weight: Number.isFinite(w) ? w : 0 });
          }
        }
        requested = {
          seed: Number.isInteger(reqSeed) && reqSeed >= 0 && reqSeed <= 2147483647 ? reqSeed : 0,
          loras: reqLoras
        };
      }
      return {
        url: url,
        seed: seed,
        seedText: seedText,
        seedStatus: seedStatus,
        loaded: loaded,
        loadedStatus: loadedStatus,
        requested: requested
      };
    }

    function receipt(ch, result) {
      const name = cleanName(ch && typeof ch === 'object' ? ch.name : ch);
      if (!name) return null;
      let draft = drafts[name];
      if (!draft && ch && typeof ch === 'object') draft = ensureDraft(ch);
      if (!draft) return null;
      const rec = normalizeReceipt(result);
      draft.receipt = rec;
      let locked = false;
      if (draft.seed === 0 && rec.seedStatus === 'verified' && isValidPositiveSeed(rec.seed)) {
        draft.seed = rec.seed;
        delete draft.invalidFields.seed;
        locked = true;
        const prof = profile();
        if (prof) {
          const existing = getSavedBrush(prof, name);
          const base = existing || preferenceItemFromDraft(draft);
          putProfileBrush(prof, {
            name: name,
            prompt: base.prompt,
            body: base.body,
            loras: base.loras,
            seed: rec.seed,
            negative: base.negative,
            extras: base.extras
          });
        }
      }
      refreshVisible(name, { syncSeed: locked });
      return rec;
    }

    function forget(name) {
      const key = cleanName(name && typeof name === 'object' ? name.name : name);
      if (!key) return;
      const draft = drafts[key];
      if (!draft) return;
      draft.readToken += 1;
      draft.reading = false;
      if (aiActive && aiDraft === draft) {
        aiSeq += 1;
        aiActive = false;
        aiDraft = null;
        aiToken = 0;
        aiStartPromptRev = 0;
        aiStartBody = '';
        aiStartExtras = null;
      }
      delete drafts[key];
      const keys = Object.keys(scrollCache);
      for (let i = 0; i < keys.length; i += 1) {
        if (keys[i].indexOf(key + '|') === 0) delete scrollCache[keys[i]];
      }
      if (isAlive()) refreshVisible(key, {});
    }

    function syncBrief(name, brief) {
      const key = cleanName(name);
      if (!key) return;
      const draft = drafts[key];
      if (!draft) return;
      draft.brief = typeof brief === 'string' ? brief.trim() : '';
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      aiSeq += 1;
      saveSeq += 1;
      aiActive = false;
      aiDraft = null;
      aiToken = 0;
      aiStartPromptRev = 0;
      aiStartBody = '';
      aiStartExtras = null;
      saveActive = false;
      rereadConfirming = false;
      const names = Object.keys(drafts);
      for (let i = 0; i < names.length; i += 1) {
        const draft = drafts[names[i]];
        if (!draft) continue;
        draft.readToken += 1;
        draft.reading = false;
        draft.loraListLoading = false;
      }
      if (bound && desk && typeof desk.removeEventListener === 'function') {
        try {
          desk.removeEventListener('click', onClick);
          desk.removeEventListener('input', onInput);
          desk.removeEventListener('change', onChange);
          desk.removeEventListener('scroll', onScroll);
        } catch (e) { /* ignore detached desk */ }
      }
      bound = false;
    }

    if (desk && typeof desk.addEventListener === 'function') {
      desk.addEventListener('click', onClick);
      desk.addEventListener('input', onInput);
      desk.addEventListener('change', onChange);
      desk.addEventListener('scroll', onScroll, { passive: true });
      bound = true;
    }

    return {
      html: html,
      after: after,
      ready: ready,
      prepare: prepare,
      check: check,
      pending: pending,
      request: request,
      receipt: receipt,
      rename: rename,
      forget: forget,
      syncBrief: syncBrief,
      destroy: destroy
    };
  }

  W.Atelier = { create: create };
})();
