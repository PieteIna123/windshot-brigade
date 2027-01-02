(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.StudioParts ||= {};

  W.StudioParts.rename = function createRename({ desk, edits, roster, options }) {
    const { a, hardBusy, play, state, toast, trySave } = desk;
    const { atelier, cloneJson, errorText, esc, nameKey, renderAll } = edits;
    const { allChars, ensureSelection, findChar, teamKeys } = roster;
    const { MAX_NAME_LEN } = options;

    function validateCastName(name, look, ignoreName) {
      const clean = String(name || '').trim();
      if (!clean) return '先给角色起个名字。';
      if (Array.from(clean).length > MAX_NAME_LEN) return '角色名称不能超过 ' + MAX_NAME_LEN + ' 字。';
      const key = nameKey(clean);
      if (!key) return '角色名称无效。';
      if (ignoreName && nameKey(ignoreName) === key) return '';
      const ignoreKey = ignoreName ? nameKey(ignoreName) : '';
      const list = allChars();
      for (let i = 0; i < list.length; i += 1) {
        const item = list[i];
        if (item && item.kind === 'cast' && Number(item.look) === Number(look)) continue;
        if (item && nameKey(item.name) === key) return '画册里已经有同名角色或敌人了，换一个名字。';
      }
      if (teamKeys()[key] && key !== ignoreKey) return '这个名字正被你当前的队伍使用，换一个名字。';
      return '';
    }

    function renameEntriesKey(list, oldName, newName) {
      const oldKey = nameKey(oldName);
      return (Array.isArray(list) ? list : []).map(function (entry) {
        if (entry && typeof entry.name === 'string' && nameKey(entry.name) === oldKey) {
          return Object.assign({}, entry, { name: newName });
        }
        return entry;
      });
    }

    const CAST_NAME_MARKS = ['·甲', '·乙', '·丙', '·丁', '·戊', '·己', '·庚', '·辛', '·青', '·赤', '·霜', '·焰', '·潮', '·雷', '·影', '·星', '·铁', '·雾', '·疾', '·重', '·先锋', '·后卫', '·左翼', '·右翼'];

    function castRunSuffix(name, oldName) {
      const n = String(name || '').trim();
      const o = String(oldName || '').trim();
      if (!n || !o) return null;
      if (nameKey(n) === nameKey(o)) return '';
      if (n.length <= o.length) return null;
      if (n.toLowerCase().slice(0, o.length) !== o.toLowerCase()) return null;
      const rest = n.slice(o.length);
      if (/^·\d+$/.test(rest)) return rest;
      if (CAST_NAME_MARKS.indexOf(rest) >= 0) return rest;
      return null;
    }

    function renameRunName(name, oldName, newName) {
      const suffix = castRunSuffix(name, oldName);
      if (suffix === null) return name;
      return newName + suffix;
    }

    function renameNodeEnemies(node, oldName, newName) {
      if (!node || typeof node !== 'object' || Array.isArray(node)) return;
      if (Array.isArray(node.enemies)) {
        for (let i = 0; i < node.enemies.length; i += 1) {
          const e = node.enemies[i];
          if (e && typeof e.name === 'string') e.name = renameRunName(e.name, oldName, newName);
        }
      }
      if (typeof node.name === 'string') node.name = renameRunName(node.name, oldName, newName);
    }

    // 只改“确定属于该内置角色身份”的引用，不碰 step、技能、物品与节点 id。
    function renameRunIdentity(r, oldName, newName) {
      if (!r || typeof r !== 'object' || Array.isArray(r)) return;
      const oldKey = nameKey(oldName);
      if (Array.isArray(r.team)) {
        for (let i = 0; i < r.team.length; i += 1) {
          const p = r.team[i];
          if (p && typeof p.name === 'string' && nameKey(p.name) === oldKey) p.name = newName;
        }
      }
      if (Array.isArray(r.usedNames)) {
        for (let i = 0; i < r.usedNames.length; i += 1) {
          if (typeof r.usedNames[i] === 'string') r.usedNames[i] = renameRunName(r.usedNames[i], oldName, newName);
        }
      }
      if (Array.isArray(r.route)) {
        for (let i = 0; i < r.route.length; i += 1) {
          const layer = r.route[i];
          if (Array.isArray(layer)) {
            for (let j = 0; j < layer.length; j += 1) renameNodeEnemies(layer[j], oldName, newName);
          } else {
            renameNodeEnemies(layer, oldName, newName);
          }
        }
      }
      if (r.node && typeof r.node === 'object') renameNodeEnemies(r.node, oldName, newName);
      if (r.last && typeof r.last === 'object' && typeof r.last.name === 'string') {
        r.last.name = renameRunName(r.last.name, oldName, newName);
      }
      if (Array.isArray(r.history)) {
        for (let i = 0; i < r.history.length; i += 1) {
          const h = r.history[i];
          if (h && typeof h.name === 'string') h.name = renameRunName(h.name, oldName, newName);
        }
      }
      const b = r.battle;
      if (b && typeof b === 'object' && !Array.isArray(b)) {
        const idMap = Object.create(null);
        if (Array.isArray(b.units)) {
          for (let i = 0; i < b.units.length; i += 1) {
            const u = b.units[i];
            if (!u || typeof u !== 'object') continue;
            if (typeof u.name === 'string') u.name = renameRunName(u.name, oldName, newName);
            if (typeof u.id === 'string') {
              const mapped = renameRunName(u.id, oldName, newName);
              if (mapped !== u.id) {
                idMap[u.id] = mapped;
                u.id = mapped;
              }
            }
          }
        }
        const mapId = function (v) { return typeof v === 'string' && idMap[v] ? idMap[v] : v; };
        if (typeof b.active === 'string') b.active = mapId(b.active);
        if (Array.isArray(b.extraQueue)) {
          for (let i = 0; i < b.extraQueue.length; i += 1) b.extraQueue[i] = mapId(b.extraQueue[i]);
        }
        if (Array.isArray(b.units)) {
          for (let i = 0; i < b.units.length; i += 1) {
            const u = b.units[i];
            if (u && typeof u.guardedBy === 'string') u.guardedBy = mapId(u.guardedBy);
          }
        }
      }
    }

    function handleCastRename() {
      if (hardBusy() || state.preview) { toast('当前操作进行中，请先确认或放弃当前预览'); return; }
      const ch = ensureSelection();
      if (!ch || ch.kind !== 'cast') { toast('请先选中一个内置角色'); return; }
      const oldName = ch.name;
      const look = Number(ch.look);
      const html = '<div class="st-foe-modal st-cast-modal">'
        + '<p class="st-foe-modal-lead">给内置角色「' + esc(oldName) + '」改名：只改显示名称，内置角色与机制全部保留；画册立绘、角色偏好、草稿与当前队伍会同步改名。</p>'
        + '<label class="st-foe-field"><span>角色名称 <small>最多 ' + MAX_NAME_LEN + ' 字</small></span>'
        + '<input type="text" class="st-foe-input" data-cast="name" maxlength="' + MAX_NAME_LEN + '" autocomplete="off" spellcheck="false" value="' + esc(oldName) + '"></label>'
        + '<p class="st-foe-modal-error" data-cast="error" role="alert" hidden></p>'
        + '<div class="st-modal-actions">'
        +   '<button type="button" class="btn hot" data-cast-act="save">保存改名</button>'
        +   '<button type="button" class="btn slim" data-cast-act="cancel">取消</button>'
        + '</div>'
        + '</div>';
      try {
        a.modal('内置角色改名', html, function (bodyEl, close) {
          const wrap = bodyEl && bodyEl.querySelector ? (bodyEl.querySelector('.st-cast-modal') || bodyEl) : bodyEl;
          if (!wrap) return;
          const nameInput = wrap.querySelector('[data-cast="name"]');
          const errEl = wrap.querySelector('[data-cast="error"]');
          const local = { busy: false };
          function setErr(msg) { if (!errEl) return; errEl.textContent = msg || ''; errEl.hidden = !msg; }
          function setBtns(on) {
            const btns = wrap.querySelectorAll('[data-cast-act]');
            for (let i = 0; i < btns.length; i += 1) btns[i].disabled = !!on;
          }
          async function doSave() {
            if (local.busy) return;
            const nm = nameInput ? String(nameInput.value || '').trim() : '';
            const invalid = validateCastName(nm, look, oldName);
            if (invalid) { setErr(invalid); if (nameInput) nameInput.focus(); return; }
            if (nm === oldName) { try { close(); } catch (e) { /* ignore */ } return; }
            if (!state.alive) return;
            if (hardBusy() || state.preview) { setErr('当前有生成、保存或预览操作进行中，请先处理后再试。'); return; }
            const target = findChar(oldName);
            if (!target || target.kind !== 'cast') { setErr('这个角色已不在画册里了，请关闭后重试。'); return; }
            local.busy = true;
            state.saving = true;
            setErr('');
            setBtns(true);
            const profile = a.profile;
            const prevEdits = cloneJson(Array.isArray(profile.edits) ? profile.edits : []);
            const prevWear = cloneJson(Array.isArray(profile.wear) ? profile.wear : []);
            const prevBrush = cloneJson(Array.isArray(profile.brush) ? profile.brush : []);
            const prevUnlocked = cloneJson(Array.isArray(profile.unlocked) ? profile.unlocked : []);
            const hadCastNames = Object.prototype.hasOwnProperty.call(profile, 'castNames');
            const prevCastNames = hadCastNames ? cloneJson(profile.castNames) : undefined;
            const prevRun = a.r ? cloneJson(a.r) : null;
            const D = W.D || {};
            const dCast = Array.isArray(D.cast) && D.cast[look] ? D.cast[look] : null;
            const prevDName = dCast ? dCast.name : '';
            profile.edits = renameEntriesKey(profile.edits, oldName, nm);
            profile.wear = renameEntriesKey(profile.wear, oldName, nm);
            profile.brush = renameEntriesKey(profile.brush, oldName, nm);
            if (Array.isArray(profile.unlocked)) {
              profile.unlocked = profile.unlocked.map(function (u) { return nameKey(u) === nameKey(oldName) ? nm : u; });
            }
            if (!profile.castNames || typeof profile.castNames !== 'object' || Array.isArray(profile.castNames)) profile.castNames = {};
            profile.castNames[String(look)] = nm;
            if (dCast) dCast.name = nm;
            if (a.r && typeof a.r === 'object') renameRunIdentity(a.r, oldName, nm);
            let saved;
            try { saved = await trySave(); } catch (saveErr) { saved = { ok: false, msg: errorText(saveErr, '') }; }
            state.saving = false;
            if (!saved.ok) {
              profile.edits = prevEdits;
              profile.wear = prevWear;
              if (Array.isArray(prevBrush)) profile.brush = prevBrush;
              else delete profile.brush;
              profile.unlocked = prevUnlocked;
              if (hadCastNames) profile.castNames = prevCastNames;
              else delete profile.castNames;
              if (prevRun) a.r = prevRun;
              if (dCast) dCast.name = prevDName;
              local.busy = false;
              if (!state.alive) return;
              setBtns(false);
              setErr((saved.msg ? '保存失败：' + saved.msg + '。' : '保存失败。') + '改名未写入，存档没有被修改，请稍后重试。');
              return;
            }
            local.busy = false;
            if (!state.alive) return;
            try { if (atelier && typeof atelier.rename === 'function') atelier.rename(oldName, nm); } catch (e) { /* ignore */ }
            if (state.preview && (state.preview.name === oldName || state.preview.name === nm)) {
              state.preview.name = nm;
            }
            try { close(); } catch (e2) { /* ignore */ }
            if (state.cat === 'enemy' && look < 6) state.cat = 'team';
            if (state.cat === 'team' && look >= 6) state.cat = 'enemy';
            state.tab = 'redraw';
            state.sel = nm;
            state.mode = 'normal';
            state.genMode = 'normal';
            state.error = '';
            state.errorTitle = '';
            play('tap');
            toast('已把内置角色「' + oldName + '」改名为「' + nm + '」');
            renderAll({ scrollSel: true });
          }
          wrap.addEventListener('click', function (ev) {
            const btn = ev.target && ev.target.closest ? ev.target.closest('[data-cast-act]') : null;
            if (!btn) return;
            ev.preventDefault();
            const act = btn.getAttribute('data-cast-act');
            if (act === 'cancel') { try { close(); } catch (e) { /* ignore */ } return; }
            if (act === 'save') { doSave(); return; }
          });
          if (nameInput && typeof nameInput.focus === 'function') { try { nameInput.focus(); nameInput.select(); } catch (e) { /* ignore */ } }
        }, 520);
      } catch (e) {
        toast('无法打开改名窗口');
      }
    }

    return { handleCastRename };
  };
})();
