(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.CampParts ||= {};

  W.CampParts.details = function createDetails({ campView, format, selectors, options }) {
    const {
      LIFE_COST, dataDir, esc, getRelic, getTrait, hasOwn, itemIconKey, relicIconKey,
      relicWarning, starChip, starsHtml, traitLabel, traitVal, uiIcon
    } = format;
    const { describeGood, hasRelic, itemCount } = selectors;
    const { openModal, portraitOf, sfx, toast } = options;

    function showGoodModal(index) {
      const goods = Array.isArray(campView.r.shop) ? campView.r.shop : [];
      const g = goods[index];
      if (!g) {
        toast('商品不存在或摊位已刷新');
        return;
      }
      const d = describeGood(g);
      const curName = d.cur === 'gems' ? '结晶' : '金币';
      let extra = '';
      if (d.type === 'card') {
        extra += '<p><b>弹种：</b>' + esc(d.job && d.job.ammo ? String(d.job.ammo) : '职业弹') + '</p>';
      }
      if (d.type === 'trait') {
        extra += '<p><b>特质数值：</b>' + esc(traitVal(d.key, d.star) || '见说明') + '（' + d.star + '星）</p>';
      }
      if (d.type === 'relic') {
        const warn = relicWarning(d.key);
        if (warn) extra += '<p class="camp-danger-text"><b>获得时副作用：</b>' + esc(warn) + (hasOwn(LIFE_COST, d.key) ? '，消耗生命不可致死。' : '。') + '</p>';
        extra += '<p><b>当前状态：</b>' + (hasRelic(d.key) ? '已持有' : '未持有') + '</p>';
      }
      if (d.type === 'item') {
        extra += '<p><b>当前库存：</b>' + itemCount(d.key) + ' 份</p>';
      }
      if (d.giftKey) {
        const giftDesc = (getTrait(d.giftKey) || {}).desc || '';
        extra += '<p><b>赠品特质：</b>' + esc(traitLabel(d.giftKey)) + (giftDesc ? ' — ' + esc(giftDesc) : '') + '</p>';
      }
      const starBlock = d.showStars ? '<div class="camp-gm-stars">' + starsHtml(d.star, 20) + starChip(d.star) + '</div>' : '';
      const html = '<div class="camp-good-modal">'
        + '<div class="camp-gm-head"><span class="camp-stamp big ' + d.cls + '">' + uiIcon(d.icon, 34) + '</span><div><h3>' + esc(d.name) + '</h3><span class="camp-gm-type">' + esc(d.meta.label) + (d.showStars ? ' · ' + d.star + '星' : '') + '</span></div></div>'
        + starBlock
        + '<p class="camp-gm-desc">' + esc(d.desc) + '</p>'
        + extra
        + '<div class="camp-gm-foot"><span>价格：' + uiIcon(d.cur === 'gems' ? 'gems' : 'gold', 18) + ' <b>' + d.price + '</b> ' + curName + '</span><span>' + (d.sold ? '已购' : '在售') + '</span></div>'
        + '</div>';
      sfx('tap');
      openModal(d.meta.label + ' · ' + d.name, html, 580);
    }

    function showRelicModal(key) {
      const k = String(key);
      const info = getRelic(k);
      if (!info) {
        toast('未找到该遗物');
        return;
      }
      const name = info.name ? String(info.name) : k;
      const desc = info.desc ? String(info.desc) : '';
      const warn = relicWarning(k);
      const owned = hasRelic(k);
      const html = '<div class="camp-good-modal">'
        + '<div class="camp-gm-head"><span class="camp-stamp big type-relic">' + uiIcon(relicIconKey(k), 34) + '</span><div><h3>' + esc(name) + '</h3><span class="camp-gm-type">遗物</span></div></div>'
        + '<p class="camp-gm-desc">' + esc(desc) + '</p>'
        + (warn ? '<p class="camp-danger-text"><b>获得时副作用：</b>' + esc(warn) + (hasOwn(LIFE_COST, k) ? '，消耗生命不可致死。' : '。') + '</p>' : '')
        + '<p><b>当前状态：</b>' + (owned ? '本局已持有，效果生效中' : '本局尚未获得') + '</p>'
        + '</div>';
      sfx('tap');
      openModal('遗物 · ' + name, html, 560);
    }

    function showCodexModal() {
      const relics = dataDir('relics');
      const items = dataDir('items');
      const relicKeys = Object.keys(relics);
      const itemKeys = Object.keys(items);
      const enemies = (D && Array.isArray(D.cast) ? D.cast : []).slice(6);
      let relicHtml = '';
      let relicsOwned = 0;
      for (let i = 0; i < relicKeys.length; i++) {
        const k = relicKeys[i];
        const info = relics[k] || {};
        const owned = hasRelic(k);
        if (owned) relicsOwned++;
        const warn = relicWarning(k);
        relicHtml += '<div class="camp-codex-row ' + (owned ? 'is-owned' : 'is-locked') + '">'
          + '<span class="camp-codex-ic type-relic">' + uiIcon(relicIconKey(k), 22) + '</span>'
          + '<div class="camp-codex-main"><div class="camp-codex-title">' + esc(info.name || k) + (warn ? '<span class="camp-warn-tag">' + esc(warn) + '</span>' : '') + '<span class="camp-codex-tag">' + (owned ? '已得' : '未得') + '</span></div>'
          + '<div class="camp-codex-desc">' + esc(info.desc || '暂无说明') + '</div></div>'
          + '</div>';
      }
      let itemHtml = '';
      for (let i = 0; i < itemKeys.length; i++) {
        const k = itemKeys[i];
        const info = items[k] || {};
        const count = itemCount(k);
        itemHtml += '<div class="camp-codex-row ' + (count > 0 ? 'is-owned' : 'is-locked') + '">'
          + '<span class="camp-codex-ic type-item">' + uiIcon(itemIconKey(k), 22) + '</span>'
          + '<div class="camp-codex-main"><div class="camp-codex-title">' + esc(info.name || k) + '<span class="camp-codex-tag">' + (count > 0 ? '库存 ' + count : '未持有') + '</span></div>'
          + '<div class="camp-codex-desc">' + esc(info.desc || '暂无说明') + '</div></div>'
          + '</div>';
      }
      let enemyHtml = '';
      for (let i = 0; i < enemies.length; i++) {
        const enemy = enemies[i] || {};
        const enemyName = String(enemy.name || '敌人');
        enemyHtml += '<button type="button" class="camp-codex-row camp-codex-enemy" data-enemy="' + esc(enemyName) + '">'
          + '<span class="camp-codex-ic type-enemy">' + portraitOf({ name: enemyName, look: enemy.look }, 'face', 'camp-codex-enemy-img') + '</span>'
          + '<span class="camp-codex-main"><span class="camp-codex-title">' + esc(enemyName) + '<span class="camp-codex-tag">敌人</span></span>'
          + '<span class="camp-codex-desc">点击查看立绘与战败 CG</span></span></button>';
      }
      const html = '<div class="camp-codex">'
        + '<section class="camp-codex-sec"><h3>' + uiIcon('relic', 21) + '<span>遗物图鉴</span><em>已得 ' + relicsOwned + ' / ' + relicKeys.length + '</em></h3><div class="camp-codex-list">' + (relicHtml || '<div class="camp-empty-line">暂无遗物资料。</div>') + '</div></section>'
        + '<section class="camp-codex-sec"><h3>' + uiIcon('item', 21) + '<span>道具图鉴</span><em>共 ' + itemKeys.length + ' 种</em></h3><div class="camp-codex-list">' + (itemHtml || '<div class="camp-empty-line">暂无道具资料。</div>') + '</div></section>'
        + '<section class="camp-codex-sec"><h3>' + uiIcon('target', 21) + '<span>敌人图鉴</span><em>共 ' + enemies.length + ' 名</em></h3><div class="camp-codex-list">' + (enemyHtml || '<div class="camp-empty-line">暂无敌人资料。</div>') + '</div></section>'
        + '</div>';
      sfx('tap');
      openModal('遗物与道具图鉴', html, 880, function (body) {
        if (!body || typeof body.addEventListener !== 'function') return null;
        const onClick = function (ev) {
          const btn = ev.target && typeof ev.target.closest === 'function' ? ev.target.closest('[data-enemy]') : null;
          if (!btn) return;
          showEnemyModal(btn.getAttribute('data-enemy') || '');
        };
        body.addEventListener('click', onClick);
        return function () { body.removeEventListener('click', onClick); };
      });
    }

    function showEnemyModal(name) {
      const enemies = (D && Array.isArray(D.cast) ? D.cast : []).slice(6);
      let found = null;
      for (let i = 0; i < enemies.length; i++) {
        if (enemies[i] && String(enemies[i].name) === String(name)) { found = enemies[i]; break; }
      }
      if (!found) {
        toast('没有找到这名敌人的资料');
        return;
      }
      const nm = String(found.name || '敌人');
      const view = { name: nm, look: found.look };
      const html = '<div class="camp-enemy">'
        + '<div class="camp-enemy-art">'
        + '<figure class="camp-enemy-fig"><figcaption>立绘</figcaption>' + portraitOf(view, 'normal', 'camp-enemy-img') + '</figure>'
        + '<figure class="camp-enemy-fig"><figcaption>战败 CG</figcaption>' + portraitOf(view, 'damage', 'camp-enemy-img camp-enemy-cg') + '</figure>'
        + '<figure class="camp-enemy-fig camp-enemy-fig-px"><figcaption>像素</figcaption>' + portraitOf(view, 'pixel', 'camp-enemy-px') + '</figure>'
        + '</div></div>';
      sfx('tap');
      openModal('敌人 · ' + nm, html, 900);
    }

    return { showGoodModal, showCodexModal, showRelicModal };
  };
})();
