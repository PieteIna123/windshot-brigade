(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  function toInt(value, fallback) {
    if (value === null || value === undefined || value === '') return fallback;
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.floor(n);
  }

  function toNum(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  function clampStar(value) {
    let n = Math.floor(Number(value));
    if (!Number.isFinite(n) || n < 1) n = 1;
    if (n > 5) n = 5;
    return n;
  }

  function cleanText(value, fallback) {
    if (value === null || value === undefined) return fallback;
    const text = String(value).trim();
    return text ? text : fallback;
  }

  function fallbackEsc(value) {
    const text = value === null || value === undefined ? '' : String(value);
    return text.replace(/[&<>"']/g, function (ch) {
      if (ch === '&') return '&amp;';
      if (ch === '<') return '&lt;';
      if (ch === '>') return '&gt;';
      if (ch === '"') return '&quot;';
      return '&#39;';
    });
  }

  function sanitizeJobCls(cls) {
    const text = cls === null || cls === undefined ? '' : String(cls);
    if (text === 'gun' || text === 'guard' || text === 'medic') return text;
    return 'empty';
  }

  function makeEnv(ctx) {
    const c = ctx && typeof ctx === 'object' ? ctx : {};
    const r = c.r && typeof c.r === 'object' ? c.r : {};

    function fn(name, fallback) {
      return typeof c[name] === 'function' ? c[name] : fallback;
    }

    const esc = fn('esc', fallbackEsc);
    const icon = fn('uiIcon', function () { return ''; });
    const currentJob = fn('currentJob', function (p) {
      return p && p.card && p.card.job ? String(p.card.job) : null;
    });
    const jobLabel = fn('jobLabel', function (key) {
      return key === null || key === undefined || key === '' ? '空职业' : String(key);
    });
    const jobClassKey = fn('jobClassKey', function (key) {
      const k = key === null || key === undefined ? '' : String(key);
      if (k === 'gun' || k === 'guard' || k === 'medic') return k;
      return 'empty';
    });
    const jobIconKey = fn('jobIconKey', function (key) {
      const k = key === null || key === undefined ? '' : String(key);
      if (k === 'gun' || k === 'guard' || k === 'medic') return k;
      return 'empty';
    });
    const jobAmmoLabel = fn('jobAmmoLabel', function () { return '普通弹'; });
    const skillLabel = fn('skillLabel', function (key) {
      return key === null || key === undefined || key === '' ? '未知技能' : String(key);
    });
    const traitLabel = fn('traitLabel', function (key) {
      return key === null || key === undefined || key === '' ? '未知特质' : String(key);
    });
    const traitVal = fn('traitVal', function () { return ''; });
    const getSkill = fn('getSkill', function () { return null; });
    const getTrait = fn('getTrait', function () { return null; });
    const getItem = fn('getItem', function () { return null; });
    const traitMergePossible = fn('traitMergePossible', function (p, trait) {
      if (!p || !trait) return false;
      const star = clampStar(trait.star);
      if (star >= 5) return false;
      const key = trait.key === null || trait.key === undefined ? '' : String(trait.key);
      const list = Array.isArray(p.traits) ? p.traits : [];
      let count = 0;
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (!t) continue;
        if (String(t.key) === key && clampStar(t.star) === star) count++;
      }
      return count >= 2;
    });
    const slotCountOf = fn('slotCountOf', function (p) {
      if (!p || p.slots === null || p.slots === undefined) return 3;
      const n = Number(p.slots);
      if (!Number.isFinite(n)) return 3;
      return Math.max(0, Math.floor(n));
    });
    const dataStats = fn('dataStats', function () { return { maxHp: 0, atk: 0 }; });
    const traitIconKey = fn('traitIconKey', function () { return 'trait'; });
    const itemIconKey = fn('itemIconKey', function () { return 'item'; });
    const starChip = fn('starChip', function (star) {
      const s = clampStar(star);
      return '<span class="camp-star-chip s' + s + '"><b>' + s + '星</b></span>';
    });
    const portraitOf = fn('portraitOf', function (p, mode, cls) {
      const name = p && p.name !== null && p.name !== undefined ? String(p.name) : '队员';
      return '<span class="' + fallbackEsc(cls || '') + ' camp-portrait-fallback">' + fallbackEsc(name) + '</span>';
    });
    const getGroups = fn('getGroups', function () { return []; });
    const hasRelic = fn('hasRelic', function (key) {
      return !!(r && Array.isArray(r.relics) && r.relics.indexOf(key) !== -1);
    });
    const itemCount = fn('itemCount', function (key) {
      const items = r && r.items && typeof r.items === 'object' ? r.items : {};
      const n = Number(items[key]);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    });

    return {
      r: r,
      esc: esc,
      icon: icon,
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
      jobIconKey: jobIconKey,
      jobClassKey: jobClassKey,
      traitIconKey: traitIconKey,
      itemIconKey: itemIconKey,
      starChip: starChip,
      getGroups: getGroups,
      hasRelic: hasRelic,
      itemCount: itemCount,
      sel: toInt(c.sel, 0),
      filter: c.filter === null || c.filter === undefined ? 'all' : String(c.filter)
    };
  }

  function traitSlotHtml(env, i, s, tr, hasLoom, silkCount) {
    const esc = env.esc;
    const icon = env.icon;
    if (!tr || typeof tr !== 'object') {
      const emptyTip = '空特质槽 ' + (s + 1) + '：拖入特质，或点击打开特质管理';
      return '<button type="button" class="deck-slot trait-slot is-empty" data-act="open-traits" data-i="' + i
        + '" data-drop="trait" data-slot="' + s + '" title="' + esc(emptyTip) + '" aria-label="' + esc(emptyTip) + '">'
        + '<span class="deck-slot-plus" aria-hidden="true">' + icon('plus', 19) + '</span></button>';
    }
    const key = tr.key === null || tr.key === undefined ? '' : String(tr.key);
    const star = clampStar(tr.star);
    const name = cleanText(env.traitLabel(key), '未知特质');
    const val = cleanText(env.traitVal(key, star), '常驻加成');
    const info = env.getTrait(key);
    const desc = info && info.desc ? String(info.desc) : '';
    const takeHint = hasLoom ? '点击管理可无损取下' : (silkCount > 0 ? '点击管理消耗蚕丝×1取下' : '需织机或蚕丝才能取下');
    const tip = name + ' ' + star + '星：' + val + (desc ? '。' + desc : '') + '。已装备锁定，' + takeHint;
    return '<button type="button" class="deck-slot trait-slot is-filled s' + star + '" data-act="open-traits" data-i="' + i
      + '" data-drop="trait" data-slot="' + s + '" title="' + esc(tip) + '" aria-label="' + esc(name + ' ' + star + '星，' + val + '，已锁定，点击管理') + '">'
      + '<span class="deck-trait-line">'
        + '<span class="deck-slot-lock" title="已装备锁定">' + icon('lock', 10) + '</span>'
        + '<b class="deck-trait-name">' + esc(name) + '</b>'
        + '<em class="deck-trait-star">' + esc(star + '星') + '</em>'
      + '</span>'
      + '<small class="deck-trait-val">' + esc(val) + '</small>'
      + '</button>';
  }

  function skillSlotHtml(env, i, s, rawKey) {
    const esc = env.esc;
    const icon = env.icon;
    const key = rawKey === null || rawKey === undefined ? '' : String(rawKey);
    if (!key) {
      const emptyTip = '空技能槽 ' + (s + 1) + '：拖入技能，或点击打开技能管理';
      return '<button type="button" class="deck-slot skill-slot is-empty" data-act="open-skills" data-i="' + i
        + '" data-drop="skill" data-slot="' + s + '" title="' + esc(emptyTip) + '" aria-label="' + esc(emptyTip) + '">'
        + '<span class="deck-slot-plus" aria-hidden="true">' + icon('plus', 19) + '</span></button>';
    }
    const info = env.getSkill(key);
    const name = cleanText(env.skillLabel(key), '未知技能');
    const cost = info && info.cost !== null && info.cost !== undefined ? String(info.cost) : '';
    const desc = info && info.desc ? String(info.desc) : '';
    const sub = cost !== '' ? '耗' + cost + '体力' : '职业技能';
    const tip = name + (cost !== '' ? '：消耗' + cost + '体力' : '') + (desc ? '。' + desc : '') + '。已装备，可拖回背包或拖到其他槽位，也可点击管理。';
    return '<button type="button" class="deck-slot skill-slot is-filled" data-act="open-skills" data-i="' + i
      + '" data-drop="skill" data-drag="equipped" data-slot="' + s + '" title="' + esc(tip) + '" aria-label="' + esc(name + (cost !== '' ? '，消耗' + cost + '体力' : '') + '，已装备，可拖动') + '">'
      + '<span class="deck-slot-ic">' + icon('skill', 15) + '</span>'
      + '<span class="deck-slot-tx"><b>' + esc(name) + '</b><small>' + esc(sub) + '</small></span>'
      + '</button>';
  }

  function renderLeft(env) {
    const esc = env.esc;
    const icon = env.icon;
    const r = env.r;
    const teamRaw = Array.isArray(r.team) ? r.team : [];
    const team = teamRaw.slice(0, 3);
    let sel = env.sel;
    if (sel < 0 || sel >= team.length) sel = 0;

    if (!team.length) {
      return '<aside class="camp-left deck-left" aria-label="旅团阵容"><div class="deck-fatal">旅团成员数据缺失，暂时无法整备。</div></aside>';
    }

    const hasLoom = !!env.hasRelic('loom');
    const silkCount = env.itemCount('silk');
    let html = '<aside class="camp-left deck-left" aria-label="旅团阵容">';

    for (let i = 0; i < team.length; i++) {
      const p = team[i] && typeof team[i] === 'object' ? team[i] : {};
      const name = cleanText(p.name, '队员');
      const jobKey = env.currentJob(p);
      const hasJob = !!jobKey;
      const jobCls = sanitizeJobCls(env.jobClassKey(jobKey));
      const jobName = hasJob ? cleanText(env.jobLabel(jobKey), '未知职业') : '未装职业';
      const star = hasJob ? clampStar(p.card && p.card.star) : 0;
      const st = env.dataStats(r, p) || {};
      const maxHp = Math.round(toNum(st.maxHp));
      const atk = Math.round(toNum(st.atk));
      const ammo = Number(p.ammo) === 1 ? 1 : 0;
      const ammoText = cleanText(env.jobAmmoLabel(jobKey, ammo === 1), '普通弹');
      const skills = Array.isArray(p.skills) ? p.skills : [];
      const traits = Array.isArray(p.traits) ? p.traits : [];
      const slots = Math.max(0, toInt(env.slotCountOf(p), 3));
      const traitTotal = Math.max(slots, traits.length);
      const skillTotal = Math.max(3, skills.length);
      const selected = i === sel;

      const cardAria = (selected ? '当前整备：' : '选择整备：') + name + '，'
        + (hasJob ? jobName + ' ' + star + '星' : '未装职业') + '，生命 ' + maxHp + '，攻击 ' + atk + '，当前弹药 ' + ammoText;

      let traitSlots = '';
      if (traitTotal <= 0) {
        traitSlots = '<button type="button" class="deck-slot-empty-note" data-act="open-traits" data-i="' + i
          + '" title="暂无特质槽，点击打开特质管理并使用扣带扩槽" aria-label="暂无特质槽，点击打开特质管理并使用扣带扩槽">' + icon('plus', 13) + '<span>暂无槽位 · 点此扩槽</span></button>';
      } else {
        for (let s = 0; s < traitTotal; s++) {
          traitSlots += traitSlotHtml(env, i, s, traits[s], hasLoom, silkCount);
        }
      }

      let skillSlots = '';
      for (let s = 0; s < skillTotal; s++) {
        skillSlots += skillSlotHtml(env, i, s, skills[s]);
      }

      const ammoInfo = W.D.ammoInfo(jobKey, ammo);
      const ammoBtn = '<button type="button" class="deck-mini deck-ammo-btn' + (ammo === 1 ? ' is-jobammo' : '') + '" data-act="ammo" data-i="' + i + '"'
        + (hasJob ? '' : ' disabled')
        + ' data-tip-name="' + esc(ammoText) + '" data-tip="' + esc(ammoInfo.desc + (hasJob ? ' 整备时可免费切换为' + ammoInfo.next + '。' : ' 装备职业卡后才能切换弹药。')) + '"'
        + ' aria-label="' + esc(hasJob ? '当前弹药：' + ammoText + '，点击切弹' : '当前弹药：' + ammoText + '，装备职业卡后才能切换弹药') + '">'
        + '<span class="deck-ammo-txt">' + esc(ammoText) + '</span>' + icon('swap', 15) + '<em>切弹</em></button>';

      const jobBtn = '<button type="button" class="deck-mini deck-jobpick-btn' + (hasJob ? '' : ' is-primary') + '" data-act="open-jobpick" data-i="' + i + '"'
        + ' title="' + esc(hasJob ? '更换职业卡' : '打开职业卡列表，为队员装上职业') + '"'
        + ' aria-label="' + esc(hasJob ? '换职业：为' + name + '更换职业卡' : '装职业：为' + name + '选择职业卡') + '">'
        + icon('card', 14) + '<span>' + (hasJob ? '换职业' : '装职业') + '</span></button>';

      const equippedSkills = Math.min(3, skills.length);
      const traitMgrBtn = '<button type="button" class="deck-slot-label deck-trait-label" data-act="open-traits" data-i="' + i + '"'
        + ' title="' + esc('管理' + name + '的特质槽（已装 ' + traits.length + '/' + slots + '）') + '"'
        + ' aria-label="' + esc('管理' + name + '的特质槽，已装 ' + traits.length + ' 个，共 ' + slots + ' 个') + '">'
        + '<span class="deck-slot-label-main"><b>特质</b>' + icon('arrow', 10) + '</span>'
        + '<em class="deck-slot-label-count">' + traits.length + '/' + slots + '</em></button>';

      const skillMgrBtn = '<button type="button" class="deck-slot-label deck-skill-label" data-act="open-skills" data-i="' + i + '"'
        + ' title="' + esc('管理' + name + '的技能槽（已装 ' + equippedSkills + '/3）') + '"'
        + ' aria-label="' + esc('管理' + name + '的技能槽，已装 ' + equippedSkills + ' 个，共 3 个') + '">'
        + '<span class="deck-slot-label-main"><b>技能</b>' + icon('arrow', 10) + '</span>'
        + '<em class="deck-slot-label-count">' + equippedSkills + '/3</em></button>';

      html += '<article class="camp-member deck-unit job-' + jobCls + (hasJob ? '' : ' is-nojob') + (selected ? ' is-selected' : '')
        + '" data-unit="' + i + '" data-act="select-member" data-i="' + i + '" tabindex="0" role="button" aria-pressed="' + (selected ? 'true' : 'false')
        + '" aria-label="' + esc(cardAria) + '">'
        + '<div class="deck-id">'
          + '<div class="deck-ava">'
            + '<div class="deck-ava-frame">' + env.portraitOf(p, 'face', 'deck-portrait') + '</div>'
            + (selected ? '<span class="deck-picked">' + icon('check', 11) + '<span>整备中</span></span>' : '')
          + '</div>'
          + '<div class="deck-id-main">'
            + '<div class="deck-name-row"><h3 title="' + esc(name) + '">' + esc(name) + '</h3>' + (hasJob ? env.starChip(star) : '') + '</div>'
            + '<div class="deck-job-row">'
              + '<span class="deck-job-badge job-' + jobCls + (hasJob ? '' : ' is-empty') + '" title="' + esc(hasJob ? '当前职业：' + jobName : '尚未装备职业卡，无法使用职业技能') + '">'
                + icon(hasJob ? env.jobIconKey(jobKey) : 'empty', 14) + '<b>' + esc(jobName) + '</b></span>'
              + '<span class="deck-brief" title="' + esc('生命 ' + maxHp + ' · 攻击 ' + atk) + '">'
                + '<span class="deck-stat"><small>生命</small><b>' + esc(String(maxHp)) + '</b></span>'
                + '<span class="deck-stat"><small>攻击</small><b>' + esc(String(atk)) + '</b></span>'
              + '</span>'
            + '</div>'
          + '</div>'
        + '</div>'
        + '<div class="deck-actions">' + ammoBtn + jobBtn + '</div>'
        + '<div class="deck-slot-block deck-trait-block">'
          + traitMgrBtn
          + '<div class="deck-slot-row' + (traitTotal > 3 ? ' is-many' : '') + '" role="group" aria-label="' + esc(name + '的特质槽') + '">' + traitSlots + '</div>'
        + '</div>'
        + '<div class="deck-slot-block deck-skill-block">'
          + skillMgrBtn
          + '<div class="deck-slot-row' + (skillTotal > 3 ? ' is-many' : '') + '" role="group" aria-label="' + esc(name + '的技能槽') + '">' + skillSlots + '</div>'
        + '</div>'
        + '</article>';
    }

    html += '</aside>';
    return html;
  }

  function renderBag(env) {
    const esc = env.esc;
    const icon = env.icon;
    const r = env.r;
    const team = Array.isArray(r.team) ? r.team : [];
    let sel = env.sel;
    if (sel < 0 || sel >= team.length) sel = 0;
    const target = team[sel] && typeof team[sel] === 'object' ? team[sel] : null;
    const targetName = target ? cleanText(target.name, '队员') : '队员';
    const targetJob = target ? env.currentJob(target) : null;
    const targetJobCls = sanitizeJobCls(env.jobClassKey(targetJob));
    const targetJobName = targetJob ? cleanText(env.jobLabel(targetJob), '空职业') : '空职业';
    const targetSkills = target && Array.isArray(target.skills) ? target.skills.map(function (v) { return v === null || v === undefined ? '' : String(v); }) : [];
    const targetTraits = target && Array.isArray(target.traits) ? target.traits : [];
    const targetSlots = target ? Math.max(0, toInt(env.slotCountOf(target), 3)) : 0;

    const groups = env.getGroups();
    const mergeUids = Object.create(null);
    if (Array.isArray(groups)) {
      for (let i = 0; i < groups.length; i++) {
        const g = groups[i];
        if (!g || !Array.isArray(g.uids)) continue;
        for (let j = 0; j < g.uids.length; j++) mergeUids[String(g.uids[j])] = true;
      }
    }

    const rawSkills = Array.isArray(r.skills) ? r.skills : [];
    const skillItems = [];
    for (let b = 0; b < rawSkills.length; b++) {
      const raw = rawSkills[b];
      if (raw === null || raw === undefined) continue;
      const key = String(raw);
      if (!key) continue;
      const info = env.getSkill(key);
      const sjob = info && info.job ? String(info.job) : '';
      skillItems.push({
        b: b,
        key: key,
        sjob: sjob,
        sjobCls: sanitizeJobCls(env.jobClassKey(sjob)),
        cost: info && info.cost !== null && info.cost !== undefined ? String(info.cost) : '',
        name: cleanText(env.skillLabel(key), '未知技能'),
        desc: info && info.desc ? String(info.desc) : '暂无技能说明。'
      });
    }

    const rawTraits = Array.isArray(r.traits) ? r.traits : [];
    const traitItems = [];
    for (let b = 0; b < rawTraits.length; b++) {
      const tr = rawTraits[b];
      if (!tr || typeof tr !== 'object') continue;
      const key = tr.key === null || tr.key === undefined ? '' : String(tr.key);
      const star = clampStar(tr.star);
      const info = env.getTrait(key);
      traitItems.push({
        b: b,
        tr: tr,
        key: key,
        star: star,
        name: cleanText(env.traitLabel(key), '未知特质'),
        val: cleanText(env.traitVal(key, star), '常驻加成'),
        desc: info && info.desc ? String(info.desc) : '暂无特质说明。',
        merge: !!target && !!env.traitMergePossible(target, tr)
      });
    }

    const rawCards = Array.isArray(r.cards) ? r.cards : [];
    const cardItems = [];
    for (let i = 0; i < rawCards.length; i++) {
      const c = rawCards[i];
      if (!c || typeof c !== 'object') continue;
      const uid = c.uid === null || c.uid === undefined ? '' : String(c.uid);
      const job = c.job === null || c.job === undefined ? '' : String(c.job);
      cardItems.push({
        uid: uid,
        job: job,
        jobCls: sanitizeJobCls(env.jobClassKey(job)),
        star: clampStar(c.star),
        name: cleanText(env.jobLabel(job), '未知职业'),
        merge: !!mergeUids[uid]
      });
    }

    const itemObj = r.items && typeof r.items === 'object' ? r.items : {};
    const itemKeys = Object.keys(itemObj).filter(function (key) { return env.itemCount(key) > 0; });
    const itemItems = [];
    for (let i = 0; i < itemKeys.length; i++) {
      const key = itemKeys[i];
      const info = env.getItem(key);
      const count = env.itemCount(key);
      itemItems.push({
        key: key,
        count: count,
        name: cleanText(info && info.name ? String(info.name) : key, '道具'),
        desc: info && info.desc ? String(info.desc) : '暂无道具说明。',
        voucher: key === 'voucher'
      });
    }

    const counts = {
      all: skillItems.length + traitItems.length + cardItems.length + itemItems.length,
      skill: skillItems.length,
      trait: traitItems.length,
      card: cardItems.length,
      item: itemItems.length
    };

    function skillReadyHtml(it) {
      if (!target) return '';
      if (targetSkills.indexOf(it.key) !== -1) {
        return '<span class="deck-ready is-on">' + icon('check', 11) + '<span>' + esc('已装给' + targetName) + '</span></span>';
      }
      const jobOk = !!targetJob && (!it.sjob || it.sjob === targetJob);
      if (!jobOk) return '';
      const full = targetSkills.length >= 3;
      return '<span class="deck-ready">' + icon(full ? 'swap' : 'check', 11) + '<span>'
        + esc((full ? '可替换给' : '可装给') + targetName) + '</span></span>';
    }

    function traitReadyHtml(it) {
      if (it.merge) {
        return '<span class="deck-ready is-merge">' + icon('swap', 11) + '<span>可三份合成</span></span>';
      }
      if (target && targetSlots > targetTraits.length) {
        return '<span class="deck-ready">' + icon('plus', 11) + '<span>' + esc('可装给' + targetName) + '</span></span>';
      }
      return '';
    }

    function skillCardHtml(it) {
      const jobText = it.sjob ? cleanText(env.jobLabel(it.sjob), '职业') : '通用';
      const costText = it.cost !== '' ? '耗' + it.cost + '体力' : '无消耗';
      const tip = it.name + '：' + (it.cost !== '' ? '消耗' + it.cost + '体力' : '无体力消耗')
        + (it.sjob ? '，' + jobText + '专属' : '') + '。' + it.desc + ' 点击选择技能槽，或拖到左侧队员。';
      const ready = skillReadyHtml(it);
      return '<button type="button" class="deck-item-card deck-item-skill job-' + it.sjobCls + '" data-act="bag-skill-target" data-bag="' + it.b
        + '" data-drag="skill" title="' + esc(tip) + '" aria-label="' + esc(tip) + '">'
        + '<span class="deck-card-ic">' + icon('skill', 20) + '</span>'
        + '<span class="deck-card-main">'
          + '<span class="deck-card-head">'
            + '<b class="deck-card-name">' + esc(it.name) + '</b>'
            + '<span class="deck-chip-cost">' + icon('sp', 12) + '<span>' + esc(costText) + '</span></span>'
          + '</span>'
          + '<span class="deck-card-meta">'
            + '<span class="camp-jobtag job-' + it.sjobCls + '">' + esc(jobText) + '</span>'
            + ready
          + '</span>'
          + '<span class="deck-card-desc">' + esc(it.desc) + '</span>'
        + '</span>'
        + '</button>';
    }

    function traitCardHtml(it) {
      const tip = it.name + ' ' + it.star + '星：' + it.val + '。' + it.desc + ' 点击选择特质槽，或拖到左侧队员；装上后锁定。';
      const ready = traitReadyHtml(it);
      return '<button type="button" class="deck-item-card deck-item-trait type-trait s' + it.star + '" data-act="bag-trait-target" data-bag="' + it.b
        + '" data-drag="trait" title="' + esc(tip) + '" aria-label="' + esc(tip) + '">'
        + '<span class="deck-card-ic">' + icon(env.traitIconKey(it.key), 20) + '</span>'
        + '<span class="deck-card-main">'
          + '<span class="deck-card-head">'
            + '<b class="deck-card-name">' + esc(it.name) + '</b>'
            + env.starChip(it.star)
          + '</span>'
          + '<span class="deck-card-meta">'
            + '<span class="deck-chip-val s' + it.star + '">' + esc(it.val) + '</span>'
            + ready
          + '</span>'
          + '<span class="deck-card-desc">' + esc(it.desc) + '</span>'
        + '</span>'
        + '</button>';
    }

    function jobCardHtml(it) {
      const tip = it.name + ' ' + it.star + '星职业卡，点击选择队员装备';
      const ready = it.merge
        ? '<span class="deck-ready is-merge">' + icon('swap', 11) + '<span>可合卡</span></span>'
        : '';
      return '<button type="button" class="deck-item-card deck-item-job job-' + it.jobCls + '" data-act="card-equip-open" data-uid="' + esc(it.uid)
        + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '">'
        + '<span class="deck-card-ic">' + icon(env.jobIconKey(it.job), 20) + '</span>'
        + '<span class="deck-card-main">'
          + '<span class="deck-card-head">'
            + '<b class="deck-card-name">' + esc(it.name) + '</b>'
            + env.starChip(it.star)
          + '</span>'
          + '<span class="deck-card-meta">'
            + '<span class="deck-card-hint">' + icon('swap', 12) + '<span>点击装备给任意队员</span></span>'
            + ready
          + '</span>'
        + '</span>'
        + '</button>';
    }

    function itemCardHtml(it) {
      const tip = it.name + '：' + it.desc;
      const redeem = it.voucher
        ? '<button type="button" class="deck-redeem-btn" data-act="redeem" title="' + esc('消耗1张' + it.name + '：本轮实发上限+3、余额+3，可留至以后') + '">'
          + icon('gold', 14) + '<span>用券</span></button>'
        : '';
      return '<article class="deck-item-card deck-item-item type-item' + (it.voucher ? ' is-voucher' : '') + '" tabindex="0" data-tip="' + esc(tip) + '">'
        + '<span class="deck-card-ic">' + icon(env.itemIconKey(it.key), 20) + '</span>'
        + '<div class="deck-card-main">'
          + '<div class="deck-item-head">'
            + '<b class="deck-card-name">' + esc(it.name) + '</b>'
            + '<span class="deck-count">×' + esc(String(it.count)) + '</span>'
            + redeem
          + '</div>'
          + '<div class="deck-card-desc">' + esc(it.desc) + '</div>'
        + '</div>'
        + '</article>';
    }

    const catDefs = [
      {
        key: 'skill',
        label: '技能',
        icon: 'skill',
        hint: '点击选槽 · 可拖给任一队员',
        items: skillItems,
        card: skillCardHtml,
        emptyTitle: '还没有可用技能',
        emptyText: '合成职业卡并领取本职业技能后会先放进背包；已装技能也可拖回这里拆下。'
      },
      {
        key: 'trait',
        label: '特质',
        icon: 'trait',
        hint: '点击选槽 · 装上即锁定',
        items: traitItems,
        card: traitCardHtml,
        emptyTitle: '还没有特质',
        emptyText: '可在摊位购买特质，或消耗蚕丝、借助织机遗物从队员身上取下。'
      },
      {
        key: 'card',
        label: '职业卡',
        icon: 'card',
        hint: '点击选队员装备',
        items: cardItems,
        card: jobCardHtml,
        emptyTitle: '还没有空闲职业卡',
        emptyText: '在摊位购入职业卡后会放进这里，点击卡片即可选择队员装备。'
      },
      {
        key: 'item',
        label: '道具',
        icon: 'item',
        hint: '整备道具与消耗品',
        items: itemItems,
        card: itemCardHtml,
        emptyTitle: '还没有道具',
        emptyText: '在摊位购入道具后会放进这里；补给券可随时使用，其余道具在战斗中或整备管理中生效。'
      }
    ];

    const filterDefs = [
      { key: 'all', label: '全部', icon: 'bag' },
      { key: 'skill', label: '技能', icon: 'skill' },
      { key: 'trait', label: '特质', icon: 'trait' },
      { key: 'card', label: '职业卡', icon: 'card' },
      { key: 'item', label: '道具', icon: 'item' }
    ];

    let activeFilter = 'all';
    for (let i = 0; i < filterDefs.length; i++) {
      if (filterDefs[i].key === env.filter) {
        activeFilter = env.filter;
        break;
      }
    }

    let filterHtml = '';
    let activeLabel = '全部';
    for (let i = 0; i < filterDefs.length; i++) {
      const def = filterDefs[i];
      const on = def.key === activeFilter;
      if (on) activeLabel = def.label;
      filterHtml += '<button type="button" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" class="deck-filter' + (on ? ' is-on' : '')
        + '" data-act="bag-filter" data-filter="' + def.key + '" title="' + esc('查看' + def.label + '（' + counts[def.key] + '）') + '">'
        + icon(def.icon, 15) + '<span>' + def.label + '</span><b>' + counts[def.key] + '</b></button>';
    }

    function emptyHtml(def) {
      return '<div class="deck-empty">'
        + '<div class="deck-empty-ic">' + icon(def.icon, 32) + '</div>'
        + '<h3>' + esc(def.emptyTitle) + '</h3>'
        + '<p>' + esc(def.emptyText) + '</p>'
        + '</div>';
    }

    function sectionHtml(def) {
      let cards = '';
      for (let i = 0; i < def.items.length; i++) cards += def.card(def.items[i]);
      return '<section class="deck-bag-sec deck-bag-sec-' + def.key + '" aria-label="' + esc(def.label) + '">'
        + '<div class="deck-sec-head">'
          + '<h3>' + icon(def.icon, 16) + '<span>' + def.label + '</span><em>' + def.items.length + '</em></h3>'
          + '<p>' + esc(def.hint) + '</p>'
        + '</div>'
        + '<div class="deck-card-grid">' + cards + '</div>'
        + '</section>';
    }

    const allEmptyDef = {
      icon: 'bag',
      emptyTitle: '背包空空的',
      emptyText: '把已装技能拖回这里即可拆下；职业卡、特质和道具可在摊位购入，再回来整备。'
    };

    let bodyHtml = '';
    for (let i = 0; i < catDefs.length; i++) {
      const def = catDefs[i];
      if (activeFilter !== 'all' && activeFilter !== def.key) continue;
      if (activeFilter === 'all' && def.items.length === 0) continue;
      if (def.items.length === 0) {
        bodyHtml += emptyHtml(def);
      } else {
        bodyHtml += sectionHtml(def);
      }
    }
    if (!bodyHtml) bodyHtml = emptyHtml(allEmptyDef);

    return '<div class="camp-bag deck-bag" data-return="bag" aria-label="旅团背包">'
      + '<div class="deck-bag-guide">'
        + '<div class="deck-guide-lead">' + icon('bag', 18) + '<strong>技能可拆 · 特质装上锁定</strong></div>'
        + '<div class="deck-guide-steps">'
          + '<span class="deck-guide-step">' + icon('arrow', 13) + '<span>拖到左侧队员装配</span></span>'
          + '<span class="deck-guide-step">' + icon('refresh', 13) + '<span>已装技能拖回背包拆下</span></span>'
        + '</div>'
        + '<span class="deck-guide-target" title="' + esc('当前选中目标：' + targetName + ' · ' + targetJobName) + '">'
          + '<small>目标</small><b>' + esc(targetName) + '</b>'
          + '<span class="deck-target-job job-' + targetJobCls + '">' + esc(targetJobName) + '</span>'
        + '</span>'
      + '</div>'
      + '<div class="deck-bag-bar">'
        + '<div class="deck-filters" role="tablist" aria-label="背包类别">' + filterHtml + '</div>'
      + '</div>'
      + '<div class="deck-bag-scroll camp-scroll" id="deck-bag-list" data-scroll="bag-list" role="tabpanel" aria-label="' + esc('背包物品：' + activeLabel) + '">'
        + bodyHtml
      + '</div>'
      + '</div>';
  }

  W.Deck = W.Deck || {};
  W.Deck.left = function (ctx) {
    return renderLeft(makeEnv(ctx));
  };
  W.Deck.bag = function (ctx) {
    return renderBag(makeEnv(ctx));
  };
})();
