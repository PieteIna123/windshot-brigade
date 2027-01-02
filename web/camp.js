(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const format = W.CampParts.format();
  const {
    FOOT_TOAST_MS, esc, uiIcon, jobLabel, jobAmmoLabel, currentJob,
    skillLabel, traitLabel, traitVal, traitMergePossible, slotCountOf,
    dataStats, getSkill, getTrait, getItem, getRelic, relicWarning,
    jobIconKey, jobClassKey, traitIconKey, itemIconKey, starChip, hasOwn,
    BAG_FILTERS, toInt, num, intText, LIFE_COST, RELIC_NOTE, clampStar,
    traitSameInSlot, SAME_TRAIT_SLOT_MSG
  } = format;

  function mount(root, a) {
    if (!root || typeof root !== 'object') return function () {};

    let r = a && a.r ? a.r : null;
    if (!r) {
      root.innerHTML = '<div class="camp-screen camp-fatal">当前没有可整备的旅程数据。</div>';
      return function () {};
    }

    root.classList.add('camp-screen');

    const scrollPos = Object.create(null);
    let disposed = false;
    let leaving = false;
    let busy = false;
    let prompting = false;
    let pumpTimer = 0;
    let scrollResetKey = '';
    let footToastText = '';
    let footToastTimer = 0;
    let footToastInfoEl = null;
    let footToastOrigHtml = '';

    let sel = 0;
    let filter = 'all';
    let tab = 'shop';
    let overlay = null;
    let overlayFresh = false;
    let contentFresh = true;
    let shopFresh = false;
    let memberPop = true;
    let dragCleanup = null;
    let openingKey = '';

    // sync() 可替换整局数据。面板和操作回调每次读取最新选择与浮层。
    const campView = {
      get r() { return r; },
      get sel() { return sel; },
      get tab() { return tab; },
      get overlay() { return overlay; },
      get overlayFresh() { return overlayFresh; },
      get contentFresh() { return contentFresh; },
      get openingKey() { return openingKey; }
    };
    const selectors = W.CampParts.selectors(campView, format);
    const {
      describeGood, getGroups, hasRelic, itemCount, teamList,
      findBagCard, findOpeningKey
    } = selectors;
    const { topHtml, rightHtml } = W.CampParts.panels({ campView, selectors, format, options: { bagHtml, readEconomy, shopHtml } });
    const { overlayHtml } = W.CampParts.overlay({ campView, format, selectors, options: { portraitOf } });
    const { showGoodModal, showCodexModal, showRelicModal } = W.CampParts.details({
      campView, format, selectors,
      options: { openModal, portraitOf, sfx, toast }
    });

    function sync() {
      if (a && a.r) r = a.r;
    }

    function saveState() {
      try {
        if (a && typeof a.save === 'function') {
          const ret = a.save();
          if (ret && typeof ret.catch === 'function') ret.catch(function () {});
        }
      } catch (e) {
        // 存档由控制器排队处理，这里不阻断交互。
      }
    }

    // 弹出框内反馈沿用原有全局提示；底栏状态区只承接整备主界面反馈。
    function popupToast(text) {
      if (disposed) return;
      try {
        if (a && typeof a.toast === 'function') a.toast(String(text));
      } catch (e) {
        // 忽略控制器提示异常。
      }
    }

    function findFootInfo() {
      if (disposed) return null;
      try {
        return root.querySelector('.camp-foot-info');
      } catch (e) {
        return null;
      }
    }

    function applyFootToast() {
      if (disposed || !footToastText) return;
      const info = findFootInfo();
      if (!info) return;
      if (info !== footToastInfoEl) {
        footToastInfoEl = info;
        footToastOrigHtml = info.innerHTML;
      }
      if (!info.querySelector('.camp-foot-toast')) {
        info.innerHTML = '<div class="camp-foot-toast"></div>';
      }
      const node = info.querySelector('.camp-foot-toast');
      if (!node) return;
      info.classList.add('is-toasting');
      node.textContent = footToastText;
      node.setAttribute('title', footToastText);
    }

    function restoreFootToast() {
      if (disposed) return;
      const info = findFootInfo();
      if (info && footToastInfoEl === info) {
        info.classList.remove('is-toasting');
        info.innerHTML = footToastOrigHtml;
      }
      footToastInfoEl = null;
      footToastOrigHtml = '';
    }

    function toast(text) {
      if (disposed) return;
      const msg = text === null || text === undefined ? '' : String(text);
      if (!msg) return;
      footToastText = msg;
      if (footToastTimer) {
        clearTimeout(footToastTimer);
        footToastTimer = 0;
      }
      applyFootToast();
      footToastTimer = setTimeout(function () {
        footToastTimer = 0;
        if (disposed) return;
        footToastText = '';
        restoreFootToast();
      }, FOOT_TOAST_MS);
    }

    function sfx(key) {
      try {
        if (a && typeof a.audio === 'function') a.audio(key);
      } catch (e) {
        // 忽略音频异常。
      }
    }

    function api(name) {
      const cards = W.Cards;
      if (!cards || typeof cards[name] !== 'function') return '整备系统尚未就绪';
      const args = Array.prototype.slice.call(arguments, 1);
      try {
        const out = cards[name].apply(cards, args);
        return typeof out === 'string' ? out : '';
      } catch (e) {
        return '整备操作失败，请重试';
      }
    }

    function readEconomy() {
      try {
        if (W.Cards && typeof W.Cards.economy === 'function') {
          const eco = W.Cards.economy(r);
          if (eco && typeof eco === 'object') return eco;
        }
      } catch (e) {
        // 经济接口不可用时由展示层使用本地兜底。
      }
      return null;
    }

    function runApi(name) {
      const run = W.Run;
      if (!run || typeof run[name] !== 'function') return '航线系统尚未就绪';
      const args = Array.prototype.slice.call(arguments, 1);
      try {
        const out = run[name].apply(run, args);
        return typeof out === 'string' ? out : '';
      } catch (e) {
        return '航线操作失败，请重试';
      }
    }

    function askConfirm(title, message, yesLabel) {
      try {
        if (a && typeof a.confirm === 'function') {
          return Promise.resolve(a.confirm(title, message, yesLabel || '确定')).then(function (v) { return !!v; }, function () { return false; });
        }
      } catch (e) {
        // 落到下方 false。
      }
      return Promise.resolve(false);
    }

    function openModal(title, html, width, bind) {
      try {
        if (a && typeof a.modal === 'function') {
          a.modal(title, html, typeof bind === 'function' ? bind : null, width || 620);
          return;
        }
      } catch (e) {
        // 落到下方提示。
      }
      toast('详情窗口暂时无法打开');
    }

    function portraitOf(p, mode, cls) {
      try {
        if (a && typeof a.portrait === 'function') {
          const html = a.portrait(p, mode, cls);
          if (typeof html === 'string' && html) return html;
        }
      } catch (e) {
        // 使用姓名兜底。
      }
      const name = p && p.name !== undefined && p.name !== null ? String(p.name) : '队员';
      return '<span class="' + esc(cls || '') + ' camp-portrait-fallback">' + esc(name) + '</span>';
    }

    function ctxData() {
      return {
        r: r,
        a: a,
        sel: sel,
        filter: filter,
        esc: esc,
        uiIcon: uiIcon,
        portraitOf: portraitOf,
        jobLabel: jobLabel,
        jobAmmoLabel: jobAmmoLabel,
        currentJob: currentJob,
        skillLabel: skillLabel,
        traitLabel: traitLabel,
        traitVal: traitVal,
        traitMergePossible: traitMergePossible,
        slotCountOf: slotCountOf,
        dataStats: dataStats,
        getSkill: getSkill,
        getTrait: getTrait,
        getItem: getItem,
        getRelic: getRelic,
        describeGood: describeGood,
        relicWarning: relicWarning,
        jobIconKey: jobIconKey,
        jobClassKey: jobClassKey,
        traitIconKey: traitIconKey,
        itemIconKey: itemIconKey,
        starChip: starChip,
        getGroups: getGroups,
        hasRelic: hasRelic,
        itemCount: itemCount,
        shopFresh: shopFresh
      };
    }

    function leftHtml() {
      if (W.Deck && typeof W.Deck.left === 'function') {
        try {
          const ctx = ctxData();
          const html = W.Deck.left(ctx);
          if (typeof html === 'string' && html) return html;
        } catch (e) {
          // 使用下方兜底提示。
        }
      }
      return '<aside class="camp-left"><div class="camp-fatal">队伍整备模块尚未就绪。</div></aside>';
    }

    function bagHtml() {
      if (W.Deck && typeof W.Deck.bag === 'function') {
        try {
          const ctx = ctxData();
          const html = W.Deck.bag(ctx);
          if (typeof html === 'string' && html) return html;
        } catch (e) {
          // 使用下方兜底提示。
        }
      }
      return '<div class="camp-bag camp-empty-box"><p>背包模块尚未就绪。</p></div>';
    }

    function shopHtml() {
      if (W.Market && typeof W.Market.shop === 'function') {
        try {
          const ctx = ctxData();
          const html = W.Market.shop(ctx);
          if (typeof html === 'string' && html) return html;
        } catch (e) {
          // 使用下方兜底提示。
        }
      }
      return '<div class="camp-shop camp-empty-box"><p>商店模块尚未就绪。</p></div>';
    }

    function saveScroll() {
      const nodes = root.querySelectorAll('.camp-scroll[data-scroll]');
      for (let i = 0; i < nodes.length; i++) {
        const key = nodes[i].getAttribute('data-scroll');
        if (key) scrollPos[key] = nodes[i].scrollTop || 0;
      }
    }

    function restoreScroll() {
      const nodes = root.querySelectorAll('.camp-scroll[data-scroll]');
      for (let i = 0; i < nodes.length; i++) {
        const key = nodes[i].getAttribute('data-scroll');
        if (key && hasOwn(scrollPos, key)) nodes[i].scrollTop = scrollPos[key] || 0;
      }
    }

    function clearOverlayScroll() {
      const keys = Object.keys(scrollPos);
      for (let i = 0; i < keys.length; i++) {
        if (keys[i].indexOf('ov-') === 0) delete scrollPos[keys[i]];
      }
    }

    function normalizeView() {
      sync();
      const team = teamList();
      if (sel < 0 || sel >= team.length) sel = 0;
      if (tab !== 'shop' && tab !== 'bag' && tab !== 'equip') tab = 'shop';
      if (BAG_FILTERS.indexOf(filter) === -1) filter = 'all';
      if (r.pending) overlay = null;
      if (overlay && (overlay.type === 'jobpick' || overlay.type === 'traits' || overlay.type === 'skills')) {
        if (!team[overlay.i]) overlay = null;
      }
      if (overlay && overlay.type === 'equipCard' && !findBagCard(overlay.uid)) overlay = null;
    }

    function render() {
      if (disposed) return;
      normalizeView();
      saveScroll();
      if (scrollResetKey) {
        scrollPos[scrollResetKey] = 0;
        scrollResetKey = '';
      }
      root.innerHTML = topHtml() + '<div class="camp-main">' + leftHtml() + rightHtml() + '</div>' + overlayHtml();
      restoreScroll();
      applyFootToast();
      overlayFresh = false;
      contentFresh = false;
      shopFresh = false;
      memberPop = false;
    }

    function openOverlay(ov) {
      overlay = ov;
      overlayFresh = true;
      clearOverlayScroll();
      sfx('tap');
      render();
    }

    function hasPickMode() {
      if (!overlay) return false;
      if (overlay.type === 'traits' && toInt(overlay.pickTrait, -1) >= 0) return true;
      if (overlay.type === 'skills' && toInt(overlay.pickSkill, -1) >= 0) return true;
      return false;
    }

    function cancelPickOnly() {
      if (!overlay) return;
      if (overlay.type === 'traits') overlay.pickTrait = -1;
      if (overlay.type === 'skills') overlay.pickSkill = -1;
      sfx('tap');
      render();
    }

    function closeOverlay() {
      if (!overlay) return;
      overlay = null;
      overlayFresh = false;
      sfx('tap');
      render();
    }

    function closeOrCancelOverlay(fromBackdrop) {
      if (!overlay) return;
      if (fromBackdrop && hasPickMode()) {
        cancelPickOnly();
        return;
      }
      closeOverlay();
    }

    function isDragActive() {
      if (!dragCleanup || typeof dragCleanup.active !== 'function') return false;
      try {
        return !!dragCleanup.active();
      } catch (e) {
        return false;
      }
    }

    function canDragNow() {
      if (disposed || leaving || busy || prompting) return false;
      try {
        if (a && typeof a.paused === 'function' && a.paused()) return false;
      } catch (e) {
        // 忽略暂停接口异常。
      }
      sync();
      if (!r || r.pending) return false;
      if (overlay && overlay.type !== 'skills' && overlay.type !== 'traits') return false;
      if (!overlay && hasBlockingModal()) return false;
      return true;
    }

    function handleDragChange(i, msg) {
      if (disposed) return;
      sync();
      const team = teamList();
      const n = toInt(i, -1);
      if (n >= 0 && n < team.length && team[n]) sel = n;
      else if (overlay && (overlay.type === 'skills' || overlay.type === 'traits') && team[overlay.i]) sel = overlay.i;
      if (overlay) {
        if (overlay.type === 'skills') {
          overlay.pickSkill = -1;
          if (!team[overlay.i]) {
            overlay = null;
            overlayFresh = false;
          }
        } else if (overlay.type === 'traits') {
          overlay.pickTrait = -1;
          if (!team[overlay.i]) {
            overlay = null;
            overlayFresh = false;
          }
        } else if (overlay.type === 'equipCard') {
          if (!findBagCard(overlay.uid)) {
            overlay = null;
            overlayFresh = false;
          }
        } else if (overlay.type === 'jobpick') {
          if (!team[overlay.i]) {
            overlay = null;
            overlayFresh = false;
          }
        } else if (overlay.type === 'merge') {
          overlay.picked = [];
        }
      }
      saveState();
      render();
      const text = msg !== null && msg !== undefined && String(msg) ? String(msg) : '已更新整备';
      if (overlay) popupToast(text);
      else toast(text);
    }

    function mountDrag() {
      if (!W.Drag || typeof W.Drag.mount !== 'function') return;
      try {
        const cleanup = W.Drag.mount(root, {
          a: a,
          getRun: function () {
            sync();
            return r;
          },
          canDrag: function () {
            return canDragNow();
          },
          onChange: function (i, msg) {
            handleDragChange(i, msg);
          }
        });
        if (typeof cleanup === 'function') dragCleanup = cleanup;
      } catch (e) {
        dragCleanup = null;
      }
    }

    function handleRefresh() {
      if (disposed || leaving || busy) return;
      sync();
      const goods = Array.isArray(r.shop) ? r.shop : [];
      if (!goods.length) {
        handleFreeRoll();
        return;
      }
      const err = api('roll', r, false);
      if (err) {
        toast(err);
        return;
      }
      sfx('coin');
      saveState();
      shopFresh = true;
      scrollResetKey = 'shop';
      if (tab !== 'shop') {
        tab = 'shop';
        contentFresh = true;
      }
      render();
      toast('已刷新，花费 1 金');
    }

    function handleFreeRoll() {
      if (disposed || leaving || busy) return;
      sync();
      const goods = Array.isArray(r.shop) ? r.shop : [];
      if (goods.length) {
        toast('摊位已经开张，刷新花费 1 金币');
        return;
      }
      const err = api('roll', r, true);
      if (err) {
        toast(err);
        return;
      }
      sfx('wind');
      saveState();
      shopFresh = true;
      scrollResetKey = 'shop';
      tab = 'shop';
      contentFresh = true;
      render();
      toast('摊位已开张，本次免费');
    }

    function handleUpgrade() {
      if (disposed || leaving || busy) return;
      sync();
      const err = api('upgrade', r);
      if (err) {
        toast(err);
        return;
      }
      const eco = readEconomy();
      let tier = eco ? Math.max(1, Math.min(5, Math.round(num(eco.tier)))) : 0;
      if (!tier && r && r.economy && typeof r.economy === 'object') {
        tier = Math.max(1, Math.min(5, Math.round(num(r.economy.tier))));
      }
      if (!tier) tier = 1;
      sfx('charge');
      saveState();
      shopFresh = false;
      render();
      toast('已升至 ' + tier + ' 本，当前货架保留。刷新或下轮必出 ' + tier + ' 星职业卡。');
    }

    function handleRedeem() {
      if (disposed || leaving || busy) return;
      sync();
      const err = api('redeem', r);
      if (err) {
        toast(err);
        return;
      }
      const eco = readEconomy();
      sfx('coin');
      saveState();
      render();
      const detail = eco ? '（本轮上限 ' + intText(eco.cap) + '，余额 ' + intText(r.gold) + '）' : '';
      toast('已使用补给券：本轮金币上限与余额 +3' + detail);
    }

    function ratesOddsHtml(odds) {
      const list = Array.isArray(odds) ? odds : [];
      if (!list.length) return '<span class="camp-empty-inline">已达最高星级</span>';
      let html = '';
      for (let i = 0; i < 5; i++) {
        const value = i < list.length ? Math.max(0, Math.round(num(list[i]))) : 0;
        html += '<span class="camp-count-chip">' + (i + 1) + '星 ' + value + '%</span> ';
      }
      return html;
    }

    function showRatesFallbackModal() {
      const eco = readEconomy();
      if (!eco) {
        toast('商店星级详情暂时无法打开');
        return;
      }
      const tier = intText(eco.tier);
      const cost = Math.max(0, Math.round(num(eco.cost)));
      const capNow = Math.max(0, Math.round(num(eco.cap)));
      const capNext = Math.max(0, Math.round(num(eco.nextCap)));
      const bonus = Math.max(0, Math.round(num(eco.bonus)));
      const temporary = Math.max(0, Math.round(num(eco.temporary)));
      const capNote = bonus || temporary ? '（常驻 +' + bonus + '，临时 +' + temporary + '）' : '';
      const costText = cost > 0 ? '升本费用 ' + cost + ' 金' : '已达最高等级';
      const nextRates = Array.isArray(eco.nextOdds) && eco.nextOdds.length
        ? ratesOddsHtml(eco.nextOdds)
        : '<span class="camp-empty-inline">已达最高星级</span>';
      const html = '<div class="camp-good-modal">'
        + '<div class="camp-gm-head"><span class="camp-stamp big type-relic">' + uiIcon('star', 34) + '</span><div><h3>商店星级与概率</h3><span class="camp-gm-type">当前 ' + esc(tier) + ' 星 · ' + esc(costText) + '</span></div></div>'
        + '<p><b>当前星率：</b>' + ratesOddsHtml(eco.odds) + '</p>'
        + '<p><b>下一级星率：</b>' + nextRates + '</p>'
        + '<p><b>金币上限：</b>本轮 ' + capNow + ' 金' + esc(capNote) + '，下次整备预计 ' + capNext + ' 金。</p>'
        + '<p>升本不改变当前货架，下次刷新或新整备生效；每次升本后的下一批新货保底 1 张新等级职业卡。</p>'
        + '</div>';
      sfx('tap');
      openModal('商店星级与概率', html, 640);
    }

    function handleRates() {
      if (disposed || leaving) return;
      sync();
      if (!W.Market || typeof W.Market.rates !== 'function') {
        showRatesFallbackModal();
        return;
      }
      const ctx = ctxData();
      let ret;
      try {
        ret = W.Market.rates(ctx);
      } catch (e) {
        showRatesFallbackModal();
        return;
      }
      if (ret === undefined || ret === null || ret === true) {
        sfx('tap');
        return;
      }
      if (typeof ret === 'string') {
        if (ret.trim()) {
          sfx('tap');
          openModal('商店星级与概率', ret, 720);
          return;
        }
      } else if (ret && typeof ret === 'object') {
        const html = ret.html !== undefined ? String(ret.html) : (ret.body !== undefined ? String(ret.body) : '');
        if (html) {
          sfx('tap');
          openModal(ret.title ? String(ret.title) : '商店星级与概率', html, Number(ret.width) || 720);
          return;
        }
      }
      showRatesFallbackModal();
    }

    function performBuy(index) {
      if (disposed || leaving) return;
      sync();
      const goods = Array.isArray(r.shop) ? r.shop : [];
      const g = goods[index];
      if (!g) {
        toast('商品不存在或摊位已刷新');
        return;
      }
      const d = describeGood(g);
      if (d.sold) {
        toast('该商品已售出');
        return;
      }
      const before = Object.create(null);
      const oldCards = Array.isArray(r.cards) ? r.cards : [];
      for (let i = 0; i < oldCards.length; i++) {
        const c = oldCards[i];
        if (c && c.uid !== null && c.uid !== undefined) before[String(c.uid)] = true;
      }
      const err = api('buy', r, index);
      if (err) {
        toast(err);
        return;
      }
      sfx('coin');
      saveState();
      const giftName = d.giftKey ? traitLabel(d.giftKey) : '';
      if (d.type === 'card') {
        const newCards = Array.isArray(r.cards) ? r.cards : [];
        let added = null;
        for (let i = 0; i < newCards.length; i++) {
          const c = newCards[i];
          if (c && c.uid !== null && c.uid !== undefined && !before[String(c.uid)]) {
            added = c;
            break;
          }
        }
        if (added) {
          overlay = { type: 'equipCard', uid: String(added.uid), bought: true, gift: d.giftKey || '' };
          overlayFresh = true;
          clearOverlayScroll();
          toast('已购入【' + d.name + '】' + (giftName ? '，赠品特质【' + giftName + '】已入背包' : '') + '，可立即装备');
          render();
        } else {
          tab = 'bag';
          contentFresh = true;
          toast('已购入【' + d.name + '】，职业卡已放入背包');
          render();
        }
      } else {
        toast('已购入【' + d.name + '】' + (giftName ? '，附赠特质【' + giftName + '】' : ''));
        render();
      }
    }

    async function handleBuy(index) {
      if (busy) return;
      sync();
      const goods = Array.isArray(r.shop) ? r.shop : [];
      const g = goods[index];
      if (!g) {
        toast('商品不存在或摊位已刷新');
        return;
      }
      const d = describeGood(g);
      if (d.sold) {
        toast('该商品已售出');
        return;
      }
      let needConfirm = false;
      let cTitle = '';
      let cMsg = '';
      let cYes = '确认购入';
      if (d.type === 'relic' && (hasOwn(LIFE_COST, d.key) || hasOwn(RELIC_NOTE, d.key))) {
        const have = d.cur === 'gems' ? num(r.gems) : num(r.gold);
        if (have < d.price) {
          performBuy(index);
          return;
        }
        needConfirm = true;
        const cost = hasOwn(LIFE_COST, d.key) ? LIFE_COST[d.key] : 0;
        if (cost > 0) {
          cTitle = '确认支付生命购买遗物';
          cMsg = '获得【' + d.name + '】将消耗总生命 ' + cost + ' 点（消耗生命不可致死）。当前总生命 ' + num(r.life) + ' / ' + num(r.cap) + '。确定购入并支付吗？';
          cYes = '确认支付 ' + cost + ' 生命';
        } else {
          cTitle = '确认购买遗物';
          cMsg = '获得【' + d.name + '】会令总生命上限 -100，并将当前总生命压至新上限。当前总生命 ' + num(r.life) + ' / ' + num(r.cap) + '。确定购入吗？';
          cYes = '确认购入';
        }
      }
      if (needConfirm) {
        busy = true;
        const yes = await askConfirm(cTitle, cMsg, cYes);
        if (disposed || leaving) return;
        busy = false;
        if (!yes) return;
      }
      performBuy(index);
    }

    async function handleMergeConfirm() {
      if (busy || disposed || leaving) return;
      sync();
      const groups = getGroups();
      if (!groups.length) {
        popupToast('当前没有可合成的三张同职业同星卡');
        render();
        return;
      }
      let gi = overlay && overlay.type === 'merge' ? toInt(overlay.group, 0) : 0;
      if (gi < 0 || gi >= groups.length) gi = 0;
      const g = groups[gi];
      const valid = Object.create(null);
      for (let i = 0; i < g.uids.length; i++) valid[String(g.uids[i])] = true;
      const picked = (overlay && overlay.type === 'merge' && Array.isArray(overlay.picked) ? overlay.picked : []).filter(function (k) { return valid[k]; }).slice(0, 3);
      if (picked.length !== 3) {
        popupToast('请选择 3 张同职业同星级的卡牌');
        return;
      }
      const team = teamList();
      const equippedPicked = [];
      for (let i = 0; i < team.length; i++) {
        const p = team[i];
        if (p && p.card && picked.indexOf(String(p.card.uid)) !== -1) equippedPicked.push(i);
      }
      const holder = equippedPicked.length ? equippedPicked[0] : -1;
      const losers = equippedPicked.slice(1);
      const jn = jobLabel(g.job);
      const star = clampStar(g.star);
      const nextStar = Math.min(5, star + 1);
      let msg = '将 3 张【' + jn + ' ' + star + '星】合成【' + jn + ' ' + nextStar + '星】。';
      if (holder >= 0) msg += '合成后由 ' + String((team[holder] || {}).name || '队员') + ' 重装新卡';
      else msg += '合成后新卡放入背包';
      if (losers.length) {
        msg += '；' + losers.map(function (ti) { return String((team[ti] || {}).name || '队员'); }).join('、') + ' 将失去职业并退下已装备技能';
      }
      msg += '。完成后须三选一本职业技能，只能领取一次。确定合成吗？';
      busy = true;
      const yes = await askConfirm('确认手动合卡', msg, '确认合成');
      if (disposed || leaving) return;
      busy = false;
      if (!yes) return;
      sync();
      const nowGroups = getGroups();
      let target = null;
      for (let i = 0; i < nowGroups.length; i++) {
        if (nowGroups[i].job === g.job && clampStar(nowGroups[i].star) === star) {
          target = nowGroups[i];
          break;
        }
      }
      const curUids = [];
      let stale = !target;
      if (target) {
        for (let i = 0; i < picked.length; i++) {
          let found = null;
          for (let j = 0; j < target.uids.length; j++) {
            if (String(target.uids[j]) === picked[i]) {
              found = target.uids[j];
              break;
            }
          }
          if (found === null) {
            stale = true;
            break;
          }
          curUids.push(found);
        }
      }
      if (stale || curUids.length !== 3) {
        popupToast('卡牌已变化，请重新选择三张卡');
        render();
        return;
      }
      const err = api('merge', r, curUids);
      if (err) {
        popupToast(err);
        if (r.pending) {
          overlay = null;
          overlayFresh = false;
          render();
          pumpPending();
        }
        return;
      }
      sfx('merge');
      saveState();
      overlay = null;
      overlayFresh = false;
      if (holder >= 0) sel = holder;
      let okMsg = '合成成功：获得【' + jn + ' ' + nextStar + '星】';
      if (losers.length) {
        okMsg += '，' + losers.map(function (ti) { return String((team[ti] || {}).name || '队员'); }).join('、') + ' 失去职业';
      }
      toast(okMsg);
      render();
      pumpPending();
    }

    async function handleTraitSlot(slot) {
      if (busy || disposed || leaving) return;
      sync();
      if (!overlay || overlay.type !== 'traits') return;
      const i = overlay.i;
      const p = teamList()[i];
      if (!p) return;
      const b = toInt(overlay.pickTrait, -1);
      const bag = Array.isArray(r.traits) ? r.traits : [];
      if (b < 0 || b >= bag.length || !bag[b]) {
        popupToast('特质已变化，请重新选择');
        overlay.pickTrait = -1;
        render();
        return;
      }
      const tr = bag[b];
      const key = String(tr.key);
      const star = clampStar(tr.star);
      const traits = Array.isArray(p.traits) ? p.traits : [];
      const merge = traitMergePossible(p, tr);
      let old = null;
      if (slot >= 0 && slot < traits.length) old = traits[slot];
      if (merge || slot < 0 || !old) {
        const err = api('trait', r, i, b, -1);
        finishTraitSlot(err, key, star, merge, null);
        return;
      }
      if (traitSameInSlot(p, slot, tr)) {
        popupToast(SAME_TRAIT_SLOT_MSG);
        return;
      }
      const oldStar = clampStar(old.star);
      const oldName = traitLabel(old.key);
      const msg = '将销毁【' + oldName + ' ' + oldStar + '星】（' + traitVal(old.key, oldStar) + '），并用【' + traitLabel(key) + ' ' + star + '星】（' + traitVal(key, star) + '）替换。销毁后旧特质无法找回，确定继续吗？';
      busy = true;
      const yes = await askConfirm('销毁并替换特质？', msg, '确认销毁并替换');
      if (disposed || leaving) return;
      busy = false;
      if (!yes) return;
      const err = api('trait', r, i, b, slot);
      finishTraitSlot(err, key, star, false, old);
    }

    function finishTraitSlot(err, key, star, merged, old) {
      if (err) {
        popupToast(err);
        if (overlay && overlay.type === 'traits') overlay.pickTrait = -1;
        render();
        return;
      }
      sfx(merged ? 'merge' : 'switch');
      saveState();
      if (overlay && overlay.type === 'traits') overlay.pickTrait = -1;
      if (merged) popupToast('触发三份合成：【' + traitLabel(key) + '】升至 ' + Math.min(5, star + 1) + '星');
      else if (old) popupToast('已销毁【' + traitLabel(old.key) + '】并装备【' + traitLabel(key) + ' ' + star + '星】');
      else popupToast('已装备特质【' + traitLabel(key) + ' ' + star + '星】');
      render();
    }

    function handleNext() {
      if (busy || disposed || leaving) return;
      sync();
      if (r.pending) {
        schedulePump(0);
        popupToast('请先完成本职业技能三选一');
        return;
      }
      const last = r.last && typeof r.last === 'object' ? r.last : null;
      const boss = !!(r.node && r.node.kind === 'boss');
      const bossWin = !!(boss && r.won && last && last.win === true);
      const err = runApi('next', r);
      if (err) {
        toast(err);
        return;
      }
      if (bossWin) {
        sfx('win');
        toast('首领已击破，进入结算');
      } else {
        sfx('wind');
      }
      saveState();
      leaving = true;
      try {
        if (a && typeof a.go === 'function') a.go('run');
        else {
          leaving = false;
          toast('画面切换暂不可用');
        }
      } catch (e) {
        leaving = false;
        toast('无法进入下一画面');
      }
    }

    function handleRetry() {
      if (busy || disposed || leaving) return;
      sync();
      if (r.pending) {
        schedulePump(0);
        popupToast('请先完成本职业技能三选一');
        return;
      }
      const err = runApi('retry', r);
      if (err) {
        toast(err);
        return;
      }
      sfx('wind');
      saveState();
      leaving = true;
      try {
        if (a && typeof a.go === 'function') a.go('run');
        else {
          leaving = false;
          toast('画面切换暂不可用');
        }
      } catch (e) {
        leaving = false;
        toast('无法进入重试画面');
      }
    }

    function schedulePump(delay) {
      if (disposed) return;
      if (pumpTimer) clearTimeout(pumpTimer);
      const wait = typeof delay === 'number' ? delay : 30;
      pumpTimer = setTimeout(function () {
        pumpTimer = 0;
        pumpPending();
      }, wait);
    }

    function pumpPending() {
      if (disposed || leaving || prompting) return;
      sync();
      const pending = r.pending;
      if (!pending || !Array.isArray(pending.options) || !pending.options.length) return;
      prompting = true;
      const jobKey = pending.job !== null && pending.job !== undefined ? String(pending.job) : '';
      const jn = jobLabel(jobKey);
      const options = pending.options.slice();
      const sig = jobKey + '|' + options.map(String).join(',');
      const labels = options.map(function (k, idx) {
        const info = getSkill(k);
        const nm = info && info.name ? String(info.name) : String(k);
        const cost = info && info.cost !== null && info.cost !== undefined ? String(info.cost) : '?';
        return (idx + 1) + '. ' + nm + '（消耗' + cost + '体力）';
      });
      let html = '<div class="camp-pending camp-pending-' + jobClassKey(jobKey) + '">';
      html += '<p class="camp-pending-lead">合成获得一次 <b>' + esc(jn) + '</b> 的本职业技能领悟。请从下方三选一（<b>只能领取一次</b>），获选技能会进入背包，之后可装备给对应职业的队员。</p>';
      html += '<ol class="camp-pending-list">';
      for (let k = 0; k < options.length; k++) {
        const key = String(options[k]);
        const info = getSkill(key);
        const nm = info && info.name ? String(info.name) : key;
        const cost = info && info.cost !== null && info.cost !== undefined ? String(info.cost) : '?';
        const desc = info && info.desc ? String(info.desc) : '技能详情缺失';
        html += '<li><span class="camp-pending-num">' + (k + 1) + '</span><div><b>' + esc(nm) + '</b><span class="camp-pending-cost">消耗 ' + esc(cost) + ' 体力</span><p>' + esc(desc) + '</p></div></li>';
      }
      html += '</ol><p class="camp-pending-tip">' + uiIcon('lock', 17) + '<span>此奖励必须领取后才能继续整备，无法关闭或跳过。</span></p></div>';
      if (!a || typeof a.ask !== 'function') {
        prompting = false;
        return;
      }
      let ret;
      try {
        ret = a.ask('合成奖励 · 本职业技能三选一', html, labels);
      } catch (e) {
        prompting = false;
        schedulePump(140);
        return;
      }
      Promise.resolve(ret).then(function (idx) {
        if (disposed || leaving) return;
        prompting = false;
        sync();
        const cur = r.pending;
        if (!cur || !Array.isArray(cur.options) || !cur.options.length) {
          render();
          return;
        }
        const curSig = (cur.job !== null && cur.job !== undefined ? String(cur.job) : '') + '|' + cur.options.map(String).join(',');
        if (curSig !== sig) {
          schedulePump(0);
          return;
        }
        const n = Number(idx);
        if (!Number.isInteger(n) || n < 0 || n >= cur.options.length) {
          popupToast('请选择一项技能奖励');
          schedulePump(30);
          return;
        }
        const key = String(cur.options[n]);
        const err = api('choose', r, key);
        if (err) {
          popupToast(err);
          schedulePump(100);
          return;
        }
        sfx('choose');
        saveState();
        toast('已领取技能【' + skillLabel(key) + '】，已放入背包');
        render();
        schedulePump(0);
      }, function () {
        prompting = false;
        if (!disposed && !leaving) {
          popupToast('技能奖励尚未选择');
          schedulePump(140);
        }
      }).catch(function () {
        prompting = false;
        if (!disposed && !leaving) schedulePump(160);
      });
    }

    function handleCardEquipTarget(el) {
      if (busy || disposed || leaving) return;
      sync();
      if (!overlay || overlay.type !== 'equipCard') return;
      const i = toInt(el.getAttribute('data-i'), -1);
      const team = teamList();
      if (i < 0 || i >= team.length || !team[i]) return;
      const card = findBagCard(overlay.uid);
      if (!card) {
        toast('这张职业卡已不在背包');
        render();
        return;
      }
      const jobKey = card.job !== null && card.job !== undefined ? String(card.job) : null;
      const star = clampStar(card.star);
      const who = String(team[i].name || '队员');
      const err = api('equip', r, i, card.uid);
      if (err) {
        popupToast(err);
        return;
      }
      sfx('switch');
      saveState();
      overlay = null;
      overlayFresh = false;
      sel = i;
      toast('已为' + who + '装备【' + jobLabel(jobKey) + ' ' + star + '星】');
      render();
    }

    function handleAction(act, el, ev) {
      switch (act) {
        case 'overlay-backdrop':
          if (ev.target !== el) return;
          closeOrCancelOverlay(true);
          return;
        case 'close-overlay':
          closeOverlay();
          return;
        case 'tab': {
          const t = el.getAttribute('data-tab');
          if (t === 'shop' || t === 'bag' || t === 'equip') {
            if (tab !== t) {
              tab = t;
              contentFresh = true;
              sfx('tap');
              render();
            }
          }
          return;
        }
        case 'select-member': {
          const i = toInt(el.getAttribute('data-i'), -1);
          const team = teamList();
          if (i >= 0 && i < team.length && team[i] && i !== sel) {
            sel = i;
            memberPop = true;
            sfx('tap');
            render();
          }
          return;
        }
        case 'good-info':
          showGoodModal(toInt(el.getAttribute('data-index'), -1));
          return;
        case 'buy':
          Promise.resolve(handleBuy(toInt(el.getAttribute('data-index'), -1))).catch(function () {
            busy = false;
            if (!disposed) toast('购买操作失败，请重试');
          });
          return;
        case 'refresh':
          handleRefresh();
          return;
        case 'free-roll':
        case 'roll-free':
          handleFreeRoll();
          return;
        case 'upgrade':
          handleUpgrade();
          return;
        case 'redeem':
          handleRedeem();
          return;
        case 'rates':
          handleRates();
          return;
        case 'bag-filter': {
          const nextFilter = String(el.getAttribute('data-filter') || 'all');
          if (BAG_FILTERS.indexOf(nextFilter) === -1) return;
          if (filter !== nextFilter) {
            filter = nextFilter;
            contentFresh = true;
            scrollResetKey = 'bag';
            sfx('tap');
            render();
          }
          return;
        }
        case 'open-codex':
          showCodexModal();
          return;
        case 'open-relic':
          showRelicModal(el.getAttribute('data-key') || '');
          return;
        case 'merge-open':
          openOverlay({ type: 'merge', group: 0, picked: [] });
          return;
        case 'merge-group':
          if (overlay && overlay.type === 'merge') {
            overlay.group = toInt(el.getAttribute('data-g'), 0);
            overlay.picked = [];
            sfx('tap');
            render();
          }
          return;
        case 'merge-pick': {
          if (!overlay || overlay.type !== 'merge') return;
          const uidStr = String(el.getAttribute('data-uid') || '');
          const groups = getGroups();
          const gi = toInt(overlay.group, 0);
          const g = groups[gi];
          if (!g) {
            popupToast('卡牌已变化，请重新选择');
            render();
            return;
          }
          let exists = false;
          for (let i = 0; i < g.uids.length; i++) {
            if (String(g.uids[i]) === uidStr) {
              exists = true;
              break;
            }
          }
          if (!exists) {
            popupToast('卡牌已变化，请重新选择');
            render();
            return;
          }
          if (!Array.isArray(overlay.picked)) overlay.picked = [];
          const at = overlay.picked.indexOf(uidStr);
          if (at >= 0) {
            overlay.picked.splice(at, 1);
            sfx('switch');
            render();
          } else if (overlay.picked.length >= 3) {
            popupToast('一次只能选择 3 张卡牌');
          } else {
            overlay.picked.push(uidStr);
            sfx('switch');
            render();
          }
          return;
        }
        case 'merge-confirm':
          Promise.resolve(handleMergeConfirm()).catch(function () {
            busy = false;
            if (!disposed) popupToast('合卡操作失败，请重试');
          });
          return;
        case 'card-equip-open': {
          const uid = String(el.getAttribute('data-uid') || '');
          if (!findBagCard(uid)) {
            toast('这张职业卡已不在背包');
            render();
            return;
          }
          openOverlay({ type: 'equipCard', uid: uid, bought: false });
          return;
        }
        case 'card-equip-target':
          handleCardEquipTarget(el);
          return;
        case 'card-equip-keep': {
          if (!overlay || overlay.type !== 'equipCard') return;
          const wasBought = !!overlay.bought;
          overlay = null;
          overlayFresh = false;
          if (wasBought) {
            tab = 'bag';
            contentFresh = true;
            toast('职业卡已留在背包');
          }
          sfx('tap');
          render();
          return;
        }
        case 'open-jobpick': {
          const team = teamList();
          const i = toInt(el.getAttribute('data-i'), sel);
          if (i >= 0 && i < team.length && team[i]) openOverlay({ type: 'jobpick', i: i });
          return;
        }
        case 'jobpick-equip': {
          if (!overlay || overlay.type !== 'jobpick') return;
          const i = overlay.i;
          const team = teamList();
          if (!team[i]) return;
          const uid = String(el.getAttribute('data-uid') || '');
          const card = findBagCard(uid);
          if (!card) {
            popupToast('这张职业卡已不在背包');
            render();
            return;
          }
          const cj = card.job !== null && card.job !== undefined ? String(card.job) : null;
          const star = clampStar(card.star);
          const err = api('equip', r, i, card.uid);
          if (err) {
            popupToast(err);
            return;
          }
          sfx('switch');
          saveState();
          overlay = null;
          overlayFresh = false;
          sel = i;
          toast('已为' + String(team[i].name || '队员') + '装备【' + jobLabel(cj) + ' ' + star + '星】');
          render();
          return;
        }
        case 'jobpick-unequip': {
          if (!overlay || overlay.type !== 'jobpick') return;
          const i = overlay.i;
          const err = api('unequip', r, i);
          if (err) {
            popupToast(err);
            return;
          }
          sfx('drop');
          saveState();
          overlay = null;
          overlayFresh = false;
          sel = i;
          toast('已卸下职业');
          render();
          return;
        }
        case 'ammo': {
          const team = teamList();
          const i = toInt(el.getAttribute('data-i'), sel);
          if (i < 0 || i >= team.length || !team[i]) return;
          const err = api('ammo', r, i);
          if (err) {
            toast(err);
            return;
          }
          sfx('switch');
          saveState();
          const np = r.team[i];
          const ammo = num(np.ammo) === 1;
          toast('已切换为【' + jobAmmoLabel(currentJob(np), ammo) + '】');
          render();
          return;
        }
        case 'unequip': {
          const team = teamList();
          const i = toInt(el.getAttribute('data-i'), sel);
          if (i < 0 || i >= team.length || !team[i]) return;
          const err = api('unequip', r, i);
          if (err) {
            toast(err);
            return;
          }
          sfx('drop');
          saveState();
          toast('已卸下职业，职业卡回到背包');
          render();
          return;
        }
        case 'open-skills': {
          const team = teamList();
          const i = toInt(el.getAttribute('data-i'), sel);
          if (i >= 0 && i < team.length && team[i]) openOverlay({ type: 'skills', i: i, pickSkill: -1 });
          return;
        }
        case 'open-traits': {
          const team = teamList();
          const i = toInt(el.getAttribute('data-i'), sel);
          if (i >= 0 && i < team.length && team[i]) openOverlay({ type: 'traits', i: i, pickTrait: -1 });
          return;
        }
        case 'bag-skill-target': {
          const b = toInt(el.getAttribute('data-bag'), -1);
          const bag = Array.isArray(r.skills) ? r.skills : [];
          if (b >= 0 && b < bag.length) openOverlay({ type: 'skills', i: sel, pickSkill: b });
          return;
        }
        case 'bag-trait-target': {
          const b = toInt(el.getAttribute('data-bag'), -1);
          const bag = Array.isArray(r.traits) ? r.traits : [];
          if (b >= 0 && b < bag.length) openOverlay({ type: 'traits', i: sel, pickTrait: b });
          return;
        }
        case 'skill-forget': {
          const team = teamList();
          const i = toInt(el.getAttribute('data-i'), sel);
          const slot = toInt(el.getAttribute('data-slot'), -1);
          const p = team[i];
          if (!p) return;
          const oldKey = p.skills && p.skills[slot] ? String(p.skills[slot]) : '';
          const err = api('forget', r, i, slot);
          if (err) {
            if (overlay) popupToast(err);
            else toast(err);
            return;
          }
          sfx('drop');
          saveState();
          if (overlay && overlay.type === 'skills') overlay.pickSkill = -1;
          const forgetMsg = oldKey ? '已卸下技能【' + skillLabel(oldKey) + '】' : '已卸下技能';
          if (overlay) popupToast(forgetMsg);
          else toast(forgetMsg);
          render();
          return;
        }
        case 'skill-auto': {
          if (!overlay || overlay.type !== 'skills') return;
          const i = overlay.i;
          const p = teamList()[i];
          if (!p) return;
          const bag = Array.isArray(r.skills) ? r.skills : [];
          const b = toInt(el.getAttribute('data-bag'), -1);
          if (b < 0 || b >= bag.length) {
            popupToast('技能已变化，请重新选择');
            render();
            return;
          }
          const key = bag[b] !== null && bag[b] !== undefined ? String(bag[b]) : '';
          const info = getSkill(key);
          const jk = currentJob(p);
          const equipped = Array.isArray(p.skills) ? p.skills.map(String) : [];
          if (!jk) {
            popupToast('空职业无法装备技能，请先换职业');
            return;
          }
          if (info && info.job && String(info.job) !== jk) {
            popupToast('该技能属于' + jobLabel(info.job) + '，与当前职业不符');
            return;
          }
          if (equipped.indexOf(key) !== -1) {
            popupToast('该技能已经装备');
            return;
          }
          if (equipped.length >= 3) {
            overlay.pickSkill = b;
            sfx('tap');
            popupToast('技能栏已满，请选择要替换的技能槽');
            render();
            return;
          }
          const err = api('learn', r, i, key, -1);
          if (err) {
            popupToast(err);
            return;
          }
          sfx('choose');
          saveState();
          overlay.pickSkill = -1;
          popupToast('已装备技能【' + skillLabel(key) + '】');
          render();
          return;
        }
        case 'skill-target': {
          if (!overlay || overlay.type !== 'skills') return;
          const b = toInt(el.getAttribute('data-bag'), -1);
          const bag = Array.isArray(r.skills) ? r.skills : [];
          if (b < 0 || b >= bag.length) {
            popupToast('技能已变化，请重新选择');
            render();
            return;
          }
          overlay.pickSkill = b;
          sfx('tap');
          popupToast('请选择目标技能槽位');
          render();
          return;
        }
        case 'skill-cancel-pick':
          if (overlay && overlay.type === 'skills') cancelPickOnly();
          return;
        case 'skill-slot': {
          if (!overlay || overlay.type !== 'skills') return;
          const i = overlay.i;
          const p = teamList()[i];
          if (!p) return;
          const b = toInt(overlay.pickSkill, -1);
          const bag = Array.isArray(r.skills) ? r.skills : [];
          if (b < 0 || b >= bag.length) {
            popupToast('技能已变化，请重新选择');
            overlay.pickSkill = -1;
            render();
            return;
          }
          const key = bag[b] !== null && bag[b] !== undefined ? String(bag[b]) : '';
          const s = toInt(el.getAttribute('data-slot'), -1);
          const equipped = Array.isArray(p.skills) ? p.skills : [];
          const filled = s >= 0 && s < equipped.length;
          const argSlot = filled ? s : -1;
          const err = api('learn', r, i, key, argSlot);
          if (err) {
            popupToast(err);
            overlay.pickSkill = -1;
            render();
            return;
          }
          sfx('choose');
          saveState();
          overlay.pickSkill = -1;
          popupToast('已装备技能【' + skillLabel(key) + '】' + (filled ? '，替换原技能' : ''));
          render();
          return;
        }
        case 'trait-expand': {
          const team = teamList();
          const i = toInt(el.getAttribute('data-i'), sel);
          if (i < 0 || i >= team.length || !team[i]) return;
          const err = api('expand', r, i);
          if (err) {
            if (overlay) popupToast(err);
            else toast(err);
            return;
          }
          sfx('charge');
          saveState();
          if (overlay && overlay.type === 'traits') overlay.pickTrait = -1;
          const expandMsg = '特质槽 +1，消耗扣带 ×1';
          if (overlay) popupToast(expandMsg);
          else toast(expandMsg);
          render();
          return;
        }
        case 'trait-take': {
          const team = teamList();
          const i = toInt(el.getAttribute('data-i'), sel);
          const slot = toInt(el.getAttribute('data-slot'), -1);
          const p = team[i];
          if (!p) return;
          const old = p.traits && p.traits[slot] ? p.traits[slot] : null;
          const oldName = old ? traitLabel(old.key) : '';
          const usedLoom = hasRelic('loom');
          const err = api('take', r, i, slot);
          if (err) {
            if (overlay) popupToast(err);
            else toast(err);
            return;
          }
          sfx('drop');
          saveState();
          if (overlay && overlay.type === 'traits') overlay.pickTrait = -1;
          const takeMsg = oldName ? '已取下特质【' + oldName + '】，归还背包' + (usedLoom ? '（织机无损）' : '（消耗蚕丝×1）') : '已取下特质';
          if (overlay) popupToast(takeMsg);
          else toast(takeMsg);
          render();
          return;
        }
        case 'trait-auto': {
          if (!overlay || overlay.type !== 'traits') return;
          const i = overlay.i;
          const p = teamList()[i];
          if (!p) return;
          const bag = Array.isArray(r.traits) ? r.traits : [];
          const b = toInt(el.getAttribute('data-bag'), -1);
          if (b < 0 || b >= bag.length || !bag[b]) {
            popupToast('特质已变化，请重新选择');
            render();
            return;
          }
          const tr = bag[b];
          const key = String(tr.key);
          const star = clampStar(tr.star);
          const slots = slotCountOf(p);
          if (slots <= 0) {
            popupToast('没有特质槽，请先使用扣带扩槽');
            return;
          }
          const traits = Array.isArray(p.traits) ? p.traits : [];
          const merge = traitMergePossible(p, tr);
          const empty = traits.length < slots;
          if (!merge && !empty) {
            overlay.pickTrait = b;
            sfx('tap');
            popupToast('特质槽已满，请选择要替换并销毁的旧特质槽位');
            render();
            return;
          }
          const err = api('trait', r, i, b, -1);
          if (err) {
            popupToast(err);
            overlay.pickTrait = -1;
            render();
            return;
          }
          sfx(merge ? 'merge' : 'switch');
          saveState();
          overlay.pickTrait = -1;
          popupToast(merge ? '触发三份合成：【' + traitLabel(key) + '】升至 ' + Math.min(5, star + 1) + '星' : '已装备特质【' + traitLabel(key) + ' ' + star + '星】');
          render();
          return;
        }
        case 'trait-target': {
          if (!overlay || overlay.type !== 'traits') return;
          const b = toInt(el.getAttribute('data-bag'), -1);
          const bag = Array.isArray(r.traits) ? r.traits : [];
          if (b < 0 || b >= bag.length || !bag[b]) {
            popupToast('特质已变化，请重新选择');
            render();
            return;
          }
          overlay.pickTrait = b;
          sfx('tap');
          popupToast('请选择目标槽位：空槽直接放入，已有特质会先确认销毁');
          render();
          return;
        }
        case 'trait-cancel-pick':
          if (overlay && overlay.type === 'traits') cancelPickOnly();
          return;
        case 'trait-slot':
          Promise.resolve(handleTraitSlot(toInt(el.getAttribute('data-slot'), -1))).catch(function () {
            busy = false;
            if (!disposed) popupToast('特质操作失败，请重试');
          });
          return;
        case 'run-next':
          handleNext();
          return;
        case 'run-retry':
          handleRetry();
          return;
        default:
          return;
      }
    }

    function onClick(ev) {
      if (disposed || leaving || busy || isDragActive()) return;
      const el = ev.target && typeof ev.target.closest === 'function' ? ev.target.closest('[data-act]') : null;
      if (!el || !root.contains(el)) return;
      sync();
      if (r.pending) {
        schedulePump(0);
        return;
      }
      const act = el.getAttribute('data-act');
      if (!act) return;
      handleAction(act, el, ev);
    }

    function onRootKey(ev) {
      if (disposed || leaving || isDragActive()) return;
      const key = ev.key || '';
      if (key !== 'Enter' && key !== ' ' && key !== 'Spacebar') return;
      const t = ev.target;
      if (!t || typeof t.getAttribute !== 'function') return;
      const tag = t.tagName ? String(t.tagName).toUpperCase() : '';
      if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!t.getAttribute('data-act')) return;
      ev.preventDefault();
      if (typeof t.click === 'function') t.click();
    }

    function hasBlockingModal() {
      if (overlay || prompting) return true;
      try {
        if (a && typeof a.modalOpen === 'function' && a.modalOpen()) return true;
      } catch (e) {
        // 忽略控制器查询异常。
      }
      try {
        if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return false;
        const selector = '.camp-good-modal, .camp-codex, .modal, .modal-layer, .modal-backdrop, .wg-modal, .keys-modal, .keys-layer, [data-modal], [role="dialog"][aria-modal="true"]';
        const list = document.querySelectorAll(selector);
        for (let i = 0; i < list.length; i++) {
          const el = list[i];
          const hasText = !!(el && el.textContent && el.textContent.trim());
          const hasChild = !!(el && typeof el.querySelector === 'function' && el.querySelector('*'));
          if (!hasText && !hasChild) continue;
          let cur = el;
          let visible = true;
          while (cur && cur.nodeType === 1) {
            if (cur.hidden) {
              visible = false;
              break;
            }
            try {
              if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
                const cs = window.getComputedStyle(cur);
                if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0)) {
                  visible = false;
                  break;
                }
              }
            } catch (e) {
              // 忽略样式查询异常，按可见处理。
            }
            cur = cur.parentElement;
          }
          if (visible) return true;
        }
      } catch (e) {
        // 忽略 DOM 查询异常。
      }
      return false;
    }

    function onWindowKey(ev) {
      if (disposed || leaving || busy) return;
      if (ev.isComposing || ev.repeat) return;
      try {
        if (a && typeof a.paused === 'function' && a.paused()) return;
      } catch (e) {
        // 忽略控制器异常。
      }
      if (isDragActive()) return;
      const key = ev.key || '';
      let action = '';
      try {
        if (W.Keys && typeof W.Keys.match === 'function') {
          const matched = W.Keys.match(ev, 'camp');
          action = typeof matched === 'string' ? matched : '';
        }
      } catch (e) {
        action = '';
      }
      if (key === 'Escape' || key === 'Esc' || action === 'Escape') {
        if (prompting) return;
        if (overlay) {
          ev.preventDefault();
          if (hasPickMode()) cancelPickOnly();
          else closeOverlay();
        }
        return;
      }
      if (action !== 'roll') return;
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const t = ev.target;
      const tag = t && t.tagName ? String(t.tagName).toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      if (prompting) return;
      sync();
      if (r.pending) {
        schedulePump(0);
        return;
      }
      if (hasBlockingModal()) return;
      if (tab !== 'shop') return;
      ev.preventDefault();
      handleRefresh();
    }

    function onKeysChanged() {
      if (disposed || leaving) return;
      if (isDragActive()) return;
      render();
    }

    root.addEventListener('click', onClick);
    root.addEventListener('keydown', onRootKey);
    window.addEventListener('keydown', onWindowKey);
    window.addEventListener('wg-keys-changed', onKeysChanged);

    sync();
    if (W.Cards && typeof W.Cards.ensureEconomy === 'function') {
      let changed = false;
      try {
        changed = !!W.Cards.ensureEconomy(r);
      } catch (e) {
        changed = false;
      }
      if (changed) saveState();
    }
    const initialShop = Array.isArray(r.shop) ? r.shop : [];
    if (!initialShop.length) {
      const err = api('roll', r, true);
      if (err) toast(err);
      else {
        shopFresh = true;
        saveState();
      }
    }

    openingKey = findOpeningKey();
    render();
    mountDrag();
    pumpPending();

    return function cleanup() {
      if (disposed) return;
      if (footToastTimer) {
        clearTimeout(footToastTimer);
        footToastTimer = 0;
      }
      if (footToastText) {
        footToastText = '';
        restoreFootToast();
      }
      disposed = true;
      leaving = true;
      if (pumpTimer) {
        clearTimeout(pumpTimer);
        pumpTimer = 0;
      }
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onRootKey);
      window.removeEventListener('keydown', onWindowKey);
      window.removeEventListener('wg-keys-changed', onKeysChanged);
      if (dragCleanup) {
        const cleanupDrag = dragCleanup;
        dragCleanup = null;
        try {
          cleanupDrag();
        } catch (e) {
          // 忽略拖动清理异常。
        }
      }
      root.classList.remove('camp-screen');
    };
  }

  W.Camp = W.Camp || {};
  W.Camp.mount = mount;
})();
