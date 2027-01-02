import { randomBytes, randomUUID } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import * as fsp from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const GAME_ID = 'windshot-brigade';
const GAME_VERSION = '1.2.2';
const UPDATE_REPO = 'PieteIna123/windshot-brigade';
const UPDATE_MANIFEST_URL = 'https://raw.githubusercontent.com/' + UPDATE_REPO + '/main/game.json';
const UPDATE_TIMEOUT_MS = 8000;
const PREVIEW_NODE = '9';
const TOTAL_TIMEOUT_MS = 8 * 60 * 1000;
const POLL_INTERVAL_MS = 1000;
const MAX_BODY_BYTES = 64 * 1024;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const MAX_PROMPT_RESPONSE_BYTES = 64 * 1024;
const MAX_PNG_BYTES = 16 * 1024 * 1024;
const LORAS_TIMEOUT_MS = 15000;
const BINDINGS_TIMEOUT_MS = 15000;
const MAX_LORAS = 5;
const MAX_LORA_PATH = 240;
const LORA_SUFFIX = '.safetensors';
const MAX_TRIGGER_LENGTH = 300;
const MIN_LORA_WEIGHT = -10;
const MAX_LORA_WEIGHT = 10;
const MAX_SEED = 2147483647;
const DEFAULT_ARTIST = '@ebora';
const DEFAULT_QUALITY_PROMPT = 'masterpiece, best quality, score_9, score_8，highres, absurdres, year 2025';
const DEFAULT_NEGATIVE_PROMPT = 'score_1, score_2, score_3, bad anatomy, bad proportions, deformed anatomy, deformed face, deformed eyes, multiple fingers, text, watermark, artist name, censor, mosaic, signature, logo, twitter username, patreon username, username, shadows, highlights, strong lighting, dramatic lighting, rim light, backlighting, high contrast, volumetric lighting';
const LORA_LIST_LIMIT = 3000;
const MAX_BINDINGS_BYTES = 512 * 1024;
const BINDINGS_FILENAME = 'brush-local.json';
const MAX_BINDING_NAME = 200;
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const MODELS = Object.freeze({
  unetTurbo: 'anima_turboV10.safetensors',
  unetBase: 'anima_baseV10.safetensors',
  clip: 'anima_baseV10_txt.safetensors',
  vae: 'qwen_image_vae.safetensors',
  lora: 'dungeon_squad_style_anima_v1.safetensors',
});

const REQUEST_KEYS = ['sessionId', 'kind', 'mode', 'port', 'prompt', 'negativePrompt'];
const PAINT_KEYS = new Set([...REQUEST_KEYS, 'loras', 'seed', 'portraitFit']);
const SESSION_RE = /^[A-Za-z0-9_-]{1,80}$/;
const PROMPT_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const PNG_NAME_RE = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,120}\.png$/i;

function makeError(code, detail) {
  const err = new Error(code);
  err.code = code;
  if (detail !== undefined) err.detail = detail;
  return err;
}

function messageFor(code, detail) {
  switch (code) {
    case 'game_mismatch':
      return '当前游戏不支持图片生成';
    case 'service_unavailable':
      return '图片生成服务暂不可用，请稍后重试';
    case 'unloaded':
      return '服务正在维护，请稍后重试';
    case 'busy':
      return '已有图片正在生成，请稍后重试';
    case 'bad_request':
      return '请求格式或参数无效，请刷新页面后重试';
    case 'bad_session':
      return '会话编号无效，请重新进入游戏';
    case 'bad_kind':
    case 'bad_mode':
      return '生成类型无效，请刷新页面后重试';
    case 'bad_port':
      return '端口须为 1024 至 65535 之间的整数';
    case 'bad_prompt':
      return '提示词须为 1 至 6000 个可打印字符';
    case 'bad_negative':
      return '负面提示词须为 0 至 2000 个可打印字符';
    case 'bad_name':
      return '角色名称无效，请重新选择';
    case 'session_invalid':
      return '会话无效或已失效，请重新进入游戏';
    case 'connect':
      return '无法连接 ComfyUI，请检查 ComfyUI 是否已启动且端口正确';
    case 'step_timeout':
      return 'ComfyUI 响应超时，请检查 ComfyUI 与端口后重试';
    case 'timeout':
      return '生成超时，请稍后重试';
    case 'node_missing':
      return 'ComfyUI 缺少必要节点，请更新后重试';
    case 'missing_model':
      return detail
        ? `缺少模型文件：${detail}，请在 ComfyUI 中安装后重试`
        : '缺少模型文件，请在 ComfyUI 中安装后重试';
    case 'precheck_failed':
      return 'ComfyUI 模型预检失败，请检查服务后重试';
    case 'lora_ambiguous':
      return 'LoRA 文件路径匹配不唯一，请重新选择后重试';
    case 'too_large':
      return 'ComfyUI 返回内容过大，已终止，请重试';
    case 'invalid_response':
      return 'ComfyUI 返回数据异常，请检查服务后重试';
    case 'prompt_rejected':
      return 'ComfyUI 拒绝了生成任务，请检查模型与节点后重试';
    case 'bad_prompt_id':
      return 'ComfyUI 返回的任务编号无效，请重试';
    case 'history_failed':
      return '查询生成进度失败，请检查 ComfyUI 后重试';
    case 'generation_failed':
      return 'ComfyUI 生成失败，请检查模型与节点后重试';
    case 'no_preview':
      return 'ComfyUI 未返回预览图片，请重试';
    case 'invalid_image':
      return 'ComfyUI 返回的图片无效，请重试';
    case 'save_failed':
      return '保存图片失败，请稍后重试';
    case 'binding_invalid':
      return '角色绑定数据格式无效，请联系本地导入器重新生成';
    case 'binding_too_large':
      return '角色绑定数据超过 512KiB，已拒绝读取';
    case 'binding_ambiguous':
      return '角色绑定存在多个同名条目，已拒绝读取';
    case 'read_failed':
      return '读取角色绑定数据失败，请稍后重试';
    case 'host_unavailable':
      return '当前邻舍版本不支持跟随工作流绘图，请更新邻舍或改用内置 Anima Turbo';
    case 'host_workflow_failed':
      return '邻舍工作流生成失败，请确认邻舍 ComfyUI 与工作流设置后重试';
    case 'host_size_mismatch':
      return detail
        ? '邻舍工作流输出的画幅与设置不一致（期望 ' + detail + '）：请改用「等比放大居中」，或检查邻舍工作流模板的「图片的宽 / 图片的长」节点后重试'
        : '邻舍工作流输出的画幅与设置不一致，请改用「等比放大居中」或检查邻舍工作流模板';
    default:
      return '图片生成失败，请稍后重试';
  }
}

function isPlainText(value, min, max) {
  if (typeof value !== 'string' || value.length < min || value.length > max) return false;
  for (const ch of value) {
    const cp = ch.codePointAt(0);
    if (cp <= 0x1f || cp === 0x7f || (cp >= 0x80 && cp <= 0x9f)) return false;
    if (cp >= 0xd800 && cp <= 0xdfff) return false;
  }
  return true;
}

function isPromptText(value, min, max) {
  if (typeof value !== 'string' || value.length < min || value.length > max) return false;
  for (const ch of value) {
    const cp = ch.codePointAt(0);
    if (cp === 0x09 || cp === 0x0a || cp === 0x0d) continue;
    if (cp <= 0x1f || cp === 0x7f || (cp >= 0x80 && cp <= 0x9f)) return false;
    if (cp >= 0xd800 && cp <= 0xdfff) return false;
  }
  return true;
}

