(function () {
  'use strict';

  const W = globalThis.WG ||= {};
  const D = W.D ||= {};

  // 公开数据目录：职业、技能、特质、遗物、物品、角色名册。
  const jobs = {
    gun: {
      name: '风铳手',
      ammo: '分裂弹',
      ammoDesc: '一炮分成三发，平分伤害。每发都能炸出完整弹坑。',
      desc: '三弹齐发，平分伤害，各炸一个完整弹坑',
      color: '#e56b4a'
    },
    guard: {
      name: '重装卫',
      ammo: '重装护卫弹',
      ammoDesc: '命中队友后，替其承受下一次直击。无法代挡爆炸伤害，不会治疗或炸坑。',
      desc: '命中队友，替其承受下次直击。自身减伤 12%',
      color: '#4d8fd6'
    },
    medic: {
      name: '疗愈师',
      ammo: '辅助治疗弹',
      ammoDesc: '瞄准队友治疗，轻抛到脚边可自疗。优先治疗直击目标，否则选范围内最近的有效目标。',
      desc: '可治疗队友，也可打脚边自疗；治疗量提高 25%',
      color: '#3fb984'
    }
  };

  // 战斗和整备共用装填说明。切换费用由所在界面给出。
  D.ammoInfo = function (jobKey, loaded) {
    const job = jobKey && jobs[jobKey];
    const special = !!job && Number(loaded) === 1;
    return {
      name: special ? job.ammo : '普通弹',
      desc: special ? job.ammoDesc || job.desc : '单发攻击，直击敌人并在落点爆炸、炸坑。直击目标不会再受同一次爆炸伤害。',
      next: job ? (special ? '普通弹' : job.ammo) : ''
    };
  };

  const skills = {
    pierce: {
      name: '钻地',
      desc: '本炮消耗20体力，弹道可钻入地面最多90像素，仅本次投弹生效。',
      job: 'gun',
      cost: 20
    },
    focus: {
      name: '凝神',
      desc: '本炮消耗30体力，直击伤害+70%，仅本次投弹生效。',
      job: 'gun',
      cost: 30
    },
    cluster: {
      name: '簇爆',
      desc: '本炮消耗35体力，爆炸半径+26像素且伤害+15%，仅本次投弹生效。',
      job: 'gun',
      cost: 35
    },
    nova: {
      name: '新星',
      desc: '本炮消耗45体力，本炮伤害+68%，仅本次投弹生效。',
      job: 'gun',
      cost: 45
    },
    salvo: {
      name: '齐爆',
      desc: '本炮消耗35体力，在落点左右各65像素追加1颗35%伤害小爆炸，仅本次投弹生效。',
      job: 'gun',
      cost: 35
    },
    echo: {
      name: '回震',
      desc: '本炮消耗35体力，将自身累计代挡伤害×1.5附加本炮并清空蓄能，仅本次投弹生效。蓄能上限为自身最大生命的1.5倍。',
      job: 'guard',
      cost: 35
    },
    bash: {
      name: '盾击',
      desc: '本炮消耗45体力，将自身全部盾值×1.8附加本炮并清空盾值，仅本次投弹生效。',
      job: 'guard',
      cost: 45
    },
    wall: {
      name: '护墙',
      desc: '消耗30体力，立即为自身增加55点护盾，本战有效。',
      job: 'guard',
      cost: 30
    },
    bait: {
      name: '诱敌',
      desc: '本炮消耗20体力，嘲讽敌方直至自身下次正式行动结束。',
      job: 'guard',
      cost: 20
    },
    breaker: {
      name: '破阵',
      desc: '本炮消耗25体力，伤害+30%、炸坑半径+30像素，仅本次投弹生效。',
      job: 'guard',
      cost: 25
    },
    haste: {
      name: '疾援',
      desc: '支援命中队友时消耗25体力，目标速度+30%，本战持续且不叠加。',
      job: 'medic',
      cost: 25
    },
    pull: {
      name: '牵引',
      desc: '支援命中队友时消耗35体力，目标下次正式行动的剩余等待时间减半，仅该次行动生效。',
      job: 'medic',
      cost: 35
    },
    encore: {
      name: '再演',
      desc: '支援命中存活队友时消耗55体力，目标立即获得1次额外行动，不可连锁触发。',
      job: 'medic',
      cost: 55
    },
    revive: {
      name: '复苏',
      desc: '支援命中时消耗60体力，复活1名倒地友军并恢复其35%最大生命，立即生效。',
      job: 'medic',
      cost: 60
    },
    bloom: {
      name: '溢盾',
      desc: '本次支援（对队友或自疗）消耗25体力，治疗量+80%且溢出治疗转为等量护盾（护盾上限为自身最大生命），仅本次治疗生效。',
      job: 'medic',
      cost: 25
    }
  };

  const traits = {
    power: {
      name: '强攻',
      desc: '常驻无代价：自身本局攻击+10%/星，最高5星。'
    },
    stout: {
      name: '壮实',
      desc: '常驻无代价：自身本局最大生命+12%/星，最高5星。'
    },
    quick: {
      name: '疾行',
      desc: '常驻无代价：自身本局速度+6%/星，最高5星。'
    },
    nimble: {
      name: '精力',
      desc: '常驻无代价：自身本局体力上限+8点/星，最高5星。'
    },
    iron: {
      name: '铁骨',
      desc: '常驻无代价：自身本局减伤+5%/星，最高5星。'
    },
    care: {
      name: '仁心',
      desc: '常驻无代价：自身本局治疗+15%/星，最高5星。'
    },
    blast: {
      name: '扩爆',
      desc: '常驻无代价：自身本局爆炸半径+5像素/星，最高5星。'
    },
    eye: {
      name: '鹰眼',
      desc: '常驻无代价：自身本局直击加成+15%/星，最高5星。'
    }
  };

  const relics = {
    heart: {
      name: '心核',
      desc: '获得时无代价使总生命上限与当前总生命各+150，本局生效。'
    },
    toll: {
      name: '渡资',
      desc: '常驻无代价：本局每人阵亡时总生命损失由100降为65。'
    },
    fury: {
      name: '狂怒',
      desc: '获得时消耗总生命100且不可致死，本局全员攻击+40%。'
    },
    oath: {
      name: '誓约',
      desc: '获得时消耗总生命80且不可致死，本局全员最大生命+45%。'
    },
    spring: {
      name: '泉息',
      desc: '获得时消耗总生命60且不可致死，本局全员治疗+50%、速度+12%。'
    },
    pack: {
      name: '行囊',
      desc: '获得时无代价，每名队员特质槽+1，本局生效。'
    },
    loom: {
      name: '织机',
      desc: '常驻无代价：本局整备取下特质时不销毁且不耗蚕丝，直接归还背包。'
    },
    forge: {
      name: '锻炉',
      desc: '每次开战无代价，我方每名队员获得60点护盾，本战有效。'
    },
    mirror: {
      name: '镜盾',
      desc: '每次代挡无代价，护卫者蓄能按2倍累计；护卫者受击时反弹所受伤害70%，反弹不递归。'
    },
    dew: {
      name: '凝露',
      desc: '我方主动治疗时，溢出量无代价累计给治疗者；其下次攻击附加等量伤害后清零，本局循环生效。蓄能上限为治疗者最大生命。'
    },
    storm: {
      name: '雷暴',
      desc: '我方每次直击无代价，在落点左右各120像素追加1次40%伤害爆炸，不递归触发。'
    },
    sun: {
      name: '炽阳',
      desc: '常驻无代价：本局我方直击伤害额外+60%。'
    },
    clock: {
      name: '时轮',
      desc: '常驻无代价：本局我方每累计第4次正式行动，行动者立即获得1次额外投弹。'
    },
    rainbow: {
      name: '彩虹',
      desc: '我方同炮激活3个技能且直击时无代价，全体敌人额外承受本炮总攻击150%伤害，每炮限1次。'
    },
    crown: {
      name: '王冠',
      desc: '获得时总生命上限-100并将当前总生命压至新上限，全员体力上限+35，本局生效。'
    },
    purse: {
      name: '聚宝袋',
      desc: '获得时无代价，本局整备金币上限+2并即刻生效；整备中购入时余额同步+2；首次通关的战后奖励从下次整备补满时生效，已整备节点重试时在战斗或战利品阶段获得则余额立即+2，不重复发放。'
    }
  };

  const items = {
    oil: {
      action: 'Digit4',
      cost: 20, effects: { oil: 0.5 },
      name: '枪油',
      desc: '投弹前消耗1份和20体力，使自身下一炮伤害+50%，仅下一炮生效。'
    },
    boots: {
      action: 'Digit5',
      cost: 0, effects: { restore: 45 },
      name: '飞靴',
      desc: '使用消耗1份和0体力，立刻为自身恢复45体力，可超过体力上限。'
    },
    fan: {
      action: 'Digit6',
      cost: 10, effects: { calm: 1 },
      name: '折风扇',
      desc: '使用消耗1份和10体力，使当前风归零，持续至本次投弹结束。'
    },
    silk: {
      name: '蚕丝',
      desc: '整备时消耗1份，免费取下自身1个特质并归还背包，不销毁该特质。'
    },
    slot: {
      name: '扣带',
      desc: '整备时消耗1份，为1名队员增加1个特质槽，本局持续生效。'
    },
    voucher: {
      name: '补给券',
      desc: '整备时消耗1张，使本次整备金币上限与余额各+3，仅本轮生效；未使用可留至以后。'
    }
  };

  const cast = [
    { name: '岚铃', look: 0 },
    { name: '焰梨', look: 1 },
    { name: '雪苓', look: 2 },
    { name: '艾玟', look: 3 },
    { name: '栗帆', look: 4 },
    { name: '苔娜', look: 5 },
    { name: '绯兔', look: 6 },
    { name: '莺翎', look: 7 },
    { name: '泡芙', look: 8 },
    { name: '赤棘', look: 9 },
    { name: '月绒', look: 10 },
    { name: '曦羽', look: 11 }
  ];

  const JOB_BASE = {
    gun: { hp: 150, atk: 80, speed: 108, armor: 0, heal: 1 },
    guard: { hp: 230, atk: 66, speed: 90, armor: 0.12, heal: 1 },
    medic: { hp: 165, atk: 64, speed: 114, armor: 0, heal: 1.25 }
  };
  const EMPTY_BASE = { hp: 115, atk: 50, speed: 95, armor: 0, heal: 1 };
  const HP_STAR = [0, 1, 1.18, 1.43, 1.72, 2];
  const ATK_STAR = [0, 1, 1.4, 1.95, 2.55, 3.25];
  const TRAIT_TEXT = {
    power: function (s) { return '攻击+' + (s * 10) + '%'; },
    stout: function (s) { return '生命+' + (s * 12) + '%'; },
    quick: function (s) { return '速度+' + (s * 6) + '%'; },
    nimble: function (s) { return '体力+' + (s * 8) + '点'; },
    iron: function (s) { return '减伤+' + (s * 5) + '%'; },
    care: function (s) { return '治疗+' + (s * 15) + '%'; },
    blast: function (s) { return '爆炸半径+' + (s * 5) + '像素'; },
    eye: function (s) { return '直击加成+' + (s * 15) + '%'; }
  };

  function clampStar(v) {
    let n = Math.floor(Number(v));
    if (!Number.isFinite(n) || n < 1) n = 1;
    if (n > 5) n = 5;
    return n;
  }

  function round4(v) {
    return Math.round(v * 10000) / 10000;
  }

  // 以 r.rng 整数推进确定性随机数，返回 [0,1) 并原地更新 r.rng。
  D.rand = function (r) {
    r.rng = ((r.rng >>> 0) + 0x6D2B79F5) >>> 0;
    let t = r.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // 用 r 的随机流随机取数组元素。
  D.pick = function (r, arr) {
    if (!arr || !arr.length) return undefined;
    return arr[Math.floor(D.rand(r) * arr.length)];
  };

  // 按职业星级、特质、遗物顺序汇总面板；百分比同类相加，减伤上限70%，速度上限250。
  D.stats = function (r, p) {
    const jobKey = D.job(p);
    const knownJob = jobKey !== null &&
      Object.prototype.hasOwnProperty.call(JOB_BASE, jobKey);
    const info = knownJob ? JOB_BASE[jobKey] : EMPTY_BASE;
    const cardStar = knownJob && p && p.card ? clampStar(p.card.star) : 1;

    const ts = {
      power: 0,
      stout: 0,
      quick: 0,
      nimble: 0,
      iron: 0,
      care: 0,
      blast: 0,
      eye: 0
    };
    if (p && Array.isArray(p.traits)) {
      for (let i = 0; i < p.traits.length; i++) {
        const tr = p.traits[i];
        if (!tr || typeof tr.key !== 'string') continue;
        if (!Object.prototype.hasOwnProperty.call(ts, tr.key)) continue;
        ts[tr.key] = Math.min(5, ts[tr.key] + clampStar(tr.star));
      }
    }

    const e = {
      atk: ts.power * 0.10 + (D.has(r, 'fury') ? 0.40 : 0),
      hp: ts.stout * 0.12 + (D.has(r, 'oath') ? 0.45 : 0),
      speed: ts.quick * 0.06 + (D.has(r, 'spring') ? 0.12 : 0),
      heal: ts.care * 0.15 + (D.has(r, 'spring') ? 0.50 : 0),
      crit: ts.eye * 0.15 + (D.has(r, 'sun') ? 0.60 : 0)
    };

    const baseSpeed = info.speed;
    const maxHp = Math.round(info.hp * HP_STAR[cardStar] * (1 + e.hp));
    const atk = Math.round(info.atk * ATK_STAR[cardStar] * (1 + e.atk));
    const speed = Math.round(Math.min(250, baseSpeed * (1 + e.speed)));
    const maxSp = Math.round(100 + ts.nimble * 8 + (D.has(r, 'crown') ? 35 : 0));
    const radius = Math.round(55 + ts.blast * 5);
    const armor = round4(Math.min(0.70, info.armor + ts.iron * 0.05));
    const heal = round4(info.heal * (1 + e.heal));
    const crit = round4(0.20 + e.crit);

    return {
      maxHp: maxHp,
      atk: atk,
      speed: speed,
      maxSp: maxSp,
      radius: radius,
      armor: armor,
      heal: heal,
      crit: crit,
      baseSpeed: baseSpeed
    };
  };

  // 返回指定特质在 star 星时的中文数值文本。
  D.traitText = function (key, star) {
    if (typeof key !== 'string' ||
      !Object.prototype.hasOwnProperty.call(TRAIT_TEXT, key)) return '';
    return TRAIT_TEXT[key](clampStar(star));
  };

  // 返回队员当前职业键，无卡或空职业返回 null。
  D.job = function (p) {
    return p && p.card && p.card.job ? p.card.job : null;
  };

  // 返回单局是否持有指定遗物。
  D.has = function (r, key) {
    return !!(r && Array.isArray(r.relics) && r.relics.indexOf(key) !== -1);
  };

  D.jobs = jobs;
  D.skills = skills;
  D.traits = traits;
  D.relics = relics;
  D.items = items;
  D.cast = cast;
})();
