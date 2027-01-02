(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const MODES = ['normal', 'd75', 'damage', 'd25', 'ko', 'pixel', 'cutin'];
  const MAX_PROMPT = 3200;
  const MAX_LORAS = 5;
  const MAX_TRIGGER = 300;
  const MIN_WEIGHT = -10;
  const MAX_WEIGHT = 10;
  const MAX_SEED = 2147483647;
  const MAX_FULL_PROMPT = 6000;
  const MAX_NEGATIVE = 2000;
  const MAX_MODE_EXTRA = 600;
  const MAX_BODY = 300;
  const MAX_PATH = 240;
  const LORA_SUFFIX = '.safetensors';

  function fail(message) {
    throw new Error(message);
  }

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function validLoraPath(value) {
    if (typeof value !== 'string') return '';
    const path = value.trim();
    if (!path || path.length > MAX_PATH) return '';
    if (path.slice(-LORA_SUFFIX.length) !== LORA_SUFFIX) return '';
    if (path.length <= LORA_SUFFIX.length) return '';
    if (/[\u0000-\u001f\u007f]/.test(path)) return '';
    if (/[<>:"|?*]/.test(path)) return '';
    if (path.charAt(0) === '/' || path.charAt(0) === '\\') return '';
    const parts = path.split(/[\\/]/);
    for (let i = 0; i < parts.length; i++) {
      const seg = parts[i];
      if (!seg || seg === '.' || seg === '..') return '';
      if (seg.charAt(seg.length - 1) === '.' || seg.charAt(seg.length - 1) === ' ') return '';
    }
    const file = parts[parts.length - 1];
    if (file.length <= LORA_SUFFIX.length) return '';
    if (file.slice(-LORA_SUFFIX.length) !== LORA_SUFFIX) return '';
    return path;
  }

  // 只用于比较去重；真正写进提示词的触发词保留原拼写、身份标识与转义括号。
  function normalizePhrase(text) {
    if (typeof text !== 'string') return '';
    return text
      .toLowerCase()
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .replace(/_/g, ' ')
      .replace(/\s*\(\s*/g, '(')
      .replace(/\s*\)\s*/g, ')')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isAsciiWordChar(ch) {
    return (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9');
  }

  function containsPhrase(haystack, needle) {
    if (!haystack || !needle) return false;
    let from = 0;
    while (from <= haystack.length - needle.length) {
      const at = haystack.indexOf(needle, from);
      if (at === -1) return false;
      const before = at > 0 ? haystack.charAt(at - 1) : '';
      const afterAt = at + needle.length;
      const after = afterAt < haystack.length ? haystack.charAt(afterAt) : '';
      const startOk = !isAsciiWordChar(needle.charAt(0)) || !isAsciiWordChar(before);
      const endOk = !isAsciiWordChar(needle.charAt(needle.length - 1)) || !isAsciiWordChar(after);
      if (startOk && endOk) return true;
      from = at + 1;
    }
    return false;
  }

  function splitTriggers(text) {
    if (!text) return [];
    const parts = text.split(',');
    const out = [];
    for (let i = 0; i < parts.length; i++) {
      const token = parts[i].trim();
      if (token) out.push(token);
    }
    return out;
  }

  function uniqueTokens(tokens) {
    const out = [];
    const seen = new Set();
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i].trim();
      if (!token) continue;
      const key = normalizePhrase(token) || token.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(token);
    }
    return out;
  }

  function readLoras(value) {
    if (value === undefined) return [];
    if (!Array.isArray(value)) fail('loras 必须是数组');
    if (value.length > MAX_LORAS) fail('LoRA 最多 5 个');

    const out = [];
    const seenPaths = new Set();
    for (let i = 0; i < value.length; i++) {
      const raw = value[i];
      const label = '第 ' + (i + 1) + ' 个 LoRA ';
      if (!isRecord(raw)) fail(label + '格式无效');

      const path = validLoraPath(raw.path);
      if (!path) fail(label + '路径无效');
      const pathKey = path.replace(/\\/g, '/').toLowerCase();
      if (seenPaths.has(pathKey)) fail('LoRA 路径重复：' + path);
      seenPaths.add(pathKey);

      if (typeof raw.weight !== 'number' || !Number.isFinite(raw.weight) || raw.weight < MIN_WEIGHT || raw.weight > MAX_WEIGHT) {
      fail(label + '权重必须是 -10 到 10 之间的数值');
      }

      let triggerText = '';
      if (raw.triggerWord !== undefined) {
        if (typeof raw.triggerWord !== 'string') fail(label + '的 triggerWord 必须是文本');
        triggerText = raw.triggerWord.trim();
      }
      if (triggerText.length > MAX_TRIGGER) fail(label + '的 triggerWord 不能超过 300 字');

      const tokens = uniqueTokens(splitTriggers(triggerText));
      const spacedTrigger = tokens.join(', ');
      const compactTrigger = spacedTrigger.length > MAX_TRIGGER ? tokens.join(',') : spacedTrigger;
      out.push({
        path: path,
        weight: raw.weight,
        triggerWord: compactTrigger
      });
    }
    return out;
  }

  function joinTag(text, tag) {
    if (!text) return tag;
    if (/[,\s]$/.test(text)) return text + ' ' + tag;
    return text + ', ' + tag;
  }

  function appendUniqueTags(text, tags) {
    let out = text;
    let haystack = normalizePhrase(out);
    for (let i = 0; i < tags.length; i++) {
      const tag = typeof tags[i] === 'string' ? tags[i].trim() : '';
      if (!tag) continue;
      const needle = normalizePhrase(tag);
      if (!needle || containsPhrase(haystack, needle)) continue;
      out = joinTag(out, tag);
      haystack = normalizePhrase(out);
    }
    return out;
  }

  function cleanOptionalText(value, max, label) {
    if (value === undefined || value === null) return '';
    if (typeof value !== 'string') fail(label + '必须是文本');
    const text = value.trim();
    if (text.length > max) fail(label + '不能超过 ' + max + ' 字');
    return text;
  }

  // 检查文本里是否已有独立的完整标签（允许 (tag:1.2) 这样的加权写法）。
  function hasExactTag(text, wanted) {
    const parts = String(text).split(',');
    for (let i = 0; i < parts.length; i += 1) {
      let tag = parts[i].trim().toLowerCase().replace(/\s+/g, ' ');
      const wrapped = tag.match(/^\((.*?)(?::\s*-?\d+(?:\.\d+)?)?\)$/);
      if (wrapped) tag = wrapped[1].trim();
      if (tag === wanted) return true;
    }
    return false;
  }

  function compose(item, mode) {
    if (!isRecord(item)) fail('绘制参数必须是对象');
    if (MODES.indexOf(mode) === -1) fail('未知的绘画模式');

    if (typeof item.name !== 'string' || !item.name.trim()) fail('角色名必须是非空文本');

    if (typeof item.prompt !== 'string') fail('prompt 必须是文本');
    const source = item.prompt.trim();
    if (source.length < 1 || source.length > MAX_PROMPT) fail('prompt 长度必须在 1 到 3200 字之间');

    const rawSeed = item.seed;
    if (typeof rawSeed !== 'number' || !Number.isInteger(rawSeed) || rawSeed < 0 || rawSeed > MAX_SEED) {
      fail('seed 必须是 0 到 2147483647 的整数');
    }
    const seed = rawSeed === 0 ? 0 : rawSeed;

    const loras = readLoras(item.loras);
    const negative = cleanOptionalText(item.negative, MAX_NEGATIVE, '负面提示词');
    const body = cleanOptionalText(item.body, MAX_BODY, '体型描述');
    if (item.extras !== undefined && item.extras !== null && !isRecord(item.extras)) {
      fail('附加提示词必须是对象');
    }
    const extra = cleanOptionalText(item.extras ? item.extras[mode] : '', MAX_MODE_EXTRA, '本档附加词');

    const triggerTags = [];
    for (let i = 0; i < loras.length; i++) {
      const tokens = splitTriggers(loras[i].triggerWord);
      for (let j = 0; j < tokens.length; j++) triggerTags.push(tokens[j]);
    }

    // 不注入任何风格词、安全底线词或动作模板：只保留外观原词、
    // 体型/体态、本档 DIY 附加词，最后追加 LoRA 触发词（与官方工作流的拼接顺序一致）。
    let prompt = source;
    if (body) prompt = joinTag(prompt, body);
    if (extra) prompt = joinTag(prompt, extra);
    prompt = appendUniqueTags(prompt, triggerTags);

    // 完好血量（normal）固定全身构图：以完整标签补一次，避免挤占用户字段或重复。
    if (mode === 'normal' && !hasExactTag(prompt, 'full body')) {
      prompt = joinTag(prompt, 'full body');
    }

    if (prompt.length > MAX_FULL_PROMPT) fail('完整 prompt 超过 6000 字');

    return {
      prompt: prompt,
      negative: negative,
      loras: loras,
      seed: seed
    };
  }

  W.Ink = {
    compose: compose
  };
})();
