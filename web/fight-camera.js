(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.FightParts ||= {};

  W.FightParts.camera = function createCamera({ battleView, controls, rules, options }) {
    const { activeOf, clamp, el, num, state } = battleView;
    const { canAimNow, canPlayerAct, sfx } = controls;
    const { unitKey } = rules;
    const {
      ACTOR_SP_HEIGHT, ACTOR_SP_WIDTH, CAMERA_FOCUS_BODY, CAMERA_FOCUS_ZOOM,
      CAMERA_FOLLOW_RATE, CAMERA_PULLBACK_RATE, FIELD_HEIGHT, FIELD_WIDTH, IMPACT_AT,
      MOVE_STEP, MOVE_STEP_COST, WORLD_WIDTH_WIDE, deny, lockReason, spViewOf
    } = options;

    function preferReducedMotion() {
      try { return !!(state.reduceMotion && state.reduceMotion.matches); } catch (err) { return false; }
    }

    // ---------- 行动者体力条（战场层，跟随行动者头顶，仅我方行动阶段显示） ----------

    function updateActorStamina(bb, useLabel) {
      if (!el.actorSp) return;
      const bbNow = bb || state.b;
      const actor = activeOf(bbNow);
      const show = canPlayerAct() && !!actor && actor.side !== 'e' && !!state.b && !state.b.result;
      if (!show) {
        if (!el.actorSp.hidden) el.actorSp.hidden = true;
        if (el.forecast && el.forecast.classList) el.forecast.classList.remove('is-sp-shift');
        return;
      }
      const sp = spViewOf(actor);
      const exhausted = sp.now <= 0;
      const short = !exhausted && sp.now < MOVE_STEP_COST;
      const low = !exhausted && sp.now < MOVE_STEP_COST * 2;
      const numText = sp.now + ' / ' + sp.max;
      if (el.actorSpNum && el.actorSpNum.textContent !== numText) el.actorSpNum.textContent = numText;
      const fillPct = sp.now > 0 ? Math.max(sp.ratio * 100, 1.5) : 0;
      const width = fillPct.toFixed(1) + '%';
      if (el.actorSpFill && el.actorSpFill.style.width !== width) el.actorSpFill.style.width = width;
      const cost = exhausted ? '体力耗尽' : (short ? '不足整步' : ('整步 -' + MOVE_STEP_COST));
      const walk = state.walkFeedback;
      const hint = walk && walk.actor === actor && walk.end === actor.x && state.clock < walk.until
        ? walk.text + ' · ' + cost : cost;
      if (el.actorSpHint && el.actorSpHint.textContent !== hint) el.actorSpHint.textContent = hint;
      if (el.actorSpBar) {
        const nowText = String(Math.min(sp.now, sp.max));
        const maxText = String(sp.max);
        const ariaText = sp.now + ' / ' + sp.max;
        if (el.actorSpBar.getAttribute('aria-valuenow') !== nowText) el.actorSpBar.setAttribute('aria-valuenow', nowText);
        if (el.actorSpBar.getAttribute('aria-valuemax') !== maxText) el.actorSpBar.setAttribute('aria-valuemax', maxText);
        if (el.actorSpBar.getAttribute('aria-valuetext') !== ariaText) el.actorSpBar.setAttribute('aria-valuetext', ariaText);
      }
      if (el.actorSp.classList) {
        el.actorSp.classList.toggle('is-low', low);
        el.actorSp.classList.toggle('is-short', short);
        el.actorSp.classList.toggle('is-empty', exhausted);
      }
      const aria = '行动者' + String(actor.name || '') + '体力 ' + sp.now + ' / ' + sp.max +
        (exhausted ? '，体力耗尽' : (short ? '，不足整步' : ''));
      if (el.actorSp.getAttribute('aria-label') !== aria) el.actorSp.setAttribute('aria-label', aria);
      const title = '当前行动者体力 ' + sp.now + '/' + sp.max + '；每移动 ' + MOVE_STEP + ' 像素消耗 ' + MOVE_STEP_COST +
        ' 体力（按实际位移向上取整，受阻或体力不足时停止）';
      if (el.actorSp.title !== title) el.actorSp.title = title;

      const worldW = worldWidthOfBattle(bbNow);
      if (!state.cam || num(state.cam.worldWidth, FIELD_WIDTH) !== worldW) updateCamera(0);
      const ux = num(actor.x, worldW / 2);
      const uy = num(actor.y, FIELD_HEIGHT - 110);
      let labelTop = uy - unitVisualHeight(actor) - 52;
      if (useLabel && W.Field && typeof W.Field.activeLabel === 'function') {
        const lab = W.Field.activeLabel();
        if (lab && String(lab.uid) === unitKey(actor) &&
          (lab.worldWidth === undefined || num(lab.worldWidth, worldW) === worldW)) {
          labelTop = num(lab.top, labelTop);
        }
      }
      const view = state.cam || { x: 0, y: 0, zoom: 1, worldWidth: worldW };
      let pt;
      if (W.Field && typeof W.Field.project === 'function') pt = W.Field.project(ux, labelTop, view);
      else pt = { x: (ux - num(view.x, 0)) * num(view.zoom, 1), y: (labelTop - num(view.y, 0)) * num(view.zoom, 1) };
      const bw = el.actorSp.offsetWidth || ACTOR_SP_WIDTH;
      const bh = el.actorSp.offsetHeight || ACTOR_SP_HEIGHT;
      const left = clamp(pt.x - bw / 2, 6, Math.max(6, FIELD_WIDTH - bw - 6));
      const top = clamp(pt.y - bh - 8, 6, Math.max(6, FIELD_HEIGHT - bh - 6));
      const leftText = left.toFixed(1) + 'px';
      const topText = top.toFixed(1) + 'px';
      if (el.actorSp.style.left !== leftText) el.actorSp.style.left = leftText;
      if (el.actorSp.style.top !== topText) el.actorSp.style.top = topText;
      if (el.actorSp.hidden) el.actorSp.hidden = false;
      if (el.forecast && el.forecast.classList) {
        const shift = !el.forecast.hidden && left < 440 && top < 110;
        el.forecast.classList.toggle('is-sp-shift', shift);
      }
    }

    // ---------- 视图镜头（只调整绘制视图与点击映射，不改变战场与物理） ----------

    function cameraHasPlayerPhase() {
      if (state.curtain || state.ended || state.busy) return false;
      const bb = state.b;
      if (!bb || bb.result) return false;
      const actor = activeOf(bb);
      return !!actor && actor.side !== 'e';
    }

    function cameraModeNow() {
      if (!cameraHasPlayerPhase()) return 'full';
      return state.camManual === 'full' ? 'full' : 'focus';
    }

    function worldWidthOfBattle(bb) {
      const h = bb && bb.h;
      return h && h.length === WORLD_WIDTH_WIDE ? WORLD_WIDTH_WIDE : FIELD_WIDTH;
    }

    function fieldBattleNow() {
      if (state.busy) return state.busy.progress >= IMPACT_AT ? state.b : state.busy.oldB;
      return state.b;
    }

    function fullViewForWorld(worldWidth) {
      const ww = worldWidth === WORLD_WIDTH_WIDE ? WORLD_WIDTH_WIDE : FIELD_WIDTH;
      const zoom = Math.min(1, FIELD_WIDTH / Math.max(FIELD_WIDTH, ww));
      const fullY = FIELD_HEIGHT - FIELD_HEIGHT / zoom;
      return {
        x: 0,
        y: fullY,
        zoom: zoom,
        worldWidth: ww,
        fullZoom: zoom,
        fullY: fullY
      };
    }

    function focusViewFor(actor, worldWidth) {
      const ww = worldWidth === WORLD_WIDTH_WIDE ? WORLD_WIDTH_WIDE : FIELD_WIDTH;
      const zoom = CAMERA_FOCUS_ZOOM;
      const vw = FIELD_WIDTH / zoom;
      const vh = FIELD_HEIGHT / zoom;
      const ux = num(actor && actor.x, ww / 2);
      const uy = num(actor && actor.y, FIELD_HEIGHT - 110);
      const h = unitVisualHeight(actor);
      const cx = ux;
      const cy = uy - h * CAMERA_FOCUS_BODY;
      const full = fullViewForWorld(ww);
      return {
        x: clamp(cx - vw / 2, 0, Math.max(0, ww - vw)),
        y: clamp(cy - vh / 2, 0, Math.max(0, FIELD_HEIGHT - vh)),
        zoom: zoom,
        worldWidth: ww,
        fullZoom: full.fullZoom,
        fullY: full.fullY
      };
    }

    function cameraDesiredView() {
      const ww = worldWidthOfBattle(fieldBattleNow());
      const full = fullViewForWorld(ww);
      const busy = state.busy;
      if (busy && W.FX && !preferReducedMotion()) {
        if (busy.cutin) return busy.startCam;
        const q = clamp(busy.progress / IMPACT_AT, 0, 1);
        const p = W.Field.flightPoint(busy.result, q);
        if (p) {
          const v = p.total / (busy.baseDur * IMPACT_AT);
          return Object.assign(full, W.FX.shotView(p.x, p.y, Math.cos(p.ang) * v,
            Math.sin(p.ang) * v, q, FIELD_WIDTH, FIELD_HEIGHT, ww, FIELD_HEIGHT, busy.startCam));
        }
      }
      if (cameraModeNow() !== 'focus') return full;
      const actor = activeOf(state.b);
      if (!actor) return full;
      return focusViewFor(actor, ww);
    }

    function updateCamera(dt) {
      if (!state.cam) return;
      const want = cameraDesiredView();
      const widthChanged = !state.camReady || num(state.cam.worldWidth, FIELD_WIDTH) !== want.worldWidth;
      if (widthChanged || state.busy || preferReducedMotion()) {
        state.cam.x = want.x;
        state.cam.y = want.y;
        state.cam.zoom = want.zoom;
        state.cam.worldWidth = want.worldWidth;
        state.cam.fullZoom = want.fullZoom;
        state.cam.fullY = want.fullY;
        state.camReady = true;
        return;
      }
      state.cam.worldWidth = want.worldWidth;
      state.cam.fullZoom = want.fullZoom;
      state.cam.fullY = want.fullY;
      const d = Math.max(0, num(dt, 0));
      if (!(d > 0)) return;
      const rate = want.zoom < state.cam.zoom ? CAMERA_PULLBACK_RATE : CAMERA_FOLLOW_RATE;
      const k = 1 - Math.exp(-rate * d);
      state.cam.x += (want.x - state.cam.x) * k;
      state.cam.y += (want.y - state.cam.y) * k;
      state.cam.zoom += (want.zoom - state.cam.zoom) * k;
      if (Math.abs(want.zoom - state.cam.zoom) < .0001) state.cam.zoom = want.zoom;
    }

    function updateCameraToggle() {
      if (!el.cam) return;
      const mode = cameraModeNow();
      const canToggle = canAimNow();
      const focusOn = mode === 'focus';
      if (el.cam.disabled !== !canToggle) el.cam.disabled = !canToggle;
      const pressed = focusOn ? 'true' : 'false';
      if (el.cam.getAttribute('aria-pressed') !== pressed) el.cam.setAttribute('aria-pressed', pressed);
      if (el.cam.getAttribute('data-cam-mode') !== mode) el.cam.setAttribute('data-cam-mode', mode);
      if (el.cam.classList) {
        el.cam.classList.toggle('is-focus', focusOn);
        el.cam.classList.toggle('is-full', !focusOn);
      }
      if (el.camFull && el.camFull.classList) el.camFull.classList.toggle('is-active', !focusOn);
      if (el.camFocus && el.camFocus.classList) el.camFocus.classList.toggle('is-active', focusOn);
      let tip;
      if (!canToggle) {
        if (state.busy) tip = preferReducedMotion() ? '全景 · 减少动态效果' : '跟随弹道';
        else if (state.charge) tip = '镜头：' + (focusOn ? '聚焦' : '全景') + '（蓄力中）';
        else if (cameraHasPlayerPhase()) tip = '镜头：' + (focusOn ? '聚焦' : '全景') + '（操作锁定中）';
        else tip = '镜头：全景（当前固定）';
      } else {
        tip = focusOn ? '镜头：聚焦行动者，点击切换到全景' : '镜头：全景，点击聚焦行动者';
      }
      if (el.cam.dataset.shortcut) tip += '（' + el.cam.dataset.shortcut + '）';
      if (el.cam.dataset.tip !== tip) el.cam.dataset.tip = tip;
      if (el.cam.getAttribute('aria-label') !== tip) el.cam.setAttribute('aria-label', tip);
    }

    function toggleCameraMode() {
      if (state.disposed || state.curtain) return;
      if (!canAimNow()) { deny(lockReason()); return; }
      const next = cameraModeNow() === 'focus' ? 'full' : 'focus';
      state.camManual = next;
      updateCameraToggle();
      updateActorStamina(state.b, false);
      sfx('tap');
    }

    function unitVisualHeight(u) {
      const base = u && u.boss ? 62 : 44;
      try {
        if (W.Sprites && typeof W.Sprites.visualHeight === 'function') {
          const v = Number(W.Sprites.visualHeight(u));
          if (Number.isFinite(v) && v > base) return v;
        }
      } catch (err) { /* ignore */ }
      return base;
    }

    return {
      updateCameraToggle, worldWidthOfBattle, fieldBattleNow, updateCamera,
      updateActorStamina, fullViewForWorld, unitVisualHeight, toggleCameraMode
    };
  };
})();
