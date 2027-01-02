(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.StudioParts ||= {};

  W.StudioParts.generate = function createGenerate({ desk, edits, images, roster, pixels, paint, panels, options }) {
    const { a, hardBusy, play, reg, renderDesk, scrollDeskBottom, state, toast, trySave } = desk;
    const { atelier, cloneJson, errorText, esc, nameKey, renderAll } = edits;
    const { hostOnline, normalizeReceipt, offlineError, safeHostUrl } = images;
    const {
      buildEditsWithMode, editEntryHasAny, editEntryWithModes, editHasMode,
      ensureSelection, findChar, isLockedMode
    } = roster;
    const { closePixelCompare, refreshPixelCompare } = pixels;
    const { paintForRequest } = paint;
    const { renderGallery, renderHeaderStatus, restoreTargetText } = panels;
    const { ALL_MODES, MODE_LABEL, opPending } = options;

    async function handleGenerate() {
      if (hardBusy()) return;
      if (state.loadingPeople) {
        toast('邻舍角色读取中，请稍候');
        return;
      }
      if (state.preview) {
        toast('请先确认或放弃当前预览');
        return;
      }
      const ch = ensureSelection();
      if (!ch) return;
      const mode = ALL_MODES.indexOf(state.genMode) >= 0 ? state.genMode : 'normal';
      if (!hostOnline()) {
        state.error = offlineError('连接 ComfyUI 重绘');
        state.errorTitle = '无法重绘';
        renderHeaderStatus();
        renderDesk();
        scrollDeskBottom();
        toast('当前离线，画册仍可正常浏览');
        return;
      }
      const host = W.Host;
      if (!host || typeof host.image !== 'function') {
        state.error = 'ComfyUI 重绘接口不可用，画册仍可正常浏览。';
        state.errorTitle = '无法重绘';
        renderDesk();
        scrollDeskBottom();
        toast('ComfyUI 重绘接口不可用');
        return;
      }
      const paint = paintForRequest();
      if (!paint.ok) {
        state.error = paint.message;
        state.errorTitle = '端口不合法';
        renderDesk();
        const portEl = reg.dbody.querySelector('input[data-paint="port"]');
        if (portEl && typeof portEl.focus === 'function') {
          try { portEl.focus(); } catch (e) { /* focus is optional */ }
        }
        toast('端口不合法，请填写 1024–65535 之间的整数');
        return;
      }

      let req;
      try {
        req = atelier.request(ch, mode);
      } catch (reqErr) {
        state.error = errorText(reqErr, '外观词或绘图设置尚未就绪，请检查后再生成。');
        state.errorTitle = '无法生成';
        renderDesk();
        scrollDeskBottom();
        toast('无法生成，请查看重绘工坊提示');
        return;
      }
      if (!req || typeof req.prompt !== 'string' || !req.prompt.trim()) {
        state.error = '外观词为空，请补全外观描述后再生成。';
        state.errorTitle = '无法生成';
        renderDesk();
        scrollDeskBottom();
        toast('外观词为空，无法生成');
        return;
      }

      const lockedMode = isLockedMode(ch.name, mode);
      const token = ++state.reqToken;
      const target = { name: ch.name, mode: mode, paintMode: paint.mode };
      state.generating = true;
      state.error = '';
      state.errorTitle = '';
      play('tap');
      renderDesk();

      let phase = 'image';
      try {
        const raw = await host.image(a.profile, a.r || null, req.prompt, req.negative, mode, {
          loras: req.loras,
          seed: req.seed,
          receipt: true
        });
        if (!state.alive || token !== state.reqToken) return;
        const receipt = normalizeReceipt(raw, req.seed);
        const safeUrl = safeHostUrl(receipt.url);
        if (!safeUrl) throw new Error('生成结果未返回有效的图片地址。');
        receipt.url = safeUrl;
        try {
          if (atelier && typeof atelier.receipt === 'function') atelier.receipt(ch, receipt);
        } catch (receiptErr) { /* receipt display must not block the generated image */ }
        if (mode === 'pixel') {
          phase = 'pixel';
          const pixel = W.Pixel;
          if (!pixel || typeof pixel.load !== 'function') throw new Error('像素小人组件不可用，原画未改变，请稍后重试。');
          const loaded = await pixel.load(safeUrl);
          if (!state.alive || token !== state.reqToken) return;
          if (loaded === false || loaded === null || (loaded && typeof loaded === 'object' && loaded.ok === false)) {
            throw new Error('像素图加载失败，原画未改变，请重新生成。');
          }
        }
        state.generating = false;
        state.error = '';
        state.errorTitle = '';
        state.preview = {
          name: target.name,
          mode: target.mode,
          url: safeUrl,
          error: '',
          pixelReady: mode !== 'pixel',
          paintMode: target.paintMode,
          mountToken: 0,
          mountFailed: false,
          readyCueDone: false,
          readyCuePending: false,
          compareAutoOpened: false
        };
        if (mode !== 'pixel') renderGallery();
        renderDesk();
        scrollDeskBottom();
        if (mode === 'pixel' && state.preview && state.preview.mountFailed) {
          return;
        }
        play('choose');
        if (mode === 'pixel') {
          // 抠图进行中已有状态提示，不再额外弹 toast，避免短暂盖住对比弹窗。
        } else if (lockedMode) {
          toast('已生成' + MODE_LABEL[mode] + '图；未解锁仅封存，不显示预览');
        } else if (target.paintMode === 'host') {
          toast('重绘完成，已归档到邻舍相册；请预览并确认使用');
        } else {
          toast('重绘完成，成片随游戏存档；请预览并确认使用');
        }
      } catch (err) {
        if (!state.alive || token !== state.reqToken) return;
        state.generating = false;
        state.error = errorText(err, phase === 'pixel' ? '像素处理失败，原画未改变，请重试。' : '重绘失败，请检查 ComfyUI 配置后重试。');
        state.errorTitle = phase === 'pixel' ? '像素处理失败' : '重绘失败';
        renderHeaderStatus();
        renderDesk();
        scrollDeskBottom();
        toast(phase === 'pixel' ? '像素处理失败，原画未改变' : '重绘失败，请查看重绘工坊提示');
      }
    }

    async function handleApplyPreview() {
      if (state.saving || state.generating || opPending()) return;
      const pending = state.preview;
      if (!pending) return;
      const target = findChar(pending.name);
      if (!target) {
        state.preview = null;
        closePixelCompare();
        state.error = '目标角色已不在画册中，本次预览已取消。';
        state.errorTitle = '无法应用';
        renderAll();
        scrollDeskBottom();
        toast('目标角色已不在画册中');
        return;
      }
      if (pending.mode === 'pixel' && !pending.pixelReady) {
        pending.error = '像素透明抠图尚未完成，暂不能应用；原画未改变。';
        renderDesk();
        scrollDeskBottom();
        return;
      }

      const sealedNow = pending.mode !== 'pixel' && isLockedMode(target.name, pending.mode);
      state.saving = true;
      pending.error = '';
      play('tap');
      renderDesk();
      refreshPixelCompare();

      const profile = a.profile;
      const prevEdits = cloneJson(Array.isArray(profile.edits) ? profile.edits : []);
      profile.edits = buildEditsWithMode(profile.edits, target.name, pending.mode, pending.url);

      const saved = await trySave();
      if (!saved.ok) {
        profile.edits = prevEdits;
        state.saving = false;
        pending.error = (saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '预览尚未应用，请检查存档连接后重试。';
        if (!state.alive) return;
        renderAll();
        scrollDeskBottom();
        refreshPixelCompare();
        toast('应用失败：存档未保存');
        return;
      }

      state.saving = false;
      if (!state.alive) return;
      state.preview = null;
      closePixelCompare();
      state.error = '';
      state.errorTitle = '';
      if (state.sel === target.name) {
        state.mode = pending.mode;
        state.genMode = pending.mode;
      }
      play('merge');
      renderAll();
      scrollDeskBottom();
      toast(pending.mode === 'pixel'
        ? '已将「' + esc(target.name) + '」的像素小人应用并保存，上战场自动使用'
        : (sealedNow
          ? '已将「' + esc(target.name) + '」的' + MODE_LABEL[pending.mode] + '图封存并保存，战斗中达到该档位时使用'
          : '已将「' + esc(target.name) + '」的' + MODE_LABEL[pending.mode] + '重绘应用并保存'));
    }

    function handleDiscardPreview() {
      if (state.saving || state.generating || opPending()) return;
      if (!state.preview) return;
      state.preview = null;
      closePixelCompare();
      play('drop');
      renderGallery();
      renderDesk();
      scrollDeskBottom();
      toast('已放弃本次预览，当前立绘未改变');
    }

    async function handleRestore(modeArg) {
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      const ch = ensureSelection();
      if (!ch) return;
      const mode = ALL_MODES.indexOf(modeArg) >= 0 ? modeArg : 'normal';
      if (!editHasMode(ch.name, mode)) {
        toast('当前形态没有可恢复的重绘覆盖');
        return;
      }
      const targetModeText = restoreTargetText(mode, ch);
      let confirmed = false;
      try {
        confirmed = await a.confirm(
          mode === 'pixel' ? '恢复备用像素外形' : '恢复默认立绘',
          '将移除「' + esc(ch.name) + '」的' + MODE_LABEL[mode] + '覆盖，恢复为' + targetModeText + '；不会影响其他形态的覆盖。已生成的图片不会被删除。',
          mode === 'pixel' ? '恢复备用' : '恢复默认'
        );
      } catch (e) {
        confirmed = false;
      }
      if (!state.alive || !confirmed) return;
      if (hardBusy()) return;
      const target = findChar(ch.name);
      if (!target || !editHasMode(target.name, mode)) return;

      state.saving = true;
      state.error = '';
      state.errorTitle = '';
      play('tap');
      renderDesk();

      const profile = a.profile;
      const prevEdits = cloneJson(Array.isArray(profile.edits) ? profile.edits : []);
      const current = Array.isArray(profile.edits) ? profile.edits : [];
      const next = [];
      let handled = false;
      current.forEach(function (entry) {
        if (entry && typeof entry.name === 'string' && nameKey(entry.name) === nameKey(target.name)) {
          if (handled) return;
          handled = true;
          const copy = editEntryWithModes(target.name, entry);
          copy[mode] = '';
          if (editEntryHasAny(copy)) next.push(copy);
        } else if (entry) {
          next.push(entry);
        }
      });
      profile.edits = next;

      const saved = await trySave();
      if (!saved.ok) {
        profile.edits = prevEdits;
        state.saving = false;
        if (!state.alive) return;
        state.error = (saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '未能恢复默认/备用外观，请重试。';
        state.errorTitle = '恢复失败';
        renderAll();
        scrollDeskBottom();
        toast('恢复失败：存档未保存');
        return;
      }

      state.saving = false;
      if (!state.alive) return;
      state.error = '';
      state.errorTitle = '';
      play('switch');
      renderAll();
      scrollDeskBottom();
      toast(mode === 'pixel'
        ? '已恢复「' + esc(target.name) + '」的像素小人备用外形'
        : '已恢复「' + esc(target.name) + '」的' + MODE_LABEL[mode] + '默认立绘');
    }

    return { handleApplyPreview, handleDiscardPreview, handleGenerate, handleRestore };
  };
})();
