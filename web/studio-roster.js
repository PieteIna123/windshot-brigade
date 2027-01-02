(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.StudioParts ||= {};

  W.StudioParts.roster = function createRoster(desk, options) {
    const { a, state } = desk;
    const {
      ALL_MODES, GROUP_LABEL, WEAR_FILL_MODES, clampFoeLook, clampLook, isWearMode,
      nameKey
    } = options;

    function castChars() {
      const D = W.D || {};
      const list = Array.isArray(D.cast) ? D.cast.slice(0, 12) : [];
      const out = [];
      list.forEach(function (c, i) {
        const name = c && c.name !== undefined && c.name !== null ? String(c.name) : '';
        if (!name) return;
        const look = Number(c.look);
        out.push({
          kind: 'cast',
          group: i < 6 ? 'team' : 'enemy',
          name: name,
          look: Number.isFinite(look) ? look : i
        });
      });
      return out;
    }

    function customChars() {
      const list = a.profile && Array.isArray(a.profile.custom) ? a.profile.custom : [];
      const seen = Object.create(null);
      const out = [];
      list.forEach(function (c, i) {
        if (!c || typeof c.name !== 'string') return;
        if (c.foe === true) return;
        const name = c.name.trim();
        if (!name) return;
        const key = nameKey(name);
        if (seen[key]) return;
        seen[key] = true;
        out.push({
          kind: 'custom',
          group: 'custom',
          name: name,
          look: clampLook(c.look),
          normal: typeof c.normal === 'string' ? c.normal : '',
          damage: typeof c.damage === 'string' ? c.damage : '',
          cutin: typeof c.cutin === 'string' ? c.cutin : '',
          pixel: typeof c.pixel === 'string' ? c.pixel : '',
          d75: typeof c.d75 === 'string' ? c.d75 : '',
          d25: typeof c.d25 === 'string' ? c.d25 : '',
          ko: typeof c.ko === 'string' ? c.ko : '',
          rawIndex: i
        });
      });
      return out;
    }

    function foeChars() {
      const list = a.profile && Array.isArray(a.profile.custom) ? a.profile.custom : [];
      const seen = Object.create(null);
      const out = [];
      list.forEach(function (c, i) {
        if (!c || c.foe !== true || typeof c.name !== 'string') return;
        const name = c.name.trim();
        if (!name) return;
        const key = nameKey(name);
        if (seen[key]) return;
        seen[key] = true;
        out.push({
          kind: 'foe',
          group: 'enemy',
          name: name,
          look: clampFoeLook(c.look),
          normal: typeof c.normal === 'string' ? c.normal : '',
          damage: typeof c.damage === 'string' ? c.damage : '',
          cutin: typeof c.cutin === 'string' ? c.cutin : '',
          pixel: typeof c.pixel === 'string' ? c.pixel : '',
          d75: typeof c.d75 === 'string' ? c.d75 : '',
          d25: typeof c.d25 === 'string' ? c.d25 : '',
          ko: typeof c.ko === 'string' ? c.ko : '',
          brief: typeof c.brief === 'string' ? c.brief : '',
          boss: c.boss === true,
          rawIndex: i
        });
      });
      return out;
    }

    function allChars() {
      return castChars().concat(customChars()).concat(foeChars());
    }

    function listByGroup(group) {
      if (group === 'custom') return customChars();
      const cast = castChars().filter(function (c) { return c.group === group; });
      if (group === 'enemy') return cast.concat(foeChars());
      return cast;
    }

    function charKindLabel(ch) {
      if (!ch) return '画册角色';
      if (ch.kind === 'foe') return ch.boss ? '自建敌人 · 首领' : '自建敌人';
      return GROUP_LABEL[ch.group] || '画册角色';
    }

    function teamKeys() {
      const set = Object.create(null);
      const team = a.r && Array.isArray(a.r.team) ? a.r.team : [];
      team.forEach(function (p) {
        if (!p || typeof p.name !== 'string') return;
        const key = nameKey(p.name);
        if (key) set[key] = true;
      });
      return set;
    }

    function isInTeam(name) {
      return !!teamKeys()[nameKey(name)];
    }

    function isLockedMode(name, mode) {
      if (!isWearMode(mode)) return false;
      const wear = W.Wear;
      if (!wear || typeof wear.unlocked !== 'function') return false;
      try { return !wear.unlocked(a.profile, name, mode); } catch (e) { return false; }
    }

    function wearOpenedCount(name) {
      let n = 0;
      WEAR_FILL_MODES.forEach(function (m) {
        if (!isLockedMode(name, m)) n += 1;
      });
      return n;
    }

    function wearSummary(name) {
      const n = wearOpenedCount(name);
      if (n >= 4) return '四档战损已全解锁';
      if (n > 0) return '战损已解锁 ' + (n + 1) + '/5 档';
      return '战损未解锁';
    }

    function findChar(name) {
      const list = allChars();
      for (let i = 0; i < list.length; i += 1) {
        if (list[i].name === name) return list[i];
      }
      return null;
    }

    function ensureSelection() {
      const list = allChars();
      if (!list.length) return null;
      let ch = null;
      for (let i = 0; i < list.length; i += 1) {
        if (list[i].name === state.sel) { ch = list[i]; break; }
      }
      if (!ch) {
        ch = list[0];
        state.sel = ch.name;
        state.mode = 'normal';
        state.genMode = 'normal';
      }
      return ch;
    }

    function editList() {
      return a.profile && Array.isArray(a.profile.edits) ? a.profile.edits : [];
    }

    function findEdit(name) {
      const key = nameKey(name);
      const list = editList();
      for (let i = 0; i < list.length; i += 1) {
        const entry = list[i];
        if (entry && typeof entry.name === 'string' && nameKey(entry.name) === key) return entry;
      }
      return null;
    }

    function editHasMode(name, mode) {
      const entry = findEdit(name);
      return !!(entry && typeof entry[mode] === 'string' && entry[mode]);
    }

    function editEntryWithModes(name, entry) {
      return {
        name: name,
        normal: entry && typeof entry.normal === 'string' ? entry.normal : '',
        damage: entry && typeof entry.damage === 'string' ? entry.damage : '',
        cutin: entry && typeof entry.cutin === 'string' ? entry.cutin : '',
        pixel: entry && typeof entry.pixel === 'string' ? entry.pixel : '',
        d75: entry && typeof entry.d75 === 'string' ? entry.d75 : '',
        d25: entry && typeof entry.d25 === 'string' ? entry.d25 : '',
        ko: entry && typeof entry.ko === 'string' ? entry.ko : ''
      };
    }

    function editEntryHasAny(entry) {
      if (!entry) return false;
      for (let i = 0; i < ALL_MODES.length; i += 1) {
        const m = ALL_MODES[i];
        if (typeof entry[m] === 'string' && entry[m]) return true;
      }
      return false;
    }

    function buildEditsWithMode(currentList, targetName, mode, url) {
      const next = [];
      let found = false;
      (Array.isArray(currentList) ? currentList : []).forEach(function (entry) {
        if (entry && typeof entry.name === 'string' && nameKey(entry.name) === nameKey(targetName)) {
          if (found) return;
          found = true;
          const copy = editEntryWithModes(targetName, entry);
          copy[mode] = url;
          next.push(copy);
        } else if (entry) {
          next.push(entry);
        }
      });
      if (!found) {
        const fresh = editEntryWithModes(targetName, null);
        fresh[mode] = url;
        next.push(fresh);
      }
      return next;
    }

    function hasModeImage(ch, mode) {
      if (!ch) return false;
      if (editHasMode(ch.name, mode)) return true;
      return (ch.kind === 'custom' || ch.kind === 'foe') && typeof ch[mode] === 'string' && ch[mode].trim() !== '';
    }

    function missingWearModes(ch) {
      if (!ch) return [];
      return WEAR_FILL_MODES.filter(function (m) { return !hasModeImage(ch, m); });
    }

    function allMissingJobs() {
      const jobs = [];
      const list = allChars();
      for (let i = 0; i < list.length; i += 1) {
        const ch = list[i];
        if (!ch) continue;
        for (let j = 0; j < ALL_MODES.length; j += 1) {
          const mode = ALL_MODES[j];
          if (!hasModeImage(ch, mode)) jobs.push({ name: ch.name, mode: mode });
        }
      }
      return jobs;
    }

    return {
      ensureSelection, findChar, isLockedMode, allChars, castChars, charKindLabel,
      customChars, editHasMode, foeChars, isInTeam, listByGroup, missingWearModes,
      wearOpenedCount, wearSummary, buildEditsWithMode, editEntryHasAny,
      editEntryWithModes, allMissingJobs, hasModeImage, teamKeys
    };
  };
})();
