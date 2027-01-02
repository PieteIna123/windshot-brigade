(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.FightParts ||= {};

  W.FightParts.inspect = function createInspect({ battleView, controls, rules, wear }) {
    const { a, clamp, esc, findUnit, fmtNum, ico, isLowHp, num, portrait, r, state } = battleView;
    const { sfx, toast } = controls;
    const {
      jobAmmoNameByKey, jobKeyOf, jobLabel, predictTarget, ruleLabel, skillDef,
      unitHasJob
    } = rules;
    const { scanUnlocks, wearViewOf } = wear;

    // ---------- 弹窗与查看 ----------

    function openLog() {
      if (state.disposed || state.curtain) return;
      const bb = (r.battle && !state.ended) ? r.battle : state.b;
      const logs = bb && Array.isArray(bb.log) ? bb.log.map(function (x) { return String(x); }) : [];
      let html = '<div class="fg-log">' +
        '<div class="fg-log-head"><span>战斗记录</span><span>共 ' + logs.length + ' 条 · 最新在上</span></div>';
      if (!logs.length) {
        html += '<div class="fg-log-empty">暂无战斗记录</div>';
      } else {
        html += '<ol class="fg-log-list">';
        const total = logs.length;
        for (let i = total - 1, row = 0; i >= 0 && row < 80; i--, row++) {
          html += '<li class="' + (row === 0 ? 'is-latest' : '') + '">' +
            '<span class="fg-log-no">' + (i + 1) + '</span><span>' + esc(logs[i]) + '</span></li>';
        }
        html += '</ol>';
      }
      html += '</div>';
      sfx('tap');
      try {
        if (typeof a.modal === 'function') a.modal('战斗记录', html, null, 640);
        else toast('无法打开战斗记录');
      } catch (err) {
        toast('无法打开战斗记录');
      }
    }

    function openInspect(uid) {
      if (state.disposed || state.curtain) return;
      const latest = (r.battle && !state.ended) ? r.battle : state.b;
      let u = findUnit(latest, uid);
      if (!u) u = findUnit(state.busy ? state.busy.oldB : state.b, uid);
      if (!u) { toast('未找到该单位'); return; }
      scanUnlocks(latest);
      const side = u.side === 'e' ? 'e' : 'p';
      const low = isLowHp(u);
      const wear = wearViewOf(u);
      const mode = wear.mode;
      const maxHp = Math.max(0, num(u.maxHp, 0));
      const hp = clamp(num(u.hp, 0), 0, maxHp);
      const ratio = maxHp > 0 ? hp / maxHp : 0;
      const hpNow = Math.max(0, Math.ceil(num(u.hp, 0)));
      const hpMax = Math.max(0, Math.ceil(num(u.maxHp, 0)));
      const shield = Math.max(0, Math.round(num(u.shield, 0)));
      const spNow = Math.max(0, Math.round(num(u.sp, 0)));
      const spMax = Math.max(0, Math.round(num(u.maxSp, 0)));
      const jk = jobKeyOf(u);
      const isEnemy = side === 'e';
      const noJobAlly = !isEnemy && !unitHasJob(u);
      let ammoText = '普通弹';
      if (isEnemy) ammoText = '敌方弹';
      else if (!noJobAlly && Number(u.ammo) === 1) ammoText = jk ? jobAmmoNameByKey(jk) : '职业弹';

      let html = '<div class="fg-inspect' + (low ? ' is-low' : '') + ' fg-wear-' + esc(mode) + '" data-wear-mode="' + esc(mode) + '">';
      html += '<div class="fg-inspect-top">' +
        '<div class="fg-inspect-art' + (isEnemy ? ' fg-side-e' : '') + ' fg-wear-' + esc(mode) + '" data-wear-mode="' + esc(mode) + '"><div class="fg-inspect-art-in">' + portrait(u, mode, 'fg-inspect-img') + '</div></div>' +
        '<div class="fg-inspect-main">' +
          '<div class="fg-inspect-tags">' +
            '<span class="fg-tag' + (isEnemy ? ' fg-tag-enemy' : '') + '">' + (isEnemy ? '敌方单位' : '我方单位') + '</span>' +
            (isEnemy ? '<span class="fg-tag fg-tag-job">' + esc(ruleLabel(u.rule) || '敌军') + '</span>' : '<span class="fg-tag fg-tag-job">' + esc(jobLabel(u)) + '</span>') +
            (u.boss ? '<span class="fg-tag fg-tag-boss">首领</span>' : '') +
            (wear.show ? '<span class="fg-tag fg-wear-tag' + (mode === 'normal' ? '' : ' fg-tag-boss') + '" data-wear-mode="' + esc(mode) + '">' + esc(wear.label) + '</span>' : '') +
          '</div>' +
          '<h3 class="fg-inspect-name">' + esc(u.name) + '</h3>' +
          '<div class="fg-inspect-hpbar"><span style="width:' + (ratio * 100).toFixed(1) + '%"></span></div>' +
          '<div class="fg-inspect-hptext"><span>生命</span><b>' + hpNow + ' / ' + hpMax + '</b></div>' +
          '<div class="fg-inspect-stats">' +
            statBox('生命', hpNow + ' / ' + hpMax) +
            statBox('护盾', String(shield)) +
            statBox('体力', spNow + ' / ' + spMax) +
            statBox('攻击', fmtNum(num(u.atk, 0))) +
            statBox('速度', fmtNum(num(u.speed, 0))) +
            statBox('护甲', Math.round(num(u.armor, 0) * 100) + '%') +
            statBox('暴击', Math.round(num(u.crit, 0) * 100) + '%') +
            statBox('治疗', Math.round(num(u.heal, 1) * 100) + '%') +
            statBox('弹药', ammoText) +
          '</div>' +
        '</div>' +
        '</div>';
      let noteText;
      if (isEnemy) noteText = '索敌规则：' + esc(ruleLabel(u.rule) || '常规索敌');
      else if (noJobAlly) noteText = '未转职 · 仅可使用普通弹';
      else noteText = '职业：' + esc(jobLabel(u));
      noteText += ' · 炮口角度 ' + Math.round(clamp(num(u.angle, 45), 5, 88)) + '°，朝向' + (num(u.dir, 1) >= 0 ? '右' : '左');
      html += '<p class="fg-inspect-note">' + noteText + '</p>';
      if (isEnemy) {
        const predicted = predictTarget(latest, u);
        const predRule = ruleLabel(u.rule) || '常规索敌';
        const predName = predicted && predicted.name !== undefined && predicted.name !== null ? String(predicted.name) : '';
        html += '<div class="fg-inspect-pred' + (predicted ? '' : ' is-empty') + '">' +
          (predicted
            ? '<span class="fg-inspect-pred-face">' + portrait(predicted, 'face', 'fg-face') + '</span>'
            : '<span class="fg-inspect-pred-face is-empty">' + ico('target', 24) + '</span>') +
          '<span class="fg-inspect-pred-main">' +
            '<small>预估目标 · 按当前状态</small>' +
            '<b>' + (predicted ? esc(predName || '我方单位') : '暂无可用目标') + '</b>' +
          '</span>' +
          '<span class="fg-inspect-pred-rule">' +
            '<small>索敌规则</small>' +
            '<b>' + esc(predRule) + '</b>' +
          '</span>' +
          '</div>';
      }

      const keys = Array.isArray(u.skills) ? u.skills : [];
      const selected = Array.isArray(u.selected) ? u.selected : [];
      html += '<div class="fg-inspect-skills"><h4>技能</h4>';
      if (!keys.length) {
        html += '<div class="fg-inspect-empty">未装备技能。</div>';
      } else {
        for (let i = 0; i < keys.length; i++) {
          const key = keys[i];
          const def = skillDef(key);
          const nm = def && def.name ? String(def.name) : '技能';
          const ds = def && def.desc ? String(def.desc) : '暂无说明';
          const cost = def && def.cost !== undefined && def.cost !== null ? String(def.cost) : '—';
          const on = selected.indexOf(key) !== -1;
          html += '<div class="fg-inspect-skill' + (on ? ' is-on' : '') + '">' +
            '<b>' + esc(nm) + '</b><span>' + esc(ds) + '</span>' +
            '<em>' + (on ? '已选 · ' : '') + '体力 ' + esc(cost) + '</em></div>';
        }
      }
      html += '</div></div>';

      sfx('tap');
      try {
        if (typeof a.modal === 'function') a.modal('单位检查 · ' + String(u.name || ''), html, null, 680);
        else toast('无法打开单位面板');
      } catch (err) {
        toast('无法打开单位面板');
      }
    }

    function statBox(label, value) {
      return '<div class="fg-stat"><small>' + esc(label) + '</small><b>' + esc(value) + '</b></div>';
    }

    return { openLog, openInspect };
  };
})();
