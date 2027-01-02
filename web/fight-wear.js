(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.FightParts ||= {};

  W.FightParts.wear = function createWear({ battleView, controls, options }) {
    const { isLowHp, num } = battleView;
    const { saveNow } = controls;
    const { prof } = options;

    const WEAR_MODES = ['normal', 'd75', 'damage', 'd25', 'ko'];
    const WEAR_LEVELS = { normal: 0, d75: 1, damage: 2, d25: 3, ko: 4, pixel: 0 };
    const WEAR_LABELS = {
      normal: '完好',
      d75: '轻损',
      damage: '战损',
      d25: '重伤',
      ko: '倒下',
      pixel: '像素'
    };

    function hasWearApi() {
      const wear = W.Wear;
      if (!wear || (typeof wear !== 'object' && typeof wear !== 'function')) return false;
      return typeof wear.mode === 'function' || typeof wear.record === 'function' ||
        typeof wear.label === 'function' || Array.isArray(wear.modes);
    }

    function validWearMode(mode) {
      return typeof mode === 'string' && WEAR_MODES.indexOf(mode) !== -1;
    }

    function fallbackWearLevel(mode) {
      const key = mode === null || mode === undefined ? '' : String(mode);
      return Object.prototype.hasOwnProperty.call(WEAR_LEVELS, key) ? WEAR_LEVELS[key] : 0;
    }

    function fallbackWearMode(hp, maxHp) {
      const h = num(hp, 0);
      const m = num(maxHp, 0);
      if (!(h > 0)) return 'ko';
      if (!(m > 0)) return 'normal';
      if (h * 100 > m * 75) return 'normal';
      if (h * 100 > m * 50) return 'd75';
      if (h * 100 > m * 25) return 'damage';
      return 'd25';
    }

    // W.Wear 缺失时沿用旧的常态/战损两档，避免旧宿主不认识新图键。
    function wearModeOf(u) {
      if (!u) return 'normal';
      const wear = W.Wear;
      if (wear && typeof wear.mode === 'function') {
        try {
          const mode = wear.mode(num(u.hp, 0), num(u.maxHp, 0));
          if (validWearMode(mode)) return mode;
        } catch (err) { /* 回退内置血量档 */ }
        return fallbackWearMode(u.hp, u.maxHp);
      }
      if (hasWearApi()) return fallbackWearMode(u.hp, u.maxHp);
      return isLowHp(u) ? 'damage' : 'normal';
    }

    function wearLabelOf(mode) {
      const wear = W.Wear;
      if (wear && typeof wear.label === 'function') {
        try {
          const text = wear.label(mode);
          if (text !== null && text !== undefined && String(text).trim()) return String(text);
        } catch (err) { /* 回退内置中文标签 */ }
      }
      const key = mode === null || mode === undefined ? '' : String(mode);
      return Object.prototype.hasOwnProperty.call(WEAR_LABELS, key) ? WEAR_LABELS[key] : WEAR_LABELS.normal;
    }

    function wearViewOf(u) {
      const mode = wearModeOf(u);
      return {
        mode: mode,
        label: wearLabelOf(mode),
        show: hasWearApi() || mode !== 'normal'
      };
    }

    // 以下为缺失 W.Wear.record 时的本地兜底；仅提升历史档位，75% 不写入旧 unlocked 名单。
    function fallbackCleanWear(profile) {
      if (!profile || typeof profile !== 'object') return [];
      const merged = Object.create(null);
      const order = [];
      function add(rawName, rawLevel, legacy) {
        const nm = rawName === null || rawName === undefined ? '' : String(rawName).trim();
        if (!nm) return;
        let lv = Math.floor(Number(rawLevel));
        if (!isFinite(lv) || lv < 1) lv = legacy ? 2 : 0;
        if (lv < 1) return;
        if (lv > 4) lv = 4;
        if (!Object.prototype.hasOwnProperty.call(merged, nm)) {
          merged[nm] = lv;
          order.push(nm);
        } else if (lv > merged[nm]) {
          merged[nm] = lv;
        }
      }
      if (Array.isArray(profile.wear)) {
        for (let i = 0; i < profile.wear.length; i++) {
          const it = profile.wear[i];
          if (!it || typeof it !== 'object') continue;
          add(it.name, it.level, false);
        }
      }
      if (Array.isArray(profile.unlocked)) {
        for (let i = 0; i < profile.unlocked.length; i++) {
          const raw = profile.unlocked[i];
          if (typeof raw !== 'string') continue;
          add(raw, 2, true);
        }
      }
      const out = [];
      for (let i = 0; i < order.length; i++) out.push({ name: order[i], level: merged[order[i]] });
      profile.wear = out;
      return out;
    }

    function fallbackWearLevelOf(profile, name) {
      if (!profile || typeof profile !== 'object') return 0;
      const nm = name === null || name === undefined ? '' : String(name).trim();
      if (!nm) return 0;
      let best = 0;
      if (Array.isArray(profile.wear)) {
        for (let i = 0; i < profile.wear.length; i++) {
          const it = profile.wear[i];
          if (!it || typeof it !== 'object') continue;
          if (String(it.name === null || it.name === undefined ? '' : it.name).trim() !== nm) continue;
          const lv = Math.floor(Number(it.level));
          if (isFinite(lv) && lv > best) best = lv > 4 ? 4 : lv;
        }
      }
      if (Array.isArray(profile.unlocked) && best < 2) {
        for (let i = 0; i < profile.unlocked.length; i++) {
          const oldName = profile.unlocked[i];
          if (typeof oldName === 'string' && oldName.trim() === nm) {
            best = 2;
            break;
          }
        }
      }
      return best < 0 ? 0 : best;
    }

    function fallbackRecord(profile, name, mode) {
      if (!profile || typeof profile !== 'object') return false;
      const nm = name === null || name === undefined ? '' : String(name).trim();
      if (!nm) return false;
      const target = fallbackWearLevel(mode);
      if (target <= 0) return false;
      const current = fallbackWearLevelOf(profile, nm);
      if (target <= current) return false;
      const list = fallbackCleanWear(profile);
      let hit = null;
      for (let i = 0; i < list.length; i++) {
        if (list[i].name === nm) { hit = list[i]; break; }
      }
      if (hit) hit.level = Math.max(hit.level, target);
      else list.push({ name: nm, level: target });
      profile.wear = list;
      if (target >= 2) {
        if (!Array.isArray(profile.unlocked)) profile.unlocked = [];
        if (profile.unlocked.indexOf(nm) === -1) profile.unlocked.push(nm);
      }
      return true;
    }

    function recordWear(name, mode) {
      const wear = W.Wear;
      if (wear && typeof wear.record === 'function') {
        try { return !!wear.record(prof, name, mode); } catch (err) { /* 回退本地记录 */ }
      }
      return fallbackRecord(prof, name, mode);
    }

    function scanUnlocks(bb) {
      if (!bb || !Array.isArray(bb.units)) return;
      let changed = false;
      if (!hasWearApi()) {
        for (let i = 0; i < bb.units.length; i++) {
          const u = bb.units[i];
          if (!u || !u.name) continue;
          if (isLowHp(u)) {
            const nm = String(u.name);
            if (prof.unlocked.indexOf(nm) === -1) {
              prof.unlocked.push(nm);
              changed = true;
            }
          }
        }
        if (changed) saveNow();
        return;
      }
      for (let i = 0; i < bb.units.length; i++) {
        const u = bb.units[i];
        if (!u) continue;
        const nm = u.name === null || u.name === undefined ? '' : String(u.name);
        if (!nm || !nm.trim()) continue;
        const mode = wearModeOf(u);
        if (mode === 'normal') continue;
        if (recordWear(nm, mode)) changed = true;
      }
      if (changed) saveNow();
    }

    return { scanUnlocks, wearViewOf };
  };
})();
