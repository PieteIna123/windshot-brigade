(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.CampParts ||= {};

  W.CampParts.format = function createFormat() {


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

    return {
      clampStar, currentJob, dataStats, esc, getRelic, getSkill, getTrait,
      jobAmmoLabel, jobClassKey, jobIconKey, jobLabel, num, relicIconKey,
      rollKeyLabel, skillLabel, slotCountOf, starChip, starsHtml, statTilesHtml,
      traitIconKey, traitLabel, traitVal, uiIcon, SAME_TRAIT_SLOT_MSG, getJob, toInt,
      traitMergePossible, traitSameInSlot, LIFE_COST, dataDir, hasOwn, itemIconKey,
      relicWarning, CARD_BRIEF, ITEM_BRIEF, JOB_ICON, RELIC_BRIEF, TYPE_META,
      cardJobIconKey, getItem, FOOT_TOAST_MS, BAG_FILTERS, intText, RELIC_NOTE
    };
  };
})();