function normalizeLoraPath(value) {
  if (!isPlainText(value, 1, MAX_LORA_PATH)) return null;
  if (!value.endsWith(LORA_SUFFIX)) return null;
  if (value.startsWith('/') || value.startsWith('\\')) return null;
  if (/[<>:"|?*]/.test(value)) return null;
  const parts = value.split(/[\\/]/);
  if (parts.length === 0) return null;
  for (const part of parts) {
    if (!part || part === '.' || part === '..' || /[ .]$/.test(part)) return null;
  }
  const base = parts[parts.length - 1];
  if (base.length <= LORA_SUFFIX.length) return null;
  return parts.join('/');
}

function validateLoraItem(item, keepTriggerWord) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
  const keys = Object.keys(item);
  if (keys.length !== 3
    || !Object.hasOwn(item, 'path')
    || !Object.hasOwn(item, 'weight')
    || !Object.hasOwn(item, 'triggerWord')) {
    return null;
  }
  const { path: rawPath, weight, triggerWord } = item;
  const key = normalizeLoraPath(rawPath);
  if (key === null) return null;
  if (typeof weight !== 'number' || !Number.isFinite(weight)
    || weight < MIN_LORA_WEIGHT || weight > MAX_LORA_WEIGHT) {
    return null;
  }
  if (!isPlainText(triggerWord, 0, MAX_TRIGGER_LENGTH)) return null;
  if (keepTriggerWord) return { path: rawPath, key, weight, triggerWord };
  return { path: rawPath, key, weight };
}

function validatePayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, code: 'bad_request' };
  }
  const keys = Object.keys(raw);
  for (const key of keys) {
    if (!PAINT_KEYS.has(key)) return { ok: false, code: 'bad_request' };
  }
  for (const key of REQUEST_KEYS) {
    if (!Object.hasOwn(raw, key)) return { ok: false, code: 'bad_request' };
  }

  const { sessionId, kind, mode, port, prompt, negativePrompt } = raw;
  if (typeof sessionId !== 'string' || !SESSION_RE.test(sessionId)) {
    return { ok: false, code: 'bad_session' };
  }
  if (kind !== 'normal' && kind !== 'damage' && kind !== 'pixel'
    && kind !== 'd75' && kind !== 'd25' && kind !== 'ko' && kind !== 'cutin') {
    return { ok: false, code: 'bad_kind' };
  }
  if (mode !== 'base' && mode !== 'turbo' && mode !== 'host') return { ok: false, code: 'bad_mode' };
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    return { ok: false, code: 'bad_port' };
  }
  if (!isPromptText(prompt, 1, 6000)) return { ok: false, code: 'bad_prompt' };
  if (!isPromptText(negativePrompt, 0, 2000)) return { ok: false, code: 'bad_negative' };

  let portraitFit = 'cover';
  if (Object.hasOwn(raw, 'portraitFit')) {
    if (raw.portraitFit !== 'cover' && raw.portraitFit !== 'tall') return { ok: false, code: 'bad_request' };
    portraitFit = raw.portraitFit;
  }

  let seed = 0;
  if (Object.hasOwn(raw, 'seed')) {
    if (!Number.isInteger(raw.seed) || raw.seed < 0 || raw.seed > MAX_SEED) {
      return { ok: false, code: 'bad_request' };
    }
    seed = raw.seed;
  }

  const loras = [];
  if (Object.hasOwn(raw, 'loras')) {
    if (!Array.isArray(raw.loras) || raw.loras.length > MAX_LORAS) {
      return { ok: false, code: 'bad_request' };
    }
    const seen = new Set();
    for (const item of raw.loras) {
      const checked = validateLoraItem(item, false);
      if (!checked || seen.has(checked.key)) return { ok: false, code: 'bad_request' };
      seen.add(checked.key);
      loras.push(checked);
    }
  }

  return {
    ok: true,
    value: { sessionId, kind, mode, port, prompt, negativePrompt, loras, seed, portraitFit },
  };
}

function validateLorasRequest(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, code: 'bad_request' };
  }
  const keys = Object.keys(raw);
  if (keys.length !== 2 || !Object.hasOwn(raw, 'sessionId') || !Object.hasOwn(raw, 'port')) {
    return { ok: false, code: 'bad_request' };
  }
  const { sessionId, port } = raw;
  if (typeof sessionId !== 'string' || !SESSION_RE.test(sessionId)) {
    return { ok: false, code: 'bad_session' };
  }
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    return { ok: false, code: 'bad_port' };
  }
  return { ok: true, value: { sessionId, port } };
}

function isValidBindingName(value) {
  if (!isPlainText(value, 1, MAX_BINDING_NAME)) return false;
  if (value.trim().length === 0) return false;
  if (value === '.' || value === '..' || value.includes('..')) return false;
  if (value.includes('/') || value.includes('\\')) return false;
  if (value === '__proto__' || value === 'constructor' || value === 'prototype') return false;
  return true;
}

function validateBindingsRequest(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, code: 'bad_request' };
  }
  const keys = Object.keys(raw);
  if (keys.length !== 2 || !Object.hasOwn(raw, 'sessionId') || !Object.hasOwn(raw, 'name')) {
    return { ok: false, code: 'bad_request' };
  }
  const { sessionId, name } = raw;
  if (typeof sessionId !== 'string' || !SESSION_RE.test(sessionId)) {
    return { ok: false, code: 'bad_session' };
  }
  if (!isValidBindingName(name)) return { ok: false, code: 'bad_name' };
  return { ok: true, value: { sessionId, name } };
}

function parseJsonBuffer(buffer) {
  if (buffer.length > MAX_BODY_BYTES) throw makeError('bad_request');
  try {
    return JSON.parse(buffer.toString('utf8'));
  } catch {
    throw makeError('bad_request');
  }
}

async function readJsonBody(req) {
  if (req && req.body !== undefined) {
    const body = req.body;
    if (Buffer.isBuffer(body)) return parseJsonBuffer(body);
    if (typeof body === 'string') return parseJsonBuffer(Buffer.from(body, 'utf8'));
    if (body && typeof body === 'object') return body;
    throw makeError('bad_request');
  }
  if (!req || typeof req[Symbol.asyncIterator] !== 'function') throw makeError('bad_request');

  const chunks = [];
  let total = 0;
  try {
    for await (const chunk of req) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > MAX_BODY_BYTES) throw makeError('bad_request');
      chunks.push(buf);
    }
  } catch (err) {
    if (err && err.code === 'bad_request') throw err;
    throw makeError('bad_request');
  }
  return parseJsonBuffer(Buffer.concat(chunks, total));
}

function sendJson(res, payload) {
  if (!res || res.destroyed || res.writableEnded) return;
  try {
    if (!res.headersSent) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
    }
    res.end(JSON.stringify(payload));
  } catch {
    // The client is gone or the response is already closed.
  }
}

function sessionValid(db, sessionId, signal) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      resolve(value);
    };
    const onAbort = () => finish(false);
    if (signal.aborted) {
      resolve(false);
      return;
    }
    signal.addEventListener('abort', onAbort, { once: true });
    Promise.resolve()
      .then(() => db.load(sessionId))
      .then((value) => finish(!!value), () => finish(false));
  });
}

function abortJob(job, reason) {
  if (!job.signal.aborted) {
    job.reason = reason;
    job.controller.abort(reason);
  }
}

function throwIfAborted(job) {
  if (job.signal.aborted) throw makeError(job.reason || 'aborted');
}

async function readBodyLimited(res, maxBytes) {
  const lengthHeader = res.headers.get('content-length');
  if (lengthHeader !== null) {
    const declared = Number(lengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      try {
        if (res.body) await res.body.cancel();
      } catch {
        // Ignore cancellation errors.
      }
      throw makeError('too_large');
    }
  }
  if (!res.body) return Buffer.alloc(0);

  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      total += chunk.length;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Ignore cancellation errors.
        }
        throw makeError('too_large');
      }
      chunks.push(chunk);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // The reader may already be released after an abort.
    }
  }
  return Buffer.concat(chunks, total);
}

