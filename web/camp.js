(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const JOB_ICON = { gun: 'gun', guard: 'guard', medic: 'medic' };
  const JOB_CLASS = { gun: 'gun', guard: 'guard', medic: 'medic' };
  const CARD_JOB_ICON = { gun: 'gun', guard: 'guard', medic: 'cross' };
  const CARD_BRIEF = {
    gun: ['分裂弹 · 三发分伤', '各炸一个完整弹坑'],
    guard: ['护卫弹 · 替友方', '承受下次直击'],
    medic: ['治疗弹 · 治疗队友', '打脚边可自疗']
  };
  const RELIC_BRIEF = {
    heart: '总生命上限与当前总生命各+150',
    toll: '每人阵亡损失降为65点',
    fury: '全员攻击+40%',
    oath: '全员最大生命+45%',
    spring: '全员治疗+50%、速度+12%',
    pack: '每名队员特质槽+1',
    loom: '取下特质无损、不耗蚕丝',
    forge: '开战时我方每人获60盾',
    mirror: '代挡蓄能×2，受击反弹70%',
    dew: '治疗溢出转下次攻击伤害',
    storm: '直击后左右120追加40%爆炸',
    sun: '直击伤害额外+60%',
    clock: '每第4次正式行动额外投弹',
    rainbow: '三技能直击：敌全体受150%伤害',
    crown: '全员体力上限+35',
    purse: '本局金币上限+2，即刻生效'
  };
  const ITEM_BRIEF = {
    oil: '下一炮伤害+50%',
    boots: '立即恢复45体力，可超上限',
    fan: '当前风归零至本次投弹结束',
    silk: '免费取下1个特质并归还背包',
    slot: '为1名队员增加1个特质槽',
    voucher: '消耗1张，本轮金币上限与余额+3'
  };
  const TYPE_META = {
    card: { label: '职业卡', icon: 'card', cls: 'type-card' },
    trait: { label: '特质', icon: 'trait', cls: 'type-trait' },
    relic: { label: '遗物', icon: 'relic', cls: 'type-relic' },
    item: { label: '道具', icon: 'item', cls: 'type-item' }
  };
  const TRAIT_ICON = {
    power: 'fire',
    stout: 'heart',
    quick: 'speed',
    nimble: 'sp',
    iron: 'guard',
    care: 'cross',
    blast: 'wind',
    eye: 'target'
  };
  const RELIC_ICON = {
    heart: 'heart',
    toll: 'gold',
    fury: 'fire',
    oath: 'flag',
    spring: 'cross',
    pack: 'bag',
    loom: 'gear',
    forge: 'fire',
    mirror: 'swap',
    dew: 'sp',
    storm: 'wind',
    sun: 'star',
    clock: 'refresh',
    rainbow: 'wings',
    crown: 'trophy',
    purse: 'gold'
  };
  const ITEM_ICON = {
    oil: 'oil',
    boots: 'boots',
    fan: 'fan',
    silk: 'silk',
    slot: 'slot',
    voucher: 'gold'
  };
  const LIFE_COST = { fury: 100, oath: 80, spring: 60 };
  const RELIC_NOTE = { crown: '总生命上限-100' };
  const BAG_FILTERS = ['all', 'skill', 'trait', 'card', 'item'];
  const FOOT_TOAST_MS = 2500;
  const SAME_TRAIT_SLOT_MSG = '槽内已有同名同星特质，请选空槽或保留在背包';

  function hasOwn(obj, key) {
    return !!obj && Object.prototype.hasOwnProperty.call(obj, key);
  }

  function esc(value) {
    const text = value === null || value === undefined ? '' : String(value);
    if (W.UI && typeof W.UI.esc === 'function') {
      try {
        const out = W.UI.esc(text);
        if (typeof out === 'string') return out;
      } catch (e) {
        // 使用下方本地转义兜底。
      }
    }
    return text.replace(/[&<>"']/g, function (ch) {
      if (ch === '&') return '&amp;';
      if (ch === '<') return '&lt;';
      if (ch === '>') return '&gt;';
      if (ch === '"') return '&quot;';
      return '&#39;';
    });
  }

  function uiIcon(key, size) {
    const px = Math.max(12, Math.round(Number(size) || 24));
    if (W.UI && typeof W.UI.icon === 'function') {
      try {
        const out = W.UI.icon(key, px);
        if (typeof out === 'string') return out;
      } catch (e) {
        // 图标失败时保持空字符串，不阻断画面。
      }
    }
    return '';
  }

  function rollKeyLabel() {
    try {
      if (W.Keys && typeof W.Keys.label === 'function') {
        const text = W.Keys.label('roll');
        if (typeof text === 'string' && text.trim()) return text.trim();
      }
    } catch (e) {
      // 键位模块不可用时使用默认逻辑键名。
    }
    return 'D';
  }

  function clampStar(value) {
    let n = Math.floor(Number(value));
    if (!Number.isFinite(n) || n < 1) n = 1;
    if (n > 5) n = 5;
    return n;
  }

  function num(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  function intText(value) {
    return String(Math.round(num(value)));
  }

  function decText(value) {
    return String(Math.round(num(value) * 100) / 100);
  }

  function toInt(value, fallback) {
    if (value === null || value === undefined) return fallback;
    if (typeof value === 'string' && value.trim() === '') return fallback;
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.floor(n);
  }

  function dataDir(name) {
    const D = W.D;
    if (!D || typeof D !== 'object') return {};
    const dir = D[name];
    return dir && typeof dir === 'object' ? dir : {};
  }

  function getJob(key) {
    const k = key === null || key === undefined ? '' : String(key);
    const jobs = dataDir('jobs');
    return hasOwn(jobs, k) ? jobs[k] : null;
  }

  function getSkill(key) {
    const k = key === null || key === undefined ? '' : String(key);
    const skills = dataDir('skills');
    return hasOwn(skills, k) ? skills[k] : null;
  }

  function getTrait(key) {
    const k = key === null || key === undefined ? '' : String(key);
    const traits = dataDir('traits');
    return hasOwn(traits, k) ? traits[k] : null;
  }

  function getRelic(key) {
    const k = key === null || key === undefined ? '' : String(key);
    const relics = dataDir('relics');
    return hasOwn(relics, k) ? relics[k] : null;
  }

  function getItem(key) {
    const k = key === null || key === undefined ? '' : String(key);
    const items = dataDir('items');
    return hasOwn(items, k) ? items[k] : null;
  }

  function jobLabel(key) {
    const job = getJob(key);
    return job && job.name !== undefined && job.name !== null ? String(job.name) : '空职业';
  }

  function jobIconKey(key) {
    const k = key === null || key === undefined ? '' : String(key);
    return hasOwn(JOB_ICON, k) ? JOB_ICON[k] : 'empty';
  }

  function cardJobIconKey(key) {
    const k = key === null || key === undefined ? '' : String(key);
    return hasOwn(CARD_JOB_ICON, k) ? CARD_JOB_ICON[k] : jobIconKey(k);
  }

  function jobClassKey(key) {
    const k = key === null || key === undefined ? '' : String(key);
    return hasOwn(JOB_CLASS, k) ? JOB_CLASS[k] : 'empty';
  }

  function jobAmmoLabel(jobKey, isJobAmmo) {
    if (isJobAmmo) {
      const job = getJob(jobKey);
      if (job && job.ammo) return String(job.ammo);
    }
    return '普通弹';
  }

  function skillLabel(key) {
    const info = getSkill(key);
    if (info && info.name) return String(info.name);
    return key === null || key === undefined ? '未知技能' : String(key);
  }

  function traitLabel(key) {
    const info = getTrait(key);
    if (info && info.name) return String(info.name);
    return key === null || key === undefined ? '未知特质' : String(key);
  }

  function traitIconKey(key) {
    const k = key === null || key === undefined ? '' : String(key);
    return hasOwn(TRAIT_ICON, k) ? TRAIT_ICON[k] : 'trait';
  }

  function relicIconKey(key) {
    const k = key === null || key === undefined ? '' : String(key);
    return hasOwn(RELIC_ICON, k) ? RELIC_ICON[k] : 'relic';
  }

  function itemIconKey(key) {
    const k = key === null || key === undefined ? '' : String(key);
    return hasOwn(ITEM_ICON, k) ? ITEM_ICON[k] : 'item';
  }

  function traitVal(key, star) {
    const D = W.D;
    if (!D || typeof D.traitText !== 'function') return '';
    try {
      const out = D.traitText(String(key === null || key === undefined ? '' : key), clampStar(star));
      return out === null || out === undefined ? '' : String(out);
    } catch (e) {
      return '';
    }
  }

  function relicWarning(key) {
    const k = key === null || key === undefined ? '' : String(key);
    if (hasOwn(LIFE_COST, k)) return '耗血 ' + LIFE_COST[k];
    if (hasOwn(RELIC_NOTE, k)) return RELIC_NOTE[k];
    return '';
  }

  function currentJob(p) {
    try {
      if (W.D && typeof W.D.job === 'function') {
        const out = W.D.job(p);
        return out === null || out === undefined || out === '' ? null : String(out);
      }
    } catch (e) {
      // 数据接口未就绪时读取本地字段作展示兜底。
    }
    return p && p.card && p.card.job ? String(p.card.job) : null;
  }

  function slotCountOf(p) {
    if (!p || p.slots === null || p.slots === undefined) return 3;
    const n = Number(p.slots);
    if (!Number.isFinite(n)) return 3;
    return Math.max(0, Math.floor(n));
  }

  function traitMergePossible(p, trait) {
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
  }

  function traitSameInSlot(p, slot, trait) {
    if (!p || !trait) return false;
    const idx = toInt(slot, -1);
    if (idx < 0) return false;
    const list = Array.isArray(p.traits) ? p.traits : [];
    const old = list[idx];
    if (!old) return false;
    const key = trait.key === null || trait.key === undefined ? '' : String(trait.key);
    if (!key) return false;
    return String(old.key) === key && clampStar(old.star) === clampStar(trait.star);
  }

  function starsHtml(star, size) {
    const s = clampStar(star);
    const px = size || 15;
    let html = '<span class="camp-stars s' + s + '" aria-label="' + s + '星">';
    for (let i = 1; i <= 5; i++) {
      html += '<span class="camp-star ' + (i <= s ? 'on' : 'off') + '">' + uiIcon('star', px) + '</span>';
    }
    html += '</span>';
    return html;
  }

  function starChip(star) {
    const s = clampStar(star);
    return '<span class="camp-star-chip s' + s + '">' + uiIcon('star', 13) + '<b>' + s + '星</b></span>';
  }

  function dataStats(r, p) {
    try {
      if (W.D && typeof W.D.stats === 'function') {
        const st = W.D.stats(r, p);
        if (st && typeof st === 'object') return st;
      }
    } catch (e) {
      // 使用零值兜底，避免整备界面崩溃。
    }
    return { maxHp: 0, atk: 0, speed: 0, maxSp: 0, radius: 0, armor: 0, heal: 0, crit: 0 };
  }

  function statTilesHtml(st) {
    const armor = Math.round(num(st.armor) * 100);
    const crit = Math.round(num(st.crit) * 100);
    const rows = [
      ['生命', intText(st.maxHp)],
      ['攻击', intText(st.atk)],
      ['速度', intText(st.speed)],
      ['体力', intText(st.maxSp)],
      ['减伤', armor + '%'],
      ['直击', '+' + crit + '%'],
      ['治疗', decText(st.heal) + '×'],
      ['爆径', intText(st.radius)]
    ];
    let html = '';
    for (let i = 0; i < rows.length; i++) {
      html += '<span class="camp-stat" title="' + esc(rows[i][0] + '：' + rows[i][1]) + '"><small>' + rows[i][0] + '</small><b>' + esc(rows[i][1]) + '</b></span>';
    }
    return html;
  }

  // 公开 API：W.Camp.mount(root, a) 绘制整备决策屏，返回清理函数。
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

    function hasRelic(key) {
      try {
        if (W.D && typeof W.D.has === 'function') return !!W.D.has(r, key);
      } catch (e) {
        // 读取本地数组兜底。
      }
      return !!(r && Array.isArray(r.relics) && r.relics.indexOf(key) !== -1);
    }

    function itemCount(key) {
      const items = r && r.items && typeof r.items === 'object' ? r.items : {};
      const n = Number(items[key]);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    }

    function teamList() {
      return Array.isArray(r.team) ? r.team : [];
    }

    function isInitialPlan() {
      if (!r || r.step !== 'plan') return false;
      if (r.last && typeof r.last === 'object') return false;
      if (r.won === true) return false;
      if (Array.isArray(r.history) && r.history.length > 0) return false;
      if (num(r.wins) > 0 || num(r.tries) > 0) return false;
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
      if (!openingKey) return '';
      const holders = [];
      const team = teamList();
      for (let i = 0; i < team.length; i++) {
        const p = team[i];
        if (!p) continue;
        const skills = Array.isArray(p.skills) ? p.skills : [];
        let has = false;
        for (let j = 0; j < skills.length; j++) {
          const raw = skills[j];
          if (raw !== null && raw !== undefined && String(raw).trim() === openingKey) {
            has = true;
            break;
          }
        }
        if (has) holders.push(p.name !== null && p.name !== undefined ? String(p.name) : '队员');
      }
      if (!holders.length) return '';
      return '已装备  ' + holders.join('、') + ' · ' + skillLabel(openingKey) + '    |    点击升本解锁高星卡';
    }

    function bagReadySummary() {
      const skillList = Array.isArray(r.skills) ? r.skills : [];
      let skill = 0;
      for (let i = 0; i < skillList.length; i++) {
        const raw = skillList[i];
        if (raw !== null && raw !== undefined && String(raw).trim()) skill++;
      }
      const traitList = Array.isArray(r.traits) ? r.traits : [];
      let trait = 0;
      for (let i = 0; i < traitList.length; i++) {
        if (traitList[i] && typeof traitList[i] === 'object') trait++;
      }
      const cardList = Array.isArray(r.cards) ? r.cards : [];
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
      const cards = Array.isArray(r.cards) ? r.cards : [];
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
      const cards = Array.isArray(r.cards) ? r.cards : [];
      for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        if (c && String(c.uid) === key) return c;
      }
      return null;
    }

    function getGroups() {
      let raw = [];
      try {
        if (W.Cards && typeof W.Cards.groups === 'function') raw = W.Cards.groups(r);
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

    function footerHtml() {
      const last = r.last && typeof r.last === 'object' ? r.last : null;
      const boss = !!(r.node && r.node.kind === 'boss');
      const failed = !!(last && last.win === false && !r.won);
      const bossWin = !!(boss && r.won && last && last.win === true);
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
      } else if (r.step === 'plan') {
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
      const p = team[sel] || null;
      if (!p) return '<div class="camp-equip"><div class="camp-empty-line">没有可整备的队员。</div></div>';
      const name = p.name !== undefined && p.name !== null ? String(p.name) : '队员';
      const jobKey = currentJob(p);
      const star = p.card ? clampStar(p.card.star) : 0;
      const jobCls = jobClassKey(jobKey);
      const ammo = num(p.ammo) === 1 ? 1 : 0;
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
            + '<button type="button" class="camp-row-btn subtle" data-act="skill-forget" data-i="' + sel + '" data-slot="' + s + '">' + uiIcon('down', 15) + '<span>卸下</span></button>'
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
              + '<button type="button" class="camp-row-btn subtle" data-act="trait-take" data-i="' + sel + '" data-slot="' + s + '" ' + disabled + ' title="' + esc(title) + '">' + uiIcon('down', 15) + '<span>' + (hasLoom ? '无损取下' : '蚕丝取下') + '</span></button>'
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
        + '<button type="button" class="camp-mini-btn" data-act="ammo" data-i="' + sel + '" ' + (jobKey ? '' : 'disabled') + '>' + uiIcon('swap', 17) + '<span>切弹</span></button>'
        + '<button type="button" class="camp-mini-btn" data-act="open-jobpick" data-i="' + sel + '">' + uiIcon('card', 17) + '<span>换职业</span></button>'
        + '<button type="button" class="camp-mini-btn danger" data-act="unequip" data-i="' + sel + '" ' + (jobKey ? '' : 'disabled') + '>' + uiIcon('down', 17) + '<span>卸职业</span></button>'
        + '</div>'
        + '</div>'
        + '<div class="camp-equip-cols">'
        + '<section class="camp-eq-sec">'
        + '<div class="camp-eq-head"><h3>' + uiIcon('skill', 20) + '<span>技能</span><em>' + Math.min(3, skills.length) + '/3</em></h3><button type="button" class="camp-linkbtn" data-act="open-skills" data-i="' + sel + '">管理技能' + uiIcon('arrow', 15) + '</button></div>'
        + '<p class="camp-eq-tip">' + esc(skillTip) + '</p>'
        + '<div class="camp-eq-list">' + skillList + '</div>'
        + '</section>'
        + '<section class="camp-eq-sec">'
        + '<div class="camp-eq-head"><h3>' + uiIcon('trait', 20) + '<span>特质</span><em>' + traits.length + '/' + slots + '</em></h3>'
        + '<div class="camp-eq-headacts">'
        + '<button type="button" class="camp-row-btn subtle" data-act="trait-expand" data-i="' + sel + '" ' + (slotItems > 0 ? '' : 'disabled') + ' title="' + esc(slotItems > 0 ? '消耗1份扣带，增加1个特质槽' : '需要扣带道具（扣带×0）') + '">' + uiIcon('plus', 15) + '<span>扩槽 · 扣带×1（' + slotItems + '）</span></button>'
        + '<button type="button" class="camp-linkbtn" data-act="open-traits" data-i="' + sel + '">管理特质' + uiIcon('arrow', 15) + '</button>'
        + '</div></div>'
        + (traitTip ? '<p class="camp-eq-tip">' + esc(traitTip) + '</p>' : '')
        + '<div class="camp-eq-list">' + traitList + '</div>'
        + '</section>'
        + '</div>'
        + '<section class="camp-eq-sec camp-eq-stats">'
        + '<div class="camp-eq-head"><h3>' + uiIcon('target', 20) + '<span>八维属性</span></h3><em>已自动计入职业、星级、特质、遗物与状态</em></div>'
        + '<div class="camp-stat-grid wide">' + statTilesHtml(dataStats(r, p)) + '</div>'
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
        const on = tab === t.key;
        const isBag = t.key === 'bag';
        const hint = isBag && bagReady.total > 0
          ? '<span class="camp-tab-badge camp-count-chip" title="' + esc('背包可装 ' + bagReady.total + ' 项：技能 ' + bagReady.skill + '、特质 ' + bagReady.trait + '、职业卡 ' + bagReady.card + '（不含道具）') + '">待装 ' + bagReady.total + '</span>'
          : '';
        tabs += '<button type="button" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" class="camp-tab ' + (on ? 'is-on' : '') + '" data-act="tab" data-tab="' + t.key + '"' + (isBag ? ' data-return' : '') + '>' + uiIcon(t.icon, 19) + '<span>' + t.label + '</span>' + hint + '</button>';
      }
      let tools = '';
      if (tab === 'shop') {
        const rollLabel = rollKeyLabel();
        tools += '<button type="button" class="camp-refresh" data-act="refresh" title="' + esc('花费 1 金币刷新全部商品，快捷键 ' + rollLabel) + '">' + uiIcon('refresh', 19) + '<span>刷新摊位 · 1金</span><kbd class="camp-kbd">' + esc(rollLabel) + '</kbd></button>';
      }
      const mergeCount = getGroups().length;
      const mergeTitle = mergeCount > 0
        ? '选择同职业同星级三张卡合成，含已装备卡；当前可合 ' + mergeCount + ' 组'
        : '选择同职业同星级三张卡合成，含已装备卡；当前没有可合并的卡组';
      tools += '<button type="button" class="camp-merge-btn' + (mergeCount > 0 ? ' is-ready' : '') + '" data-act="merge-open" title="' + esc(mergeTitle) + '">' + uiIcon('swap', 18) + '<span>手动合卡</span>' + (mergeCount > 0 ? '<span class="camp-merge-count camp-count-chip">可合 ' + mergeCount + ' 组</span>' : '') + '</button>';
      let content = '';
      if (tab === 'shop') content = shopHtml();
      else if (tab === 'equip') content = equipHtml();
      else content = bagHtml();
      return '<section class="camp-right" aria-label="整备与交易">'
        + '<div class="camp-right-head">'
        + '<div class="camp-tabs" role="tablist" aria-label="整备页签">' + tabs + '</div>'
        + '<div class="camp-head-tools">' + tools + '</div>'
        + '</div>'
        + '<div class="camp-content ' + (contentFresh ? 'is-enter' : '') + '">' + content + '</div>'
        + footerHtml()
        + '</section>';
    }

    function topHtml() {
      const node = r.node && typeof r.node === 'object' ? r.node : {};
      const stage = node.stage !== undefined && node.stage !== null ? node.stage : (r.stage !== undefined && r.stage !== null ? r.stage : 1);
      const kind = node.kind === 'boss' || node.kind === 'elite' ? node.kind : 'normal';
      const kindLabel = kind === 'boss' ? '首领' : (kind === 'elite' ? '精英' : '普通');
      const nodeName = node.name ? String(node.name) : (r.step === 'plan' ? '出发前整备' : '营地');
      const stageNo = '第 ' + stage + ' 关';
      const phaseName = r.step === 'plan' ? '战前整备' : '营地整备';
      const stageFull = stageNo + ' · ' + kindLabel + ' · ' + nodeName;
      const life = Math.max(0, Math.round(num(r.life)));
      const cap = Math.max(1, Math.round(num(r.cap)));
      const progressValue = Math.max(0, Math.min(cap, life));
      const gold = Math.max(0, Math.round(num(r.gold)));
      const eco = readEconomy();
      const goldCap = eco && Number.isFinite(Number(eco.cap))
        ? Math.max(0, Math.round(Number(eco.cap)))
        : Math.max(gold, 12);
      const coinTitle = '本轮金币 ' + gold + ' / ' + goldCap + '；跨关清零：进入下一关时清零，重试本关保留金币与货架';
      const coinNoteTitle = '跨关清零：进入下一关时清零，重试本关保留金币与货架';
      const gems = Math.max(0, Math.round(num(r.gems)));
      const relics = Array.isArray(r.relics) ? r.relics : [];
      let relicButtons = '';
      for (let i = 0; i < relics.length; i++) {
        const key = relics[i] !== null && relics[i] !== undefined ? String(relics[i]) : '';
        if (!key) continue;
        const info = getRelic(key);
        const nm = info && info.name ? String(info.name) : key;
        const desc = info && info.desc ? String(info.desc) : '';
        relicButtons += '<button type="button" class="camp-relic-btn" data-act="open-relic" data-key="' + esc(key) + '" title="' + esc(nm + '：' + desc) + '" aria-label="' + esc('查看遗物 ' + nm) + '">' + uiIcon(relicIconKey(key), 19) + '</button>';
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
      let gi = toInt(overlay.group, 0);
      if (gi < 0 || gi >= groups.length) gi = 0;
      overlay.group = gi;
      const g = groups[gi];
      const valid = Object.create(null);
      for (let i = 0; i < g.uids.length; i++) valid[String(g.uids[i])] = true;
      const picked = (Array.isArray(overlay.picked) ? overlay.picked : []).filter(function (k) { return valid[k]; }).slice(0, 3);
      overlay.picked = picked;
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
      const uid = overlay.uid !== null && overlay.uid !== undefined ? String(overlay.uid) : '';
      const card = findBagCard(uid);
      const title = overlay.bought ? '新职业卡已购入' : '选择队员装备职业卡';
      if (!card) {
        return overlayShell(title, '', emptyOverlayBody('这张职业卡已不在背包中，可能已经装备或被合成。'), 'is-plain', 'card');
      }
      const jk = card.job !== null && card.job !== undefined ? String(card.job) : null;
      const star = clampStar(card.star);
      const jn = jobLabel(jk);
      const job = getJob(jk);
      const giftKey = overlay.gift ? String(overlay.gift) : '';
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
        + '<div class="camp-ov-actions"><button type="button" class="camp-btn-ghost" data-act="card-equip-keep">' + uiIcon('bag', 18) + '<span>' + (overlay.bought ? '留背包' : '留背包并关闭') + '</span></button></div></div>';
      return overlayShell(title, jn + ' ' + star + '星 · 请选择装备对象或留在背包', body, 'is-ec', 'card');
    }

    function jobpickOverlayHtml() {
      const i = overlay.i;
      const p = teamList()[i];
      if (!p) return overlayShell('换职业', '', emptyOverlayBody('队员不存在，无法更换职业。'), 'is-plain', 'card');
      const pname = String(p.name || '队员');
      const jobKey = currentJob(p);
      const cards = Array.isArray(r.cards) ? r.cards : [];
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
      const i = overlay.i;
      const p = teamList()[i];
      if (!p) return overlayShell('管理特质', '', emptyOverlayBody('队员不存在，无法管理特质。'), 'is-plain', 'trait');
      const pname = String(p.name || '队员');
      const traits = Array.isArray(p.traits) ? p.traits : [];
      const bag = Array.isArray(r.traits) ? r.traits : [];
      const slots = slotCountOf(p);
      let pick = toInt(overlay.pickTrait, -1);
      if (pick < 0 || pick >= bag.length) pick = -1;
      overlay.pickTrait = pick;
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
      const i = overlay.i;
      const p = teamList()[i];
      if (!p) return overlayShell('管理技能', '', emptyOverlayBody('队员不存在，无法管理技能。'), 'is-plain', 'skill');
      const pname = String(p.name || '队员');
      const jobKey = currentJob(p);
      const equipped = Array.isArray(p.skills) ? p.skills.map(String) : [];
      const bag = Array.isArray(r.skills) ? r.skills : [];
      let pick = toInt(overlay.pickSkill, -1);
      if (pick < 0 || pick >= bag.length) pick = -1;
      overlay.pickSkill = pick;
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
      if (!overlay) return '';
      let inner = '';
      let cls = '';
      let aria = '';
      if (overlay.type === 'merge') {
        inner = mergeOverlayHtml();
        cls = 'camp-sheet-merge';
        aria = '手动合卡';
      } else if (overlay.type === 'equipCard') {
        inner = equipCardOverlayHtml();
        cls = 'camp-sheet-equipcard';
        aria = overlay.bought ? '新职业卡已购入' : '选择队员装备职业卡';
      } else if (overlay.type === 'jobpick') {
        inner = jobpickOverlayHtml();
        cls = 'camp-sheet-jobpick';
        aria = '更换职业';
      } else if (overlay.type === 'traits') {
        inner = traitsOverlayHtml();
        cls = 'camp-sheet-manage';
        aria = '管理特质';
      } else if (overlay.type === 'skills') {
        inner = skillsOverlayHtml();
        cls = 'camp-sheet-manage';
        aria = '管理技能';
      } else {
        return '';
      }
      const dragLayer = overlay.type === 'skills' || overlay.type === 'traits' ? ' data-drag-layer' : '';
      return '<div class="camp-layer' + (overlayFresh ? ' is-enter' : '') + '" data-act="overlay-backdrop"' + dragLayer + '><section class="camp-sheet ' + cls + (overlayFresh ? ' is-enter' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(aria) + '">' + inner + '</section></div>';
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

    function showGoodModal(index) {
      const goods = Array.isArray(r.shop) ? r.shop : [];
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
