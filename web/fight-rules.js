(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.FightParts ||= {};

  W.FightParts.rules = function createRules(battleView, options) {
    const { B, activeOf, findUnit, num } = battleView;
    const { MAX_ORDER, RULE_LABELS, RULE_TIPS } = options;

    function jobKeyOf(u) {
      if (!u) return null;
      let key = u.job !== undefined && u.job !== null ? u.job : null;
      try {
        if (!key && W.D && typeof W.D.job === 'function') key = W.D.job(u);
      } catch (err) { /* 忽略 */ }
      return key || null;
    }

    function unitHasJob(u) {
      if (!u || u.side === 'e') return false;
      if (Object.prototype.hasOwnProperty.call(u, 'job')) return !!u.job;
      return !!jobKeyOf(u);
    }

    function normalizeJoblessAmmo(bb) {
      if (!bb || !Array.isArray(bb.units)) return false;
      let changed = false;
      for (let i = 0; i < bb.units.length; i++) {
        const u = bb.units[i];
        if (!u || u.side === 'e' || unitHasJob(u)) continue;
        if (Number(u.ammo) !== 0) {
          u.ammo = 0;
          changed = true;
        }
      }
      return changed;
    }

    function jobDef(key) {
      try {
        if (key && W.D && W.D.jobs && W.D.jobs[key]) return W.D.jobs[key];
      } catch (err) { /* 忽略 */ }
      return null;
    }

    function jobAmmoNameByKey(key) {
      const def = jobDef(key);
      return def && def.ammo ? String(def.ammo) : '职业弹';
    }

    function unitKey(u) {
      if (!u) return '';
      if (u.id !== undefined && u.id !== null) return String(u.id);
      if (u.name !== undefined && u.name !== null) return String(u.name);
      return '';
    }

    function isAliveUnit(u) {
      return !!u && num(u.hp, 1) > 0;
    }

    function normRule(rule) {
      return rule === null || rule === undefined ? '' : String(rule).toLowerCase();
    }

    function ruleLabel(rule) {
      if (!rule) return '';
      const key = normRule(rule);
      try {
        if (W.UI && typeof W.UI.rule === 'function') {
          const text = W.UI.rule(rule);
          if (text) return String(text);
        }
      } catch (err) { /* 忽略 */ }
      return RULE_LABELS[key] || '常规索敌';
    }

    // 仅在战斗模块未提供 target 时兜底：嘲讽优先，再按八种规则取目标。
    function resolveTauntRef(bb, ref, depth) {
      if (ref === null || ref === undefined || ref === true || ref === false) return null;
      if (typeof ref === 'string' || typeof ref === 'number') return findUnit(bb, ref);
      if (typeof ref !== 'object' || num(depth, 0) > 2) return null;
      const direct = [ref.id, ref.uid, ref.name];
      for (let i = 0; i < direct.length; i++) {
        const v = direct[i];
        if (typeof v !== 'string' && typeof v !== 'number') continue;
        const u = findUnit(bb, v);
        if (u) return u;
      }
      const linked = [ref.target, ref.unit, ref.by, ref.source, ref.tauntBy];
      for (let i = 0; i < linked.length; i++) {
        const u = resolveTauntRef(bb, linked[i], num(depth, 0) + 1);
        if (u) return u;
      }
      return null;
    }

    function tauntTargetOf(bb, enemy) {
      if (!bb || !enemy) return null;
      const keys = ['taunt', 'tauntBy', 'tauntedBy', 'tauntTarget', 'forcedTarget', 'lure'];
      for (let i = 0; i < keys.length; i++) {
        const ref = enemy[keys[i]];
        const refs = Array.isArray(ref) ? ref : [ref];
        for (let j = 0; j < refs.length; j++) {
          const t = resolveTauntRef(bb, refs[j], 0);
          if (t && t.side !== 'e' && isAliveUnit(t)) return t;
        }
      }
      return null;
    }

    function fallbackTarget(bb, enemy) {
      if (!bb || !enemy || !Array.isArray(bb.units)) return null;
      const allies = [];
      for (let i = 0; i < bb.units.length; i++) {
        const u = bb.units[i];
        if (u && u.side !== 'e' && isAliveUnit(u)) allies.push(u);
      }
      if (!allies.length) return null;
      const taunt = tauntTargetOf(bb, enemy);
      if (taunt) return taunt;
      const rule = normRule(enemy.rule) || 'high';
      let best = null;
      let bestScore = Infinity;
      for (let i = 0; i < allies.length; i++) {
        const u = allies[i];
        let score;
        if (rule === 'low') score = num(u.hp, 0);
        else if (rule === 'weak') score = num(u.atk, 0);
        else if (rule === 'strong') score = -num(u.atk, 0);
        else if (rule === 'ratio') {
          const maxHp = num(u.maxHp, 0);
          score = maxHp > 0 ? Math.max(0, num(u.hp, 0)) / maxHp : 0;
        } else if (rule === 'near') {
          const dx = num(u.x, 0) - num(enemy.x, 0);
          const dy = num(u.y, 0) - num(enemy.y, 0);
          score = dx * dx + dy * dy;
        } else if (rule === 'summit') score = num(u.y, 0);
        else if (rule === 'valley') score = -num(u.y, 0);
        else score = -num(u.hp, 0);
        if (best === null || score < bestScore) {
          best = u;
          bestScore = score;
        }
      }
      return best;
    }

    function predictTarget(bb, enemy) {
      if (!bb || !enemy) return null;
      if (B && typeof B.target === 'function') {
        let target = null;
        let faulted = false;
        try { target = B.target(bb, enemy); } catch (err) { faulted = true; }
        if (typeof target === 'string') target = findUnit(bb, target);
        if (!target || typeof target !== 'object') {
          const ref = enemy.id !== undefined && enemy.id !== null ? enemy.id : enemy.name;
          try {
            target = B.target(bb, ref);
          } catch (err2) {
            faulted = true;
            target = null;
          }
          if (typeof target === 'string') target = findUnit(bb, target);
        }
        if (target && typeof target === 'object') return target;
        if (!faulted) return null;
      }
      return fallbackTarget(bb, enemy);
    }

    function nextEnemyForForecast(bb) {
      if (!bb || !Array.isArray(bb.units) || bb.result) return null;
      const current = activeOf(bb);
      const currentId = unitKey(current);
      const seen = Object.create(null);
      let list = null;
      try { if (typeof B.order === 'function') list = B.order(bb, MAX_ORDER); } catch (err) { list = null; }
      if (Array.isArray(list)) {
        for (let i = 0; i < list.length; i++) {
          let u = list[i];
          if (typeof u === 'string') u = findUnit(bb, u);
          if (!u || typeof u !== 'object') continue;
          const uid = unitKey(u);
          if (!uid || seen[uid] || uid === currentId) continue;
          seen[uid] = true;
          const canonical = findUnit(bb, uid);
          const unit = canonical || u;
          if (unit.side === 'e' && isAliveUnit(unit)) return unit;
        }
      }
      const rest = [];
      for (let i = 0; i < bb.units.length; i++) {
        const u = bb.units[i];
        if (!u || typeof u !== 'object' || u.side !== 'e' || !isAliveUnit(u)) continue;
        const uid = unitKey(u);
        if (!uid || uid === currentId || seen[uid]) continue;
        rest.push({ u: u, at: num(u.at, 0), idx: i });
      }
      rest.sort(function (x, y) {
        if (x.at !== y.at) return x.at - y.at;
        return x.idx - y.idx;
      });
      return rest.length ? rest[0].u : null;
    }

    function jobLabel(u) {
      if (!u) return '未知';
      if (u.side === 'e') {
        const rule = ruleLabel(u.rule);
        if (u.boss) return rule ? '首领 · ' + rule : '首领';
        return rule || '敌军';
      }
      if (!unitHasJob(u)) return '未转职';
      const def = jobDef(jobKeyOf(u));
      return def && def.name ? String(def.name) : '基础炮';
    }

    function ruleTip(rule) {
      const key = normRule(rule);
      return RULE_TIPS[key] || '按当前索敌规则选择我方目标';
    }

    // 右侧立绘信息栏用的简短职业/索敌标签；首领身份已由左上角标展示。
    function heroJobLabel(u) {
      if (!u) return '未知';
      if (u.side === 'e') {
        return ruleLabel(u.rule) || (u.boss ? '首领' : '敌军');
      }
      if (!unitHasJob(u)) return '未转职';
      const def = jobDef(jobKeyOf(u));
      return def && def.name ? String(def.name) : '基础炮';
    }

    // 标签悬浮时的完整解释。
    function heroJobTitle(u) {
      if (!u) return '';
      if (u.side === 'e') {
        const ruleText = ruleLabel(u.rule) || '常规索敌';
        return (u.boss ? '首领 · ' : '') + '索敌规则：' + ruleText + '（' + ruleTip(u.rule) + '）';
      }
      if (!unitHasJob(u)) return '未转职，仅可使用普通弹';
      const def = jobDef(jobKeyOf(u));
      const nm = def && def.name ? String(def.name) : '基础炮';
      const desc = def && def.desc ? String(def.desc) : '';
      return desc ? nm + '：' + desc : nm;
    }

    function skillDef(key) {
      try {
        if (key && W.D && W.D.skills && W.D.skills[key]) return W.D.skills[key];
      } catch (err) { /* 忽略 */ }
      return null;
    }

    function itemsDict() {
      try {
        if (W.D && W.D.items && typeof W.D.items === 'object') return W.D.items;
      } catch (err) { /* 忽略 */ }
      return {};
    }

    return {
      heroJobLabel, heroJobTitle, unitKey, itemsDict, jobAmmoNameByKey, jobKeyOf,
      skillDef, unitHasJob, nextEnemyForForecast, predictTarget, ruleLabel, jobLabel,
      normalizeJoblessAmmo
    };
  };
})();
