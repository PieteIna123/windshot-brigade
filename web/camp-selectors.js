(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.CampParts ||= {};

  W.CampParts.selectors = function createSelectors(campView, format) {
    const {
      CARD_BRIEF, ITEM_BRIEF, JOB_ICON, RELIC_BRIEF, TYPE_META, cardJobIconKey,
      clampStar, getItem, getJob, getRelic, getTrait, hasOwn, itemIconKey,
      jobClassKey, num, relicIconKey, skillLabel, traitIconKey
    } = format;

    function hasRelic(key) {
      try {
        if (W.D && typeof W.D.has === 'function') return !!W.D.has(campView.r, key);
      } catch (e) {
        // 读取本地数组兜底。
      }
      return !!(campView.r && Array.isArray(campView.r.relics) && campView.r.relics.indexOf(key) !== -1);
    }

    function itemCount(key) {
      const items = campView.r && campView.r.items && typeof campView.r.items === 'object' ? campView.r.items : {};
      const n = Number(items[key]);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    }

    function teamList() {
      return Array.isArray(campView.r.team) ? campView.r.team : [];
    }

    function isInitialPlan() {
      if (!campView.r || campView.r.step !== 'plan') return false;
      if (campView.r.last && typeof campView.r.last === 'object') return false;
      if (campView.r.won === true) return false;
      if (Array.isArray(campView.r.history) && campView.r.history.length > 0) return false;
      if (num(campView.r.wins) > 0 || num(campView.r.tries) > 0) return false;
      return true;
    }

    function findOpeningKey() {
      if (!isInitialPlan()) return '';
      const team = teamList();
      let only = '';
      let total = 0;
      for (let i = 0; i < team.length; i++) {
        const p = team[i];
        const skills = p && Array.isArray(p.skills) ? p.skills : [];
        for (let j = 0; j < skills.length; j++) {
          const raw = skills[j];
          const key = raw === null || raw === undefined ? '' : String(raw).trim();
          if (!key) continue;
          total++;
          only = key;
        }
      }
      return total === 1 ? only : '';
    }

    function openingEquipLine() {
      if (!campView.openingKey) return '';
      const holders = [];
      const team = teamList();
      for (let i = 0; i < team.length; i++) {
        const p = team[i];
        if (!p) continue;
        const skills = Array.isArray(p.skills) ? p.skills : [];
        let has = false;
        for (let j = 0; j < skills.length; j++) {
          const raw = skills[j];
          if (raw !== null && raw !== undefined && String(raw).trim() === campView.openingKey) {
            has = true;
            break;
          }
        }
        if (has) holders.push(p.name !== null && p.name !== undefined ? String(p.name) : '队员');
      }
      if (!holders.length) return '';
      return '已装备  ' + holders.join('、') + ' · ' + skillLabel(campView.openingKey) + '    |    点击升本解锁高星卡';
    }

    function bagReadySummary() {
      const skillList = Array.isArray(campView.r.skills) ? campView.r.skills : [];
      let skill = 0;
      for (let i = 0; i < skillList.length; i++) {
        const raw = skillList[i];
        if (raw !== null && raw !== undefined && String(raw).trim()) skill++;
      }
      const traitList = Array.isArray(campView.r.traits) ? campView.r.traits : [];
      let trait = 0;
      for (let i = 0; i < traitList.length; i++) {
        if (traitList[i] && typeof traitList[i] === 'object') trait++;
      }
      const cardList = Array.isArray(campView.r.cards) ? campView.r.cards : [];
      let card = 0;
      for (let i = 0; i < cardList.length; i++) {
        if (cardList[i] && typeof cardList[i] === 'object') card++;
      }
      return { total: skill + trait + card, skill: skill, trait: trait, card: card };
    }

    function findCard(uidStr) {
      const key = String(uidStr);
      const team = teamList();
      for (let i = 0; i < team.length; i++) {
        const p = team[i];
        if (p && p.card && String(p.card.uid) === key) {
          return { card: p.card, owner: i, where: 'team' };
        }
      }
      const cards = Array.isArray(campView.r.cards) ? campView.r.cards : [];
      for (let j = 0; j < cards.length; j++) {
        const c = cards[j];
        if (c && String(c.uid) === key) {
          return { card: c, owner: -1, where: 'bag' };
        }
      }
      return { card: null, owner: -1, where: null };
    }

    function findBagCard(uidStr) {
      const key = String(uidStr);
      const cards = Array.isArray(campView.r.cards) ? campView.r.cards : [];
      for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        if (c && String(c.uid) === key) return c;
      }
      return null;
    }

    function getGroups() {
      let raw = [];
      try {
        if (W.Cards && typeof W.Cards.groups === 'function') raw = W.Cards.groups(campView.r);
      } catch (e) {
        raw = [];
      }
      if (!Array.isArray(raw)) return [];
      const out = [];
      for (let i = 0; i < raw.length; i++) {
        const g = raw[i];
        if (!g) continue;
        const job = g.job === null || g.job === undefined ? '' : String(g.job);
        if (!hasOwn(JOB_ICON, job)) continue;
        const star = clampStar(g.star);
        if (star >= 5) continue;
        const uids = [];
        const seen = Object.create(null);
        const list = Array.isArray(g.uids) ? g.uids : [];
        for (let j = 0; j < list.length; j++) {
          const uid = list[j];
          const k = String(uid);
          if (!seen[k]) {
            seen[k] = true;
            uids.push(uid);
          }
        }
        if (uids.length >= 3) out.push({ job: job, star: star, uids: uids });
      }
      return out;
    }

    function describeGood(g) {
      const type = g && TYPE_META[g.type] ? g.type : 'item';
      const meta = TYPE_META[type];
      const key = g && g.key !== null && g.key !== undefined ? String(g.key) : '';
      let name = '未知道具';
      let desc = '';
      let icon = meta.icon;
      let cls = meta.cls;
      let job = null;
      let trait = null;
      let relic = null;
      let item = null;
      let showStars = false;
      let star = 1;
      let brief = '';
      if (type === 'card') {
        job = getJob(key);
        name = job && job.name ? String(job.name) : '未知职业';
        desc = job && job.desc ? String(job.desc) : '职业卡详情缺失。';
        icon = cardJobIconKey(key);
        cls = 'job-' + jobClassKey(key);
        showStars = true;
        star = clampStar(g.star);
        brief = hasOwn(CARD_BRIEF, key) ? CARD_BRIEF[key] : null;
      } else if (type === 'trait') {
        trait = getTrait(key);
        name = trait && trait.name ? String(trait.name) : (key || '未知特质');
        desc = trait && trait.desc ? String(trait.desc) : '特质详情缺失。';
        icon = traitIconKey(key);
        cls = 'type-trait';
        showStars = true;
        star = clampStar(g.star);
      } else if (type === 'relic') {
        relic = getRelic(key);
        name = relic && relic.name ? String(relic.name) : (key || '未知遗物');
        desc = relic && relic.desc ? String(relic.desc) : '遗物详情缺失。';
        icon = relicIconKey(key);
        cls = 'type-relic';
        brief = hasOwn(RELIC_BRIEF, key) ? RELIC_BRIEF[key] : '';
      } else {
        item = getItem(key);
        name = item && item.name ? String(item.name) : (key || '未知道具');
        desc = item && item.desc ? String(item.desc) : '道具详情缺失。';
        icon = itemIconKey(key);
        cls = 'type-item';
        brief = hasOwn(ITEM_BRIEF, key) ? ITEM_BRIEF[key] : '';
      }
      const cur = g && g.currency === 'gems' ? 'gems' : 'gold';
      const price = Math.max(0, Math.round(num(g && g.price)));
      const giftKey = g && g.gift ? String(g.gift) : '';
      return {
        type: type,
        meta: meta,
        key: key,
        name: name,
        desc: desc,
        icon: icon,
        cls: cls,
        job: job,
        trait: trait,
        relic: relic,
        item: item,
        showStars: showStars,
        star: star,
        brief: brief,
        cur: cur,
        price: price,
        giftKey: giftKey,
        sold: !!(g && g.sold === true)
      };
    }

    return {
      bagReadySummary, getGroups, hasRelic, itemCount, openingEquipLine, teamList,
      findBagCard, findCard, describeGood, findOpeningKey
    };
  };
})();
