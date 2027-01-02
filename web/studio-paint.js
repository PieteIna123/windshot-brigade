(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.StudioParts ||= {};

  W.StudioParts.paint = function createPaint(desk, options) {
    const { a, hardBusy, play, reg, renderDesk, scrollDeskBottom, state, toast, trySave } = desk;
    const {
      DEFAULT_PAINT_PORT, PAINT_MODES, PAINT_PORT_MAX, PAINT_PORT_MIN, esc,
      normalizePaintMode, parsePaintPort
    } = options;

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

    return {
      paintBlockHtml, paintView, paintForRequest, handlePaintPortInput,
      handlePaintMode, handlePaintPortCommit, initPaintProfile
    };
  };
})();