async function fetchLimited(job, pathname, options) {
  const {
    method = 'GET',
    headers,
    body,
    timeoutMs,
    maxBytes,
  } = options;

  if (job.signal.aborted) throw makeError(job.reason || 'aborted');

  const controller = new AbortController();
  let stepTimedOut = false;
  const onParentAbort = () => controller.abort(job.reason || 'aborted');
  job.signal.addEventListener('abort', onParentAbort, { once: true });
  const timer = setTimeout(() => {
    stepTimedOut = true;
    controller.abort('step_timeout');
  }, timeoutMs);

  try {
    const response = await fetch(job.base + pathname, {
      method,
      headers,
      body,
      redirect: 'error',
      signal: controller.signal,
    });
    const buffer = await readBodyLimited(response, maxBytes);
    if (job.signal.aborted) throw makeError(job.reason || 'aborted');
    return { status: response.status, buffer };
  } catch (err) {
    if (err && err.code === 'too_large') throw err;
    if (job.signal.aborted) throw makeError(job.reason || 'aborted');
    if (stepTimedOut) throw makeError('step_timeout');
    throw makeError('connect');
  } finally {
    clearTimeout(timer);
    job.signal.removeEventListener('abort', onParentAbort);
  }
}

function parseJsonResponse(buffer) {
  try {
    return JSON.parse(buffer.toString('utf8'));
  } catch {
    throw makeError('invalid_response');
  }
}

function isSafeSubfolderModel(value, filename) {
  if (typeof value !== 'string' || value.length > 512) return false;
  let prefix;
  if (value.endsWith('/' + filename)) {
    prefix = value.slice(0, -(filename.length + 1));
  } else if (value.endsWith('\\' + filename)) {
    prefix = value.slice(0, -(filename.length + 1));
  } else {
    return false;
  }
  if (!prefix || prefix.startsWith('/') || prefix.startsWith('\\')) return false;
  if (prefix.includes(':')) return false;
  if (/[\u0000-\u001f\u007f]/.test(prefix)) return false;
  return prefix.split(/[\\/]/).every((part) => part !== '' && part !== '.' && part !== '..');
}

function modelChoices(info, field) {
  const input = info && info.input;
  for (const groupName of ['required', 'optional']) {
    const group = input && input[groupName];
    if (group && typeof group === 'object' && Object.hasOwn(group, field)) {
      const spec = group[field];
      if (!Array.isArray(spec) || !Array.isArray(spec[0])) return null;
      return spec[0];
    }
  }
  return null;
}

function chooseModel(info, field, filename) {
  const choices = modelChoices(info, field);
  if (!choices) throw makeError('precheck_failed');
  if (choices.includes(filename)) return filename;
  for (const choice of choices) {
    if (isSafeSubfolderModel(choice, filename)) return choice;
  }
  throw makeError('missing_model', filename);
}

function safeLoraChoices(info) {
  const choices = modelChoices(info, 'lora_name');
  if (!choices) return null;
  const safe = [];
  for (const choice of choices) {
    if (typeof choice !== 'string') continue;
    const key = normalizeLoraPath(choice);
    if (key === null) continue;
    safe.push({ path: choice, key });
  }
  return safe;
}

function chooseLoraExact(choices, requested) {
  let found = null;
  let count = 0;
  for (const choice of choices) {
    if (choice.key === requested.key) {
      count += 1;
      if (count === 1) {
        found = choice.path;
      } else {
        break;
      }
    }
  }
  if (count === 1) return found;
  if (count > 1) throw makeError('lora_ambiguous');
  throw makeError('missing_model', requested.path);
}

function listSafeLoraFiles(info) {
  const choices = modelChoices(info, 'lora_name');
  if (!choices) throw makeError('precheck_failed');
  const files = [];
  const seen = new Set();
  for (const choice of choices) {
    if (typeof choice !== 'string' || seen.has(choice)) continue;
    if (normalizeLoraPath(choice) === null) continue;
    seen.add(choice);
    files.push(choice);
    if (files.length >= LORA_LIST_LIMIT) break;
  }
  return files;
}

async function getNodeInfo(job, nodeClass) {
  const response = await fetchLimited(job, `/object_info/${encodeURIComponent(nodeClass)}`, {
    timeoutMs: 12000,
    maxBytes: MAX_JSON_BYTES,
  });
  if (response.status === 404) throw makeError('node_missing');
  if (response.status !== 200) throw makeError('precheck_failed');

  const data = parseJsonResponse(response.buffer);
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Object.hasOwn(data, nodeClass)) {
    throw makeError('node_missing');
  }
  const info = data[nodeClass];
  if (!info || typeof info !== 'object' || Array.isArray(info)) throw makeError('node_missing');
  return info;
}

function compareVersions(a, b) {
  const pa = String(a || '').split('.').map(function (part) { const n = parseInt(part, 10); return Number.isFinite(n) ? n : 0; });
  const pb = String(b || '').split('.').map(function (part) { const n = parseInt(part, 10); return Number.isFinite(n) ? n : 0; });
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

async function handleUpdateCheck(_req, res) {
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, UPDATE_TIMEOUT_MS);
  try {
    const response = await fetch(UPDATE_MANIFEST_URL + '?t=' + Date.now(), {
      method: 'GET',
      headers: { 'Accept': 'application/json', 'User-Agent': 'windshot-brigade/' + GAME_VERSION },
      signal: controller.signal
    });
    if (!response.ok) {
      res.json({ ok: false, current: GAME_VERSION, latest: '', hasUpdate: false, repo: UPDATE_REPO, error: '仓库清单读取失败（HTTP ' + response.status + '）' });
      return;
    }
    const data = await response.json();
    const latest = data && typeof data.version === 'string' ? data.version.trim() : '';
    if (!latest) {
      res.json({ ok: false, current: GAME_VERSION, latest: '', hasUpdate: false, repo: UPDATE_REPO, error: '仓库清单缺少版本号' });
      return;
    }
    const hasUpdate = compareVersions(latest, GAME_VERSION) > 0;
    res.json({
      ok: true,
      current: GAME_VERSION,
      latest: latest,
      hasUpdate: hasUpdate,
      repo: UPDATE_REPO,
      repoUrl: 'https://github.com/' + UPDATE_REPO,
      note: hasUpdate
        ? '有新版本 ' + latest + ' 可更新。更新只替换游戏文件，角色档案、存档与随档图片不会丢失。'
        : '当前已是最新版本 ' + GAME_VERSION + '。'
    });
  } catch (error) {
    res.json({ ok: false, current: GAME_VERSION, latest: '', hasUpdate: false, repo: UPDATE_REPO, error: '无法连接 GitHub，请检查网络或邻舍代理设置后重试' });
  } finally {
    clearTimeout(timer);
  }
}

async function precheckModels(job, input) {
  const { kind, mode, loras } = input;
  const unetFile = mode === 'turbo' ? MODELS.unetTurbo : MODELS.unetBase;

  const unetInfo = await getNodeInfo(job, 'UNETLoader');
  const unet = chooseModel(unetInfo, 'unet_name', unetFile);

  const clipInfo = await getNodeInfo(job, 'CLIPLoader');
  const clip = chooseModel(clipInfo, 'clip_name', MODELS.clip);

  const vaeInfo = await getNodeInfo(job, 'VAELoader');
  const vae = chooseModel(vaeInfo, 'vae_name', MODELS.vae);

  let lora = null;
  const charLoras = [];
  if (kind === 'pixel' || loras.length > 0) {
    const loraInfo = await getNodeInfo(job, 'LoraLoaderModelOnly');
    if (kind === 'pixel') {
      lora = chooseModel(loraInfo, 'lora_name', MODELS.lora);
    }
    if (loras.length > 0) {
      const choices = safeLoraChoices(loraInfo);
      if (!choices) throw makeError('precheck_failed');
      const pixelKey = lora === null ? null : normalizeLoraPath(lora);
      for (const item of loras) {
        if (kind === 'pixel' && pixelKey !== null && item.key === pixelKey) {
          // 像素 LoRA 已由节点 10 固定注入（强度 1.0）；用户又勾了同一路径时不重复挂载，仅回执一次以匹配前端请求。
          charLoras.push({ path: item.path, weight: item.weight, skip: true });
          continue;
        }
        const chosen = chooseLoraExact(choices, item);
        charLoras.push({ path: chosen, weight: item.weight });
      }
    }
  }
  return { unet, clip, vae, lora, charLoras };
}

