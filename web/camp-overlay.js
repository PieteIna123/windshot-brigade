(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.CampParts ||= {};

  W.CampParts.overlay = function createOverlay({ campView, format, selectors, options }) {
    const {
      SAME_TRAIT_SLOT_MSG, clampStar, currentJob, esc, getJob, getSkill, getTrait,
      jobClassKey, jobIconKey, jobLabel, skillLabel, slotCountOf, starChip,
      starsHtml, toInt, traitIconKey, traitLabel, traitMergePossible,
      traitSameInSlot, traitVal, uiIcon
    } = format;
    const { findBagCard, findCard, getGroups, hasRelic, itemCount, teamList } = selectors;
    const { portraitOf } = options;

    function overlayShell(title, sub, body, bodyCls, iconKey) {
      return '<div class="camp-ov-head">'
        + '<div class="camp-ov-titlewrap"><h2>' + uiIcon(iconKey || 'gear', 22) + '<span>' + esc(title) + '</span></h2>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div>'
        + '<button type="button" class="camp-ov-close" data-act="close-overlay" aria-label="关闭浮层" title="关闭（Esc）">' + uiIcon('close', 22) + '</button>'
        + '</div>'
        + '<div class="camp-ov-body ' + (bodyCls || 'is-plain') + '">' + body + '</div>';
    }

    function emptyOverlayBody(text) {
      return '<div class="camp-empty-box"><div class="camp-empty-ic">' + uiIcon('card', 40) + '</div><p>' + esc(text) + '</p><div class="camp-ov-actions"><button type="button" class="camp-btn-ghost" data-act="close-overlay">返回</button></div></div>';
    }

    function mergeOverlayHtml() {
      const groups = getGroups();
      const title = '手动合卡';
      if (!groups.length) {
        const body = '<div class="camp-empty-box">'
          + '<div class="camp-empty-ic">' + uiIcon('card', 44) + '</div>'
          + '<h3>暂时没有可合成的卡牌</h3>'
          + '<p>需要 3 张<strong>同职业、同星级</strong>的职业卡（1至4星）才能合成，已装备在队员身上的卡也可以加入。合成后升至下一星级，并获得一次本职业技能三选一。</p>'
          + '<div class="camp-ov-actions"><button type="button" class="camp-btn-ghost" data-act="close-overlay">知道了</button></div>'
          + '</div>';
        return overlayShell(title, '同职业同星级三张合一', body, 'is-plain', 'swap');
      }
      let gi = toInt(campView.overlay.group, 0);
      if (gi < 0 || gi >= groups.length) gi = 0;
      campView.overlay.group = gi;
      const g = groups[gi];
      const valid = Object.create(null);
      for (let i = 0; i < g.uids.length; i++) valid[String(g.uids[i])] = true;
      const picked = (Array.isArray(campView.overlay.picked) ? campView.overlay.picked : []).filter(function (k) { return valid[k]; }).slice(0, 3);
      campView.overlay.picked = picked;
      const jn = jobLabel(g.job);
      const star = clampStar(g.star);
      const nextStar = Math.min(5, star + 1);

      let tabs = '';
      for (let i = 0; i < groups.length; i++) {
        const gg = groups[i];
        const on = i === gi;
        tabs += '<button type="button" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" class="camp-group-tab job-' + jobClassKey(gg.job) + (on ? ' is-on' : '') + '" data-act="merge-group" data-g="' + i + '">'
          + uiIcon(jobIconKey(gg.job), 18) + '<span>' + esc(jobLabel(gg.job)) + '</span><b class="s' + clampStar(gg.star) + '">' + clampStar(gg.star) + '星</b><em>' + gg.uids.length + '张</em></button>';
      }

      let cards = '';
      for (let i = 0; i < g.uids.length; i++) {
        const uidStr = String(g.uids[i]);
        const found = findCard(uidStr);
        const on = picked.indexOf(uidStr) !== -1;
        const ownerName = found.owner >= 0 ? String((teamList()[found.owner] || {}).name || '队员') + ' · 已装备' : '背包中';
        const cstar = found.card ? clampStar(found.card.star) : star;
        cards += '<button type="button" class="camp-pick-card job-' + jobClassKey(g.job) + (on ? ' is-on' : '') + '" data-act="merge-pick" data-uid="' + esc(uidStr) + '" aria-pressed="' + (on ? 'true' : 'false') + '">'
          + '<span class="camp-pick-tick">' + uiIcon(on ? 'check' : 'plus', 17) + '</span>'
          + '<span class="camp-pick-ic job-' + jobClassKey(g.job) + '">' + uiIcon(jobIconKey(g.job), 21) + '</span>'
          + '<span class="camp-pick-info"><b>' + esc(jn) + ' <i class="s' + cstar + '">' + cstar + '星</i></b><small>' + esc(ownerName) + ' · 卡号 ' + esc(uidStr) + '</small></span>'
          + '</button>';
      }

      const team = teamList();
      const equippedPicked = [];
      for (let i = 0; i < team.length; i++) {
        const p = team[i];
        if (p && p.card && picked.indexOf(String(p.card.uid)) !== -1) equippedPicked.push(i);
      }
      const holder = equippedPicked.length ? equippedPicked[0] : -1;
      const losers = equippedPicked.slice(1);
      let preview = '';
      if (picked.length < 3) {
        preview = '<span class="camp-preview-lead">已选 <b>' + picked.length + ' / 3</b> 张。请再选择 ' + (3 - picked.length) + ' 张同职业同星级卡牌；已装备的卡也可选入。</span>';
      } else {
        const mainTxt = holder >= 0
          ? '新卡【' + esc(jn) + ' ' + nextStar + '星】将由 <b>' + esc(String((team[holder] || {}).name || '队员')) + '</b> 重装'
          : '新卡【' + esc(jn) + ' ' + nextStar + '星】将放入背包';
        const loseTxt = losers.length
          ? '<span class="camp-danger-text">' + esc(losers.map(function (ti) { return String((team[ti] || {}).name || '队员'); }).join('、')) + ' 将失去职业，已装备技能退回。</span>'
          : '<span class="camp-ok-text">没有队员会失去职业。</span>';
        preview = '<span class="camp-preview-lead">' + mainTxt + '。' + loseTxt + ' 合成后须三选一本职业技能（仅可领取一次）。</span>';
      }

      const body = '<div class="camp-merge-groups" role="tablist" aria-label="可合成组">' + tabs + '</div>'
        + '<div class="camp-merge-pickwrap">'
        + '<div class="camp-merge-subhead"><b>选择具体三张卡</b><span>' + esc(jn) + ' ' + star + '星 合成 ' + nextStar + '星 · 共 ' + g.uids.length + ' 张可选</span></div>'
        + '<div class="camp-pick-grid camp-scroll" data-scroll="ov-merge-pick">' + cards + '</div>'
        + '</div>'
        + '<div class="camp-merge-foot">'
        + '<div class="camp-merge-preview ' + (picked.length === 3 ? 'is-ready' : '') + '">' + preview + '</div>'
        + '<div class="camp-ov-actions">'
        + '<button type="button" class="camp-btn-ghost" data-act="close-overlay">取消</button>'
        + '<button type="button" class="camp-btn-main" data-act="merge-confirm" ' + (picked.length === 3 ? '' : 'disabled') + '>' + uiIcon('swap', 19) + '<span>合成这 3 张</span></button>'
        + '</div>'
        + '</div>';
      return overlayShell(title, jn + ' ' + star + '星 合成 ' + nextStar + '星（含已装备卡）', body, 'is-merge', 'swap');
    }

    function equipCardOverlayHtml() {
      const uid = campView.overlay.uid !== null && campView.overlay.uid !== undefined ? String(campView.overlay.uid) : '';
      const card = findBagCard(uid);
      const title = campView.overlay.bought ? '新职业卡已购入' : '选择队员装备职业卡';
      if (!card) {
        return overlayShell(title, '', emptyOverlayBody('这张职业卡已不在背包中，可能已经装备或被合成。'), 'is-plain', 'card');
      }
      const jk = card.job !== null && card.job !== undefined ? String(card.job) : null;
      const star = clampStar(card.star);
      const jn = jobLabel(jk);
      const job = getJob(jk);
      const giftKey = campView.overlay.gift ? String(campView.overlay.gift) : '';
      const giftNote = giftKey ? '<p class="camp-gift-note">' + uiIcon('trait', 16) + '<span>赠品特质【' + esc(traitLabel(giftKey)) + '】已随购买加入背包。</span></p>' : '';
      const head = '<div class="camp-ec-head job-' + jobClassKey(jk) + '">'
        + '<span class="camp-stamp big job-' + jobClassKey(jk) + '">' + uiIcon(jobIconKey(jk), 34) + '</span>'
        + '<div class="camp-ec-info"><h3>' + esc(jn) + ' ' + starsHtml(star, 18) + starChip(star) + '</h3>'
        + '<p>' + esc(job && job.desc ? String(job.desc) : '职业卡') + '</p>' + giftNote + '</div>'
        + '</div>';
      const team = teamList();
      let targets = '';
      for (let i = 0; i < team.length; i++) {
        const p = team[i];
        if (!p) continue;
        const cj = currentJob(p);
        const cstar = p.card ? clampStar(p.card.star) : 0;
        const curText = cj ? jobLabel(cj) + ' ' + cstar + '星' : '空职业';
        targets += '<button type="button" class="camp-target job-' + jobClassKey(cj) + '" data-act="card-equip-target" data-i="' + i + '">'
          + '<span class="camp-target-face">' + portraitOf(p, 'face', 'camp-target-img') + '</span>'
          + '<span class="camp-target-info"><b>' + esc(String(p.name || '队员')) + '</b><small>当前：' + esc(curText) + '</small><em>' + uiIcon('swap', 15) + '<span>装备此卡</span></em></span>'
          + '</button>';
      }
      const body = head
        + '<div class="camp-target-grid">' + targets + '</div>'
        + '<div class="camp-ec-foot"><p>' + uiIcon('check', 17) + '<span>选择任意队员即可立刻替换其职业；也可以先留在背包，稍后在队员详情或背包页更换。</span></p>'
        + '<div class="camp-ov-actions"><button type="button" class="camp-btn-ghost" data-act="card-equip-keep">' + uiIcon('bag', 18) + '<span>' + (campView.overlay.bought ? '留背包' : '留背包并关闭') + '</span></button></div></div>';
      return overlayShell(title, jn + ' ' + star + '星 · 请选择装备对象或留在背包', body, 'is-ec', 'card');
    }

    function jobpickOverlayHtml() {
      const i = campView.overlay.i;
      const p = teamList()[i];
      if (!p) return overlayShell('换职业', '', emptyOverlayBody('队员不存在，无法更换职业。'), 'is-plain', 'card');
      const pname = String(p.name || '队员');
      const jobKey = currentJob(p);
      const cards = Array.isArray(campView.r.cards) ? campView.r.cards : [];
      let list = '';
      if (!cards.length) {
        list = '<div class="camp-empty-line">背包里没有空闲职业卡。可在商店购入职业卡，集齐3张同职业同星卡也可手动合成。</div>';
      } else {
        for (let ci = 0; ci < cards.length; ci++) {
          const c = cards[ci];
          if (!c) continue;
          const uidText = c.uid !== null && c.uid !== undefined ? String(c.uid) : '';
          const cj = c.job !== null && c.job !== undefined ? String(c.job) : '';
          const star = clampStar(c.star);
          list += '<button type="button" class="camp-jobpick-card job-' + jobClassKey(cj) + '" data-act="jobpick-equip" data-uid="' + esc(uidText) + '">'
            + '<span class="camp-stamp job-' + jobClassKey(cj) + '">' + uiIcon(jobIconKey(cj), 26) + '</span>'
            + '<span class="camp-jp-info"><b>' + esc(jobLabel(cj)) + ' ' + starsHtml(star, 14) + starChip(star) + '</b><small>' + esc((getJob(cj) || {}).desc || '职业卡') + '</small></span>'
            + '<span class="camp-jp-go">' + uiIcon('swap', 17) + '<em>装备</em></span>'
            + '</button>';
        }
      }
      const actions = '<div class="camp-ov-actions">'
        + (jobKey ? '<button type="button" class="camp-btn-ghost danger" data-act="jobpick-unequip">' + uiIcon('down', 18) + '<span>卸下当前职业</span></button>' : '')
        + '<button type="button" class="camp-btn-ghost" data-act="close-overlay">取消</button></div>';
      const body = '<div class="camp-jobpick-list camp-scroll" data-scroll="ov-jobpick">' + list + '</div>' + actions;
      return overlayShell('换职业 · ' + pname, '整备期间免费更换职业与切弹；当前：' + (jobKey ? jobLabel(jobKey) : '空职业'), body, 'is-jobpick', 'card');
    }

    function traitsOverlayHtml() {
      const i = campView.overlay.i;
      const p = teamList()[i];
      if (!p) return overlayShell('管理特质', '', emptyOverlayBody('队员不存在，无法管理特质。'), 'is-plain', 'trait');
      const pname = String(p.name || '队员');
      const traits = Array.isArray(p.traits) ? p.traits : [];
      const bag = Array.isArray(campView.r.traits) ? campView.r.traits : [];
      const slots = slotCountOf(p);
      let pick = toInt(campView.overlay.pickTrait, -1);
      if (pick < 0 || pick >= bag.length) pick = -1;
      campView.overlay.pickTrait = pick;
      const picked = pick >= 0 ? bag[pick] : null;
      const hasLoom = hasRelic('loom');
      const silk = itemCount('silk');
      const slotItems = itemCount('slot');
      const canTake = hasLoom || silk > 0;
      const mergePick = picked ? traitMergePossible(p, picked) : false;
      const emptyExists = traits.length < slots;

      let pickbar = '';
      if (picked) {
        const pstar = clampStar(picked.star);
        const pkey = String(picked.key);
        let txt = '';
        if (mergePick) {
          txt = '已选【' + esc(traitLabel(pkey)) + ' ' + pstar + '星】：该队员已有2份同名同星，将自动三份合成升至' + Math.min(5, pstar + 1) + '星（满槽也可，不销毁旧特质）。';
        } else if (slots <= 0) {
          txt = '已选【' + esc(traitLabel(pkey)) + ' ' + pstar + '星】：当前没有特质槽，请先点击上方「扩槽」消耗扣带增加槽位。';
        } else if (slots <= traits.length) {
          txt = '已选【' + esc(traitLabel(pkey)) + ' ' + pstar + '星】：特质槽已满，请点选左侧要替换并销毁的槽位。';
        } else {
          txt = '已选【' + esc(traitLabel(pkey)) + ' ' + pstar + '星】：可点选空槽放入；点选已有特质将按规则再确认销毁替换。';
        }
        pickbar = '<div class="camp-pickbar"><div>' + uiIcon('target', 19) + '<span>' + txt + '</span></div><button type="button" class="camp-row-btn subtle" data-act="trait-cancel-pick">' + uiIcon('close', 15) + '<span>取消选择</span></button></div>';
      }

      let slotHtml = '';
      const slotCount = Math.max(slots, traits.length);
      if (slotCount <= 0) {
        slotHtml = '<div class="camp-empty-line">这名队员还没有特质槽。「扩槽」会消耗1份扣带并增加1个槽位。</div>';
      }
      for (let s = 0; s < slotCount; s++) {
        const tr = traits[s];
        if (tr) {
          const tkey = String(tr.key);
          const tstar = clampStar(tr.star);
          let act = '';
          if (picked) {
            if (!mergePick && traitSameInSlot(p, s, picked)) {
              act = '<button type="button" class="camp-row-btn danger" data-act="trait-slot" data-slot="' + s + '" disabled title="' + esc(SAME_TRAIT_SLOT_MSG) + '">' + uiIcon('swap', 15) + '<span>同名同星</span></button>';
            } else {
              act = '<button type="button" class="camp-row-btn ' + (mergePick ? 'main' : 'danger') + '" data-act="trait-slot" data-slot="' + s + '">' + uiIcon('swap', 15) + '<span>' + (mergePick ? '合成升星' : '替换并销毁') + '</span></button>';
            }
          } else {
            const disabled = canTake ? '' : 'disabled';
            const title = canTake ? (hasLoom ? '织机生效：无损取下并归还背包' : '消耗蚕丝×1取下并归还背包') : '需要织机遗物或蚕丝道具';
            act = '<button type="button" class="camp-row-btn subtle" data-act="trait-take" data-i="' + i + '" data-slot="' + s + '" ' + disabled + ' title="' + esc(title) + '">' + uiIcon('down', 15) + '<span>' + (hasLoom ? '无损取下' : '蚕丝取下') + '</span></button>';
          }
          slotHtml += '<div class="camp-row ' + (picked ? 'is-target' : '') + '" data-drop="trait" data-i="' + i + '" data-slot="' + s + '">'
            + '<span class="camp-row-icon trait s' + tstar + '">' + uiIcon(traitIconKey(tkey), 22) + '</span>'
            + '<div class="camp-row-main"><div class="camp-row-title">' + esc(traitLabel(tkey)) + ' ' + starChip(tstar) + ' <b class="camp-trait-num s' + tstar + '">' + esc(traitVal(tkey, tstar)) + '</b></div>'
            + '<div class="camp-row-sub">' + esc((getTrait(tkey) || {}).desc || '特质') + '</div></div>'
            + '<div class="camp-row-act">' + act + '</div></div>';
        } else {
          let act = '';
          if (picked) act = '<button type="button" class="camp-row-btn main" data-act="trait-slot" data-slot="' + s + '">' + uiIcon('plus', 15) + '<span>放入空槽</span></button>';
          slotHtml += '<div class="camp-row is-empty ' + (picked ? 'is-target' : '') + '" data-drop="trait" data-i="' + i + '" data-slot="' + s + '">'
            + '<span class="camp-row-icon empty">' + uiIcon('plus', 22) + '</span>'
            + '<div class="camp-row-main"><div class="camp-row-title">空特质槽</div><div class="camp-row-sub">从右侧背包选择特质装配；满槽替换会先确认销毁旧特质。</div></div>'
            + '<div class="camp-row-act">' + act + '</div></div>';
        }
      }

      const left = '<section class="camp-ov-col camp-ov-col-left">'
        + '<div class="camp-col-head"><div><h3>' + uiIcon('trait', 20) + '<span>' + esc(pname) + ' 的特质槽</span><em>' + traits.length + ' / ' + slots + '</em></h3>'
        + '<p>织机：' + (hasLoom ? '已持有（无损取下）' : '未持有') + ' · 蚕丝 ×' + silk + ' · 扣带 ×' + slotItems + '</p></div>'
        + '<button type="button" class="camp-btn-soft" data-act="trait-expand" data-i="' + i + '" ' + (slotItems > 0 ? '' : 'disabled') + ' title="' + esc(slotItems > 0 ? '消耗1份扣带，增加1个特质槽' : '需要扣带道具（扣带×0）') + '">' + uiIcon('plus', 17) + '<span>扩槽 · 耗扣带 ×1</span></button></div>'
        + '<div class="camp-col-scroll camp-scroll" data-scroll="ov-traits-left">' + slotHtml + '</div>'
        + '</section>';

      let bagHtml = '';
      if (!bag.length) {
        bagHtml = '<div class="camp-empty-line">背包里没有特质。可在商店购买，或从其他队员身上取下。</div>';
      } else {
        for (let b = 0; b < bag.length; b++) {
          const tr = bag[b];
          if (!tr) continue;
          const key = String(tr.key);
          const star = clampStar(tr.star);
          const merge = traitMergePossible(p, tr);
          const empty = traits.length < slots;
          const autoLabel = merge ? '合成装配' : (empty ? '装配' : '选槽替换');
          bagHtml += '<div class="camp-row camp-bag-row-trait ' + (pick === b ? 'is-picked' : '') + '" data-drag="trait" data-bag="' + b + '">'
            + '<span class="camp-row-icon trait s' + star + '">' + uiIcon(traitIconKey(key), 22) + '</span>'
            + '<div class="camp-row-main"><div class="camp-row-title">' + esc(traitLabel(key)) + ' ' + starChip(star) + ' <b class="camp-trait-num s' + star + '">' + esc(traitVal(key, star)) + '</b>' + (merge ? '<span class="camp-tag-merge">可三份合成</span>' : '') + '</div>'
            + '<div class="camp-row-sub">' + esc((getTrait(key) || {}).desc || '特质') + '</div></div>'
            + '<div class="camp-row-act col">'
            + '<button type="button" class="camp-row-btn main" data-act="trait-auto" data-bag="' + b + '">' + uiIcon(merge ? 'swap' : 'check', 15) + '<span>' + autoLabel + '</span></button>'
            + '<button type="button" class="camp-row-btn subtle ' + (pick === b ? 'is-on' : '') + '" data-act="trait-target" data-bag="' + b + '">' + uiIcon('target', 15) + '<span>' + (pick === b ? '已选槽位' : '指定槽位') + '</span></button>'
            + '</div></div>';
        }
      }

      const right = '<section class="camp-ov-col camp-ov-col-right">'
        + '<div class="camp-col-head"><div><h3>' + uiIcon('bag', 20) + '<span>背包特质</span><em>' + bag.length + ' 份</em></h3>'
        + '<p>装配前自动判断三份同名同星合成；指定槽位替换会先弹出二次确认，确认后才销毁旧特质。</p></div></div>'
        + '<div class="camp-col-scroll camp-scroll" data-scroll="ov-traits-bag">' + bagHtml + '</div>'
        + '</section>';

      const body = pickbar + '<div class="camp-manage-grid">' + left + right + '</div>';
      return overlayShell('管理特质 · ' + pname, '三份同名同星自动合成，满槽也可触发', body, 'is-manage', 'trait');
    }

    function skillsOverlayHtml() {
      const i = campView.overlay.i;
      const p = teamList()[i];
      if (!p) return overlayShell('管理技能', '', emptyOverlayBody('队员不存在，无法管理技能。'), 'is-plain', 'skill');
      const pname = String(p.name || '队员');
      const jobKey = currentJob(p);
      const equipped = Array.isArray(p.skills) ? p.skills.map(String) : [];
      const bag = Array.isArray(campView.r.skills) ? campView.r.skills : [];
      let pick = toInt(campView.overlay.pickSkill, -1);
      if (pick < 0 || pick >= bag.length) pick = -1;
      campView.overlay.pickSkill = pick;
      const pickedKey = pick >= 0 && bag[pick] !== null && bag[pick] !== undefined ? String(bag[pick]) : '';
      const pickedInfo = pickedKey ? getSkill(pickedKey) : null;
      let blockReason = '';
      if (pickedKey) {
        if (!jobKey) blockReason = '当前为空职业，无法装备技能';
        else if (pickedInfo && pickedInfo.job && String(pickedInfo.job) !== jobKey) blockReason = '该技能属于' + jobLabel(pickedInfo.job) + '，需先换成对应职业';
        else if (equipped.indexOf(pickedKey) !== -1) blockReason = '该技能已经在当前技能栏中';
      }
      const canPick = !!pickedKey && !blockReason;
      let pickbar = '';
      if (pickedKey) {
        let txt = '';
        const cost = pickedInfo && pickedInfo.cost !== null && pickedInfo.cost !== undefined ? String(pickedInfo.cost) : '0';
        if (blockReason) {
          txt = '已选【' + esc(skillLabel(pickedKey)) + '】：' + esc(blockReason) + '。';
        } else if (equipped.length >= 3) {
          txt = '已选【' + esc(skillLabel(pickedKey)) + '】（消耗' + esc(cost) + '体力）：技能栏已满，请点选左侧要替换的技能槽。';
        } else {
          txt = '已选【' + esc(skillLabel(pickedKey)) + '】（消耗' + esc(cost) + '体力）：可点选左侧槽位装入或替换。';
        }
        pickbar = '<div class="camp-pickbar ' + (blockReason ? 'is-warn' : '') + '"><div>' + uiIcon('target', 19) + '<span>' + txt + '</span></div><button type="button" class="camp-row-btn subtle" data-act="skill-cancel-pick">' + uiIcon('close', 15) + '<span>取消选择</span></button></div>';
      }

      let slotHtml = '';
      for (let s = 0; s < 3; s++) {
        const key = equipped[s] ? String(equipped[s]) : '';
        const info = key ? getSkill(key) : null;
        const cost = info && info.cost !== null && info.cost !== undefined ? String(info.cost) : '';
        const desc = info && info.desc ? String(info.desc) : '';
        let act = '';
        if (pickedKey) {
          act = '<button type="button" class="camp-row-btn ' + (key ? 'danger' : 'main') + '" data-act="skill-slot" data-slot="' + s + '" ' + (canPick ? '' : 'disabled') + '>' + uiIcon(key ? 'swap' : 'plus', 15) + '<span>' + (key ? '替换此槽' : '装入空槽') + '</span></button>';
        } else if (key) {
          act = '<button type="button" class="camp-row-btn subtle" data-act="skill-forget" data-i="' + i + '" data-slot="' + s + '">' + uiIcon('down', 15) + '<span>卸下</span></button>';
        }
        if (key) {
          slotHtml += '<div class="camp-row ' + (pickedKey && canPick ? 'is-target' : '') + '" data-drop="skill" data-i="' + i + '" data-slot="' + s + '" data-drag="equipped">'
            + '<span class="camp-row-icon skill">' + uiIcon('skill', 22) + '</span>'
            + '<div class="camp-row-main"><div class="camp-row-title">' + esc(skillLabel(key)) + (cost !== '' ? ' <span class="camp-cost">消耗' + esc(cost) + '体力</span>' : '') + '</div>'
            + '<div class="camp-row-sub">' + esc(desc) + '</div></div>'
            + '<div class="camp-row-act">' + act + '</div></div>';
        } else {
          slotHtml += '<div class="camp-row is-empty ' + (pickedKey && canPick ? 'is-target' : '') + '" data-drop="skill" data-i="' + i + '" data-slot="' + s + '">'
            + '<span class="camp-row-icon empty">' + uiIcon('plus', 22) + '</span>'
            + '<div class="camp-row-main"><div class="camp-row-title">空技能槽</div><div class="camp-row-sub">' + (jobKey ? '从右侧背包选择本职业技能装配。' : '装备职业卡后才能装配技能。') + '</div></div>'
            + '<div class="camp-row-act">' + act + '</div></div>';
        }
      }
      const left = '<section class="camp-ov-col camp-ov-col-left">'
        + '<div class="camp-col-head"><div><h3>' + uiIcon('skill', 20) + '<span>' + esc(pname) + ' 的技能</span><em>' + Math.min(3, equipped.length) + ' / 3</em></h3>'
        + '<p>当前职业：' + (jobKey ? esc(jobLabel(jobKey)) : '空职业（白板基础炮）') + ' · 整备期间技能可免费装卸，替换不收取费用。</p></div></div>'
        + '<div class="camp-col-scroll camp-scroll" data-scroll="ov-skills-left">' + slotHtml + '</div>'
        + '</section>';

      let bagHtml = '';
      if (!bag.length) {
        bagHtml = '<div class="camp-empty-line">背包里没有技能。合成职业卡后可三选一本职业技能，技能会先进入背包。</div>';
      } else {
        for (let b = 0; b < bag.length; b++) {
          const key = bag[b] !== null && bag[b] !== undefined ? String(bag[b]) : '';
          const info = getSkill(key);
          const sjob = info && info.job ? String(info.job) : '';
          const cost = info && info.cost !== null && info.cost !== undefined ? String(info.cost) : '';
          let reason = '';
          if (!jobKey) reason = '空职业无法装备';
          else if (sjob && sjob !== jobKey) reason = '需' + jobLabel(sjob) + '职业';
          else if (equipped.indexOf(key) !== -1) reason = '该技能已装备';
          const disabled = reason ? 'disabled' : '';
          const title = reason || '装配此技能';
          const full = equipped.length >= 3;
          bagHtml += '<div class="camp-row camp-bag-row-skill ' + (pick === b ? 'is-picked' : '') + ' job-' + jobClassKey(sjob) + '" data-drag="skill" data-bag="' + b + '">'
            + '<span class="camp-row-icon skill job-' + jobClassKey(sjob) + '">' + uiIcon('skill', 22) + '</span>'
            + '<div class="camp-row-main"><div class="camp-row-title">' + esc(skillLabel(key))
            + (sjob ? ' <span class="camp-jobtag job-' + jobClassKey(sjob) + '">' + esc(jobLabel(sjob)) + '</span>' : '')
            + (cost !== '' ? ' <span class="camp-cost">消耗' + esc(cost) + '体力</span>' : '')
            + (reason ? ' <span class="camp-tag-warn">' + esc(reason) + '</span>' : '')
            + '</div><div class="camp-row-sub">' + esc(info && info.desc ? String(info.desc) : '技能详情缺失') + '</div></div>'
            + '<div class="camp-row-act col">'
            + '<button type="button" class="camp-row-btn main" data-act="skill-auto" data-bag="' + b + '" ' + disabled + ' title="' + esc(title) + '">' + uiIcon(full ? 'swap' : 'check', 15) + '<span>' + (full ? '替换' : '装配') + '</span></button>'
            + '<button type="button" class="camp-row-btn subtle ' + (pick === b ? 'is-on' : '') + '" data-act="skill-target" data-bag="' + b + '" ' + disabled + ' title="' + esc(title) + '">' + uiIcon('target', 15) + '<span>' + (pick === b ? '已选槽位' : '指定槽位') + '</span></button>'
            + '</div></div>';
        }
      }
      const right = '<section class="camp-ov-col camp-ov-col-right">'
        + '<div class="camp-col-head"><div><h3>' + uiIcon('bag', 20) + '<span>背包技能</span><em>' + bag.length + ' 个</em></h3>'
        + '<p>仅可装备当前职业的本职业技能，同一技能不可重复装备；满3个后需指定并确认替换槽位。</p></div></div>'
        + '<div class="camp-col-scroll camp-scroll" data-scroll="ov-skills-bag" data-return>' + bagHtml + '</div>'
        + '</section>';

      const body = pickbar + '<div class="camp-manage-grid">' + left + right + '</div>';
      return overlayShell('管理技能 · ' + pname, '整备期间免费装卸与替换技能', body, 'is-manage', 'skill');
    }

    function overlayHtml() {
      if (!campView.overlay) return '';
      let inner = '';
      let cls = '';
      let aria = '';
      if (campView.overlay.type === 'merge') {
        inner = mergeOverlayHtml();
        cls = 'camp-sheet-merge';
        aria = '手动合卡';
      } else if (campView.overlay.type === 'equipCard') {
        inner = equipCardOverlayHtml();
        cls = 'camp-sheet-equipcard';
        aria = campView.overlay.bought ? '新职业卡已购入' : '选择队员装备职业卡';
      } else if (campView.overlay.type === 'jobpick') {
        inner = jobpickOverlayHtml();
        cls = 'camp-sheet-jobpick';
        aria = '更换职业';
      } else if (campView.overlay.type === 'traits') {
        inner = traitsOverlayHtml();
        cls = 'camp-sheet-manage';
        aria = '管理特质';
      } else if (campView.overlay.type === 'skills') {
        inner = skillsOverlayHtml();
        cls = 'camp-sheet-manage';
        aria = '管理技能';
      } else {
        return '';
      }
      const dragLayer = campView.overlay.type === 'skills' || campView.overlay.type === 'traits' ? ' data-drag-layer' : '';
      return '<div class="camp-layer' + (campView.overlayFresh ? ' is-enter' : '') + '" data-act="overlay-backdrop"' + dragLayer + '><section class="camp-sheet ' + cls + (campView.overlayFresh ? ' is-enter' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(aria) + '">' + inner + '</section></div>';
    }

    return { overlayHtml };
  };
})();
