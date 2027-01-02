(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.FightParts ||= {};

  W.FightParts.result = function createResult({ battleView, controls, wear, dash, options }) {
    const { a, clamp, esc, num, r, state } = battleView;
    const { saveNow, sfx, toast } = controls;
    const { scanUnlocks } = wear;
    const { updateChargeUI } = dash;
    const { stopAllHolds, syncAll } = options;

    // ---------- 战斗结算 ----------

    function buildResultHtml(win, cost, lifeNow, cap, lost, turns, stage, nodeName, bonus, finishError) {
      const lifeBefore = Math.max(0, lifeNow + cost);
      const pct = cap > 0 ? clamp(lifeNow / cap, 0, 1) * 100 : 0;
      const stamp = win ? '胜利' : '失败';
      const title = '第 ' + Math.round(stage) + ' 关 · ' + (nodeName || '战场');
      let desc;
      if (win) desc = lost > 0 ? '击退敌军，队伍凯旋。' : '敌方全员失去战力，航线重新畅通。';
      else desc = '炮火未能压制敌军，撤回整备后再战。';
      let html = '<div class="fg-result ' + (win ? 'fg-result-win' : 'fg-result-loss') + '">';
      html += '<div class="fg-result-banner">' +
        '<span class="fg-result-stamp">' + stamp + '</span>' +
        '<div><h3>' + esc(title) + '</h3><p>' + esc(desc) + '</p></div>' +
        '</div>';
      html += '<div class="fg-result-life">' +
        '<div class="fg-result-life-row"><span>扣除总生命</span><strong class="' + (cost > 0 ? 'fg-minus' : '') + '">' + (cost > 0 ? '−' + Math.round(cost) : '0') + '</strong></div>' +
        '<div class="fg-result-lifebar"><span style="width:' + pct.toFixed(1) + '%"></span></div>' +
        '<div class="fg-result-life-row"><span>剩余总生命</span><strong>' + Math.round(lifeNow) + ' / ' + Math.round(cap) + '</strong></div>' +
        '<div class="fg-result-lifesub">战前 ' + Math.round(lifeBefore) + ' → 战后 ' + Math.round(lifeNow) + '</div>' +
        '</div>';
      html += '<dl class="fg-result-grid">' +
        '<div><dt>战斗结果</dt><dd>' + stamp + '</dd></div>' +
        '<div><dt>阵亡队友</dt><dd>' + Math.round(lost) + ' 人</dd></div>' +
        '<div><dt>投弹回合</dt><dd>' + Math.round(turns) + ' 回合</dd></div>' +
        '<div><dt>所在关卡</dt><dd>第 ' + Math.round(stage) + ' 关</dd></div>' +
        '</dl>';
      if (bonus) html += '<p class="fg-result-bonus"><b>额外奖励</b>' + esc(bonus) + '</p>';
      if (finishError) html += '<p class="fg-result-warn">结算提示：' + esc(finishError) + '</p>';
      html += '</div>';
      return html;
    }

    function openResultFallback(title, html, goBack) {
      let opened = false;
      try {
        if (typeof a.modal !== 'function') return false;
        a.modal(title, html + '<div class="fg-result-actions"><button type="button" class="fg-result-go" data-fg-go>继续</button></div>', function (body, close) {
          const btn = body ? body.querySelector('[data-fg-go]') : null;
          if (btn) {
            btn.addEventListener('click', function () {
              try { if (typeof close === 'function') close(); } catch (err) { /* 忽略 */ }
              goBack();
            });
          }
          const poll = setInterval(function () {
            if (state.disposed) { clearInterval(poll); return; }
            if (body && !body.isConnected) {
              clearInterval(poll);
              if (btn) btn.blur();
              goBack();
            }
          }, 120);
          state.timers.push(poll);
        }, 640);
        opened = true;
      } catch (err) { opened = false; }
      return opened;
    }

    function settleBattle() {
      if (state.endHandled || state.navigated) return;
      const bb = state.b;
      if (!bb || !bb.result) return;
      state.endHandled = true;
      state.ended = true;
      state.busy = null;
      state.enemyWait = null;
      state.enemyAttempts = 0;
      if (state.charge) {
        state.charge = null;
        updateChargeUI(0);
      }
      stopAllHolds();

      const rawResult = bb.result === 'win' ? 'win' : 'loss';
      let finishError = '';
      if (bb.uiSettled !== true) {
        bb.uiSettled = true;
        try {
          if (W.Run && typeof W.Run.finish === 'function') {
            const fr = W.Run.finish(r);
            if (typeof fr === 'string' && fr) finishError = fr;
          } else {
            finishError = '结算模块不可用';
          }
        } catch (err) {
          finishError = '结算时出现异常，请返回整备查看';
        }
      }

      const last = r.last && typeof r.last === 'object' ? r.last : {};
      const win = typeof last.win === 'boolean' ? last.win : rawResult === 'win';
      let lost = num(last.lost, NaN);
      if (!isFinite(lost)) {
        lost = 0;
        if (Array.isArray(bb.units)) {
          for (let i = 0; i < bb.units.length; i++) {
            const u = bb.units[i];
            if (u && u.side !== 'e' && num(u.hp, 0) <= 0) lost++;
          }
        }
      }
      const cost = Math.max(0, num(last.cost, 0));
      const turns = Math.max(0, num(last.turns, num(bb.turn, 0)));
      let stage = num(last.stage, num(r.stage, 0));
      if (!stage && r.node) stage = num(r.node.stage, 1);
      if (!stage) stage = 1;
      const nodeName = last.name ? String(last.name) : (r.node && r.node.name ? String(r.node.name) : '战场');
      const bonus = last.bonus ? String(last.bonus) : '';
      const lifeNow = Math.max(0, num(r.life, 0));
      const cap = Math.max(0, num(r.cap, 0));
      const title = win ? '战斗胜利' : '战斗失败';
      const html = buildResultHtml(win, cost, lifeNow, cap, lost, turns, stage, nodeName, bonus, finishError);

      scanUnlocks(bb);
      syncAll();
      if (!state.endSoundPlayed) {
        state.endSoundPlayed = true;
        sfx(win ? 'win' : 'loss');
      }
      if (finishError) toast('结算提示：' + finishError);
      saveNow();

      function goBack() {
        if (state.navigated || state.disposed) return;
        state.navigated = true;
        saveNow();
        try {
          if (typeof a.go === 'function') a.go('run');
          else toast('无法返回整备界面');
        } catch (err) {
          toast('无法返回整备界面');
        }
      }

      let asked = false;
      if (typeof a.ask === 'function') {
        try {
          const promise = a.ask(title, html, ['继续']);
          if (promise && typeof promise.then === 'function') {
            asked = true;
            promise.then(function () {
              goBack();
            }, function () {
              if (!state.disposed && !state.navigated) {
                if (!openResultFallback(title, html, goBack)) {
                  toast('无法显示结算面板');
                  goBack();
                }
              }
            });
          }
        } catch (err) { asked = false; }
      }
      if (!asked) {
        if (!openResultFallback(title, html, goBack)) {
          toast('无法显示结算面板');
          goBack();
        }
      }
    }

    return { settleBattle };
  };
})();
