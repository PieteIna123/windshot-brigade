(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.StudioParts ||= {};

  W.StudioParts.pixels = function createPixels({ desk, roster, options }) {
    const { a, hardBusy, reg, renderDesk, scrollDeskBottom, state, toast } = desk;
    const { ensureSelection, findChar, isLockedMode } = roster;
    const {
      handleApplyPreview, handleDiscardPreview, renderGallery, clampLook,
      rawErrorMessage
    } = options;

    let pixelCompare = null;
    let pixelCompareFor = null;
    let pixelCompareSeq = 0;
    let pixelCompareAutoTimer = null;
    let pixelCompareAutoTries = 0;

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

    function prefersReducedMotion() {
      try {
        const view = typeof window !== 'undefined' ? window : globalThis;
        return !!(view && typeof view.matchMedia === 'function' && view.matchMedia('(prefers-reduced-motion: reduce)').matches);
      } catch (e) {
        return false;
      }
    }

    function isPixelCueVisible(p) {
      if (!p || p.mode !== 'pixel' || !p.pixelReady || p.mountFailed || p.error) return false;
      return !state.saving && !state.generating && !state.loadingPeople && !hardBusy();
    }

    function applyPixelReadyCue(p) {
      if (!state.alive || !p || state.preview !== p || state.tab !== 'redraw') return false;
      if (p.readyCueDone || !p.readyCuePending || !isPixelCueVisible(p)) return false;
      const btn = reg.dbody.querySelector('[data-action="apply-preview"]');
      if (!btn || btn.disabled) return false;
      p.readyCuePending = false;
      p.readyCueDone = true;
      if (btn.classList) btn.classList.add('is-pixel-ready');
      if (!prefersReducedMotion() && btn.classList) btn.classList.add('is-pixel-ready-shake');
      return true;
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
      const compareBtn = reg.dbody.querySelector('[data-role="pixel-compare-reopen"]');
      if (compareBtn) {
        const showCompare = !!p.pixelReady && !p.mountFailed;
        if (showCompare) compareBtn.removeAttribute('hidden');
        else compareBtn.setAttribute('hidden', '');
        compareBtn.disabled = hardBusy() || !showCompare;
      }
      applyPixelReadyCue(p);
      if (p.pixelReady && state.alive && state.mode === 'pixel' && state.sel === p.name) renderGallery();
      if (p.pixelReady) autoOpenPixelCompare(p);
    }

    function finishPixelPreviewFailure(p, message) {
      if (p.mountFailed) return;
      p.readyCuePending = false;
      p.pixelReady = false;
      p.mountFailed = true;
      p.error = message;
      if (!state.alive || state.preview !== p) return;
      closePixelCompare();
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
        p.readyCuePending = !p.readyCueDone;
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

    function pixelCompareOldInfo(p) {
      const ch = findChar(p && p.name);
      if (!ch) {
        return { ok: false, error: '当前角色已不在画册中，无法读取原图像素。', oldUrl: '', look: 0, kind: 'missing' };
      }
      const pixel = W.Pixel;
      if (!pixel || typeof pixel.url !== 'function') {
        return { ok: false, error: '像素组件不可用，无法确认当前已应用的原图像素。', oldUrl: '', look: ch.look, kind: 'missing' };
      }
      let oldUrl = '';
      try {
        const value = pixel.url(ch.name);
        if (typeof value !== 'string') {
          return { ok: false, error: '当前已应用像素地址异常，无法显示原图。', oldUrl: '', look: ch.look, kind: 'missing' };
        }
        oldUrl = value.trim();
      } catch (e) {
        return { ok: false, error: '读取当前已应用像素地址失败，无法显示原图。', oldUrl: '', look: ch.look, kind: 'missing' };
      }
      return {
        ok: true,
        error: '',
        oldUrl: oldUrl,
        look: ch.look,
        kind: oldUrl ? 'custom' : 'builtin'
      };
    }

    function pixelComparePopupOpen() {
      try {
        return !!(a && typeof a.paused === 'function' && a.paused());
      } catch (e) {
        return false;
      }
    }

    function clearPixelCompareAutoTimer() {
      if (pixelCompareAutoTimer !== null) {
        try { clearTimeout(pixelCompareAutoTimer); } catch (e) { /* ignore */ }
        pixelCompareAutoTimer = null;
      }
      pixelCompareAutoTries = 0;
    }

    function autoOpenPixelCompare(p) {
      if (!state.alive || !p || state.preview !== p || p.mode !== 'pixel' || !p.pixelReady || p.mountFailed || p.compareAutoOpened) {
        if (pixelCompareAutoTimer !== null) {
          try { clearTimeout(pixelCompareAutoTimer); } catch (e) { /* ignore */ }
          pixelCompareAutoTimer = null;
        }
        pixelCompareAutoTries = 0;
        return false;
      }
      if (state.tab !== 'redraw') {
        if (pixelCompareAutoTimer !== null) {
          try { clearTimeout(pixelCompareAutoTimer); } catch (e) { /* ignore */ }
          pixelCompareAutoTimer = null;
        }
        pixelCompareAutoTries = 0;
        return false;
      }
      if (hardBusy() || pixelComparePopupOpen()) {
        if (pixelCompareAutoTimer === null) {
          const wait = pixelCompareAutoTries < 10 ? 300 : 800;
          pixelCompareAutoTimer = setTimeout(function () {
            pixelCompareAutoTimer = null;
            pixelCompareAutoTries += 1;
            if (state.alive) autoOpenPixelCompare(p);
          }, wait);
        }
        return false;
      }
      clearPixelCompareAutoTimer();
      return openPixelCompare(p, true);
    }

    function pixelCompareGetState(p) {
      const current = !!state.alive && !!p && state.preview === p && p.mode === 'pixel' &&
        !!p.pixelReady && !p.mountFailed;
      const busy = hardBusy();
      return {
        stale: !current,
        busy: busy,
        saving: !!state.saving,
        canApply: current && !busy && !!p.pixelReady && !p.mountFailed,
        canKeep: current && !busy,
        error: p && typeof p.error === 'string' ? p.error : ''
      };
    }

    function closePixelCompare() {
      pixelCompareSeq += 1;
      clearPixelCompareAutoTimer();
      const ctrl = pixelCompare;
      pixelCompare = null;
      pixelCompareFor = null;
      if (ctrl && typeof ctrl.close === 'function') {
        try { ctrl.close(); } catch (e) { /* ignore compare close errors */ }
      }
    }

    function refreshPixelCompare() {
      if (!pixelCompare) return;
      if (!pixelCompareFor || state.preview !== pixelCompareFor) {
        closePixelCompare();
        return;
      }
      try {
        if (typeof pixelCompare.refresh === 'function') pixelCompare.refresh();
      } catch (e) { /* ignore compare refresh errors */ }
    }

    function openPixelCompare(pArg, auto) {
      const p = pArg || state.preview;
      if (!state.alive || !p || state.preview !== p || p.mode !== 'pixel') return false;
      if (auto) {
        if (p.compareAutoOpened) return false;
        if (state.tab !== 'redraw' || hardBusy() || pixelComparePopupOpen()) return false;
        p.compareAutoOpened = true;
      }
      if (!p.pixelReady || p.mountFailed) {
        if (!auto) toast(p.error || '透明抠图尚未完成，请稍候');
        return false;
      }
      if (!auto && hardBusy()) {
        toast('当前操作进行中，请稍候');
        return false;
      }
      const api = W.PixelCompare;
      if (!api || typeof api.open !== 'function') {
        toast('像素对比窗口组件不可用，仍可在预览区确认使用');
        return false;
      }
      const info = pixelCompareOldInfo(p);
      closePixelCompare();
      const seq = ++pixelCompareSeq;
      let ctrl = null;
      try {
        ctrl = api.open(a, {
          name: p.name,
          look: info.look,
          oldKind: info.kind,
          oldUrl: info.oldUrl,
          oldError: info.ok ? '' : info.error,
          newUrl: p.url,
          getState: function () { return pixelCompareGetState(p); },
          onKeepOriginal: function () { handleDiscardPreview(); },
          onApplyNew: function () { return handleApplyPreview(); },
          onClosed: function () {
            if (pixelCompare && pixelCompare._studioSeq === seq) {
              pixelCompare = null;
              pixelCompareFor = null;
            }
          }
        });
      } catch (e) {
        ctrl = null;
      }
      if (!ctrl) {
        toast(auto ? '无法打开像素对比窗口，仍可在预览区确认使用' : '无法打开像素对比窗口，请稍后重试');
        return false;
      }
      try { ctrl._studioSeq = seq; } catch (e) { /* optional marker */ }
      pixelCompare = ctrl;
      pixelCompareFor = p;
      refreshPixelCompare();
      return true;
    }

    function handlePixelCompareOpen() {
      const p = state.preview;
      if (!p || p.mode !== 'pixel') return;
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      if (!p.pixelReady || p.mountFailed) {
        toast(p.error || '透明抠图尚未完成，请稍候');
        return;
      }
      p.compareAutoOpened = true;
      openPixelCompare(p, false);
    }

    return {
      mountGalleryPixel, pendingForGallery, closePixelCompare, refreshPixelCompare,
      mountDeskPixels, applyPixelReadyCue, autoOpenPixelCompare,
      handlePixelCompareOpen
    };
  };
})();