function randomSeed() {
  for (;;) {
    const value = randomBytes(4).readUInt32BE(0);
    if (value < MAX_SEED) return value + 1;
  }
}

function isStandingKind(kind) {
  return kind === 'normal' || kind === 'd75' || kind === 'damage' || kind === 'd25';
}

// 生成画幅：站姿四档在「细长画幅」下按右栏 209:506 的比例出 768×1856；其余档位不变。
function paintSize(kind, portraitFit) {
  if (kind === 'ko') return { width: 1152, height: 768 };
  if (kind === 'pixel') return { width: 768, height: 768 };
  if (isStandingKind(kind) && portraitFit === 'tall') return { width: 768, height: 1856 };
  return { width: 768, height: 1152 };
}

function buildGraph(input, refs, seed) {
  const isPixel = input.kind === 'pixel';
  const isTurbo = input.mode === 'turbo';
  const hasQuality = /(^|,)\s*(masterpiece|best quality)\b/i.test(input.prompt);
  const positiveText = DEFAULT_ARTIST + ', ' + (hasQuality ? input.prompt : DEFAULT_QUALITY_PROMPT + ', ' + input.prompt);
  const negativeText = input.negativePrompt.trim() ? input.negativePrompt : DEFAULT_NEGATIVE_PROMPT;

  const graph = {
    '1': {
      class_type: 'UNETLoader',
      inputs: { unet_name: refs.unet, weight_dtype: 'default' },
    },
    '2': {
      class_type: 'CLIPLoader',
      inputs: { clip_name: refs.clip, type: 'qwen_image', device: 'default' },
    },
    '3': {
      class_type: 'VAELoader',
      inputs: { vae_name: refs.vae },
    },
    '4': {
      class_type: 'CLIPTextEncode',
      inputs: { text: positiveText, clip: ['2', 0] },
    },
    '5': {
      class_type: 'CLIPTextEncode',
      inputs: { text: negativeText, clip: ['2', 0] },
    },
    '6': {
      class_type: 'EmptyLatentImage',
      inputs: {
        width: paintSize(input.kind, input.portraitFit).width,
        height: paintSize(input.kind, input.portraitFit).height,
        batch_size: 1,
      },
    },
    '7': {
      class_type: 'KSampler',
      inputs: {
        model: ['1', 0],
        positive: ['4', 0],
        negative: ['5', 0],
        latent_image: ['6', 0],
        seed,
        steps: isTurbo ? 12 : 31,
        cfg: isTurbo ? 1 : 5,
        sampler_name: 'er_sde',
        scheduler: 'beta',
        denoise: 1,
      },
    },
    '8': {
      class_type: 'VAEDecode',
      inputs: { samples: ['7', 0], vae: ['3', 0] },
    },
    '9': {
      class_type: 'PreviewImage',
      inputs: { images: ['8', 0] },
    },
  };

  if (isPixel) {
    graph['10'] = {
      class_type: 'LoraLoaderModelOnly',
      inputs: {
        model: ['1', 0],
        lora_name: refs.lora,
        strength_model: 1.0,
      },
    };
  }

  let model = ['1', 0];
  for (let i = 0; i < refs.charLoras.length; i += 1) {
    const nodeId = String(11 + i);
    const lora = refs.charLoras[i];
    if (lora && lora.skip === true) continue;
    graph[nodeId] = {
      class_type: 'LoraLoaderModelOnly',
      inputs: {
        model,
        lora_name: lora.path,
        strength_model: lora.weight,
      },
    };
    model = [nodeId, 0];
  }
  if (isPixel) {
    graph['10'].inputs.model = model;
    model = ['10', 0];
  }
  graph['7'].inputs.model = model;
  return graph;
}

function loadedLorasFromGraph(graph) {
  const out = [];
  if (!graph || typeof graph !== 'object') return out;
  for (const node of Object.values(graph)) {
    if (!node || typeof node !== 'object' || !node.inputs || typeof node.inputs !== 'object') continue;
    if (node.class_type !== 'LoraLoaderModelOnly' && node.class_type !== 'LoraLoader') continue;
    const name = typeof node.inputs.lora_name === 'string' ? node.inputs.lora_name.trim() : '';
    if (!name) continue;
    const raw = node.inputs.strength_model !== undefined ? node.inputs.strength_model : node.inputs.strength;
    const weight = Number(raw);
    out.push({ path: name, weight: Number.isFinite(weight) ? weight : 0 });
  }
  return out;
}

async function queuePrompt(job, graph) {
  const body = JSON.stringify({ prompt: graph, client_id: randomUUID() });
  const response = await fetchLimited(job, '/prompt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    timeoutMs: 20000,
    maxBytes: MAX_PROMPT_RESPONSE_BYTES,
  });
  if (response.status !== 200) throw makeError('prompt_rejected');

  const data = parseJsonResponse(response.buffer);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw makeError('invalid_response');
  }
  if (data.node_errors && typeof data.node_errors === 'object' && Object.keys(data.node_errors).length > 0) {
    throw makeError('prompt_rejected');
  }
  if (typeof data.prompt_id !== 'string' || !PROMPT_ID_RE.test(data.prompt_id)) {
    throw makeError(data.error ? 'prompt_rejected' : 'bad_prompt_id');
  }
  return data.prompt_id;
}

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(makeError('aborted'));
      return;
    }
    let timer;
    const onAbort = () => {
      clearTimeout(timer);
      reject(makeError('aborted'));
    };
    timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function isSafePngName(name) {
  return PNG_NAME_RE.test(name) && !name.includes('..');
}

function previewFilename(images) {
  for (const image of images) {
    if (!image || typeof image !== 'object') continue;
    if (image.type !== 'temp') continue;
    const name = image.filename;
    if (typeof name !== 'string' || !/\.png$/i.test(name)) continue;
    const subfolder = image.subfolder == null ? '' : image.subfolder;
    if (subfolder !== '') throw makeError('invalid_image');
    if (!isSafePngName(name)) throw makeError('invalid_image');
    return name;
  }
  return null;
}

async function waitForPreview(job, promptId) {
  for (;;) {
    throwIfAborted(job);
    const response = await fetchLimited(job, `/history/${encodeURIComponent(promptId)}`, {
      timeoutMs: 15000,
      maxBytes: MAX_JSON_BYTES,
    });
    if (response.status !== 200) throw makeError('history_failed');

    const history = parseJsonResponse(response.buffer);
    if (!history || typeof history !== 'object' || Array.isArray(history)) {
      throw makeError('invalid_response');
    }

    if (Object.hasOwn(history, promptId)) {
      const entry = history[promptId];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        throw makeError('invalid_response');
      }
      const status = entry.status && typeof entry.status === 'object' ? entry.status : null;
      if (status && status.status_str === 'error') throw makeError('generation_failed');

      const outputs = entry.outputs && typeof entry.outputs === 'object' ? entry.outputs : null;
      const preview = outputs && Object.hasOwn(outputs, PREVIEW_NODE) ? outputs[PREVIEW_NODE] : null;
      const images = preview && Array.isArray(preview.images) ? preview.images : null;
      if (images) {
        const filename = previewFilename(images);
        if (filename) return filename;
      }
      if (!status || status.completed !== false) throw makeError('no_preview');
    }

    await delay(POLL_INTERVAL_MS, job.signal);
  }
}

