(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const STAGE_W = 900;
  const STAGE_H = 540;
  const ART_MAX_W = 820;
  const ART_MAX_H = 500;
  const FOOT_PAD = 24;
  const BUILTIN_FOOT_Y = 700;
  const BUILTIN_CANVAS_W = 1500;
  const BUILTIN_CANVAS_H = 760;
  const BUILTIN_SCALE = 10;
  const DEFAULT_HINT = '拖动竖线或按 ← / → 调整；Home 看新图 · End 看原图';

  let active = null;

  function esc(value) {
    const text = value === null || value === undefined ? '' : String(value);
    try {
      if (W.UI && typeof W.UI.esc === 'function') return String(W.UI.esc(text));
    } catch (err) { /* fall through */ }
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function messageOf(err, fallback) {
    let message = '';
    if (err && typeof err.message === 'string') message = err.message;
    else if (typeof err === 'string') message = err;
    message = message.replace(/\s+/g, ' ').trim();
    if (!message) return fallback || '';
    const chars = Array.from(message);
    if (chars.length > 120) message = chars.slice(0, 120).join('') + '…';
    return message;
  }

  function isCanvasLike(value) {
    return !!(value && typeof value === 'object' &&
      Number(value.width) > 0 && Number(value.height) > 0 &&
      typeof value.getContext === 'function');
  }

  function delay(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  // W.Pixel 会把失败结果缓存约 3 秒；重试时跨过缓存窗口，避免“点了重试仍立刻失败”。
  function waitPixelRetry(failedAt, isRetry) {
    if (!isRetry || !failedAt) return Promise.resolve();
    const wait = 3100 - (Date.now() - failedAt);
    return wait > 0 ? delay(wait) : Promise.resolve();
  }

  function contentBounds(canvas) {
    const w = Math.max(0, Math.round(Number(canvas && canvas.width) || 0));
    const h = Math.max(0, Math.round(Number(canvas && canvas.height) || 0));
    if (!(w > 0 && h > 0)) return null;
    let data = null;
    try {
      const ctx = canvas.getContext('2d');
      if (ctx && typeof ctx.getImageData === 'function') {
        const frame = ctx.getImageData(0, 0, w, h);
        if (frame && frame.data && frame.data.length === w * h * 4) data = frame.data;
      }
    } catch (err) {
      data = null;
    }
    if (!data) return { x: 0, y: 0, w: w, h: h };
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < h; y += 1) {
      const row = y * w * 4;
      for (let x = 0; x < w; x += 1) {
        if (data[row + x * 4 + 3] > 8) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return null;
    return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }

  // 把单张透明小人按同一脚底基线等比放入舞台层；舞台层始终和舞台同尺寸。
  function buildLayer(source, bounds, keepNative) {
    const b = bounds || contentBounds(source);
    if (!b || !(b.w > 0) || !(b.h > 0)) throw new Error('图像内容为空');
    const layer = document.createElement('canvas');
    layer.width = STAGE_W;
    layer.height = STAGE_H;
    const ctx = layer.getContext('2d');
    if (!ctx) throw new Error('画布不可用');

    const fit = Math.min(ART_MAX_W / b.w, ART_MAX_H / b.h);
    let scale = fit;
    if (keepNative) {
      scale = Math.min(1, fit);
    } else if (Math.max(b.w, b.h) <= 128 && fit >= 1) {
      // 经典小图用整数倍放大，像素块保持等宽等高。
      scale = Math.max(1, Math.floor(fit));
    }
    let dw = Math.max(1, Math.round(b.w * scale));
    let dh = Math.max(1, Math.round(b.h * scale));
    if (dw > ART_MAX_W) {
      dh = Math.max(1, Math.round(dh * (ART_MAX_W / dw)));
      dw = ART_MAX_W;
    }
    if (dh > ART_MAX_H) {
      dw = Math.max(1, Math.round(dw * (ART_MAX_H / dh)));
      dh = ART_MAX_H;
    }
    const dx = Math.round((STAGE_W - dw) / 2);
    const dy = STAGE_H - FOOT_PAD - dh;

    try { ctx.setTransform(1, 0, 0, 1, 0, 0); } catch (err) { /* ignore */ }
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, STAGE_W, STAGE_H);
    ctx.drawImage(source, b.x, b.y, b.w, b.h, dx, dy, dw, dh);
    return layer;
  }

  function renderBuiltin(look, scale) {
    if (!W.Sprites || typeof W.Sprites.icon !== 'function') {
      throw new Error('内置像素小人组件不可用');
    }
    const canvas = document.createElement('canvas');
    canvas.width = BUILTIN_CANVAS_W;
    canvas.height = BUILTIN_CANVAS_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('画布不可用');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    W.Sprites.icon(ctx, look, Math.round(canvas.width / 2), BUILTIN_FOOT_Y, scale);

    // W.Sprites.icon 会先画半透明脚底阴影；对比时只保留真实小人像素。
    let frame = null;
    try {
      frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    } catch (err) {
      throw new Error('内置像素小人读取失败');
    }
    if (!frame || !frame.data || frame.data.length !== canvas.width * canvas.height * 4) {
      throw new Error('内置像素小人读取失败');
    }
    const data = frame.data;
    let solid = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 128) data[i] = 0;
      else solid += 1;
    }
    if (solid === 0) throw new Error('内置像素小人绘制结果为空');
    ctx.putImageData(frame, 0, 0);
    return canvas;
  }

  function buildBuiltinSource(look) {
    let scale = BUILTIN_SCALE;
    let canvas = renderBuiltin(look, scale);
    let bounds = contentBounds(canvas);
    if (!bounds) throw new Error('内置像素小人绘制结果为空');
    if (bounds.w > ART_MAX_W || bounds.h > ART_MAX_H) {
      const gridW = bounds.w / scale;
      const gridH = bounds.h / scale;
      const next = Math.max(4, Math.floor(Math.min(ART_MAX_W / gridW, ART_MAX_H / gridH)));
      if (next < scale) {
        scale = next;
        canvas = renderBuiltin(look, scale);
        bounds = contentBounds(canvas);
        if (!bounds) throw new Error('内置像素小人绘制结果为空');
      }
    }
    return { canvas: canvas, bounds: bounds };
  }

  function dividerHtml() {
    return '<span class="pc-grip" aria-hidden="true">'
      + '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">'
      + '<path d="M9 7 L4 12 L9 17"></path>'
      + '<path d="M15 7 L20 12 L15 17"></path>'
      + '</svg></span>';
  }

  function modalHtml(name) {
    const safeName = esc(name || '角色');
    return '<div class="pc-modal" data-pc-root>'
      + '<div class="pc-stage-wrap">'
      +   '<div class="pc-stage" data-pc-stage data-pc-view="split" data-pc-pct="50" role="slider" tabindex="0"'
      +     ' aria-label="原图与新图对比分界线，左侧原图右侧新图" aria-orientation="horizontal"'
      +     ' aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" aria-valuetext="左侧原图 50%，右侧新图 50%">'
      +     '<canvas class="pc-canvas" data-pc-canvas width="' + STAGE_W + '" height="' + STAGE_H + '" aria-label="' + safeName + '的原图与新图同位置对比画布"></canvas>'
      +     '<span class="pc-label pc-label-old" data-pc-old-label><b>原图</b><small data-pc-old-sub>读取当前已应用像素…</small></span>'
      +     '<span class="pc-label pc-label-new" data-pc-new-label><b>新图</b><small data-pc-new-sub>读取透明抠图结果…</small></span>'
      +     '<span class="pc-status-pill" data-pc-loading role="status">正在读取对比图…</span>'
      +     '<span class="pc-divider" data-pc-divider aria-hidden="true">' + dividerHtml() + '</span>'
      +   '</div>'
      + '</div>'
      + '<div class="pc-bar">'
      +   '<span class="pc-hint" data-pc-hint>' + DEFAULT_HINT + '</span>'
      +   '<span class="pc-jump">'
      +     '<button type="button" class="pc-mini" data-pc-act="view-old" title="完整显示原图（End）">全看原图</button>'
      +     '<button type="button" class="pc-mini" data-pc-act="view-new" title="完整显示新图（Home）">全看新图</button>'
      +     '<span class="pc-pct">原图 50% · 新图 50%</span>'
      +   '</span>'
      + '</div>'
      + '<div class="pc-alert" data-pc-alert role="alert" hidden>'
      +   '<span class="pc-alert-text" data-pc-alert-text></span>'
      +   '<button type="button" class="pc-mini pc-retry" data-pc-act="retry" hidden>重试读取</button>'
      + '</div>'
      + '<div class="pc-actions">'
      +   '<button type="button" class="pc-collapse" data-pc-act="collapse">收起，稍后再看</button>'
      +   '<span class="pc-actions-gap"></span>'
      +   '<button type="button" class="btn pc-keep" data-pc-act="keep">保留原图</button>'
      +   '<button type="button" class="btn hot pc-apply" data-pc-act="apply">替换新图</button>'
      + '</div>'
      + '</div>';
  }

  function readState(options) {
    let raw = null;
    try {
      raw = options && typeof options.getState === 'function' ? options.getState() : null;
    } catch (err) {
      raw = null;
    }
    if (!raw || typeof raw !== 'object') raw = {};
    return {
      stale: raw.stale === true,
      busy: raw.busy === true,
      saving: raw.saving === true,
      canApply: raw.canApply === true,
      canKeep: raw.canKeep === true,
      error: typeof raw.error === 'string' ? raw.error : ''
    };
  }

  function renderComposite(local) {
    const ctx = local.ctx;
    if (!ctx) return;
    const cut = clamp(Math.round((local.pct / 100) * STAGE_W), 0, STAGE_W);
    try { ctx.setTransform(1, 0, 0, 1, 0, 0); } catch (err) { /* ignore */ }
    try { ctx.globalAlpha = 1; } catch (err) { /* ignore */ }
    try { ctx.globalCompositeOperation = 'source-over'; } catch (err) { /* ignore */ }
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, STAGE_W, STAGE_H);
    // 左右互斥绘制：先清空公共画布，再分别按分界线切片绘制，透明处只露出棋盘底，不会透出另一张图。
    if (cut > 0 && local.oldLayer) {
      ctx.drawImage(local.oldLayer, 0, 0, cut, STAGE_H, 0, 0, cut, STAGE_H);
    }
    if (cut < STAGE_W && local.newLayer) {
      ctx.drawImage(local.newLayer, cut, 0, STAGE_W - cut, STAGE_H, cut, 0, STAGE_W - cut, STAGE_H);
    }
  }

  function applySliderUi(local) {
    const el = local.el;
    if (!el) return;
    const shown = clamp(Math.round(local.pct), 0, 100);
    const view = shown <= 0 ? 'new' : (shown >= 100 ? 'old' : 'split');
    el.divider.style.left = shown + '%';
    el.stage.setAttribute('data-pc-pct', String(shown));
    el.stage.setAttribute('data-pc-view', view);
    el.stage.setAttribute('aria-valuenow', String(shown));
    if (view === 'old') {
      el.stage.setAttribute('aria-valuetext', '完整显示原图，新图已收起');
      el.pct.textContent = '原图 100%';
    } else if (view === 'new') {
      el.stage.setAttribute('aria-valuetext', '完整显示新图，原图已收起');
      el.pct.textContent = '新图 100%';
    } else {
      el.stage.setAttribute('aria-valuetext', '左侧原图 ' + shown + '%，右侧新图 ' + (100 - shown) + '%');
      el.pct.textContent = '原图 ' + shown + '% · 新图 ' + (100 - shown) + '%';
    }
  }

  function setPct(local, value) {
    const raw = Number(value);
    if (!Number.isFinite(raw)) return;
    const next = clamp(Math.round(raw), 0, 100);
    local.pct = next;
    renderComposite(local);
    applySliderUi(local);
  }

  function syncImagesUi(local) {
    const el = local.el;
    if (!el) return;
    const oldSub = local.oldStatus === 'ready'
      ? (local.oldKind === 'builtin' ? '当前已应用 · 内置小人' : '当前已应用像素')
      : (local.oldStatus === 'error' ? '未取到，无法显示' : '读取当前已应用像素…');
    const newSub = local.newStatus === 'ready'
      ? '透明抠图结果'
      : (local.newStatus === 'error' ? '读取失败' : '读取透明抠图结果…');
    el.oldSub.textContent = oldSub;
    el.newSub.textContent = newSub;
    el.oldLabel.setAttribute('data-pc-status', local.oldStatus);
    el.newLabel.setAttribute('data-pc-status', local.newStatus);

    const loading = local.oldStatus === 'loading' || local.newStatus === 'loading';
    if (loading) {
      el.loading.hidden = false;
      el.loading.textContent = local.newStatus === 'loading' ? '正在读取抠图后的新图…' : '正在读取当前已应用的原图…';
    } else {
      el.loading.hidden = true;
    }
    applySliderUi(local);
  }

  function syncState(local, options) {
    if (local.closed || !local.el) return;
    const el = local.el;
    const st = readState(options);
    const actionBusy = !!local.actionBusy;
    const busy = actionBusy || st.busy;
    const saving = st.saving || local.actionBusy === 'apply';
    const newReady = local.newStatus === 'ready' && !!local.newLayer;
    const applyDisabled = busy || st.stale || !st.canApply || !newReady;
    const keepDisabled = busy || st.stale || !st.canKeep;

    el.apply.disabled = applyDisabled;
    el.keep.disabled = keepDisabled;

    if (saving) el.apply.textContent = '保存中…';
    else if (!newReady) el.apply.textContent = local.newStatus === 'error' ? '新图不可用' : '读取新图中…';
    else if (!st.canApply && !st.stale && !busy) el.apply.textContent = '暂不可用';
    else el.apply.textContent = '替换新图';
    el.keep.textContent = local.actionBusy === 'keep' ? '正在保留…' : '保留原图';

    el.root.setAttribute('data-pc-old', local.oldStatus);
    el.root.setAttribute('data-pc-new', local.newStatus);
    el.root.setAttribute('data-pc-busy', busy ? 'true' : 'false');
    el.root.setAttribute('data-pc-saving', saving ? 'true' : 'false');
    el.root.setAttribute('data-pc-stale', st.stale ? 'true' : 'false');
    el.root.setAttribute('data-pc-apply', applyDisabled ? 'disabled' : 'ready');
    el.root.setAttribute('data-pc-keep', keepDisabled ? 'disabled' : 'ready');

    if (saving) el.hint.textContent = '正在保存到存档，请稍候；可先收起窗口，保存不会中断。';
    else if (st.stale) el.hint.textContent = '当前预览已结束，请关闭此窗口。';
    else if (local.actionBusy === 'keep') el.hint.textContent = '正在保留原图，请稍候…';
    else el.hint.textContent = DEFAULT_HINT;

    const messages = [];
    if (local.oldStatus === 'error') messages.push('原图取不到：' + (local.oldError || '当前已应用像素读取失败。'));
    if (local.newStatus === 'error') messages.push('新图读取失败：' + (local.newError || '透明抠图结果读取失败。'));
    if (st.error) messages.push(st.error);
    if (st.stale && !st.error) messages.push('当前预览已失效或已结束，请关闭此窗口。');

    if (messages.length) {
      el.alertText.textContent = messages.join(' ');
      el.alert.hidden = false;
    } else {
      el.alertText.textContent = '';
      el.alert.hidden = true;
    }

    const oldRetryable = local.oldStatus === 'error' && local.oldKind !== 'missing';
    const newRetryable = local.newStatus === 'error';
    const canRetry = !st.stale && (oldRetryable || newRetryable);
    el.retry.hidden = !canRetry;
    if (canRetry) {
      el.retry.textContent = oldRetryable && newRetryable ? '重试读取' : (oldRetryable ? '重试读取旧图' : '重试读取新图');
      el.retry.disabled = busy;
    }
  }

  function loadOld(local, options) {
    if (local.closed) return;
    const seq = ++local.oldSeq;
    const isRetry = local.oldAttempts > 0;
    local.oldAttempts += 1;
    local.oldStatus = 'loading';
    local.oldError = '';
    local.oldLayer = null;
    local.oldKind = options.oldKind === 'builtin' ? 'builtin' : (options.oldUrl ? 'custom' : options.oldKind || 'builtin');
    renderComposite(local);
    syncImagesUi(local);
    syncState(local, options);

    Promise.resolve().then(function () {
      if (local.closed || seq !== local.oldSeq) return null;
      if (options.oldKind === 'missing') {
        throw new Error(options.oldError || '当前角色已不在画册中，无法读取原图像素。');
      }
      if (options.oldUrl) {
        const P = W.Pixel;
        if (!P || typeof P.load !== 'function') throw new Error('像素组件不可用，无法读取已应用像素。');
        return waitPixelRetry(local.oldFailedAt, isRetry).then(function () {
          if (local.closed || seq !== local.oldSeq) return null;
          return Promise.resolve(P.load(options.oldUrl)).then(function (canvas) {
            if (local.closed || seq !== local.oldSeq) return;
            if (!isCanvasLike(canvas)) throw new Error('已应用像素读取结果为空。');
            const layer = buildLayer(canvas, null, false);
            local.oldLayer = layer;
            local.oldKind = 'custom';
            local.oldStatus = 'ready';
            local.oldError = '';
            local.oldFailedAt = 0;
            renderComposite(local);
            syncImagesUi(local);
            syncState(local, options);
          });
        });
      }
      const builtin = buildBuiltinSource(options.look);
      if (local.closed || seq !== local.oldSeq) return;
      const layer = buildLayer(builtin.canvas, builtin.bounds, true);
      local.oldLayer = layer;
      local.oldKind = 'builtin';
      local.oldStatus = 'ready';
      local.oldError = '';
      local.oldFailedAt = 0;
      renderComposite(local);
      syncImagesUi(local);
      syncState(local, options);
      return null;
    }).catch(function (err) {
      if (local.closed || seq !== local.oldSeq) return;
      local.oldLayer = null;
      local.oldStatus = 'error';
      local.oldError = messageOf(err, '未取到当前已应用的原图像素。');
      if (options.oldUrl) local.oldFailedAt = Date.now();
      renderComposite(local);
      syncImagesUi(local);
      syncState(local, options);
    });
  }

  function loadNew(local, options) {
    if (local.closed) return;
    const seq = ++local.newSeq;
    const isRetry = local.newAttempts > 0;
    local.newAttempts += 1;
    local.newStatus = 'loading';
    local.newError = '';
    local.newLayer = null;
    renderComposite(local);
    syncImagesUi(local);
    syncState(local, options);

    Promise.resolve().then(function () {
      if (local.closed || seq !== local.newSeq) return null;
      const P = W.Pixel;
      if (!P || typeof P.load !== 'function') throw new Error('像素组件不可用，无法读取抠图结果。');
      if (!options.newUrl) throw new Error('缺少新图地址。');
      return waitPixelRetry(local.newFailedAt, isRetry).then(function () {
        if (local.closed || seq !== local.newSeq) return null;
        return Promise.resolve(P.load(options.newUrl)).then(function (canvas) {
          if (local.closed || seq !== local.newSeq) return;
          if (!isCanvasLike(canvas)) throw new Error('抠图结果读取为空。');
          const layer = buildLayer(canvas, null, false);
          local.newLayer = layer;
          local.newStatus = 'ready';
          local.newError = '';
          local.newFailedAt = 0;
          renderComposite(local);
          syncImagesUi(local);
          syncState(local, options);
        });
      });
    }).catch(function (err) {
      if (local.closed || seq !== local.newSeq) return;
      local.newLayer = null;
      local.newStatus = 'error';
      local.newError = messageOf(err, '透明抠图结果读取失败。');
      local.newFailedAt = Date.now();
      renderComposite(local);
      syncImagesUi(local);
      syncState(local, options);
    });
  }

  function runAction(local, options, kind, controller) {
    if (local.closed || local.actionBusy) return Promise.resolve();
    const st = readState(options);
    if (st.busy || st.stale) return Promise.resolve();
    if (kind === 'apply' && (!st.canApply || local.newStatus !== 'ready' || !local.newLayer)) return Promise.resolve();
    if (kind === 'keep' && !st.canKeep) return Promise.resolve();

    local.actionBusy = kind;
    syncState(local, options);
    const fn = kind === 'apply' ? options.onApplyNew : options.onKeepOriginal;
    let result;
    try {
      result = typeof fn === 'function' ? fn() : null;
    } catch (err) {
      result = Promise.reject(err);
    }
    return Promise.resolve(result).catch(function () {
      // 具体错误与回滚由工坊现有处理逻辑展示，这里只负责恢复按钮。
    }).then(function () {
      local.actionBusy = '';
      if (!local.closed) syncState(local, options);
      else if (active === controller) active = null;
    });
  }

  function open(app, options) {
    if (!app || typeof app.modal !== 'function') return null;
    if (active) {
      const previous = active;
      active = null;
      try { previous.close(); } catch (err) { /* ignore previous close errors */ }
    }
    const opts = options && typeof options === 'object' ? options : {};

    const local = {
      closed: true,
      bindRan: false,
      modalClose: null,
      pct: 50,
      dragging: false,
      dragPointer: null,
      actionBusy: '',
      oldStatus: 'loading',
      oldLayer: null,
      oldError: '',
      oldKind: opts.oldKind === 'builtin' ? 'builtin' : (opts.oldUrl ? 'custom' : (opts.oldKind || 'builtin')),
      oldSeq: 0,
      oldAttempts: 0,
      oldFailedAt: 0,
      newStatus: 'loading',
      newLayer: null,
      newError: '',
      newSeq: 0,
      newAttempts: 0,
      newFailedAt: 0,
      ctx: null,
      el: null,
      cleanup: null
    };

    let controller = null;
    controller = {
      close: function () {
        if (local.closed) return;
        try {
          if (typeof local.modalClose === 'function') local.modalClose();
        } catch (err) { /* ignore modal close errors */ }
      },
      refresh: function () {
        syncState(local, opts);
      },
      isOpen: function () {
        return !local.closed;
      },
      getPct: function () {
        return local.pct;
      }
    };

    const title = '像素小人重绘对比 · ' + (opts.name || '角色');
    const html = modalHtml(opts.name);
    let modalClose = null;

    modalClose = app.modal(title, html, function (bodyEl, close) {
      local.bindRan = true;
      local.closed = false;
      local.modalClose = close;
      const root = bodyEl && bodyEl.querySelector ? bodyEl.querySelector('.pc-modal') : null;
      if (!root) {
        local.closed = true;
        local.bindRan = false;
        try { close(); } catch (err) { /* ignore */ }
        return null;
      }
      const dialog = bodyEl && typeof bodyEl.closest === 'function' ? bodyEl.closest('.shell-dialog') : null;
      if (dialog && dialog.classList) dialog.classList.add('pc-dialog');
      if (bodyEl && bodyEl.classList) bodyEl.classList.add('pc-body');

      const el = {
        root: root,
        dialog: dialog,
        stage: root.querySelector('[data-pc-stage]'),
        canvas: root.querySelector('[data-pc-canvas]'),
        divider: root.querySelector('[data-pc-divider]'),
        pct: root.querySelector('.pc-pct'),
        oldLabel: root.querySelector('[data-pc-old-label]'),
        oldSub: root.querySelector('[data-pc-old-sub]'),
        newLabel: root.querySelector('[data-pc-new-label]'),
        newSub: root.querySelector('[data-pc-new-sub]'),
        loading: root.querySelector('[data-pc-loading]'),
        hint: root.querySelector('[data-pc-hint]'),
        alert: root.querySelector('[data-pc-alert]'),
        alertText: root.querySelector('[data-pc-alert-text]'),
        retry: root.querySelector('[data-pc-act="retry"]'),
        collapse: root.querySelector('[data-pc-act="collapse"]'),
        keep: root.querySelector('[data-pc-act="keep"]'),
        apply: root.querySelector('[data-pc-act="apply"]')
      };
      local.el = el;
      if (!el.stage || !el.canvas || !el.divider || !el.pct || !el.oldSub || !el.newSub || !el.loading ||
        !el.hint || !el.alert || !el.alertText || !el.retry || !el.collapse || !el.keep || !el.apply) {
        local.closed = true;
        local.bindRan = false;
        local.el = null;
        try { close(); } catch (err) { /* ignore */ }
        return null;
      }
      try {
        local.ctx = el.canvas.getContext ? el.canvas.getContext('2d') : null;
      } catch (err) {
        local.ctx = null;
      }
      if (!local.ctx) {
        local.closed = true;
        local.bindRan = false;
        local.el = null;
        try { close(); } catch (err) { /* ignore */ }
        return null;
      }

      let touchHandlers = null;

      function focusStage() {
        try { el.stage.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      }

      function pointFromClientX(ev) {
        let rect = null;
        try { rect = el.stage.getBoundingClientRect(); } catch (err) { rect = null; }
        if (!rect || !(rect.width > 0)) return;
        const layoutW = Number(el.stage.offsetWidth) > 0 ? Number(el.stage.offsetWidth) : rect.width;
        const viewScale = rect.width / layoutW;
        const border = (Number(el.stage.clientLeft) || 0) * viewScale;
        const innerW = (Number(el.stage.clientWidth) > 0 ? Number(el.stage.clientWidth) : layoutW) * viewScale;
        if (!(innerW > 0)) return;
        const ratio = clamp((ev.clientX - rect.left - border) / innerW, 0, 1);
        setPct(local, ratio * 100);
      }

      function onPointerDown(ev) {
        if (local.closed) return;
        if (ev.pointerType === 'mouse' && ev.button !== 0) return;
        const target = ev.target;
        if (target && typeof target.closest === 'function' && target.closest('button,a,input,textarea')) return;
        local.dragging = true;
        local.dragPointer = ev.pointerId;
        try { if (typeof el.stage.setPointerCapture === 'function') el.stage.setPointerCapture(ev.pointerId); } catch (err) { /* ignore */ }
        pointFromClientX(ev);
        focusStage();
        if (typeof ev.preventDefault === 'function') ev.preventDefault();
      }

      function onPointerMove(ev) {
        if (!local.dragging || local.closed) return;
        if (local.dragPointer !== null && local.dragPointer !== undefined && ev.pointerId !== local.dragPointer) return;
        pointFromClientX(ev);
        if (typeof ev.preventDefault === 'function') ev.preventDefault();
      }

      function onPointerEnd(ev) {
        if (!local.dragging) return;
        if (local.dragPointer !== null && local.dragPointer !== undefined && ev.pointerId !== local.dragPointer) return;
        local.dragging = false;
        local.dragPointer = null;
      }

      function onLostPointerCapture(ev) {
        if (!local.dragging) return;
        if (local.dragPointer !== null && local.dragPointer !== undefined && ev.pointerId !== local.dragPointer) return;
        local.dragging = false;
        local.dragPointer = null;
      }

      function onWindowBlur() {
        local.dragging = false;
        local.dragPointer = null;
      }

      function onKeyDown(ev) {
        if (local.closed) return;
        const key = ev.key;
        const step = ev.shiftKey ? 10 : 5;
        let next = null;
        if (key === 'ArrowLeft' || key === 'Left') next = local.pct - step;
        else if (key === 'ArrowRight' || key === 'Right') next = local.pct + step;
        else if (key === 'PageDown') next = local.pct - 10;
        else if (key === 'PageUp') next = local.pct + 10;
        else if (key === 'Home') next = 0;
        else if (key === 'End') next = 100;
        if (next === null) return;
        if (typeof ev.preventDefault === 'function') ev.preventDefault();
        if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
        setPct(local, next);
      }

      function onClick(ev) {
        if (local.closed) return;
        const target = ev.target && typeof ev.target.closest === 'function' ? ev.target.closest('[data-pc-act]') : null;
        if (!target || !root.contains(target) || target.disabled) return;
        const act = target.getAttribute('data-pc-act');
        if (act === 'collapse') {
          if (typeof ev.preventDefault === 'function') ev.preventDefault();
          controller.close();
        } else if (act === 'view-old') {
          setPct(local, 100);
          focusStage();
        } else if (act === 'view-new') {
          setPct(local, 0);
          focusStage();
        } else if (act === 'retry') {
          if (local.oldStatus === 'error' && local.oldKind !== 'missing') loadOld(local, opts);
          if (local.newStatus === 'error') loadNew(local, opts);
        } else if (act === 'keep' || act === 'apply') {
          if (typeof ev.preventDefault === 'function') ev.preventDefault();
          runAction(local, opts, act, controller);
        }
      }

      if (el.stage.addEventListener) {
        el.stage.addEventListener('pointerdown', onPointerDown);
        el.stage.addEventListener('keydown', onKeyDown);
        el.stage.addEventListener('lostpointercapture', onLostPointerCapture);
      }
      if (root.addEventListener) root.addEventListener('click', onClick);
      if (window.addEventListener) {
        window.addEventListener('pointermove', onPointerMove, { passive: false });
        window.addEventListener('pointerup', onPointerEnd, { passive: true });
        window.addEventListener('pointercancel', onPointerEnd, { passive: true });
        window.addEventListener('blur', onWindowBlur);
      }
      if (typeof window.PointerEvent === 'undefined' && el.stage.addEventListener) {
        const onTouchStart = function (ev) {
          if (local.closed || !ev.touches || !ev.touches.length) return;
          local.dragging = true;
          local.dragPointer = null;
          pointFromClientX(ev.touches[0]);
          if (typeof ev.preventDefault === 'function') ev.preventDefault();
        };
        const onTouchMove = function (ev) {
          if (!local.dragging || local.closed || !ev.touches || !ev.touches.length) return;
          pointFromClientX(ev.touches[0]);
          if (typeof ev.preventDefault === 'function') ev.preventDefault();
        };
        const onTouchEnd = function () {
          local.dragging = false;
          local.dragPointer = null;
        };
        touchHandlers = { start: onTouchStart, move: onTouchMove, end: onTouchEnd };
        el.stage.addEventListener('touchstart', onTouchStart, { passive: false });
        el.stage.addEventListener('touchmove', onTouchMove, { passive: false });
        el.stage.addEventListener('touchend', onTouchEnd, { passive: true });
        el.stage.addEventListener('touchcancel', onTouchEnd, { passive: true });
      }

      const cleanup = function () {
        if (local.closed || local.cleanup === null) return;
        local.closed = true;
        local.bindRan = false;
        local.cleanup = null;
        local.dragging = false;
        local.dragPointer = null;
        local.oldSeq += 1;
        local.newSeq += 1;
        local.actionBusy = '';
        try { if (root.removeEventListener) root.removeEventListener('click', onClick); } catch (err) { /* ignore */ }
        try {
          if (el.stage.removeEventListener) {
            el.stage.removeEventListener('pointerdown', onPointerDown);
            el.stage.removeEventListener('keydown', onKeyDown);
            el.stage.removeEventListener('lostpointercapture', onLostPointerCapture);
          }
        } catch (err) { /* ignore */ }
        try {
          if (window.removeEventListener) {
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerEnd);
            window.removeEventListener('pointercancel', onPointerEnd);
            window.removeEventListener('blur', onWindowBlur);
          }
        } catch (err) { /* ignore */ }
        try {
          if (touchHandlers && el.stage.removeEventListener) {
            el.stage.removeEventListener('touchstart', touchHandlers.start);
            el.stage.removeEventListener('touchmove', touchHandlers.move);
            el.stage.removeEventListener('touchend', touchHandlers.end);
            el.stage.removeEventListener('touchcancel', touchHandlers.end);
          }
        } catch (err) { /* ignore */ }
        if (dialog && dialog.classList) dialog.classList.remove('pc-dialog');
        if (bodyEl && bodyEl.classList) bodyEl.classList.remove('pc-body');
        if (active === controller) active = null;
        if (typeof opts.onClosed === 'function') {
          try { opts.onClosed(controller); } catch (err) { /* ignore close callback errors */ }
        }
      };
      local.cleanup = cleanup;

      syncState(local, opts);
      syncImagesUi(local);
      renderComposite(local);
      applySliderUi(local);
      loadOld(local, opts);
      loadNew(local, opts);
      try { el.stage.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      return cleanup;
    }, 1060);

    if (!local.bindRan) {
      local.closed = true;
      return null;
    }
    local.modalClose = modalClose;
    active = controller;
    return controller;
  }

  W.PixelCompare = { open: open };
})();
