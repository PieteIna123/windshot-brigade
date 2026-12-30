(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const DRAG_THRESHOLD = 6;
  const CLICK_GUARD_MS = 160;
  const bodyLocks = typeof WeakMap === 'function' ? new WeakMap() : null;

  function isObj(x) {
    return x !== null && typeof x === 'object' && !Array.isArray(x);
  }

  function isInt(x) {
    return typeof x === 'number' && Number.isFinite(x) && Math.floor(x) === x;
  }

  function own(o, k) {
    return Object.prototype.hasOwnProperty.call(o, k);
  }

  function cloneRunState(r) {
    const w = Object.assign({}, r);
    if (Array.isArray(r.team)) {
      w.team = r.team.map(function (p) {
        if (!p || typeof p !== 'object') return p;
        const np = Object.assign({}, p);
        np.skills = Array.isArray(p.skills) ? p.skills.slice() : p.skills;
        np.traits = Array.isArray(p.traits) ? p.traits.slice() : p.traits;
        return np;
      });
    } else {
      w.team = r.team;
    }
    w.skills = Array.isArray(r.skills) ? r.skills.slice() : r.skills;
    w.traits = Array.isArray(r.traits) ? r.traits.slice() : r.traits;
    return w;
  }

  function sameArray(a, b) {
    if (a === b) return true;
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function isValidSkillArray(arr) {
    if (!Array.isArray(arr) || arr.length > 3) return false;
    for (let i = 0; i < arr.length; i++) {
      if (!own(arr, i) || typeof arr[i] !== 'string' || !arr[i]) return false;
    }
    return true;
  }

  function isValidTraitArray(arr) {
    if (!Array.isArray(arr)) return false;
    for (let i = 0; i < arr.length; i++) {
      if (!own(arr, i)) return false;
      const t = arr[i];
      if (!isObj(t) || typeof t.key !== 'string' || !t.key) return false;
      if (!isInt(t.star) || t.star < 1 || t.star > 5) return false;
    }
    return true;
  }

  function traitMergePossible(traits, key, star) {
    if (!Array.isArray(traits) || typeof key !== 'string' || !key) return false;
    if (!isInt(star) || star < 1 || star >= 5) return false;
    let count = 0;
    for (let i = 0; i < traits.length; i++) {
      const t = traits[i];
      if (isObj(t) && t.key === key && t.star === star) count++;
    }
    return count >= 2;
  }

  function traitMergeFinalStar(traits, key, star) {
    if (!Array.isArray(traits) || typeof key !== 'string' || !key) return star;
    if (!isInt(star) || star < 1 || star >= 5) return star;
    const counts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < traits.length; i++) {
      const t = traits[i];
      if (isObj(t) && t.key === key && isInt(t.star) && t.star >= 1 && t.star <= 5) {
        counts[t.star]++;
      }
    }
    counts[star]++;
    let finalStar = star;
    for (let s = star; s < 5; s++) {
      while (counts[s] >= 3) {
        counts[s] -= 3;
        counts[s + 1]++;
        finalStar = s + 1;
      }
    }
    return finalStar > star ? finalStar : Math.min(5, star + 1);
  }

  function traitListSignature(traits) {
    if (!Array.isArray(traits)) return '';
    const parts = [];
    for (let i = 0; i < traits.length; i++) {
      const t = traits[i];
      if (!isObj(t)) parts.push('');
      else parts.push(String(t.key) + ':' + String(t.star));
    }
    return parts.join('|');
  }

  function dataName(group, key) {
    const D = W.D;
    if (isObj(D) && isObj(D[group])) {
      const info = D[group][key];
      if (isObj(info) && info.name !== undefined && info.name !== null && String(info.name)) {
        return String(info.name);
      }
    }
    return key === null || key === undefined || String(key) === '' ? '未知' : String(key);
  }

  function skillName(key) {
    return dataName('skills', key);
  }

  function traitName(key) {
    return dataName('traits', key);
  }

  function roleName(p, i) {
    if (p && p.name !== undefined && p.name !== null && String(p.name).trim()) return String(p.name);
    return '队员' + (Number(i) + 1);
  }

  function errPlan(msg) {
    let text = msg === null || msg === undefined || String(msg) === '' ? '无法放置' : String(msg);
    if (text === '技能与当前职业不符') text = '职业不符：技能与当前职业不符';
    else if (text === '该队员已装备此技能') text = '重复：该队员已装备此技能';
    else if (text === '技能槽已满') text = '技能槽已满：未指定替换槽位时不能放入';
    else if (text === '特质槽已满') text = '特质槽已满：请指定要销毁替换的特质槽';
    else if (text === '该队员未装备职业卡') text = '未装备职业卡：该队员当前为空职业';
    return { status: 'error', error: text, tip: '无法放置：' + text };
  }

  function copySource(s) {
    if (!s) return null;
    return {
      type: s.type,
      kind: s.kind,
      bag: s.bag,
      i: s.i,
      slot: s.slot,
      key: s.key,
      star: s.star,
      job: s.job,
      el: s.el,
      layer: s.layer
    };
  }

  function sameSourceSnapshot(a, b) {
    if (!a || !b) return false;
    if (a.type !== b.type || a.kind !== b.kind || a.el !== b.el || a.layer !== b.layer) return false;
    if (a.type === 'bag-skill') return a.bag === b.bag && a.key === b.key;
    if (a.type === 'bag-trait') return a.bag === b.bag && a.key === b.key && a.star === b.star;
    if (a.type === 'equipped-skill') {
      return a.i === b.i && a.slot === b.slot && a.key === b.key && a.job === b.job;
    }
    return false;
  }

  function acquireBodyLock(doc) {
    const body = doc && doc.body;
    if (!body || !body.classList) return null;
    if (bodyLocks) {
      const n = bodyLocks.get(body) || 0;
      if (n === 0) body.classList.add('wg-dragging');
      bodyLocks.set(body, n + 1);
    } else {
      body.classList.add('wg-dragging');
    }
    return body;
  }

  function releaseBodyLock(body) {
    if (!body || !body.classList) return;
    if (bodyLocks) {
      const n = bodyLocks.get(body) || 0;
      if (n <= 1) {
        bodyLocks.delete(body);
        body.classList.remove('wg-dragging');
      } else {
        bodyLocks.set(body, n - 1);
      }
    } else {
      body.classList.remove('wg-dragging');
    }
  }

  function intAttr(el, name) {
    if (!el || typeof el.getAttribute !== 'function') return null;
    const raw = el.getAttribute(name);
    if (raw === null || raw === undefined) return null;
    const text = String(raw).trim();
    if (!/^-?\d+$/.test(text)) return null;
    const n = Number(text);
    return Number.isSafeInteger(n) ? n : null;
  }

  function eventPid(ev) {
    if (ev && typeof ev.pointerId === 'number' && Number.isFinite(ev.pointerId)) return ev.pointerId;
    return 0;
  }

  function matchesPid(ev, pid) {
    if (!ev || typeof ev.pointerId !== 'number' || !Number.isFinite(ev.pointerId)) return true;
    if (ev.pointerId === pid) return true;
    return ev.pointerId === 0 || pid === 0;
  }

  function eventCoord(value, fallback) {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  }

  function eventElement(target) {
    if (!target) return null;
    if (target.nodeType === 1) return target;
    if (target.parentElement && target.parentElement.nodeType === 1) return target.parentElement;
    if (target.parentNode && target.parentNode.nodeType === 1) return target.parentNode;
    return null;
  }

  function parseScaleFromTransform(text) {
    if (!text || typeof text !== 'string' || text === 'none') return 1;
    let scale = 1;
    let found = false;
    const mat = text.match(/\bmatrix\(([^)]+)\)/i);
    if (mat) {
      const p = mat[1].split(',');
      const a = parseFloat(p[0]);
      const b = parseFloat(p[1]);
      if (Number.isFinite(a) && Number.isFinite(b)) {
        const v = Math.sqrt(a * a + b * b);
        if (Number.isFinite(v) && v > 0) {
          scale *= v;
          found = true;
        }
      }
    }
    const mat3 = text.match(/\bmatrix3d\(([^)]+)\)/i);
    if (mat3) {
      const p = mat3[1].split(',');
      const a = parseFloat(p[0]);
      const b = parseFloat(p[1]);
      if (Number.isFinite(a) && Number.isFinite(b)) {
        const v = Math.sqrt(a * a + b * b);
        if (Number.isFinite(v) && v > 0) {
          scale *= v;
          found = true;
        }
      }
    }
    const re = /\bscale(?:X|Y|Z)?\(([^)]+)\)/gi;
    let m;
    while ((m = re.exec(text))) {
      const fn = m[0].slice(0, m[0].indexOf('(')).toLowerCase();
      const parts = m[1].split(',');
      const first = parseFloat(parts[0]);
      const second = parts.length > 1 ? parseFloat(parts[1]) : first;
      let v = 1;
      if (fn === 'scalex') v = first;
      else if (fn === 'scaley' || fn === 'scalez') v = second;
      else v = first;
      if (Number.isFinite(v) && v > 0) {
        scale *= v;
        found = true;
      }
    }
    return found && Number.isFinite(scale) && scale > 0 ? scale : 1;
  }

  function mount(root, options) {
    function inactiveCleanup() {}
    inactiveCleanup.active = function () { return false; };
    if (!root || root.nodeType !== 1) return inactiveCleanup;

    const opts = options && typeof options === 'object' ? options : {};
    const doc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
    const win = (doc && doc.defaultView) || (typeof window !== 'undefined' ? window : null);
    const evTarget = win || doc;
    const api = opts.a && typeof opts.a === 'object' ? opts.a : null;

    let disposed = false;
    let gesture = null;
    let clickGuard = null;
    let observer = null;
    let confirmToken = 0;

    function getRunSafe() {
      try {
        return typeof opts.getRun === 'function' ? opts.getRun() : null;
      } catch (e) {
        return null;
      }
    }

    function canDragNow() {
      try {
        return typeof opts.canDrag === 'function' ? !!opts.canDrag() : true;
      } catch (e) {
        return false;
      }
    }

    function pausedNow() {
      try {
        return !!(api && typeof api.paused === 'function' && api.paused());
      } catch (e) {
        return true;
      }
    }

    function baseStateOk(r) {
      return !!r && typeof r === 'object' && Array.isArray(r.team) &&
        (r.step === 'plan' || r.step === 'camp') && !r.pending;
    }

    function usableNow() {
      if (disposed) return false;
      if (pausedNow()) return false;
      if (!canDragNow()) return false;
      return baseStateOk(getRunSafe());
    }

    function toast(text) {
      try {
        if (api && typeof api.toast === 'function') api.toast(String(text));
      } catch (e) {
        // 提示失败不影响当前交互。
      }
    }

    function notify(index, msg) {
      try {
        if (typeof opts.onChange === 'function') {
          opts.onChange(index, msg);
          return;
        }
      } catch (e) {
        toast('整备已更新，但界面刷新失败');
        return;
      }
      toast(msg);
    }

    function isInRoot(el) {
      return !!(el && el.nodeType === 1 && (el === root || root.contains(el)));
    }

    function layerOf(el) {
      if (!el || el.nodeType !== 1) return null;
      let n = el;
      while (n && n.nodeType === 1) {
        if (n.hasAttribute && n.hasAttribute('data-drag-layer')) return n;
        if (n === root) break;
        n = n.parentNode;
      }
      n = root.parentNode;
      while (n && n.nodeType === 1) {
        if (n.hasAttribute && n.hasAttribute('data-drag-layer')) return n;
        n = n.parentNode;
      }
      return null;
    }

    function layerScopeActive() {
      if (root.hasAttribute && root.hasAttribute('data-drag-layer')) return true;
      return !!(root.querySelector && root.querySelector('[data-drag-layer]'));
    }

    function layerAllowed(layer) {
      if (!layerScopeActive()) return true;
      if (!layer) return false;
      return layer === root || root.contains(layer);
    }

    function elementInAllowedScope(el) {
      if (!isInRoot(el)) return false;
      const layer = layerOf(el);
      return layerAllowed(layer);
    }

    function pageScopeForLayer(layer) {
      if (layer && layer !== root && root.contains(layer)) return layer;
      return root;
    }

    function pageSignature(scope) {
      if (!scope || typeof scope.querySelectorAll !== 'function') return '';
      const parts = [];
      const attrs = ['data-drag', 'data-drop', 'data-unit', 'data-return', 'data-bag', 'data-i', 'data-slot', 'data-drag-layer'];
      function addNode(n) {
        if (!n || n.nodeType !== 1) return;
        let piece = n.tagName ? String(n.tagName) : '';
        for (let a = 0; a < attrs.length; a++) {
          if (n.hasAttribute && n.hasAttribute(attrs[a])) {
            piece += '|' + attrs[a] + '=' + String(n.getAttribute(attrs[a]));
          }
        }
        parts.push(piece);
      }
      addNode(scope);
      const nodes = scope.querySelectorAll('[data-drag],[data-drop],[data-unit],[data-return],[data-bag],[data-i],[data-slot],[data-drag-layer]');
      for (let i = 0; i < nodes.length; i++) addNode(nodes[i]);
      return parts.join('\n');
    }

    function closestAttrInRoot(el, attr) {
      let n = el;
      while (n && n.nodeType === 1) {
        if (n.hasAttribute && n.hasAttribute(attr)) return n;
        if (n === root) break;
        n = n.parentNode;
      }
      return null;
    }

    function closestDragInRoot(el) {
      let n = el;
      while (n && n.nodeType === 1) {
        if (n.hasAttribute && n.hasAttribute('data-drag')) return n;
        if (n === root) break;
        n = n.parentNode;
      }
      return null;
    }

    function readSourceFromElement(el, r) {
      if (!el || el.nodeType !== 1 || !elementInAllowedScope(el)) return null;
      const dragRaw = el.getAttribute('data-drag');
      const drag = dragRaw === null || dragRaw === undefined ? '' : String(dragRaw).trim();
      if (!drag) return null;
      const layer = layerOf(el);

      if (drag === 'skill' || drag === 'trait') {
        const bag = intAttr(el, 'data-bag');
        if (bag === null || bag < 0) return null;
        if (drag === 'skill') {
          if (!Array.isArray(r.skills) || bag >= r.skills.length) return null;
          const key = r.skills[bag];
          if (typeof key !== 'string' || !key) return null;
          return { type: 'bag-skill', kind: 'skill', bag: bag, el: el, layer: layer, key: key };
        }
        if (!Array.isArray(r.traits) || bag >= r.traits.length) return null;
        const tr = r.traits[bag];
        if (!isObj(tr) || typeof tr.key !== 'string' || !tr.key) return null;
        if (!isInt(tr.star) || tr.star < 1 || tr.star > 5) return null;
        return {
          type: 'bag-trait',
          kind: 'trait',
          bag: bag,
          el: el,
          layer: layer,
          key: tr.key,
          star: tr.star
        };
      }

      if (drag === 'equipped') {
        let dropEl = el;
        if (!dropEl.hasAttribute('data-drop')) dropEl = closestAttrInRoot(el, 'data-drop');
        if (!dropEl || !dropEl.hasAttribute('data-drop')) return null;
        if (String(dropEl.getAttribute('data-drop') || '').trim() !== 'skill') return null;
        if (!elementInAllowedScope(dropEl)) return null;
        if (layerOf(dropEl) !== layer) return null;
        let i = intAttr(el, 'data-i');
        let slot = intAttr(el, 'data-slot');
        if (dropEl !== el) {
          const di = intAttr(dropEl, 'data-i');
          const ds = intAttr(dropEl, 'data-slot');
          if (di === null || ds === null) return null;
          if (i === null) i = di;
          if (slot === null) slot = ds;
          if (di !== i || ds !== slot) return null;
        }
        if (i === null || slot === null || i < 0 || i > 2) return null;
        if (!Array.isArray(r.team) || i >= r.team.length || !isObj(r.team[i])) return null;
        const p = r.team[i];
        if (!isObj(p.card) || typeof p.card.job !== 'string' || !p.card.job) return null;
        if (!Array.isArray(p.skills) || slot < 0 || slot >= p.skills.length) return null;
        const key = p.skills[slot];
        if (typeof key !== 'string' || !key) return null;
        return {
          type: 'equipped-skill',
          kind: 'skill',
          i: i,
          slot: slot,
          el: el,
          layer: layer,
          key: key,
          job: p.card.job
        };
      }

      return null;
    }

    function targetFromNode(n, source) {
      if (!n || n.nodeType !== 1) return null;
      const hasDrop = n.hasAttribute && n.hasAttribute('data-drop');
      const hasUnit = n.hasAttribute && n.hasAttribute('data-unit');
      const hasReturn = n.hasAttribute && n.hasAttribute('data-return');
      if (!hasDrop && !hasUnit && !hasReturn) return null;
      if (!isInRoot(n)) {
        return { kind: 'outside', el: n, layer: null, error: '只能在当前整备界面内拖动' };
      }
      const layer = layerOf(n);
      if (!layerAllowed(layer)) {
        return { kind: 'outside', el: n, layer: layer, error: '弹层打开时只能在当前弹层内拖动' };
      }
      if (layerScopeActive() && source && layer !== source.layer) {
        return { kind: 'outside', el: n, layer: layer, error: '弹层打开时只能在当前弹层内拖动' };
      }
      if (hasDrop) {
        const rawType = n.getAttribute('data-drop');
        const slotType = rawType === null || rawType === undefined ? '' : String(rawType).trim();
        return {
          kind: 'slot',
          slotType: slotType,
          i: intAttr(n, 'data-i'),
          slot: intAttr(n, 'data-slot'),
          el: n,
          layer: layer
        };
      }
      if (hasUnit) {
        return { kind: 'unit', i: intAttr(n, 'data-unit'), el: n, layer: layer };
      }
      return { kind: 'return', el: n, layer: layer };
    }

    function resolveTargetFromElement(hit, source) {
      if (!hit || hit.nodeType !== 1) return { kind: 'none' };
      let n = hit;
      while (n && n.nodeType === 1) {
        const t = targetFromNode(n, source);
        if (t) return t;
        if (n === root) break;
        n = n.parentNode;
      }
      return { kind: 'none' };
    }

    function callCards(name, args) {
      const cards = W.Cards;
      if (!cards || typeof cards[name] !== 'function') return '整备系统尚未就绪';
      try {
        const out = cards[name].apply(cards, args);
        return typeof out === 'string' ? out : '';
      } catch (e) {
        return '整备操作失败，请重试';
      }
    }

    function executeBagSkill(r, source, target) {
      if (target.kind === 'return') return errPlan('只有已装备的技能可以放回背包');
      if (target.kind !== 'unit' && target.kind !== 'slot') return errPlan('无法放置到该位置');
      const i = target.i;
      const p = r.team[i];
      if (!isObj(p)) return errPlan('队员不存在');
      if (!isValidSkillArray(p.skills)) return errPlan('技能数据异常');
      let apiSlot = -1;
      let replaced = null;
      if (target.kind === 'slot') {
        const s = target.slot;
        if (!isInt(s) || s < 0 || s > 2) return errPlan('技能槽位无效');
        if (s < p.skills.length) {
          apiSlot = s;
          replaced = p.skills[s];
        } else {
          apiSlot = -1;
        }
      }
      const w = cloneRunState(r);
      const err = callCards('learn', [w, i, source.key, apiSlot]);
      if (err) return errPlan(err);
      if (!isObj(w.team[i]) || !isValidSkillArray(w.team[i].skills) || !Array.isArray(w.skills)) {
        return errPlan('技能数据异常');
      }
      const role = roleName(p, i);
      const sn = skillName(source.key);
      let msg;
      if (replaced !== null) {
        msg = '已为【' + role + '】替换技能：装备【' + sn + '】，原技能【' + skillName(replaced) + '】退回背包';
      } else {
        msg = '已为【' + role + '】装备技能【' + sn + '】';
      }
      return { status: 'ok', clone: w, index: i, msg: msg, tip: '松手后：' + msg };
    }

    function executeBagTrait(r, source, target, confirmed) {
      if (target.kind === 'return') return errPlan('只有已装备的技能可以放回背包');
      if (target.kind !== 'unit' && target.kind !== 'slot') return errPlan('无法放置到该位置');
      const i = target.i;
      const p = r.team[i];
      if (!isObj(p)) return errPlan('队员不存在');
      if (!Array.isArray(p.traits)) return errPlan('状态异常');
      if (!Array.isArray(r.traits)) return errPlan('状态异常');
      const key = source.key;
      const star = source.star;
      const slots = isInt(p.slots) ? p.slots : 3;
      let apiSlot = -1;
      let oldBefore = null;
      let needConfirm = false;
      let merge = traitMergePossible(p.traits, key, star);

      if (target.kind === 'slot') {
        const s = target.slot;
        if (!isInt(s) || s < 0) return errPlan('特质槽位无效');
        const maxSlots = Math.max(slots, p.traits.length);
        if (s >= maxSlots) return errPlan('特质槽位无效');
        if (merge) {
          apiSlot = -1;
        } else if (s < p.traits.length) {
          needConfirm = true;
          oldBefore = p.traits[s];
          apiSlot = s;
        } else {
          apiSlot = -1;
        }
      }

      if (needConfirm && !confirmed) {
        if (!isObj(oldBefore) || typeof oldBefore.key !== 'string' || !oldBefore.key || !isInt(oldBefore.star)) {
          return errPlan('特质数据异常');
        }
        const trial = cloneRunState(r);
        const terr = callCards('trait', [trial, i, source.bag, apiSlot]);
        if (terr) return errPlan(terr);
        const role = roleName(p, i);
        const oldName = traitName(oldBefore.key);
        const oldStar = oldBefore.star;
        const newName = traitName(key);
        const newStar = star;
        const title = '确认销毁并替换特质？';
        const message = '队员【' + role + '】已装备旧特质【' + oldName + ' ' + oldStar + '星】。继续将销毁该旧特质，并替换为新特质【' + newName + ' ' + newStar + '星】。销毁后无法找回，确定销毁吗？';
        return {
          status: 'confirm',
          index: i,
          confirm: { title: title, message: message, yesLabel: '确认销毁' },
          tip: '松手后需确认：销毁【' + oldName + ' ' + oldStar + '星】，装备【' + newName + ' ' + newStar + '星】'
        };
      }

      merge = traitMergePossible(p.traits, key, star);
      apiSlot = -1;
      oldBefore = null;
      if (target.kind === 'slot') {
        const s = target.slot;
        if (!merge && s < p.traits.length) {
          apiSlot = s;
          oldBefore = p.traits[s];
        }
      }

      const w = cloneRunState(r);
      const err = callCards('trait', [w, i, source.bag, apiSlot]);
      if (err) return errPlan(err);
      if (!isObj(w.team[i]) || !isValidTraitArray(w.team[i].traits) || !Array.isArray(w.traits)) {
        return errPlan('特质数据异常');
      }

      const role = roleName(p, i);
      const newName = traitName(key);
      let msg;
      if (merge) {
        const finalStar = traitMergeFinalStar(p.traits, key, star);
        msg = '触发三份合成：【' + newName + '】升至 ' + finalStar + '星';
      } else if (oldBefore) {
        msg = '已为【' + role + '】销毁旧特质【' + traitName(oldBefore.key) + ' ' + oldBefore.star + '星】，并装备【' + newName + ' ' + star + '星】';
      } else {
        msg = '已为【' + role + '】装备特质【' + newName + ' ' + star + '星】';
      }
      return { status: 'ok', clone: w, index: i, msg: msg, tip: '松手后：' + msg };
    }

    function executeEquippedSkill(r, source, target) {
      const key = source.key;
      const srcI = source.i;
      const srcSlot = source.slot;
      const sp = r.team[srcI];
      if (!isObj(sp) || !isValidSkillArray(sp.skills) || srcSlot < 0 || srcSlot >= sp.skills.length || sp.skills[srcSlot] !== key) {
        return errPlan('来源已失效，无法拖动');
      }
      const srcRole = roleName(sp, srcI);
      const keyName = skillName(key);

      if (target.kind === 'return') {
        const w = cloneRunState(r);
        const err = callCards('forget', [w, srcI, srcSlot]);
        if (err) return errPlan(err);
        if (!isObj(w.team[srcI]) || !isValidSkillArray(w.team[srcI].skills) || !Array.isArray(w.skills)) {
          return errPlan('技能数据异常');
        }
        const msg = '已将【' + keyName + '】从【' + srcRole + '】卸下并放回背包';
        return { status: 'ok', clone: w, index: srcI, msg: msg, tip: '松手后：' + msg };
      }

      if (target.kind !== 'unit' && target.kind !== 'slot') return errPlan('无法放置到该位置');
      const di = target.i;
      const dp = r.team[di];
      if (!isObj(dp)) return errPlan('队员不存在');
      if (!isValidSkillArray(dp.skills)) return errPlan('技能数据异常');

      if (di === srcI) {
        const len = dp.skills.length;
        let destSlot;
        if (target.kind === 'unit') {
          if (len >= 3) return errPlan('技能槽已满');
          destSlot = len;
        } else {
          const s = target.slot;
          if (!isInt(s) || s < 0 || s > 2) return errPlan('技能槽位无效');
          destSlot = s;
        }
        if (destSlot === srcSlot) {
          return { status: 'noop', index: di, tip: '松手：技能位置不变' };
        }
        if (destSlot >= len && srcSlot === len - 1) {
          return { status: 'noop', index: di, tip: '松手：技能位置不变' };
        }
        const w = cloneRunState(r);
        const origBag = Array.isArray(r.skills) ? r.skills.slice() : null;
        let err = callCards('forget', [w, srcI, srcSlot]);
        if (err) return errPlan(err);
        const after = w.team[srcI] && w.team[srcI].skills;
        if (!Array.isArray(after)) return errPlan('技能数据异常');
        let carry = key;
        for (let pos = destSlot; pos < after.length; pos++) {
          const next = after[pos];
          err = callCards('learn', [w, srcI, carry, pos]);
          if (err) return errPlan(err);
          carry = next;
        }
        err = callCards('learn', [w, srcI, carry, -1]);
        if (err) return errPlan(err);
        if (!isObj(w.team[srcI]) || !isValidSkillArray(w.team[srcI].skills) || w.team[srcI].skills.length !== len) {
          return errPlan('技能数据异常');
        }
        if (origBag) w.skills = origBag.slice();
        const targetPos = Math.min(destSlot + 1, len);
        const msg = '已将【' + keyName + '】调整到【' + srcRole + '】的第' + targetPos + '技能槽';
        return { status: 'ok', clone: w, index: srcI, msg: msg, tip: '松手后：' + msg };
      }

      const destRole = roleName(dp, di);
      let apiSlot = -1;
      let replaced = null;
      if (target.kind === 'unit') {
        apiSlot = -1;
      } else {
        const s = target.slot;
        if (!isInt(s) || s < 0 || s > 2) return errPlan('技能槽位无效');
        if (s < dp.skills.length) {
          apiSlot = s;
          replaced = dp.skills[s];
        } else {
          apiSlot = -1;
        }
      }
      const w = cloneRunState(r);
      const origBag = Array.isArray(r.skills) ? r.skills.slice() : null;
      let err = callCards('forget', [w, srcI, srcSlot]);
      if (err) return errPlan(err);
      err = callCards('learn', [w, di, key, apiSlot]);
      if (err) return errPlan(err);
      if (!isObj(w.team[srcI]) || !isValidSkillArray(w.team[srcI].skills) || !isObj(w.team[di]) || !isValidSkillArray(w.team[di].skills)) {
        return errPlan('技能数据异常');
      }
      if (origBag) {
        w.skills = origBag.slice();
        if (replaced !== null) w.skills.push(replaced);
      }
      let msg;
      if (replaced !== null) {
        msg = '已将【' + keyName + '】从【' + srcRole + '】交给【' + destRole + '】，其原技能【' + skillName(replaced) + '】退回背包';
      } else {
        msg = '已将【' + keyName + '】从【' + srcRole + '】交给【' + destRole + '】装备';
      }
      return { status: 'ok', clone: w, index: di, msg: msg, tip: '松手后：' + msg };
    }

    function evaluateDrop(r, source, target, options) {
      const confirmed = !!(options && options.confirmed);
      try {
        if (!baseStateOk(r)) return errPlan('当前阶段不能整备');
        if (!source || !source.el) return errPlan('来源已失效，无法拖动');
        const cur = readSourceFromElement(source.el, r);
        if (!cur || !sameSourceSnapshot(cur, source)) return errPlan('来源已失效，无法拖动');
        source = cur;
        if (!target || target.kind === 'none') return { status: 'none' };
        if (target.kind === 'outside') {
          return { status: 'outside', error: target.error || '只能在当前整备界面内拖动' };
        }
        if (layerScopeActive()) {
          const tl = target.layer !== undefined ? target.layer : layerOf(target.el);
          if (tl !== source.layer) {
            return { status: 'outside', error: '弹层打开时只能在当前弹层内拖动' };
          }
        }
        if (target.kind === 'slot') {
          const i = target.i;
          if (i === null || !isInt(i) || i < 0 || i > 2 || i >= r.team.length || !isObj(r.team[i])) {
            return errPlan('队员不存在');
          }
          const st = target.slotType;
          if (st !== 'skill' && st !== 'trait') return errPlan('目标槽位类型未知，无法放置');
          const s = target.slot;
          if (s === null || !isInt(s) || s < 0) return errPlan(st === 'skill' ? '技能槽位无效' : '特质槽位无效');
          if (st === 'skill' && s > 2) return errPlan('技能槽位无效');
          if (source.kind === 'skill' && st === 'trait') return errPlan('类型不符：技能不能放入特质槽');
          if (source.kind === 'trait' && st === 'skill') return errPlan('类型不符：特质不能放入技能槽');
        } else if (target.kind === 'unit') {
          const i = target.i;
          if (i === null || !isInt(i) || i < 0 || i > 2 || i >= r.team.length || !isObj(r.team[i])) {
            return errPlan('队员不存在');
          }
        } else if (target.kind !== 'return') {
          return errPlan('无法放置到该位置');
        }

        if (source.type === 'bag-skill') return executeBagSkill(r, source, target);
        if (source.type === 'bag-trait') return executeBagTrait(r, source, target, confirmed);
        if (source.type === 'equipped-skill') return executeEquippedSkill(r, source, target);
        return errPlan('来源已失效，无法拖动');
      } catch (e) {
        return errPlan('整备操作失败，请重试');
      }
    }

    function applyShadowArrays(real, shadow) {
      let changed = 0;
      const rt = Array.isArray(real.team) ? real.team : [];
      const st = Array.isArray(shadow.team) ? shadow.team : [];
      for (let i = 0; i < rt.length && i < st.length; i++) {
        const rp = rt[i];
        const sp = st[i];
        if (!isObj(rp) || !isObj(sp)) continue;
        if (Array.isArray(sp.skills) && !sameArray(rp.skills, sp.skills)) {
          rp.skills = sp.skills;
          changed++;
        }
        if (Array.isArray(sp.traits) && !sameArray(rp.traits, sp.traits)) {
          rp.traits = sp.traits;
          changed++;
        }
      }
      if (Array.isArray(shadow.skills) && !sameArray(real.skills, shadow.skills)) {
        real.skills = shadow.skills;
        changed++;
      }
      if (Array.isArray(shadow.traits) && !sameArray(real.traits, shadow.traits)) {
        real.traits = shadow.traits;
        changed++;
      }
      return changed;
    }

    function commitPlan(r, source, plan) {
      if (disposed || !plan || !plan.clone) return false;
      const live = getRunSafe();
      if (live !== r || !baseStateOk(r)) return false;
      if (pausedNow() || !canDragNow()) return false;
      if (source && source.el) {
        const cur = readSourceFromElement(source.el, r);
        if (!cur || !sameSourceSnapshot(cur, source)) return false;
      }
      const changed = applyShadowArrays(r, plan.clone);
      if (!changed) return false;
      notify(plan.index, plan.msg);
      return true;
    }

    function defaultTip(source) {
      if (!source) return '拖动中…';
      if (source.type === 'equipped-skill') return '拖回背包、交给同职队友或调整槽位；松开取消';
      if (source.type === 'bag-trait') return '拖到队员整卡默认入空槽，或拖到明确特质槽；松开取消';
      return '拖到同职队员整卡默认入空位，或拖到明确技能槽；松开取消';
    }

    function sourceDisplayName(source) {
      if (!source) return '';
      if (source.kind === 'trait') return traitName(source.key) + ' ' + source.star + '星';
      return skillName(source.key);
    }

    function sourceKindText(source) {
      if (!source) return '';
      if (source.type === 'equipped-skill') return '已装技能';
      if (source.type === 'bag-trait') return '背包特质';
      return '背包技能';
    }

    function getScale() {
      function validScale(v) {
        return Number.isFinite(v) && v > 0.01 && v < 100;
      }
      function rectOf(el) {
        try {
          if (el && typeof el.getBoundingClientRect === 'function') return el.getBoundingClientRect();
        } catch (e) {
          // 读取布局失败时继续回退。
        }
        return null;
      }
      function ratioOf(el) {
        if (!el || el.nodeType !== 1) return 0;
        const ow = Number(el.offsetWidth) || 0;
        if (ow > 0) {
          const rect = rectOf(el);
          if (rect && rect.width > 0) {
            const s = rect.width / ow;
            if (validScale(s)) return s;
          }
        }
        return 0;
      }

      let game = root;
      while (game && game.nodeType === 1) {
        if (game.id === 'game') break;
        game = game.parentElement;
      }
      if (game && game.id === 'game') {
        let s = ratioOf(game);
        if (!s) {
          const rect = rectOf(game);
          if (rect && rect.width > 0) {
            const candidate = rect.width / 1440;
            if (validScale(candidate)) s = candidate;
          }
        }
        if (s) return s;
      }

      if (!doc || (root !== doc.body && root !== doc.documentElement)) {
        const rs = ratioOf(root);
        if (rs) return rs;
      }

      let total = 1;
      let found = false;
      let n = root;
      while (n && n.nodeType === 1) {
        let tr = '';
        try {
          if (n.style && n.style.transform) tr = n.style.transform;
          if (!tr && win && typeof win.getComputedStyle === 'function') {
            const cs = win.getComputedStyle(n);
            if (cs && cs.transform && cs.transform !== 'none') tr = cs.transform;
          }
        } catch (e) {
          tr = '';
        }
        if (tr && tr !== 'none') {
          const s = parseScaleFromTransform(tr);
          if (validScale(s)) {
            total *= s;
            found = true;
          }
        }
        n = n.parentElement;
      }
      return found && validScale(total) ? total : 1;
    }

    function hitTest(x, y, fallbackTarget) {
      if (doc && typeof doc.elementFromPoint === 'function') {
        try {
          return doc.elementFromPoint(x, y);
        } catch (e) {
          return null;
        }
      }
      return fallbackTarget || null;
    }

    function clearHover(g) {
      if (!g) return;
      const el = g.hoverEl;
      if (el && el.classList) {
        el.classList.remove('wg-drag-over', 'wg-drag-over-ok', 'wg-drag-over-bad', 'wg-drag-over-confirm');
      }
      g.hoverEl = null;
    }

    function applyHover(g, target, plan) {
      clearHover(g);
      if (!g || !target || !target.el || !target.el.classList) return;
      if (target.kind !== 'slot' && target.kind !== 'unit' && target.kind !== 'return') return;
      if (!elementInAllowedScope(target.el)) return;
      if (sourceLayerInvalid(target)) return;
      let cls = 'wg-drag-over-ok';
      if (plan && plan.status === 'error') cls = 'wg-drag-over-bad';
      else if (plan && plan.status === 'confirm') cls = 'wg-drag-over-confirm';
      else if (plan && (plan.status === 'outside' || plan.status === 'none')) return;
      target.el.classList.add('wg-drag-over', cls);
      g.hoverEl = target.el;
    }

    function sourceLayerInvalid(target) {
      const g = gesture;
      if (!g) return false;
      if (!layerScopeActive()) return false;
      return target.layer !== g.source.layer;
    }

    function setGhostPos(g, x, y) {
      if (!g || !g.ghost) return;
      g.ghost.style.left = x + 'px';
      g.ghost.style.top = y + 'px';
      if (win && win.innerWidth && g.ghost.classList) {
        const flip = x + 14 + 260 > win.innerWidth;
        if (flip) g.ghost.classList.add('is-flip-x');
        else g.ghost.classList.remove('is-flip-x');
      }
    }

    function updateGhost(g, target, plan) {
      if (!g || !g.ghost) return;
      setGhostPos(g, g.lastX, g.lastY);
      let text = defaultTip(g.source);
      let cls = 'is-idle';
      const status = plan && plan.status ? plan.status : 'none';
      if (status === 'none') {
        text = defaultTip(g.source);
        cls = 'is-idle';
      } else if (status === 'outside') {
        text = '不可放置：' + (plan.error || '弹层打开时只能在当前弹层内拖动');
        cls = 'is-bad';
      } else if (status === 'error') {
        text = '不可放置：' + (plan.error || '无法放置');
        cls = 'is-bad';
      } else if (status === 'confirm') {
        text = plan.tip || '松手后需确认销毁替换';
        cls = 'is-confirm';
      } else if (status === 'noop') {
        text = plan.tip || '松手：位置不变';
        cls = 'is-idle';
      } else if (status === 'ok') {
        text = plan.tip || ('松手后：' + (plan.msg || '放置成功'));
        cls = 'is-ok';
      }
      if (g.ghostTip) {
        g.ghostTip.textContent = text;
        g.ghostTip.className = 'wg-drag-ghost-tip ' + cls;
      }
      g.lastPlan = plan;
      g.lastTarget = target;
    }

    function updateHover(g, x, y, fallbackTarget, r) {
      const hit = hitTest(x, y, fallbackTarget);
      const target = resolveTargetFromElement(hit, g.source);
      let plan;
      if (!target || target.kind === 'none') {
        plan = { status: 'none', tip: defaultTip(g.source) };
      } else if (target.kind === 'outside') {
        plan = { status: 'outside', error: target.error || '弹层打开时只能在当前弹层内拖动' };
      } else {
        plan = evaluateDrop(r, g.source, target, {});
      }
      applyHover(g, target, plan);
      updateGhost(g, target, plan);
    }

    function collectHighlights(g, r) {
      if (!g) return;
      const scope = (layerScopeActive() && g.source.layer && root.contains(g.source.layer)) ? g.source.layer : root;
      if (!scope || typeof scope.querySelectorAll !== 'function') return;
      const nodes = [];
      function relevant(n) {
        if (!n || n.nodeType !== 1) return false;
        const hasUnit = n.hasAttribute('data-unit');
        const hasDrop = n.hasAttribute('data-drop');
        const hasReturn = n.hasAttribute('data-return');
        if (!hasUnit && !hasDrop && !hasReturn) return false;
        if (hasDrop && !hasUnit) {
          const st = String(n.getAttribute('data-drop') || '').trim();
          if (st !== g.source.kind) return false;
        } else if (!hasUnit) {
          if (!hasReturn) return false;
          if (g.source.type !== 'equipped-skill') return false;
        }
        return true;
      }
      function add(n) {
        if (!relevant(n)) return;
        if (nodes.indexOf(n) >= 0) return;
        nodes.push(n);
      }
      add(scope);
      const list = scope.querySelectorAll('[data-unit],[data-drop],[data-return]');
      for (let i = 0; i < list.length; i++) add(list[i]);
      for (let k = 0; k < nodes.length; k++) {
        const n = nodes[k];
        const t = targetFromNode(n, g.source);
        if (!t || t.kind === 'none' || t.kind === 'outside') continue;
        if (t.el !== n) continue;
        if (candidateCanAccept(r, g.source, t)) {
          if (n.classList) n.classList.add('wg-drag-ok');
          g.highlightEls.push(n);
        }
      }
    }

    function skillJobFromData(key) {
      const D = W.D;
      if (isObj(D) && isObj(D.skills)) {
        const info = D.skills[key];
        if (isObj(info) && typeof info.job === 'string' && info.job) return info.job;
      }
      return null;
    }

    function candidateCanAccept(r, source, target) {
      try {
        if (!baseStateOk(r) || !source || !target) return false;
        let i;
        let p;
        if (target.kind === 'return') return source.type === 'equipped-skill';
        if (target.kind === 'slot') {
          i = target.i;
          p = r.team[i];
          if (!isInt(i) || i < 0 || i > 2 || !isObj(p)) return false;
          if (target.slotType !== 'skill' && target.slotType !== 'trait') return false;
          if (source.kind === 'skill' && target.slotType !== 'skill') return false;
          if (source.kind === 'trait' && target.slotType !== 'trait') return false;
          if (!isInt(target.slot) || target.slot < 0) return false;
        } else if (target.kind === 'unit') {
          i = target.i;
          p = r.team[i];
          if (!isInt(i) || i < 0 || i > 2 || !isObj(p)) return false;
        } else {
          return false;
        }

        if (source.type === 'bag-skill') {
          if (target.kind === 'return') return false;
          if (!isValidSkillArray(p.skills)) return false;
          if (!isObj(p.card) || typeof p.card.job !== 'string' || !p.card.job) return false;
          if (p.skills.indexOf(source.key) >= 0) return false;
          const sj = skillJobFromData(source.key);
          if (sj && sj !== p.card.job) return false;
          if (target.kind === 'slot') {
            if (target.slot > 2) return false;
            if (target.slot < p.skills.length) return true;
          }
          return p.skills.length < 3;
        }

        if (source.type === 'bag-trait') {
          if (target.kind === 'return') return false;
          if (!Array.isArray(p.traits) || !Array.isArray(r.traits)) return false;
          const slots = isInt(p.slots) ? p.slots : 3;
          if (target.kind === 'slot') {
            if (target.slot >= Math.max(slots, p.traits.length)) return false;
          }
          if (traitMergePossible(p.traits, source.key, source.star)) return true;
          if (target.kind === 'slot' && target.slot < p.traits.length) return true;
          return p.traits.length < slots;
        }

        if (source.type === 'equipped-skill') {
          if (target.kind === 'return') return true;
          if (!isValidSkillArray(p.skills)) return false;
          if (i === source.i) {
            if (target.kind === 'unit') return p.skills.length < 3;
            return target.slot <= 2;
          }
          if (!isObj(p.card) || typeof p.card.job !== 'string' || !p.card.job) return false;
          if (p.card.job !== source.job) return false;
          if (p.skills.indexOf(source.key) >= 0) return false;
          if (target.kind === 'slot') {
            if (target.slot > 2) return false;
            if (target.slot < p.skills.length) return true;
          }
          return p.skills.length < 3;
        }
        return false;
      } catch (e) {
        return false;
      }
    }

    function stripCloneForGhost(clone) {
      if (!clone) return clone;
      if (clone.querySelectorAll) {
        const removeList = clone.querySelectorAll('button, [data-act], .camp-row-btn, .camp-row-act, .camp-mem-actions, .camp-linkbtn');
        for (let i = removeList.length - 1; i >= 0; i--) {
          const n = removeList[i];
          if (n && n.parentNode) n.parentNode.removeChild(n);
        }
      }
      const all = [clone];
      if (clone.querySelectorAll) {
        const sub = clone.querySelectorAll('*');
        for (let i = 0; i < sub.length; i++) all.push(sub[i]);
      }
      for (let k = 0; k < all.length; k++) {
        const n = all[k];
        if (!n || n.nodeType !== 1) continue;
        if (n.attributes) {
          const attrs = [];
          for (let a = 0; a < n.attributes.length; a++) attrs.push(n.attributes[a].name);
          for (let a = 0; a < attrs.length; a++) {
            const name = attrs[a];
            if (name === 'id' || name.indexOf('data-') === 0 || name === 'draggable' || name === 'tabindex') {
              n.removeAttribute(name);
            }
          }
        }
        if (n.setAttribute) {
          n.setAttribute('draggable', 'false');
          n.setAttribute('tabindex', '-1');
        }
        const tag = n.tagName ? String(n.tagName).toUpperCase() : '';
        if (tag === 'A') {
          try { n.removeAttribute('href'); } catch (e) { /* 忽略 */ }
        }
      }
      return clone;
    }

    function buildGhostCard(g) {
      const card = doc.createElement('div');
      card.className = 'wg-drag-ghost-card';
      const kind = doc.createElement('div');
      kind.className = 'wg-drag-ghost-kind';
      kind.textContent = sourceKindText(g.source) + ' · ' + sourceDisplayName(g.source);
      card.appendChild(kind);
      const body = doc.createElement('div');
      body.className = 'wg-drag-ghost-body';
      let clone = null;
      try {
        if (g.sourceEl && typeof g.sourceEl.cloneNode === 'function') clone = g.sourceEl.cloneNode(true);
      } catch (e) {
        clone = null;
      }
      if (clone) {
        stripCloneForGhost(clone);
        body.appendChild(clone);
      } else {
        const fallback = doc.createElement('div');
        fallback.className = 'wg-drag-ghost-fallback';
        fallback.textContent = sourceDisplayName(g.source);
        body.appendChild(fallback);
      }
      card.appendChild(body);
      const tip = doc.createElement('div');
      tip.className = 'wg-drag-ghost-tip is-idle';
      tip.textContent = defaultTip(g.source);
      card.appendChild(tip);
      return { card: card, tip: tip };
    }

    function createGhost(g) {
      if (!doc || typeof doc.createElement !== 'function') return;
      const host = doc.body || doc.documentElement;
      if (!host) return;
      const ghost = doc.createElement('div');
      ghost.className = 'wg-drag-ghost';
      ghost.setAttribute('aria-hidden', 'true');
      ghost.style.position = 'fixed';
      ghost.style.left = g.lastX + 'px';
      ghost.style.top = g.lastY + 'px';
      ghost.style.pointerEvents = 'none';
      ghost.style.zIndex = '2147483000';
      ghost.style.margin = '0';
      let width = 230;
      try {
        if (g.sourceEl && typeof g.sourceEl.getBoundingClientRect === 'function') {
          const rect = g.sourceEl.getBoundingClientRect();
          if (rect && rect.width > 0) width = Math.min(280, Math.max(200, rect.width));
        }
      } catch (e) {
        width = 230;
      }
      ghost.style.width = Math.round(width) + 'px';
      const built = buildGhostCard(g);
      ghost.appendChild(built.card);
      host.appendChild(ghost);
      g.ghost = ghost;
      g.ghostTip = built.tip;
    }

    function removeGestureClasses(g) {
      if (!g) return;
      clearHover(g);
      if (g.highlightEls) {
        for (let i = 0; i < g.highlightEls.length; i++) {
          const el = g.highlightEls[i];
          if (el && el.classList) el.classList.remove('wg-drag-ok');
        }
      }
      g.highlightEls = [];
      if (g.sourceEl && g.sourceEl.classList) g.sourceEl.classList.remove('wg-drag-source');
      if (g.ghost && g.ghost.parentNode) g.ghost.parentNode.removeChild(g.ghost);
      g.ghost = null;
      g.ghostTip = null;
      if (g.rootClassOn && root.classList) root.classList.remove('wg-dragging');
      g.rootClassOn = false;
      if (g.bodyEl) {
        releaseBodyLock(g.bodyEl);
        g.bodyEl = null;
      }
    }

    function armClickGuard() {
      if (!evTarget || typeof evTarget.addEventListener !== 'function') return;
      if (!clickGuard) {
        const cg = {
          timer: null,
          onDown: null,
          onClick: null,
          targets: []
        };
        cg.onDown = function () {
          clearClickGuard();
        };
        cg.onClick = function (ev) {
          let block = false;
          const target = ev && ev.target;
          if (!target || target === doc || target === win) {
            block = true;
          } else if (isInRoot(target)) {
            block = true;
          }
          if (block) {
            try { if (ev.preventDefault) ev.preventDefault(); } catch (e) { /* 忽略 */ }
            try { if (ev.stopPropagation) ev.stopPropagation(); } catch (e) { /* 忽略 */ }
            try { if (ev.stopImmediatePropagation) ev.stopImmediatePropagation(); } catch (e) { /* 忽略 */ }
          }
          clearClickGuard();
        };
        const targets = [];
        if (evTarget && typeof evTarget.addEventListener === 'function') targets.push(evTarget);
        if (root && root !== evTarget && typeof root.addEventListener === 'function') targets.push(root);
        for (let i = 0; i < targets.length; i++) {
          const t = targets[i];
          t.addEventListener('pointerdown', cg.onDown, true);
          t.addEventListener('click', cg.onClick, true);
          t.addEventListener('auxclick', cg.onClick, true);
        }
        cg.targets = targets;
        clickGuard = cg;
      }
      const current = clickGuard;
      if (current.timer !== null && current.timer !== undefined) {
        try {
          if (win && typeof win.clearTimeout === 'function') win.clearTimeout(current.timer);
          else clearTimeout(current.timer);
        } catch (e) { /* 忽略 */ }
      }
      const timerFn = win && typeof win.setTimeout === 'function'
        ? function (fn, ms) { return win.setTimeout(fn, ms); }
        : function (fn, ms) { return setTimeout(fn, ms); };
      current.timer = timerFn(function () {
        if (clickGuard === current) clearClickGuard();
      }, CLICK_GUARD_MS);
    }

    function clearClickGuard() {
      if (!clickGuard) return;
      const cg = clickGuard;
      clickGuard = null;
      if (cg.timer !== null && cg.timer !== undefined) {
        try {
          if (win && typeof win.clearTimeout === 'function') win.clearTimeout(cg.timer);
          else clearTimeout(cg.timer);
        } catch (e) { /* 忽略 */ }
      }
      if (cg.targets && cg.targets.length) {
        for (let i = 0; i < cg.targets.length; i++) {
          const t = cg.targets[i];
          if (!t || typeof t.removeEventListener !== 'function') continue;
          t.removeEventListener('pointerdown', cg.onDown, true);
          t.removeEventListener('click', cg.onClick, true);
          t.removeEventListener('auxclick', cg.onClick, true);
        }
      }
    }

    function attachCapture(g) {
      if (!g) return;
      g.captureListeners = [];
      const el = g.sourceEl;
      let capEl = null;
      if (el && typeof el.setPointerCapture === 'function') capEl = el;
      else if (root && typeof root.setPointerCapture === 'function') capEl = root;

      function addLost(node) {
        if (!node || typeof node.addEventListener !== 'function') return;
        if (g.captureListeners.indexOf(node) >= 0) return;
        node.addEventListener('lostpointercapture', onLostPointerCapture, false);
        g.captureListeners.push(node);
      }
      addLost(el);
      addLost(capEl);
      if (capEl) {
        g.captureEl = capEl;
        try {
          capEl.setPointerCapture(g.pointerId);
          g.captureCalled = true;
        } catch (e) {
          g.captureCalled = false;
        }
      }
    }

    function activateGesture(g, ev, alive, x, y) {
      g.phase = 'drag';
      g.source = alive.source;
      g.lastX = x;
      g.lastY = y;
      if (g.sourceEl && g.sourceEl.classList) g.sourceEl.classList.add('wg-drag-source');
      if (root.classList) {
        root.classList.add('wg-dragging');
        g.rootClassOn = true;
      }
      g.bodyEl = doc && doc.body ? acquireBodyLock(doc) : null;
      try {
        let sel = null;
        if (win && typeof win.getSelection === 'function') sel = win.getSelection();
        else if (doc && typeof doc.getSelection === 'function') sel = doc.getSelection();
        if (sel && typeof sel.removeAllRanges === 'function') sel.removeAllRanges();
      } catch (e) {
        // 清除选字失败不阻断拖动。
      }
      attachCapture(g);
      createGhost(g);
      try {
        collectHighlights(g, alive.r);
      } catch (e) {
        g.highlightEls = [];
      }
      updateHover(g, x, y, ev && ev.target, alive.r);
    }

    function addGestureListeners() {
      if (evTarget && typeof evTarget.addEventListener === 'function') {
        evTarget.addEventListener('pointermove', onPointerMove, true);
        evTarget.addEventListener('pointerup', onPointerUp, true);
        evTarget.addEventListener('pointercancel', onPointerCancel, true);
        evTarget.addEventListener('lostpointercapture', onLostPointerCapture, true);
      }
      if (root && root !== evTarget && typeof root.addEventListener === 'function') {
        if (!root.isConnected || !evTarget || typeof evTarget.addEventListener !== 'function') {
          root.addEventListener('pointermove', onPointerMove, true);
        }
        root.addEventListener('pointerup', onPointerUp, true);
        root.addEventListener('pointercancel', onPointerCancel, true);
        root.addEventListener('lostpointercapture', onLostPointerCapture, true);
      }
    }

    function removeGestureListeners() {
      if (evTarget && typeof evTarget.removeEventListener === 'function') {
        evTarget.removeEventListener('pointermove', onPointerMove, true);
        evTarget.removeEventListener('pointerup', onPointerUp, true);
        evTarget.removeEventListener('pointercancel', onPointerCancel, true);
        evTarget.removeEventListener('lostpointercapture', onLostPointerCapture, true);
      }
      if (root && root !== evTarget && typeof root.removeEventListener === 'function') {
        root.removeEventListener('pointermove', onPointerMove, true);
        root.removeEventListener('pointerup', onPointerUp, true);
        root.removeEventListener('pointercancel', onPointerCancel, true);
        root.removeEventListener('lostpointercapture', onLostPointerCapture, true);
      }
    }

    function endGesture(g, suppressClick) {
      if (!g) return;
      if (gesture === g) gesture = null;
      if (g.phase === 'ended') return;
      g.phase = 'ended';
      removeGestureListeners();
      if (g.captureListeners && g.captureListeners.length) {
        for (let i = 0; i < g.captureListeners.length; i++) {
          const node = g.captureListeners[i];
          if (node && typeof node.removeEventListener === 'function') {
            node.removeEventListener('lostpointercapture', onLostPointerCapture, false);
          }
        }
        g.captureListeners = [];
      }
      if (g.captureEl && g.captureCalled) {
        try {
          const has = typeof g.captureEl.hasPointerCapture === 'function' ? g.captureEl.hasPointerCapture(g.pointerId) : true;
          if (has && typeof g.captureEl.releasePointerCapture === 'function') {
            g.captureEl.releasePointerCapture(g.pointerId);
          }
        } catch (e) {
          // 捕获可能已被系统释放。
        }
      }
      g.captureEl = null;
      g.captureCalled = false;
      removeGestureClasses(g);
      if (suppressClick) armClickGuard();
    }

    function aliveForGesture(g) {
      if (!g || disposed) return null;
      if (flushRelevantMutations()) return null;
      if (g.rootWasConnected && root.isConnected === false) return null;
      if (pausedNow() || !canDragNow()) return null;
      const r = getRunSafe();
      if (!baseStateOk(r)) return null;
      const cur = readSourceFromElement(g.sourceEl, r);
      if (!cur || !sameSourceSnapshot(cur, g.source)) return null;
      return { r: r, source: cur };
    }

    function startPending(el, source, ev) {
      if (observer) {
        try { observer.takeRecords(); } catch (e) { /* 忽略 */ }
      }
      const x = eventCoord(ev.clientX, 0);
      const y = eventCoord(ev.clientY, 0);
      const g = {
        phase: 'pending',
        pointerId: eventPid(ev),
        pointerType: ev.pointerType || 'mouse',
        startX: x,
        startY: y,
        lastX: x,
        lastY: y,
        source: copySource(source),
        sourceEl: el,
        layer: source.layer,
        rootWasConnected: !!root.isConnected,
        rootClassOn: false,
        bodyEl: null,
        ghost: null,
        ghostTip: null,
        hoverEl: null,
        highlightEls: [],
        captureEl: null,
        captureCalled: false,
        captureListeners: [],
        lastPlan: null,
        lastTarget: null
      };
      gesture = g;
      addGestureListeners();
    }

    function onRootPointerDown(ev) {
      if (disposed || gesture) return;
      if (clickGuard) clearClickGuard();
      if (!ev) return;
      const pt = ev.pointerType;
      if (pt && pt !== 'mouse' && pt !== 'touch') return;
      const btn = typeof ev.button === 'number' ? ev.button : 0;
      if (btn !== 0) return;
      const target = eventElement(ev.target);
      if (!target || !isInRoot(target)) return;
      if (!usableNow()) return;
      const dragEl = closestDragInRoot(target);
      if (!dragEl) return;
      const r = getRunSafe();
      const source = readSourceFromElement(dragEl, r);
      if (!source) return;
      startPending(dragEl, source, ev);
    }

    function onPointerMove(ev) {
      if (disposed) return;
      const g = gesture;
      if (!g) return;
      if (!matchesPid(ev, g.pointerId)) return;
      let x = eventCoord(ev.clientX, g.lastX);
      let y = eventCoord(ev.clientY, g.lastY);
      if (x === 0 && y === 0 && (g.lastX !== 0 || g.lastY !== 0)) {
        x = g.lastX;
        y = g.lastY;
      }

      if (g.phase === 'pending') {
        const scale = getScale();
        const dx = x - g.startX;
        const dy = y - g.startY;
        if (dx * dx + dy * dy <= DRAG_THRESHOLD * DRAG_THRESHOLD * scale * scale + 1e-9) return;
        const alive = aliveForGesture(g);
        if (!alive) {
          endGesture(g, false);
          return;
        }
        try {
          if (ev.cancelable !== false && typeof ev.preventDefault === 'function') ev.preventDefault();
        } catch (e) { /* 忽略 */ }
        activateGesture(g, ev, alive, x, y);
        return;
      }

      if (g.phase === 'drag') {
        try {
          if (ev.cancelable !== false && typeof ev.preventDefault === 'function') ev.preventDefault();
        } catch (e) { /* 忽略 */ }
        const alive = aliveForGesture(g);
        if (!alive) {
          endGesture(g, true);
          return;
        }
        g.source = alive.source;
        g.lastX = x;
        g.lastY = y;
        updateHover(g, x, y, ev && ev.target, alive.r);
      }
    }

    function handleConfirmDrop(r, source, target, plan) {
      async function run() {
        if (!api || typeof api.confirm !== 'function') {
          toast('无法打开确认窗口，未替换特质');
          return;
        }
        const p = r.team[target.i];
        if (!isObj(p) || !Array.isArray(p.traits) || !Array.isArray(r.traits)) {
          toast('特质数据异常');
          return;
        }
        const oldTrait = p.traits[target.slot];
        const bagTrait = r.traits[source.bag];
        if (!isObj(oldTrait) || !isObj(bagTrait)) {
          toast('特质数据异常');
          return;
        }
        const ctx = {
          runRef: r,
          sourceSnap: copySource(source),
          sourceEl: source.el,
          targetEl: target.el,
          targetI: target.i,
          targetSlot: target.slot,
          targetLayer: target.layer,
          playerRef: p,
          role: roleName(p, target.i),
          oldKey: oldTrait.key,
          oldStar: oldTrait.star,
          traitsSig: traitListSignature(p.traits),
          bagIdx: source.bag,
          bagKey: bagTrait.key,
          bagStar: bagTrait.star,
          layer: source.layer,
          scopeAtDrop: layerScopeActive(),
          rootWasConnected: !!root.isConnected
        };
        ctx.pageSig = pageSignature(pageScopeForLayer(ctx.layer));
        const token = ++confirmToken;
        let yes = false;
        let failed = false;
        try {
          yes = await Promise.resolve(api.confirm(plan.confirm.title, plan.confirm.message, '确认销毁')).then(
            function (v) { return !!v; },
            function () { failed = true; return false; }
          );
        } catch (e) {
          failed = true;
          yes = false;
        }
        if (!yes) {
          if (failed) toast('确认窗口打开失败，未替换特质');
          return;
        }
        if (disposed || token !== confirmToken) return;

        function abort(message) {
          toast(message || '整备界面已变化，未执行替换');
        }

        const r2 = getRunSafe();
        if (!r2 || r2 !== ctx.runRef) {
          abort('整备界面已变化，未执行替换');
          return;
        }
        if (pausedNow()) {
          abort('整备状态已变化，未执行替换');
          return;
        }
        if (!baseStateOk(r2) || !canDragNow()) {
          abort('当前无法整备，未执行替换');
          return;
        }
        if (ctx.rootWasConnected && root.isConnected === false) return;
        if (!isInRoot(ctx.sourceEl) || !isInRoot(ctx.targetEl)) {
          abort('整备界面已变化，未执行替换');
          return;
        }
        if (layerOf(ctx.sourceEl) !== ctx.layer || layerOf(ctx.targetEl) !== ctx.layer) {
          abort('整备界面已变化，未执行替换');
          return;
        }
        const freshSrc = readSourceFromElement(ctx.sourceEl, r2);
        if (!freshSrc || freshSrc.type !== 'bag-trait' || !sameSourceSnapshot(freshSrc, ctx.sourceSnap)) {
          abort('特质来源已变化，未执行替换');
          return;
        }
        const freshTarget = resolveTargetFromElement(ctx.targetEl, freshSrc);
        if (!freshTarget || freshTarget.kind !== 'slot' || freshTarget.slotType !== 'trait' ||
          freshTarget.i !== ctx.targetI || freshTarget.slot !== ctx.targetSlot ||
          freshTarget.el !== ctx.targetEl || freshTarget.layer !== ctx.layer) {
          abort('整备界面已变化，未执行替换');
          return;
        }
        const p2 = r2.team && r2.team[ctx.targetI];
        if (!isObj(p2) || p2 !== ctx.playerRef || roleName(p2, ctx.targetI) !== ctx.role) {
          abort('队员已变化，未执行替换');
          return;
        }
        if (!Array.isArray(p2.traits) || ctx.targetSlot < 0 || ctx.targetSlot >= p2.traits.length) {
          abort('目标特质槽已变化，未执行替换');
          return;
        }
        if (traitListSignature(p2.traits) !== ctx.traitsSig) {
          abort('目标特质槽已变化，未执行替换');
          return;
        }
        const old2 = p2.traits[ctx.targetSlot];
        if (!isObj(old2) || old2.key !== ctx.oldKey || old2.star !== ctx.oldStar) {
          abort('目标特质槽已变化，未执行替换');
          return;
        }
        if (!Array.isArray(r2.traits) || ctx.bagIdx < 0 || ctx.bagIdx >= r2.traits.length) {
          abort('特质来源已变化，未执行替换');
          return;
        }
        const bag2 = r2.traits[ctx.bagIdx];
        if (!isObj(bag2) || bag2.key !== ctx.bagKey || bag2.star !== ctx.bagStar) {
          abort('特质来源已变化，未执行替换');
          return;
        }
        if (layerScopeActive() !== ctx.scopeAtDrop) {
          abort('整备界面已变化，未执行替换');
          return;
        }
        if (ctx.scopeAtDrop) {
          const layers = root.querySelectorAll ? root.querySelectorAll('[data-drag-layer]') : [];
          let topLayer = null;
          if (layers && layers.length) topLayer = layers[layers.length - 1];
          else if (root.hasAttribute && root.hasAttribute('data-drag-layer')) topLayer = root;
          if (topLayer && topLayer !== ctx.layer) {
            abort('整备界面已变化，未执行替换');
            return;
          }
        }
        if (pageSignature(pageScopeForLayer(ctx.layer)) !== ctx.pageSig) {
          abort('整备界面已变化，未执行替换');
          return;
        }
        const recheck = evaluateDrop(r2, freshSrc, freshTarget, { confirmed: false });
        if (!recheck || recheck.status !== 'confirm') {
          abort('整备状态已变化，未执行替换');
          return;
        }
        if (!usableNow() || getRunSafe() !== r2) {
          abort('整备状态已变化，未执行替换');
          return;
        }
        const done = evaluateDrop(r2, freshSrc, freshTarget, { confirmed: true });
        if (!done || done.status !== 'ok') {
          toast(done && done.error ? done.error : '替换特质失败，请重试');
          return;
        }
        commitPlan(r2, freshSrc, done);
      }
      run().catch(function () {
        if (!disposed) toast('替换特质失败，请重试');
      });
    }

    function onPointerUp(ev) {
      if (disposed) return;
      const g = gesture;
      if (!g) return;
      if (!matchesPid(ev, g.pointerId)) return;
      let x = eventCoord(ev.clientX, g.lastX);
      let y = eventCoord(ev.clientY, g.lastY);
      if (x === 0 && y === 0 && (g.lastX !== 0 || g.lastY !== 0)) {
        x = g.lastX;
        y = g.lastY;
      }

      if (g.phase === 'pending') {
        endGesture(g, false);
        return;
      }
      if (g.phase !== 'drag') return;

      const alive = aliveForGesture(g);
      let target = null;
      if (alive) {
        g.source = alive.source;
        const hit = hitTest(x, y, ev && ev.target);
        target = resolveTargetFromElement(hit, g.source);
      }
      const sourceForCommit = g.source;
      endGesture(g, true);
      if (!alive) return;
      if (!target || target.kind === 'none') return;
      if (target.kind === 'outside') {
        toast(target.error || '弹层打开时只能在当前弹层内拖动');
        return;
      }

      const r = alive.r;
      const result = evaluateDrop(r, sourceForCommit, target, {});
      if (!result || result.status === 'none') return;
      if (result.status === 'outside' || result.status === 'error') {
        toast(result.error || '无法放置');
        return;
      }
      if (result.status === 'confirm') {
        handleConfirmDrop(r, sourceForCommit, target, result);
        return;
      }
      if (result.status === 'noop') return;
      if (result.status === 'ok') {
        commitPlan(r, sourceForCommit, result);
      }
    }

    function onPointerCancel(ev) {
      const g = gesture;
      if (!g) return;
      if (!matchesPid(ev, g.pointerId)) return;
      endGesture(g, g.phase === 'drag');
    }

    function onLostPointerCapture(ev) {
      const g = gesture;
      if (!g) return;
      if (g.phase === 'pending' && !g.captureCalled) return;
      if (!matchesPid(ev, g.pointerId)) return;
      endGesture(g, g.phase === 'drag');
    }

    function onKeyDown(ev) {
      if (!gesture) return;
      const key = ev && ev.key;
      const isEsc = key === 'Escape' || key === 'Esc' || (ev && ev.keyCode === 27);
      if (!isEsc) return;
      try { if (ev.preventDefault) ev.preventDefault(); } catch (e) { /* 忽略 */ }
      try { if (ev.stopPropagation) ev.stopPropagation(); } catch (e) { /* 忽略 */ }
      try { if (ev.stopImmediatePropagation) ev.stopImmediatePropagation(); } catch (e) { /* 忽略 */ }
      const g = gesture;
      endGesture(g, true);
    }

    function onGlobalPointerDownCapture() {
      if (clickGuard && !gesture) clearClickGuard();
    }

    function onWindowBlur() {
      if (clickGuard) clearClickGuard();
      if (gesture) {
        const g = gesture;
        endGesture(g, g.phase === 'drag');
      }
    }

    function onVisibilityChange() {
      if (!doc || !(doc.hidden === true || doc.visibilityState === 'hidden')) return;
      if (clickGuard) clearClickGuard();
      if (gesture) {
        const g = gesture;
        endGesture(g, g.phase === 'drag');
      }
    }

    function onDragStart(ev) {
      if (!gesture || disposed) return;
      try { if (ev.preventDefault) ev.preventDefault(); } catch (e) { /* 忽略 */ }
    }

    function onSelectStart(ev) {
      if (!gesture || disposed) return;
      try { if (ev.preventDefault) ev.preventDefault(); } catch (e) { /* 忽略 */ }
    }

    function onContextMenu(ev) {
      if (!gesture || disposed) return;
      try { if (ev.preventDefault) ev.preventDefault(); } catch (e) { /* 忽略 */ }
    }

    function mutationRecordsRelevant(records) {
      if (!records || !records.length) return false;
      let relevant = false;
      for (let i = 0; i < records.length; i++) {
        const rec = records[i];
        if (!rec) continue;
        if (rec.type === 'childList') {
          const ghost = gesture ? gesture.ghost : null;
          if (ghost) {
            const changed = [];
            if (rec.addedNodes) for (let a = 0; a < rec.addedNodes.length; a++) changed.push(rec.addedNodes[a]);
            if (rec.removedNodes) for (let r = 0; r < rec.removedNodes.length; r++) changed.push(rec.removedNodes[r]);
            let hasChanged = changed.length > 0;
            let onlyGhost = true;
            for (let c = 0; c < changed.length; c++) {
              const n = changed[c];
              if (n === ghost || (ghost.contains && ghost.contains(n))) continue;
              onlyGhost = false;
              break;
            }
            if (hasChanged && onlyGhost) continue;
          }
          relevant = true;
          break;
        }
        if (rec.type === 'attributes' && rec.attributeName && rec.attributeName.indexOf('data-') === 0) {
          relevant = true;
          break;
        }
      }
      return relevant;
    }

    function flushRelevantMutations() {
      if (!observer) return false;
      let records = null;
      try { records = observer.takeRecords(); } catch (e) { records = null; }
      return mutationRecordsRelevant(records);
    }

    function onDomMutations(records) {
      if (disposed || !gesture) return;
      const relevant = mutationRecordsRelevant(records);
      if (!relevant) return;
      const g = gesture;
      endGesture(g, g.phase === 'drag');
    }

    function setupObserver() {
      const MO = (win && win.MutationObserver) || (typeof MutationObserver !== 'undefined' ? MutationObserver : null);
      if (!MO) return;
      try {
        observer = new MO(onDomMutations);
        observer.observe(root, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['data-drag', 'data-drop', 'data-unit', 'data-return', 'data-drag-layer', 'data-bag', 'data-i', 'data-slot']
        });
      } catch (e) {
        observer = null;
      }
    }

    function cleanup() {
      if (disposed) return;
      disposed = true;
      confirmToken++;
      if (clickGuard) clearClickGuard();
      if (gesture) {
        const g = gesture;
        endGesture(g, false);
      }
      if (observer) {
        try { observer.disconnect(); } catch (e) { /* 忽略 */ }
        observer = null;
      }
      try { root.removeEventListener('pointerdown', onRootPointerDown, true); } catch (e) { /* 忽略 */ }
      if (evTarget && typeof evTarget.removeEventListener === 'function') {
        evTarget.removeEventListener('keydown', onKeyDown, true);
        evTarget.removeEventListener('dragstart', onDragStart, true);
        evTarget.removeEventListener('selectstart', onSelectStart, true);
        evTarget.removeEventListener('contextmenu', onContextMenu, true);
        evTarget.removeEventListener('pointerdown', onGlobalPointerDownCapture, true);
      }
      if (root && root !== evTarget && typeof root.removeEventListener === 'function') {
        root.removeEventListener('keydown', onKeyDown, true);
        root.removeEventListener('dragstart', onDragStart, true);
        root.removeEventListener('selectstart', onSelectStart, true);
        root.removeEventListener('contextmenu', onContextMenu, true);
        root.removeEventListener('pointerdown', onGlobalPointerDownCapture, true);
      }
      if (win && typeof win.removeEventListener === 'function') {
        win.removeEventListener('blur', onWindowBlur, false);
      }
      if (doc && typeof doc.removeEventListener === 'function') {
        doc.removeEventListener('visibilitychange', onVisibilityChange, false);
      }
    }
    cleanup.active = function () {
      if (disposed) return false;
      const g = gesture;
      if (!g || g.phase !== 'drag') return false;
      const alive = aliveForGesture(g);
      if (!alive) {
        endGesture(g, true);
        return false;
      }
      return true;
    };

    try {
      root.addEventListener('pointerdown', onRootPointerDown, true);
    } catch (e) {
      return cleanup;
    }
    if (evTarget && typeof evTarget.addEventListener === 'function') {
      evTarget.addEventListener('keydown', onKeyDown, true);
      evTarget.addEventListener('dragstart', onDragStart, true);
      evTarget.addEventListener('selectstart', onSelectStart, true);
      evTarget.addEventListener('contextmenu', onContextMenu, true);
      evTarget.addEventListener('pointerdown', onGlobalPointerDownCapture, true);
    }
    if (root && root !== evTarget && typeof root.addEventListener === 'function') {
      root.addEventListener('keydown', onKeyDown, true);
      root.addEventListener('dragstart', onDragStart, true);
      root.addEventListener('selectstart', onSelectStart, true);
      root.addEventListener('contextmenu', onContextMenu, true);
      root.addEventListener('pointerdown', onGlobalPointerDownCapture, true);
    }
    if (win && typeof win.addEventListener === 'function') {
      win.addEventListener('blur', onWindowBlur, false);
    }
    if (doc && typeof doc.addEventListener === 'function') {
      doc.addEventListener('visibilitychange', onVisibilityChange, false);
    }
    setupObserver();

    return cleanup;
  }

  W.Drag = W.Drag || {};
  W.Drag.mount = mount;
})();
