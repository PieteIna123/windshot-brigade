(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.StudioParts ||= {};

  W.StudioParts.import = function createImport({ desk, edits, images, roster, panels, options }) {
    const { a, play, reg, renderDesk, scrollDeskBottom, state, toast, trySave } = desk;
    const { atelier, cloneJson, errorText, esc, nameKey, renderAll } = edits;
    const { hostOnline, offlineError, safeHostUrl } = images;
    const { castChars, customChars, foeChars, teamKeys } = roster;
    const { renderHeaderStatus } = panels;
    const {
      LOOK_COUNT, MANAGE_PAGE_SIZE, MAX_NAME_LEN, PICK_PAGE_SIZE, clampLook,
      drawLookOnCanvas, icon, opPending
    } = options;

    function validateNeighbor(name) {
      const clean = String(name || '').trim();
      if (!clean) return '角色名称为空，无法导入。';
      if (Array.from(clean).length > MAX_NAME_LEN) return '角色名称超过12字，无法导入。';
      const key = nameKey(clean);
      const builtin = castChars();
      for (let i = 0; i < builtin.length; i += 1) {
        if (nameKey(builtin[i].name) === key) return '画册中已有同名内置角色，无法重复导入。';
      }
      const existing = customChars();
      for (let i = 0; i < existing.length; i += 1) {
        if (nameKey(existing[i].name) === key) return '画册中已有同名角色，无法重复导入。';
      }
      const foeList = foeChars();
      for (let i = 0; i < foeList.length; i += 1) {
        if (nameKey(foeList[i].name) === key) return '画册中已有同名敌人，无法重复导入。';
      }
      if (teamKeys()[key]) return '该角色已在当前队伍中，无法重复导入。';
      return '';
    }

    function filterNeighbors(list) {
      const counts = { total: list.length, empty: 0, invalid: 0, long: 0, duplicate: 0, inTeam: 0, valid: 0 };
      const builtin = Object.create(null);
      castChars().forEach(function (c) { builtin[nameKey(c.name)] = true; });
      const existing = Object.create(null);
      customChars().forEach(function (c) { existing[nameKey(c.name)] = true; });
      foeChars().forEach(function (c) { existing[nameKey(c.name)] = true; });
      const team = teamKeys();
      const seen = Object.create(null);
      const out = [];

      list.forEach(function (item) {
        if (!item || typeof item !== 'object') {
          counts.invalid += 1;
          return;
        }
        const rawName = typeof item.name === 'string' ? item.name : '';
        const name = rawName.trim();
        if (!name) {
          counts.empty += 1;
          return;
        }
        if (Array.from(name).length > MAX_NAME_LEN) {
          counts.long += 1;
          return;
        }
        const key = nameKey(name);
        if (seen[key]) {
          counts.duplicate += 1;
          return;
        }
        seen[key] = true;
        if (builtin[key] || existing[key]) {
          counts.duplicate += 1;
          return;
        }
        if (team[key]) {
          counts.inTeam += 1;
          return;
        }
        const rawImage = typeof item.normal === 'string' ? item.normal : '';
        out.push({ name: name, normal: safeHostUrl(rawImage) });
      });

      counts.valid = out.length;
      return { candidates: out, counts: counts };
    }

    function excludedSummary(counts) {
      if (!counts.total) {
        return '<p class="st-import-scan is-warn">' + icon('book', 16) + '<span>邻舍暂未返回任何角色。</span></p>';
      }
      const parts = [];
      if (counts.duplicate) parts.push('重名 ' + counts.duplicate + ' 人');
      if (counts.long) parts.push('名称过长 ' + counts.long + ' 人');
      if (counts.inTeam) parts.push('已入队 ' + counts.inTeam + ' 人');
      if (counts.empty) parts.push('空名称 ' + counts.empty + ' 人');
      if (counts.invalid) parts.push('无效条目 ' + counts.invalid + ' 人');
      if (!parts.length) {
        return '<p class="st-import-scan">' + icon('check', 16) + '<span>已读取 ' + Number(counts.total) + ' 位邻舍角色，未发现需要排除的条目。</span></p>';
      }
      return '<p class="st-import-scan is-warn">' + icon('lock', 16) + '<span>已排除：' + esc(parts.join('、')) + '；可导入 ' + Number(counts.valid) + ' 人。</span></p>';
    }

    function openImportPicker(candidates, counts) {
      const modalHtml = '<div class="st-import-modal"></div>';
      try {
        a.modal('导入邻舍成年原创角色', modalHtml, function (bodyEl, close) {
          const wrap = bodyEl && bodyEl.querySelector ? (bodyEl.querySelector('.st-import-modal') || bodyEl) : bodyEl;
          if (!wrap) return;

          const local = { page: 0, sel: candidates.length ? 0 : -1, look: 0, busy: false, error: '' };
          const pages = Math.max(1, Math.ceil(candidates.length / PICK_PAGE_SIZE));

          function drawCanvases() {
            const canvases = wrap.querySelectorAll('canvas[data-look-canvas]');
            for (let i = 0; i < canvases.length; i += 1) {
              drawLookOnCanvas(canvases[i], Number(canvases[i].getAttribute('data-look-canvas')));
            }
          }

          function setThumbs() {
            const imgs = wrap.querySelectorAll('img[data-thumb]');
            for (let i = 0; i < imgs.length; i += 1) {
              const img = imgs[i];
              const idx = Number(img.getAttribute('data-thumb'));
              const cand = candidates[idx];
              if (cand && cand.normal) {
                img.onerror = function () { img.style.display = 'none'; };
                img.src = cand.normal;
              } else {
                img.removeAttribute('src');
                img.style.display = 'none';
              }
            }
          }

          function buildHtml() {
            const start = local.page * PICK_PAGE_SIZE;
            const pageList = candidates.slice(start, start + PICK_PAGE_SIZE);
            let html = '<div class="st-import-remind">' + icon('book', 20) + '<p><strong>导入提醒：</strong>仅导入所选成年原创角色。画室可读取外观原词和本机 LoRA，绘图偏好随游戏存档保存。</p></div>';
            html += excludedSummary(counts);

            if (!candidates.length) {
              html += '<div class="st-import-empty"><strong>没有可导入的新角色</strong>'
                + '<p>邻舍角色因重名、名称过长或已入队被排除，可关闭窗口稍后再试。</p>'
                + '<button type="button" class="btn sea" data-im="close">关闭</button></div>';
              return html;
            }

            html += '<div class="st-import-grid">';
            html += '<section class="st-import-box"><div class="st-import-box-title"><h4>选择邻舍角色</h4><span>第 ' + (local.page + 1) + ' / ' + pages + ' 页 · 共 ' + candidates.length + ' 人</span></div><div class="st-cand-grid">';
            pageList.forEach(function (c, j) {
              const idx = start + j;
              const on = idx === local.sel;
              const initial = Array.from(c.name)[0] || '?';
              html += '<button type="button" class="st-cand' + (on ? ' is-on' : '') + '" data-im="pick" data-idx="' + idx + '"' + (local.busy ? ' disabled' : '') + ' aria-pressed="' + (on ? 'true' : 'false') + '">'
                + '<span class="st-cand-thumb"><span class="st-cand-initial">' + esc(initial) + '</span><img data-thumb="' + idx + '" alt=""></span>'
                + '<span class="st-cand-name">' + esc(c.name) + '</span>'
                + '</button>';
            });
            html += '</div>';
            if (pages > 1) {
              html += '<div class="st-modal-pager">'
                + '<button type="button" class="st-pager-btn" data-im="page" data-dir="-1"' + (local.page <= 0 || local.busy ? ' disabled' : '') + '>' + icon('left', 15) + '<span>上一页</span></button>'
                + '<span class="st-pager-label">第 ' + (local.page + 1) + ' / ' + pages + ' 页</span>'
                + '<button type="button" class="st-pager-btn" data-im="page" data-dir="1"' + (local.page >= pages - 1 || local.busy ? ' disabled' : '') + '><span>下一页</span><span class="st-flip" aria-hidden="true">' + icon('left', 15) + '</span></button>'
                + '</div>';
            }
            html += '</section>';

            const picked = local.sel >= 0 && local.sel < candidates.length ? candidates[local.sel] : null;
            html += '<section class="st-import-box"><div class="st-import-box-title"><h4>选择备用像素外形</h4><span>6 种内置备用</span></div>'
              + '<div class="st-look-picked"><span>将导入</span><strong title="' + (picked ? esc(picked.name) : '') + '">' + (picked ? esc(picked.name) : '请先选择角色') + '</strong></div>'
              + '<div class="st-look-grid">';
            for (let i = 0; i < LOOK_COUNT; i += 1) {
              const on = i === local.look;
              html += '<button type="button" class="st-look' + (on ? ' is-on' : '') + '" data-im="look" data-look="' + i + '"' + (local.busy || !picked ? ' disabled' : '') + ' aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="备用外形 ' + (i + 1) + '">'
                + '<canvas data-look-canvas="' + i + '" width="88" height="104"></canvas><span>备用外形 ' + (i + 1) + '</span>'
                + '</button>';
            }
            html += '</div>'
              + '<p class="st-modal-note">六款内置外形仅作备用像素与头像回退。导入后首次选中自动读取邻舍原词，AI 按需整理，外观词可手动修改；像素与五档战损均可重绘。</p>';
            if (local.error) {
              html += '<div class="st-error st-modal-error" role="alert">' + icon('close', 18) + '<div><strong>导入未完成</strong><p>' + esc(local.error) + '</p></div></div>';
            }
            html += '<div class="st-modal-actions">'
              + '<button type="button" class="btn hot" data-im="confirm"' + (local.busy || !picked ? ' disabled' : '') + '>' + (local.busy ? '<span class="st-spin" aria-hidden="true"></span><span>保存中…</span>' : icon('check', 20) + '<span>确认导入所选角色</span>') + '</button>'
              + '<button type="button" class="btn slim" data-im="close"' + (local.busy ? ' disabled' : '') + '>取消</button>'
              + '</div></section>';
            html += '</div>';
            return html;
          }

          function paint() {
            wrap.innerHTML = buildHtml();
            setThumbs();
            drawCanvases();
          }

          async function confirmLocal(closeModal) {
            if (local.busy) return;
            const cand = local.sel >= 0 && local.sel < candidates.length ? candidates[local.sel] : null;
            if (!cand) return;
            const invalidReason = validateNeighbor(cand.name);
            if (invalidReason) {
              local.error = invalidReason;
              paint();
              return;
            }
            local.busy = true;
            local.error = '';
            state.saving = true;
            paint();

            const profile = a.profile;
            const hadArray = Array.isArray(profile.custom);
            const prevCustom = cloneJson(hadArray ? profile.custom : []);
            const nextCustom = (hadArray ? profile.custom : []).slice();
            nextCustom.push({
              name: cand.name,
              look: clampLook(local.look),
              normal: typeof cand.normal === 'string' ? cand.normal : '',
              damage: '',
              pixel: '',
              d75: '',
              d25: '',
              ko: ''
            });
            profile.custom = nextCustom;

            const saved = await trySave();
            if (!saved.ok) {
              profile.custom = prevCustom;
              state.saving = false;
              local.busy = false;
              local.error = (saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '角色尚未导入，请检查存档连接后重试。';
              if (!state.alive) return;
              try { if (wrap.isConnected !== false) paint(); } catch (e) { /* modal may already be closed */ }
              toast('导入失败：存档未保存');
              return;
            }

            state.saving = false;
            if (!state.alive) return;
            local.busy = false;
            try {
              if (atelier && typeof atelier.forget === 'function') atelier.forget(cand.name);
            } catch (e) { /* draft cleanup must not block import */ }
            state.cat = 'custom';
            state.sel = cand.name;
            state.mode = 'normal';
            state.genMode = 'normal';
            state.tab = 'redraw';
            state.error = '';
            state.errorTitle = '';
            state.importError = '';
            state.customPage = Math.max(1, Math.ceil(customChars().length / MANAGE_PAGE_SIZE));
            play('choose');
            try { if (typeof closeModal === 'function') closeModal(); } catch (e) { /* modal already closing */ }
            renderAll({ scrollSel: true, resetScroll: true });
            toast('已导入「' + esc(cand.name) + '」，首次选中自动读取原词，可让 AI 整理或手动修改后重绘');
          }

          function onLocalClick(ev) {
            const target = ev.target && ev.target.closest ? ev.target.closest('[data-im]') : null;
            if (!target || !wrap.contains(target) || target.disabled) return;
            const cmd = target.getAttribute('data-im');
            if (local.busy && cmd !== 'close') return;
            if (cmd === 'pick') {
              const idx = Number(target.getAttribute('data-idx'));
              if (idx >= 0 && idx < candidates.length) {
                local.sel = idx;
                local.look = 0;
                local.error = '';
                play('switch');
                paint();
              }
            } else if (cmd === 'look') {
              local.look = clampLook(target.getAttribute('data-look'));
              local.error = '';
              play('tap');
              paint();
            } else if (cmd === 'page') {
              const dir = Number(target.getAttribute('data-dir')) < 0 ? -1 : 1;
              const nextPage = Math.min(pages - 1, Math.max(0, local.page + dir));
              if (nextPage !== local.page) {
                local.page = nextPage;
                local.error = '';
                play('switch');
                paint();
              }
            } else if (cmd === 'close') {
              if (local.busy) return;
              play('tap');
              try { if (typeof close === 'function') close(); } catch (e) { /* modal already closing */ }
            } else if (cmd === 'confirm') {
              play('tap');
              confirmLocal(close);
            }
          }

          if (wrap.addEventListener) wrap.addEventListener('click', onLocalClick);
          paint();
        }, 920);
      } catch (err) {
        state.importError = errorText(err, '无法打开导入窗口，请稍后重试。');
        renderDesk();
        scrollDeskBottom();
        toast('无法打开导入窗口');
      }
    }

    async function handleImportOpen() {
      if (state.loadingPeople || state.generating || state.saving || opPending()) return;
      const token = ++state.peopleToken;
      state.loadingPeople = true;
      state.importError = '';
      play('tap');
      renderDesk();
      reg.dbody.scrollTop = 0;

      try {
        const host = W.Host;
        if (!host || typeof host.people !== 'function') throw new Error('邻舍角色接口不可用，本地画册仍可正常浏览。');
        if (!hostOnline()) throw new Error(offlineError('读取邻舍角色'));
        const list = await host.people();
        if (!state.alive || token !== state.peopleToken) return;
        state.loadingPeople = false;
        if (!Array.isArray(list)) throw new Error('邻舍未返回有效的角色列表。');
        const result = filterNeighbors(list);
        renderHeaderStatus();
        renderDesk();
        openImportPicker(result.candidates, result.counts);
      } catch (err) {
        if (!state.alive || token !== state.peopleToken) return;
        state.loadingPeople = false;
        state.importError = errorText(err, '读取邻舍角色失败，请稍后重试。');
        renderHeaderStatus();
        renderDesk();
        scrollDeskBottom();
        toast('读取邻舍角色失败，请查看导入页提示');
      }
    }

    return { handleImportOpen };
  };
})();
