(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const MAP_W = 890;
  const MAP_H = 562;
  const STEP_CLASSES = ['tv-step-route', 'tv-step-loot', 'tv-step-clear', 'tv-step-end', 'tv-step-empty'];
  const hasOwn = Object.prototype.hasOwnProperty;

  const JOB_FALLBACK = { gun: '风铳手', guard: '重装护卫', medic: '医疗辅助' };
  const RULE_FALLBACK = {
    high: '血量最高',
    low: '血量最低',
    weak: '攻击最低',
    strong: '攻击最高',
    ratio: '血比最低',
    near: '距离最近',
    summit: '站位最高',
    valley: '站位最低'
  };

  const KIND = {
    normal: { key: 'normal', label: '巡航', icon: 'flag' },
    elite: { key: 'elite', label: '精锐', icon: 'target' },
    boss: { key: 'boss', label: '首领', icon: 'skull' }
  };

  const BONUS = {
    '': { label: '常规物资', cap: '常规战利品', short: '常规物资', icon: 'bag', urgent: false, note: '' },
    skill: { label: '技能', cap: '紧急奖励', short: '紧急 · 技能', icon: 'skill', urgent: true, note: '胜利后发放' },
    slot: { label: '特质槽', cap: '紧急奖励', short: '紧急 · 特质槽', icon: 'slot', urgent: true, note: '胜利后发放' },
    relic: { label: '遗物', cap: '紧急奖励', short: '紧急 · 遗物', icon: 'relic', urgent: true, note: '胜利后发放' },
    life: { label: '总生命最多+90', cap: '紧急奖励', short: '紧急 · 生命', icon: 'heart', urgent: true, note: '胜利后发放' }
  };

  const ENTRY_BONUS = {
    life: { label: '总生命 +90', cap: '入场补给', short: '总生命 +90', icon: 'heart', urgent: false, note: '', entry: true }
  };

  const OFFER_TYPES = {
    skill: { label: '战技', icon: 'skill', sub: '职业技能 · 装备后生效' },
    trait: { label: '特质', icon: 'trait', sub: '永久特质 · 可合成升星' },
    item: { label: '道具', icon: 'item', sub: '航行道具 · 收入行囊' },
    relic: { label: '遗物', icon: 'relic', sub: '航海遗物 · 本局永久生效' },
    life: { label: '生命', icon: 'heart', sub: '队伍补给 · 恢复总生命' },
    gems: { label: '结晶', icon: 'gems', sub: '稀有货币 · 领取即入账' }
  };
  const FALLBACK_OFFER_TYPE = { label: '补给', icon: 'bag', sub: '航行补给 · 领取即得' };
  const ITEM_ICON = { oil: 'oil', boots: 'boots', fan: 'fan', silk: 'silk', slot: 'slot' };

  /* ---------- 基础工具 ---------- */

  function esc(value) {
    const s = value === null || value === undefined ? '' : String(value);
    try {
      if (W.UI && typeof W.UI.esc === 'function') {
        const out = W.UI.esc(s);
        if (typeof out === 'string') return out;
      }
    } catch (err) { /* 使用内置转义回退 */ }
    return s.replace(/[&<>"']/g, function (ch) {
      if (ch === '&') return '&amp;';
      if (ch === '<') return '&lt;';
      if (ch === '>') return '&gt;';
      if (ch === '"') return '&quot;';
      return '&#39;';
    });
  }

  function icon(key, size) {
    const px = int(size, 22, 8, 96);
    try {
      if (W.UI && typeof W.UI.icon === 'function') {
        const html = W.UI.icon(String(key), px);
        if (typeof html === 'string') return html;
      }
    } catch (err) { /* 图标不可用时仅显示文字 */ }
    return '';
  }

  function portrait(a, info, mode, cls) {
    const unit = info && info.unit ? info.unit : {
      name: text(info && info.name, '旅团成员'),
      look: int(info && info.look, 0, 0, 11)
    };
    try {
      if (a && typeof a.portrait === 'function') {
        const html = a.portrait(unit, mode, cls);
        if (typeof html === 'string' && html) return html;
      }
    } catch (err) { /* 回退为姓名牌 */ }
    return '<span class="tv-portrait-fallback ' + esc(cls || '') + '">' + esc(unit.name) + '</span>';
  }

  function num(value, def) {
    const n = Number(value);
    return Number.isFinite(n) ? n : (def === undefined ? 0 : def);
  }

  function int(value, def, lo, hi) {
    let n = Math.round(num(value, def));
    if (lo !== undefined) n = Math.max(lo, n);
    if (hi !== undefined) n = Math.min(hi, n);
    return n;
  }

  function clamp(value, lo, hi) {
    return Math.max(lo, Math.min(hi, value));
  }

  function round1(value) {
    return Math.round(value * 10) / 10;
  }

  function fmt(value) {
    const n = num(value, 0);
    if (Number.isInteger(n)) return String(n);
    return String(Math.round(n * 10) / 10);
  }

  function text(value, def) {
    if (value === null || value === undefined) return def || '';
    const s = String(value);
    return s.length ? s : (def || '');
  }

  function clearName(value) {
    const raw = text(value, '无名海域');
    let s = raw;
    for (let i = 0; i < 4; i += 1) {
      const next = s.replace(/^\s*紧急作战\s*[·•・:：\-—]*\s*/, '');
      if (next === s) break;
      s = next;
    }
    return s.length ? s : '无名海域';
  }

  function callAudio(a, key) {
    if (a && typeof a.audio === 'function') {
      try { a.audio(key); } catch (err) { /* 音效失败不影响流程 */ }
    }
  }

  function callToast(a, message) {
    if (a && typeof a.toast === 'function') {
      try { a.toast(String(message)); } catch (err) { /* 提示失败不影响流程 */ }
    }
  }

  function doSave(a) {
    if (a && typeof a.save === 'function') {
      try { a.save(); } catch (err) { /* 存档由控制器排队处理 */ }
    }
  }

  function navigate(a, screen) {
    if (a && typeof a.go === 'function') {
      try { a.go(screen); } catch (err) { /* 切屏由控制器负责 */ }
    }
  }

  function callRun(name) {
    const args = Array.prototype.slice.call(arguments, 1);
    const Run = W.Run;
    if (!Run || typeof Run[name] !== 'function') return '航程模块暂不可用，请稍后再试';
    try {
      return Run[name].apply(Run, args);
    } catch (err) {
      return '操作失败，请稍后再试';
    }
  }

  function failReason(result) {
    if (typeof result === 'string') {
      const s = result.trim();
      return s;
    }
    if (result && typeof result === 'object') return '操作失败，请稍后再试';
    return '';
  }

  function setMsgText(root, selector, message, isError) {
    const el = root.querySelector(selector);
    if (!el) return;
    el.textContent = message;
    if (isError) el.classList.add('is-error');
    else el.classList.remove('is-error');
  }

  function syncBest(a, scoreValue) {
    const s = Math.max(0, num(scoreValue, 0));
    const profile = a && a.profile && typeof a.profile === 'object' ? a.profile : null;
    if (!profile) return { best: s, isNew: s > 0, changed: false };
    const had = profile.best !== undefined && profile.best !== null && Number.isFinite(Number(profile.best));
    const prev = had ? Math.max(0, Number(profile.best)) : 0;
    const isNew = s > prev;
    const best = Math.max(prev, s);
    let changed = false;
    if (!had || typeof profile.best !== 'number' || best !== prev) {
      profile.best = best;
      changed = true;
    }
    return { best: best, isNew: isNew, changed: changed };
  }

  /* ---------- 目录数据 ---------- */

  function entry(group, key) {
    const D = W.D;
    if (!D || !D[group] || typeof D[group] !== 'object') return null;
    const k = key === null || key === undefined ? '' : String(key);
    if (!hasOwn.call(D[group], k)) return null;
    const item = D[group][k];
    return item && typeof item === 'object' ? item : null;
  }

  function castName(look) {
    const D = W.D;
    if (D && Array.isArray(D.cast)) {
      const c = D.cast[int(look, 0, 0, 11)];
      if (c && c.name) return String(c.name);
    }
    return '旅团成员';
  }

  function jobName(job) {
    if (!job) return '空职白板炮';
    const j = entry('jobs', job);
    if (j && j.name) return String(j.name);
    return hasOwn.call(JOB_FALLBACK, String(job)) ? JOB_FALLBACK[String(job)] : '未知职业';
  }

  function jobIcon(job) {
    return job === 'gun' || job === 'guard' || job === 'medic' ? job : 'empty';
  }

  function skillName(key) {
    const s = entry('skills', key);
    return s && s.name ? String(s.name) : '未知战技';
  }

  function traitName(key) {
    const t = entry('traits', key);
    return t && t.name ? String(t.name) : '未知特质';
  }

  function traitValue(key, star) {
    try {
      if (W.D && typeof W.D.traitText === 'function') {
        const value = W.D.traitText(String(key), star);
        if (value !== null && value !== undefined) return String(value);
      }
    } catch (err) { /* 回退为特质说明 */ }
    return '';
  }

  function ruleText(rule) {
    const key = rule === null || rule === undefined ? '' : String(rule);
    try {
      if (W.UI && typeof W.UI.rule === 'function') {
        const value = W.UI.rule(key);
        if (value !== null && value !== undefined && String(value).length) return String(value);
      }
    } catch (err) { /* 使用内置短说明 */ }
    return hasOwn.call(RULE_FALLBACK, key) ? RULE_FALLBACK[key] : '按战场形势索敌';
  }

  function kindInfo(kind) {
    const k = kind === null || kind === undefined ? '' : String(kind);
    return hasOwn.call(KIND, k) ? KIND[k] : KIND.normal;
  }

  function bonusInfo(nodeOrBonus, kind) {
    let k = '';
    let kindKey = '';
    if (nodeOrBonus && typeof nodeOrBonus === 'object') {
      k = nodeOrBonus.bonus === null || nodeOrBonus.bonus === undefined ? '' : String(nodeOrBonus.bonus);
      kindKey = nodeOrBonus.kind === null || nodeOrBonus.kind === undefined ? '' : String(nodeOrBonus.kind);
    } else {
      k = nodeOrBonus === null || nodeOrBonus === undefined ? '' : String(nodeOrBonus);
      kindKey = kind === null || kind === undefined ? '' : String(kind);
    }
    if (kindKey === 'elite') {
      return k && hasOwn.call(BONUS, k) ? BONUS[k] : BONUS[''];
    }
    if (k && hasOwn.call(ENTRY_BONUS, k)) return ENTRY_BONUS[k];
    if (k && hasOwn.call(BONUS, k)) {
      const base = BONUS[k];
      return {
        label: base.label,
        cap: '节点奖励',
        short: base.label,
        icon: base.icon,
        urgent: false,
        note: ''
      };
    }
    return BONUS[''];
  }

  function windValue(value) {
    return int(value, 0, -5, 5);
  }

  function windSigned(value) {
    const w = windValue(value);
    return w > 0 ? '+' + w : String(w);
  }

  function windClass(value) {
    const w = windValue(value);
    return w > 0 ? 'pos' : (w < 0 ? 'neg' : 'zero');
  }

  function windDir(value) {
    const w = windValue(value);
    if (w > 0) return '气流向右';
    if (w < 0) return '气流向左';
    return '风平浪静';
  }

  function starIcons(star, size) {
    const s = int(star, 0, 0, 5);
    const px = int(size, 18, 10, 36);
    let html = '';
    for (let i = 0; i < 5; i += 1) {
      html += '<span class="tv-star' + (i < s ? '' : ' is-off') + '">' + icon('star', px) + '</span>';
    }
    return '<span class="tv-stars" aria-label="' + s + ' 星">' + html + '</span>';
  }

  function memberInfo(p) {
    const src = p && typeof p === 'object' ? p : {};
    const card = src.card && typeof src.card === 'object' && src.card.job ? src.card : null;
    const job = card ? String(card.job) : null;
    const star = card ? int(card.star, 1, 1, 5) : 0;
    const look = int(src.look, 0, 0, 11);
    const name = text(src.name, castName(look));
    const skills = Array.isArray(src.skills) ? src.skills.map(function (k) { return skillName(k); }) : [];
    const traits = Array.isArray(src.traits) ? src.traits.filter(function (t) {
      return t && typeof t === 'object';
    }).map(function (t) {
      return { name: traitName(t.key), star: int(t.star, 1, 1, 5) };
    }) : [];
    return {
      raw: src,
      name: name,
      look: look,
      unit: { name: name, look: look },
      card: card,
      job: job,
      star: star,
      skills: skills,
      traits: traits
    };
  }

  /* ---------- 航线数据整理 ---------- */

  function stageOf(node) {
    return Math.max(0, Math.floor(num(node && node.stage, 0)));
  }

  function getChoices(r) {
    const Run = W.Run;
    if (!Run || typeof Run.choices !== 'function') return [];
    try {
      const list = Run.choices(r);
      if (!Array.isArray(list)) return [];
      return list.filter(function (c) {
        return c && typeof c === 'object' && c.id !== undefined && c.id !== null;
      });
    } catch (err) {
      return [];
    }
  }

  function selectRouteLayers(r, choiceIds) {
    const route = Array.isArray(r.route) ? r.route.filter(function (layer) {
      return Array.isArray(layer);
    }) : [];
    if (!route.length) return [];
    const stage = Math.max(1, Math.floor(num(r.stage, 1)));
    const choiceLayerIndex = function (list) {
      return list.findIndex(function (layer) {
        return layer.some(function (n) {
          return n && typeof n === 'object' && n.id !== undefined && n.id !== null && choiceIds.has(String(n.id));
        });
      });
    };
    let picked = [];
    if (r.endless) {
      const ci = choiceLayerIndex(route);
      let currentStage = stage;
      if (ci >= 0) {
        const choiceNode = route[ci].find(function (n) {
          return n && typeof n === 'object' && n.id !== undefined && n.id !== null &&
            choiceIds.has(String(n.id)) && stageOf(n) > 0;
        });
        if (choiceNode) currentStage = stageOf(choiceNode);
      }
      const blockStart = Math.floor((Math.max(1, currentStage) - 1) / 3) * 3 + 1;
      const blockEnd = blockStart + 2;
      picked = route.filter(function (layer) {
        return layer.some(function (n) {
          return n && typeof n === 'object' && stageOf(n) >= blockStart && stageOf(n) <= blockEnd;
        });
      });
      if (!picked.length && ci >= 0) picked = route.slice(ci, ci + 3);
      if (!picked.length) {
        if (route.length > 3) picked = route.slice(-3);
        else picked = route.slice();
      }
      if (picked.length > 3) {
        const pickedChoice = choiceLayerIndex(picked);
        let start = pickedChoice >= 0 ? Math.floor(pickedChoice / 3) * 3 : Math.max(0, picked.length - 3);
        start = Math.max(0, Math.min(start, picked.length - 3));
        picked = picked.slice(start, start + 3);
      }
    } else {
      picked = route.filter(function (layer) {
        return layer.some(function (n) {
          return n && typeof n === 'object' && stageOf(n) >= 1 && stageOf(n) <= 6;
        });
      });
      if (!picked.length) picked = route.slice(0, 6);
      if (choiceIds.size && !picked.some(function (layer) {
        return layer.some(function (n) {
          return n && typeof n === 'object' && n.id !== undefined && n.id !== null && choiceIds.has(String(n.id));
        });
      })) {
        const ci = choiceLayerIndex(route);
        if (ci >= 0) {
          const start = Math.max(0, Math.min(ci, Math.max(0, route.length - 6)));
          picked = route.slice(start, start + 6);
        }
      }
      if (picked.length > 6) {
        const ci = choiceLayerIndex(picked);
        let start = ci > 5 ? ci - 5 : 0;
        start = Math.max(0, Math.min(start, picked.length - 6));
        picked = picked.slice(start, start + 6);
      }
    }
    picked = picked.map(function (layer) {
      return layer.filter(function (n) {
        return n && typeof n === 'object' && n.id !== undefined && n.id !== null;
      });
    }).filter(function (layer) { return layer.length > 0; });
    return picked;
  }

  function historyMapOf(r) {
    const map = new Map();
    const record = function (id, played, win) {
      if (id === undefined || id === null) return;
      const key = String(id);
      const cur = map.get(key) || { played: false, win: null };
      if (played) cur.played = true;
      if (win === true) {
        cur.played = true;
        cur.win = true;
      } else if (win === false && cur.win !== true) {
        cur.win = false;
      }
      map.set(key, cur);
    };
    const readOne = function (h) {
      if (h === null || h === undefined) return;
      if (typeof h === 'string' || typeof h === 'number') {
        record(h, true, null);
        return;
      }
      if (typeof h !== 'object') return;
      let id;
      if (h.id !== undefined && h.id !== null) id = h.id;
      else if (h.nodeId !== undefined && h.nodeId !== null) id = h.nodeId;
      else if (h.node && typeof h.node === 'object' && h.node.id !== undefined && h.node.id !== null) id = h.node.id;
      else if (typeof h.node === 'string' || typeof h.node === 'number') id = h.node;
      if (id === undefined || id === null) return;
      if (h.skipped === true) {
        record(id, false, false);
        return;
      }
      let win = null;
      if (typeof h.win === 'boolean') win = h.win;
      else if (typeof h.won === 'boolean') win = h.won;
      else if (typeof h.result === 'string') {
        const res = h.result.toLowerCase();
        if (res === 'win' || res === 'clear' || res === 'victory') win = true;
        else if (res === 'loss' || res === 'lose' || res === 'fail' || res === 'defeat') win = false;
      }
      if (win === false) {
        record(id, false, false);
        return;
      }
      record(id, true, win === true ? true : null);
    };
    if (Array.isArray(r.history)) r.history.forEach(readOne);
    return map;
  }

  function reachableSet(layers, choiceIds) {
    const nodesById = new Map();
    layers.forEach(function (layer) {
      layer.forEach(function (n) {
        if (n && typeof n === 'object' && n.id !== undefined && n.id !== null) nodesById.set(String(n.id), n);
      });
    });
    const seen = new Set();
    const queue = [];
    nodesById.forEach(function (node, key) {
      if (choiceIds.has(key)) queue.push(key);
    });
    while (queue.length) {
      const key = queue.shift();
      if (seen.has(key)) continue;
      seen.add(key);
      const node = nodesById.get(key);
      if (!node) continue;
      const rawNext = Array.isArray(node.next) ? node.next : [];
      rawNext.forEach(function (nid) {
        if (nid === undefined || nid === null) return;
        const nk = String(nid);
        if (nodesById.has(nk) && !seen.has(nk)) queue.push(nk);
      });
    }
    return seen;
  }

  function computePositions(layers) {
    const n = layers.length;
    const left = n <= 3 ? 165 : 92;
    const right = n <= 3 ? 725 : 798;
    const rowsByCount = {
      1: [282],
      2: [194, 370],
      3: [122, 282, 442]
    };
    const positions = [];
    const posById = new Map();
    layers.forEach(function (layer, li) {
      const t = n <= 1 ? 0.5 : li / (n - 1);
      const xBase = left + (right - left) * t;
      const m = layer.length;
      const dense = m > 3;
      if (!dense) {
        const rowYs = rowsByCount[m] || rowsByCount[3];
        layer.forEach(function (node, ni) {
          const p = {
            node: node,
            idKey: String(node.id),
            x: clamp(xBase, 74, 816),
            y: rowYs[ni],
            layerIndex: li,
            indexInLayer: ni,
            dense: false,
            labelMax: 132
          };
          positions.push(p);
          posById.set(p.idKey, p);
        });
        return;
      }
      const rowOf = layer.map(function (_, ni) { return ni % 3; });
      const rowCounts = [0, 0, 0];
      rowOf.forEach(function (r) { rowCounts[r] += 1; });
      const rowCursor = [0, 0, 0];
      layer.forEach(function (node, ni) {
        const r = rowOf[ni];
        const lane = rowCursor[r];
        rowCursor[r] += 1;
        const count = rowCounts[r];
        const laneGap = count <= 1 ? 0 : (count === 2 ? 68 : 54);
        const xOff = (lane - (count - 1) / 2) * laneGap;
        const p = {
          node: node,
          idKey: String(node.id),
          x: clamp(xBase + xOff, 52, 838),
          y: rowsByCount[3][r],
          layerIndex: li,
          indexInLayer: ni,
          dense: true,
          labelMax: count <= 2 ? 68 : 48
        };
        positions.push(p);
        posById.set(p.idKey, p);
      });
    });
    return { positions: positions, posById: posById };
  }

  function buildEdges(layers, posById, states) {
    const edges = [];
    layers.forEach(function (layer, li) {
      layer.forEach(function (node, ni) {
        const from = posById.get(String(node.id));
        if (!from) return;
        const targets = [];
        const seen = new Set();
        const rawNext = Array.isArray(node.next) ? node.next : [];
        rawNext.forEach(function (nextId) {
          if (nextId === undefined || nextId === null) return;
          const key = String(nextId);
          if (seen.has(key)) return;
          seen.add(key);
          const target = posById.get(key);
          if (target && target.layerIndex > li) targets.push(target);
        });
        if (!targets.length && li < layers.length - 1) {
          const nextLayer = layers[li + 1];
          if (nextLayer && nextLayer.length) {
            const ratio = layer.length > 1 ? ni / (layer.length - 1) : 0.5;
            const ti = clamp(Math.round(ratio * (nextLayer.length - 1)), 0, nextLayer.length - 1);
            const target = posById.get(String(nextLayer[ti].id));
            if (target) targets.push(target);
          }
        }
        const fromState = states.get(from.idKey) || 'future';
        targets.forEach(function (target) {
          let edgeState = states.get(target.idKey) || 'future';
          if (fromState === 'skipped' || fromState === 'far') edgeState = 'far';
          edges.push({
            from: from,
            to: target,
            state: edgeState
          });
        });
      });
    });
    return edges;
  }

  function edgeGeometry(from, to) {
    const fx = round1(from.x);
    const fy = round1(from.y);
    const tx = round1(to.x);
    const ty = round1(to.y);
    const mx = round1((fx + tx) / 2);
    return { d:'M' + fx + ' ' + fy + ' C' + mx + ' ' + fy + ' ' + mx + ' ' + ty + ' ' + tx + ' ' + ty };
  }

  function compass(cx,cy,r=55){
    const f=n=>Math.round(n*10)/10;
    const p=(a,s)=>[f(s*Math.sin(a*Math.PI/180)),f(-s*Math.cos(a*Math.PI/180))];
    let mi='',ma='',st='',lt='';
    for(let a=0;a<360;a+=7.5){
      if(a<11||a>349)continue;
      const [x1,y1]=p(a,a%45?r-4:r-6.5),[x2,y2]=p(a,r-1.5);
      const t=`M${x1} ${y1}L${x2} ${y2}`;
      if(a%45)mi+=t;else ma+=t;
    }
    for(let i=0;i<8;i++){
      const a=i*45,R=i?i%2?r*.44:r*.6:r*.75;
      const [tx,ty]=p(a,R),[lx,ly]=p(a-22.5,r*.21),[rx,ry]=p(a+22.5,r*.21);
      st+=(i?'L':'M')+`${tx} ${ty}L${rx} ${ry}`;
      lt+=`M0 0L${lx} ${ly}L${tx} ${ty}Z`;
    }
    return `<g transform="translate(${f(cx)} ${f(cy)})" color="#93e4ec" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"><circle r="${f(r)}" stroke-opacity=".85"/><circle r="${f(r*.8)}" stroke-opacity=".55"/><path d="${mi}" stroke-opacity=".55"/><path d="${ma}" stroke-opacity=".9"/><path d="${st}Z" fill="#0f3b5c" stroke="none"/><path d="${lt}" fill="currentColor" stroke="none"/><text y="${f(-r*.836)}" text-anchor="middle" font-family="Arial,sans-serif" font-size="${f(r*.164)}" font-weight="700" fill="currentColor" stroke="none">N</text></g>`;
  }

  function navScale(layers, positions) {
    return layers.map(function (layer, i) {
      const row = positions.filter(p => p.layerIndex === i);
      if (!row.length) return '';
      const x = round1(row.reduce((n,p)=>n+p.x,0) / row.length);
      const label = String(stageOf(row[0].node)||i+1).padStart(2,'0');
      return '<g class="tv-meridian" transform="translate('+x+' 0)"><path d="M0 36V502"/><text y="25">'+label+'</text></g>';
    }).join('');
  }

  /* ---------- 航线画面 ---------- */

  function nodeHTML(p, state, selected) {
    const node = p.node;
    const k = kindInfo(node.kind);
    const b = bonusInfo(node);
    const w = windValue(node.wind);
    const stage = stageOf(node);
    const name = clearName(node.name);
    const current = state === 'current';
    let stateText = '可选择';
    let mark = '';
    if (state === 'visited') {
      stateText = '已通过';
      mark = '<span class="tv-node-mark tv-node-mark--visited" aria-hidden="true">' + icon('check', 15) + '</span>';
    } else if (state === 'skipped') {
      stateText = '已跳过';
      mark = '<span class="tv-node-mark tv-node-mark--skipped" aria-hidden="true">' + icon('cross', 14) + '</span>';
    } else if (state === 'future') {
      stateText = '后续航路';

    } else if (state === 'far') {
      stateText = '未选远路';
      mark = '<span class="tv-node-mark tv-node-mark--far" aria-hidden="true">' + icon('lock', 14) + '</span>';
    } else if (selected) {
      stateText = '当前选中';
    }
    const aria = '第' + stage + '战 ' + name + '，' + k.label +
      (b.urgent ? '，紧急关卡，胜利后奖励' + b.label : (b.entry ? '，' + b.cap + '，' + b.label : '')) +
      '，' + stateText;
    const cls = 'tv-node tv-node--' + k.key + ' is-' + state +
      (selected ? ' is-selected' : '') + (p.dense ? ' is-dense' : '');
    const delay = p.layerIndex * 3 + p.indexInLayer;
    const urgentMark = b.urgent
      ? '<span class="tv-node-urgent" aria-hidden="true" title="紧急关卡">' + icon('fire', 14) + '</span>'
      : '';
    const bonusMark = b.urgent || b.entry
      ? '<span class="tv-node-bonus' + (b.entry ? ' is-entry' : '') + '" aria-hidden="true" title="' +
        esc(b.urgent ? '紧急奖励（胜利后发放）：' + b.label : b.cap + '：' + b.label) + '">' + icon(b.icon, 15) + '</span>'
      : '';
    const windHtml = current
      ? '<span class="tv-node-wind tv-node-wind--' + windClass(w) + '">' + icon('wind', 15) + '<b>' + esc('风 ' + windSigned(w)) + '</b></span>'
      : '';
    const style = 'left:' + round1(p.x) + 'px;top:' + round1(p.y) + 'px;--nd:' + delay +
      ';--tv-lw:' + int(p.labelMax, 132, 40, 160) + 'px;';
    return '<button type="button" class="' + cls + '" data-node-id="' + esc(node.id) + '"' +
      (current ? ' data-action="pick"' : ' disabled') +
      ' aria-pressed="' + (selected ? 'true' : 'false') + '" aria-label="' + esc(aria) + '"' +
      ' style="' + style + '">' +
      '<span class="tv-node-disc">' +
      '<span class="tv-node-core">' + icon(k.icon, 32) + '</span>' +
      '</span>' +
      mark + windHtml +
      '<span class="tv-node-label" title="' + esc(name) + '">' + esc(name) + '</span>' +
      urgentMark +
      bonusMark +
      '</button>';
  }

  function enemyRowHTML(enemy, a, nodeKind) {
    const info = {
      name: text(enemy.name, '海上来敌'),
      look: int(enemy.look, 6, 0, 11),
      unit: null
    };
    info.unit = { name: info.name, look: info.look };
    const isBoss = !!enemy.boss;
    const tag = isBoss ? '首领' : (nodeKind === 'elite' ? '精锐' : '巡航');
    return '<div class="tv-enemy-row' + (isBoss ? ' is-boss' : '') + '">' +
      '<div class="tv-enemy-art">' + portrait(a, info, 'normal', 'tv-enemy-portrait') + '</div>' +
      '<div class="tv-enemy-info">' +
      '<div class="tv-enemy-name-row"><strong class="tv-enemy-name">' + esc(info.name) + '</strong>' +
      '<span class="tv-enemy-tag' + (isBoss ? ' is-boss' : '') + '">' + esc(tag) + '</span></div>' +
      '<p class="tv-enemy-rule">' + icon('target', 18) + '<span>索敌：' + esc(ruleText(enemy.rule)) + '</span></p>' +
      '<div class="tv-enemy-stats">' +
      '<span class="tv-enemy-stat">' + icon('heart', 17) + '<span>生命</span><b>' + esc(fmt(Math.max(0, num(enemy.maxHp, 0)))) + '</b></span>' +
      '<span class="tv-enemy-stat">' + icon('gun', 17) + '<span>攻击</span><b>' + esc(fmt(Math.max(0, num(enemy.atk, 0)))) + '</b></span>' +
      '<span class="tv-enemy-stat">' + icon('speed', 17) + '<span>速度</span><b>' + esc(fmt(Math.max(0, num(enemy.speed, 0)))) + '</b></span>' +
      '</div>' +
      '</div>' +
      '</div>';
  }

  function dossierContent(node, a) {
    const k = kindInfo(node.kind);
    const b = bonusInfo(node);
    const w = windValue(node.wind);
    const name = clearName(node.name);
    const stage = stageOf(node);
    const kickerText = '第 ' + stage + ' 战 · ' + k.label + (b.urgent ? ' · 紧急关卡' : '');
    const enemies = Array.isArray(node.enemies) ? node.enemies.filter(function (e) {
      return e && typeof e === 'object';
    }) : [];
    const enemyHtml = enemies.length
      ? enemies.map(function (e) { return enemyRowHTML(e, a, k.key); }).join('')
      : '<div class="tv-enemy-empty">' + icon('flag', 34) + '<span>海面平静，未探得敌影。</span></div>';
    return '<div class="tv-dossier-head">' +
      '<div class="tv-dossier-title">' +
      '<p class="tv-kicker">' + esc(kickerText) + '</p>' +
      '<h2>' + esc(name) + '</h2>' +
      '</div>' +
      '<div class="tv-bonus-banner ' + (b.urgent ? 'is-urgent' : 'is-normal') + '">' +
      '<span class="tv-bonus-cap">' + (b.urgent ? icon('fire', 14) : '') + '<span>' + esc(b.cap) + '</span></span>' +
      '<span class="tv-bonus-val">' + icon(b.icon, 22) + '<span>' + esc(b.label) + '</span></span>' +
      (b.urgent ? '<span class="tv-bonus-note">' + esc(b.note || '胜利后发放') + '</span>' : '') +
      '</div>' +
      '</div>' +
      '<div class="tv-wind-bar tv-wind--' + windClass(w) + '">' +
      '<span class="tv-wind-emblem">' + icon('wind', 27) + '</span>' +
      '<span class="tv-wind-info">' +
      '<span class="tv-wind-title">海风 ' + esc(windSigned(w)) + ' <i>风力 ' + Math.abs(w) + ' 级</i></span>' +
      '<span class="tv-wind-sub">' + esc(windDir(w)) + ' · 风向与风速已测明</span>' +
      '</span>' +
      '</div>' +
      '<div class="tv-enemy-list">' + enemyHtml + '</div>' +
      '<div class="tv-dossier-foot">' +
      '<span>' + icon('target', 17) + ' 对手 ' + enemies.length + ' 名</span>' +
      '<span>' + icon('check', 17) + ' 索敌与风向已探明</span>' +
      '</div>';
  }

  function dossierEmptyHTML() {
    return '<div class="tv-enemy-empty tv-dossier-empty">' + icon('map', 36) + '<span>当前没有可选择的航线节点。</span></div>';
  }

  function memberHTML(a, info) {
    const jobText = info.card ? (jobName(info.job) + ' · ' + info.star + ' 星') : '空职白板炮';
    const starMark = info.card ? '<span class="tv-member-star">' + icon('star', 15) + '<b>' + info.star + '</b></span>' : '';
    const skillText = info.skills.length ? info.skills.join('、') : '未装备';
    const traitTextLine = info.traits.length
      ? info.traits.map(function (t) { return t.name + ' ' + t.star + '星'; }).join('、')
      : '未装备';
    const skillTitle = '技能：' + skillText;
    const traitTitle = '特质：' + traitTextLine;
    return '<div class="tv-member">' +
      '<span class="tv-member-face">' + portrait(a, info, 'face', 'tv-member-img') + '</span>' +
      '<span class="tv-member-info">' +
      '<span class="tv-member-name"><b>' + esc(info.name) + '</b>' + starMark + '</span>' +
      '<span class="tv-member-job">' + icon(jobIcon(info.job), 16) + '<span>' + esc(jobText) + '</span></span>' +
      '<span class="tv-member-line" title="' + esc(skillTitle) + '"><b>技能</b>' + esc(skillText) + '</span>' +
      '<span class="tv-member-line" title="' + esc(traitTitle) + '"><b>特质</b>' + esc(traitTextLine) + '</span>' +
      '</span>' +
      '</div>';
  }

  function dockPickedHTML(node) {
    const b = bonusInfo(node);
    const name = clearName(node.name);
    const pickedText = '第' + stageOf(node) + '战·' + name;
    const bonusTitle = b.urgent ? '紧急奖励（胜利后发放）：' + b.label : b.cap + '：' + b.label;
    return '<span class="tv-picked-name" title="' + esc('已选：' + pickedText) + '">' + icon('check', 18) + '<span>' + esc(pickedText) + '</span></span>' +
      '<span class="tv-picked-bonus' + (b.urgent ? ' is-urgent' : '') + '" title="' + esc(bonusTitle) + '">' +
      icon(b.icon, 16) + '<span>' + esc(b.short) + '</span></span>';
  }

  function renderRouteView(root, a, r) {
    const choices = getChoices(r);
    const choiceIds = new Set(choices.map(function (c) { return String(c.id); }));
    const layers = selectRouteLayers(r, choiceIds);
    const layout = computePositions(layers);
    const positions = layout.positions;
    const posById = layout.posById;
    const history = historyMapOf(r);
    if (r.node && typeof r.node === 'object' && r.node.id !== undefined && r.node.id !== null) {
      const holderId = String(r.node.id);
      if (!choiceIds.has(holderId)) history.set(holderId, { played: true, win: true });
    }
    const states = new Map();
    let currentLayerIndex = -1;
    for (let i = 0; i < positions.length; i += 1) {
      if (choiceIds.has(positions[i].idKey)) {
        currentLayerIndex = positions[i].layerIndex;
        break;
      }
    }
    const reachable = reachableSet(layers, choiceIds);
    const reachAhead = positions.some(function (p) {
      return p.layerIndex > currentLayerIndex && choiceIds.size > 0 && reachable.has(p.idKey);
    });
    positions.forEach(function (p) {
      const info = history.get(p.idKey);
      const played = !!(info && info.played);
      let state;
      if (choiceIds.has(p.idKey)) state = 'current';
      else if (played) state = 'visited';
      else if (currentLayerIndex >= 0) {
        if (p.layerIndex < currentLayerIndex) state = 'skipped';
        else if (p.layerIndex > currentLayerIndex) {
          if (!reachAhead) state = 'future';
          else state = reachable.has(p.idKey) ? 'future' : 'far';
        } else {
          state = 'far';
        }
      } else {
        const st = stageOf(p.node);
        const curStage = Math.max(1, Math.floor(num(r.stage, 1)));
        state = st > 0 && st < curStage ? 'skipped' : 'future';
      }
      states.set(p.idKey, state);
    });

    let selectedPos = null;
    for (let i = 0; i < choices.length; i += 1) {
      const key = String(choices[i].id);
      const p = posById.get(key);
      if (p && states.get(key) === 'current') { selectedPos = p; break; }
    }
    if (!selectedPos) {
      for (let i = 0; i < positions.length; i += 1) {
        if (states.get(positions[i].idKey) === 'current') { selectedPos = positions[i]; break; }
      }
    }

    const edges = buildEdges(layers, posById, states);
    const stage = Math.max(1, Math.floor(num(r.stage, 1)));
    const totalStages = Math.max(1, layers.length || (r.endless ? 3 : 6));
    let passedCount = 0;
    layers.forEach(function (layer, li) {
      const cleared = layer.some(function (n) {
        return n && n.id !== undefined && n.id !== null && states.get(String(n.id)) === 'visited';
      });
      if (cleared) {
        passedCount += 1;
        return;
      }
      let layerStage = 0;
      for (let i = 0; i < layer.length; i += 1) {
        const s = stageOf(layer[i]);
        if (s > 0) { layerStage = s; break; }
      }
      if (layerStage > 0 ? layerStage < stage : li < currentLayerIndex) passedCount += 1;
    });
    passedCount = clamp(passedCount, 0, totalStages);
    const modeLabel = r.endless ? '无尽航程' : '远洋航程';
    const rangeLabel = '本程 ' + totalStages + ' 关';
    const kicker = '风铳旅团 · ' + modeLabel + ' · 第 ' + stage + ' 战';
    const wins = Math.max(0, Math.floor(num(r.wins, 0)));

    const members = (Array.isArray(r.team) ? r.team.filter(function (p) { return p && typeof p === 'object'; }) : [])
      .slice(0, 3).map(memberInfo);
    const teamHtml = members.length
      ? members.map(function (info) { return memberHTML(a, info); }).join('')
      : '<div class="tv-team-empty">队伍尚未编成。</div>';

    const life = Math.max(0, num(r.life, 0));
    const cap = Math.max(0, num(r.cap, 0));
    const lifePct = cap > 0 ? clamp(life / cap * 100, 0, 100) : 0;
    const loss = Math.max(0, Math.floor(num(r.loss, 0)));
    const lossText = loss > 0 ? '-' + loss : '0';

    // 仅描亮所选节点的下一跳，不能把所有可达路线都误画为已选。
    const edgesSVG = edges.map(function (e) {
      const geo = edgeGeometry(e.from, e.to);
      const on = e.from.idKey === selectedPos?.idKey;
      return '<g class="tv-edge-group' + (on ? ' is-course' : '') + '" data-from="' + esc(e.from.idKey) + '">' +
        '<path class="tv-edge-base" d="' + geo.d + '"></path>' +
        '<path class="tv-edge tv-edge--' + e.state + '" d="' + geo.d + '"></path></g>';
    }).join('');
    const halo = selectedPos
      ? '<circle id="tv-halo" class="tv-select-halo" cx="' + round1(selectedPos.x) + '" cy="' + round1(selectedPos.y) + '" r="49"></circle>'
      : '<circle id="tv-halo" class="tv-select-halo" cx="0" cy="0" r="49" style="display:none"></circle>';
    const nodesHtml = positions.map(function (p) {
      const key = p.idKey;
      return nodeHTML(p, states.get(key), selectedPos ? selectedPos.idKey === key : false);
    }).join('');

    const mapHtml = positions.length
      ? '<svg class="tv-map-svg" viewBox="0 0 ' + MAP_W + ' ' + MAP_H + '" aria-hidden="true">' +
        navScale(layers, positions) + compass(826,88,49) + edgesSVG + halo +
        '</svg>' + nodesHtml +
        '<div class="tv-key" aria-hidden="true"><span>已通过</span><span>可选</span><span>选中后的分支</span><span>后续航路</span></div>'
      : '<div class="tv-map-empty">' + icon('map', 42) + '<span>海图之上暂无可选航线。</span></div>';

    const selectedNode = selectedPos ? selectedPos.node : null;
    const defaultMsg = selectedNode ? '点击确认出战，即刻启航。' : '当前没有可选择的航线。';
    const dossierHtml = selectedNode ? dossierContent(selectedNode, a) : dossierEmptyHTML();
    const pickedHtml = selectedNode ? dockPickedHTML(selectedNode) : '<span class="tv-picked-name">' + icon('flag', 18) + '<span>尚未选择航线</span></span>';
    const selectedIdAttr = selectedNode ? ' data-node-id="' + esc(selectedNode.id) + '"' : '';

    root.innerHTML = '<div class="tv-screen tv-route">' +
      '<img class="tv-scene-bg" src="art/route.webp" alt="" draggable="false">' +
      '<div class="tv-route-wash" aria-hidden="true"></div>' +
      '<header class="tv-route-head">' +
      '<span class="tv-head-emblem">' + icon('map', 27) + '</span>' +
      '<div class="tv-head-titles">' +
      '<p class="tv-kicker">' + esc(kicker) + '</p>' +
      '<h1 class="tv-route-title">航线图<span class="tv-title-tag">' + esc(rangeLabel) + '</span></h1>' +
      '</div>' +
      '<div class="tv-head-chips">' +
      '<span class="tv-head-chip">' + icon('check', 18) + '<span>已通过 <b>' + passedCount + '</b> / ' + totalStages + ' 关</span></span>' +
      '<span class="tv-head-chip">' + icon('trophy', 18) + '<span>胜场 <b>' + esc(fmt(wins)) + '</b></span></span>' +
      '</div>' +
      '</header>' +
      '<div class="tv-route-body">' +
      '<section class="tv-map" aria-label="航线地图">' + mapHtml + '</section>' +
      '<aside class="tv-dossier" aria-label="敌情与海风预告"><div class="tv-dossier-inner" id="tv-dossier">' + dossierHtml + '</div></aside>' +
      '</div>' +
      '<footer class="tv-route-dock">' +
      '<div class="tv-dock-inner">' +
      '<section class="tv-team-brief" aria-label="队伍简报">' +
      '<div class="tv-team-head"><span class="tv-dock-kicker">' + icon('flag', 18) + ' 队伍简报</span><span class="tv-team-note">' + members.length + ' 人编队</span></div>' +
      '<div class="tv-team-list">' + teamHtml + '</div>' +
      '</section>' +
      '<section class="tv-life-brief" aria-label="队伍总生命">' +
      '<div class="tv-life-top"><span class="tv-dock-kicker">' + icon('heart', 20) + ' 总生命</span><span class="tv-life-loss">' + icon('skull', 16) + ' 折损 ' + esc(lossText) + '</span></div>' +
      '<div class="tv-life-number"><b>' + esc(fmt(life)) + '</b><span>/ ' + esc(fmt(cap)) + '</span></div>' +
      '<div class="tv-life-bar"><i style="width:' + round1(lifePct) + '%"></i></div>' +
      '</section>' +
      '<section class="tv-action-brief" aria-label="出战确认">' +
      '<div class="tv-action-picked" id="tv-dock-selected">' + pickedHtml + '</div>' +
      '<div class="tv-go-frame"><button type="button" class="tv-go-btn" data-action="go"' + selectedIdAttr + (selectedNode ? '' : ' disabled') + '>' +
      icon('fire', 24) + '<span>确认出战</span>' + icon('arrow', 22) + '</button></div>' +
      '<p class="tv-route-msg" id="tv-route-msg" role="status">' + esc(defaultMsg) + '</p>' +
      '</section>' +
      '</div>' +
      '</footer>' +
      '</div>';

    let selectedKey = selectedPos ? selectedPos.idKey : '';
    let selectedId = selectedPos ? selectedPos.node.id : null;
    let busy = false;

    function selectNode(key) {
      const p = posById.get(key);
      if (!p || states.get(key) !== 'current' || key === selectedKey) return;
      selectedKey = key;
      selectedId = p.node.id;
      const nodeButtons = root.querySelectorAll('.tv-node');
      for (let i = 0; i < nodeButtons.length; i += 1) {
        const btn = nodeButtons[i];
        const on = btn.getAttribute('data-node-id') === key;
        btn.classList.toggle('is-selected', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      for (const line of root.querySelectorAll('.tv-edge-group')) {
        line.classList.toggle('is-course',line.dataset.from === key);
      }
      const haloEl = root.querySelector('#tv-halo');
      if (haloEl) {
        haloEl.setAttribute('cx', String(round1(p.x)));
        haloEl.setAttribute('cy', String(round1(p.y)));
        haloEl.style.display = '';
      }
      const dossierEl = root.querySelector('#tv-dossier');
      if (dossierEl) dossierEl.innerHTML = dossierContent(p.node, a);
      const pickedEl = root.querySelector('#tv-dock-selected');
      if (pickedEl) pickedEl.innerHTML = dockPickedHTML(p.node);
      const goBtn = root.querySelector('[data-action="go"]');
      if (goBtn) goBtn.setAttribute('data-node-id', key);
      setMsgText(root, '#tv-route-msg', defaultMsg, false);
      callAudio(a, 'tap');
    }

    function onClick(e) {
      if (busy) return;
      const target = e.target && typeof e.target.closest === 'function' ? e.target : null;
      if (!target) return;
      const pick = target.closest('[data-action="pick"]');
      if (pick && root.contains(pick)) {
        if (!pick.disabled) selectNode(String(pick.getAttribute('data-node-id')));
        return;
      }
      const goBtn = target.closest('[data-action="go"]');
      if (goBtn && root.contains(goBtn)) {
        if (goBtn.disabled) return;
        if (selectedId === null) {
          setMsgText(root, '#tv-route-msg', '请先选择一条可用航线。', true);
          callToast(a, '请先选择一条可用航线');
          callAudio(a, 'loss');
          return;
        }
        busy = true;
        const reason = failReason(callRun('go', r, selectedId));
        if (reason) {
          busy = false;
          setMsgText(root, '#tv-route-msg', reason, true);
          callToast(a, reason);
          callAudio(a, 'loss');
          return;
        }
        callAudio(a, 'choose');
        doSave(a);
        navigate(a, 'run');
      }
    }

    root.addEventListener('click', onClick);
    return function cleanup() {
      root.removeEventListener('click', onClick);
    };
  }

  /* ---------- 战利品画面 ---------- */

  function buildOfferCard(offer, index, r, claimable) {
    const src = offer && typeof offer === 'object' ? offer : {};
    const rawType = src.type === null || src.type === undefined ? '' : String(src.type);
    const known = hasOwn.call(OFFER_TYPES, rawType);
    const cfg = known ? OFFER_TYPES[rawType] : FALLBACK_OFFER_TYPE;
    const typeKey = known ? rawType : 'supply';
    const key = src.key === null || src.key === undefined ? '' : String(src.key);
    const card = {
      index: index,
      typeKey: typeKey,
      cfg: cfg,
      iconKey: cfg.icon,
      name: '航行补给',
      sub: cfg.sub,
      effectMain: '获得一份航行补给。',
      effectSub: '',
      rows: [],
      note: '',
      star: 0,
      disabled: !claimable
    };

    if (rawType === 'skill') {
      const e = entry('skills', key) || {};
      const desc = text(e.desc, '战技效果尚未载明。');
      const job = e.job === null || e.job === undefined ? '' : String(e.job);
      const hasCost = e.cost !== null && e.cost !== undefined && Number.isFinite(Number(e.cost));
      card.iconKey = 'skill';
      card.name = text(e.name, '未知战技');
      card.effectMain = desc;
      card.sub = '职业技能 · 装备后可在战斗中选择';
      card.rows = [
        { label: '职业限制', value: job ? ('仅' + jobName(job) + '可用') : '无职业限制' },
        { label: '体力消耗', value: hasCost ? (fmt(Math.max(0, Number(e.cost))) + ' 点体力') : '无消耗' }
      ];
      card.note = '占用技能栏，同一技能不可重复装备；施法顺序固定。';
    } else if (rawType === 'trait') {
      const e = entry('traits', key) || {};
      const star = int(src.star, 1, 1, 5);
      const value = traitValue(key, star);
      const desc = text(e.desc, '');
      card.iconKey = 'trait';
      card.name = text(e.name, '未知特质');
      card.star = star;
      card.effectMain = value || desc || '特质效果尚未载明。';
      card.effectSub = value && desc && desc !== value ? desc : '';
      card.sub = '永久特质 · 可合成升星';
      card.rows = [
        {
          label: '特质星级',
          value: starIcons(star, 22) + '<b class="tv-meta-strong">' + star + ' 星</b>',
          html: true
        },
        { label: '效果数值', value: value || desc || '见上方说明' }
      ];
      card.note = '占用一个特质槽；同名同星可合成，最高 5 星。';
    } else if (rawType === 'item') {
      const e = entry('items', key) || {};
      const amount = Math.max(1, Math.floor(num(src.amount, 1)));
      const current = r && r.items && typeof r.items === 'object' ? Math.max(0, Math.floor(num(r.items[key], 0))) : 0;
      card.iconKey = hasOwn.call(ITEM_ICON, key) ? ITEM_ICON[key] : 'item';
      card.name = text(e.name, '未知道具');
      card.effectMain = text(e.desc, '使用后获得对应效果。');
      card.sub = '航行道具 · 收入行囊';
      card.rows = [
        { label: '获得数量', value: amount + ' 件' },
        { label: '当前库存', value: current + ' 件' }
      ];
      card.note = '道具可在允许的时机使用，部分道具会消耗体力。';
    } else if (rawType === 'relic') {
      const e = entry('relics', key) || {};
      const held = Array.isArray(r.relics) && r.relics.some(function (k) { return String(k) === key; });
      card.iconKey = 'relic';
      card.name = text(e.name, '未知遗物');
      card.effectMain = text(e.desc, '遗物效果尚未载明。');
      card.sub = '航海遗物 · 本局永久生效';
      card.rows = [
        { label: '宝物类别', value: '遗物' },
        { label: '持有状态', value: held ? '已持有' : '尚未持有' }
      ];
      card.note = '每件遗物仅可获得一次，效果整局有效。';
    } else if (rawType === 'life') {
      const amount = Math.max(0, Math.floor(num(src.amount, 0)));
      const cur = Math.max(0, num(r.life, 0));
      const cap = Math.max(0, num(r.cap, 0));
      const after = Math.min(cap, cur + amount);
      const gain = Math.max(0, after - cur);
      card.iconKey = 'heart';
      card.name = amount > 0 ? ('总生命最多 +' + amount) : '生命补给';
      card.effectMain = '恢复队伍总生命，最多 +' + amount + ' 点，且不超过生命上限。';
      card.sub = '队伍补给 · 立即结算';
      card.rows = [
        { label: '恢复量', value: '最多 +' + amount + ' 点' },
        { label: '当前总生命', value: fmt(cur) + ' / ' + fmt(cap) },
        { label: '结算后', value: fmt(after) + ' / ' + fmt(cap) + '（本次 +' + fmt(gain) + '）' }
      ];
      card.note = '总生命是整支队伍的共同生命，归零则航程中断。';
    } else if (rawType === 'gems') {
      const amount = Math.max(0, Math.floor(num(src.amount, 0)));
      const cur = Math.max(0, Math.floor(num(r.gems, 0)));
      card.iconKey = 'gems';
      card.name = '航海结晶 ×' + amount;
      card.effectMain = '获得 ' + amount + ' 枚结晶，可在集市兑换稀有物资。';
      card.sub = '稀有货币 · 领取即入账';
      card.rows = [
        { label: '获得数量', value: amount + ' 枚' },
        { label: '当前结晶', value: cur + ' 枚' }
      ];
      card.note = '结晶与金币分开记账，可用于购买稀有商品。';
    } else {
      const amount = Math.max(1, Math.floor(num(src.amount, 1)));
      card.rows = [
        { label: '补给数量', value: amount + ' 份' },
        { label: '领取方式', value: '从票根中择一领取' }
      ];
      card.note = '每次胜利只能撕下一张票根。';
    }
    return card;
  }

  function ticketHTML(card) {
    const badgeIndex = String(card.index + 1).padStart(2, '0');
    const rows = card.rows.map(function (row) {
      const valueHtml = row.html ? row.value : esc(row.value);
      return '<span class="tv-meta-row"><span class="tv-meta-label">' + esc(row.label) + '</span>' +
        '<span class="tv-meta-value">' + valueHtml + '</span></span>';
    }).join('');
    const longClass = card.effectMain.length + card.effectSub.length > 52 ? ' is-long' : '';
    const subEffect = card.effectSub
      ? '<span class="tv-ticket-sub-effect">' + esc(card.effectSub) + '</span>'
      : '';
    const tilt = card.index % 2 === 0 ? '-0.7deg' : '0.6deg';
    return '<div class="tv-ticket-float" style="--i:' + card.index + ';--tilt:' + tilt + ';">' +
      '<button type="button" class="tv-ticket tv-ticket--' + card.typeKey + '" data-action="claim" data-index="' + card.index + '"' +
      (card.disabled ? ' disabled' : '') + ' aria-label="' + esc('领取 ' + card.name) + '">' +
      '<span class="tv-ticket-inner">' +
      '<span class="tv-ticket-stub">' +
      '<span class="tv-ticket-kind">' + icon(card.iconKey, 22) + '<span>' + esc(card.cfg.label) + '</span></span>' +
      '<span class="tv-ticket-no">票根 ' + badgeIndex + '</span>' +
      '</span>' +
      '<span class="tv-ticket-perf" aria-hidden="true"></span>' +
      '<span class="tv-ticket-emblem">' + icon(card.iconKey, 42) + '</span>' +
      '<span class="tv-ticket-body">' +
      '<span class="tv-ticket-name">' + esc(card.name) + '</span>' +
      '<span class="tv-ticket-subtitle">' + esc(card.sub) + '</span>' +
      '<span class="tv-ticket-effect' + longClass + '"><span class="tv-effect-main">' + esc(card.effectMain) + '</span>' + subEffect + '</span>' +
      '<span class="tv-ticket-meta">' + rows + '</span>' +
      '<span class="tv-ticket-note">' + esc(card.note) + '</span>' +
      '</span>' +
      '<span class="tv-ticket-foot"><span>' + (card.disabled ? '暂不可领取' : '领取此件战利品') + '</span>' + icon('arrow', 24) + '</span>' +
      '</span>' +
      '</button>' +
      '</div>';
  }

  function renderLootView(root, a, r) {
    const last = r.last && typeof r.last === 'object' ? r.last : null;
    const isWin = last ? last.win !== false : true;
    const stage = Math.max(1, Math.floor(num(last && last.stage, num(r.stage, 1))));
    const name = clearName(last && last.name);
    const lost = Math.max(0, Math.floor(num(last && last.lost, 0)));
    const turns = Math.max(0, Math.floor(num(last && last.turns, 0)));
    const cost = Math.max(0, num(last && last.cost, 0));
    const bonus = last ? text(last.bonus, '') : '';
    const notice = text(r.notice, '');
    const entryNotice = notice.indexOf('入场补给') === 0 ? notice : '';
    const life = Math.max(0, num(r.life, 0));
    const cap = Math.max(0, num(r.cap, 0));
    const lifePct = cap > 0 ? clamp(life / cap * 100, 0, 100) : 0;
    const offers = Array.isArray(r.offers) ? r.offers : [];
    const claimable = isWin && offers.length > 0;
    const cards = offers.map(function (offer, index) {
      return buildOfferCard(offer, index, r, claimable);
    });

    const topTip = cards.length === 3
      ? '三件战利品 · 仅可领取一件'
      : (cards.length > 0 ? (cards.length + ' 件战利品 · 仅可领取一件') : '暂无可领战利品');
    const title = isWin ? '胜利归来，挑选战利品' : '战斗结算';
    const stamp = isWin ? '胜利' : '未胜';
    const factsLine = (isWin ? '战斗胜利' : '战斗未胜') + ' · ' +
      (lost > 0 ? ('阵亡 ' + lost + ' 人') : '无人阵亡') + ' · ' + turns + ' 回合';
    const bonusText = bonus || entryNotice || '无';
    const costText = cost > 0 ? '-' + fmt(cost) : '0';
    const stageHtml = cards.length
      ? '<div class="tv-ticket-stage" style="--count:' + cards.length + ';">' + cards.map(ticketHTML).join('') + '</div>'
      : '<div class="tv-loot-empty">' + icon('bag', 52) + '<h2>没有可领取的战利品</h2><p>' +
        (isWin ? '本轮奖励已结算完毕。' : '本场未能获胜，整顿队伍后再战。') + '</p></div>';
    const defaultMsg = claimable
      ? '悬停查看票根，点击其中一张撕下领取。'
      : (isWin ? '当前没有可领取的战利品。' : '本场未获胜，暂无战利品可领。');

    root.innerHTML = '<div class="tv-screen tv-loot">' +
      '<div class="tv-loot-sky" aria-hidden="true"><span class="tv-loot-sun"></span><span class="tv-loot-rays"></span><span class="tv-loot-sea"></span></div>' +
      '<div class="tv-loot-ribbon tv-loot-ribbon--a" aria-hidden="true"></div>' +
      '<div class="tv-loot-ribbon tv-loot-ribbon--b" aria-hidden="true"></div>' +
      '<header class="tv-loot-head">' +
      '<div class="tv-loot-top">' +
      '<div><p class="tv-kicker">风铳旅团 · 战利品结算</p><h1 class="tv-loot-title">' + esc(title) + '</h1></div>' +
      '<p class="tv-loot-tip">' + icon('bag', 20) + '<span>' + esc(topTip) + '</span></p>' +
      '</div>' +
      '<div class="tv-loot-band">' +
      '<div class="tv-loot-band-inner">' +
      '<div class="tv-result-stamp ' + (isWin ? 'is-win' : 'is-loss') + '">' + icon(isWin ? 'check' : 'cross', 22) + '<span>' + esc(stamp) + '</span></div>' +
      '<div class="tv-result-facts"><span class="tv-fact-main">第 ' + esc(stage) + ' 战 · ' + esc(name) + '</span><span>' + esc(factsLine) + '</span></div>' +
      '<div class="tv-result-life">' +
      '<div class="tv-result-life-label">' + icon('heart', 18) + '<span>总生命结算</span></div>' +
      '<div class="tv-life-flow"><b class="tv-life-cost">' + esc(costText) + '</b><span class="tv-flow-arrow">→</span><strong>' + esc(fmt(life)) + '</strong><em>/ ' + esc(fmt(cap)) + '</em></div>' +
      '<div class="tv-result-life-bar"><i style="width:' + round1(lifePct) + '%"></i></div>' +
      '</div>' +
      '<div class="tv-result-bonus"><span class="tv-result-bonus-cap">额外奖励</span><b class="tv-result-bonus-val">' + esc(bonusText) + '</b></div>' +
      '</div>' +
      '</div>' +
      '</header>' +
      '<main class="tv-loot-stage-wrap">' + stageHtml + '</main>' +
      '<footer class="tv-loot-foot">' +
      '<p class="tv-loot-msg" id="tv-loot-msg" role="status">' + esc(defaultMsg) + '</p>' +
      '<span class="tv-loot-mark">' + icon('wings', 20) + ' 风铳旅团 · 战利品票根</span>' +
      '</footer>' +
      '</div>';

    let busy = false;

    function onClick(e) {
      if (busy) return;
      const target = e.target && typeof e.target.closest === 'function' ? e.target : null;
      if (!target) return;
      const btn = target.closest('[data-action="claim"]');
      if (!btn || !root.contains(btn) || btn.disabled) return;
      const idx = int(btn.getAttribute('data-index'), -1, 0, 9999);
      if (idx < 0 || idx >= cards.length) return;
      busy = true;
      const reason = failReason(callRun('claim', r, idx));
      if (reason) {
        busy = false;
        setMsgText(root, '#tv-loot-msg', reason, true);
        callToast(a, reason);
        callAudio(a, 'loss');
        return;
      }
      callAudio(a, 'coin');
      doSave(a);
      navigate(a, 'run');
    }

    root.addEventListener('click', onClick);
    return function cleanup() {
      root.removeEventListener('click', onClick);
    };
  }

  /* ---------- 通关庆典画面 ---------- */

  function confettiHTML() {
    const colors = ['#ffbf39', '#cc4438', '#6fead4', '#fff7dd', '#f58a4b', '#037e85'];
    let html = '';
    for (let i = 0; i < 24; i += 1) {
      const left = (i * 37 + 11) % 100;
      const delay = ((i * 17) % 40) / 10;
      const dur = 5 + ((i * 13) % 35) / 10;
      const rot = (i * 47) % 360;
      const col = colors[i % colors.length];
      const cw = 10 + (i % 3) * 4;
      const ch = 16 + (i % 4) * 4;
      const radius = i % 5 === 0 ? '50%' : '2px';
      const drift = i % 2 === 0 ? 46 + (i % 4) * 12 : -(42 + (i % 5) * 10);
      html += '<i class="tv-confetti" style="left:' + left + '%;--cd:' + delay + 's;--cdur:' + dur +
        's;--cr:' + rot + 'deg;--cw:' + cw + 'px;--ch:' + ch + 'px;--cc:' + col + ';--cbr:' + radius +
        ';--cdx:' + drift + 'px"></i>';
    }
    return html;
  }

  function heroHTML(a, p, index) {
    const info = memberInfo(p);
    const jobText = info.card ? (jobName(info.job) + ' · ' + info.star + ' 星') : '空职白板炮';
    const skillsText = info.skills.length ? info.skills.join(' / ') : '未装备';
    const traitsText = info.traits.length
      ? info.traits.map(function (t) { return t.name + ' ' + t.star + '星'; }).join(' · ')
      : '未装备';
    const starHtml = info.card
      ? starIcons(info.star, 16)
      : '<span class="tv-hero-nocard">暂无职业卡</span>';
    const heroClass = index === 1 ? 'tv-hero tv-hero--1' : 'tv-hero';
    return '<article class="' + heroClass + '">' +
      '<div class="tv-hero-frame">' +
      '<span class="tv-hero-ribbon">' + icon(jobIcon(info.job), 20) + '<span>' + esc(jobName(info.job)) + '</span></span>' +
      portrait(a, info, 'normal', 'tv-hero-img') +
      '</div>' +
      '<div class="tv-hero-plate">' +
      '<div class="tv-hero-name"><b>' + esc(info.name) + '</b>' + starHtml + '</div>' +
      '<p class="tv-hero-job">' + esc(jobText) + '</p>' +
      '<p class="tv-hero-line" title="' + esc('技能：' + skillsText) + '"><span>技能</span>' + esc(skillsText) + '</p>' +
      '<p class="tv-hero-line" title="' + esc('特质：' + traitsText) + '"><span>特质</span>' + esc(traitsText) + '</p>' +
      '</div>' +
      '</article>';
  }

  function lineupRowHTML(a, p, index) {
    const info = memberInfo(p);
    const jobText = info.card ? (jobName(info.job) + ' · ' + info.star + ' 星') : '空职白板炮';
    return '<li class="tv-lineup-row">' +
      '<span class="tv-lineup-no">' + (index + 1) + '</span>' +
      '<span class="tv-lineup-face">' + portrait(a, info, 'face', 'tv-lineup-img') + '</span>' +
      '<span class="tv-lineup-text"><b>' + esc(info.name) + '</b><em>' + esc(jobText) + '</em></span>' +
      '</li>';
  }

  function renderClearView(root, a, r) {
    const score = Math.max(0, num(r.score, 0));
    const bestState = syncBest(a, score);
    const members = (Array.isArray(r.team) ? r.team.filter(function (p) { return p && typeof p === 'object'; }) : []).slice(0, 3);
    const heroesHtml = members.map(function (p, index) { return heroHTML(a, p, index); }).join('');
    const lineupHtml = members.map(function (p, index) { return lineupRowHTML(a, p, index); }).join('');
    const wins = Math.max(0, num(r.wins, 0));
    const life = Math.max(0, num(r.life, 0));
    const cap = Math.max(0, num(r.cap, 0));
    const gold = Math.max(0, num(r.gold, 0));
    const gems = Math.max(0, num(r.gems, 0));
    const scoreBadge = bestState.isNew
      ? '<em class="tv-record-badge">新纪录</em>'
      : (score > 0 && score === bestState.best ? '<em class="tv-record-tie">追平最佳</em>' : '');

    root.innerHTML = '<div class="tv-screen tv-clear">' +
      '<div class="tv-clear-sky" aria-hidden="true"><span class="tv-clear-sun"></span><span class="tv-clear-rays"></span><span class="tv-clear-sea"></span></div>' +
      '<div class="tv-clear-confetti" aria-hidden="true">' + confettiHTML() + '</div>' +
      '<header class="tv-clear-head">' +
      '<p class="tv-kicker">风铳旅团 · 远洋航程圆满</p>' +
      '<h1>通关凯旋！</h1>' +
      '<p class="tv-clear-sub">六段航线尽数打通，白翼与珊瑚旗在海风中欢庆胜利。</p>' +
      '</header>' +
      '<main class="tv-clear-main">' +
      '<section class="tv-clear-heroes" aria-label="出征阵容立绘">' +
      (heroesHtml || '<div class="tv-team-empty">队伍立绘暂缺。</div>') +
      '</section>' +
      '<aside class="tv-clear-sheet" aria-label="战果总览">' +
      '<div class="tv-clear-sheet-inner">' +
      '<div class="tv-clear-sheet-head"><p class="tv-kicker">航海日志</p><h2>战果总览</h2></div>' +
      '<div class="tv-clear-score"><span class="tv-clear-score-label">本次航程得分</span>' +
      '<div class="tv-clear-score-line"><strong>' + esc(fmt(score)) + '</strong>' + scoreBadge + '</div></div>' +
      '<div class="tv-clear-best"><span>历史最高分</span><b>' + esc(fmt(bestState.best)) + '</b></div>' +
      '<div class="tv-clear-stats">' +
      '<div><span>' + icon('trophy', 18) + ' 胜场</span><b>' + esc(fmt(wins)) + '</b></div>' +
      '<div><span>' + icon('heart', 18) + ' 总生命</span><b>' + esc(fmt(life)) + ' / ' + esc(fmt(cap)) + '</b></div>' +
      '<div><span>' + icon('gold', 18) + ' 金币</span><b>' + esc(fmt(gold)) + '</b></div>' +
      '<div><span>' + icon('gems', 18) + ' 结晶</span><b>' + esc(fmt(gems)) + '</b></div>' +
      '</div>' +
      '<div class="tv-clear-seal" aria-hidden="true"><span class="tv-clear-seal-ring">' +
      icon('wings', 38) + '<b>航程通关</b><em>远洋纪念</em></span></div>' +
      '<div class="tv-clear-lineup"><p class="tv-clear-lineup-title">出征阵容</p><ul>' +
      (lineupHtml || '<li class="tv-lineup-row">暂无队员记录</li>') +
      '</ul></div>' +
      '</div>' +
      '</aside>' +
      '</main>' +
      '<footer class="tv-clear-actions">' +
      '<p class="tv-clear-msg" id="tv-clear-msg" role="status">' +
      '继续无尽可迎战更强航段；完成航行则为本程收官。' +
      '</p>' +
      '<div class="tv-clear-btns">' +
      '<div class="tv-act-frame tv-act-frame--hot"><button type="button" class="tv-act-btn" data-action="endless">' +
      icon('wings', 24) + '<span>继续无尽航程</span></button></div>' +
      '<div class="tv-act-frame"><button type="button" class="tv-act-btn" data-action="retire">' +
      icon('flag', 22) + '<span>完成航行</span></button></div>' +
      '</div>' +
      '</footer>' +
      '</div>';

    let busy = false;

    function onClick(e) {
      if (busy) return;
      const target = e.target && typeof e.target.closest === 'function' ? e.target : null;
      if (!target) return;
      const btn = target.closest('[data-action]');
      if (!btn || !root.contains(btn) || btn.disabled) return;
      const action = btn.getAttribute('data-action');
      if (action !== 'endless' && action !== 'retire') return;
      busy = true;
      const method = action === 'endless' ? 'endless' : 'retire';
      const reason = failReason(callRun(method, r));
      if (reason) {
        busy = false;
        setMsgText(root, '#tv-clear-msg', reason, true);
        callToast(a, reason);
        callAudio(a, 'loss');
        return;
      }
      callAudio(a, action === 'endless' ? 'choose' : 'win');
      doSave(a);
      navigate(a, 'run');
    }

    root.addEventListener('click', onClick);
    if (bestState.changed) doSave(a);
    return function cleanup() {
      root.removeEventListener('click', onClick);
    };
  }

  /* ---------- 终章画面 ---------- */

  function renderEndView(root, a, r) {
    const score = Math.max(0, num(r.score, 0));
    const bestState = syncBest(a, score);
    const rawLife = num(r.life, 0);
    const exhausted = rawLife <= 0;
    const life = Math.max(0, rawLife);
    const cap = Math.max(0, num(r.cap, 0));
    const members = Array.isArray(r.team) ? r.team.filter(function (p) { return p && typeof p === 'object'; }) : [];
    const totalMembers = members.length || 3;
    const alive = exhausted ? 0 : totalMembers;
    const stage = Math.max(1, Math.floor(num(r.stage, 1)));
    const wins = Math.max(0, num(r.wins, 0));
    const gold = Math.max(0, num(r.gold, 0));
    const gems = Math.max(0, num(r.gems, 0));
    const modeClass = exhausted ? 'tv-end--lost' : 'tv-end--win';
    const title = exhausted ? '航程中断' : '凯旋归航';
    const statusLabel = exhausted ? '生命耗尽' : '凯旋';
    const resultLabel = exhausted ? '生命耗尽' : '凯旋完成';
    const subtitle = exhausted
      ? (r.endless ? '无尽风浪吞没了最后一点生命，风铳旅团在无名海域抛锚。' : '总生命耗尽，风铳旅团在归航之前折翼。')
      : (r.endless ? '穿越无尽风浪，风铳旅团满载荣耀归航。' : '远洋航程圆满完成，白翼与珊瑚旗一同归港。');
    const crewTitle = exhausted ? '队伍状态：全队力竭' : '队伍状态：全员生还';
    const badge = bestState.isNew
      ? '<em class="tv-record-badge">新纪录</em>'
      : (score > 0 && score === bestState.best ? '<em class="tv-record-tie">追平最佳</em>' : '');

    const crewHtml = members.map(function (p) {
      const info = memberInfo(p);
      const stateText = exhausted ? '失联' : '生还';
      const stateIcon = exhausted ? icon('cross', 15) : icon('check', 15);
      return '<div class="tv-end-crew-member' + (exhausted ? ' is-lost' : '') + '">' +
        '<span class="tv-end-crew-face">' + portrait(a, info, 'face', 'tv-end-crew-img') + '</span>' +
        '<span class="tv-end-crew-text"><b>' + esc(info.name) + '</b>' +
        '<em class="tv-end-crew-badge">' + stateIcon + stateText + '</em></span>' +
        '</div>';
    }).join('');

    root.innerHTML = '<div class="tv-screen tv-end ' + modeClass + '">' +
      '<img class="tv-scene-bg" src="art/route.webp" alt="" draggable="false">' +
      '<div class="tv-end-wash" aria-hidden="true"></div>' +
      '<span class="tv-end-sun" aria-hidden="true"></span>' +
      '<main class="tv-end-main">' +
      '<section class="tv-end-story">' +
      '<p class="tv-kicker">风铳旅团 · 航程终章</p>' +
      '<div class="tv-end-status-row"><span class="tv-end-seal">' + icon(exhausted ? 'skull' : 'wings', 23) + '<span>' + esc(statusLabel) + '</span></span></div>' +
      '<h1 class="tv-end-title">' + esc(title) + '</h1>' +
      '<p class="tv-end-sub">' + esc(subtitle) + '</p>' +
      '<div class="tv-end-crew-wrap">' +
      '<p class="tv-end-crew-title">' + esc(crewTitle) + '</p>' +
      '<div class="tv-end-crew">' + (crewHtml || '<span class="tv-end-crew-empty">暂无队员记录</span>') + '</div>' +
      '</div>' +
      '</section>' +
      '<aside class="tv-end-ledger" aria-label="航行记录">' +
      '<div class="tv-end-ledger-inner">' +
      '<div class="tv-end-ledger-head"><p class="tv-kicker">航行记录</p><h2>最终战报</h2></div>' +
      '<div class="tv-end-score-row">' +
      '<span class="tv-end-score-label">本次航程得分</span>' +
      '<div class="tv-end-score-line"><strong class="tv-end-score">' + esc(fmt(score)) + '</strong>' + badge + '</div>' +
      '<span class="tv-end-best">历史最高分 <b>' + esc(fmt(bestState.best)) + '</b></span>' +
      '</div>' +
      '<dl class="tv-end-facts">' +
      '<div><dt>航程结果</dt><dd class="' + (exhausted ? 'is-lost' : 'is-win') + '">' + esc(resultLabel) + '</dd></div>' +
      '<div><dt>存活人数</dt><dd>' + alive + ' / ' + totalMembers + ' 人</dd></div>' +
      '<div><dt>剩余总生命</dt><dd>' + esc(fmt(exhausted ? 0 : life)) + ' / ' + esc(fmt(cap)) + '</dd></div>' +
      '<div><dt>航行进度</dt><dd>第 ' + esc(fmt(stage)) + ' 战 · ' + esc(fmt(wins)) + ' 胜</dd></div>' +
      '<div><dt>航行财宝</dt><dd>' + esc(fmt(gold)) + ' 金币 · ' + esc(fmt(gems)) + ' 结晶</dd></div>' +
      '</dl>' +
      '<div class="tv-end-btns">' +
      '<div class="tv-act-frame tv-act-frame--hot"><button type="button" class="tv-act-btn" data-action="new">' +
      icon('play', 24) + '<span>新航程</span></button></div>' +
      '<div class="tv-act-frame"><button type="button" class="tv-act-btn" data-action="home">' +
      icon('map', 22) + '<span>返回主页</span></button></div>' +
      '</div>' +
      '</div>' +
      '</aside>' +
      '</main>' +
      '</div>';

    let busy = false;

    function onClick(e) {
      if (busy) return;
      const target = e.target && typeof e.target.closest === 'function' ? e.target : null;
      if (!target) return;
      const btn = target.closest('[data-action]');
      if (!btn || !root.contains(btn)) return;
      const action = btn.getAttribute('data-action');
      if (action !== 'new' && action !== 'home') return;
      busy = true;
      callAudio(a, 'tap');
      doSave(a);
      navigate(a, action === 'new' ? 'select' : 'home');
    }

    root.addEventListener('click', onClick);
    if (bestState.changed) doSave(a);
    return function cleanup() {
      root.removeEventListener('click', onClick);
    };
  }

  /* ---------- 无航程回退画面 ---------- */

  function renderMissingView(root, a, step) {
    const needStep = step ? '当前阶段不在可出航画面中。' : '请从主页开启一段新的远洋航程。';
    root.innerHTML = '<div class="tv-screen tv-empty-screen">' +
      '<div class="tv-empty-panel">' +
      '<p class="tv-kicker">风铳旅团 · 航线图</p>' +
      '<h1>暂无进行中的航程</h1>' +
      '<p class="tv-empty-text">' + esc(needStep) + '</p>' +
      '<div class="tv-empty-actions">' +
      '<div class="tv-act-frame tv-act-frame--hot"><button type="button" class="tv-act-btn" data-action="home">' +
      icon('map', 22) + '<span>返回主页</span></button></div>' +
      '</div>' +
      '</div>' +
      '</div>';

    function onClick(e) {
      const target = e.target && typeof e.target.closest === 'function' ? e.target : null;
      if (!target) return;
      const btn = target.closest('[data-action="home"]');
      if (!btn || !root.contains(btn)) return;
      callAudio(a, 'tap');
      doSave(a);
      navigate(a, 'home');
    }

    root.addEventListener('click', onClick);
    return function cleanup() {
      root.removeEventListener('click', onClick);
    };
  }

  /* ---------- 模块入口 ---------- */

  /**
   * 挂载《风铳旅团》航线、战利品、通关庆典与终章画面。
   * @param {Element} root 当前 .screen 元素
   * @param {Object} a 控制器对象
   * @returns {Function} 清理函数
   */
  function mount(root, a) {
    if (!root) return function () {};
    const api = a || {};
    const r = api.r && typeof api.r === 'object' ? api.r : null;
    const step = r ? r.step : '';

    root.classList.add('tv-host');
    for (let i = 0; i < STEP_CLASSES.length; i += 1) root.classList.remove(STEP_CLASSES[i]);

    let innerCleanup = null;
    if (!r) {
      root.classList.add('tv-step-empty');
      innerCleanup = renderMissingView(root, api, '');
    } else if (step === 'route') {
      root.classList.add('tv-step-route');
      innerCleanup = renderRouteView(root, api, r);
    } else if (step === 'loot') {
      root.classList.add('tv-step-loot');
      innerCleanup = renderLootView(root, api, r);
    } else if (step === 'clear') {
      root.classList.add('tv-step-clear');
      innerCleanup = renderClearView(root, api, r);
    } else if (step === 'end') {
      root.classList.add('tv-step-end');
      innerCleanup = renderEndView(root, api, r);
    } else {
      root.classList.add('tv-step-empty');
      innerCleanup = renderMissingView(root, api, step || 'none');
    }
    const firstNode = root.firstElementChild;

    return function cleanup() {
      if (typeof innerCleanup === 'function') {
        try { innerCleanup(); } catch (err) { /* 清理不应阻断切屏 */ }
      }
      root.classList.remove('tv-host');
      for (let i = 0; i < STEP_CLASSES.length; i += 1) root.classList.remove(STEP_CLASSES[i]);
      if (firstNode && firstNode.parentNode === root) root.innerHTML = '';
    };
  }

  W.Travel = { mount: mount };
})();
