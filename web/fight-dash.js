(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.FightParts ||= {};

  W.FightParts.dash = function createDash({ battleView, controls, gauge, rules, camera, options }) {
    const { activeOf, activeSide, clamp, el, esc, ico, num, r, state } = battleView;
    const { canAimNow, canPlayerAct } = controls;
    const { gaugeDeg } = gauge;
    const { itemsDict, jobKeyOf, skillDef, unitHasJob } = rules;
    const { updateCameraToggle } = camera;
    const {
      AMMO_SWAP_COST, ANGLE_MAX, ANGLE_MIN, activeUnitNow, compactKeyLabel,
      fitKeyText, gNeedle, gPrev, gVal, isPaused, keyLabel, keyPhrase, lockReason, root
    } = options;

    // ---------- 仪表盘 ----------

    function updateAngleUI(u) {
      if (el.gauge) el.gauge.classList.toggle('is-locked', !canAimNow());
      const angle = clamp(num(u && u.angle, 45), ANGLE_MIN, ANGLE_MAX);
      const dir = num(u && u.dir, 1) >= 0 ? 1 : -1;
      if (gNeedle) gNeedle.setAttribute('transform', 'rotate(' + gaugeDeg(angle).toFixed(2) + ' 80 104)');
      if (gVal) gVal.textContent = Math.round(angle) + '°';
      if (el.flipL) el.flipL.classList.toggle('is-active', dir < 0);
      if (el.flipR) el.flipR.classList.toggle('is-active', dir > 0);
      if (el.flipL) el.flipL.setAttribute('aria-pressed', dir < 0 ? 'true' : 'false');
      if (el.flipR) el.flipR.setAttribute('aria-pressed', dir > 0 ? 'true' : 'false');

      const prev = u && u.prev && typeof u.prev === 'object' ? u.prev : null;
      const hasPrev = !!prev && isFinite(Number(prev.angle)) && isFinite(Number(prev.power));
      if (hasPrev) {
        const pa = clamp(Number(prev.angle), ANGLE_MIN, ANGLE_MAX);
        const pp = clamp(Number(prev.power), 0, 100);
        if (gPrev) {
          gPrev.setAttribute('transform', 'rotate(' + gaugeDeg(pa).toFixed(2) + ' 80 104)');
          gPrev.style.display = '';
        }
        if (el.prevPower) {
          el.prevPower.style.display = 'block';
          el.prevPower.style.left = pp.toFixed(1) + '%';
          el.prevPower.setAttribute('title', '上次力度 ' + Math.round(pp));
        }
        if (el.prevRead) {
          el.prevRead.textContent = '上次 力度 ' + Math.round(pp) + ' · 角度 ' + Math.round(pa) + '°';
          el.prevRead.classList.remove('is-empty');
        }
      } else {
        if (gPrev) gPrev.style.display = 'none';
        if (el.prevPower) el.prevPower.style.display = 'none';
        if (el.prevRead) {
          el.prevRead.textContent = '尚无上次记录';
          el.prevRead.classList.add('is-empty');
        }
      }
    }

    function updateChargeUI(level) {
      const raw = clamp(num(level, 0), 0, 100);
      const v = Math.round(raw);
      const txt = v === 0 ? '000' : String(v).padStart(3, '0');
      if (el.powerNum && el.powerNum.textContent !== txt) el.powerNum.textContent = txt;
      const pct = raw.toFixed(2) + '%';
      if (el.chargeFill && el.chargeFill.style.width !== pct) el.chargeFill.style.width = pct;
      if (el.chargeKnob && el.chargeKnob.style.left !== pct) el.chargeKnob.style.left = pct;
      if (el.launchFill) {
        const lh = raw > 0 ? raw.toFixed(1) + '%' : '0%';
        if (el.launchFill.style.height !== lh) el.launchFill.style.height = lh;
      }
      if (el.chargebar) el.chargebar.setAttribute('aria-valuenow', String(v));
    }

    function renderAmmo(u) {
      if (!el.ammo) return;
      const eMain = compactKeyLabel('KeyE');
      const eAll = keyLabel('KeyE', true);
      const mode = !u ? 'none' : u.side === 'e' ? 'enemy' : unitHasJob(u) ? 'job' : 'untrained';
      const untrained = mode === 'untrained';
      const jk = mode === 'job' ? jobKeyOf(u) : '';
      const info = W.D.ammoInfo(jk, u && u.ammo);
      const name = !u ? '无弹药' : mode === 'enemy' ? '敌方弹' : info.name;
      const keyHint = !u ? '待机' : mode === 'enemy' ? '敌方' : '未转职';
      const iconKey = !u ? 'empty' : mode === 'enemy' ? 'target' : jk && Number(u.ammo) === 1 ? jk : 'gun';
      let tip = !u ? '等待行动者。' : mode === 'enemy' ? '敌方正在使用的弹药。' : info.desc;
      if (jk === 'medic' && Number(u.ammo) !== 1 && Array.isArray(u.selected) &&
          u.selected.some(key => skillDef(key)?.job === 'medic')) {
        tip = '已启用辅助技能，本炮按支援弹结算，装填不变。取消技能后恢复普通弹。';
      }
      if (info.next) tip += ' 按 ' + eAll + ' 切换为' + info.next + '，消耗 ' + AMMO_SWAP_COST + ' 体力。';
      let keyHtml;
      if (mode === 'job') {
        keyHtml = esc(eMain) + ' 切弹 · <b class="fg-ammo-cost" style="color:#ffbf39;font-weight:900">耗' + AMMO_SWAP_COST + '体力</b>';
      } else if (mode === 'untrained') {
        keyHtml = '<b class="fg-ammo-nojob" style="color:#ffbf39;font-weight:900">' + esc(keyHint) + '</b>';
      } else {
        keyHtml = esc(keyHint);
      }
      el.ammo.innerHTML =
        '<span class="fg-ammo-txt">' +
          '<span class="fg-ammo-key">' + keyHtml + '</span>' +
          '<span class="fg-ammo-name"><span class="fg-ammo-ico">' + ico(iconKey, 16) + '</span>' + esc(name) + '</span>' +
        '</span>';
      el.ammo.dataset.tipName = name;
      el.ammo.dataset.tip = tip;
      el.ammo.setAttribute('aria-label', name + '，' + tip);
      el.ammo.setAttribute('data-ammo-mode', mode);
      el.ammo.setAttribute('data-ammo-cost', String(AMMO_SWAP_COST));
      el.ammo.classList.toggle('is-untrained', untrained);
      if (untrained) {
        el.ammo.setAttribute('aria-disabled', 'true');
        el.ammo.style.opacity = '0.84';
        el.ammo.style.filter = 'saturate(0.55)';
      } else {
        el.ammo.removeAttribute('aria-disabled');
        el.ammo.style.opacity = '';
        el.ammo.style.filter = '';
      }
    }

    function buildSkillsDOM(u, canAim) {
      if (!el.skills) return;
      const keys = u && Array.isArray(u.skills) ? u.skills.slice(0, 3) : [];
      const selected = u && Array.isArray(u.selected) ? u.selected : [];
      let html = '';
      for (let i = 0; i < 3; i++) {
        const key = keys[i];
        const action = 'Digit' + (i + 1);
        const slotFull = keyLabel(action, true);
        const slotCap = compactKeyLabel(action);
        if (!key) {
          html += '<button type="button" class="fg-skill is-empty" disabled aria-label="技能位' + (i + 1) + '为空，按键' + esc(slotFull) + '">' +
            '<span class="fg-skill-slot" aria-hidden="true" title="' + esc(slotFull) + '">' + esc(slotCap) + '</span><span class="fg-skill-empty">空技能位</span></button>';
          continue;
        }
        const def = skillDef(key);
        const name = def && def.name ? String(def.name) : '技能';
        const cost = def && def.cost !== undefined && def.cost !== null ? String(def.cost) : '—';
        const desc = def && def.desc ? String(def.desc) : name;
        const on = selected.indexOf(key) !== -1;
        html += '<button type="button" class="fg-skill' + (on ? ' is-on' : '') + '"' +
          ' data-skill="' + esc(key) + '" data-slot="' + (i + 1) + '"' +
          ' aria-pressed="' + (on ? 'true' : 'false') + '"' +
          ' aria-label="' + esc('技能' + (i + 1) + '：' + name + '，按键' + slotFull + '，体力 ' + cost + (on ? '，已选' : '')) + '"' +
          ' data-tip-name="' + esc(name) + '" data-tip="' + esc(desc + '（' + slotFull + '）') + '"' + (canAim ? '' : ' disabled') + '>' +
          '<span class="fg-skill-slot" aria-hidden="true" title="' + esc(slotFull) + '">' + esc(slotCap) + '</span>' +
          '<span class="fg-skill-main">' +
            '<span class="fg-skill-name">' + esc(name) + '</span>' +
            '<span class="fg-skill-cost">' + ico('sp', 14) + '<span>体力 ' + esc(cost) + '</span></span>' +
          '</span>' +
          (on ? '<span class="fg-skill-on">已选</span>' : '') +
          '</button>';
      }
      el.skills.innerHTML = html;
    }

    function buildItemsDOM(canAim) {
      if (!el.items) return;
      const inv = r.items && typeof r.items === 'object' ? r.items : {};
      const defs = itemsDict();
      const keys = Object.keys(defs).filter(function (k) { return num(inv[k], 0) > 0; });
      if (!keys.length) {
        el.items.innerHTML = '<span class="fg-items-empty">暂无可用道具</span>';
        return;
      }
      let html = '';
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        const def = defs[key] || {};
        const count = Math.max(0, Math.floor(num(inv[key], 0)));
        const name = def.name ? String(def.name) : '道具';
        const desc = def.desc ? String(def.desc) : name;
        const disabled = !canAim || count <= 0;
        const shortcut = def.action ? '（' + keyLabel(def.action, true) + '）' : '';
        const binding = def.action ? ' data-item-action="' + esc(def.action) + '" data-cap="' + esc(compactKeyLabel(def.action)) + '"' : '';
        html += '<button type="button" class="fg-item" data-item="' + esc(key) + '" data-count="' + count + '"' +
          binding + ' data-tip="' + esc(desc + shortcut) + '" data-tip-name="' + esc(name) + '" aria-label="使用' + esc(name + shortcut) + '，剩余' + count + '个"' + (disabled ? ' disabled' : '') + '>' +
          '<span class="fg-item-ico">' + ico(key, 16) + '</span>' +
          '<span class="fg-item-name">' + esc(name) + '</span>' +
          '<span class="fg-item-n">×' + count + '</span>' +
          '</button>';
      }
      el.items.innerHTML = html;
    }

    function renderDash(bb) {
      const u = activeOf(bb);
      const canAim = canPlayerAct() && !state.charge;
      updateAngleUI(u);
      renderAmmo(u);
      buildSkillsDOM(u, canAim);
      buildItemsDOM(canAim);
      updateChargeUI(state.charge ? state.charge.level : 0);
    }

    function applyStaticKeyLabels() {
      for (const [id, action] of [['cam','KeyV'], ['log','KeyL'], ['hero','KeyI'], ['plane','KeyF']]) {
        const btn = el[id];
        btn.dataset.cap = compactKeyLabel(action);
        btn.dataset.shortcut = keyLabel(action, true);
      }
      el.log.dataset.tip = '查看战斗记录（' + el.log.dataset.shortcut + '）';
      el.log.setAttribute('aria-label', el.log.dataset.tip);
      el.hero.dataset.tip = '查看当前单位详情（' + el.hero.dataset.shortcut + '）';
      el.plane.dataset.tip = '按 ' + el.plane.dataset.shortcut + ' 选择或取消。按弹道飞到空地，消耗 100 体力，落地可继续攻击。';
      const upAll = keyLabel('ArrowUp', true);
      const downAll = keyLabel('ArrowDown', true);
      const leftAll = keyLabel('ArrowLeft', true);
      const rightAll = keyLabel('ArrowRight', true);
      const flipAll = keyLabel('KeyQ', true);
      const spaceAll = keyLabel('Space', true);
      const escAll = keyLabel('Escape', true);
      if (el.angleDown) {
        el.angleDown.title = '调低角度（' + downAll + '，按住连续调整）';
        el.angleDown.setAttribute('aria-label', '调低角度，按键' + downAll + '，按住连续调整');
      }
      if (el.angleUp) {
        el.angleUp.title = '调高角度（' + upAll + '，按住连续调整）';
        el.angleUp.setAttribute('aria-label', '调高角度，按键' + upAll + '，按住连续调整');
      }
      if (el.flipL) {
        el.flipL.title = '翻向左侧（' + flipAll + '）';
        el.flipL.setAttribute('aria-label', '炮口翻向左侧，按键' + flipAll);
      }
      if (el.flipR) {
        el.flipR.title = '翻向右侧（' + flipAll + '）';
        el.flipR.setAttribute('aria-label', '炮口翻向右侧，按键' + flipAll);
      }
      if (el.moveL) {
        el.moveL.title = '向左走位（' + leftAll + '，按住连续移动）';
        el.moveL.setAttribute('aria-label', '向左走位，按键' + leftAll + '，按住连续移动');
      }
      if (el.moveR) {
        el.moveR.title = '向右走位（' + rightAll + '，按住连续移动）';
        el.moveR.setAttribute('aria-label', '向右走位，按键' + rightAll + '，按住连续移动');
      }
      if (el.launch) {
        el.launch.title = '长按' + spaceAll + '蓄力，松开' + spaceAll + '发射；蓄力中按' + escAll + '取消';
        el.launch.setAttribute('aria-label', '发射键，长按蓄力，松开发射，按键' + spaceAll + '；蓄力中按' + escAll + '取消');
      }
      if (el.skills) {
        const list = keyLabel('Digit1', true) + '、' + keyLabel('Digit2', true) + '、' + keyLabel('Digit3', true);
        el.skills.setAttribute('aria-label', '技能，按键' + list);
      }
    }

    function refreshKeyLabels() {
      if (state.disposed) return;
      applyStaticKeyLabels();
      const bb = state.busy ? state.busy.oldB : state.b;
      const u = activeOf(bb);
      renderAmmo(u);
      buildSkillsDOM(u, canPlayerAct() && !state.charge);
      updateLaunchText();
      updateTurnHint();
    }

    function updateLaunchText() {
      if (!el.launchTop || !el.launchBot) return;
      let top = state.plane ? '纸飞机 · 蓄力' : '长按蓄力';
      let bot = '松开发射 · ' + fitKeyText(keyLabel('Space', false), 5.5);
      if (state.curtain) {
        top = '演出中';
        bot = '操作锁定';
      } else if (state.ended) {
        top = '战斗结束';
        bot = '等待结算';
      } else if (state.charge) {
        top = '蓄力中';
        bot = '松开发射 · ' + fitKeyText(keyLabel('Escape', false), 5.5) + '取消';
      } else if (state.busy) {
        top = state.busy.result.plane ? '飞行中' : '炮弹出膛';
        bot = '操作锁定';
      } else if (!state.focused || document.hidden) {
        top = '窗口失焦';
        bot = '操作已锁定';
      } else if (isPaused()) {
        top = '已暂停';
        bot = '操作锁定';
      } else if (activeSide() === 'e') {
        top = '敌方行动中';
        bot = '敌方索敌 · 请稍候';
      } else if (!canPlayerAct()) {
        top = '待机';
        bot = '操作锁定';
      }
      if (el.launchTop.textContent !== top) el.launchTop.textContent = top;
      if (el.launchBot.textContent !== bot) el.launchBot.textContent = bot;
    }

    function updateTurnHint() {
      if (!el.hint) return;
      let text = state.plane ? '纸飞机 · 落地可攻击' : '我方行动 · 手动瞄准';
      let enemy = false;
      if (state.curtain) {
        text = '阵亡演出 · 播放中';
      } else if (state.ended || (state.b && state.b.result)) {
        text = '战斗结束 · 等待结算';
      } else if (state.busy) {
        text = state.busy.result.plane ? '纸飞机 · 转移中' : state.busy.isEnemy ? '敌方炮弹出膛中' : '我方炮弹出膛中';
        enemy = !!state.busy.isEnemy;
      } else if (state.charge) {
        text = '我方蓄力中 · 松开' + keyPhrase('Space', false) + '发射';
      } else if (isPaused()) {
        text = '已暂停 · 操作锁定';
      } else if (!state.focused || document.hidden) {
        text = '窗口失焦 · 操作锁定';
      } else if (state.enemyWait) {
        text = '敌方行动 · 索敌预告';
        enemy = true;
      } else if (activeSide() === 'e') {
        text = '敌方行动中';
        enemy = true;
      }
      if (el.hint.textContent !== text) el.hint.textContent = text;
      el.hint.className = 'fg-turnhint' + (enemy ? ' is-enemy' : '');
    }

    function updateControls() {
      const canAim = canPlayerAct() && !state.charge;
      const staticBtns = [el.angleDown, el.angleUp, el.moveL, el.moveR, el.flipL, el.flipR];
      for (let i = 0; i < staticBtns.length; i++) {
        if (staticBtns[i]) staticBtns[i].disabled = !canAim;
      }
      const why = W.Paper.reason(r);
      el.plane.disabled = !canAim || (!state.plane && !!why);
      el.plane.setAttribute('aria-pressed', String(!!state.plane));
      const label = state.plane ? '取消' : '纸飞机';
      if (el.plane.firstChild.textContent !== label) el.plane.firstChild.textContent = label;
      el.plane.firstChild.dataset.cap = el.plane.dataset.cap;
      el.plane.setAttribute('aria-label', label + '（' + el.plane.dataset.shortcut + '），100 体力');
      if (el.plane.dataset.tipReason !== why) el.plane.dataset.tipReason = why;
      if (state.plane) el.moveL.disabled = el.moveR.disabled = true;
      if (el.ammo) {
        const ammoUnit = state.busy ? activeOf(state.busy.oldB) : activeUnitNow();
        const noJobAlly = !!ammoUnit && ammoUnit.side !== 'e' && !unitHasJob(ammoUnit);
        const reason = !canAim ? lockReason() : state.plane ? '请先取消纸飞机' :
          noJobAlly ? '未转职，装备职业卡后才能切弹' :
          num(ammoUnit && ammoUnit.sp, 0) < AMMO_SWAP_COST ? '体力不足，切弹需要 ' + AMMO_SWAP_COST + ' 体力' : '';
        el.ammo.disabled = !!reason;
        if (el.ammo.dataset.tipReason !== reason) el.ammo.dataset.tipReason = reason;
      }
      if (root && root.classList) {
        root.classList.toggle('is-charging', !!state.charge);
        root.classList.toggle('fg-enemy-turn', !state.ended && !state.busy && !state.curtain && activeSide() === 'e');
        root.classList.toggle('fg-player-turn', canAim);
      }
      if (el.launch) {
        const usable = canPlayerAct() || !!state.charge;
        el.launch.classList.toggle('is-off', !usable);
        el.launch.classList.toggle('is-charging', !!state.charge);
        el.launch.setAttribute('aria-disabled', usable ? 'false' : 'true');
        el.launch.setAttribute('aria-pressed', state.charge ? 'true' : 'false');
      }
      if (el.skills) {
        const skillBtns = el.skills.querySelectorAll('button[data-skill]');
        for (let i = 0; i < skillBtns.length; i++) skillBtns[i].disabled = !canAim || !!state.plane;
      }
      if (el.items) {
        const itemBtns = el.items.querySelectorAll('button[data-item]');
        for (let i = 0; i < itemBtns.length; i++) {
          const btn = itemBtns[i];
          const info = W.Battle.itemInfo(r, btn.dataset.item);
          btn.disabled = !canAim || !!info.reason || !!state.plane;
          const reason = state.plane ? '请先取消纸飞机' : state.charge ? '蓄力中' : info.reason || (!canAim ? '暂不可用' : '');
          if (btn.dataset.tipReason !== reason) btn.dataset.tipReason = reason;
        }
      }
      if (el.gauge) el.gauge.classList.toggle('is-locked', !canAim);
      updateCameraToggle();
      updateLaunchText();
      updateTurnHint();
    }

    return {
      updateChargeUI, renderDash, updateControls, updateAngleUI, applyStaticKeyLabels
    };
  };
})();
