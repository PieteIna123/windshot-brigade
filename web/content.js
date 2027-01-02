// 扩展点在 data.js 后、发牌与奖励池创建前。编号与插入顺序也是存档和种子的一部分。
(function () {
  'use strict';
  const W = globalThis.WG;
  const D = W.D;
  const limits = {
    relics: { shield: 999, damage: 3 },
    skills: { damage: 3, shield: 999 },
    items: { restore: 999, oil: 3, calm: 1, shield: 999 }
  };
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  function register(kind, id, def) {
    if (!own(limits, kind) || typeof id !== 'string' || !/^[a-z][a-zA-Z0-9_]{0,39}$/.test(id) ||
        id in D[kind]) throw Error('无效或重复编号 ' + id);
    if (!def || !['name', 'desc'].every(k => typeof def[k] === 'string' && def[k].trim()))
      throw Error('缺少名称或描述 ' + id);
    if (kind === 'skills' && !own(D.jobs, def.job)) throw Error('无效职业 ' + id);
    if (kind !== 'relics' && (!Number.isInteger(def.cost) || def.cost < 0 || def.cost > 999))
      throw Error('无效体力消耗 ' + id);
    const fx = def.effects;
    if (!fx || !Object.keys(fx).length || typeof fx !== 'object' || Array.isArray(fx))
      throw Error('缺少效果 ' + id);
    for (const [k, n] of Object.entries(fx)) {
      if (!own(limits[kind], k) || !Number.isFinite(n) || n <= 0 || n > limits[kind][k] ||
          (k !== 'oil' && k !== 'damage' && !Number.isInteger(n))) throw Error('无效效果 ' + id + '.' + k);
    }
    D[kind][id] = Object.freeze({ ...def, effects: Object.freeze({ ...fx }) });
  }

  function total(kind, ids, effect) {
    let amount = 0;
    for (const id of new Set(ids || [])) {
      const def = own(D[kind], id) && D[kind][id];
      if (def && def.effects) amount += def.effects[effect] || 0;
    }
    return amount;
  }

  W.Content = { register, total };
  // 新条目在此按发布顺序追加。未装备的技能、未持有的遗物不参与结算。
})();
