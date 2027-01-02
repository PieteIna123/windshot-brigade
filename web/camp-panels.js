(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.CampParts ||= {};

  W.CampParts.panels = function createPanels({ campView, selectors, format, options }) {
    const { bagReadySummary, getGroups, hasRelic, itemCount, openingEquipLine, teamList } = selectors;
    const {
      clampStar, currentJob, dataStats, esc, getRelic, getSkill, getTrait,
      jobAmmoLabel, jobClassKey, jobIconKey, jobLabel, num, relicIconKey,
      rollKeyLabel, skillLabel, slotCountOf, starChip, starsHtml, statTilesHtml,
      traitIconKey, traitLabel, traitVal, uiIcon
    } = format;
    const { bagHtml, readEconomy, shopHtml } = options;

    function footerHtml() {
      const last = campView.r.last && typeof campView.r.last === 'object' ? campView.r.last : null;
      const boss = !!(campView.r.node && campView.r.node.kind === 'boss');
      const failed = !!(last && last.win === false && !campView.r.won);
      const bossWin = !!(boss && campView.r.won && last && last.win === true);
      let cls = 'is-idle';
      let title = '营地整备';
      let sub = '整理技能与特质，补给完成后继续出发。';
      let primaryIcon = 'flag';
      if (bossWin) {
        cls = 'is-bosswin';
        title = '首领已击破！';
        sub = '整备完成后进入结算，领取本局战果。';
        primaryIcon = 'trophy';
      } else if (failed) {
        cls = 'is-fail';
        const cost = Math.max(0, Math.round(num(last.cost)));
        const lost = Math.max(0, Math.round(num(last.lost)));
        title = '战败 · 已扣总血 ' + cost;
        const lostText = lost > 0 ? '阵亡 ' + lost + ' 人 · ' : '';
        if (boss) {
          sub = lostText + '首领关不可跳过，请重试本关（金币与货架保留）后再战。';
        } else {
          sub = lostText + '可重试本关（金币与货架保留），或整备完成后跳过；首领关不可跳过。';
        }
      } else if (last && last.win === true) {
        cls = 'is-win';
        title = '本关胜利';
        sub = '整备完成后继续航线。' + (last.bonus ? ' 额外奖励：' + String(last.bonus) : '');
        primaryIcon = 'flag';
      } else if (campView.r.step === 'plan') {
        cls = 'is-plan';
        title = '战前整备';
        sub = openingEquipLine() || '本轮剩余金币进入下一关会清零';
        primaryIcon = 'flag';
      }
      const retry = failed
        ? '<button type="button" class="btn danger camp-foot-btn camp-retry" data-act="run-retry">' + uiIcon('retry', 20) + '<span>重试' + (boss ? '首领' : '本关') + '</span></button>'
        : '';
      return '<footer class="camp-foot ' + cls + '">'
        + '<div class="camp-foot-info" aria-live="polite" aria-atomic="true">'
        + '<div class="camp-foot-title">' + uiIcon(failed ? 'flag' : (bossWin ? 'trophy' : 'flag'), 20) + '<span>' + esc(title) + '</span></div>'
        + '<div class="camp-foot-sub" title="' + esc(sub) + '">' + esc(sub) + '</div>'
        + '</div>'
        + '<div class="camp-foot-actions">' + retry
        + '<button type="button" class="btn hot camp-foot-btn camp-next" data-act="run-next">' + uiIcon(primaryIcon, 20) + '<span>整备完成</span></button>'
        + '</div></footer>';
    }

    function equipHtml() {
      const team = teamList();
      const p = team[campView.sel] || null;
      if (!p) return '<div class="camp-equip"><div class="camp-empty-line">没有可整备的队员。</div></div>';
      const name = p.name !== undefined && p.name !== null ? String(p.name) : '队员';
      const jobKey = currentJob(p);
      const star = p.card ? clampStar(p.card.star) : 0;
      const jobCls = jobClassKey(jobKey);
      const ammo = num(p.ammo) === 1 ? 1 : 0;
      const ammoInfo = W.D.ammoInfo(jobKey, ammo);
      const skills = Array.isArray(p.skills) ? p.skills : [];
      const traits = Array.isArray(p.traits) ? p.traits : [];
      const slots = slotCountOf(p);
      const hasLoom = hasRelic('loom');
      const silk = itemCount('silk');
      const slotItems = itemCount('slot');
      const canTake = hasLoom || silk > 0;

      let skillList = '';
      for (let s = 0; s < 3; s++) {
        const key = skills[s] ? String(skills[s]) : '';
        if (key) {
          const info = getSkill(key);
          const cost = info && info.cost !== null && info.cost !== undefined ? String(info.cost) : '';
          const skillName = skillLabel(key);
          const skillDesc = info && info.desc ? String(info.desc) : '技能详情缺失';
          skillList += '<div class="camp-eq-slot is-filled" title="' + esc(skillName + (cost !== '' ? '（消耗' + cost + '体力）' : '') + '：' + skillDesc) + '">'
            + '<span class="camp-bag-ic skill-ic" aria-hidden="true">' + uiIcon('skill', 21) + '</span>'
            + '<div class="camp-eq-slot-main"><div class="camp-eq-slot-title">' + esc(skillName) + (cost !== '' ? ' <span class="camp-cost">消耗' + esc(cost) + '体力</span>' : '') + '</div><div class="camp-eq-slot-sub is-full">' + esc(skillDesc) + '</div></div>'
            + '<button type="button" class="camp-row-btn subtle" data-act="skill-forget" data-i="' + campView.sel + '" data-slot="' + s + '">' + uiIcon('down', 15) + '<span>卸下</span></button>'
            + '</div>';
        } else {
          skillList += '<div class="camp-eq-slot is-empty" role="group" aria-label="' + esc('空技能槽 ' + (s + 1) + '，共 3 个') + '">'
            + '<span class="camp-bag-ic empty-ic" aria-hidden="true">' + uiIcon('plus', 21) + '</span>'
            + '<div class="camp-eq-slot-main"><div class="camp-eq-slot-title">空技能槽</div></div>'
            + '</div>';
        }
      }

      const slotTotal = Math.max(slots, traits.length);
      let traitList = '';
      if (slotTotal <= 0) {
        traitList = '<div class="camp-empty-line">没有特质槽。可使用扣带扩槽。</div>';
      } else {
        for (let s = 0; s < slotTotal; s++) {
          const tr = traits[s];
          if (tr) {
            const key = String(tr.key);
            const tstar = clampStar(tr.star);
            const disabled = canTake ? '' : 'disabled';
            const title = canTake ? (hasLoom ? '织机生效：无损取下并归还背包' : '消耗蚕丝×1取下并归还背包') : '需要织机遗物或蚕丝道具';
            const traitDesc = (getTrait(key) || {}).desc || '特质';
            traitList += '<div class="camp-eq-slot is-filled" title="' + esc(traitLabel(key) + ' ' + tstar + '星：' + traitDesc) + '">'
              + '<span class="camp-bag-ic trait-ic s' + tstar + '" aria-hidden="true">' + uiIcon(traitIconKey(key), 21) + '</span>'
              + '<div class="camp-eq-slot-main"><div class="camp-eq-slot-title">' + esc(traitLabel(key)) + ' ' + starChip(tstar) + ' <b class="camp-trait-num s' + tstar + '">' + esc(traitVal(key, tstar)) + '</b></div><div class="camp-eq-slot-sub">' + esc(traitDesc) + '</div></div>'
              + '<button type="button" class="camp-row-btn subtle" data-act="trait-take" data-i="' + campView.sel + '" data-slot="' + s + '" ' + disabled + ' title="' + esc(title) + '">' + uiIcon('down', 15) + '<span>' + (hasLoom ? '无损取下' : '蚕丝取下') + '</span></button>'
              + '</div>';
          } else {
            traitList += '<div class="camp-eq-slot is-empty" role="group" aria-label="' + esc('空特质槽 ' + (s + 1) + '，共 ' + slotTotal + ' 个') + '">'
              + '<span class="camp-bag-ic empty-ic" aria-hidden="true">' + uiIcon('plus', 21) + '</span>'
              + '<div class="camp-eq-slot-main"><div class="camp-eq-slot-title">空特质槽</div></div>'
              + '</div>';
          }
        }
      }

      const skillTip = jobKey ? '点击「管理技能」从背包装配或替换。' : '装备职业卡后才能装配本职业技能。';
      const traitTip = slotTotal > 0 ? '点击「管理特质」从背包装配。' : '';
      return '<div class="camp-equip camp-scroll" data-scroll="equip">'
        + '<div class="camp-equip-banner job-' + jobCls + '">'
        + '<div class="camp-equip-who">'
        + '<span class="camp-stamp big job-' + jobCls + '">' + uiIcon(jobIconKey(jobKey), 30) + '</span>'
        + '<div class="camp-equip-who-main"><h3>' + esc(name) + ' <small>当前整备对象</small></h3>'
        + '<div class="camp-equip-jobline">' + (jobKey
          ? '<b>' + esc(jobLabel(jobKey)) + '</b>' + starsHtml(star, 15) + starChip(star) + '<span class="camp-ammo-pill ' + (ammo === 1 ? 'is-jobammo' : '') + '">' + esc(jobAmmoLabel(jobKey, ammo === 1)) + '</span>'
          : '<b>空职业</b><span>白板基础炮 · 可装备任意职业卡</span>') + '</div></div>'
        + '</div>'
        + '<div class="camp-equip-actions">'
        + '<button type="button" class="camp-mini-btn" data-act="ammo" data-i="' + campView.sel + '" data-tip-name="' + esc(ammoInfo.name)
        + '" data-tip="' + esc(ammoInfo.desc + (jobKey ? ' 整备时可免费切换为' + ammoInfo.next + '。' : ' 装备职业卡后才能切换弹药。')) + '" ' + (jobKey ? '' : 'disabled') + '>' + uiIcon('swap', 17) + '<span>切弹</span></button>'
        + '<button type="button" class="camp-mini-btn" data-act="open-jobpick" data-i="' + campView.sel + '">' + uiIcon('card', 17) + '<span>换职业</span></button>'
        + '<button type="button" class="camp-mini-btn danger" data-act="unequip" data-i="' + campView.sel + '" ' + (jobKey ? '' : 'disabled') + '>' + uiIcon('down', 17) + '<span>卸职业</span></button>'
        + '</div>'
        + '</div>'
        + '<div class="camp-equip-cols">'
        + '<section class="camp-eq-sec">'
        + '<div class="camp-eq-head"><h3>' + uiIcon('skill', 20) + '<span>技能</span><em>' + Math.min(3, skills.length) + '/3</em></h3><button type="button" class="camp-linkbtn" data-act="open-skills" data-i="' + campView.sel + '">管理技能' + uiIcon('arrow', 15) + '</button></div>'
        + '<p class="camp-eq-tip">' + esc(skillTip) + '</p>'
        + '<div class="camp-eq-list">' + skillList + '</div>'
        + '</section>'
        + '<section class="camp-eq-sec">'
        + '<div class="camp-eq-head"><h3>' + uiIcon('trait', 20) + '<span>特质</span><em>' + traits.length + '/' + slots + '</em></h3>'
        + '<div class="camp-eq-headacts">'
        + '<button type="button" class="camp-row-btn subtle" data-act="trait-expand" data-i="' + campView.sel + '" ' + (slotItems > 0 ? '' : 'disabled') + ' title="' + esc(slotItems > 0 ? '消耗1份扣带，增加1个特质槽' : '需要扣带道具（扣带×0）') + '">' + uiIcon('plus', 15) + '<span>扩槽 · 扣带×1（' + slotItems + '）</span></button>'
        + '<button type="button" class="camp-linkbtn" data-act="open-traits" data-i="' + campView.sel + '">管理特质' + uiIcon('arrow', 15) + '</button>'
        + '</div></div>'
        + (traitTip ? '<p class="camp-eq-tip">' + esc(traitTip) + '</p>' : '')
        + '<div class="camp-eq-list">' + traitList + '</div>'
        + '</section>'
        + '</div>'
        + '<section class="camp-eq-sec camp-eq-stats">'
        + '<div class="camp-eq-head"><h3>' + uiIcon('target', 20) + '<span>八维属性</span></h3><em>已自动计入职业、星级、特质、遗物与状态</em></div>'
        + '<div class="camp-stat-grid wide">' + statTilesHtml(dataStats(campView.r, p)) + '</div>'
        + '</section>'
        + '</div>';
    }

    function rightHtml() {
      const tabDefs = [
        { key: 'shop', icon: 'shop', label: '商店' },
        { key: 'bag', icon: 'bag', label: '背包' },
        { key: 'equip', icon: 'card', label: '队员详情' }
      ];
      const bagReady = bagReadySummary();
      let tabs = '';
      for (let i = 0; i < tabDefs.length; i++) {
        const t = tabDefs[i];
        const on = campView.tab === t.key;
        const isBag = t.key === 'bag';
        const hint = isBag && bagReady.total > 0
          ? '<span class="camp-tab-badge camp-count-chip" title="' + esc('背包可装 ' + bagReady.total + ' 项：技能 ' + bagReady.skill + '、特质 ' + bagReady.trait + '、职业卡 ' + bagReady.card + '（不含道具）') + '">待装 ' + bagReady.total + '</span>'
          : '';
        tabs += '<button type="button" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" class="camp-tab ' + (on ? 'is-on' : '') + '" data-act="tab" data-tab="' + t.key + '"' + (isBag ? ' data-return' : '') + '>' + uiIcon(t.icon, 19) + '<span>' + t.label + '</span>' + hint + '</button>';
      }
      let tools = '';
      if (campView.tab === 'shop') {
        const rollLabel = rollKeyLabel();
        tools += '<button type="button" class="camp-refresh" data-act="refresh" title="' + esc('花费 1 金币刷新全部商品，快捷键 ' + rollLabel) + '">' + uiIcon('refresh', 19) + '<span>刷新摊位 · 1金</span><kbd class="camp-kbd">' + esc(rollLabel) + '</kbd></button>';
      }
      const mergeCount = getGroups().length;
      const mergeTitle = mergeCount > 0
        ? '选择同职业同星级三张卡合成，含已装备卡；当前可合 ' + mergeCount + ' 组'
        : '选择同职业同星级三张卡合成，含已装备卡；当前没有可合并的卡组';
      tools += '<button type="button" class="camp-merge-btn' + (mergeCount > 0 ? ' is-ready' : '') + '" data-act="merge-open" title="' + esc(mergeTitle) + '">' + uiIcon('swap', 18) + '<span>手动合卡</span>' + (mergeCount > 0 ? '<span class="camp-merge-count camp-count-chip">可合 ' + mergeCount + ' 组</span>' : '') + '</button>';
      let content = '';
      if (campView.tab === 'shop') content = shopHtml();
      else if (campView.tab === 'equip') content = equipHtml();
      else content = bagHtml();
      return '<section class="camp-right" aria-label="整备与交易">'
        + '<div class="camp-right-head">'
        + '<div class="camp-tabs" role="tablist" aria-label="整备页签">' + tabs + '</div>'
        + '<div class="camp-head-tools">' + tools + '</div>'
        + '</div>'
        + '<div class="camp-content ' + (campView.contentFresh ? 'is-enter' : '') + '">' + content + '</div>'
        + footerHtml()
        + '</section>';
    }

    function topHtml() {
      const node = campView.r.node && typeof campView.r.node === 'object' ? campView.r.node : {};
      const stage = node.stage !== undefined && node.stage !== null ? node.stage : (campView.r.stage !== undefined && campView.r.stage !== null ? campView.r.stage : 1);
      const kind = node.kind === 'boss' || node.kind === 'elite' ? node.kind : 'normal';
      const kindLabel = kind === 'boss' ? '首领' : (kind === 'elite' ? '精英' : '普通');
      const nodeName = node.name ? String(node.name) : (campView.r.step === 'plan' ? '出发前整备' : '营地');
      const stageNo = '第 ' + stage + ' 关';
      const phaseName = campView.r.step === 'plan' ? '战前整备' : '营地整备';
      const stageFull = stageNo + ' · ' + kindLabel + ' · ' + nodeName;
      const life = Math.max(0, Math.round(num(campView.r.life)));
      const cap = Math.max(1, Math.round(num(campView.r.cap)));
      const progressValue = Math.max(0, Math.min(cap, life));
      const gold = Math.max(0, Math.round(num(campView.r.gold)));
      const eco = readEconomy();
      const goldCap = eco && Number.isFinite(Number(eco.cap))
        ? Math.max(0, Math.round(Number(eco.cap)))
        : Math.max(gold, 12);
      const coinTitle = '本轮金币 ' + gold + ' / ' + goldCap + '；跨关清零：进入下一关时清零，重试本关保留金币与货架';
      const coinNoteTitle = '跨关清零：进入下一关时清零，重试本关保留金币与货架';
      const gems = Math.max(0, Math.round(num(campView.r.gems)));
      const relics = Array.isArray(campView.r.relics) ? campView.r.relics : [];
      let relicButtons = '';
      for (let i = 0; i < relics.length; i++) {
        const key = relics[i] !== null && relics[i] !== undefined ? String(relics[i]) : '';
        if (!key) continue;
        const info = getRelic(key);
        const nm = info && info.name ? String(info.name) : key;
        const desc = info && info.desc ? String(info.desc) : '';
        relicButtons += '<button type="button" class="camp-relic-btn" data-act="open-relic" data-key="' + esc(key) + '" data-tip-name="' + esc(nm) + '" data-tip="' + esc(desc) + '" aria-label="' + esc('查看遗物 ' + nm) + '">' + uiIcon(relicIconKey(key), 19) + '</button>';
      }
      if (!relicButtons) relicButtons = '<span class="camp-relic-empty">尚未获得遗物</span>';
      return '<header class="camp-top">'
        + '<div class="camp-brand">'
        + '<div class="camp-brand-title">风铳旅团</div>'
        + '<div class="camp-brand-sub" title="' + esc(stageFull) + '"><span class="camp-stage-no">' + esc(stageNo) + '</span><span class="camp-brand-sep" aria-hidden="true">·</span><span class="camp-phase-name">' + esc(phaseName) + '</span></div>'
        + '</div>'
        + '<div class="camp-vital" title="' + esc('总生命 ' + life + ' / ' + cap) + '">'
        + '<span class="camp-top-ic life">' + uiIcon('heart', 25) + '</span>'
        + '<div class="camp-vital-main"><div class="camp-vital-line"><span>总血</span><strong>' + life + ' / ' + cap + '</strong></div>'
        + '<progress class="camp-life-progress" max="' + cap + '" value="' + progressValue + '" aria-label="' + esc('总生命 ' + life + ' / ' + cap) + '"></progress></div>'
        + '</div>'
        + '<div class="camp-coin" title="' + esc(coinTitle) + '">'
        + '<span class="camp-top-ic gold">' + uiIcon('gold', 25) + '</span>'
        + '<div class="camp-coin-main"><div class="camp-coin-line"><span>本轮金币</span><strong>' + gold + ' / ' + goldCap + '</strong></div><div class="camp-coin-note" title="' + esc(coinNoteTitle) + '">跨关清零</div></div>'
        + '</div>'
        + '<div class="camp-gem" title="' + esc('结晶 ' + gems) + '">'
        + '<span class="camp-top-ic gem">' + uiIcon('gems', 24) + '</span>'
        + '<div class="camp-gem-main"><span>结晶</span><strong>' + gems + '</strong></div>'
        + '</div>'
        + '<div class="camp-relics">'
        + '<div class="camp-relic-list" aria-label="已得遗物">' + relicButtons + '</div>'
        + '<button type="button" class="camp-relic-all" data-act="open-codex" title="查看全部遗物、道具与敌人详情">' + uiIcon('book', 17) + '<span>图鉴</span></button>'
        + '</div>'
        + '</header>';
    }

    return { topHtml, rightHtml };
  };
})();
