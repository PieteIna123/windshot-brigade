(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const MODES = Object.freeze(['normal', 'd75', 'damage', 'd25', 'ko']);
  const MAX_LORAS = 5;
  const LORA_SUFFIX = '.safetensors';
  const MAX_PROMPT_LENGTH = 3200;
  const MAX_TRIGGER_LENGTH = 300;
  const MAX_PATH_LENGTH = 240;
  const DEFAULT_WEIGHT = 0.6;
  const MAX_SEED = 2147483647;
  const MAX_NEGATIVE_LENGTH = 2000;
  const MAX_MODE_EXTRA_LENGTH = 600;
  const MAX_BODY_LENGTH = 300;
  const EXTRA_MODES = Object.freeze(['normal', 'd75', 'damage', 'd25', 'ko', 'pixel', 'cutin']);

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  // 与宿主的 cleanName 保持一致：只接受字符串并去除首尾空白。
  function cleanName(value) {
    if (typeof value !== 'string') return '';
    return value.trim();
  }

  function validName(name) {
    return typeof name === 'string' && name.length > 0;
  }

  function modeLabel(mode) {
    if (mode === 'd75') return '轻损';
    if (mode === 'damage') return '战损';
    if (mode === 'd25') return '重损';
    if (mode === 'ko') return '倒地';
    if (mode === 'pixel') return '像素';
    if (mode === 'cutin') return '奥义';
    return '完好';
  }

  function modeLevel(mode) {
    if (mode === 'd75') return 1;
    if (mode === 'damage') return 2;
    if (mode === 'd25') return 3;
    if (mode === 'ko') return 4;
    return 0;
  }

  function hpMode(hp, maxHp) {
    if (typeof hp !== 'number' || typeof maxHp !== 'number') return 'normal';
    if (!Number.isFinite(hp) || !Number.isFinite(maxHp) || maxHp <= 0) return 'normal';
    if (hp <= 0) return 'ko';
    const ratio = hp / maxHp;
    if (ratio > 0.75) return 'normal';
    if (ratio > 0.5) return 'd75';
    if (ratio > 0.25) return 'damage';
    return 'd25';
  }

  function wearLevel(rawLevel) {
    if (typeof rawLevel !== 'number' || !Number.isInteger(rawLevel)) return 0;
    if (rawLevel < 1 || rawLevel > 4) return 0;
    return rawLevel;
  }

  // 合并新 wear 记录与旧 unlocked 名单；旧名单只视为已解到 50%（damage）。
  // 不修改传入的 profile。
  function cleanWear(profile) {
    const out = [];
    if (!isRecord(profile)) return out;
    const indexByName = new Map();
    const rawWear = Array.isArray(profile.wear) ? profile.wear : [];
    for (let i = 0; i < rawWear.length; i++) {
      const item = rawWear[i];
      if (!isRecord(item)) continue;
      const name = cleanName(item.name);
      if (!name) continue;
      const level = wearLevel(item.level);
      if (level === 0) continue;
      if (indexByName.has(name)) {
        const at = indexByName.get(name);
        if (level > out[at].level) out[at] = { name: name, level: level };
      } else {
        indexByName.set(name, out.length);
        out.push({ name: name, level: level });
      }
    }
    const legacy = Array.isArray(profile.unlocked) ? profile.unlocked : [];
    for (let i = 0; i < legacy.length; i++) {
      const name = cleanName(legacy[i]);
      if (!name) continue;
      if (indexByName.has(name)) {
        const at = indexByName.get(name);
        if (out[at].level < 2) out[at] = { name: name, level: 2 };
      } else {
        indexByName.set(name, out.length);
        out.push({ name: name, level: 2 });
      }
    }
    return out;
  }

  function unlocked(profile, name, mode) {
    if (mode === 'normal' || mode === 'pixel') return true;
    const need = modeLevel(mode);
    if (need === 0) return false;
    const key = cleanName(name);
    if (!validName(key)) return false;
    const list = cleanWear(profile);
    for (let i = 0; i < list.length; i++) {
      if (list[i].name === key) return list[i].level >= need;
    }
    return false;
  }

  // 历史最深档位只升不降；只有真正提升时才改写 profile.wear。
  function record(profile, name, mode) {
    if (!isRecord(profile)) return false;
    const key = cleanName(name);
    const target = modeLevel(mode);
    if (!validName(key) || target === 0) return false;
    const list = cleanWear(profile);
    let at = -1;
    for (let i = 0; i < list.length; i++) {
      if (list[i].name === key) {
        at = i;
        break;
      }
    }
    if (at !== -1) {
      if (list[at].level >= target) return false;
      list[at] = { name: key, level: target };
    } else {
      list.push({ name: key, level: target });
    }
    try {
      profile.wear = list;
    } catch (err) {
      return false;
    }
    return true;
  }

  function cleanPrompt(value) {
    if (typeof value !== 'string') return '';
    return value.trim().slice(0, MAX_PROMPT_LENGTH);
  }

  function cleanTriggerWord(value) {
    if (typeof value !== 'string') return '';
    return value.trim().slice(0, MAX_TRIGGER_LENGTH);
  }

  function cleanWeight(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_WEIGHT;
    if (value < -10 || value > 10) return DEFAULT_WEIGHT;
    return value;
  }

  function cleanSeed(value) {
    if (typeof value !== 'number' || !Number.isInteger(value)) return 0;
    if (value < 0 || value > MAX_SEED) return 0;
    return value === 0 ? 0 : value;
  }

  function cleanNegative(value) {
    if (typeof value !== 'string') return '';
    return value.trim().slice(0, MAX_NEGATIVE_LENGTH);
  }

  function cleanBody(value) {
    if (typeof value !== 'string') return '';
    return value.trim().slice(0, MAX_BODY_LENGTH);
  }

  function cleanModeExtras(value) {
    const out = {};
    if (!isRecord(value)) return out;
    for (let i = 0; i < EXTRA_MODES.length; i++) {
      const key = EXTRA_MODES[i];
      if (typeof value[key] === 'string') {
        out[key] = value[key].trim().slice(0, MAX_MODE_EXTRA_LENGTH);
      }
    }
    return out;
  }

  // 只接受相对、无穿越的 .safetensors 路径，允许正反斜杠与中文子目录。
  function cleanLoraPath(value) {
    if (typeof value !== 'string') return '';
    const path = value.trim();
    if (!path || path.length > MAX_PATH_LENGTH) return '';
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

  function cleanLoras(value) {
    const out = [];
    if (!Array.isArray(value)) return out;
    const seen = new Set();
    for (let i = 0; i < value.length && out.length < MAX_LORAS; i++) {
      const item = value[i];
      if (!isRecord(item)) continue;
      const path = cleanLoraPath(item.path);
      if (!path || seen.has(path)) continue;
      seen.add(path);
      out.push({
        path: path,
        weight: cleanWeight(item.weight),
        triggerWord: cleanTriggerWord(item.triggerWord)
      });
    }
    return out;
  }

  // 规范为每个角色最多一条绘图偏好；重复角色名保留首条有效记录。
  function cleanBrush(list) {
    const out = [];
    if (!Array.isArray(list)) return out;
    const seen = new Set();
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!isRecord(item)) continue;
      const name = cleanName(item.name);
      if (!validName(name) || seen.has(name)) continue;
      seen.add(name);
      out.push({
        name: name,
        prompt: cleanPrompt(item.prompt),
        body: cleanBody(item.body),
        loras: cleanLoras(item.loras),
        seed: cleanSeed(item.seed),
        negative: cleanNegative(item.negative),
        extras: cleanModeExtras(item.extras)
      });
    }
    return out;
  }

  function brush(profile, name) {
    if (!isRecord(profile)) return null;
    const key = cleanName(name);
    if (!validName(key)) return null;
    const list = cleanBrush(profile.brush);
    for (let i = 0; i < list.length; i++) {
      if (list[i].name === key) return list[i];
    }
    return null;
  }

  // 已有角色原位替换，新角色追加；写入前统一规范整个列表。
  function putBrush(profile, item) {
    if (!isRecord(profile)) return null;
    const normalized = cleanBrush([item])[0];
    if (!normalized) return null;
    const list = cleanBrush(profile.brush);
    let at = -1;
    for (let i = 0; i < list.length; i++) {
      if (list[i].name === normalized.name) {
        at = i;
        break;
      }
    }
    if (at === -1) list.push(normalized);
    else list[at] = normalized;
    try {
      profile.brush = list;
    } catch (err) {
      return null;
    }
    return normalized;
  }

  W.Wear = {
    modes: MODES,
    label: modeLabel,
    level: modeLevel,
    mode: hpMode,
    unlocked: unlocked,
    record: record,
    cleanWear: cleanWear,
    cleanBrush: cleanBrush,
    brush: brush,
    putBrush: putBrush
  };
})();