async function fetchPng(job, filename) {
  const query = `/view?filename=${encodeURIComponent(filename)}&subfolder=&type=temp`;
  const response = await fetchLimited(job, query, {
    timeoutMs: 30000,
    maxBytes: MAX_PNG_BYTES,
  });
  if (response.status !== 200) throw makeError('invalid_image');
  return response.buffer;
}

function validatePng(buffer, width, height) {
  if (buffer.length < 33 || buffer.length > MAX_PNG_BYTES) return false;
  if (!buffer.subarray(0, 8).equals(PNG_SIG)) return false;
  if (buffer.readUInt32BE(8) !== 13) return false;
  if (buffer[12] !== 0x49 || buffer[13] !== 0x48 || buffer[14] !== 0x44 || buffer[15] !== 0x52) {
    return false;
  }
  return buffer.readUInt32BE(16) === width && buffer.readUInt32BE(20) === height;
}

async function savePng(baseDir, sessionId, png) {
  const base = path.resolve(baseDir);
  await fsp.mkdir(base, { recursive: true, mode: 0o700 });
  const baseReal = await fsp.realpath(base);
  const baseStat = await fsp.stat(baseReal);
  if (!baseStat.isDirectory()) throw makeError('save_failed');

  const sessionDir = path.join(baseReal, sessionId);
  try {
    await fsp.mkdir(sessionDir, { mode: 0o700 });
  } catch (err) {
    if (!err || err.code !== 'EEXIST') throw err;
  }

  const sessionStat = await fsp.lstat(sessionDir);
  if (!sessionStat.isDirectory() || sessionStat.isSymbolicLink()) {
    throw makeError('save_failed');
  }
  const sessionReal = await fsp.realpath(sessionDir);
  if (path.dirname(sessionReal) !== baseReal || path.basename(sessionReal) !== sessionId) {
    throw makeError('save_failed');
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const file = `${randomUUID()}.png`;
    const outputPath = path.join(sessionReal, file);
    let handle = null;
    let created = false;
    try {
      handle = await fsp.open(outputPath, 'wx', 0o600);
      created = true;
      await handle.writeFile(png);
      await handle.close();
      handle = null;
      return { file, outputPath };
    } catch (err) {
      if (handle) {
        try {
          await handle.close();
        } catch {
          // Ignore close errors while cleaning up.
        }
      }
      if (created) {
        try {
          await fsp.unlink(outputPath);
        } catch {
          // Ignore unlink errors while cleaning up.
        }
      }
      if (!created && err && err.code === 'EEXIST') continue;
      throw err;
    }
  }
  throw makeError('save_failed');
}

async function readBindingsRaw(baseDir, signal) {
  const base = path.resolve(baseDir);
  const filePath = path.join(base, BINDINGS_FILENAME);
  if (path.dirname(filePath) !== base || path.basename(filePath) !== BINDINGS_FILENAME) {
    throw makeError('binding_invalid');
  }
  if (signal && signal.aborted) throw makeError(signal.reason || 'aborted');

  let lst;
  try {
    lst = await fsp.lstat(filePath);
  } catch (err) {
    if (signal && signal.aborted) throw makeError(signal.reason || 'aborted');
    if (err && err.code === 'ENOENT') return null;
    throw makeError('read_failed');
  }
  if (signal && signal.aborted) throw makeError(signal.reason || 'aborted');
  if (lst.isSymbolicLink() || !lst.isFile() || lst.nlink > 1) {
    throw makeError('binding_invalid');
  }
  if (!Number.isFinite(lst.size) || lst.size > MAX_BINDINGS_BYTES) {
    throw makeError('binding_too_large');
  }

  let handle = null;
  try {
    const flags = process.platform === 'win32'
      ? 'r'
      : (fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW || 0));
    handle = await fsp.open(filePath, flags);
    const st = await handle.stat();
    if (!st.isFile() || st.nlink > 1) throw makeError('binding_invalid');
    if (lst.ino !== 0 && st.ino !== 0 && (lst.dev !== st.dev || lst.ino !== st.ino)) {
      throw makeError('binding_invalid');
    }
    if (!Number.isFinite(st.size) || st.size > MAX_BINDINGS_BYTES) {
      throw makeError('binding_too_large');
    }

    const chunks = [];
    let total = 0;
    const scratch = Buffer.allocUnsafe(64 * 1024);
    for (;;) {
      if (signal && signal.aborted) throw makeError(signal.reason || 'aborted');
      const { bytesRead } = await handle.read(scratch, 0, scratch.length, total);
      if (bytesRead === 0) break;
      total += bytesRead;
      if (total > MAX_BINDINGS_BYTES) throw makeError('binding_too_large');
      chunks.push(Buffer.from(scratch.subarray(0, bytesRead)));
    }
    return Buffer.concat(chunks, total);
  } catch (err) {
    if (err && (err.code === 'binding_invalid'
      || err.code === 'binding_too_large'
      || err.code === 'unload'
      || err.code === 'timeout'
      || err.code === 'client'
      || err.code === 'aborted')) {
      throw err;
    }
    throw makeError('read_failed');
  } finally {
    if (handle) {
      try {
        await handle.close();
      } catch {
        // Ignore close errors while releasing the bindings file.
      }
    }
  }
}

function parseBindingsDocument(buffer) {
  let text;
  try {
    text = buffer.toString('utf8');
  } catch {
    throw makeError('binding_invalid');
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    throw makeError('binding_invalid');
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    throw makeError('binding_invalid');
  }
  const rootKeys = Object.keys(doc);
  if (rootKeys.length !== 2
    || !Object.hasOwn(doc, 'version')
    || !Object.hasOwn(doc, 'entries')
    || doc.version !== 1
    || !Array.isArray(doc.entries)) {
    throw makeError('binding_invalid');
  }

  const entries = [];
  for (const rawEntry of doc.entries) {
    if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
      throw makeError('binding_invalid');
    }
    const entryKeys = Object.keys(rawEntry);
    if (entryKeys.length !== 2
      || !Object.hasOwn(rawEntry, 'name')
      || !Object.hasOwn(rawEntry, 'loras')
      || !isValidBindingName(rawEntry.name)
      || !Array.isArray(rawEntry.loras)
      || rawEntry.loras.length > MAX_LORAS) {
      throw makeError('binding_invalid');
    }

    const loras = [];
    const seen = new Set();
    for (const rawLora of rawEntry.loras) {
      const lora = validateLoraItem(rawLora, true);
      if (!lora || seen.has(lora.key)) throw makeError('binding_invalid');
      seen.add(lora.key);
      loras.push({ path: lora.path, weight: lora.weight, triggerWord: lora.triggerWord });
    }
    entries.push({ name: rawEntry.name, loras });
  }
  return entries;
}

