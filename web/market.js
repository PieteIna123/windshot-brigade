(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const SPECIAL_BRIEF = {
    purse: '本局上限+2金',
    voucher: '本轮+3金'
  };

  const FALLBACK_WARN = {
    fury: '耗血 100',
    oath: '耗血 80',
    spring: '耗血 60',
    crown: '总生命上限-100'
  };

  const TYPE_LABEL = {
    card: '职业卡',
    trait: '特质',
    relic: '遗物',
    item: '道具'
  };

  const FALLBACK_ODDS = [
    [100, 0, 0, 0, 0],
    [52, 48, 0, 0, 0],
    [27, 38, 35, 0, 0],
    [16, 24, 31, 29, 0],
    [10, 15, 22, 26, 27]
  ];
  const FALLBACK_COST = [0, 4, 5, 6, 7];
  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  function hasOwn(obj, key) {
    return !!obj && Object.prototype.hasOwnProperty.call(obj, key);
  }

  function isObj(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function text(value) {
    return value === null || value === undefined ? '' : String(value);
  }

  function whole(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.round(n) : fallback;
  }

  function nonNeg(value) {
    const n = whole(value, 0);
    return n > 0 ? n : 0;
  }

  function clampStar(value) {
    let n = Math.floor(Number(value));
    if (!Number.isFinite(n) || n < 1) n = 1;
    if (n > 5) n = 5;
    return n;
  }

  function rawEsc(value) {
    return text(value).replace(/[&<>"']/g, function (ch) {
      return ESC_MAP[ch];
    });
  }

  function escOf(ctx, value) {
    const s = text(value);
    try {
      if (ctx && typeof ctx.esc === 'function') {
        const out = ctx.esc(s);
        if (typeof out === 'string') return out;
      }
    } catch (e) {
      // 使用本地转义兜底。
    }
    return rawEsc(s);
  }

  function iconOf(ctx, key, size) {
    const px = Math.max(10, whole(size, 18));
    try {
      if (ctx && typeof ctx.uiIcon === 'function') {
        const out = ctx.uiIcon(key, px);
        if (typeof out === 'string') return out;
      }
    } catch (e) {
      // 图标不可用时保留文字结构。
    }
    return '';
  }

  function jobClassOf(ctx, key) {
    let out = '';
    try {
      if (ctx && typeof ctx.jobClassKey === 'function') out = text(ctx.jobClassKey(key));
    } catch (e) {
      out = '';
    }
    if (out === 'gun' || out === 'guard' || out === 'medic') return out;
    return key === 'gun' || key === 'guard' || key === 'medic' ? key : 'empty';
  }

  function jobIconOf(ctx, key) {
    try {
      if (ctx && typeof ctx.jobIconKey === 'function') {
        const out = text(ctx.jobIconKey(key));
        if (out) return out;
      }
    } catch (e) {
      // 使用职业键兜底。
    }
    return key === 'gun' || key === 'guard' || key === 'medic' ? key : 'card';
  }

  function traitLabelOf(ctx, key) {
    try {
      if (ctx && typeof ctx.traitLabel === 'function') {
        const out = text(ctx.traitLabel(key));
        if (out) return out;
      }
    } catch (e) {
      // 使用键名兜底。
    }
    return text(key);
  }

  function traitValueOf(ctx, key, star) {
    try {
      if (ctx && typeof ctx.traitVal === 'function') {
        const out = text(ctx.traitVal(key, star));
        if (out) return out;
      }
    } catch (e) {
      // 使用说明首句兜底。
    }
    try {
      if (ctx && typeof ctx.getTrait === 'function') {
        const info = ctx.getTrait(key);
        if (isObj(info) && info.desc) {
          const first = text(info.desc).split(/[。；;]/)[0];
          if (first) return first;
        }
      }
    } catch (e) {
      // 忽略读取异常。
    }
    return '常驻增益';
  }

  function relicWarnOf(ctx, key) {
    try {
      if (ctx && typeof ctx.relicWarning === 'function') return text(ctx.relicWarning(key));
    } catch (e) {
      // 使用本地代价兜底。
    }
    return hasOwn(FALLBACK_WARN, key) ? FALLBACK_WARN[key] : '';
  }

  function itemCountOf(ctx, key) {
    try {
      if (ctx && typeof ctx.itemCount === 'function') {
        const n = Math.floor(Number(ctx.itemCount(key)));
        if (Number.isFinite(n) && n > 0) return n;
        if (Number.isFinite(n)) return 0;
      }
    } catch (e) {
      // 直接读取物品表兜底。
    }
    const items = ctx && ctx.r && isObj(ctx.r.items) ? ctx.r.items : {};
    const n = Math.floor(Number(items[key]));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function hasRelicOf(ctx, key) {
    try {
      if (ctx && typeof ctx.hasRelic === 'function') return !!ctx.hasRelic(key);
    } catch (e) {
      // 直接读取遗物表兜底。
    }
    const relics = ctx && ctx.r && Array.isArray(ctx.r.relics) ? ctx.r.relics : [];
    return relics.indexOf(key) >= 0;
  }

  function normalizeOdds(list) {
    const out = [];
    for (let i = 0; i < 5; i++) {
      const n = Array.isArray(list) ? Number(list[i]) : 0;
      if (!Number.isFinite(n) || n < 0) out.push(0);
      else if (n > 100) out.push(100);
      else out.push(Math.round(n));
    }
    return out;
  }

  // 纯读经济数据；规则仍由 cards.js 计算，本层只做展示兜底。
  function readEconomy(r) {
    let raw = null;
    try {
      if (W.Cards && typeof W.Cards.economy === 'function') raw = W.Cards.economy(r);
    } catch (e) {
      raw = null;
    }
    const has = isObj(raw);
    const src = has ? raw : {};

    const tierNum = Math.floor(Number(src.tier));
    const tier = Number.isFinite(tierNum) ? Math.max(1, Math.min(5, tierNum)) : 1;

    let round = Math.floor(Number(src.round));
    if (!Number.isFinite(round) || round < 1) round = 1;

    let bonus = nonNeg(src.bonus);
    let temporary = nonNeg(src.temporary);

    if (!has) {
      const relics = r && Array.isArray(r.relics) ? r.relics : [];
      bonus = relics.indexOf('purse') >= 0 ? 2 : 0;
      temporary = 0;
    }

    let cap = has ? nonNeg(src.cap) : (tier >= 5 ? 12 : 6) + bonus;
    let nextCap = has ? whole(src.nextCap, cap) : Math.min(12, tier >= 5 ? 12 : 7) + bonus;
    cap = Math.max(0, cap);
    nextCap = Math.max(0, nextCap);

    let cost = has ? nonNeg(src.cost) : FALLBACK_COST[tier];
    if (tier >= 5) cost = 0;

    let odds;
    if (has && Array.isArray(src.odds)) odds = normalizeOdds(src.odds);
    else odds = FALLBACK_ODDS[tier - 1].slice();

    let nextOdds;
    if (tier >= 5) nextOdds = [];
    else if (has && Array.isArray(src.nextOdds) && src.nextOdds.length) nextOdds = normalizeOdds(src.nextOdds);
    else nextOdds = FALLBACK_ODDS[tier].slice();

    // 升本保底以真实存档经济数据为准；公开 economy() 未带该字段时从 r.economy 读取。
    const rawEco = r && isObj(r.economy) ? r.economy : null;
    const guaranteeRaw = rawEco && rawEco.guarantee !== null && rawEco.guarantee !== undefined
      ? rawEco.guarantee
      : (has ? src.guarantee : 0);
    const guarantee = Math.max(0, Math.min(5, whole(guaranteeRaw, 0)));

    return {
      round: round,
      cap: cap,
      nextCap: nextCap,
      tier: tier,
      cost: cost,
      odds: odds,
      nextOdds: nextOdds,
      bonus: bonus,
      temporary: temporary,
      guarantee: guarantee
    };
  }

  function unlockStarOf(econ) {
    if (econ.tier >= 5 || !econ.nextOdds.length) return 0;
    let maxStar = 0;
    for (let i = 0; i < 5; i++) {
      if (econ.nextOdds[i] > 0) maxStar = i + 1;
    }
    return maxStar > econ.tier ? maxStar : Math.min(5, econ.tier + 1);
  }

  function starsMarkup(ctx, star) {
    const s = clampStar(star);
    return '<span class="mkt-stars" role="img" aria-label="' + escOf(ctx, s + '星') + '" title="' + escOf(ctx, s + '星') + '">'
      + '<span class="mkt-star-badge" aria-hidden="true">★ ' + escOf(ctx, s) + '</span>'
      + '</span>';
  }

  function currencyOf(cur) {
    if (cur === 'gems') {
      return { cls: 'is-gems', icon: 'gems', unit: '结晶', full: '结晶', poor: '结晶不足' };
    }
    return { cls: 'is-gold', icon: 'gold', unit: '金', full: '金币', poor: '金币不足' };
  }

  function describe(ctx, g) {
    let d = null;
    try {
      if (ctx && typeof ctx.describeGood === 'function') {
        const out = ctx.describeGood(g);
        if (isObj(out)) d = out;
      }
    } catch (e) {
      d = null;
    }

    const gType = g && (g.type === 'card' || g.type === 'trait' || g.type === 'relic' || g.type === 'item') ? g.type : 'item';
    const gKey = g && g.key !== null && g.key !== undefined ? text(g.key) : '';

    if (!d) {
      d = {
        type: gType,
        key: gKey,
        name: gKey || TYPE_LABEL[gType],
        desc: '',
        icon: gType,
        star: clampStar(g && g.star),
        showStars: gType === 'card' || gType === 'trait',
        brief: '',
        cur: g && g.currency === 'gems' ? 'gems' : 'gold',
        price: Math.max(0, whole(g && g.price, 0)),
        giftKey: g && g.gift ? text(g.gift) : '',
        sold: !!(g && g.sold)
      };
    }

    const type = d.type === 'card' || d.type === 'trait' || d.type === 'relic' || d.type === 'item' ? d.type : gType;
    const key = d.key !== null && d.key !== undefined ? text(d.key) : gKey;
    const cur = d.cur === 'gems' ? 'gems' : (d.cur === 'gold' ? 'gold' : (g && g.currency === 'gems' ? 'gems' : 'gold'));
    const priceRaw = d.price !== null && d.price !== undefined ? d.price : (g ? g.price : 0);
    const price = Math.max(0, whole(priceRaw, 0));
    const star = clampStar(d.star !== null && d.star !== undefined ? d.star : (g ? g.star : 1));
    const giftKey = d.giftKey !== null && d.giftKey !== undefined && d.giftKey !== ''
      ? text(d.giftKey)
      : (g && g.gift ? text(g.gift) : '');
    const sold = !!(d.sold || (g && g.sold));

    return {
      type: type,
      key: key,
      name: text(d.name) || key || TYPE_LABEL[type] || '商品',
      desc: text(d.desc),
      brief: text(d.brief),
      icon: text(d.icon) || type,
      star: star,
      showStars: d.showStars !== undefined ? !!d.showStars : (type === 'card' || type === 'trait'),
      cur: cur,
      price: price,
      giftKey: giftKey,
      sold: sold
    };
  }

  function ownedCardCount(r, job, star) {
    const j = text(job);
    const s = clampStar(star);
    let count = 0;
    const team = r && Array.isArray(r.team) ? r.team : [];
    for (let i = 0; i < team.length; i++) {
      const p = team[i];
      const c = p && isObj(p.card) ? p.card : null;
      if (c && text(c.job) === j && clampStar(c.star) === s) count++;
    }
    const cards = r && Array.isArray(r.cards) ? r.cards : [];
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      if (isObj(c) && text(c.job) === j && clampStar(c.star) === s) count++;
    }
    return count;
  }

  function priceTagHtml(ctx, info, d, sold) {
    return '<span class="mkt-price ' + info.cls + (sold ? ' is-sold' : '') + '" title="' + escOf(ctx, d.price + ' ' + info.full) + '">'
      + iconOf(ctx, info.icon, 15)
      + '<b>' + escOf(ctx, d.price) + '</b><i>' + escOf(ctx, info.unit) + '</i>'
      + '</span>';
  }

  function buyButtonHtml(ctx, info, d, index, poor, shortfall) {
    if (d.sold) {
      return '<button type="button" class="mkt-buy is-sold" data-act="buy" data-index="' + index + '" disabled aria-label="已售出" title="商品已售出">已售</button>';
    }
    if (poor) {
      return '<button type="button" class="mkt-buy is-poor" data-act="buy" data-index="' + index + '" title="' + escOf(ctx, info.full + '不足，还差 ' + shortfall + ' ' + info.full) + '" aria-label="' + escOf(ctx, '余额不足，购买' + d.name + '还差' + shortfall + info.full) + '">' + escOf(ctx, info.poor) + '</button>';
    }
    return '<button type="button" class="mkt-buy" data-act="buy" data-index="' + index + '" title="' + escOf(ctx, '花费 ' + d.price + ' ' + info.full + ' 购买' + d.name) + '" aria-label="' + escOf(ctx, '购买' + d.name + '，价格' + d.price + info.full) + '">购买</button>';
  }

  function jobCardHtml(ctx, r, g, index, gold, gems) {
    const d = describe(ctx, g);
    const info = currencyOf(d.cur);
    const have = d.cur === 'gems' ? gems : gold;
    const shortfall = Math.max(0, d.price - have);
    const poor = !d.sold && shortfall > 0;
    const star = clampStar(d.star);
    const jobCls = jobClassOf(ctx, d.key);
    const iconKey = jobIconOf(ctx, d.key);

    let giftName = '';
    let giftHtml = '<span class="mkt-gift-none">无赠品特质</span>';
    if (d.giftKey) {
      giftName = traitLabelOf(ctx, d.giftKey);
      giftHtml = '<span class="mkt-gift-tag" aria-hidden="true">赠</span>'
        + '<span class="mkt-gift-name">' + escOf(ctx, giftName) + '</span>'
        + '<b class="mkt-gift-star">' + escOf(ctx, star + '星') + '</b>';
    }

    const canMerge = star < 5 && !d.sold && ownedCardCount(r, d.key, star) === 2;
    const mergeHint = canMerge
      ? '<span class="mkt-merge-hint">' + iconOf(ctx, 'swap', 11) + '<span>三缺一 · 买下即三合一</span></span>'
      : '';

    const cls = 'mkt-card mkt-job job-' + jobCls + ' s' + star + ' cur-' + d.cur
      + (star >= 4 ? ' is-shiny' : '')
      + (d.sold ? ' is-sold' : '')
      + (poor ? ' is-poor' : '');

    const aria = '查看' + d.name + '职业卡详情，' + star + '星，'
      + (giftName ? '赠品' + star + '星' + giftName : '无赠品') + '，价格' + d.price + info.full
      + (canMerge ? '，已有两张同星卡，买下可三合一' : '');

    return '<article class="' + cls + '" data-good-index="' + index + '">'
      + '<button type="button" class="mkt-card-body" data-act="good-info" data-index="' + index + '" aria-label="' + escOf(ctx, aria) + '">'
      + '<span class="mkt-card-top"><span class="mkt-stamp">' + iconOf(ctx, iconKey, 20) + '</span>' + starsMarkup(ctx, star) + '</span>'
      + '<b class="mkt-name">' + escOf(ctx, d.name) + '</b>'
      + '<span class="mkt-gift-line' + (d.giftKey ? '' : ' is-none') + '">' + giftHtml + '</span>'
      + mergeHint
      + '</button>'
      + '<div class="mkt-card-foot">' + priceTagHtml(ctx, info, d, d.sold) + buyButtonHtml(ctx, info, d, index, poor, shortfall) + '</div>'
      + (d.sold ? '<span class="mkt-sold-stamp" aria-hidden="true">已售</span>' : '')
      + '</article>';
  }

  function traitCardHtml(ctx, g, index, gold, gems) {
    const d = describe(ctx, g);
    const info = currencyOf(d.cur);
    const have = d.cur === 'gems' ? gems : gold;
    const shortfall = Math.max(0, d.price - have);
    const poor = !d.sold && shortfall > 0;
    const star = clampStar(d.star);
    const val = traitValueOf(ctx, d.key, star);
    const iconKey = d.icon || 'trait';

    const cls = 'mkt-card mkt-trait type-trait s' + star + ' cur-' + d.cur
      + (star >= 4 ? ' is-shiny' : '')
      + (d.sold ? ' is-sold' : '')
      + (poor ? ' is-poor' : '');

    const aria = '查看' + d.name + '特质详情，' + star + '星，' + val + '，价格' + d.price + info.full;

    return '<article class="' + cls + '" data-good-index="' + index + '">'
      + '<button type="button" class="mkt-card-body" data-act="good-info" data-index="' + index + '" aria-label="' + escOf(ctx, aria) + '">'
      + '<span class="mkt-card-top"><span class="mkt-stamp">' + iconOf(ctx, iconKey, 21) + '</span>' + starsMarkup(ctx, star) + '</span>'
      + '<b class="mkt-name">' + escOf(ctx, d.name) + '</b>'
      + '<span class="mkt-trait-val" title="' + escOf(ctx, val) + '">' + escOf(ctx, val) + '</span>'
      + '</button>'
      + '<div class="mkt-card-foot">' + priceTagHtml(ctx, info, d, d.sold) + buyButtonHtml(ctx, info, d, index, poor, shortfall) + '</div>'
      + (d.sold ? '<span class="mkt-sold-stamp" aria-hidden="true">已售</span>' : '')
      + '</article>';
  }

  function propCardHtml(ctx, g, index, gold, gems) {
    const d = describe(ctx, g);
    const info = currencyOf(d.cur);
    const have = d.cur === 'gems' ? gems : gold;
    const shortfall = Math.max(0, d.price - have);
    const poor = !d.sold && shortfall > 0;
    const type = d.type === 'relic' ? 'relic' : 'item';
    const kindLabel = type === 'relic' ? '遗物' : '道具';
    let brief = hasOwn(SPECIAL_BRIEF, d.key) ? SPECIAL_BRIEF[d.key] : '';
    if (!brief) brief = d.brief || d.desc || (type === 'relic' ? '遗物效果' : '道具效果');
    const warn = type === 'relic' ? relicWarnOf(ctx, d.key) : '';
    const iconKey = d.icon || type;

    const tagHtml = warn
      ? '<span class="mkt-cost-tag" title="' + escOf(ctx, '获得代价：' + warn) + '">' + iconOf(ctx, 'heart', 11) + '<span>' + escOf(ctx, warn) + '</span></span>'
      : '<span class="mkt-kind-tag is-' + type + '">' + escOf(ctx, kindLabel) + '</span>';

    const cls = 'mkt-card mkt-prop mkt-' + type + ' type-' + type + ' cur-' + d.cur
      + (warn ? ' has-cost' : '')
      + (d.sold ? ' is-sold' : '')
      + (poor ? ' is-poor' : '');

    const aria = '查看' + d.name + kindLabel + '详情，' + brief + (warn ? '，代价' + warn : '') + '，价格' + d.price + info.full;

    return '<article class="' + cls + '" data-good-index="' + index + '">'
      + '<button type="button" class="mkt-card-body" data-act="good-info" data-index="' + index + '" aria-label="' + escOf(ctx, aria) + '">'
      + '<span class="mkt-prop-head"><span class="mkt-stamp">' + iconOf(ctx, iconKey, 14) + '</span><b class="mkt-name">' + escOf(ctx, d.name) + '</b>' + tagHtml + '</span>'
      + '<span class="mkt-prop-effect" title="' + escOf(ctx, brief) + '">' + escOf(ctx, brief) + '</span>'
      + '</button>'
      + '<div class="mkt-card-foot">' + priceTagHtml(ctx, info, d, d.sold) + buyButtonHtml(ctx, info, d, index, poor, shortfall) + '</div>'
      + (d.sold ? '<span class="mkt-sold-stamp" aria-hidden="true">已售</span>' : '')
      + '</article>';
  }

  function voucherButtonHtml(ctx, count) {
    if (count <= 0) return '';
    const tip = '消耗 1 张补给券：本轮金币上限与余额 +3（剩余 ' + count + ' 张）';
    return '<button type="button" class="mkt-btn mkt-btn-voucher" data-act="redeem" title="' + escOf(ctx, tip) + '" aria-label="' + escOf(ctx, '使用补给券，' + tip) + '">'
      + '<span class="mkt-voucher-tag" aria-hidden="true">券</span>'
      + '<span>补给券×' + escOf(ctx, count) + '</span>'
      + '<em>本轮+3金</em>'
      + '</button>';
  }

  function upgradeButtonHtml(ctx, econ, gold) {
    if (econ.tier >= 5 || econ.cost <= 0) {
      return '<button type="button" class="mkt-btn mkt-btn-up is-max" data-act="upgrade" disabled title="已达五本满级，无需再升" aria-label="已达五本满级">'
        + iconOf(ctx, 'trophy', 16)
        + '<span>已满本</span>'
        + '</button>';
    }
    const deficit = Math.max(0, econ.cost - gold);
    const poor = deficit > 0;
    const nextTier = Math.min(5, econ.tier + 1);
    const tip = poor
      ? ('金币不足，升本还差 ' + deficit + ' 金；升至 ' + nextTier + ' 本需 ' + econ.cost + ' 金')
      : ('花费 ' + econ.cost + ' 金升至 ' + nextTier + ' 本，当前货架保留，下一批必出 ' + nextTier + ' 星职业卡');
    const aria = '升本，花费 ' + econ.cost + ' 金升至 ' + nextTier + ' 本' + (poor ? '，金币不足，还差 ' + deficit + ' 金' : '');
    return '<button type="button" class="mkt-btn mkt-btn-up' + (poor ? ' is-poor' : '') + '" data-act="upgrade" data-cost="' + econ.cost + '" title="' + escOf(ctx, tip) + '" aria-label="' + escOf(ctx, aria) + '">'
      + iconOf(ctx, 'up', 16)
      + '<span>升本 · ' + escOf(ctx, econ.cost + '金') + '</span>'
      + '</button>';
  }

  function ladderHtml(ctx, tier) {
    let html = '<span class="mkt-ladder" aria-label="' + escOf(ctx, '商店阶段：' + tier + '本，共5本') + '">';
    for (let n = 1; n <= 5; n++) {
      const cls = 'mkt-pip'
        + (n < tier ? ' is-open' : '')
        + (n === tier ? ' is-open is-now' : '')
        + (n === tier + 1 ? ' is-next' : '');
      html += '<span class="' + cls + '" title="' + escOf(ctx, n + '本：最高 ' + n + '星') + '">'
        + iconOf(ctx, 'star', 10) + '<span>' + n + '</span></span>';
    }
    html += '</span>';
    return html;
  }

  function guaranteeHintHtml(ctx, econ) {
    let cls = 'is-next';
    let icon = 'star';
    let main = '';
    let note = '';
    let tip = '';

    if (econ.guarantee > 0) {
      const gStar = clampStar(econ.guarantee);
      cls = 'is-active';
      icon = 'card';
      main = '下批必出 ' + gStar + ' 星职业卡';
      note = '升级后、刷新前';
      tip = '升本已生效：刷新前下一批必出 ' + gStar + ' 星职业卡';
    } else if (econ.tier < 5) {
      const nextStar = Math.min(5, econ.tier + 1);
      main = '升本后，下批必出 ' + nextStar + ' 星职业卡';
      tip = '升至 ' + nextStar + ' 本后，下一批必出 ' + nextStar + ' 星职业卡';
    } else {
      cls = 'is-max';
      icon = 'trophy';
      main = '最高可出 5 星';
      tip = '已达五本满级，无升本保底；当前最高可出 5 星';
    }

    return '<span class="mkt-guarantee ' + cls + '" title="' + escOf(ctx, tip) + '"' + (cls === 'is-active' ? ' role="status"' : '') + '>'
      + iconOf(ctx, icon, 13)
      + '<b>' + escOf(ctx, main) + '</b>'
      + (note ? '<em>' + escOf(ctx, note) + '</em>' : '')
      + '</span>';
  }

  function headHtml(ctx, econ, gold, voucherCount) {
    const hasGuarantee = econ.guarantee > 0;
    return '<header class="mkt-head' + (hasGuarantee ? ' has-guarantee' : '') + '">'
      + '<div class="mkt-head-main">'
      + '<div class="mkt-tier-seal" aria-label="' + escOf(ctx, '商店等级 ' + econ.tier + ' 本') + '">'
      + iconOf(ctx, 'shop', 15) + '<b>' + escOf(ctx, econ.tier + '本') + '</b>'
      + '</div>'
      + upgradeButtonHtml(ctx, econ, gold)
      + '<div class="mkt-head-info">'
      + '<div class="mkt-head-title">'
      + '<b class="mkt-round">第 ' + escOf(ctx, econ.round) + ' 轮</b>'
      + '<span class="mkt-dot" aria-hidden="true">·</span>'
      + '<span class="mkt-phase">阶段 ' + escOf(ctx, econ.tier) + '/5</span>'
      + '<span class="mkt-next-cap" title="' + escOf(ctx, '下轮整备金币 ' + econ.nextCap + ' 金') + '">'
      + iconOf(ctx, 'gold', 13) + '<span>下轮金币</span><b>' + escOf(ctx, econ.nextCap) + '</b><i>金</i>'
      + '</span>'
      + '</div>'
      + '<div class="mkt-head-sub">'
      + ladderHtml(ctx, econ.tier)
      + guaranteeHintHtml(ctx, econ)
      + '</div>'
      + '</div>'
      + '</div>'
      + '<div class="mkt-head-btns">'
      + '<button type="button" class="mkt-btn mkt-btn-rates" data-act="rates" title="查看各星概率、升本与补给规则">'
      + iconOf(ctx, 'target', 15) + '<span>概率</span></button>'
      + voucherButtonHtml(ctx, voucherCount)
      + '</div>'
      + '</header>';
  }

  function groupHeadHtml(ctx, iconKey, title, note) {
    return '<div class="mkt-group-head">'
      + '<span class="mkt-gtitle">' + iconOf(ctx, iconKey, 15) + '<b>' + escOf(ctx, title) + '</b></span>'
      + (note ? '<span class="mkt-gnote">' + escOf(ctx, note) + '</span>' : '')
      + '</div>';
  }

  // 右侧交易摊位：沿用商品原索引，按职业卡、特质、遗物/道具分层同屏展示。
  function shop(ctx) {
    const c = isObj(ctx) ? ctx : {};
    const r = c.r && isObj(c.r) ? c.r : {};
    const econ = readEconomy(r);
    const gold = Math.max(0, whole(r.gold, 0));
    const gems = Math.max(0, whole(r.gems, 0));
    const voucherCount = itemCountOf(c, 'voucher');
    const goods = Array.isArray(r.shop) ? r.shop : [];

    const jobs = [];
    const traits = [];
    const props = [];
    for (let i = 0; i < goods.length; i++) {
      const g = goods[i];
      if (!g || typeof g !== 'object') continue;
      if (g.type === 'card') jobs.push({ g: g, index: i });
      else if (g.type === 'trait') traits.push({ g: g, index: i });
      else props.push({ g: g, index: i });
    }
    const total = jobs.length + traits.length + props.length;
    const rootCls = 'market-shop' + (c.shopFresh ? ' is-restock' : '') + (total ? '' : ' is-empty');

    let html = '<div class="' + rootCls + '" data-market-root="1">';
    html += headHtml(c, econ, gold, voucherCount);

    if (!total) {
      html += '<div class="mkt-empty-body">'
        + '<div class="mkt-empty-ic">' + iconOf(c, 'shop', 40) + '</div>'
        + '<h3>摊位还没开张</h3>'
        + '<button type="button" class="mkt-btn mkt-empty-btn" data-act="free-roll">' + iconOf(c, 'shop', 18) + '<span>免费开张</span></button>'
        + '</div></div>';
      return html;
    }

    let jobHtml = '';
    for (let i = 0; i < jobs.length; i++) {
      jobHtml += jobCardHtml(c, r, jobs[i].g, jobs[i].index, gold, gems);
    }
    let traitHtml = '';
    for (let i = 0; i < traits.length; i++) {
      traitHtml += traitCardHtml(c, traits[i].g, traits[i].index, gold, gems);
    }
    let propHtml = '';
    for (let i = 0; i < props.length; i++) {
      propHtml += propCardHtml(c, props[i].g, props[i].index, gold, gems);
    }

    html += '<div class="mkt-body">';
    html += '<section class="mkt-group mkt-group-jobs" aria-label="职业卡">'
      + groupHeadHtml(c, 'card', '职业卡', '')
      + '<div class="mkt-job-row">' + (jobHtml || '<div class="mkt-slot-empty">本次暂无职业卡</div>') + '</div>'
      + '</section>';

    html += '<div class="mkt-group-lower">'
      + '<section class="mkt-subgroup mkt-group-traits" aria-label="特质，同名同星三合一">'
      + groupHeadHtml(c, 'trait', '特质', '同名同星三合一')
      + '<div class="mkt-trait-row">' + (traitHtml || '<div class="mkt-slot-empty">本次暂无特质</div>') + '</div>'
      + '</section>'
      + '<section class="mkt-subgroup mkt-group-props" aria-label="遗物与道具">'
      + groupHeadHtml(c, 'relic', '遗物 · 道具', '')
      + '<div class="mkt-prop-grid">' + (propHtml || '<div class="mkt-slot-empty">本次暂无遗物或道具</div>') + '</div>'
      + '</section>'
      + '</div>';
    html += '</div></div>';
    return html;
  }

  // 升本详情弹窗：由 camp.js 通过 openModal 展示。
  function rates(ctx) {
    const c = isObj(ctx) ? ctx : {};
    const r = c.r && isObj(c.r) ? c.r : {};
    const econ = readEconomy(r);
    const maxed = econ.tier >= 5;
    const nextStar = unlockStarOf(econ);
    const gold = Math.max(0, whole(r.gold, 0));
    const voucherCount = itemCountOf(c, 'voucher');
    const hasPurse = hasRelicOf(c, 'purse');

    const curTier = econ.tier + '本';
    const nextTier = maxed ? '满本' : Math.min(5, econ.tier + 1) + '本';

    const capParts = [];
    if (econ.bonus > 0) capParts.push('常驻 +' + econ.bonus + ' 金');
    if (econ.temporary > 0) capParts.push('本轮补给券 +' + econ.temporary + ' 金');
    const capDetail = capParts.length ? '（含' + capParts.join('、') + '）' : '';

    let oddsRows = '';
    for (let i = 0; i < 5; i++) {
      const star = i + 1;
      const curVal = econ.odds[i] > 0 ? econ.odds[i] : 0;
      const hasNext = !maxed;
      const nextVal = hasNext ? (econ.nextOdds[i] > 0 ? econ.nextOdds[i] : 0) : 0;
      const rowCls = 'mkt-odds-row s' + star
        + (star === econ.tier ? ' is-cap' : '')
        + (hasNext && star === nextStar ? ' is-next-star' : '');
      oddsRows += '<div class="' + rowCls + '" role="row">'
        + '<span class="mkt-odds-star s' + star + '" role="cell">' + iconOf(c, 'star', 14) + '<b>' + star + '星</b></span>'
        + '<span class="mkt-odds-val is-cur" role="cell">' + escOf(c, curVal + '%') + '</span>'
        + '<span class="mkt-odds-arrow" aria-hidden="true">→</span>'
        + '<span class="mkt-odds-val ' + (hasNext ? 'is-next' : 'is-none') + '" role="cell">' + (hasNext ? escOf(c, nextVal + '%') : '—') + '</span>'
        + '</div>';
    }

    const oddsNote = maxed
      ? '表中为基础概率，不含对子补第三份。已达五本满级，不再升本，职业与特质最高抽取 5 星。'
      : '表中为基础概率，不含对子补第三份与升本保底。职业与特质最高抽到本级（' + econ.tier + '星），升至 5 本后满级，不再升本。';

    const costText = maxed ? '已满本' : econ.cost + ' 金';
    const purseState = hasPurse ? '当前已持有' : '当前未持有';
    const voucherState = voucherCount > 0 ? '当前持有 ×' + voucherCount : '当前未持有';

    return '<div class="market-rates">'
      + '<div class="mkt-rate-hero">'
      + '<div class="mkt-rate-seal" aria-label="' + escOf(c, '当前商店 ' + curTier) + '">'
      + iconOf(c, 'shop', 17) + '<b>' + escOf(c, curTier) + '</b></div>'
      + '<div class="mkt-rate-hero-main">'
      + '<h3>' + escOf(c, '第 ' + econ.round + ' 轮 · 商店 ' + curTier) + '</h3>'
      + '<p>本轮实发上限 <b>' + escOf(c, econ.cap + ' 金') + '</b>' + escOf(c, capDetail)
      + ' · 下轮预计 <b>' + escOf(c, econ.nextCap + ' 金') + '</b></p>'
      + '</div>'
      + '<div class="mkt-rate-cost"><small>' + escOf(c, maxed ? '商店等级' : '当前升本费') + '</small>'
      + '<b>' + escOf(c, costText) + '</b></div>'
      + '</div>'

      + '<section class="mkt-rate-sec">'
      + '<div class="mkt-rate-sechead"><h3>' + iconOf(c, 'star', 18) + '<span>各星基础概率</span></h3>'
      + '<em>' + escOf(c, '当前 ' + curTier + ' → ' + (maxed ? '满本' : '下一级 ' + nextTier)) + '</em></div>'
      + '<div class="mkt-odds-table" role="table" aria-label="各星基础概率">'
      + '<div class="mkt-odds-head" role="row">'
      + '<span role="columnheader">星级</span>'
      + '<span role="columnheader">' + escOf(c, '当前 ' + curTier) + '</span>'
      + '<span role="columnheader" aria-hidden="true"></span>'
      + '<span role="columnheader">' + escOf(c, maxed ? '满本' : '下一级 ' + nextTier) + '</span>'
      + '</div>'
      + oddsRows
      + '</div>'
      + '<p class="mkt-rate-note">' + iconOf(c, 'card', 14) + '<span>' + escOf(c, oddsNote) + '</span></p>'
      + '</section>'

      + '<div class="mkt-rate-grid">'
      + '<section class="mkt-rate-sec">'
      + '<div class="mkt-rate-sechead"><h3>' + iconOf(c, 'up', 18) + '<span>升本与刷新</span></h3><em>升本不换货</em></div>'
      + '<ul class="mkt-rate-list">'
      + '<li><b>升本费递减：</b>当前升本费 <b>' + escOf(c, costText) + '</b>；基础依次 4 / 5 / 6 / 7 金（升至 2 / 3 / 4 / 5 本）。每进入新轮当前升本费 -1，最低 1 金；升本后下一档重置为基础价。</li>'
      + '<li><b>升本生效与保底：</b>升本不动当前货架，新等级在下次刷新或新轮生效。升本后下一批至少 1 张新等级职业卡，连续升本按最高档保底。</li>'
      + '<li><b>刷新与标价：</b>刷新固定 1 金；1–5 星职业卡价 2 / 3 / 4 / 5 / 6 金，特质价格等于星级（1–5 金）。</li>'
      + '</ul>'
      + '</section>'

      + '<section class="mkt-rate-sec">'
      + '<div class="mkt-rate-sechead"><h3>' + iconOf(c, 'gold', 18) + '<span>金币与例外</span></h3><em>本轮清零</em></div>'
      + '<ul class="mkt-rate-list">'
      + '<li><b>整备金币：</b>开局第 1 轮 6 金；每个新节点战后首次整备上限 +1 并补满，基础封顶 12 金。</li>'
      + '<li><b>清零与重试：</b>离开整备前往下一关时金币清零；重试保留金币与当前货架，不重复发放。</li>'
      + '<li><b>凑对例外：</b>基础概率之外，恰好已有 2 张同职业同星卡或 2 份同名同星特质时，刷新有机会补入第 3 张，职业卡与特质两类对子各按 50% 判定，仅 1–4 星参与三合一。</li>'
      + '</ul>'
      + '</section>'
      + '</div>'

      + '<section class="mkt-rate-sec mkt-rate-bags">'
      + '<div class="mkt-rate-sechead"><h3>' + iconOf(c, 'bag', 18) + '<span>聚宝袋与补给券</span></h3><em>上限加成</em></div>'
      + '<div class="mkt-bag-grid">'
      + '<div class="mkt-bagcard is-purse"><span class="mkt-bag-ic">' + iconOf(c, 'relic', 20) + '</span>'
      + '<div><b>聚宝袋 <small>遗物</small></b><p>本局金币上限 +2，获得后即刻生效。' + escOf(c, purseState) + (econ.bonus > 0 ? escOf(c, '；常驻上限加成 +' + econ.bonus + ' 金') : '') + '。</p></div></div>'
      + '<div class="mkt-bagcard is-voucher"><span class="mkt-bag-ic">' + iconOf(c, 'item', 20) + '</span>'
      + '<div><b>补给券 <small>道具</small></b><p>消耗 1 张，仅本轮金币上限与余额 +3；可留到以后使用。' + escOf(c, voucherState) + (econ.temporary > 0 ? escOf(c, '；本轮已用 +' + econ.temporary + ' 金') : '') + '。</p></div></div>'
      + '</div>'
      + '<p class="mkt-rate-note">' + iconOf(c, 'gold', 14) + '<span>' + escOf(c, '当前金币 ' + gold + ' / ' + econ.cap + ' 金') + escOf(c, capDetail) + '；商品余额不足会直接标注「金币不足」或「结晶不足」。</span></p>'
      + '</section>'
      + '</div>';
  }

  const Market = W.Market || (W.Market = {});
  Market.shop = shop;
  Market.rates = rates;
})();
