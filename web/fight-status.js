(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.FightParts ||= {};

  W.FightParts.status = function createStatus({ battleView, rules, wear, options }) {
    const {
      B, activeOf, clamp, el, esc, findUnit, fmtNum, ico, isLowHp, num, portrait, r,
      state
    } = battleView;
    const { scanUnlocks, wearViewOf } = wear;
    const { MAX_ORDER } = options;

    // ---------- 顶栏 ----------

    function fallbackOrder(bb) {
      if (!bb || !Array.isArray(bb.units)) return [];
      const list = bb.units.filter(function (u) { return u && num(u.hp, 1) > 0; });
      list.sort(function (a1, b1) { return num(a1.at, 0) - num(b1.at, 0); });
      return list.slice(0, MAX_ORDER);
    }

    function renderOrder(bb) {
      if (!el.order) return;
      let list = null;
      try { if (typeof B.order === 'function') list = B.order(bb, MAX_ORDER); } catch (err) { list = null; }
      if (!Array.isArray(list) || !list.length) list = fallbackOrder(bb);
      const seen = Object.create(null);
      let html = '';
      let count = 0;
      for (let i = 0; i < list.length && count < MAX_ORDER; i++) {
        let u = list[i];
        if (typeof u === 'string') u = findUnit(bb, u);
        if (!u || typeof u !== 'object') continue;
        const uid = String(u.id !== undefined ? u.id : (u.name !== undefined ? u.name : ''));
        if (!uid || seen[uid]) continue;
        seen[uid] = true;
        const name = String(u.name !== undefined ? u.name : uid);
        const cur = bb && uid === String(bb.active);
        const side = u.side === 'e' ? 'e' : 'p';
        const label = '第' + (count + 1) + '位，' + (side === 'e' ? '敌方' : '我方') + name + (cur ? '，当前行动' : '');
        html += '<button type="button" role="listitem" class="fg-order-btn fg-' + (side === 'e' ? 'enemy' : 'ally') + (cur ? ' is-current' : '') + '"' +
          ' data-order-uid="' + esc(uid) + '"' +
          ' title="' + esc((count + 1) + ' · ' + name) + '"' +
          ' aria-label="' + esc(label) + '"' + (cur ? ' aria-current="true"' : '') + '>' +
          '<span class="fg-order-face">' + portrait(u, 'face', 'fg-face') + '</span>' +
          '<span class="fg-order-no">' + (count + 1) + '</span>' +
          (cur ? '<span class="fg-order-now">行动</span>' : '') +
          '</button>';
        count++;
      }
      el.order.innerHTML = html || '<span class="fg-order-empty">暂无行动单位</span>';
    }

    function renderWind(bb) {
      if (!el.wind) return;
      const w = num(bb && bb.wind, 0);
      let dir = '静风';
      let arrow = ico('target', 18);
      if (w > 0.05) { dir = '向右'; arrow = ico('right', 18); }
      else if (w < -0.05) { dir = '向左'; arrow = ico('left', 18); }
      const mag = fmtNum(Math.abs(w));
      el.wind.innerHTML =
        '<span class="fg-wind-ico">' + ico('wind', 24) + '</span>' +
        '<span class="fg-wind-txt">' +
          '<span class="fg-wind-lab">风速 · ' + dir + '</span>' +
          '<span class="fg-wind-val">' + arrow + '<b>' + mag + '</b><small>级</small></span>' +
        '</span>';
      el.wind.setAttribute('aria-label', '风速' + mag + '级，' + dir);
    }

    function renderLife() {
      if (!el.life) return;
      const now = Math.max(0, num(r.life, 0));
      const cap = Math.max(0, num(r.cap, 0));
      const pct = cap > 0 ? clamp(now / cap, 0, 1) * 100 : 0;
      el.life.innerHTML =
        '<span class="fg-life-ico">' + ico('heart', 24) + '</span>' +
        '<span class="fg-life-txt">' +
          '<span class="fg-life-top"><span>总生命</span><b>' + Math.round(now) + '<small> / ' + Math.round(cap) + '</small></b></span>' +
          '<span class="fg-life-bar"><span style="width:' + pct.toFixed(1) + '%"></span></span>' +
        '</span>';
      el.life.setAttribute('aria-label', '总生命' + Math.round(now) + '，上限' + Math.round(cap));
    }

    function renderStage() {
      if (!el.stage) return;
      let stage = num(r.stage, 0);
      if (!stage && r.node) stage = num(r.node.stage, 0);
      if (!stage) stage = 1;
      const nodeName = r.node && r.node.name ? String(r.node.name) : '战场';
      const rawKind = r.node && r.node.kind ? String(r.node.kind) : 'normal';
      const kind = rawKind === 'boss' ? 'boss' : (rawKind === 'elite' ? 'elite' : 'normal');
      const kindLabel = kind === 'boss' ? '首领战' : (kind === 'elite' ? '精英战' : '遭遇战');
      el.stage.innerHTML =
        '<span class="fg-stage-top">第 ' + Math.round(stage) + ' 关 <em class="fg-stage-kind fg-kind-' + kind + '">' + kindLabel + '</em></span>' +
        '<span class="fg-stage-name">' + esc(nodeName) + '</span>';
      el.stage.setAttribute('aria-label', '第' + Math.round(stage) + '关，' + nodeName + '，' + kindLabel);
    }

    // ---------- 右侧当前角色 ----------

    function renderHero(bb) {
      if (!el.hero) return;
      const picked = state.inspectUid ? findUnit(bb, state.inspectUid) : null;
      if (state.inspectUid && !picked) state.inspectUid = null;
      const u = picked || activeOf(bb);
      if (!u) {
        el.hero.classList.remove('is-low', 'is-enemy', 'is-picked');
        el.hero.removeAttribute('data-wear-mode');
        el.hero.removeAttribute('data-wear-label');
        el.hero.innerHTML = '<span class="fg-hero-empty">暂无当前单位</span>';
        el.hero.setAttribute('aria-label', '当前单位不可用');
        return;
      }
      scanUnlocks(bb);
      const side = u.side === 'e' ? 'e' : 'p';
      const low = isLowHp(u);
      const wear = wearViewOf(u);
      const mode = wear.mode;
      const sideText = side === 'e' ? '敌方' : '我方';

      let html = '';
      html += '<span class="fg-hero-frame fg-wear-' + esc(mode) + '" data-wear-mode="' + esc(mode) + '"><span class="fg-hero-inner">' +
        portrait(u, mode, 'fg-art-img') +
        '</span></span>';
      html += '<span class="fg-hero-more" data-cap="' + esc(el.hero.dataset.cap || '') + '">详情' + ico('right', 16) + '</span>';
      el.hero.innerHTML = html;
      el.hero.classList.toggle('is-low', low);
      el.hero.classList.toggle('is-enemy', side === 'e');
      el.hero.classList.toggle('is-picked', !!picked);
      el.hero.setAttribute('data-wear-mode', mode);
      el.hero.setAttribute('data-wear-label', wear.label);
      el.hero.setAttribute('aria-label', '查看' + sideText + '单位' + String(u.name || '') + '详情' +
        (wear.show ? '，状态：' + wear.label : '') + '，按键' + el.hero.dataset.shortcut);
      el.hero.removeAttribute('title');
    }

    return { renderOrder, renderWind, renderLife, renderStage, renderHero };
  };
})();
