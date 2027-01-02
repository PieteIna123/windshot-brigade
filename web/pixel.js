(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const MAX_W = 48;
  const MAX_H = 52;
  const ART_MAX_SIDE = 1024;
  const MAX_SOURCE_SIDE = 2048;
  const MAX_SOURCE_PIXELS = 2048 * 2048;
  const MAX_CACHE = 24;
  const LOAD_TIMEOUT_MS = 5000;
  const FAIL_TTL_MS = 3000;

  const GAME_MEDIA_RE = /^\/game-media\/windshot-brigade\/[A-Za-z0-9_-]{1,80}\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\.png$/;
  const GAME_IMAGE_RE = /^\/images\/game\/[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(?:png|avif)$/;
  // 内置角色自带的像素立绘（相对游戏页）：原图版战场小人直接用它，不再画旧的手绘像素矩阵。
  const BUILTIN_PIXEL_RE = /^art\/pixel-(?:[0-9]|1[01])\.webp$/;

  const cache = new Map();
  const mountTokens = new WeakMap();
  let mountSeq = 0;

  function fail(message) {
    const err = new Error(message);
    err.friendly = true;
    return err;
  }

  // 像素小人画质：'art' = 直接用生成的像素图（保留原分辨率抠图）；
  // 'classic' = 保持旧版压成 ≤48×52 的压缩像素小人。默认 art。
  function pixelArtMode() {
    try {
      const profile = W.App && W.App.profile;
      if (profile && profile.pixelArt === 'classic') return 'classic';
    } catch (err) { /* 资料不可读时按默认画质 */ }
    return 'art';
  }

  function resolveArt(opts) {
    if (opts && typeof opts === 'object' && typeof opts.art === 'boolean') return opts.art;
    return pixelArtMode() === 'art';
  }

  function friendlyMessage(err, fallback) {
    if (err && err.friendly === true && typeof err.message === 'string' && err.message) return err.message;
    return fallback;
  }

  function allowedPath(path) {
    return GAME_MEDIA_RE.test(path) || GAME_IMAGE_RE.test(path);
  }

  // 先经宿主校验，再限定为本游戏允许的像素素材路径。
  function checkUrl(raw) {
    if (typeof raw !== 'string') return '';
    const input = raw.trim();
    if (!input || /[\u0000-\u001f\u007f<>"']/.test(input)) return '';
    if (BUILTIN_PIXEL_RE.test(input)) return input;
    if (!W.Host || typeof W.Host.url !== 'function') return '';
    let value = '';
    try { value = W.Host.url(input); } catch (err) { return ''; }
    if (typeof value !== 'string') return '';
    value = value.trim();
    if (!value || /[\u0000-\u001f\u007f<>"']/.test(value) || /[?#\\]/.test(value)) return '';
    if (value.slice(0, 2) === '//') return '';

    let path = value;
    let origin = '';
    if (value.charAt(0) !== '/') {
      if (!/^https?:\/\//i.test(value)) return '';
      const loc = globalThis.location;
      const URLClass = globalThis.URL;
      if (!loc || typeof loc.href !== 'string' || typeof URLClass !== 'function') return '';
      let parsed;
      let page;
      try {
        parsed = new URLClass(value);
        page = new URLClass(loc.href);
      } catch (err) {
        return '';
      }
      if (!/^https?:$/.test(parsed.protocol) || parsed.origin !== page.origin || parsed.username || parsed.password) return '';
      path = parsed.pathname;
      origin = parsed.origin;
    }
    if (!allowedPath(path)) return '';
    return origin ? origin + path : path;
  }

  function touch(key, entry) {
    cache.delete(key);
    cache.set(key, entry);
  }

  function trimCache() {
    while (cache.size > MAX_CACHE) {
      let victim = '';
      for (const pair of cache) {
        if (!pair[1].pending) { victim = pair[0]; break; }
      }
      if (!victim) victim = cache.keys().next().value;
      if (!victim) break;
      cache.delete(victim);
    }
  }

  function loadImage(url) {
    return new Promise(function (resolve, reject) {
      let done = false;
      let timer = null;
      let img;
      try {
        img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = function () {
          if (done) return;
          done = true;
          clearTimeout(timer);
          img.onload = null;
          img.onerror = null;
          resolve(img);
        };
        img.onerror = function () {
          if (done) return;
          done = true;
          clearTimeout(timer);
          img.onload = null;
          img.onerror = null;
          reject(fail('像素图加载失败，请稍后再试'));
        };
        timer = setTimeout(function () {
          if (done) return;
          done = true;
          img.onload = null;
          img.onerror = null;
          reject(fail('像素图加载超时，请稍后再试'));
        }, LOAD_TIMEOUT_MS);
        img.src = url;
      } catch (err) {
        if (!done) {
          done = true;
          clearTimeout(timer);
          reject(fail('像素图加载失败，请稍后再试'));
        }
      }
    });
  }

  async function buildPixel(checkedUrl, art) {
    try {
      const img = await loadImage(checkedUrl);
      const sw = Number(img && (img.naturalWidth || img.width));
      const sh = Number(img && (img.naturalHeight || img.height));
      if (!Number.isInteger(sw) || !Number.isInteger(sh) || sw < 1 || sh < 1) {
        throw fail('像素图解码失败，请稍后再试');
      }
      if (sw > MAX_SOURCE_SIDE || sh > MAX_SOURCE_SIDE || sw * sh > MAX_SOURCE_PIXELS) {
        throw fail('像素图尺寸过大，请换一张更小的图片');
      }

      let pixels = null;
      try {
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = sw;
        srcCanvas.height = sh;
        const srcCtx = srcCanvas.getContext('2d');
        if (!srcCtx || typeof srcCtx.drawImage !== 'function' || typeof srcCtx.getImageData !== 'function') {
          throw new Error('canvas');
        }
        srcCtx.drawImage(img, 0, 0);
        const frame = srcCtx.getImageData(0, 0, sw, sh);
        if (!frame || !frame.data || frame.data.length !== sw * sh * 4) throw new Error('pixels');
        pixels = frame.data instanceof Uint8ClampedArray ? frame.data : new Uint8ClampedArray(frame.data);
      } catch (err) {
        throw fail('像素图解码失败，请稍后再试');
      }

      let cut = null;
      try {
        if (!W.Cutout || typeof W.Cutout.extract !== 'function') {
          throw fail('抠图组件尚未就绪，请稍后再试');
        }
        const cutOpts = art ? { maxW: ART_MAX_SIDE, maxH: ART_MAX_SIDE } : null;
        cut = cutOpts
          ? W.Cutout.extract({ width: sw, height: sh, data: pixels }, cutOpts)
          : W.Cutout.extract({ width: sw, height: sh, data: pixels });
        if (cut && typeof cut.then === 'function') cut = await cut;
      } catch (err) {
        throw fail(friendlyMessage(err, '抠图处理失败，请稍后再试'));
      }

      const cw = Number(cut && cut.width);
      const ch = Number(cut && cut.height);
      if (!Number.isInteger(cw) || !Number.isInteger(ch) || cw < 1 || ch < 1) {
        throw fail('抠图结果异常，请稍后再试');
      }
      const limitW = art ? ART_MAX_SIDE : MAX_W;
      const limitH = art ? ART_MAX_SIDE : MAX_H;
      if (cw > limitW || ch > limitH) {
        throw fail('抠图尺寸超过 ' + limitW + '×' + limitH + ' 上限');
      }
      const rawData = cut.data;
      const need = cw * ch * 4;
      if (!rawData || typeof rawData.length !== 'number' || rawData.length !== need) {
        throw fail('抠图结果异常，请稍后再试');
      }
      let cutData;
      if (rawData instanceof Uint8ClampedArray) {
        cutData = rawData;
      } else {
        cutData = new Uint8ClampedArray(need);
        for (let i = 0; i < need; i++) cutData[i] = rawData[i];
      }

      try {
        const out = document.createElement('canvas');
        out.width = cw;
        out.height = ch;
        const outCtx = out.getContext('2d');
        if (!outCtx || typeof outCtx.putImageData !== 'function') throw new Error('canvas');
        let outFrame = null;
        if (typeof outCtx.createImageData === 'function') {
          outFrame = outCtx.createImageData(cw, ch);
          if (!outFrame || !outFrame.data || typeof outFrame.data.set !== 'function') outFrame = null;
          else outFrame.data.set(cutData);
        }
        if (!outFrame && typeof ImageData === 'function') {
          outFrame = new ImageData(cutData, cw, ch);
        }
        if (!outFrame) outFrame = { width: cw, height: ch, data: cutData };
        outCtx.putImageData(outFrame, 0, 0);
        return out;
      } catch (err) {
        throw fail('像素图生成失败，请稍后再试');
      }
    } catch (err) {
      throw fail(friendlyMessage(err, '像素图处理失败，请稍后再试'));
    }
  }

  function loadChecked(checkedUrl, art) {
    const key = art ? checkedUrl + '#art' : checkedUrl;
    const now = Date.now();
    const old = cache.get(key);
    if (old) {
      if (old.canvas && !old.pending) {
        touch(key, old);
        return old.promise;
      }
      if (old.pending) {
        touch(key, old);
        return old.promise;
      }
      if (old.failed && now - old.failedAt < FAIL_TTL_MS) {
        return Promise.reject(fail(old.error || '像素图暂时无法加载，请稍后再试'));
      }
      cache.delete(key);
    }

    const entry = { promise: null, canvas: null, pending: true, failed: false, failedAt: 0, error: '' };
    entry.promise = buildPixel(checkedUrl, art).then(function (canvas) {
      entry.pending = false;
      entry.canvas = canvas;
      entry.failed = false;
      entry.failedAt = 0;
      entry.error = '';
      return canvas;
    }, function (err) {
      const message = friendlyMessage(err, '像素图处理失败，请稍后再试');
      entry.pending = false;
      entry.canvas = null;
      entry.failed = true;
      entry.failedAt = Date.now();
      entry.error = message;
      throw fail(message);
    });
    cache.set(key, entry);
    trimCache();
    return entry.promise;
  }

  // 异步加载透明像素图：默认按当前画质设置（art = 原图分辨率；classic = ≤48×52）。
  function load(url, opts) {
    try {
      const checked = checkUrl(url);
      if (!checked) return Promise.reject(fail('像素图地址无效'));
      return loadChecked(checked, resolveArt(opts));
    } catch (err) {
      return Promise.reject(fail('像素图加载失败，请稍后再试'));
    }
  }

  // 内置角色没有自制/重绘像素图时，回落到游戏自带的像素立绘 art/pixel-<look>.webp。
  // 自建角色（profile.custom 里有同名条目）没有自己的像素图时返回空串，继续用手绘小人。
  function builtinPixelUrl(name) {
    try {
      const profile = W.App && W.App.profile;
      const custom = profile && Array.isArray(profile.custom) ? profile.custom : null;
      for (let j = 0; custom && j < custom.length; j++) {
        const item = custom[j];
        if (item && item.name === name) return '';
      }
      const D = W.D;
      const list = D && Array.isArray(D.cast) ? D.cast : null;
      for (let k = 0; list && k < list.length && k < 12; k++) {
        const item = list[k];
        if (item && item.name === name) {
          const lk = Number.isInteger(item.look) ? item.look : k;
          if (lk >= 0 && lk <= 11) return 'art/pixel-' + lk + '.webp';
        }
      }
    } catch (err) { /* 无内置角色表时不算内置 */ }
    return '';
  }

  // 从角色编辑资料 / 邻舍道具中取像素图地址，没有则返回空串。
  function url(name) {
    if (typeof name !== 'string' || !name) return '';
    try {
      const profile = W.App && W.App.profile;
      if (!profile) return '';
      const edits = Array.isArray(profile.edits) ? profile.edits : null;
      if (edits) {
        for (let i = 0; i < edits.length; i++) {
          const item = edits[i];
          if (item && item.name === name) {
            const hit = typeof item.pixel === 'string' ? item.pixel.trim() : '';
            if (hit) return hit;
          }
        }
      }
      const custom = Array.isArray(profile.custom) ? profile.custom : null;
      if (custom) {
        for (let j = 0; j < custom.length; j++) {
          const item = custom[j];
          if (item && item.name === name) {
            const hit = typeof item.pixel === 'string' ? item.pixel.trim() : '';
            if (hit) return hit;
          }
        }
      }
    } catch (err) { /* 资料不可读时视为无像素图 */ }
    return builtinPixelUrl(name);
  }

  // 同步取已就绪成品；未就绪则后台预加载，不阻塞且吞掉错误。
  function get(name) {
    try {
      const raw = url(name);
      if (!raw) return null;
      const checked = checkUrl(raw);
      if (!checked) return null;
      const art = pixelArtMode() === 'art';
      const key = art ? checked + '#art' : checked;
      const old = cache.get(key);
      if (old) {
        if (old.canvas && !old.pending) {
          touch(key, old);
          return old.canvas;
        }
        if (old.pending) {
          touch(key, old);
          return null;
        }
        if (old.failed && Date.now() - old.failedAt < FAIL_TTL_MS) return null;
      }
      const pending = loadChecked(checked, art);
      if (pending && typeof pending.catch === 'function') pending.catch(function () {});
    } catch (err) { /* 后台预加载失败不影响战场 */ }
    return null;
  }

  function drawMounted(target, sprite) {
    const tw = Number(target.width);
    const th = Number(target.height);
    const sw = Number(sprite && sprite.width);
    const sh = Number(sprite && sprite.height);
    if (!(tw > 0 && th > 0 && sw > 0 && sh > 0)) return false;
    if (![tw, th, sw, sh].every(Number.isFinite)) return false;

    let ctx;
    try { ctx = target.getContext('2d'); } catch (err) { return false; }
    if (!ctx || typeof ctx.clearRect !== 'function' || typeof ctx.drawImage !== 'function') return false;

    const scale = Math.min(tw / sw, th / sh);
    if (!(scale > 0) || !Number.isFinite(scale)) return false;
    const dw = sw * scale;
    const dh = sh * scale;
    const dx = (tw - dw) / 2;
    const dy = th - dh;

    try {
      if (typeof ctx.setTransform === 'function') ctx.setTransform(1, 0, 0, 1, 0, 0);
    } catch (err) { /* 变换不可重置时仍按当前上下文绘制 */ }
    // 压缩小图放到大画布保持硬边像素；原图版缩小显示时用平滑避免丢行。
    const hiRes = sw > 96 || sh > 96;
    ctx.imageSmoothingEnabled = !!(hiRes && scale < 1);
    ctx.clearRect(0, 0, tw, th);
    ctx.drawImage(sprite, dx, dy, dw, dh);
    return true;
  }

  // 异步挂载成品到目标画布；同一画布只允许最新一次挂载生效。
  function mount(targetCanvas, rawUrl, opts) {
    return new Promise(function (resolve) {
      try {
        if (!targetCanvas || (typeof targetCanvas !== 'object' && typeof targetCanvas !== 'function') ||
            typeof targetCanvas.getContext !== 'function') {
          resolve(false);
          return;
        }
        const token = ++mountSeq;
        mountTokens.set(targetCanvas, token);
        const checked = checkUrl(rawUrl);
        if (!checked) {
          resolve(false);
          return;
        }
        Promise.resolve(loadChecked(checked, resolveArt(opts))).then(function (sprite) {
          if (mountTokens.get(targetCanvas) !== token) {
            resolve(false);
            return;
          }
          try {
            resolve(drawMounted(targetCanvas, sprite) === true);
          } catch (err) {
            resolve(false);
          }
        }, function () {
          resolve(false);
        });
      } catch (err) {
        resolve(false);
      }
    });
  }

  W.Pixel = {
    load: load,
    url: url,
    get: get,
    mount: mount,
    mode: pixelArtMode,
    isArt: function () { return pixelArtMode() === 'art'; }
  };
})();
