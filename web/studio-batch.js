(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.StudioParts ||= {};

  W.StudioParts.batch = function createBatch({ desk, edits, images, roster, paint, panels, options }) {
    const { a, hardBusy, play, reg, renderDesk, scrollDeskBottom, state, toast, trySave } = desk;
    const { atelier, cloneJson, errorText, esc, renderAll } = edits;
    const { hostOnline, normalizeReceipt, offlineError, safeHostUrl } = images;
    const {
      allMissingJobs, buildEditsWithMode, ensureSelection, findChar, hasModeImage,
      isLockedMode, missingWearModes
    } = roster;
    const { paintForRequest } = paint;
    const { renderHeaderStatus } = panels;
    const { MODE_LABEL, WEAR_FILL_MODES } = options;

    async function runBatchAll(batch) {
      const token = batch.token;
      const host = W.Host;
      try {
        for (let i = 0; i < batch.jobs.length; i += 1) {
          if (!state.alive || token !== state.batchToken) return;
          if (batch.stopRequested) break;
          const job = batch.jobs[i];
          const target = findChar(job.name);
          if (!target) throw new Error('「' + job.name + '」已不在画册中，已停止补齐。');
          if (hasModeImage(target, job.mode)) continue;
          batch.current = job.name + ' · ' + (MODE_LABEL[job.mode] || job.mode);
          batch.index = i + 1;
          renderDesk();
          scrollDeskBottom();
          let req;
          try {
            req = atelier.request(target, job.mode);
          } catch (reqErr) {
            throw new Error('「' + job.name + ' · ' + (MODE_LABEL[job.mode] || job.mode) + '」准备失败：' + errorText(reqErr, '外观词或绘图设置尚未就绪'));
          }
          if (!req || typeof req.prompt !== 'string' || !req.prompt.trim()) {
            throw new Error('「' + job.name + '」外观词为空，已停止补齐。');
          }
          const raw = await host.image(a.profile, a.r || null, req.prompt, req.negative, job.mode, {
            loras: req.loras,
            seed: req.seed,
            receipt: true
          });
          if (!state.alive || token !== state.batchToken) return;
          const receipt = normalizeReceipt(raw, req.seed);
          const safeUrl = safeHostUrl(receipt.url);
          if (!safeUrl) throw new Error('生成结果未返回有效的图片地址，已停止补齐。');
          receipt.url = safeUrl;
          try {
            if (atelier && typeof atelier.receipt === 'function') atelier.receipt(target, receipt);
          } catch (receiptErr) { /* receipt display must not block saving */ }
          if (job.mode === 'pixel' && W.Pixel && typeof W.Pixel.load === 'function') {
            let pixelOk = false;
            try { pixelOk = !!(await W.Pixel.load(safeUrl)); } catch (pixErr) { pixelOk = false; }
            if (!state.alive || token !== state.batchToken) return;
            if (!pixelOk) throw new Error('「' + job.name + '」像素图加载失败，原像素未改变，已停止补齐。');
          }
          const now = findChar(job.name);
          if (!now) throw new Error('「' + job.name + '」已不在画册中，已停止补齐。');
          const profile = a.profile;
          const prevEdits = cloneJson(Array.isArray(profile.edits) ? profile.edits : []);
          profile.edits = buildEditsWithMode(profile.edits, now.name, job.mode, safeUrl);
          state.saving = true;
          let saved;
          try {
            saved = await trySave();
          } catch (saveErr) {
            saved = { ok: false, msg: errorText(saveErr, '') };
          } finally {
            state.saving = false;
          }
          if (!saved.ok) {
            profile.edits = prevEdits;
            throw new Error((saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '当前张未写入，此前已保存的图不受影响。');
          }
          if (!state.alive || token !== state.batchToken) return;
          batch.saved += 1;
        }

        if (!state.alive || token !== state.batchToken) return;
        const stoppedEarly = batch.stopRequested && batch.saved < batch.total;
        state.generating = false;
        state.batch = null;
        state.error = '';
        state.errorTitle = '';
        play('merge');
        renderHeaderStatus();
        renderAll();
        scrollDeskBottom();
        if (!state.alive) return;
        toast(stoppedEarly
          ? '已停止补齐缺失立绘：本次保存 ' + batch.saved + '/' + batch.total + ' 张，可稍后重试'
          : '已补齐缺失立绘 ' + batch.saved + ' 张并保存');
      } catch (err) {
        if (token !== state.batchToken) return;
        state.generating = false;
        state.batch = null;
        if (!state.alive) return;
        state.error = errorText(err, '一键补齐中断，已保存的图不受影响，可稍后重试。');
        state.errorTitle = '一键补齐未完成';
        renderHeaderStatus();
        renderAll();
        scrollDeskBottom();
        if (!state.alive) return;
        toast('一键补齐中断，已保存 ' + batch.saved + ' 张，可稍后重试');
      }
    }

    async function handleBatchAll() {
      if (hardBusy()) { toast('当前操作进行中，请稍候'); return; }
      if (state.preview) { toast('请先确认或放弃当前预览'); return; }
      const jobs = allMissingJobs();
      if (!jobs.length) { toast('画册里所有角色的立绘都已齐全'); return; }
      if (!hostOnline()) {
        state.error = offlineError('连接 ComfyUI 一键补齐立绘');
        state.errorTitle = '无法补齐缺失立绘';
        renderHeaderStatus();
        renderDesk();
        scrollDeskBottom();
        toast('当前离线，画册仍可正常浏览');
        return;
      }
      const host = W.Host;
      if (!host || typeof host.image !== 'function') {
        state.error = 'ComfyUI 重绘接口不可用，画册仍可正常浏览。';
        state.errorTitle = '无法补齐缺失立绘';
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
        toast('端口不合法，请填写 1024–65535 之间的整数');
        return;
      }
      const names = [];
      const seen = {};
      jobs.forEach(function (job) {
        if (!seen[job.name]) { seen[job.name] = true; names.push(job.name); }
      });
      const skipped = [];
      let usableJobs = jobs;
      if (atelier && typeof atelier.prepare === 'function' && typeof atelier.check === 'function') {
        state.saving = true;
        try {
          for (let i = 0; i < names.length; i += 1) {
            const ch = findChar(names[i]);
            if (!ch) { skipped.push(names[i] + '（已不在画册中）'); continue; }
            try { await atelier.prepare(ch); } catch (prepErr) { /* 读取失败留给 check 判定 */ }
            if (!state.alive) return;
          }
          const readyNames = {};
          for (let i = 0; i < names.length; i += 1) {
            const ch = findChar(names[i]);
            if (!ch) continue;
            let firstMode = 'normal';
            for (let j = 0; j < jobs.length; j += 1) {
              if (jobs[j].name === names[i]) { firstMode = jobs[j].mode; break; }
            }
            const verdict = atelier.check(ch, firstMode);
            if (verdict && verdict.ok) readyNames[names[i]] = true;
            else skipped.push(names[i] + '（' + ((verdict && verdict.reason) || '外观词或绘图设置尚未就绪') + '）');
          }
          usableJobs = jobs.filter(function (job) { return readyNames[job.name] === true; });
        } finally {
          state.saving = false;
        }
        if (!state.alive) return;
      }
      if (!usableJobs.length) {
        state.error = '以下角色暂不能补齐：' + skipped.join('；') + '。请先填写外观词或修正设置后重试。';
        state.errorTitle = '无法补齐缺失立绘';
        renderDesk();
        scrollDeskBottom();
        toast('没有可补齐的立绘，请先填写外观词或修正设置');
        return;
      }
      const labels = Array.from(new Set(usableJobs.map(job => MODE_LABEL[job.mode] || job.mode))).join('、');
      let message = '将检查画册里 ' + names.length + ' 位角色，为缺失的立绘档位逐张生成并保存，共 ' + usableJobs.length + ' 张（' + labels + '）。不会覆盖已有立绘，未解锁档位仅封存、不显示预览图；点「停止后续」后会在完成当前张时停止。是否继续？';
      if (skipped.length) {
        message += ' 以下 ' + skipped.length + ' 位暂不能补齐，将跳过：' + skipped.slice(0, 6).join('；') + (skipped.length > 6 ? '…' : '') + '。';
      }
      let confirmed = false;
      try {
        confirmed = await a.confirm('一键补齐缺失立绘', message, '开始补齐（' + usableJobs.length + ' 张）');
      } catch (e) {
        confirmed = false;
      }
      if (!state.alive) return;
      if (!confirmed) return;
      if (hardBusy()) { toast('当前操作进行中，请稍候'); return; }
      state.tab = 'redraw';
      state.error = '';
      state.errorTitle = '';
      const batch = {
        token: ++state.batchToken,
        all: true,
        jobs: usableJobs,
        current: usableJobs[0].name + ' · ' + (MODE_LABEL[usableJobs[0].mode] || usableJobs[0].mode),
        index: 1,
        total: usableJobs.length,
        saved: 0,
        stopRequested: false,
        active: true,
        overwrite: false
      };
      state.batch = batch;
      state.generating = true;
      play('tap');
      renderHeaderStatus();
      renderAll();
      scrollDeskBottom();
      runBatchAll(batch);
    }

    function handleBatchStop() {
      if (!state.batch || !state.batch.active || state.batch.stopRequested) return;
      state.batch.stopRequested = true;
      play('tap');
      renderDesk();
      scrollDeskBottom();
      toast('将在当前这一张完成后停止后续');
    }

    async function runBatch(batch) {
      const token = batch.token;
      const name = batch.name;
      const host = W.Host;
      try {
        for (let i = 0; i < batch.modes.length; i += 1) {
          if (!state.alive || token !== state.batchToken) return;
          if (batch.stopRequested) break;
          const mode = batch.modes[i];
          const target = findChar(name);
          if (!target) throw new Error('目标角色已不在画册中，补齐已停止。');
          if (!batch.overwrite && missingWearModes(target).indexOf(mode) < 0) continue;
          batch.current = mode;
          batch.index = i + 1;
          renderDesk();
          scrollDeskBottom();

          let req;
          try {
            req = atelier.request(target, mode);
          } catch (reqErr) {
            throw new Error(errorText(reqErr, '外观词或绘图设置尚未就绪，无法补齐战损。'));
          }
          if (!req || typeof req.prompt !== 'string' || !req.prompt.trim()) {
            throw new Error('外观词为空，无法补齐战损。');
          }
          const seedToUse = batch.seed > 0 ? batch.seed : req.seed;
          let raw;
          try {
            raw = await host.image(a.profile, a.r || null, req.prompt, req.negative, mode, {
              loras: req.loras,
              seed: seedToUse,
              receipt: true
            });
          } catch (imgErr) {
            throw new Error(errorText(imgErr, '生成失败，已停止补齐。'));
          }
          if (!state.alive || token !== state.batchToken) return;
          const receipt = normalizeReceipt(raw, seedToUse);
          const safeUrl = safeHostUrl(receipt.url);
          if (!safeUrl) throw new Error('生成结果未返回有效的图片地址，已停止补齐。');
          receipt.url = safeUrl;
          if (!(batch.seed > 0) && receipt.seed > 0) batch.seed = receipt.seed;
          try {
            if (atelier && typeof atelier.receipt === 'function') atelier.receipt(target, receipt);
          } catch (receiptErr) { /* receipt display must not block saving */ }

          const now = findChar(name);
          if (!now) throw new Error('目标角色已不在画册中，补齐已停止。');
          const profile = a.profile;
          const prevEdits = cloneJson(Array.isArray(profile.edits) ? profile.edits : []);
          profile.edits = buildEditsWithMode(profile.edits, now.name, mode, safeUrl);
          state.saving = true;
          let saved;
          try {
            saved = await trySave();
          } catch (saveErr) {
            saved = { ok: false, msg: errorText(saveErr, '') };
          } finally {
            state.saving = false;
          }
          if (!saved.ok) {
            profile.edits = prevEdits;
            throw new Error((saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '当前张未写入，此前已保存的图不受影响。');
          }
          if (!state.alive || token !== state.batchToken) return;
          batch.saved += 1;
        }

        if (!state.alive || token !== state.batchToken) return;
        const stoppedEarly = batch.stopRequested && batch.saved < batch.total;
        state.generating = false;
        state.batch = null;
        state.error = '';
        state.errorTitle = '';
        play('merge');
        renderHeaderStatus();
        renderAll();
        scrollDeskBottom();
        if (!state.alive) return;
        const verb = batch.overwrite ? '重绘' : '补齐';
        toast(stoppedEarly
          ? '已停止' + verb + '：本次保存 ' + batch.saved + '/' + batch.total + ' 张，可稍后重试'
          : '已' + verb + '「' + esc(name) + '」战损图 ' + batch.saved + ' 张并保存');
      } catch (err) {
        if (token !== state.batchToken) return;
        state.generating = false;
        state.batch = null;
        if (!state.alive) return;
        state.error = errorText(err, '补齐战损失败，已保存的图不受影响，可稍后重试。');
        state.errorTitle = '补齐战损未完成';
        renderHeaderStatus();
        renderAll();
        scrollDeskBottom();
        toast('补齐战损中断，已保存 ' + batch.saved + ' 张，可稍后重试');
      }
    }

    async function handleBatchWear() {
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      if (state.preview) {
        toast('请先确认或放弃当前预览');
        return;
      }
      const ch = ensureSelection();
      if (!ch) return;
      const missing = missingWearModes(ch);
      if (!missing.length) {
        toast('「' + esc(ch.name) + '」四张战损图已齐全，无需补齐');
        return;
      }
      if (!hostOnline()) {
        state.error = offlineError('连接 ComfyUI 补齐战损');
        state.errorTitle = '无法补齐战损';
        renderHeaderStatus();
        renderDesk();
        scrollDeskBottom();
        toast('当前离线，画册仍可正常浏览');
        return;
      }
      const host = W.Host;
      if (!host || typeof host.image !== 'function') {
        state.error = 'ComfyUI 重绘接口不可用，画册仍可正常浏览。';
        state.errorTitle = '无法补齐战损';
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

      const name = ch.name;
      const labels = missing.map(function (m) { return MODE_LABEL[m] || m; }).join('、');
      const lockCount = missing.filter(function (m) { return isLockedMode(name, m); }).length;
      let message = '将为「' + esc(name) + '」补齐 ' + missing.length + ' 张战损图（' + esc(labels) + '）；已有档位不覆盖。';
      if (lockCount > 0) {
        message += '其中 ' + lockCount + ' 档未解锁：生成后仅封存，不预览，也不提前解锁图鉴。';
      }
      message += '将逐张生成并保存，可随时停止；失败会保留已存图片，重试自动跳过已有档位。';

      let confirmed = false;
      try {
        confirmed = await a.confirm('补齐战损', message, '开始补齐（' + missing.length + ' 张）');
      } catch (e) {
        confirmed = false;
      }
      if (!state.alive || !confirmed) return;
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      if (state.preview) {
        toast('请先确认或放弃当前预览');
        return;
      }
      const target = findChar(name);
      if (!target) return;
      const freshMissing = missingWearModes(target);
      if (!freshMissing.length) {
        toast('四张战损图已齐全，无需补齐');
        return;
      }

      const token = ++state.batchToken;
      const batch = {
        token: token,
        name: target.name,
        modes: freshMissing,
        current: freshMissing[0],
        index: 1,
        total: freshMissing.length,
        saved: 0,
        seed: 0,
        stopRequested: false,
        active: true,
        overwrite: false
      };
      state.batch = batch;
      state.generating = true;
      state.error = '';
      state.errorTitle = '';
      play('tap');
      renderDesk();
      scrollDeskBottom();
      runBatch(batch);
    }

    async function handleRerollWear() {
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      if (state.preview) {
        toast('请先确认或放弃当前预览');
        return;
      }
      const ch = ensureSelection();
      if (!ch) return;
      if (!hostOnline()) {
        state.error = offlineError('连接 ComfyUI 重绘战损');
        state.errorTitle = '无法重绘战损';
        renderHeaderStatus();
        renderDesk();
        scrollDeskBottom();
        toast('当前离线，画册仍可正常浏览');
        return;
      }
      const host = W.Host;
      if (!host || typeof host.image !== 'function') {
        state.error = 'ComfyUI 重绘接口不可用，画册仍可正常浏览。';
        state.errorTitle = '无法重绘战损';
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
        toast('端口不合法，请填写 1024–65535 之间的整数');
        return;
      }

      const name = ch.name;
      const modes = WEAR_FILL_MODES.slice();
      const labels = modes.map(function (m) { return MODE_LABEL[m] || m; }).join('、');
      const lockCount = modes.filter(function (m) { return isLockedMode(name, m); }).length;
      let message = '将用「' + esc(name) + '」当前的外观词、体型词与各档提示词，重新生成 ' + modes.length + ' 张战损图（' + esc(labels) + '），并覆盖已有旧图。';
      if (lockCount > 0) {
        message += '其中 ' + lockCount + ' 档未解锁：生成后仅封存，不预览，也不提前解锁图鉴。';
      }
      message += '将逐张生成并保存，可随时停止；失败会保留已存图片。';

      let confirmed = false;
      try {
        confirmed = await a.confirm('重绘全部战损', message, '开始重绘（' + modes.length + ' 张）');
      } catch (e) {
        confirmed = false;
      }
      if (!state.alive || !confirmed) return;
      if (hardBusy()) {
        toast('当前操作进行中，请稍候');
        return;
      }
      if (state.preview) {
        toast('请先确认或放弃当前预览');
        return;
      }
      const target = findChar(name);
      if (!target) return;

      const token = ++state.batchToken;
      const batch = {
        token: token,
        name: target.name,
        modes: modes,
        current: modes[0],
        index: 1,
        total: modes.length,
        saved: 0,
        seed: 0,
        stopRequested: false,
        active: true,
        overwrite: true
      };
      state.batch = batch;
      state.generating = true;
      state.error = '';
      state.errorTitle = '';
      play('tap');
      renderDesk();
      scrollDeskBottom();
      runBatch(batch);
    }

    return { handleBatchWear, handleRerollWear, handleBatchStop, handleBatchAll };
  };
})();
