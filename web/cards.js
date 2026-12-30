(function(){
  'use strict';
  const W = globalThis.WG ||= {};

  const FB = {
    jobs: ['gun', 'guard', 'medic'],
    traits: ['power', 'stout', 'quick', 'nimble', 'iron', 'care', 'blast', 'eye'],
    relics: ['heart', 'toll', 'fury', 'oath', 'spring', 'pack', 'loom', 'forge', 'mirror', 'dew', 'storm', 'sun', 'clock', 'rainbow', 'crown', 'purse'],
    items: ['oil', 'boots', 'fan', 'silk', 'slot', 'voucher'],
    skills: {
      gun: ['pierce', 'focus', 'cluster', 'nova', 'salvo'],
      guard: ['echo', 'bash', 'wall', 'bait', 'breaker'],
      medic: ['haste', 'pull', 'encore', 'revive', 'bloom']
    }
  };
  const FB_SKILLS = [].concat(FB.skills.gun, FB.skills.guard, FB.skills.medic);
  const CARD_PRICE = [0, 2, 3, 4, 5, 6];
  const RELIC_COST = { fury: 100, oath: 80, spring: 60 };
  const THIRD_CHANCE = 0.5;
  const TIER_ODDS = [
    [100, 0, 0, 0, 0],
    [52, 48, 0, 0, 0],
    [27, 38, 35, 0, 0],
    [16, 24, 31, 29, 0],
    [10, 15, 22, 26, 27]
  ];
  const UPGRADE_COST = [0, 4, 5, 6, 7, 0];
  const BASE_CAP = 12;
  const LEGACY_PREP_CAP = 12;
  const START_GOLD = 6;
  const REFRESH_COST = 1;

  function isObj(x){
    return x !== null && typeof x === 'object' && !Array.isArray(x);
  }

  function isInt(x){
    return typeof x === 'number' && Number.isFinite(x) && Math.floor(x) === x;
  }

  function own(o, k){
    return Object.prototype.hasOwnProperty.call(o, k);
  }

  function d(){
    return isObj(W.D) ? W.D : {};
  }

  function catalogKeys(cat){
    const D = d();
    if(cat === 'skills'){
      if(isObj(D.skills) && Object.keys(D.skills).length > 0) return Object.keys(D.skills);
      return FB_SKILLS.slice();
    }
    const map = D[cat];
    if(isObj(map)) return Object.keys(map);
    return (FB[cat] || []).slice();
  }

  function hasCatalogKey(cat, key){
    if(typeof key !== 'string' || !key) return false;
    return catalogKeys(cat).indexOf(key) >= 0;
  }

  function hasSkillKey(key){
    if(typeof key !== 'string' || !key) return false;
    const D = d();
    if(isObj(D.skills) && Object.keys(D.skills).length > 0) return own(D.skills, key);
    return FB_SKILLS.indexOf(key) >= 0;
  }

  function fallbackSkillJob(key){
    const jobs = Object.keys(FB.skills);
    for(let i = 0; i < jobs.length; i++){
      if(FB.skills[jobs[i]].indexOf(key) >= 0) return jobs[i];
    }
    return null;
  }

  function skillJobOf(key, skillJob){
    if(typeof key !== 'string') return null;
    const D = d();
    if(isObj(D.skills) && own(D.skills, key)){
      const sk = D.skills[key];
      if(sk && typeof sk.job === 'string') return sk.job;
    }
    if(typeof skillJob === 'function'){
      try{
        const v = skillJob(key);
        if(typeof v === 'string' && v) return v;
      }catch(e){}
    }
    if(isObj(skillJob) && typeof skillJob[key] === 'string') return skillJob[key];
    return fallbackSkillJob(key);
  }

  function skillKeysForJob(job, skillJob){
    const D = d();
    let keys = [];
    const skmap = D.skills;
    const hasSkills = isObj(skmap) && Object.keys(skmap).length > 0;

    if(hasSkills){
      const all = Object.keys(skmap);
      for(let i = 0; i < all.length; i++){
        if(skillJobOf(all[i], skillJob) === job) keys.push(all[i]);
      }
    }
    if(!keys.length && isObj(skillJob)){
      const mk = Object.keys(skillJob);
      for(let i = 0; i < mk.length; i++){
        if(typeof skillJob[mk[i]] === 'string' && skillJob[mk[i]] === job) keys.push(mk[i]);
      }
    }
    if(!keys.length && isObj(skillJob)){
      const v = skillJob[job];
      if(Array.isArray(v)) keys = v.filter(function(x){ return typeof x === 'string' && x; });
    }
    if(!keys.length && typeof skillJob === 'function'){
      try{
        const v = skillJob(job);
        if(Array.isArray(v)) keys = v.filter(function(x){ return typeof x === 'string' && x; });
        else if(typeof v === 'string' && v) keys = [v];
      }catch(e){}
    }
    if(!keys.length && !hasSkills){
      const fb = FB.skills[job];
      if(Array.isArray(fb)) keys = fb.slice();
    }

    const out = [];
    for(let i = 0; i < keys.length; i++){
      if(typeof keys[i] === 'string' && keys[i] && out.indexOf(keys[i]) < 0) out.push(keys[i]);
    }
    return out;
  }

  function rand(r){
    const D = d();
    if(typeof D.rand === 'function') return D.rand(r);
    let x = isInt(r.rng) ? r.rng : 1;
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    r.rng = x;
    return x / 4294967296;
  }

  function pick(r, arr){
    if(!Array.isArray(arr) || !arr.length) return undefined;
    const D = d();
    if(typeof D.pick === 'function') return D.pick(r, arr);
    return arr[Math.floor(rand(r) * arr.length)];
  }

  function pickDistinct(r, pool, n){
    const left = Array.isArray(pool) ? pool.slice() : [];
    const out = [];
    while(out.length < n && left.length){
      const v = pick(r, left);
      out.push(v);
      const at = left.indexOf(v);
      if(at >= 0) left.splice(at, 1);
    }
    return out;
  }

  function tierOdds(tier){
    const t = Math.max(1, Math.min(5, tier));
    return TIER_ODDS[t - 1];
  }

  function baseCapFor(round){
    const v = 5 + round;
    return v < BASE_CAP ? v : BASE_CAP;
  }

  function upgradeCostFor(tier, disc){
    if(tier >= 5) return 0;
    const base = UPGRADE_COST[tier] || 0;
    const d = (isInt(disc) && disc > 0) ? disc : 0;
    return Math.max(1, base - d);
  }

  function ecoValid(e){
    return isObj(e) &&
      isInt(e.round) && e.round >= 1 &&
      isInt(e.tier) && e.tier >= 1 && e.tier <= 5 &&
      isInt(e.disc) && e.disc >= 0 &&
      isInt(e.bonus) && e.bonus >= 0 &&
      isInt(e.temporary) && e.temporary >= 0 &&
      isInt(e.guarantee) && e.guarantee >= 0 && e.guarantee <= 5 &&
      (e.legacyExtra === undefined || (isInt(e.legacyExtra) && e.legacyExtra >= 0));
  }

  function newEco(){
    return { round: 1, tier: 1, disc: 0, bonus: 0, temporary: 0, guarantee: 0 };
  }

  function countPrepDone(r){
    let done = 0;
    const seenNodes = [];
    const seenIds = {};
    function mark(nd){
      if(!isObj(nd) || !nd.prepDone) return;
      if(typeof nd.id === 'string' && nd.id){
        if(seenIds[nd.id]) return;
        seenIds[nd.id] = true;
        done++;
        return;
      }
      if(seenNodes.indexOf(nd) >= 0) return;
      seenNodes.push(nd);
      done++;
    }
    if(Array.isArray(r.route)){
      for(let i = 0; i < r.route.length; i++){
        const layer = r.route[i];
        if(!Array.isArray(layer)) continue;
        for(let j = 0; j < layer.length; j++) mark(layer[j]);
      }
    }
    if(isObj(r.node)) mark(r.node);
    return done;
  }

  function hasPurseRelic(r){
    return Array.isArray(r.relics) && r.relics.indexOf('purse') >= 0;
  }

  function inferEconomy(r){
    let round = 1 + countPrepDone(r);
    const curPending = isObj(r.node) && !r.node.prepDone;
    if(r.step === 'camp' && round === 1 && !curPending && Array.isArray(r.shop) && r.shop.length > 0) round = 2;
    let tier = 1;
    const st = Math.floor(Number(r.stage));
    if(Number.isFinite(st)) tier = Math.max(1, Math.min(5, st));
    let disc = 0;
    if(tier < 5) disc = Math.min(UPGRADE_COST[tier] - 1, Math.max(0, round - 1));
    let bonus = 0;
    if(hasPurseRelic(r)) bonus = 2;
    return { round: round, tier: tier, disc: disc, bonus: bonus, temporary: 0, guarantee: 0 };
  }

  function legacyEligible(r){
    if(!isObj(r)) return false;
    if(r.step === 'camp') return true;
    if(r.step === 'battle' || r.step === 'loot'){
      return isObj(r.node) && r.node.prepDone === true;
    }
    return false;
  }

  function applyLegacyCap(r, e){
    delete e.legacyExtra;
    if(!legacyEligible(r)) return e;
    let target = LEGACY_PREP_CAP;
    const g = Number(r.gold);
    if(Number.isFinite(g) && g > target) target = Math.ceil(g);
    e.legacyExtra = 0;
    const temp = isInt(e.temporary) ? e.temporary : 0;
    const base = baseCapFor(e.round) + temp;
    if(base < target) e.legacyExtra = target - base;
    return e;
  }

  function readEco(r){
    if(isObj(r) && ecoValid(r.economy)) return r.economy;
    if(!isObj(r)) return { round: 1, tier: 1, disc: 0, bonus: 0, temporary: 0, guarantee: 0 };
    const inf = inferEconomy(r);
    const raw = isObj(r.economy) ? r.economy : null;
    if(raw){
      if(isInt(raw.round) && raw.round >= 1) inf.round = raw.round;
      if(isInt(raw.tier)) inf.tier = Math.max(1, Math.min(5, raw.tier));
      if(isInt(raw.disc) && raw.disc >= 0) inf.disc = raw.disc;
      if(isInt(raw.bonus) && raw.bonus >= 0) inf.bonus = raw.bonus;
      if(isInt(raw.temporary) && raw.temporary >= 0) inf.temporary = raw.temporary;
      if(isInt(raw.guarantee) && raw.guarantee >= 0 && raw.guarantee <= 5) inf.guarantee = raw.guarantee;
      if(own(raw, 'legacyExtra') && isInt(raw.legacyExtra) && raw.legacyExtra >= 0){
        inf.legacyExtra = raw.legacyExtra;
      }
      return inf;
    }
    return applyLegacyCap(r, inf);
  }

  function needsOpeningBudget(r){
    if(!isObj(r) || ecoValid(r.economy)) return false;
    if(isObj(r.economy)) return false;
    if(r.step !== 'plan') return false;
    if(Array.isArray(r.shop) && r.shop.length > 0) return false;
    const g = Number(r.gold);
    return !Number.isFinite(g) || g === 0;
  }

  function ensureEconomy(r){
    try{
      if(!isObj(r)) return false;
      if(ecoValid(r.economy)) return false;
      if(needsOpeningBudget(r)){
        const bonus = hasPurseRelic(r) ? 2 : 0;
        r.economy = newEco();
        r.economy.bonus = bonus;
        r.gold = START_GOLD + bonus;
        r.shop = [];
        const built = buildShop(r);
        if(built && !built.err){
          r.shop = built.shop;
          r.economy.guarantee = 0;
        }
        return true;
      }
      const hadRawEco = isObj(r.economy);
      const purseGift = !hadRawEco && hasPurseRelic(r) && legacyEligible(r);
      r.economy = readEco(r);
      if(purseGift){
        r.gold = (Number.isFinite(r.gold) ? r.gold : 0) + 2;
      }
      return true;
    }catch(err){
      return false;
    }
  }

  function prepareEco(r){
    if(isObj(r) && ecoValid(r.economy)) return true;
    ensureEconomy(r);
    return isObj(r) && ecoValid(r.economy);
  }

  function capOfEco(e){
    const bonus = isInt(e.bonus) ? e.bonus : 0;
    const temp = isInt(e.temporary) ? e.temporary : 0;
    const legacy = (isInt(e.legacyExtra) && e.legacyExtra > 0) ? e.legacyExtra : 0;
    return baseCapFor(e.round) + bonus + temp + legacy;
  }

  function nextCapOfEco(e){
    const bonus = isInt(e.bonus) ? e.bonus : 0;
    return baseCapFor(e.round + 1) + bonus;
  }

  function economy(r){
    try{
      const e = readEco(r);
      const tier = Math.max(1, Math.min(5, e.tier));
      return {
        round: e.round,
        cap: capOfEco(e),
        nextCap: nextCapOfEco(e),
        tier: tier,
        cost: upgradeCostFor(tier, e.disc),
        odds: tierOdds(tier).slice(),
        nextOdds: tier < 5 ? tierOdds(tier + 1).slice() : [],
        bonus: isInt(e.bonus) ? e.bonus : 0,
        temporary: isInt(e.temporary) ? e.temporary : 0
      };
    }catch(err){
      return { round: 0, cap: 0, nextCap: 0, tier: 1, cost: UPGRADE_COST[1], odds: TIER_ODDS[0].slice(), nextOdds: TIER_ODDS[1].slice(), bonus: 0, temporary: 0 };
    }
  }

  function startRun(r){
    try{
      if(!isObj(r)) return '状态无效';
      r.economy = newEco();
      r.gold = START_GOLD;
      r.shop = [];
      return roll(r, true);
    }catch(err){
      return '开局整备失败';
    }
  }

  function newPrep(r){
    try{
      if(!isObj(r)) return '状态无效';
      if(r.pending) return '请先完成合成技能选择';
      if(!ecoValid(r.economy)) ensureEconomy(r);
      const e = r.economy;
      if(!ecoValid(e)) return '经济数据异常';
      e.round = e.round + 1;
      if(e.tier < 5){
        e.disc = Math.min(UPGRADE_COST[e.tier] - 1, e.disc + 1);
      }else{
        e.disc = 0;
      }
      e.temporary = 0;
      if(own(e, 'legacyExtra')) e.legacyExtra = 0;
      r.gold = capOfEco(e);
      r.shop = [];
      return roll(r, true);
    }catch(err){
      return '整备刷新失败';
    }
  }

  function redeem(r){
    try{
      const ce = campError(r);
      if(ce) return ce;
      if(!isObj(r.items) || !isInt(r.items.voucher) || r.items.voucher <= 0) return '没有可用的补给券';
      if(!prepareEco(r)) return '经济数据异常';
      const e = r.economy;
      r.items.voucher = r.items.voucher - 1;
      e.temporary = e.temporary + 3;
      r.gold = (Number.isFinite(r.gold) ? r.gold : 0) + 3;
      return '';
    }catch(err){
      return '使用补给券失败';
    }
  }

  function upgrade(r){
    try{
      const ce = campError(r);
      if(ce) return ce;
      if(!prepareEco(r)) return '经济数据异常';
      const e = r.economy;
      if(e.tier >= 5) return '商店已满级';
      const cost = upgradeCostFor(e.tier, e.disc);
      const gold = Number.isFinite(r.gold) ? r.gold : 0;
      if(gold < cost) return '金币不足';
      r.gold = gold - cost;
      e.tier = e.tier + 1;
      e.disc = 0;
      e.guarantee = Math.max(e.guarantee, e.tier);
      return '';
    }catch(err){
      return '升级商店失败';
    }
  }

  function prepError(r){
    if(!isObj(r)) return '状态无效';
    if(r.step !== 'plan' && r.step !== 'camp') return '当前阶段不能整备';
    if(r.pending) return '请先完成合成技能选择';
    return '';
  }

  function campError(r){
    if(!isObj(r)) return '状态无效';
    if(r.step !== 'plan' && r.step !== 'camp') return '当前阶段不能整备';
    if(r.pending) return '请先完成合成技能选择';
    return '';
  }

  function getPlayer(r, i){
    if(!isObj(r) || !Array.isArray(r.team)) return null;
    if(!isInt(i) || i < 0 || i >= 3 || i >= r.team.length) return null;
    const p = r.team[i];
    return isObj(p) ? p : null;
  }

  function cardUidExists(r, uid){
    if(Array.isArray(r.cards)){
      for(let i = 0; i < r.cards.length; i++){
        const c = r.cards[i];
        if(isObj(c) && c.uid === uid) return true;
      }
    }
    if(Array.isArray(r.team)){
      for(let i = 0; i < r.team.length; i++){
        const p = r.team[i];
        if(isObj(p) && isObj(p.card) && p.card.uid === uid) return true;
      }
    }
    return false;
  }

  function takeNextUid(r){
    let uid = (isInt(r.uid) && r.uid >= 1) ? r.uid : 1;
    while(cardUidExists(r, uid)) uid++;
    r.uid = uid + 1;
    return uid;
  }

  function rollStar(r, odds){
    const w = (Array.isArray(odds) && odds.length === 5) ? odds : TIER_ODDS[0];
    let x = rand(r) * 100;
    for(let i = 0; i < 5; i++){
      if(!(w[i] > 0)) continue;
      x -= w[i];
      if(x < 0) return i + 1;
    }
    for(let i = 4; i >= 0; i--) if(w[i] > 0) return i + 1;
    return 1;
  }

  function makeProduct(type, key, star, gift, price, currency){
    return {
      type: type,
      key: key,
      star: star,
      gift: gift == null ? null : gift,
      price: price,
      currency: currency,
      sold: false
    };
  }

  function itemOffer(key){
    const D = d();
    if(key === 'slot') return { price: 3, currency: 'gems' };
    if(key === 'silk') return { price: 2, currency: 'gems' };
    if(key === 'voucher') return { price: 3, currency: 'gems' };
    const meta = isObj(D.items) && isObj(D.items[key]) ? D.items[key] : null;
    if(meta && isInt(meta.price) && meta.price >= 1 && meta.price <= 2){
      return { price: meta.price, currency: 'gold' };
    }
    if(key === 'oil') return { price: 2, currency: 'gold' };
    if(key === 'boots') return { price: 1, currency: 'gold' };
    if(key === 'fan') return { price: 2, currency: 'gold' };
    return { price: 1, currency: 'gold' };
  }

  function expectedCurrency(type, key){
    if(type === 'relic') return 'gems';
    if(type === 'item' && (key === 'slot' || key === 'silk' || key === 'voucher')) return 'gems';
    return 'gold';
  }

  function relicLifeError(r, key){
    if(!RELIC_COST[key]) return '';
    const life = Number(r && r.life);
    if(!Number.isFinite(life)) return '总生命数据异常，无法支付生命代价';
    if(life <= RELIC_COST[key]){
      return '总生命不足：需当前总生命严格高于' + RELIC_COST[key] + '才能获得该遗物';
    }
    return '';
  }

  function addTraitToPlayer(p, item, slot){
    const arr = [];
    for(let i = 0; i < p.traits.length; i++){
      const t = p.traits[i];
      if(!isObj(t) || typeof t.key !== 'string' || !isInt(t.star) || t.star < 1 || t.star > 5){
        return { err: '特质数据异常' };
      }
      arr.push({ key: t.key, star: t.star });
    }

    const key = item.key;
    const star = item.star;
    let same = 0;
    for(let i = 0; i < arr.length; i++){
      if(arr[i].key === key && arr[i].star === star) same++;
    }

    if(same >= 2 && star < 5){
      arr.push({ key: key, star: star });
      for(let s = star; s < 5; s++){
        while(true){
          const pos = [];
          for(let i = 0; i < arr.length; i++){
            if(arr[i].key === key && arr[i].star === s) pos.push(i);
          }
          if(pos.length < 3) break;
          arr[pos[0]] = { key: key, star: s + 1 };
          arr.splice(pos[2], 1);
          arr.splice(pos[1], 1);
        }
      }
      return { traits: arr };
    }

    if(isInt(slot) && slot >= 0){
      if(slot >= arr.length) return { err: '特质槽位无效' };
      if(arr[slot].key === key && arr[slot].star === star){
        return { err: '槽内已有同名同星特质，请选空槽或保留在背包' };
      }
      arr[slot] = { key: key, star: star };
      return { traits: arr };
    }
    if(slot === -1){
      const slots = isInt(p.slots) ? p.slots : 3;
      if(arr.length >= slots) return { err: '特质槽已满' };
      arr.push({ key: key, star: star });
      return { traits: arr };
    }
    return { err: '特质槽位无效' };
  }

  function findCardPairs(r){
    const counts = {};
    const order = [];
    const meta = {};
    function add(c){
      if(!isObj(c) || typeof c.job !== 'string' || !c.job) return;
      if(!isInt(c.star) || c.star < 1 || c.star >= 5) return;
      const k = c.job + '\u0001' + c.star;
      if(!counts[k]){
        counts[k] = 0;
        order.push(k);
        meta[k] = { job: c.job, star: c.star };
      }
      counts[k]++;
    }
    if(Array.isArray(r.team)){
      for(let i = 0; i < r.team.length; i++){
        const p = r.team[i];
        if(isObj(p)) add(p.card);
      }
    }
    if(Array.isArray(r.cards)){
      for(let i = 0; i < r.cards.length; i++) add(r.cards[i]);
    }
    const out = [];
    for(let i = 0; i < order.length; i++){
      if(counts[order[i]] === 2) out.push({ job: meta[order[i]].job, star: meta[order[i]].star });
    }
    return out;
  }

  function findTraitPairs(r){
    const counts = {};
    const order = [];
    const meta = {};
    function add(t){
      if(!isObj(t) || typeof t.key !== 'string' || !t.key) return;
      if(!isInt(t.star) || t.star < 1 || t.star >= 5) return;
      const k = t.key + '\u0001' + t.star;
      if(!counts[k]){
        counts[k] = 0;
        order.push(k);
        meta[k] = { key: t.key, star: t.star };
      }
      counts[k]++;
    }
    if(Array.isArray(r.traits)){
      for(let i = 0; i < r.traits.length; i++) add(r.traits[i]);
    }
    if(Array.isArray(r.team)){
      for(let i = 0; i < r.team.length; i++){
        const p = r.team[i];
        if(isObj(p) && Array.isArray(p.traits)){
          for(let j = 0; j < p.traits.length; j++) add(p.traits[j]);
        }
      }
    }
    const out = [];
    for(let i = 0; i < order.length; i++){
      if(counts[order[i]] === 2) out.push({ key: meta[order[i]].key, star: meta[order[i]].star });
    }
    return out;
  }

  function buildShop(r){
    const jobsAll = catalogKeys('jobs');
    const traitsAll = catalogKeys('traits');
    const itemsAll = catalogKeys('items');
    const relicsAll = catalogKeys('relics');
    if(!jobsAll.length) return { err: '职业池为空' };
    if(!traitsAll.length) return { err: '特质池为空' };
    if(!itemsAll.length) return { err: '物品池为空' };

    const eco = readEco(r);
    const tier = Math.max(1, Math.min(5, eco.tier));
    const odds = tierOdds(tier);

    const cards = [];
    for(let i = 0; i < 5; i++){
      const job = pick(r, jobsAll);
      const star = rollStar(r, odds);
      const gift = pick(r, traitsAll);
      cards.push(makeProduct('card', job, star, gift, CARD_PRICE[star], 'gold'));
    }

    const traits = [];
    for(let i = 0; i < 3; i++){
      const key = pick(r, traitsAll);
      const star = rollStar(r, odds);
      traits.push(makeProduct('trait', key, star, null, star, 'gold'));
    }

    const cardPairs = findCardPairs(r).filter(function(p){ return p.star <= tier; });
    if(cardPairs.length && rand(r) < THIRD_CHANCE){
      const pair = pick(r, cardPairs);
      const idx = Math.floor(rand(r) * cards.length);
      const gift = pick(r, traitsAll);
      cards[idx] = makeProduct('card', pair.job, pair.star, gift, CARD_PRICE[pair.star], 'gold');
    }

    const traitPairs = findTraitPairs(r).filter(function(p){ return p.star <= tier; });
    if(traitPairs.length && rand(r) < THIRD_CHANCE){
      const pair = pick(r, traitPairs);
      const idx = Math.floor(rand(r) * traits.length);
      traits[idx] = makeProduct('trait', pair.key, pair.star, null, pair.star, 'gold');
    }

    const guarantee = Math.min(tier, isInt(eco.guarantee) ? eco.guarantee : 0);
    if(guarantee >= 1 && cards.length){
      let has = false;
      for(let i = 0; i < cards.length; i++){
        if(cards[i] && cards[i].star >= guarantee){ has = true; break; }
      }
      if(!has){
        const idx = Math.floor(rand(r) * cards.length);
        const job = pick(r, jobsAll);
        const gift = pick(r, traitsAll);
        cards[idx] = makeProduct('card', job, guarantee, gift, CARD_PRICE[guarantee], 'gold');
      }
    }

    const ownedRelics = Array.isArray(r.relics) ? r.relics : [];
    const relicPool = relicsAll.filter(function(k){
      if(ownedRelics.indexOf(k) >= 0) return false;
      if(RELIC_COST[k] && relicLifeError(r, k)) return false;
      return true;
    });
    const chosenRelics = pickDistinct(r, relicPool, 2);
    const relicOffers = [];
    for(let i = 0; i < chosenRelics.length; i++){
      const price = 4 + Math.floor(rand(r) * 3);
      relicOffers.push(makeProduct('relic', chosenRelics[i], 1, null, price, 'gems'));
    }

    const needItems = 2 + (2 - chosenRelics.length);
    const chosenItems = [];
    let left = itemsAll.slice();
    while(chosenItems.length < needItems){
      if(!left.length) left = itemsAll.slice();
      const key = pick(r, left);
      chosenItems.push(key);
      const at = left.indexOf(key);
      if(at >= 0) left.splice(at, 1);
    }
    const itemOffers = [];
    for(let i = 0; i < chosenItems.length; i++){
      const info = itemOffer(chosenItems[i]);
      itemOffers.push(makeProduct('item', chosenItems[i], 1, null, info.price, info.currency));
    }

    return { shop: cards.concat(traits, relicOffers, itemOffers) };
  }

  function applyRelic(r, key){
    if(RELIC_COST[key]){
      const le = relicLifeError(r, key);
      if(le) return le;
      r.life = Number(r.life) - RELIC_COST[key];
    }
    if(key === 'heart'){
      const cap = Number.isFinite(r.cap) ? r.cap : 0;
      const life = Number.isFinite(r.life) ? r.life : 0;
      r.cap = cap + 150;
      r.life = life + 150;
    }else if(key === 'toll'){
      r.loss = 65;
    }else if(key === 'pack'){
      if(Array.isArray(r.team)){
        for(let i = 0; i < r.team.length; i++){
          const p = r.team[i];
          if(isObj(p)) p.slots = (isInt(p.slots) ? p.slots : 3) + 1;
        }
      }
    }else if(key === 'purse'){
      if(isObj(r.economy)){
        const oldBonus = isInt(r.economy.bonus) ? r.economy.bonus : 0;
        r.economy.bonus = oldBonus + 2;
      }
      const inPrep = r.step === 'plan' || r.step === 'camp';
      const settledRetry = (r.step === 'battle' || r.step === 'loot') &&
        isObj(r.node) && r.node.prepDone === true;
      if(inPrep || settledRetry){
        r.gold = (Number.isFinite(r.gold) ? r.gold : 0) + 2;
      }
    }else if(key === 'crown'){
      const cap = Number.isFinite(r.cap) ? r.cap : 0;
      r.cap = Math.max(0, cap - 100);
      const life = Number.isFinite(r.life) ? r.life : 0;
      if(life > r.cap) r.life = r.cap;
    }
    return '';
  }

  // 初始化单局队伍、初始职业卡、初始技能与物品。
  function init(r, roster, jobs, skillJob){
    try{
      if(!isObj(r) || !Array.isArray(roster) || !Array.isArray(jobs)) return '初始参数无效';
      if(roster.length !== 3 || jobs.length !== 3) return '初始队伍人数必须为三人';
      if(typeof skillJob !== 'string' || !skillJob || !hasCatalogKey('jobs', skillJob)) return '初始技能职业无效';
      const names = {};
      let first = -1;
      let pool = [];
      for(let i = 0; i < 3; i++){
        const m = roster[i];
        if(!isObj(m) || typeof m.name !== 'string' || !m.name.trim()) return '队员信息无效';
        if(names[m.name]) return '队员姓名重复';
        names[m.name] = true;
        const job = jobs[i];
        if(typeof job !== 'string' || !job) return '职业信息无效';
        if(!hasCatalogKey('jobs', job)) return '职业不存在';
        if(job === skillJob && first < 0){
          first = i;
          pool = skillKeysForJob(job, null);
        }
      }
      if(first < 0) return '初始技能职业不在队伍中';
      if(!pool.length) return '该职业没有可用技能';

      if(!isInt(r.rng)){
        r.rng = (typeof r.rng === 'number' && Number.isFinite(r.rng)) ? Math.floor(r.rng) : 1;
      }
      let sk = pick(r, pool);
      if(typeof sk !== 'string' || !sk) sk = pool[0];
      let uid = (isInt(r.uid) && r.uid >= 1) ? r.uid : 1;
      const team = [];
      for(let i = 0; i < 3; i++){
        const m = roster[i];
        const skills = [];
        if(i === first) skills.push(sk);
        team.push({
          name: m.name,
          look: m.look,
          card: { uid: uid++, job: jobs[i], star: 1 },
          traits: [],
          slots: 3,
          skills: skills,
          ammo: 0
        });
      }

      r.uid = uid;
      r.team = team;
      r.cards = [];
      r.skills = [];
      r.traits = [];
      r.relics = [];
      r.items = { boots: 1, oil: 1 };
      r.shop = [];
      r.offers = [];
      r.pending = null;
      if(r.step == null) r.step = 'plan';
      if(r.stage == null) r.stage = 1;
      if(r.gold == null) r.gold = 0;
      if(r.gems == null) r.gems = 3;
      if(r.life == null) r.life = 500;
      if(r.cap == null) r.cap = 500;
      if(r.loss == null) r.loss = 100;
      return '';
    }catch(e){
      return '初始化失败';
    }
  }

  // 整备阶段替换或卸下队员职业卡。
  function equip(r, i, uid){
    try{
      const pre = prepError(r);
      if(pre) return pre;
      const p = getPlayer(r, i);
      if(!p) return '队员不存在';
      if(!Array.isArray(r.cards) || !Array.isArray(r.skills) || !Array.isArray(p.skills)) return '状态异常';
      if(!isInt(uid) || uid < 0) return '职业卡参数无效';

      if(uid === 0){
        if(!isObj(p.card)) return '该队员未装备职业卡';
        const oldCard = p.card;
        const returned = p.skills.slice();
        p.skills = [];
        if(returned.length) r.skills.push.apply(r.skills, returned);
        r.cards.push(oldCard);
        p.card = null;
        p.ammo = 0;
        return '';
      }

      let found = -1;
      let duplicates = 0;
      for(let k = 0; k < r.cards.length; k++){
        const c = r.cards[k];
        if(isObj(c) && c.uid === uid){
          duplicates++;
          if(found < 0) found = k;
        }
      }
      if(found < 0) return '背包中没有这张职业卡';
      if(duplicates > 1) return '职业卡编号重复';
      const newCard = r.cards[found];
      if(!isObj(newCard) || typeof newCard.job !== 'string' || !hasCatalogKey('jobs', newCard.job)) return '职业卡数据异常';
      if(!isInt(newCard.star) || newCard.star < 1 || newCard.star > 5) return '职业卡数据异常';

      const oldCard = isObj(p.card) ? p.card : null;
      const oldJob = oldCard && typeof oldCard.job === 'string' ? oldCard.job : null;
      const newJob = newCard.job;
      const kept = [];
      const returned = [];
      for(let k = 0; k < p.skills.length; k++){
        const sk = p.skills[k];
        if(skillJobOf(sk, null) === newJob) kept.push(sk);
        else returned.push(sk);
      }

      r.cards.splice(found, 1);
      if(oldCard) r.cards.push(oldCard);
      p.card = newCard;
      p.skills = kept;
      if(returned.length) r.skills.push.apply(r.skills, returned);
      if(oldJob !== newJob || !isObj(p.card)) p.ammo = 0;
      return '';
    }catch(e){
      return '装备职业卡失败';
    }
  }

  // 整备阶段卸下队员职业卡：卡与技能退回背包，职业清空，弹药归普通，特质保留。
  function unequip(r, i){
    try{
      const pre = prepError(r);
      if(pre) return pre;
      const p = getPlayer(r, i);
      if(!p) return '队员不存在';
      if(!Array.isArray(r.cards) || !Array.isArray(r.skills) || !Array.isArray(p.skills)) return '状态异常';
      if(!isObj(p.card)) return '该队员未装备职业卡';
      const oldCard = p.card;
      if(typeof oldCard.job !== 'string' || !hasCatalogKey('jobs', oldCard.job)) return '职业卡数据异常';
      if(!isInt(oldCard.star) || oldCard.star < 1 || oldCard.star > 5) return '职业卡数据异常';
      const returned = p.skills.slice();
      r.cards.push(oldCard);
      if(returned.length) r.skills.push.apply(r.skills, returned);
      p.skills = [];
      p.card = null;
      p.ammo = 0;
      return '';
    }catch(e){
      return '卸下职业卡失败';
    }
  }

  // 整备阶段在普通弹与职业弹之间切换。
  function ammo(r, i){
    try{
      const pre = prepError(r);
      if(pre) return pre;
      const p = getPlayer(r, i);
      if(!p) return '队员不存在';
      if(!isObj(p.card) || typeof p.card.job !== 'string' || !p.card.job) return '该队员无职业，不能切换弹药';
      p.ammo = p.ammo === 1 ? 0 : 1;
      return '';
    }catch(e){
      return '切换弹药失败';
    }
  }

  // 返回所有可三合一（含已装备卡）的同职业同星级卡组。
  function groups(r){
    const out = [];
    if(!isObj(r)) return out;
    const map = {};
    const order = [];
    function add(c){
      if(!isObj(c) || typeof c.job !== 'string' || !c.job) return;
      if(!isInt(c.star) || c.star < 1 || c.star >= 5) return;
      const k = c.job + '\u0001' + c.star;
      if(!map[k]){
        map[k] = { job: c.job, star: c.star, uids: [] };
        order.push(k);
      }
      map[k].uids.push(c.uid);
    }
    if(Array.isArray(r.team)){
      for(let i = 0; i < r.team.length; i++){
        const p = r.team[i];
        if(isObj(p)) add(p.card);
      }
    }
    if(Array.isArray(r.cards)){
      for(let i = 0; i < r.cards.length; i++) add(r.cards[i]);
    }
    for(let i = 0; i < order.length; i++){
      const g = map[order[i]];
      if(g.uids.length >= 3) out.push({ job: g.job, star: g.star, uids: g.uids });
    }
    return out;
  }

  // 手动合成指定三张同职业同星级卡，并生成三选一技能奖励。
  function merge(r, uids){
    try{
      const pre = prepError(r);
      if(pre) return pre;
      if(!Array.isArray(r.cards) || !Array.isArray(r.skills) || !Array.isArray(r.team)) return '状态异常';
      if(!Array.isArray(uids) || uids.length !== 3) return '需要指定三张职业卡';
      const chosen = {};
      for(let i = 0; i < 3; i++){
        const u = uids[i];
        if(!isInt(u) || u <= 0 || chosen[u]) return '需要三张不同的有效职业卡';
        chosen[u] = true;
      }

      let job = null;
      let star = 0;
      let winner = -1;
      for(let i = 0; i < 3; i++){
        const u = uids[i];
        let found = null;
        let count = 0;
        for(let j = 0; j < r.team.length; j++){
          const p = r.team[j];
          if(isObj(p) && isObj(p.card) && p.card.uid === u){
            count++;
            found = { type: 'team', j: j, card: p.card };
          }
        }
        for(let k = 0; k < r.cards.length; k++){
          const c = r.cards[k];
          if(isObj(c) && c.uid === u){
            count++;
            found = { type: 'bag', card: c };
          }
        }
        if(count !== 1 || !found) return '职业卡不存在或编号重复';
        const c = found.card;
        if(!isObj(c) || typeof c.job !== 'string' || !hasCatalogKey('jobs', c.job)) return '职业卡数据异常';
        if(!isInt(c.star) || c.star < 1 || c.star > 5) return '职业卡数据异常';
        if(c.star >= 5) return '五星职业卡不能合成';
        if(job === null){
          job = c.job;
          star = c.star;
        }else if(c.job !== job || c.star !== star){
          return '只能合成同职业同星级的三张职业卡';
        }
        if(found.type === 'team' && (winner < 0 || found.j < winner)) winner = found.j;
      }

      for(let j = 0; j < r.team.length; j++){
        const p = r.team[j];
        if(isObj(p) && !Array.isArray(p.skills)) return '状态异常';
      }

      const pool = skillKeysForJob(job, null);
      if(pool.length < 3) return '该职业可用技能不足';
      const options = pickDistinct(r, pool, 3);
      if(options.length < 3) return '技能抽取失败';

      r.cards = r.cards.filter(function(c){
        return !(isObj(c) && chosen[c.uid] === true);
      });
      const newCard = { uid: takeNextUid(r), job: job, star: star + 1 };

      for(let j = 0; j < r.team.length; j++){
        const p = r.team[j];
        if(!isObj(p)) continue;
        const selectedEquipped = isObj(p.card) && chosen[p.card.uid] === true;
        if(j === winner){
          p.card = newCard;
          const kept = [];
          const returned = [];
          for(let k = 0; k < p.skills.length; k++){
            const sk = p.skills[k];
            if(skillJobOf(sk, null) === job) kept.push(sk);
            else returned.push(sk);
          }
          p.skills = kept;
          if(returned.length) r.skills.push.apply(r.skills, returned);
        }else if(selectedEquipped){
          p.card = null;
          if(p.skills.length) r.skills.push.apply(r.skills, p.skills);
          p.skills = [];
          p.ammo = 0;
        }
      }
      for(let j = 0; j < r.team.length; j++){
        const p = r.team[j];
        if(isObj(p) && !isObj(p.card)) p.ammo = 0;
      }
      if(winner < 0) r.cards.push(newCard);
      r.pending = { job: job, options: options };
      return '';
    }catch(e){
      return '合成失败';
    }
  }

  // 领取合成后的三选一技能，进入背包并解除待选状态。
  function choose(r, key){
    try{
      if(!isObj(r)) return '状态无效';
      if(r.step !== 'plan' && r.step !== 'camp') return '当前阶段不能整备';
      if(!isObj(r.pending) || !Array.isArray(r.pending.options)) return '没有待选技能';
      if(typeof key !== 'string' || r.pending.options.indexOf(key) < 0) return '技能不在候选列表中';
      if(typeof r.pending.job !== 'string' || skillJobOf(key, null) !== r.pending.job) return '技能与合成职业不符';
      if(!Array.isArray(r.skills)) return '状态异常';
      r.skills.push(key);
      r.pending = null;
      return '';
    }catch(e){
      return '选择技能失败';
    }
  }

  // 将背包技能装备到队员技能槽，可指定替换。
  function learn(r, i, key, slot){
    try{
      const pre = prepError(r);
      if(pre) return pre;
      const p = getPlayer(r, i);
      if(!p) return '队员不存在';
      if(slot === undefined) slot = -1;
      if(!isInt(slot) || slot < -1 || slot >= 3) return '技能槽位无效';
      if(typeof key !== 'string' || !hasSkillKey(key)) return '技能不存在';
      if(!Array.isArray(r.skills) || !Array.isArray(p.skills)) return '状态异常';
      if(!isObj(p.card) || typeof p.card.job !== 'string') return '该队员未装备职业卡';
      if(skillJobOf(key, null) !== p.card.job) return '技能与当前职业不符';
      if(p.skills.indexOf(key) >= 0) return '该队员已装备此技能';
      const bagAt = r.skills.indexOf(key);
      if(bagAt < 0) return '背包中没有该技能';

      let replaced = null;
      if(slot === -1){
        if(p.skills.length >= 3) return '技能槽已满';
      }else{
        if(slot >= p.skills.length) return '技能槽位无效';
        replaced = p.skills[slot];
      }

      r.skills.splice(bagAt, 1);
      if(replaced !== null){
        p.skills[slot] = key;
        r.skills.push(replaced);
      }else{
        p.skills.push(key);
      }
      return '';
    }catch(e){
      return '学习技能失败';
    }
  }

  // 卸下队员指定槽位的技能，退回背包。
  function forget(r, i, slot){
    try{
      const pre = prepError(r);
      if(pre) return pre;
      const p = getPlayer(r, i);
      if(!p) return '队员不存在';
      if(!Array.isArray(r.skills) || !Array.isArray(p.skills)) return '状态异常';
      if(!isInt(slot) || slot < 0 || slot >= p.skills.length) return '技能槽位无效';
      const old = p.skills.splice(slot, 1)[0];
      r.skills.push(old);
      return '';
    }catch(e){
      return '卸下技能失败';
    }
  }

  // 将背包特质装给队员；优先三合一连锁，未合成则入空槽或覆盖销毁。
  function trait(r, i, bagIndex, slot){
    try{
      const pre = prepError(r);
      if(pre) return pre;
      const p = getPlayer(r, i);
      if(!p) return '队员不存在';
      if(!Array.isArray(r.traits) || !Array.isArray(p.traits)) return '状态异常';
      if(!isInt(bagIndex) || bagIndex < 0 || bagIndex >= r.traits.length) return '背包中没有该特质';
      if(slot === undefined) slot = -1;
      if(!isInt(slot) || slot < -1) return '特质槽位无效';
      const item = r.traits[bagIndex];
      if(!isObj(item) || typeof item.key !== 'string' || !hasCatalogKey('traits', item.key)) return '特质数据异常';
      if(!isInt(item.star) || item.star < 1 || item.star > 5) return '特质星级无效';
      const res = addTraitToPlayer(p, item, slot);
      if(res.err) return res.err;
      r.traits.splice(bagIndex, 1);
      p.traits = res.traits;
      return '';
    }catch(e){
      return '装备特质失败';
    }
  }

  // 使用织机或蚕丝从队员身上取下特质，退回背包。
  function take(r, i, slot){
    try{
      const pre = prepError(r);
      if(pre) return pre;
      const p = getPlayer(r, i);
      if(!p) return '队员不存在';
      if(!Array.isArray(p.traits) || !Array.isArray(r.traits)) return '状态异常';
      if(!isInt(slot) || slot < 0 || slot >= p.traits.length) return '特质槽位无效';
      const hasLoom = Array.isArray(r.relics) && r.relics.indexOf('loom') >= 0;
      let useSilk = false;
      if(!hasLoom){
        if(!isObj(r.items) || !isInt(r.items.silk) || r.items.silk <= 0) return '需要织机遗物或蚕丝道具';
        useSilk = true;
      }
      const item = p.traits.splice(slot, 1)[0];
      r.traits.push(item);
      if(useSilk) r.items.silk = r.items.silk - 1;
      return '';
    }catch(e){
      return '取下特质失败';
    }
  }

  // 消耗一个扩槽道具，为指定队员增加一个特质槽。
  function expand(r, i){
    try{
      const pre = prepError(r);
      if(pre) return pre;
      const p = getPlayer(r, i);
      if(!p) return '队员不存在';
      if(!isObj(r.items) || !isInt(r.items.slot) || r.items.slot <= 0) return '没有特质槽扩展道具';
      r.items.slot = r.items.slot - 1;
      p.slots = (isInt(p.slots) ? p.slots : 3) + 1;
      return '';
    }catch(e){
      return '扩展特质槽失败';
    }
  }

  // 内部奖励入口：获得指定遗物并立即结算其副作用，不限制阶段。
  function grant(r, key){
    try{
      if(!isObj(r)) return '状态无效';
      if(typeof key !== 'string' || !hasCatalogKey('relics', key)) return '遗物不存在';
      if(Array.isArray(r.relics) && r.relics.indexOf(key) >= 0) return '已拥有该遗物';
      const le = relicLifeError(r, key);
      if(le) return le;
      if(key === 'purse' && !ecoValid(r.economy)) ensureEconomy(r);
      if(!Array.isArray(r.relics)) r.relics = [];
      const ar = applyRelic(r, key);
      if(ar) return ar;
      r.relics.push(key);
      return '';
    }catch(e){
      return '获得遗物失败';
    }
  }

  // 生成一页商店；普通刷新花1金，免费刷新仅限空货架首铺（step为plan或camp）。
  function roll(r, free){
    try{
      if(!isObj(r)) return '状态无效';
      const isFree = !!free;
      const ce = campError(r);
      if(ce) return ce;
      const budget = needsOpeningBudget(r);
      if(!ecoValid(r.economy)){
        ensureEconomy(r);
        if(budget && isFree && Array.isArray(r.shop) && r.shop.length > 0) return '';
      }
      if(!ecoValid(r.economy)) return '经济数据异常';
      if(isFree){
        if(Array.isArray(r.shop) && r.shop.length > 0) return '仅空货架可免费首铺';
      }else if(!Number.isFinite(r.gold) || r.gold < REFRESH_COST){
        return '金币不足';
      }
      const built = buildShop(r);
      if(built.err) return built.err;
      r.shop = built.shop;
      if(!isFree) r.gold = r.gold - REFRESH_COST;
      r.economy.guarantee = 0;
      return '';
    }catch(e){
      return '刷新商店失败';
    }
  }

  // 购买商店中未售罄的商品，保留售罄标识，不自动合成或出售。
  function buy(r, index){
    try{
      const ce = campError(r);
      if(ce) return ce;
      if(!Array.isArray(r.shop)) return '商店为空';
      if(!isInt(index) || index < 0 || index >= r.shop.length) return '商品不存在';
      const p = r.shop[index];
      if(!isObj(p)) return '商品异常';
      if(p.sold) return '商品已售罄';
      if(typeof p.price !== 'number' || !Number.isFinite(p.price) || p.price < 0) return '价格异常';
      if(p.currency !== 'gold' && p.currency !== 'gems') return '货币类型错误';

      const type = p.type;
      const key = p.key;
      let star = 1;
      if(type === 'card'){
        if(!hasCatalogKey('jobs', key)) return '职业卡无效';
        if(!isInt(p.star) || p.star < 1 || p.star > 5) return '星级无效';
        star = p.star;
      }else if(type === 'trait'){
        if(!hasCatalogKey('traits', key)) return '特质无效';
        if(!isInt(p.star) || p.star < 1 || p.star > 5) return '星级无效';
        star = p.star;
      }else if(type === 'relic'){
        if(!hasCatalogKey('relics', key)) return '遗物无效';
      }else if(type === 'item'){
        if(!hasCatalogKey('items', key)) return '物品无效';
      }else{
        return '商品类型错误';
      }
      if(p.currency !== expectedCurrency(type, key)) return '货币类型错误';

      const gift = (p.gift == null) ? null : p.gift;
      if(type === 'card'){
        if(typeof gift !== 'string' || !hasCatalogKey('traits', gift)) return '职业卡赠品特质无效';
      }else if(gift !== null){
        return '该商品不应附带赠品';
      }

      if(type === 'card' && r.cards !== undefined && !Array.isArray(r.cards)) return '背包数据异常';
      if((type === 'trait' || gift !== null) && r.traits !== undefined && !Array.isArray(r.traits)) return '特质数据异常';
      if(type === 'item' && r.items !== undefined && !isObj(r.items)) return '物品数据异常';
      if(type === 'relic' && Array.isArray(r.relics) && r.relics.indexOf(key) >= 0) return '已拥有该遗物';
      if(type === 'relic'){
        const le = relicLifeError(r, key);
        if(le) return le;
      }

      if(!prepareEco(r)) return '经济数据异常';
      const balance = Number.isFinite(r[p.currency]) ? r[p.currency] : 0;
      if(balance < p.price) return p.currency === 'gold' ? '金币不足' : '结晶不足';

      if(type === 'relic'){
        const gr = grant(r, key);
        if(gr) return gr;
        const now = Number.isFinite(r[p.currency]) ? r[p.currency] : balance;
        r[p.currency] = now - p.price;
      }else{
        r[p.currency] = balance - p.price;
      }

      if(type === 'card'){
        if(!Array.isArray(r.cards)) r.cards = [];
        r.cards.push({ uid: takeNextUid(r), job: key, star: star });
      }else if(type === 'trait'){
        if(!Array.isArray(r.traits)) r.traits = [];
        r.traits.push({ key: key, star: star });
      }else if(type === 'item'){
        if(!isObj(r.items)) r.items = {};
        const old = r.items[key];
        r.items[key] = (isInt(old) && old >= 0 ? old : 0) + 1;
      }
      if(gift !== null){
        if(!Array.isArray(r.traits)) r.traits = [];
        r.traits.push({ key: gift, star: star });
      }
      p.sold = true;
      return '';
    }catch(e){
      return '购买失败';
    }
  }

  W.Cards = {
    init: init,
    equip: equip,
    unequip: unequip,
    ammo: ammo,
    groups: groups,
    merge: merge,
    choose: choose,
    learn: learn,
    forget: forget,
    trait: trait,
    take: take,
    expand: expand,
    grant: grant,
    roll: roll,
    buy: buy,
    economy: economy,
    redeem: redeem,
    upgrade: upgrade,
    ensureEconomy: ensureEconomy,
    startRun: startRun,
    newPrep: newPrep
  };
})();
