(function () {
  'use strict';
  const W = globalThis.WG ||= {};

  const HP_TARGET = [300, 810, 1270, 1960, 2835, 3250];
  const ATK_TARGET = [40, 56, 65, 83, 99, 103];
  const SPEED_BONUS = [0, 3, 8, 14, 20, 25];
  const RULES = ['high', 'low', 'weak', 'strong', 'near', 'ratio', 'summit', 'valley'];
  const OFFER_TYPES = ['skill', 'trait', 'item', 'relic', 'life', 'gems'];
  const OFFER_WEIGHTS = { skill: 32, trait: 22, item: 20, relic: 12, life: 6, gems: 8 };
  const PLACES = [
    '赤松驿', '旧磨坊', '盐雾湾', '石桥集', '苔痕谷', '碎镜湖',
    '铁砧坡', '暮鸦岭', '云上栈道', '雨林渡', '钟楼残影', '灰烬港',
    '琥珀矿道', '长夜哨站', '雾隐栈桥', '风蚀谷'
  ];
  const ENEMY_FALLBACK = [
    { name: '绯兔', look: 6 }, { name: '莺翎', look: 7 },
    { name: '泡芙', look: 8 }, { name: '赤棘', look: 9 },
    { name: '月绒', look: 10 }, { name: '曦羽', look: 11 }
  ];
  const NAME_MARKS = [
    '·甲', '·乙', '·丙', '·丁', '·戊', '·己', '·庚', '·辛',
    '·青', '·赤', '·霜', '·焰', '·潮', '·雷', '·影', '·星',
    '·铁', '·雾', '·疾', '·重', '·先锋', '·后卫', '·左翼', '·右翼'
  ];
  const BOSS_EPITHETS = ['焚风', '星陨', '潮汐', '霜原', '雷狱', '夜穹', '熔心', '镜海'];
  const RELIC_LIFE_COST = { fury: 100, oath: 80, spring: 60 };
  const RELIC_AUTO_BLOCK = { fury: true, oath: true, spring: true, crown: true };

  function hasOwn(obj, key) {
    return !!obj && Object.prototype.hasOwnProperty.call(obj, key);
  }

  function clampInt(v, lo, hi) {
    const n = Math.round(Number(v));
    if (!isFinite(n)) return lo;
    return Math.max(lo, Math.min(hi, n));
  }

  function rand(r) {
    const D = W.D;
    if (D && typeof D.rand === 'function') return D.rand(r);
    r.rng = (Math.imul((r.rng | 0) ^ 0x9e3779b9, 1664525) + 1013904223) >>> 0;
    return r.rng / 4294967296;
  }

  function pick(r, arr) {
    if (!Array.isArray(arr) || !arr.length) return null;
    const D = W.D;
    if (D && typeof D.pick === 'function') return D.pick(r, arr);
    const i = Math.floor(rand(r) * arr.length);
    return arr[Math.max(0, Math.min(arr.length - 1, i))];
  }

  function keysOf(obj) {
    return obj && typeof obj === 'object' ? Object.keys(obj) : [];
  }

  function nameOf(group, key) {
    const D = W.D || {};
    const obj = D[group];
    return obj && obj[key] && obj[key].name ? String(obj[key].name) : String(key);
  }

  function shuffle(r, input) {
    const arr = input.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand(r) * (i + 1));
      const k = Math.max(0, Math.min(i, j));
      const t = arr[i];
      arr[i] = arr[k];
      arr[k] = t;
    }
    return arr;
  }

  function toSeedInt(seed) {
    if (typeof seed === 'number' && isFinite(seed)) {
      return Math.floor(Math.abs(seed));
    }
    const text = String(seed === undefined || seed === null ? 1 : seed);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < text.length; i++) {
      h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function allNodes(r) {
    const out = [];
    if (!r || !Array.isArray(r.route)) return out;
    for (let i = 0; i < r.route.length; i++) {
      const layer = r.route[i];
      if (!Array.isArray(layer)) continue;
      for (let j = 0; j < layer.length; j++) {
        const nd = layer[j];
        if (nd && typeof nd.id === 'string') out.push(nd);
      }
    }
    return out;
  }

  function findNode(r, id) {
    if (!r || id === undefined || id === null) return null;
    const layers = r.route;
    if (!Array.isArray(layers)) return null;
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      if (!Array.isArray(layer)) continue;
      for (let j = 0; j < layer.length; j++) {
        const nd = layer[j];
        if (nd && nd.id === id) return nd;
      }
    }
    return null;
  }

  function resolveCurrentNode(r) {
    if (!r || !r.node) return null;
    const id = typeof r.node === 'string' ? r.node : r.node.id;
    const nd = findNode(r, id);
    if (nd) r.node = nd;
    return nd;
  }

  function getNextNodes(r, nd) {
    const out = [];
    if (!nd || !Array.isArray(nd.next)) return out;
    const seen = {};
    for (let i = 0; i < nd.next.length; i++) {
      const id = nd.next[i];
      if (seen[id]) continue;
      const node = findNode(r, id);
      if (node) {
        seen[id] = true;
        out.push(node);
      }
    }
    return out;
  }

  function baseHpFor(stage) {
    if (stage >= 1 && stage <= 6) return HP_TARGET[stage - 1];
    const extra = stage - 6;
    return Math.round(HP_TARGET[5] * Math.pow(1.22, extra / 3));
  }

  function baseAtkFor(stage) {
    if (stage >= 1 && stage <= 6) return ATK_TARGET[stage - 1];
    const extra = stage - 6;
    return Math.round(ATK_TARGET[5] * Math.pow(1.10, extra / 3));
  }

  function profileFoes() {
    const app = W.App || null;
    const prof = app && app.profile && typeof app.profile === 'object' ? app.profile : null;
    const list = prof && Array.isArray(prof.custom) ? prof.custom : [];
    const out = [];
    const seen = Object.create(null);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c || c.foe !== true) continue;
      const name = typeof c.name === 'string' ? c.name.trim() : '';
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen[key]) continue;
      seen[key] = true;
      const rawLook = typeof c.look === 'number' ? c.look : 6;
      const look = rawLook >= 6 && rawLook <= 11 ? rawLook : (6 + (out.length % 6));
      out.push({ name: name, look: look, boss: c.boss === true, foe: true });
    }
    return out;
  }

  function castPool() {
    const D = W.D || {};
    const src = Array.isArray(D.cast) && D.cast.length >= 12 ? D.cast : null;
    const out = [];
    for (let i = 0; i < 6; i++) {
      const fb = ENEMY_FALLBACK[i];
      const c = src ? src[6 + i] : null;
      const lookRaw = c && typeof c.look === 'number' ? c.look : fb.look;
      const look = lookRaw >= 6 && lookRaw <= 11 ? lookRaw : fb.look;
      out.push({ name: c && c.name ? String(c.name) : fb.name, look: look, boss: i === 5, foe: false });
    }
    const foes = profileFoes();
    for (let i = 0; i < foes.length; i++) out.push(foes[i]);
    return out;
  }

  function currentTeamNames(r) {
    const used = [];
    const team = Array.isArray(r.team) ? r.team : [];
    for (let i = 0; i < team.length; i++) {
      const p = team[i];
      if (p && typeof p.name === 'string' && used.indexOf(p.name) < 0) {
        used.push(p.name);
      }
    }
    return used;
  }

  function uniqueName(used, base) {
    if (!Array.isArray(used)) used = [];
    let name = String(base || '无名');
    if (used.indexOf(name) < 0) {
      used.push(name);
      return name;
    }
    for (let i = 0; i < NAME_MARKS.length; i++) {
      const candidate = name + NAME_MARKS[i];
      if (used.indexOf(candidate) < 0) {
        used.push(candidate);
        return candidate;
      }
    }
    let k = 2;
    while (used.indexOf(name + '·' + k) >= 0) k++;
    const fallback = name + '·' + k;
    used.push(fallback);
    return fallback;
  }

  function teamSpeeds(r) {
    const out = [];
    const D = W.D;
    if (!D || typeof D.stats !== 'function') throw new Error('队伍属性初始化失败');
    const team = Array.isArray(r.team) ? r.team : [];
    if (!team.length) throw new Error('队伍为空');
    for (let i = 0; i < team.length; i++) {
      const p = team[i];
      if (!p) throw new Error('队伍成员无效');
      const st = D.stats(r, p);
      if (!st || typeof st.speed !== 'number' || !isFinite(st.speed)) {
        throw new Error('队伍属性初始化失败');
      }
      out.push(st.speed);
    }
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  function firstEnemySpeeds(r, count) {
    const sp = teamSpeeds(r);
    const a = sp[0];
    const b = sp[Math.floor(sp.length / 2)];
    const c = sp[sp.length - 1];
    function norm(v) {
      const x = Math.round(v * 10) / 10;
      return Math.max(85, Math.min(110, x));
    }
    let low = norm((a + b) / 2);
    let high = norm((b + c) / 2);
    if (high <= low) {
      high = norm(b + 3);
      low = norm(b - 3);
      if (high <= low) {
        low = norm(low - 2);
        high = norm(high + 2);
      }
    }
    if (high === low) {
      if (high < 110) high = norm(high + 1);
      else low = norm(low - 1);
    }
    const out = [high, low];
    while (out.length < count) out.push(norm(b));
    return out.slice(0, count);
  }

  function normalEnemySpeeds(r, count) {
    const used = [];
    const out = [];
    let guard = 0;
    while (out.length < count && guard < 120) {
      guard++;
      let s = 85 + Math.floor(rand(r) * 26);
      s = clampInt(s, 85, 110);
      if (used.indexOf(s) < 0) {
        used.push(s);
        out.push(s);
      }
    }
    while (out.length < count) {
      let s = 85 + out.length;
      while (used.indexOf(s) >= 0 && s < 110) s++;
      used.push(s);
      out.push(Math.min(110, s));
    }
    return out;
  }

  function makeRuleDeck(r) {
    return shuffle(r, RULES.slice());
  }

  function drawRules(r, deck, count) {
    const out = [];
    let guard = 0;
    while (out.length < count && guard < 80) {
      guard++;
      if (!Array.isArray(deck) || !deck.length) {
        const add = shuffle(r, RULES.slice());
        if (!Array.isArray(deck)) deck = [];
        for (let i = 0; i < add.length; i++) deck.push(add[i]);
      }
      const rule = deck.shift();
      if (RULES.indexOf(rule) >= 0 && out.indexOf(rule) < 0) out.push(rule);
    }
    while (out.length < count) {
      for (let i = 0; i < RULES.length; i++) {
        if (out.indexOf(RULES[i]) < 0) {
          out.push(RULES[i]);
          break;
        }
      }
      if (out.length >= RULES.length) break;
    }
    return out.slice(0, count);
  }

  function splitHp(total, weights) {
    if (!weights.length) return [total];
    if (weights.length === 1) return [total];
    let sum = 0;
    for (let i = 0; i < weights.length; i++) sum += weights[i];
    const out = [];
    let used = 0;
    for (let i = 0; i < weights.length - 1; i++) {
      const v = Math.max(1, Math.round(total * weights[i] / sum));
      out.push(v);
      used += v;
    }
    let last = total - used;
    if (last < 1) {
      const diff = 1 - last;
      const idx = out.length - 1;
      const take = Math.min(diff, Math.max(0, out[idx] - 1));
      out[idx] -= take;
      last += take;
      if (last < 1) {
        let need = 1 - last;
        for (let j = 0; j < out.length && need > 0; j++) {
          const t = Math.min(need, Math.max(0, out[j] - 1));
          out[j] -= t;
          need -= t;
          last += t;
        }
      }
    }
    out.push(last);
    return out;
  }

  function hpWeights(count, isBoss) {
    if (count <= 1) return [1];
    if (count === 2) return isBoss ? [0.74, 0.26] : [0.58, 0.42];
    return isBoss ? [0.62, 0.20, 0.18] : [0.42, 0.34, 0.24];
  }

  function eliteBonusRoll(r) {
    const x = rand(r);
    if (x < 0.34) return 'skill';
    if (x < 0.58) return 'slot';
    if (x < 0.82) return 'relic';
    return 'life';
  }

  function bonusLabel(bonus) {
    if (bonus === 'skill') return '技能';
    if (bonus === 'slot') return '特质槽';
    if (bonus === 'relic') return '遗物';
    if (bonus === 'life') return '总生命最多+90';
    return '';
  }

  function buildNode(r, opts) {
    const stage = opts.stage;
    const layerIndex = opts.layerIndex;
    const idx = opts.index;
    const kind = opts.kind;

    const style = clampInt(Math.floor(rand(r) * 3), 0, 2);
    const nodeSeed = Math.floor(rand(r) * 900000000) + 100000000;
    const wind = clampInt(Math.floor(rand(r) * 11) - 5, -5, 5);

    let count;
    if (opts.isFirst) {
      count = 2;
    } else if (kind === 'boss') {
      if (opts.isEndless) count = 2 + (rand(r) < 0.5 ? 1 : 0);
      else count = rand(r) < 0.42 ? 1 : 2;
    } else if (opts.isEndless) {
      count = 2 + (rand(r) < 0.62 ? 1 : 0);
    } else if (kind === 'elite') {
      count = 2 + (rand(r) < 0.5 ? 1 : 0);
    } else {
      const x = rand(r);
      count = x < 0.2 ? 1 : (x < 0.66 ? 2 : 3);
    }
    count = Math.max(1, Math.min(3, Math.floor(count)));

    let bonus = '';
    if (kind === 'elite') bonus = eliteBonusRoll(r);

    let rules;
    if (opts.isFirst) {
      rules = ['high', 'low'];
      if (count > 2) rules = rules.concat(drawRules(r, opts.deck, count - 2));
    } else if (kind === 'boss') {
      rules = ['ratio'].concat(drawRules(r, opts.deck, count - 1));
    } else {
      rules = drawRules(r, opts.deck, count);
    }
    while (rules.length < count) rules.push('high');

    const speeds = opts.isFirst ? firstEnemySpeeds(r, count) : normalEnemySpeeds(r, count);

    const pool = castPool();
    const customBoss = pool.find(function (e) { return e && e.foe === true && e.boss === true; }) || null;
    const nonBossPool = pool.filter(function (e) { return e && !e.boss; });
    const order = shuffle(r, nonBossPool.map(function (_, i) { return i; }));
    const entries = [];
    let bossName = '';
    if (kind === 'boss') {
      if (customBoss) {
        bossName = customBoss.name;
        entries.push({ base: bossName, look: customBoss.look, boss: true });
      } else {
        bossName = opts.bossBase || defaultBossName();
        entries.push({ base: bossName, look: pool[5].look, boss: true });
      }
      for (let i = 0; i < count - 1; i++) {
        const e = nonBossPool[order[i % order.length]];
        entries.push({ base: e.name, look: e.look, boss: false });
      }
    } else {
      for (let i = 0; i < count; i++) {
        const e = nonBossPool[order[i % order.length]];
        entries.push({ base: e.name, look: e.look, boss: false });
      }
    }

    const baseHp = baseHpFor(stage);
    const baseAtk = baseAtkFor(stage);
    let hpTotal = baseHp;
    let atk = baseAtk;
    if (kind === 'elite') {
      hpTotal = Math.round(baseHp * 1.25);
      atk = Math.round(baseAtk * 1.30);
    }
    const hps = splitHp(hpTotal, hpWeights(count, kind === 'boss'));

    const enemies = [];
    const localUsed = currentTeamNames(r);
    for (let i = 0; i < count; i++) {
      const en = entries[i];
      enemies.push({
        name: uniqueName(localUsed, en.base),
        look: en.look,
        maxHp: hps[i],
        atk: atk,
        speed: speeds[i] + SPEED_BONUS[Math.min(stage, 6) - 1] + (en.boss ? 6 : kind === 'elite' ? 18 : 0),
        rule: rules[i],
        boss: !!en.boss
      });
    }

    let nodeName;
    if (opts.nameOverride) {
      nodeName = String(opts.nameOverride);
    } else if (kind === 'boss') {
      nodeName = enemies[0].name;
    } else {
      const place = PLACES[(layerIndex * 7 + idx * 3 + stage * 5 + (opts.cycle || 0) * 11) % PLACES.length];
      nodeName = kind === 'elite' ? '紧急作战·' + place : place;
    }

    const bonusText = kind === 'elite' && bonus
      ? '紧急奖励（胜利后发放）：' + bonusLabel(bonus)
      : '';

    return {
      id: 'n' + layerIndex + '_' + idx,
      name: nodeName,
      stage: stage,
      style: style,
      seed: nodeSeed,
      wind: wind,
      kind: kind,
      bonus: bonus,
      enemies: enemies,
      next: [],
      bonusText: bonusText,
      tries: 0,
      cleared: false,
      prepDone: false,
      bonusClaimed: false,
      entryApplied: false
    };
  }

  function buildBranchLayer(r, opts) {
    const count = Math.max(2, Math.min(3, opts.count));
    const eliteIdx = Math.floor(rand(r) * count);
    const layer = [];
    for (let i = 0; i < count; i++) {
      layer.push(buildNode(r, {
        layerIndex: opts.layerIndex,
        index: i,
        stage: opts.stage,
        kind: i === eliteIdx ? 'elite' : 'normal',
        isFirst: false,
        isEndless: !!opts.isEndless,
        cycle: opts.cycle || 0,
        deck: opts.deck
      }));
    }
    return layer;
  }

  function buildBossNode(r, opts) {
    return buildNode(r, {
      layerIndex: opts.layerIndex,
      index: 0,
      stage: opts.stage,
      kind: 'boss',
      isFirst: false,
      isEndless: !!opts.isEndless,
      cycle: opts.cycle || 0,
      bossBase: opts.bossBase || defaultBossName(),
      deck: opts.deck
    });
  }

  function linkLayers(curr, nextLayer) {
    if (!Array.isArray(curr) || !Array.isArray(nextLayer) || !curr.length) return;
    const m = nextLayer.length;
    if (!m) {
      for (let i = 0; i < curr.length; i++) curr[i].next = [];
      return;
    }
    if (curr.length === 1) {
      curr[0].next = nextLayer.map(function (nd) { return nd.id; });
      return;
    }
    if (m === 1) {
      for (let i = 0; i < curr.length; i++) curr[i].next = [nextLayer[0].id];
      return;
    }
    for (let i = 0; i < curr.length; i++) {
      const ids = [nextLayer[i % m].id];
      const second = nextLayer[(i + 1) % m].id;
      if (second !== ids[0]) ids.push(second);
      curr[i].next = ids;
    }
  }

  function markLifeNodes(r, layers) {
    const all = [];
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      if (!Array.isArray(layer)) continue;
      for (let j = 0; j < layer.length; j++) {
        const nd = layer[j];
        if (nd && nd.kind === 'normal' && nd.stage > 1 && !nd.bonus) all.push(nd);
      }
    }
    if (!all.length) return;
    let any = false;
    for (let i = 0; i < all.length; i++) {
      if (rand(r) < 0.30) {
        all[i].bonus = 'life';
        all[i].bonusText = '入场补给：总生命最多+90';
        any = true;
      }
    }
    if (!any) {
      const idx = Math.min(all.length - 1, Math.floor(rand(r) * all.length));
      all[idx].bonus = 'life';
      all[idx].bonusText = '入场补给：总生命最多+90';
    }
  }

  function buildInitialRoute(r) {
    const layers = [];
    const deck = makeRuleDeck(r);
    const first = buildNode(r, {
      layerIndex: 0,
      index: 0,
      stage: 1,
      kind: 'normal',
      isFirst: true,
      isEndless: false,
      cycle: 0,
      nameOverride: '风车镇',
      deck: deck
    });
    layers.push([first]);

    const counts = [3, 2, 3, 2];
    for (let k = 0; k < counts.length; k++) {
      const layerIndex = layers.length;
      const stage = k + 2;
      layers.push(buildBranchLayer(r, {
        layerIndex: layerIndex,
        stage: stage,
        count: counts[k],
        cycle: 0,
        isEndless: false,
        deck: deck
      }));
    }

    const bossLayerIndex = layers.length;
    const boss = buildBossNode(r, {
      layerIndex: bossLayerIndex,
      stage: 6,
      cycle: 0,
      isEndless: false,
      bossBase: defaultBossName(),
      deck: deck
    });
    layers.push([boss]);

    for (let i = 0; i < layers.length - 1; i++) linkLayers(layers[i], layers[i + 1]);
    markLifeNodes(r, layers);
    return layers;
  }

  function onFieldJobs(r) {
    const out = [];
    const D = W.D || {};
    const team = Array.isArray(r.team) ? r.team : [];
    for (let i = 0; i < team.length; i++) {
      const p = team[i];
      if (!p) continue;
      let job = null;
      if (D && typeof D.job === 'function') {
        try { job = D.job(p); } catch (e) { job = null; }
      }
      if (!job && p.card) job = p.card.job || null;
      if (job && out.indexOf(job) < 0) out.push(job);
    }
    return out;
  }

  function bagOnlyJobs(r, fieldJobs) {
    const out = [];
    const cards = Array.isArray(r.cards) ? r.cards : [];
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      if (!c) continue;
      const job = c.job || (c.card && c.card.job) || null;
      if (job && fieldJobs.indexOf(job) < 0 && out.indexOf(job) < 0) out.push(job);
    }
    return out;
  }

  function ownedSkill(r, key) {
    if (Array.isArray(r.skills) && r.skills.indexOf(key) >= 0) return true;
    const team = Array.isArray(r.team) ? r.team : [];
    for (let i = 0; i < team.length; i++) {
      const p = team[i];
      if (p && Array.isArray(p.skills) && p.skills.indexOf(key) >= 0) return true;
    }
    return false;
  }

  function skillPools(r, exclude) {
    const D = W.D || {};
    const allSkills = D.skills || {};
    const fieldJobs = onFieldJobs(r);
    const bagJobs = bagOnlyJobs(r, fieldJobs);
    const field = [];
    const bag = [];
    const keys = Object.keys(allSkills);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (ownedSkill(r, key)) continue;
      if (exclude && exclude[key]) continue;
      const sk = allSkills[key];
      if (!sk) continue;
      const job = sk.job || null;
      if (!job) continue;
      if (fieldJobs.indexOf(job) >= 0) field.push(key);
      else if (bagJobs.indexOf(job) >= 0) bag.push(key);
      else if (!fieldJobs.length && !bagJobs.length) bag.push(key);
    }
    return { field: field, bag: bag };
  }

  function pickSkillKey(r, exclude) {
    const pools = skillPools(r, exclude);
    if (pools.field.length && pools.bag.length) {
      return rand(r) < 0.78 ? pick(r, pools.field) : pick(r, pools.bag);
    }
    if (pools.field.length) return pick(r, pools.field);
    if (pools.bag.length) return pick(r, pools.bag);
    return null;
  }

  function canPayLifeRelic(r, key) {
    if (!hasOwn(RELIC_LIFE_COST, key)) return true;
    const life = Number(r && r.life);
    return isFinite(life) && life > RELIC_LIFE_COST[key];
  }

  function relicObtainable(r, key, autoOnly) {
    if (autoOnly && hasOwn(RELIC_AUTO_BLOCK, key)) return false;
    if (!canPayLifeRelic(r, key)) return false;
    if (key === 'crown') {
      const cap = Number(r && r.cap);
      if (!isFinite(cap) || cap <= 100) return false;
    }
    return true;
  }

  function lifeBelowCap(r) {
    const life = Number(r && r.life);
    const cap = Number(r && r.cap);
    if (!isFinite(life) || !isFinite(cap)) return true;
    return life < cap;
  }

  function availableRelicKeys(r, exclude, autoOnly) {
    const D = W.D || {};
    const relicDefs = D.relics || {};
    const owned = Array.isArray(r.relics) ? r.relics : [];
    const out = [];
    const keys = Object.keys(relicDefs);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (owned.indexOf(key) >= 0) continue;
      if (exclude && exclude[key]) continue;
      if (!relicObtainable(r, key, !!autoOnly)) continue;
      out.push(key);
    }
    return out;
  }

  function grantRelic(r, key) {
    const Cards = W.Cards;
    if (!Cards || typeof Cards.grant !== 'function') return '遗物接口不可用';
    let ret = '';
    try {
      ret = Cards.grant(r, key);
    } catch (e) {
      return '遗物发放失败';
    }
    if (typeof ret === 'string' && ret) return ret;
    if (!Array.isArray(r.relics) || r.relics.indexOf(key) < 0) return '遗物发放失败';
    return '';
  }

  function typeAvailable(r, type, usedKeys) {
    const D = W.D || {};
    if (type === 'skill') {
      const pools = skillPools(r, usedKeys);
      return pools.field.length + pools.bag.length > 0;
    }
    if (type === 'trait') return keysOf(D.traits).length > 0;
    if (type === 'item') return keysOf(D.items).length > 0;
    if (type === 'relic') return availableRelicKeys(r, usedKeys).length > 0;
    if (type === 'life') return lifeBelowCap(r);
    return type === 'gems';
  }

  function makeOffer(r, type, usedKeys) {
    const D = W.D || {};
    if (type === 'skill') {
      const key = pickSkillKey(r, usedKeys);
      if (!key) return null;
      return { type: 'skill', key: key };
    }
    if (type === 'trait') {
      const keys = keysOf(D.traits);
      if (!keys.length) return null;
      const key = pick(r, keys);
      const star = rand(r) < 0.18 ? 2 : 1;
      return { type: 'trait', key: key, star: star };
    }
    if (type === 'item') {
      const keys = keysOf(D.items);
      if (!keys.length) return null;
      const key = pick(r, keys);
      return { type: 'item', key: key, amount: 1 };
    }
    if (type === 'relic') {
      const keys = availableRelicKeys(r, usedKeys);
      if (!keys.length) return null;
      const key = pick(r, keys);
      return { type: 'relic', key: key };
    }
    if (type === 'life') return { type: 'life', key: 'life', amount: 90 };
    return { type: 'gems', key: 'gems', amount: 6 };
  }

  function rollOffers(r) {
    const offers = [];
    const usedKeys = {};
    const chosen = {};
    const blocked = {};
    let guard = 0;
    while (offers.length < 3 && guard < 18) {
      guard++;
      const candidates = [];
      for (let i = 0; i < OFFER_TYPES.length; i++) {
        const type = OFFER_TYPES[i];
        if (chosen[type] || blocked[type]) continue;
        if (typeAvailable(r, type, usedKeys)) candidates.push(type);
      }
      if (!candidates.length) break;
      let total = 0;
      for (let i = 0; i < candidates.length; i++) total += OFFER_WEIGHTS[candidates[i]] || 1;
      let roll = rand(r) * total;
      let selected = candidates[candidates.length - 1];
      for (let i = 0; i < candidates.length; i++) {
        roll -= OFFER_WEIGHTS[candidates[i]] || 1;
        if (roll < 0) {
          selected = candidates[i];
          break;
        }
      }
      const offer = makeOffer(r, selected, usedKeys);
      if (!offer) {
        blocked[selected] = true;
        continue;
      }
      chosen[selected] = true;
      offers.push(offer);
      if (offer.key) usedKeys[offer.key] = true;
    }
    let fillGuard = 0;
    while (offers.length < 3 && fillGuard < 6) {
      fillGuard++;
      let offer = null;
      if (!chosen.gems) offer = { type: 'gems', key: 'gems', amount: 6 };
      else if (!chosen.life && lifeBelowCap(r)) offer = { type: 'life', key: 'life', amount: 90 };
      else offer = { type: 'gems', key: 'gems', amount: 6 };
      chosen[offer.type] = true;
      offers.push(offer);
    }
    return offers.slice(0, 3);
  }

  function grantEliteBonus(r, nd) {
    const bonus = nd.bonus;
    if (!bonus) return '';
    nd.bonusClaimed = true;
    const gemsNow = typeof r.gems === 'number' && isFinite(r.gems) ? r.gems : 0;
    if (bonus === 'skill') {
      const key = pickSkillKey(r, null);
      if (key) {
        if (!Array.isArray(r.skills)) r.skills = [];
        r.skills.push(key);
        return '紧急奖励：技能「' + nameOf('skills', key) + '」';
      }
      r.gems = gemsNow + 6;
      return '紧急奖励：技能不可得，改为结晶+6';
    }
    if (bonus === 'slot') {
      if (!r.items || typeof r.items !== 'object') r.items = {};
      r.items.slot = (Number(r.items.slot) || 0) + 1;
      return '紧急奖励：特质槽×1';
    }
    if (bonus === 'relic') {
      const keys = availableRelicKeys(r, null, true);
      if (!keys.length) {
        r.gems = gemsNow + 8;
        return '紧急奖励：遗物已不可得，改为结晶+8';
      }
      const key = pick(r, keys);
      const err = grantRelic(r, key);
      if (!err) return '紧急奖励：遗物「' + nameOf('relics', key) + '」';
      r.gems = gemsNow + 8;
      return '紧急奖励：遗物不可得，改为结晶+8';
    }
    if (bonus === 'life') {
      const healed = restoreTotalLife(r, 90);
      return '紧急奖励：总生命 +' + healed + '（最多+90）';
    }
    return '';
  }

  function restoreTotalLife(r, amount) {
    const amt = Math.max(0, Math.round(Number(amount) || 0));
    if (!amt || !r) return 0;
    let life = Number(r.life);
    if (!isFinite(life) || life < 0) life = 0;
    life = Math.max(0, life);
    let cap = Number(r.cap);
    if (!isFinite(cap) || cap < 0) cap = life + amt;
    cap = Math.max(0, cap);
    if (cap < life) cap = life;
    const next = Math.min(cap, life + amt);
    r.life = life;
    if (next > life) {
      r.life = next;
      return next - life;
    }
    r.life = life;
    return 0;
  }

  function launchBattle(r, nd) {
    const Battle = W.Battle;
    if (!Battle || typeof Battle.start !== 'function') return '战斗模块不可用';
    let ret = '';
    try {
      ret = Battle.start(r, nd);
    } catch (e) {
      return '战斗初始化失败';
    }
    if (typeof ret === 'string' && ret) return ret;
    const b = r.battle;
    if (!b || typeof b !== 'object' || !Array.isArray(b.units)) return '战斗初始化失败';
    return '';
  }

  function lossPerUnit(r) {
    let p = Number(r.loss);
    if (!isFinite(p) || p < 0) p = 100;
    p = Math.round(p);
    if (Array.isArray(r.relics) && r.relics.indexOf('toll') >= 0 && p > 65) p = 65;
    return p;
  }

  function enterCamp(r, nd) {
    r.offers = [];
    if (!nd) return;
    const Cards = W.Cards;
    if (!nd.prepDone) {
      if (Cards && typeof Cards.newPrep === 'function') {
        try { Cards.newPrep(r); } catch (e) { /* 整备发放失败不阻断流程 */ }
      }
      nd.prepDone = true;
      if (!Array.isArray(r.shop)) r.shop = [];
    } else if (Cards && typeof Cards.ensureEconomy === 'function') {
      try { Cards.ensureEconomy(r); } catch (e) {}
    }
  }

  function calcScore(r) {
    let score = (Number(r.wins) || 0) * 100;
    score += (Number(r.gems) || 0) * 8;
    score += (Number(r.gold) || 0) * 2;
    score += Math.max(0, Number(r.life) || 0);
    score += (Array.isArray(r.relics) ? r.relics.length : 0) * 40;
    if (r.endless) score += 200;
    return score;
  }

  function defaultBossName() {
    const D = W.D;
    const list = D && Array.isArray(D.cast) ? D.cast : [];
    const c = list[11];
    return c && typeof c.name === 'string' && c.name.trim() ? c.name.trim() : '曦羽';
  }

  function endlessBossBase(base) {
    const gi = Math.max(0, Math.floor((base - 7) / 3));
    const ep = BOSS_EPITHETS[gi % BOSS_EPITHETS.length];
    const round = Math.floor(gi / BOSS_EPITHETS.length);
    return defaultBossName() + '·' + ep + (round > 0 ? '·' + (round + 1) : '');
  }

  function validateTeamStats(r) {
    const D = W.D;
    if (!D || typeof D.stats !== 'function') return '属性模块不可用';
    const team = Array.isArray(r.team) ? r.team : [];
    for (let i = 0; i < team.length; i++) {
      const p = team[i];
      let st = null;
      try {
        st = D.stats(r, p);
      } catch (e) {
        return '队伍属性初始化失败';
      }
      if (!st || typeof st !== 'object') return '队伍属性初始化失败';
      if (typeof st.speed !== 'number' || !isFinite(st.speed)) return '队伍属性初始化失败';
    }
    return '';
  }

  /**
   * W.Run.create(seed, roster, jobs, skillJob)
   * 创建单局：初始化队伍与首轮路线，初始处于 plan（开战前整备并开放商店）。
   */
  function create(seed, roster, jobs, skillJob) {
    const seedValue = seed === undefined || seed === null ? 1 : seed;
    const r = {
      seed: seedValue,
      rng: toSeedInt(seedValue),
      uid: 1,
      stage: 1,
      step: 'plan',
      team: [],
      cards: [],
      skills: [],
      traits: [],
      relics: [],
      items: {},
      gold: 0,
      gems: 3,
      life: 500,
      cap: 500,
      loss: 100,
      shop: [],
      offers: [],
      pending: null,
      route: [],
      node: null,
      history: [],
      wins: 0,
      tries: 0,
      won: false,
      battle: null,
      last: null,
      score: 0,
      endless: false,
      usedNames: [],
      notice: ''
    };

    const Cards = W.Cards;
    if (!Cards || typeof Cards.init !== 'function') return '队伍初始化不可用';
    let initRet = '';
    try {
      initRet = Cards.init(r, roster, jobs, skillJob);
    } catch (e) {
      return '队伍初始化失败';
    }
    if (typeof initRet === 'string' && initRet) return initRet;
    if (!Array.isArray(r.team) || r.team.length !== 3) return '队伍初始化失败';
    const seenNames = {};
    for (let i = 0; i < r.team.length; i++) {
      const p = r.team[i];
      if (!p || typeof p !== 'object' || typeof p.name !== 'string' || !p.name) {
        return '队伍初始化失败';
      }
      if (seenNames[p.name]) return '队伍成员姓名重复';
      seenNames[p.name] = true;
    }

    r.cards = Array.isArray(r.cards) ? r.cards : [];
    r.skills = Array.isArray(r.skills) ? r.skills : [];
    r.traits = Array.isArray(r.traits) ? r.traits : [];
    r.relics = Array.isArray(r.relics) ? r.relics : [];
    if (!r.items || typeof r.items !== 'object' || Array.isArray(r.items)) r.items = {};
    if (typeof r.uid !== 'number' || !isFinite(r.uid) || r.uid < 1) r.uid = 1;

    r.stage = 1;
    r.step = 'plan';
    r.gold = 0;
    r.gems = 3;
    r.life = 500;
    r.cap = 500;
    r.loss = 100;
    r.shop = [];
    r.offers = [];
    r.pending = null;
    r.node = null;
    r.history = [];
    r.wins = 0;
    r.tries = 0;
    r.won = false;
    r.battle = null;
    r.last = null;
    r.score = 0;
    r.endless = false;
    r.notice = '';

    r.usedNames = [];
    for (let i = 0; i < r.team.length; i++) {
      const p = r.team[i];
      if (p && typeof p.name === 'string' && r.usedNames.indexOf(p.name) < 0) r.usedNames.push(p.name);
    }

    const statsErr = validateTeamStats(r);
    if (statsErr) return statsErr;
    let route = null;
    try {
      route = buildInitialRoute(r);
    } catch (e) {
      return '路线初始化失败';
    }
    r.route = route;
    if (typeof Cards.startRun === 'function') {
      const startErr = Cards.startRun(r);
      if (typeof startErr === 'string' && startErr) return startErr;
    }
    return r;
  }

  /**
   * W.Run.choices(r)
   * 返回当前路线阶段可选节点数组；非 route 阶段返回空数组。
   */
  function choices(r) {
    if (!r || r.step !== 'route') return [];
    if (!r.route || !r.route.length) return [];
    if (!r.node) return Array.isArray(r.route[0]) ? r.route[0].slice() : [];
    const nd = resolveCurrentNode(r);
    if (!nd) return [];
    return getNextNodes(r, nd);
  }

  /**
   * W.Run.go(r, nodeId)
   * 从 route 选择可进入节点，立刻开战并进入 battle；首次进入普通生命节点时入场补给总生命最多+90。
   */
  function go(r, nodeId) {
    if (!r || typeof r !== 'object') return '缺少对局状态';
    if (r.step !== 'route') return '当前不在路线选择阶段';
    const id = typeof nodeId === 'string' ? nodeId : (nodeId && typeof nodeId === 'object' ? nodeId.id : null);
    if (!id) return '节点无效';
    const list = choices(r);
    let nd = null;
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        nd = list[i];
        break;
      }
    }
    if (!nd) return '该节点当前不可进入';
    if (nd.cleared) return '该节点已经通关';

    const prevNode = resolveCurrentNode(r) || r.node;
    const prevStage = r.stage;
    const prevTries = r.tries;
    const prevWon = r.won;
    const prevBattle = r.battle;
    const prevShop = r.shop;
    const prevOffers = r.offers;
    const prevNotice = r.notice;
    const prevLife = r.life;
    const oldNodeTries = typeof nd.tries === 'number' && isFinite(nd.tries) ? nd.tries : 0;
    const oldEntryApplied = !!nd.entryApplied;

    r.shop = [];
    r.offers = [];
    r.notice = '';
    r.node = nd;
    r.stage = nd.stage;
    r.won = false;
    nd.tries = oldNodeTries + 1;
    r.tries = nd.tries;
    r.battle = null;
    r.step = 'battle';

    if (nd.kind === 'normal' && nd.bonus === 'life' && !nd.entryApplied) {
      const healed = restoreTotalLife(r, 90);
      nd.entryApplied = true;
      r.notice = '入场补给：总生命 +' + healed + '（最多+90）';
    }

    const err = launchBattle(r, nd);
    if (err) {
      r.node = prevNode;
      r.stage = prevStage;
      r.tries = prevTries;
      r.won = prevWon;
      r.battle = prevBattle;
      r.shop = prevShop;
      r.offers = prevOffers;
      r.notice = prevNotice;
      r.life = prevLife;
      r.step = 'route';
      nd.tries = oldNodeTries;
      nd.entryApplied = oldEntryApplied;
      return err;
    }

    return '';
  }

  /**
   * W.Run.finish(r)
   * 战斗结束结算，只可结算一次。按阵亡人数×r.loss 扣总生命（全员阵亡默认300）；
   * 扣血后总生命归零立即判负进入 end，不发放任何奖励、不计胜场；
   * 胜：+4结晶、紧急奖励自动发放、生成三选一、进入 loot；
   * 败：进入 camp 可重试或跳过（首领不可跳）；总生命耗尽进入 end。
   */
  function finish(r) {
    if (!r || typeof r !== 'object') return '缺少对局状态';
    if (r.step !== 'battle') return '当前不在战斗阶段';
    const b = r.battle;
    if (!b || typeof b !== 'object') return '没有可结算的战斗';
    if (b.result !== 'win' && b.result !== 'loss') return '战斗尚未结束';
    const nd = resolveCurrentNode(r);
    if (!nd) return '找不到当前节点';

    let playerCount = 0;
    let lost = 0;
    if (Array.isArray(b.units)) {
      for (let i = 0; i < b.units.length; i++) {
        const u = b.units[i];
        if (!u || u.side !== 'p') continue;
        playerCount++;
        if (!(Number(u.hp) > 0)) lost++;
      }
    }
    let win = b.result === 'win';
    if (win && playerCount > 0 && lost === playerCount) win = false; // 敌我同归按失败
    if (nd.cleared) return '本节点奖励已结算';

    const turns = typeof b.turn === 'number' && isFinite(b.turn) ? Math.max(0, Math.floor(b.turn)) : 0;
    const perDeath = lossPerUnit(r);
    const beforeLife = typeof r.life === 'number' && isFinite(r.life) ? Math.max(0, r.life) : 0;
    const plannedCost = Math.max(0, lost * perDeath);
    let cost = Math.min(beforeLife, plannedCost);
    if (!isFinite(cost) || !(cost > 0)) cost = 0;
    const afterLife = beforeLife - cost > 0 ? beforeLife - cost : 0;
    const entryNotice = typeof r.notice === 'string' && r.notice.indexOf('入场补给') === 0 ? r.notice : '';

    r.node = nd;
    r.notice = '';
    r.life = afterLife;
    r.last = {
      win: !!win,
      lost: lost,
      cost: cost,
      turns: turns,
      bonus: '',
      stage: nd.stage,
      name: nd.name
    };
    if (entryNotice && nd.kind === 'normal' && nd.bonus === 'life' && nd.entryApplied) {
      r.notice = entryNotice;
    }

    // 扣损失后总生命归零：无论战场胜负立即判负结束，不结算任何胜利收益
    if (r.life <= 0) {
      r.life = 0;
      r.won = false;
      r.offers = [];
      r.step = 'end';
      r.score = calcScore(r);
      return '';
    }

    if (win) {
      nd.cleared = true;
      r.won = true;
      r.wins = (Number(r.wins) || 0) + 1;
      r.gems = (Number(r.gems) || 0) + 4;

      if (nd.kind === 'elite' && nd.bonus && !nd.bonusClaimed) {
        const text = grantEliteBonus(r, nd);
        r.last.bonus = text || '';
      }

      if (!Array.isArray(r.history)) r.history = [];
      r.history.push({
        node: nd.id,
        name: nd.name,
        stage: nd.stage,
        kind: nd.kind,
        turns: turns
      });

      r.offers = rollOffers(r);
      r.step = 'loot';
      if (r.life <= 0) {
        r.life = 0;
        r.offers = [];
        r.step = 'end';
      }
      r.score = calcScore(r);
      return '';
    }

    r.won = false;
    if (r.life <= 0) {
      r.life = 0;
      r.offers = [];
      r.step = 'end';
      r.score = calcScore(r);
      return '';
    }

    r.step = 'camp';
    enterCamp(r, nd);
    r.score = calcScore(r);
    return '';
  }

  /**
   * W.Run.claim(r, index)
   * 从战后三选一领取一项奖励；成功后进入 camp，首次整备发12金并生成一次商店。
   */
  function claim(r, index) {
    if (!r || typeof r !== 'object') return '缺少对局状态';
    if (r.step !== 'loot') return '当前没有可领取的奖励';
    const offers = Array.isArray(r.offers) ? r.offers : [];
    if (typeof index !== 'number' || !isFinite(index) || Math.floor(index) !== index || index < 0 || index >= offers.length) {
      return '奖励选项无效';
    }
    const offer = offers[index];
    if (!offer || typeof offer !== 'object') return '奖励选项无效';
    const nd = resolveCurrentNode(r);
    if (!nd) return '找不到当前节点';

    const D = W.D || {};
    const type = offer.type;
    if (OFFER_TYPES.indexOf(type) < 0) return '奖励类型无效';
    if (type === 'skill' && !hasOwn(D.skills, offer.key)) return '技能奖励无效';
    if (type === 'trait' && !hasOwn(D.traits, offer.key)) return '特质奖励无效';
    if (type === 'item' && !hasOwn(D.items, offer.key)) return '道具奖励无效';
    if (type === 'relic' && !hasOwn(D.relics, offer.key)) return '遗物奖励无效';

    r.gems = Number(r.gems) || 0;
    r.notice = '';

    if (type === 'skill') {
      if (ownedSkill(r, offer.key)) {
        r.gems += 4;
        r.notice = '技能已持有，改为结晶+4';
      } else {
        if (!Array.isArray(r.skills)) r.skills = [];
        r.skills.push(offer.key);
      }
    } else if (type === 'trait') {
      if (!Array.isArray(r.traits)) r.traits = [];
      const star = clampInt(offer.star === undefined ? 1 : offer.star, 1, 5);
      r.traits.push({ key: offer.key, star: star });
    } else if (type === 'item') {
      if (!r.items || typeof r.items !== 'object' || Array.isArray(r.items)) r.items = {};
      const amt = Math.max(1, Math.floor(Number(offer.amount) || 1));
      r.items[offer.key] = (Number(r.items[offer.key]) || 0) + amt;
    } else if (type === 'relic') {
      if (Array.isArray(r.relics) && r.relics.indexOf(offer.key) >= 0) {
        r.gems += 8;
        r.notice = '遗物已持有，改为结晶+8';
      } else {
        const err = grantRelic(r, offer.key);
        if (err) {
          r.gems += 8;
          r.notice = '遗物不可得，改为结晶+8';
        }
      }
    } else if (type === 'life') {
      const amt = Math.max(1, Math.round(Number(offer.amount) || 90));
      const healed = restoreTotalLife(r, amt);
      r.notice = '生命补给：总生命 +' + healed + '（最多+' + amt + '）';
    } else if (type === 'gems') {
      const amt = Math.max(1, Math.floor(Number(offer.amount) || 6));
      r.gems += amt;
    }

    r.offers = [];
    r.node = nd;
    r.step = 'camp';
    enterCamp(r, nd);
    r.score = calcScore(r);
    return '';
  }

  /**
   * W.Run.next(r)
   * 从 plan 进入 route；从 camp 前往下一层 route，或通关首领后进入 clear。
   * 普通/精英战胜或战败后均可前进；首领战败不能跳过。
   */
  function next(r) {
    if (!r || typeof r !== 'object') return '缺少对局状态';
    if (r.pending) return '请先完成技能三选一';
    if (r.step === 'plan') {
      const first = Array.isArray(r.route) && Array.isArray(r.route[0]) ? r.route[0] : [];
      r.stage = first.length ? first[0].stage : 1;
      r.gold = 0;
      r.offers = [];
      r.step = 'route';
      return '';
    }
    if (r.step !== 'camp') return '当前不能离开整备';
    const nd = resolveCurrentNode(r);
    if (!nd) return '找不到当前节点';

    if (nd.kind === 'boss') {
      if (!nd.cleared) return '首领战不能跳过';
      r.node = nd;
      r.offers = [];
      r.won = true;
      r.gold = 0;
      r.step = 'clear';
      r.score = calcScore(r);
      return '';
    }

    const children = getNextNodes(r, nd);
    if (!children.length) return '没有可前往的节点';
    r.node = nd;
    r.offers = [];
    r.won = !!nd.cleared;
    r.stage = children[0].stage;
    r.gold = 0;
    r.step = 'route';
    return '';
  }

  /**
   * W.Run.retry(r)
   * 从 camp 重试当前未通关节点；沿用同一节点 seed/wind 与本节点商店/金币，
   * 不退还被扣总生命；按当前总生命由 Battle.start 重新计算入场生命，不重复入场生命奖励。
   */
  function retry(r) {
    if (!r || typeof r !== 'object') return '缺少对局状态';
    if (r.pending) return '请先完成技能三选一';
    if (r.step !== 'camp') return '当前不能重试';
    const nd = resolveCurrentNode(r);
    if (!nd) return '找不到当前节点';
    if (nd.cleared) return '本节点已获胜，无需重试';
    if (!(Number(r.life) > 0)) return '总生命已耗尽';
    if (!r.battle) return '没有可重试的战斗';

    const prevBattle = r.battle;
    const prevOffers = r.offers;
    const prevWon = r.won;
    const prevStage = r.stage;
    const prevTries = r.tries;
    const prevNotice = r.notice;
    const oldNodeTries = typeof nd.tries === 'number' && isFinite(nd.tries) ? nd.tries : 0;

    r.node = nd;
    r.offers = [];
    r.notice = '';
    r.won = false;
    nd.tries = oldNodeTries + 1;
    r.tries = nd.tries;
    r.stage = nd.stage;
    r.battle = null;
    r.step = 'battle';

    const err = launchBattle(r, nd);
    if (err) {
      r.node = nd;
      r.offers = prevOffers;
      r.won = prevWon;
      r.stage = prevStage;
      r.tries = prevTries;
      r.notice = prevNotice;
      r.battle = prevBattle;
      r.step = 'camp';
      nd.tries = oldNodeTries;
      return err;
    }
    return '';
  }

  /**
   * W.Run.endless(r)
   * 从 clear 进入无尽：保留队伍与经济，追加一组3战（末战首领）的分支路线，
   * 敌方数值按组稳步提升，人数与索敌规则向混合阵容偏移。
   */
  function endless(r) {
    if (!r || typeof r !== 'object') return '缺少对局状态';
    if (r.step !== 'clear') return '当前不能进入无尽模式';
    const nd = resolveCurrentNode(r);
    if (!nd) return '找不到当前节点';
    if (nd.kind !== 'boss' || !nd.cleared) return '需要先通关首领';

    let base = nd.stage + 1;
    const existing = allNodes(r);
    for (let i = 0; i < existing.length; i++) {
      if (existing[i].stage + 1 > base) base = existing[i].stage + 1;
    }
    const startLayer = Array.isArray(r.route) ? r.route.length : 0;
    const gi = Math.max(0, Math.floor((base - 7) / 3));
    const cycle = gi + 1;
    const deck = makeRuleDeck(r);

    const layerA = buildBranchLayer(r, {
      layerIndex: startLayer,
      stage: base,
      count: 3,
      cycle: cycle,
      isEndless: true,
      deck: deck
    });
    const layerB = buildBranchLayer(r, {
      layerIndex: startLayer + 1,
      stage: base + 1,
      count: 2,
      cycle: cycle,
      isEndless: true,
      deck: deck
    });
    const boss = buildBossNode(r, {
      layerIndex: startLayer + 2,
      stage: base + 2,
      cycle: cycle,
      isEndless: true,
      bossBase: endlessBossBase(base),
      deck: deck
    });
    const bossLayer = [boss];

    const prevNext = Array.isArray(nd.next) ? nd.next.slice() : [];
    if (!Array.isArray(r.route)) r.route = [];
    linkLayers([nd], layerA);
    linkLayers(layerA, layerB);
    linkLayers(layerB, bossLayer);

    r.route.push(layerA);
    r.route.push(layerB);
    r.route.push(bossLayer);

    if (!getNextNodes(r, nd).length) {
      r.route.length = startLayer;
      nd.next = prevNext;
      return '无尽路线生成失败';
    }

    markLifeNodes(r, [layerA, layerB]);
    r.node = nd;
    r.endless = true;
    r.offers = [];
    r.stage = base;
    r.gold = 0;
    r.step = 'route';
    r.score = calcScore(r);
    return '';
  }

  /**
   * W.Run.retire(r)
   * 从 clear 收官结算，写入最终分数并进入 end。
   */
  function retire(r) {
    if (!r || typeof r !== 'object') return '缺少对局状态';
    if (r.step !== 'clear') return '当前不能收官结算';
    const nd = resolveCurrentNode(r);
    if (!nd) return '找不到当前节点';
    if (nd.kind !== 'boss' || !nd.cleared) return '尚未通关首领';
    r.node = nd;
    r.offers = [];
    r.score = calcScore(r);
    r.step = 'end';
    return '';
  }

  W.Run = {
    create: create,
    choices: choices,
    go: go,
    finish: finish,
    claim: claim,
    next: next,
    retry: retry,
    endless: endless,
    retire: retire
  };
})();
