(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.StudioParts ||= {};

  W.StudioParts.foes = function createFoes({ desk, edits, roster, pixels, options }) {
    const { a, hardBusy, play, state, toast, trySave } = desk;
    const { atelier, cloneJson, errorText, esc, nameKey, renderAll } = edits;
    const { allChars, ensureSelection, findChar, foeChars, teamKeys } = roster;
    const { closePixelCompare } = pixels;
    const { MAX_BRIEF_LEN, MAX_NAME_LEN, clampBrief } = options;

    function foeEntryIndex(name) {
      const list = a.profile && Array.isArray(a.profile.custom) ? a.profile.custom : [];
      const key = nameKey(name);
      for (let i = 0; i < list.length; i += 1) {
        const e = list[i];
        if (e && e.foe === true && typeof e.name === 'string' && nameKey(e.name) === key) return i;
      }
      return -1;
    }

    function validateFoeName(name, ignoreName) {
      const clean = String(name || '').trim();
      if (!clean) return '先给敌人起个名字。';
      if (Array.from(clean).length > MAX_NAME_LEN) return '敌人名称不能超过 ' + MAX_NAME_LEN + ' 字。';
      const key = nameKey(clean);
      if (ignoreName && nameKey(ignoreName) === key) return '';
      const list = allChars();
      for (let i = 0; i < list.length; i += 1) {
        if (nameKey(list[i].name) === key) return '画册里已经有同名角色或敌人了，换一个名字。';
      }
      if (teamKeys()[key]) return '这个名字正被你当前的队伍使用，换一个名字。';
      return '';
    }

    function nextFoeLook() {
      const used = Object.create(null);
      foeChars().forEach(function (c) { used[c.look] = true; });
      for (let i = 6; i <= 11; i += 1) {
        if (!used[i]) return i;
      }
      return 6;
    }

    function openFoeEditor(mode) {
      const editing = mode === 'edit';
      let ch = null;
      if (editing) {
        ch = findChar(state.sel);
        if (!ch || ch.kind !== 'foe') {
          toast('请先选中一个自建敌人');
          return;
        }
      }
      const startName = editing ? ch.name : '';
      const startBrief = editing ? ch.brief : '';
      const html = '<div class="st-foe-modal">'
        + '<p class="st-foe-modal-lead">敌人只替换立绘、爆衣与战败 CG —— 索敌规则、出招、变招与数值全部沿用原机制。设定写得越细，AI 填出来的立绘越贴近你的想法。</p>'
        + '<label class="st-foe-field"><span>敌人名称 <small>最多 ' + MAX_NAME_LEN + ' 字</small></span>'
        + '<input type="text" class="st-foe-input" data-foe="name" maxlength="' + MAX_NAME_LEN + '" autocomplete="off" spellcheck="false" placeholder="例如：蚀月魔女" value="' + esc(startName) + '"></label>'
        + '<label class="st-foe-field"><span>敌人设定 <small>外观 / 服装层次 / 武器 / 气质 / 战损时衣服怎么破…想写多细都行</small></span>'
        + '<textarea class="st-textarea st-foe-textarea" data-foe="brief" maxlength="' + MAX_BRIEF_LEN + '" spellcheck="false" placeholder="例如：银白长发、紫瞳，破损的黑纱礼裙，肩披残破披风，手持镂空骨杖……">' + esc(startBrief) + '</textarea></label>'
        + '<div class="st-foe-modal-tools">'
        +   '<button type="button" class="btn st-foe-ai-btn" data-foe-act="expand">✦ AI 扩写设定</button>'
        +   '<span class="st-foe-modal-count" data-foe="count">' + String(startBrief).length + '/' + MAX_BRIEF_LEN + '</span>'
        + '</div>'
        + '<p class="st-foe-modal-note" data-foe="note">AI 扩写只改写上方设定文本；点画室里的「AI 生成全套提示词」才会生成外观词、体型与六档提示词。</p>'
        + '<p class="st-foe-modal-error" data-foe="error" role="alert" hidden></p>'
        + '<div class="st-modal-actions">'
        +   '<button type="button" class="btn hot" data-foe-act="save">' + (editing ? '保存设定' : '创建敌人') + '</button>'
        +   '<button type="button" class="btn slim" data-foe-act="cancel">取消</button>'
        + '</div>'
        + '</div>';
      const defaultNote = 'AI 扩写只改写上方设定文本；点画室里的「AI 生成全套提示词」才会生成外观词、体型与六档提示词。';
      try {
        a.modal(editing ? '编辑敌人设定' : '新建敌人', html, function (bodyEl, close) {
          const wrap = bodyEl && bodyEl.querySelector ? (bodyEl.querySelector('.st-foe-modal') || bodyEl) : bodyEl;
          if (!wrap) return;
          const nameInput = wrap.querySelector('[data-foe="name"]');
          const briefInput = wrap.querySelector('[data-foe="brief"]');
          const errEl = wrap.querySelector('[data-foe="error"]');
          const cntEl = wrap.querySelector('[data-foe="count"]');
          const noteEl = wrap.querySelector('[data-foe="note"]');
          const local = { busy: false };
          function setErr(msg) {
            if (!errEl) return;
            errEl.textContent = msg || '';
            errEl.hidden = !msg;
          }
          function setNote(msg) {
            if (noteEl) noteEl.textContent = msg || defaultNote;
          }
          function syncCount() {
            if (cntEl && briefInput) cntEl.textContent = String(briefInput.value || '').length + '/' + MAX_BRIEF_LEN;
          }
          function setBtns(on) {
            const btns = wrap.querySelectorAll('[data-foe-act]');
            for (let i = 0; i < btns.length; i += 1) btns[i].disabled = !!on;
          }
          async function doExpand() {
            if (local.busy) return;
            const nm = nameInput ? String(nameInput.value || '').trim() : '';
            const bs = briefInput ? String(briefInput.value || '').trim() : '';
            if (!nm) { setErr('先给敌人起个名字。'); if (nameInput) nameInput.focus(); return; }
            if (!bs) { setErr('先写下几句初步设定（发色、服装、气质……），AI 才能帮你扩写。'); if (briefInput) briefInput.focus(); return; }
            if (!W.Pen || typeof W.Pen.expandBrief !== 'function') { setErr('AI 扩写暂不可用：提示词模块尚未就绪。'); return; }
            local.busy = true;
            setErr('');
            setBtns(true);
            setNote('AI 正在扩写设定，请稍候…');
            try {
              const expanded = await W.Pen.expandBrief(nm, bs);
              if (briefInput) briefInput.value = expanded;
              syncCount();
              setNote('AI 已扩写设定，可继续修改；保存前不会写入存档。');
            } catch (err) {
              setNote('');
              setErr('AI 扩写失败：' + errorText(err, '请稍后重试'));
            }
            local.busy = false;
            setBtns(false);
          }
          async function doSave() {
            if (local.busy) return;
            const nm = nameInput ? String(nameInput.value || '').trim() : '';
            const bs = briefInput ? clampBrief(String(briefInput.value || '')) : '';
            const invalid = validateFoeName(nm, editing ? startName : '');
            if (invalid) { setErr(invalid); if (nameInput) nameInput.focus(); return; }
            const oldName = editing ? startName : '';
            const idx = editing ? foeEntryIndex(oldName) : -1;
            if (editing && idx < 0) { setErr('这个敌人已不在存档里了，请关闭后重试。'); return; }
            if (!state.alive) return;
            if (hardBusy()) { setErr('当前有生成或保存操作进行中，请稍候。'); return; }
            local.busy = true;
            state.saving = true;
            setErr('');
            setBtns(true);
            setNote('正在保存设定…');
            const profile = a.profile;
            const prevCustom = cloneJson(Array.isArray(profile.custom) ? profile.custom : []);
            const prevEdits = cloneJson(Array.isArray(profile.edits) ? profile.edits : []);
            const prevWear = cloneJson(Array.isArray(profile.wear) ? profile.wear : []);
            const hadBrush = Object.prototype.hasOwnProperty.call(profile, 'brush');
            const prevBrush = hadBrush ? cloneJson(profile.brush) : undefined;
            const prevUnlocked = Array.isArray(profile.unlocked) ? profile.unlocked.slice() : null;
            const nextList = (Array.isArray(profile.custom) ? profile.custom : []).slice();
            if (!editing) {
              nextList.push({
                name: nm, look: nextFoeLook(), normal: '', damage: '', pixel: '', d75: '', d25: '', ko: '',
                foe: true, boss: false, brief: bs
              });
            } else {
              const entry = Object.assign({}, nextList[idx]);
              entry.name = nm;
              entry.brief = bs;
              entry.foe = true;
              entry.boss = entry.boss === true;
              nextList[idx] = entry;
              if (nm !== oldName) {
                const oldKey = nameKey(oldName);
                profile.edits = (Array.isArray(profile.edits) ? profile.edits : []).map(function (e) {
                  if (e && typeof e.name === 'string' && nameKey(e.name) === oldKey) return Object.assign({}, e, { name: nm });
                  return e;
                });
                profile.wear = (Array.isArray(profile.wear) ? profile.wear : []).map(function (w) {
                  if (w && typeof w.name === 'string' && nameKey(w.name) === oldKey) return Object.assign({}, w, { name: nm });
                  return w;
                });
                if (Array.isArray(profile.brush)) {
                  profile.brush = profile.brush.map(function (b) {
                    if (b && typeof b.name === 'string' && nameKey(b.name) === oldKey) return Object.assign({}, b, { name: nm });
                    return b;
                  });
                }
                if (Array.isArray(profile.unlocked)) {
                  profile.unlocked = profile.unlocked.map(function (u) { return nameKey(u) === oldKey ? nm : u; });
                }
              }
            }
            profile.custom = nextList;
            let saved;
            try { saved = await trySave(); } catch (saveErr) { saved = { ok: false, msg: errorText(saveErr, '') }; }
            state.saving = false;
            if (!state.alive) return;
            if (!saved.ok) {
              profile.custom = prevCustom;
              profile.edits = prevEdits;
              profile.wear = prevWear;
              if (hadBrush) profile.brush = prevBrush;
              else delete profile.brush;
              if (prevUnlocked) profile.unlocked = prevUnlocked;
              local.busy = false;
              setBtns(false);
              setNote('');
              setErr((saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '设定未写入，存档没有被修改，请稍后重试。');
              return;
            }
            local.busy = false;
            if (editing && nm !== oldName) {
              try { if (atelier && typeof atelier.forget === 'function') atelier.forget(oldName); } catch (e) { /* ignore */ }
            }
            try { close(); } catch (e2) { /* ignore */ }
            try { if (atelier && typeof atelier.syncBrief === 'function') atelier.syncBrief(nm, bs); } catch (e3) { /* ignore */ }
            if (state.preview && (state.preview.name === oldName || state.preview.name === nm)) {
              state.preview = null;
              closePixelCompare();
            }
            if (editing && nm !== oldName && state.sel === oldName) state.sel = '';
            state.cat = 'enemy';
            state.tab = 'redraw';
            state.sel = nm;
            state.mode = 'normal';
            state.genMode = 'normal';
            state.error = '';
            state.errorTitle = '';
            play('tap');
            toast(editing ? '已保存「' + nm + '」的设定' : '已创建敌人「' + nm + '」，去「AI 生成全套提示词」吧');
            renderAll({ scrollSel: true });
          }
          wrap.addEventListener('click', function (ev) {
            const btn = ev.target && ev.target.closest ? ev.target.closest('[data-foe-act]') : null;
            if (!btn) return;
            ev.preventDefault();
            const act = btn.getAttribute('data-foe-act');
            if (act === 'cancel') { try { close(); } catch (e) { /* ignore */ } return; }
            if (act === 'expand') { doExpand(); return; }
            if (act === 'save') { doSave(); return; }
          });
          if (briefInput) briefInput.addEventListener('input', syncCount);
          syncCount();
        }, 620);
      } catch (e) {
        toast('无法打开敌人编辑窗口');
      }
    }

    function handleFoeNew() {
      if (hardBusy()) { toast('当前操作进行中，请稍候'); return; }
      play('tap');
      openFoeEditor('new');
    }

    function handleFoeEdit() {
      if (hardBusy()) { toast('当前操作进行中，请稍候'); return; }
      play('tap');
      openFoeEditor('edit');
    }

    async function handleFoeToggleBoss() {
      if (hardBusy()) { toast('当前操作进行中，请稍候'); return; }
      const ch = ensureSelection();
      if (!ch || ch.kind !== 'foe') return;
      const idx = foeEntryIndex(ch.name);
      if (idx < 0) { toast('未在存档里找到这个敌人'); return; }
      const profile = a.profile;
      const prevCustom = cloneJson(Array.isArray(profile.custom) ? profile.custom : []);
      const next = cloneJson(Array.isArray(profile.custom) ? profile.custom : []);
      const nextBoss = !(next[idx] && next[idx].boss === true);
      if (!next[idx]) return;
      next[idx].boss = nextBoss;
      profile.custom = next;
      state.saving = true;
      play('tap');
      let saved;
      try { saved = await trySave(); } catch (err) { saved = { ok: false, msg: errorText(err, '') }; }
      state.saving = false;
      if (!state.alive) return;
      if (!saved.ok) {
        profile.custom = prevCustom;
        state.error = (saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '首领设置未改变。';
        state.errorTitle = '首领设置未保存';
        renderAll();
        toast('首领设置未保存');
        return;
      }
      state.error = '';
      state.errorTitle = '';
      toast(nextBoss
        ? '已把「' + ch.name + '」设为首领：首领战优先让她 / 他登场（沿用内置首领变招）'
        : '已取消「' + ch.name + '」的首领设置');
      renderAll();
    }

    async function handleFoeRemove() {
      if (hardBusy()) { toast('当前操作进行中，请稍候'); return; }
      const ch = ensureSelection();
      if (!ch || ch.kind !== 'foe') return;
      let confirmed = false;
      try {
        confirmed = await a.confirm(
          '删除自建敌人',
          '将删除敌人「' + ch.name + '」并清除它的六档重绘覆盖与绘图偏好；已生成的图片文件不会删除。确定要删除吗？',
          '确认删除'
        );
      } catch (e) { confirmed = false; }
      if (!state.alive || !confirmed) return;
      if (hardBusy()) return;
      const idx = foeEntryIndex(ch.name);
      if (idx < 0) return;
      const profile = a.profile;
      const prevCustom = cloneJson(Array.isArray(profile.custom) ? profile.custom : []);
      const prevEdits = cloneJson(Array.isArray(profile.edits) ? profile.edits : []);
      const hadBrush = Object.prototype.hasOwnProperty.call(profile, 'brush');
      const prevBrush = hadBrush ? cloneJson(profile.brush) : undefined;
      const prevWear = cloneJson(Array.isArray(profile.wear) ? profile.wear : []);
      const prevUnlocked = cloneJson(Array.isArray(profile.unlocked) ? profile.unlocked : []);
      profile.custom = (Array.isArray(profile.custom) ? profile.custom : []).filter(function (entry, i) { return i !== idx; });
      profile.edits = (Array.isArray(profile.edits) ? profile.edits : []).filter(function (entry) {
        return !(entry && typeof entry.name === 'string' && nameKey(entry.name) === nameKey(ch.name));
      });
      if (Array.isArray(profile.brush)) {
        profile.brush = profile.brush.filter(function (item) {
          return !(item && typeof item.name === 'string' && nameKey(item.name) === nameKey(ch.name));
        });
      }
      profile.wear = prevWear.filter(function (w) {
        return !(w && typeof w.name === 'string' && nameKey(w.name) === nameKey(ch.name));
      });
      profile.unlocked = prevUnlocked.filter(function (u) { return nameKey(u) !== nameKey(ch.name); });
      state.saving = true;
      play('tap');
      let saved;
      try { saved = await trySave(); } catch (err) { saved = { ok: false, msg: errorText(err, '') }; }
      state.saving = false;
      if (!state.alive) return;
      if (!saved.ok) {
        profile.custom = prevCustom;
        profile.edits = prevEdits;
        if (hadBrush) profile.brush = prevBrush;
        else delete profile.brush;
        profile.wear = prevWear;
        profile.unlocked = prevUnlocked;
        state.error = (saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '敌人没有被删除。';
        state.errorTitle = '删除失败';
        renderAll();
        toast('删除失败：存档未保存');
        return;
      }
      try { if (atelier && typeof atelier.forget === 'function') atelier.forget(ch.name); } catch (e) { /* ignore */ }
      if (state.preview && state.preview.name === ch.name) {
        state.preview = null;
        closePixelCompare();
      }
      if (state.sel === ch.name) {
        state.sel = '';
        state.mode = 'normal';
        state.genMode = 'normal';
      }
      state.error = '';
      state.errorTitle = '';
      play('drop');
      toast('已删除敌人「' + ch.name + '」');
      renderAll({ scrollSel: true });
    }

    return { handleFoeNew, handleFoeEdit, handleFoeToggleBoss, handleFoeRemove };
  };
})();
