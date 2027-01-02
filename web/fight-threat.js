(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.FightParts ||= {};

  W.FightParts.threat = function createThreat({ battleView, rules, camera, options }) {
    const { activeOf, activeSide, clamp, el, esc, num, portrait, state } = battleView;
    const { nextEnemyForForecast, predictTarget, ruleLabel, unitKey } = rules;
    const { worldWidthOfBattle } = camera;
    const { FIELD_WIDTH } = options;

    // ---------- 敌方索敌预告 ----------

    function positionThreatReticle() {
      const ret = state.threatReticle;
      const p = state.threatPoint;
      if (!ret || !p) return;
      const view = state.cam || { x: 0, y: 0, zoom: 1, worldWidth: FIELD_WIDTH };
      let pt;
      if (W.Field && typeof W.Field.project === 'function') {
        pt = W.Field.project(p.x, p.y, view);
      } else {
        const z = Math.max(0.01, num(view.zoom, 1));
        pt = { x: (p.x - num(view.x, 0)) * z, y: (p.y - num(view.y, 0)) * z };
      }
      const left = clamp(pt.x, 30, FIELD_WIDTH - 30).toFixed(0) + 'px';
      const top = clamp(pt.y, 46, 500).toFixed(0) + 'px';
      if (ret.style.left !== left) ret.style.left = left;
      if (ret.style.top !== top) ret.style.top = top;
    }

    function updateThreatBar() {
      const ew = state.enemyWait;
      const fill = state.threatFill;
      if (!ew || !fill) return;
      const pct = clamp(1 - ew.baseRemaining / ew.baseTotal, 0, 1) * 100;
      const w = pct.toFixed(1) + '%';
      if (fill.style.width !== w) fill.style.width = w;
      positionThreatReticle();
    }

    function hideThreat() {
      if (el.threat && !el.threat.hidden) el.threat.hidden = true;
      if (el.threat) el.threat.innerHTML = '';
      state.threatSig = '';
      state.threatFill = null;
      state.threatPoint = null;
      state.threatReticle = null;
    }

    function renderThreat() {
      if (!el.threat) return;
      const bb = state.b;
      const show = !!state.enemyWait && !state.busy && !state.ended && !state.curtain && !!bb && !bb.result && activeSide() === 'e';
      if (!show) {
        hideThreat();
        return;
      }
      hideForecast();
      const enemy = activeOf(bb);
      const target = predictTarget(bb, enemy);
      const enemyId = unitKey(enemy);
      const targetId = unitKey(target);
      const worldW = worldWidthOfBattle(bb);
      const tx = target ? clamp(num(target.x, worldW / 2), 30, worldW - 30) : -1;
      const ty = target ? clamp(num(target.y, 360), 80, 520) : -1;
      const sig = [enemyId, targetId, tx, ty, state.enemyWait.key || ''].join('|');
      if (state.threatSig !== sig) {
        state.threatSig = sig;
        let inner = '';
        if (target) {
          const ry = clamp(ty - 44, 46, 500);
          state.threatPoint = { x: tx, y: ry };
          inner += '<span class="fg-reticle" style="left:0px;top:0px">' +
            '<span class="fg-reticle-ring"></span><span class="fg-reticle-core"></span></span>';
        } else {
          state.threatPoint = null;
        }
        const text = target
          ? esc((enemy && enemy.name ? enemy.name : '敌方') + ' 锁定 ' + (target.name || '目标'))
          : '正在搜索目标';
        inner += '<div class="fg-threat-tag">' +
          '<span class="fg-threat-face">' + portrait(target || enemy, 'face', 'fg-face') + '</span>' +
          '<span class="fg-threat-txt">' +
            '<b>敌方索敌预告</b>' +
            '<span>' + text + '</span>' +
            '<span class="fg-threat-bar"><i data-fg="threat-fill"></i></span>' +
          '</span>' +
          '</div>';
        el.threat.innerHTML = inner;
        el.threat.hidden = false;
        state.threatFill = el.threat.querySelector('[data-fg="threat-fill"]');
        state.threatReticle = el.threat.querySelector('.fg-reticle');
        positionThreatReticle();
      }
      updateThreatBar();
    }

    // ---------- 玩家操作时的实时短预告 ----------

    function hideForecast() {
      if (el.forecast && !el.forecast.hidden) el.forecast.hidden = true;
      if (el.forecast && el.forecast.innerHTML) el.forecast.innerHTML = '';
      state.forecastSig = '';
    }

    function renderForecast() {
      if (!el.forecast) return;
      const bb = state.b;
      const active = activeOf(bb);
      const show = !!bb && !bb.result && !state.ended && !state.busy && !state.curtain && !state.enemyWait &&
        !!active && active.side !== 'e';
      if (!show) {
        hideForecast();
        return;
      }
      const enemy = nextEnemyForForecast(bb);
      if (!enemy) {
        hideForecast();
        return;
      }
      const target = predictTarget(bb, enemy);
      const shortRule = ruleLabel(enemy.rule) || '常规索敌';
      const enemyName = enemy.name !== undefined && enemy.name !== null && String(enemy.name) ? String(enemy.name) : '敌方';
      const targetName = target && target.name !== undefined && target.name !== null ? String(target.name) : '';
      const sig = [unitKey(enemy), enemyName, shortRule, unitKey(target), targetName].join('|');
      if (state.forecastSig === sig && !el.forecast.hidden) return;
      state.forecastSig = sig;
      const faceHtml = '<span class="fg-forecast-face">' + portrait(enemy, 'face', 'fg-face') + '</span>';
      const targetFaceHtml = target
        ? '<span class="fg-forecast-tface">' + portrait(target, 'face', 'fg-face') + '</span>'
        : '';
      const targetHtml = target
        ? '<b class="fg-forecast-target">' + esc(targetName || '我方单位') + '</b>'
        : '<span class="fg-forecast-none">暂无可用目标</span>';
      el.forecast.innerHTML =
        '<div class="fg-forecast-tag">' +
          faceHtml +
          '<span class="fg-forecast-main">' +
            '<span class="fg-forecast-head">' +
              '<b>下一步敌方预告</b>' +
              '<em class="fg-forecast-rule">规则 · ' + esc(shortRule) + '</em>' +
            '</span>' +
            '<span class="fg-forecast-line">' +
              '<b class="fg-forecast-enemy">' + esc(enemyName) + '</b>' +
              '<span class="fg-forecast-verb">预计打</span>' +
              targetHtml +
            '</span>' +
          '</span>' +
          targetFaceHtml +
        '</div>';
      el.forecast.hidden = false;
      el.forecast.setAttribute('aria-label',
        '下一步敌方预告，' + enemyName + '按' + shortRule + '规则' +
        (target ? '预计攻击' + (targetName || '我方单位') : '暂无可用目标'));
    }

    return { renderThreat, renderForecast, updateThreatBar };
  };
})();