export default function register({ router, db, gameId, gameDataDir } = {}) {
  let busy = false;
  let unloaded = false;
  const activeJobs = new Set();
  let hostImageSkill = null;

  // 跟随邻舍模式：交给邻舍自己的绘图管线（用户配置的工作流、全局 LoRA、画师串与负词等）。
  async function importHostImageSkill() {
    if (hostImageSkill) return hostImageSkill;
    const modulePath = path.resolve(gameDataDir, '..', '..', '..', 'src', 'services', 'imageSkill.js');
    let mod;
    try {
      mod = await import(pathToFileURL(modulePath).href);
    } catch {
      throw makeError('host_unavailable');
    }
    if (!mod || typeof mod.generateImageRaw !== 'function') throw makeError('host_unavailable');
    hostImageSkill = mod;
    return mod;
  }

  let hostImageHealth = null;

  // 读取邻舍 ComfyUI 的显存容量，用于立绘画幅设置的推荐提示。
  async function importHostImageServiceHealth() {
    if (hostImageHealth) return hostImageHealth;
    const modulePath = path.resolve(gameDataDir, '..', '..', '..', 'src', 'services', 'imageServiceHealth.js');
    let mod;
    try {
      mod = await import(pathToFileURL(modulePath).href);
    } catch {
      throw makeError('host_unavailable');
    }
    if (!mod || typeof mod.checkImageProviderConnection !== 'function') throw makeError('host_unavailable');
    hostImageHealth = mod;
    return mod;
  }

  async function handleGpuInfo(req, res) {
    try {
      const health = await importHostImageServiceHealth();
      const info = await health.checkImageProviderConnection({ provider: 'comfyui' });
      if (!info || info.connected !== true) {
        res.json({ ok: false, error: '未连接邻舍 ComfyUI，无法读取显存' });
        return;
      }
      const total = Number(info.vram_total);
      res.json({
        ok: true,
        vramTotal: Number.isFinite(total) && total > 0 ? total : 0,
        device: typeof info.device === 'string' ? info.device : '',
      });
    } catch {
      res.json({ ok: false, error: '读取显存信息失败，请稍后重试' });
    }
  }

  // 像素小人固定先挂像素 LoRA（强度 1.0），与用户勾选的同名 LoRA 去重（沿用像素 LoRA 的 1.0）。
  function hostWorkflowLoras(input) {
    const out = [];
    const seen = new Set();
    if (input.kind === 'pixel') {
      seen.add(MODELS.lora.toLowerCase());
      out.push({ path: MODELS.lora, weight: 1, triggerWord: '' });
    }
    for (const item of input.loras) {
      const key = item.path.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ path: item.path, weight: item.weight, triggerWord: '' });
    }
    return out;
  }

  // 把本次 seed 写进邻舍 GUI 工作流的 KSampler，并关掉 randomize 控制（重试也不会被重掷）。
  // GUI 工作流按宿主 guiToApi 的 inputs 顺序定位采样控件（apiToGui 生成的紧凑格式同样适用）。
  function guiSamplerSeedSlot(wf, node) {
    const type = node && node.type;
    const want = type === 'KSampler' ? 'seed' : (type === 'KSamplerAdvanced' ? 'noise_seed' : '');
    if (!want) return { index: -1, linked: false };
    const inputs = Array.isArray(node.inputs) ? node.inputs : [];
    const linkedSlots = new Set();
    for (const link of Array.isArray(wf.links) ? wf.links : []) {
      if (Array.isArray(link) && String(link[3]) === String(node.id)) linkedSlots.add(Number(link[4]));
    }
    let wvIdx = 0;
    let sawWidget = false;
    for (let i = 0; i < inputs.length; i += 1) {
      const inp = inputs[i];
      if (!inp || typeof inp !== 'object') continue;
      const hasLink = linkedSlots.has(i);
      const hasWidget = !!inp.widget;
      if (hasWidget) sawWidget = true;
      if (hasLink) {
        if (hasWidget) {
          wvIdx += 1;
          if (type === 'KSampler' && inp.name === 'seed') wvIdx += 1;
        }
        if (inp.name === want) return { index: -1, linked: true };
        continue;
      }
      if (!hasWidget) continue;
      if (inp.name === want) return { index: wvIdx, linked: false };
      wvIdx += (type === 'KSampler' && inp.name === 'seed') ? 2 : 1;
    }
    if (!sawWidget && Array.isArray(node.widgets_values)) {
      if (type === 'KSampler' && node.widgets_values.length > 1) return { index: 0, linked: false };
      if (type === 'KSamplerAdvanced' && node.widgets_values.length > 2) return { index: 1, linked: false };
    }
    return { index: -1, linked: false };
  }

  function applyHostWorkflowSeed(wf, seed) {
    if (!wf || typeof wf !== 'object') return 0;
    let fixed = 0;
    if (Array.isArray(wf.nodes)) {
      for (const node of wf.nodes) {
        if (!node || typeof node !== 'object') continue;
        if (node.type !== 'KSampler' && node.type !== 'KSamplerAdvanced') continue;
        const widgets = node.widgets_values;
        if (!Array.isArray(widgets)) continue;
        const slot = guiSamplerSeedSlot(wf, node);
        if (slot.linked || slot.index < 0 || slot.index >= widgets.length) continue;
        widgets[slot.index] = seed;
        const control = widgets[slot.index + 1];
        if (typeof control === 'string' && (control === 'randomize' || control === 'increment' || control === 'decrement' || control === 'fixed')) {
          widgets[slot.index + 1] = 'fixed';
        }
        fixed += 1;
      }
      return fixed;
    }
    // API 格式：写具名输入；若该输入是连线（数组）则无法固定。
    for (const node of Object.values(wf)) {
      if (!node || typeof node !== 'object' || !node.inputs || typeof node.inputs !== 'object') continue;
      const type = node.class_type;
      const key = type === 'KSampler' ? 'seed' : (type === 'KSamplerAdvanced' ? 'noise_seed' : '');
      if (!key || !Object.prototype.hasOwnProperty.call(node.inputs, key)) continue;
      if (Array.isArray(node.inputs[key])) continue;
      node.inputs[key] = seed;
      fixed += 1;
    }
    return fixed;
  }

  function parsePngTextChunks(buffer) {
    const out = Object.create(null);
    if (!Buffer.isBuffer(buffer) || buffer.length < 33) return out;
    if (!buffer.subarray(0, 8).equals(PNG_SIG)) return out;
    let offset = 8;
    while (offset + 12 <= buffer.length) {
      const length = buffer.readUInt32BE(offset);
      const type = buffer.toString('ascii', offset + 4, offset + 8);
      const dataStart = offset + 8;
      const dataEnd = dataStart + length;
      if (dataEnd + 4 > buffer.length) break;
      if (type === 'tEXt') {
        const chunk = buffer.subarray(dataStart, dataEnd);
        const sep = chunk.indexOf(0);
        if (sep > 0 && chunk.toString('latin1', 0, sep) === 'prompt') {
          out.prompt = chunk.toString('utf8', sep + 1);
        }
      }
      if (type === 'IEND') break;
      offset = dataEnd + 4;
    }
    return out;
  }

  const HOST_LORA_TAG_RE = /<lora:([^:<>\r\n]+):(-?\d+(?:\.\d+)?)(?::\d+(?:\.\d+)?)?>/g;

  // 从 ComfyUI API prompt 读取真正生效的 sampler seed 与 LoRA（含邻舍全局 LoRA）。
  function hostReceiptFromPrompt(graph) {
    const receipt = { seed: 0, seedText: '', loaded: [] };
    if (!graph || typeof graph !== 'object') return receipt;
    for (const node of Object.values(graph)) {
      if (!node || typeof node !== 'object' || !node.inputs || typeof node.inputs !== 'object') continue;
      const inputs = node.inputs;
      if (node.class_type === 'KSampler' || node.class_type === 'KSamplerAdvanced') {
        if (receipt.seedText) continue;
        const raw = node.class_type === 'KSampler' ? inputs.seed : inputs.noise_seed;
        if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0 && Number.isFinite(raw)) {
          if (Number.isSafeInteger(raw)) receipt.seed = raw;
          receipt.seedText = String(raw);
        } else if (typeof raw === 'string' && /^\d{1,24}$/.test(raw.trim()) && Number(raw.trim()) > 0) {
          receipt.seedText = raw.trim();
          const value = Number(receipt.seedText);
          if (Number.isSafeInteger(value)) receipt.seed = value;
        }
      } else if (node.class_type === 'LoraLoaderModelOnly' || node.class_type === 'LoraLoader') {
        const name = typeof inputs.lora_name === 'string' ? inputs.lora_name.trim() : '';
        if (!name) continue;
        const weight = Number(inputs.strength_model !== undefined ? inputs.strength_model : inputs.strength);
        receipt.loaded.push({ path: name, weight: Number.isFinite(weight) ? weight : 0 });
      } else if (node.class_type === 'AnimaLoRARemapTagLoader') {
        const text = typeof inputs.text === 'string' ? inputs.text : '';
        let match;
        HOST_LORA_TAG_RE.lastIndex = 0;
        while ((match = HOST_LORA_TAG_RE.exec(text)) !== null) {
          const name = String(match[1] || '').trim();
          const weight = Number(match[2]);
          if (!name) continue;
          receipt.loaded.push({ path: name, weight: Number.isFinite(weight) ? weight : 0 });
        }
      }
    }
    return receipt;
  }

  function pngDimensions(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length < 24) return null;
    if (!buffer.subarray(0, 8).equals(PNG_SIG)) return null;
    if (buffer.toString('ascii', 12, 16) !== 'IHDR') return null;
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    if (!(width > 0) || !(height > 0)) return null;
    return { width: width, height: height };
  }

  async function readHostWorkflowReceipt(url) {
    try {
      const file = typeof url === 'string' ? path.basename(url) : '';
      if (!/^[A-Za-z0-9_-]+\.png$/.test(file)) return null;
      const full = path.join(path.resolve(gameDataDir, '..', '..', 'images', 'game'), file);
      const stat = await fsp.stat(full);
      if (!stat.isFile() || stat.size > MAX_PNG_BYTES) return null;
      const buffer = await fsp.readFile(full);
      const chunks = parsePngTextChunks(buffer);
      if (!chunks.prompt) return null;
      const receipt = hostReceiptFromPrompt(JSON.parse(chunks.prompt));
      receipt.size = pngDimensions(buffer);
      return receipt;
    } catch {
      return null;
    }
  }

  async function runHostWorkflow(input, job) {
    const skill = await importHostImageSkill();
    const requestedSeed = Number.isInteger(input.seed) && input.seed > 0 ? input.seed : randomSeed();
    const seedFix = { fixed: false };
    const size = paintSize(input.kind, input.portraitFit);
    const options = {
      outputScope: 'game',
      gameId: GAME_ID,
      sessionId: input.sessionId,
      imageProvider: 'comfyui',
      width: size.width,
      height: size.height,
      negativePrompt: input.negativePrompt,
      normalizeCountTags: true,
      alreadyPrepared: true,
      disableRAG: true,
      scene: 'game',
      workflowScene: 'events',
      promptScene: 'events',
      loras: hostWorkflowLoras(input),
      signal: job.signal,
      transformWorkflow: (wf) => {
        seedFix.fixed = applyHostWorkflowSeed(wf, requestedSeed) > 0;
        return wf;
      },
    };
    // 像素档必须保持像素风：不叠加邻舍全局 LoRA（风格 LoRA 会压过像素 LoRA）。
    if (input.kind === 'pixel') options.globalLoraSnapshot = [];
    let result;
    try {
      result = await skill.generateImageRaw(input.prompt, options);
    } catch {
      if (job.signal.aborted) throw makeError(job.reason || 'aborted');
      throw makeError('host_workflow_failed');
    }
    if (!result || result.success !== true || typeof result.url !== 'string'
      || !/^\/images\/game\/[A-Za-z0-9_-]+\.png$/.test(result.url)) {
      throw makeError('host_workflow_failed');
    }
    const captured = await readHostWorkflowReceipt(result.url);
    if (captured && captured.size && (captured.size.width !== size.width || captured.size.height !== size.height)) {
      throw makeError('host_size_mismatch', size.width + '×' + size.height + '，实际 ' + captured.size.width + '×' + captured.size.height);
    }
    const requestedLoras = hostWorkflowLoras(input).map((item) => ({ path: item.path, weight: item.weight }));
    let seedStatus = 'unverified';
    let seed = 0;
    let seedText = '';
    if (captured && captured.seedText) {
      seedStatus = 'verified';
      seedText = captured.seedText;
      if (captured.seed > 0 && captured.seed <= MAX_SEED) seed = captured.seed;
    } else if (seedFix.fixed) {
      seedStatus = 'requested';
      seedText = String(requestedSeed);
    }
    const loadedStatus = !captured ? 'unverified' : (captured.loaded.length > 0 ? 'verified' : 'empty');
    return {
      url: result.url,
      seed: seed,
      seedText: seedText,
      seedStatus: seedStatus,
      loaded: captured && loadedStatus === 'verified' ? captured.loaded : [],
      loadedStatus: loadedStatus,
      requested: { seed: requestedSeed, loras: requestedLoras },
    };
  }

  async function handlePaint(req, res) {
    let job = null;
    let timer = null;
    let closeHandler = null;
    let done = false;
    let holdsSlot = false;

    const finish = (payload) => {
      done = true;
      sendJson(res, payload);
    };
    const finishError = (code, detail) => {
      done = true;
      sendJson(res, { ok: false, error: messageFor(code, detail) });
    };

    try {
      if (unloaded) {
        finishError('unloaded');
        return;
      }
      if (gameId !== GAME_ID) {
        finishError('game_mismatch');
        return;
      }
      if (!db || typeof db.load !== 'function'
        || typeof gameDataDir !== 'string' || !gameDataDir || gameDataDir.includes('\0')) {
        finishError('service_unavailable');
        return;
      }

      let raw;
      try {
        raw = await readJsonBody(req);
      } catch {
        finishError('bad_request');
        return;
      }

      const checked = validatePayload(raw);
      if (!checked.ok) {
        finishError(checked.code);
        return;
      }
      const input = checked.value;

      if (unloaded) {
        finishError('unloaded');
        return;
      }
      if (res.destroyed || res.writableEnded) {
        done = true;
        return;
      }
      if (busy) {
        finishError('busy');
        return;
      }
      busy = true;
      holdsSlot = true;

      const controller = new AbortController();
      job = {
        base: `http://127.0.0.1:${input.port}`,
        controller,
        signal: controller.signal,
        reason: null,
      };
      activeJobs.add(job);
      closeHandler = () => {
        if (!done) abortJob(job, 'client');
      };
      res.on('close', closeHandler);
      timer = setTimeout(() => {
        abortJob(job, 'timeout');
      }, TOTAL_TIMEOUT_MS);
      throwIfAborted(job);

      if (!(await sessionValid(db, input.sessionId, job.signal))) {
        throwIfAborted(job);
        throw makeError('session_invalid');
      }
      throwIfAborted(job);

      if (input.mode === 'host') {
        const hostResult = await runHostWorkflow(input, job);
        throwIfAborted(job);
        finish({
          ok: true,
          url: hostResult.url,
          seed: hostResult.seed,
          loaded: hostResult.loaded,
        });
        return;
      }

      const refs = await precheckModels(job, input);
      throwIfAborted(job);

      const usedSeed = input.seed === 0 ? randomSeed() : input.seed;
      const graph = buildGraph(input, refs, usedSeed);
      const promptId = await queuePrompt(job, graph);
      throwIfAborted(job);

      const filename = await waitForPreview(job, promptId);
      throwIfAborted(job);

      const expectedSize = paintSize(input.kind, input.portraitFit);
      const expectedWidth = expectedSize.width;
      const expectedHeight = expectedSize.height;
      const png = await fetchPng(job, filename);
      throwIfAborted(job);
      if (!validatePng(png, expectedWidth, expectedHeight)) throw makeError('invalid_image');

      throwIfAborted(job);
      if (!(await sessionValid(db, input.sessionId, job.signal))) {
        throwIfAborted(job);
        throw makeError('session_invalid');
      }
      throwIfAborted(job);

      let saved;
      try {
        saved = await savePng(gameDataDir, input.sessionId, png);
      } catch (err) {
        if (job.signal.aborted) throw makeError(job.reason || 'aborted');
        throw makeError('save_failed');
      }

      if (job.signal.aborted) {
        try {
          await fsp.unlink(saved.outputPath);
        } catch {
          // Ignore cleanup errors after an abort.
        }
        throw makeError(job.reason || 'aborted');
      }

      finish({
        ok: true,
        url: `/game-media/${GAME_ID}/${input.sessionId}/${saved.file}`,
        seed: usedSeed,
        loaded: loadedLorasFromGraph(graph),
        ...(input.kind === 'pixel' && refs.lora ? { pixelLora: refs.lora } : {}),
      });
    } catch (err) {
      let code = err && typeof err.code === 'string' ? err.code : 'unknown';
      let detail = err && err.detail;
      if (job && job.signal.aborted) {
        code = job.reason || 'aborted';
        detail = undefined;
      }
      if (code === 'client') {
        done = true;
      } else {
        finishError(code, detail);
      }
    } finally {
      if (timer) clearTimeout(timer);
      if (job) {
        if (closeHandler) {
          try {
            res.off('close', closeHandler);
          } catch {
            // Ignore listener cleanup errors.
          }
        }
        activeJobs.delete(job);
      }
      if (holdsSlot) busy = false;
    }
  }

  async function handleLoras(req, res) {
    let job = null;
    let timer = null;
    let closeHandler = null;
    let done = false;

    const finish = (payload) => {
      done = true;
      sendJson(res, payload);
    };
    const finishError = (code, detail) => {
      done = true;
      sendJson(res, { ok: false, error: messageFor(code, detail) });
    };

    try {
      if (unloaded) {
        finishError('unloaded');
        return;
      }
      if (gameId !== GAME_ID) {
        finishError('game_mismatch');
        return;
      }
      if (!db || typeof db.load !== 'function') {
        finishError('service_unavailable');
        return;
      }

      let raw;
      try {
        raw = await readJsonBody(req);
      } catch {
        finishError('bad_request');
        return;
      }
      const checked = validateLorasRequest(raw);
      if (!checked.ok) {
        finishError(checked.code);
        return;
      }
      const input = checked.value;

      if (unloaded) {
        finishError('unloaded');
        return;
      }
      if (res.destroyed || res.writableEnded) {
        done = true;
        return;
      }

      const controller = new AbortController();
      job = {
        base: `http://127.0.0.1:${input.port}`,
        controller,
        signal: controller.signal,
        reason: null,
      };
      activeJobs.add(job);
      closeHandler = () => {
        if (!done) abortJob(job, 'client');
      };
      if (typeof res.on === 'function') res.on('close', closeHandler);
      timer = setTimeout(() => {
        abortJob(job, 'timeout');
      }, LORAS_TIMEOUT_MS);
      throwIfAborted(job);

      if (!(await sessionValid(db, input.sessionId, job.signal))) {
        throwIfAborted(job);
        throw makeError('session_invalid');
      }
      throwIfAborted(job);

      const info = await getNodeInfo(job, 'LoraLoaderModelOnly');
      throwIfAborted(job);
      const files = listSafeLoraFiles(info);
      finish({ ok: true, files });
    } catch (err) {
      let code = err && typeof err.code === 'string' ? err.code : 'unknown';
      let detail = err && err.detail;
      if (job && job.signal.aborted) {
        code = job.reason || 'aborted';
        detail = undefined;
      }
      if (code === 'client') {
        done = true;
      } else if (code === 'unload') {
        finishError('unloaded');
      } else {
        finishError(code, detail);
      }
    } finally {
      if (timer) clearTimeout(timer);
      if (job) {
        if (closeHandler && typeof res.off === 'function') {
          try {
            res.off('close', closeHandler);
          } catch {
            // Ignore listener cleanup errors.
          }
        }
        activeJobs.delete(job);
      }
    }
  }

  async function handleBindings(req, res) {
    let job = null;
    let timer = null;
    let closeHandler = null;
    let done = false;

    const finish = (payload) => {
      done = true;
      sendJson(res, payload);
    };
    const finishError = (code, detail) => {
      done = true;
      sendJson(res, { ok: false, error: messageFor(code, detail) });
    };

    try {
      if (unloaded) {
        finishError('unloaded');
        return;
      }
      if (gameId !== GAME_ID) {
        finishError('game_mismatch');
        return;
      }
      if (!db || typeof db.load !== 'function'
        || typeof gameDataDir !== 'string' || !gameDataDir || gameDataDir.includes('\0')) {
        finishError('service_unavailable');
        return;
      }

      let raw;
      try {
        raw = await readJsonBody(req);
      } catch {
        finishError('bad_request');
        return;
      }
      const checked = validateBindingsRequest(raw);
      if (!checked.ok) {
        finishError(checked.code);
        return;
      }
      const input = checked.value;

      if (unloaded) {
        finishError('unloaded');
        return;
      }
      if (res.destroyed || res.writableEnded) {
        done = true;
        return;
      }

      const controller = new AbortController();
      job = {
        base: '',
        controller,
        signal: controller.signal,
        reason: null,
      };
      activeJobs.add(job);
      closeHandler = () => {
        if (!done) abortJob(job, 'client');
      };
      if (typeof res.on === 'function') res.on('close', closeHandler);
      timer = setTimeout(() => {
        abortJob(job, 'timeout');
      }, BINDINGS_TIMEOUT_MS);
      throwIfAborted(job);

      if (!(await sessionValid(db, input.sessionId, job.signal))) {
        throwIfAborted(job);
        throw makeError('session_invalid');
      }
      throwIfAborted(job);

      const buffer = await readBindingsRaw(gameDataDir, job.signal);
      throwIfAborted(job);
      if (buffer === null) {
        finish({ ok: true, loras: [] });
        return;
      }

      const entries = parseBindingsDocument(buffer);
      let matched = null;
      let count = 0;
      for (const entry of entries) {
        if (entry.name === input.name) {
          count += 1;
          if (count === 1) {
            matched = entry;
          } else {
            break;
          }
        }
      }
      if (count > 1) throw makeError('binding_ambiguous');
      const loras = matched
        ? matched.loras.map((item) => ({
          path: item.path,
          weight: item.weight,
          triggerWord: item.triggerWord,
        }))
        : [];
      finish({ ok: true, loras });
    } catch (err) {
      let code = err && typeof err.code === 'string' ? err.code : 'unknown';
      let detail = err && err.detail;
      if (job && job.signal.aborted) {
        code = job.reason || 'aborted';
        detail = undefined;
      }
      if (code === 'client') {
        done = true;
      } else if (code === 'unload') {
        finishError('unloaded');
      } else {
        finishError(code, detail);
      }
    } finally {
      if (timer) clearTimeout(timer);
      if (job) {
        if (closeHandler && typeof res.off === 'function') {
          try {
            res.off('close', closeHandler);
          } catch {
            // Ignore listener cleanup errors.
          }
        }
        activeJobs.delete(job);
      }
    }
  }

  router.post('/paint', handlePaint);
  router.post('/loras', handleLoras);
  router.post('/bindings', handleBindings);
  router.post('/update-check', handleUpdateCheck);
  router.post('/gpu-info', handleGpuInfo);

  return {
    onUnload() {
      unloaded = true;
      for (const job of activeJobs) abortJob(job, 'unload');
    },
  };
}
