(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  // 逻辑层常量：与 physics.js 的公开弹道参数保持一致。
  const GRAVITY = 600;
  const WIND_ACCEL = 8;
  const SPLIT_OFFSETS = [-2, 0, 2];
  const SPLIT_MULTS = [0.96194, 1, 1.04574];
  const ACTION_BASE = 1000;
  const SWAP_COST = 12;
  const MOVE_PX_PER_SP = 4;
  const BLAST_FLOOR = 0.35;
  const TARGET_CENTER_UP = 18;
  const PREVIEW_LEN = 600;
  const LOG_LIMIT = 80;
  // 1.0.14 数值修正：护盾与蓄能设上限，避免满血自疗无限叠盾 / 无限蓄能（战斗僵持）。
  const SHIELD_CAP_MULT = 1;      // 护盾上限 = 自身最大生命 × 1
  const DEW_CAP_MULT = 1;         // 凝露蓄能上限 = 自身最大生命 × 1
  const ECHO_CAP_MULT = 1.5;      // 回震蓄能上限 = 自身最大生命 × 1.5
  const SKILL_ORDER = [
    'pierce', 'focus', 'cluster', 'nova', 'salvo',
    'echo', 'bash', 'wall', 'bait', 'breaker',
    'haste', 'pull', 'encore', 'revive', 'bloom'
  ];
  const COLORS = {
    damage: '#ffb04a',
    direct: '#ff5f45',
    heal: '#57d68d',
    shield: '#5dade2',
    buff: '#f4d35e',
    revive: '#f7dc6f',
    boss: '#ff4d4d',
    reflect: '#8fb8ff',
    rainbow: '#f5c542',
    down: '#aeb6bf',
    support: '#3fb984'
  };

  function own(obj, key) {
    return !!(obj && Object.prototype.hasOwnProperty.call(obj, key));
  }

  function isObj(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }

  function num(v, fb) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fb;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function round4(v) {
    return Math.round(v * 10000) / 10000;
  }

  // 护盾 / 蓄能上限均跟随自身最大生命；无限时为 1（至少 1 点）。
  function unitCap(u, mult) {
    return Math.max(1, Math.round(Math.max(1, num(u && u.maxHp, 1)) * mult));
  }

  function getD() {
    return W.D || null;
  }

  function getP() {
    return W.Physics || null;
  }

  function hasRelic(r, key) {
    const Dm = getD();
    if (Dm && typeof Dm.has === 'function') return !!Dm.has(r, key);
    return !!(r && Array.isArray(r.relics) && r.relics.indexOf(key) !== -1);
  }

  function addLog(b, text) {
    if (!b || !Array.isArray(b.log)) return;
    const line = String(text);
    b.log.push(line);
    if (b.log.length > LOG_LIMIT) b.log.splice(0, b.log.length - LOG_LIMIT);
  }

  function addEvent(events, x, y, text, color) {
    events.push({
      x: num(x, 0),
      y: num(y, 0),
      text: String(text),
      color: String(color || '#ffffff')
    });
  }

  function addBurst(bursts, x, y, r, color) {
    bursts.push({
      x: num(x, 0),
      y: num(y, 0),
      r: Math.max(1, num(r, 1)),
      color: String(color || '#ffffff')
    });
  }

  function actorColor(u) {
    const Dm = getD();
    if (u && Dm && Dm.jobs && u.job && own(Dm.jobs, u.job) && Dm.jobs[u.job].color) {
      return Dm.jobs[u.job].color;
    }
    return u && u.side === 'e' ? '#ff6b6b' : '#66c7ff';
  }

  function unitById(b, id) {
    if (!b || !Array.isArray(b.units) || id === null || id === undefined) return null;
    for (let i = 0; i < b.units.length; i++) {
      const u = b.units[i];
      if (u && u.id === id) return u;
    }
    return null;
  }

  function unitIndexById(b, id) {
    if (!b || !Array.isArray(b.units)) return -1;
    for (let i = 0; i < b.units.length; i++) {
      if (b.units[i] && b.units[i].id === id) return i;
    }
    return -1;
  }

  function intervalOf(u) {
    const speed = Math.max(1, num(u && u.speed, 100));
    return ACTION_BASE / speed;
  }

  // 速度变化时按比例缩短或延长当前剩余等待时间。
  function changeSpeed(u, newSpeed, now) {
    if (!u) return;
    const oldSpeed = Math.max(1, num(u.speed, 100));
    const ns = Math.max(1, num(newSpeed, oldSpeed));
    const nowT = num(now, 0);
    const at = num(u.at, nowT);
    const rem = Math.max(0, at - nowT);
    u.speed = ns;
    u.at = nowT + rem * oldSpeed / ns;
  }

  function sortSkillKeys(arr) {
    const list = [];
    if (Array.isArray(arr)) {
      for (let i = 0; i < arr.length; i++) {
        const k = arr[i];
        if (typeof k === 'string' && list.indexOf(k) === -1) list.push(k);
      }
    }
    list.sort(function (a, b) {
      const ia = SKILL_ORDER.indexOf(a);
      const ib = SKILL_ORDER.indexOf(b);
      const va = ia < 0 ? 999 : ia;
      const vb = ib < 0 ? 999 : ib;
      return va - vb;
    });
    return list;
  }

  function sanitizeSkills(arr, job, Dm) {
    const out = [];
    if (!Array.isArray(arr) || !job || !Dm || !Dm.skills) return out;
    for (let i = 0; i < arr.length && out.length < 3; i++) {
      const k = arr[i];
      if (typeof k !== 'string' || out.indexOf(k) !== -1) continue;
      if (!own(Dm.skills, k) || Dm.skills[k].job !== job) continue;
      out.push(k);
    }
    return out;
  }

  function getShotMode(u, selected) {
    const Dm = getD();
    let supportSkill = false;
    let hasPierce = false;
    let hasRevive = false;
    if (Array.isArray(selected)) {
      for (let i = 0; i < selected.length; i++) {
        const k = selected[i];
        const def = Dm && Dm.skills && own(Dm.skills, k) ? Dm.skills[k] : null;
        if (def && def.job === 'medic') supportSkill = true;
        if (k === 'pierce') hasPierce = true;
        if (k === 'revive') hasRevive = true;
      }
    }
    // 疗愈师与重装卫的职业技能弹均为支援弹；重装卫的护卫弹必须主动发射。
    const ammoSupport = !!u && (u.job === 'medic' || u.job === 'guard') &&
      num(u.ammo, 0) === 1;
    const support = supportSkill || ammoSupport;
    const revive = !!(support && hasRevive);
    const split = !support && !!u && u.job === 'gun' && num(u.ammo, 0) === 1;
    return {
      support: !!support,
      revive: revive,
      split: split,
      drill: !!hasPierce
    };
  }

  function blastFactor(dist, radius) {
    if (!(radius > 0)) return BLAST_FLOOR;
    const t = clamp(dist / radius, 0, 1);
    return BLAST_FLOOR + (1 - BLAST_FLOOR) * (1 - t);
  }

  function spawnPositions(side, n, offset) {
    const off = num(offset, 0);
    const leftPlateau = [112, 245, 380];
    const rightPlateau = [796, 942, 1082];
    const count = Math.max(0, Math.floor(n));
    if (count === 0) return [];
    if (count === 1) return [(side === 'p' ? 112 : 1082) + off];
    if (count === 2) {
      if (side === 'p') return [112 + off, 380 + off];
      return [796 + off, 1082 + off];
    }
    if (count === 3) {
      const base = side === 'p' ? leftPlateau : rightPlateau;
      return [base[0] + off, base[1] + off, base[2] + off];
    }
    const a = (side === 'p' ? 45 : 680) + off;
    const z = (side === 'p' ? 460 : 1160) + off;
    const out = [];
    for (let i = 0; i < count; i++) {
      out.push(Math.round(a + (z - a) * i / (count - 1)));
    }
    return out;
  }

  // 行动队列：额外行动直接排在当前行动之后；其余按 at 升序，平局按阵列顺序。
  function beginNext(b) {
    if (!b || !Array.isArray(b.units)) return null;
    if (b.result) {
      b.active = null;
      b.extra = false;
      return null;
    }
    if (!Array.isArray(b.extraQueue)) b.extraQueue = [];

    while (b.extraQueue.length > 0) {
      const id = b.extraQueue.shift();
      const u = unitById(b, id);
      if (u && num(u.hp, 0) > 0) {
        b.active = u.id;
        b.extra = true;
        return u;
      }
    }

    let next = null;
    let bestAt = Infinity;
    for (let i = 0; i < b.units.length; i++) {
      const u = b.units[i];
      if (!u || num(u.hp, 0) <= 0) continue;
      const at = num(u.at, Infinity);
      if (at < bestAt) {
        bestAt = at;
        next = u;
      }
    }
    if (!next) {
      b.active = null;
      b.extra = false;
      updateResult(b);
      return null;
    }

    b.time = bestAt;
    b.active = next.id;
    b.extra = false;
    next.sp = num(next.maxSp, 100);
    next.tauntEnd = !!next.taunt;
    next.baitedThisAction = false;
    return next;
  }

  function updateResult(b) {
    if (!b || !Array.isArray(b.units)) return null;
    if (b.result === 'win' || b.result === 'loss') return b.result;
    let pAlive = 0;
    let eAlive = 0;
    for (let i = 0; i < b.units.length; i++) {
      const u = b.units[i];
      if (!u || num(u.hp, 0) <= 0) continue;
      if (u.side === 'p') pAlive++;
      else if (u.side === 'e') eAlive++;
    }
    // 同时团灭时先判我方，结果为我方负。
    if (pAlive === 0) {
      b.result = 'loss';
      addLog(b, '战斗失败');
    } else if (eAlive === 0) {
      b.result = 'win';
      addLog(b, '战斗胜利');
    } else {
      b.result = null;
    }
    return b.result;
  }

  function enqueueExtra(b, u) {
    if (!u || num(u.hp, 0) <= 0) return;
    if (!Array.isArray(b.extraQueue)) b.extraQueue = [];
    b.extraQueue.push(u.id);
  }

  function endAction(r, b, actor, wasExtra) {
    if (!actor) {
      beginNext(b);
      return;
    }
    if (!wasExtra) {
      // 诱敌持续到自身下一次正式行动结束；若本行动重新施放则刷新。
      if (actor.tauntEnd && !actor.baitedThisAction) actor.taunt = false;
      actor.tauntEnd = false;
      actor.baitedThisAction = false;

      if (num(actor.hp, 0) > 0) {
        actor.at = num(b.time, 0) + intervalOf(actor);
      }
      if (actor.side === 'p') {
        const acts = Math.max(0, Math.floor(num(b.formalActs, 0))) + 1;
        b.formalActs = acts;
        if (acts % 4 === 0 && num(actor.hp, 0) > 0 && hasRelic(r, 'clock')) {
          enqueueExtra(b, actor);
          addLog(b, '时轮：' + actor.name + ' 追加行动');
        }
      }
    }
    beginNext(b);
  }

  function onDeath(r, b, u, events) {
    u.hp = 0;
    u.shield = 0;
    u.selected = [];
    u.taunt = false;
    u.tauntEnd = false;
    u.baitedThisAction = false;
    u.guardedBy = null;
    for (let i = 0; i < b.units.length; i++) {
      const v = b.units[i];
      if (v && v.guardedBy === u.id) v.guardedBy = null;
    }
    addLog(b, u.name + ' 倒下');
    addEvent(events, u.x, num(u.y, 0) - 56, '倒下', COLORS.down);
  }

  // Boss 在 2/3、1/3 血量处依次变招，提高多项属性并缩短后续等待。
  function checkBossPhase(r, b, u, events) {
    if (!u || !u.boss || num(u.hp, 0) <= 0) return;
    let phase = Math.max(0, Math.floor(num(u.phase, 0)));
    let changed = false;
    while (phase < 2) {
      const next = phase + 1;
      const meets = next === 1
        ? (num(u.hp, 0) * 3 <= num(u.maxHp, 0) * 2 + 1e-9)
        : (num(u.hp, 0) * 3 <= num(u.maxHp, 0) + 1e-9);
      if (!meets) break;
      phase = next;
      u.phase = phase;
      changed = true;
      const oldSpeed = Math.max(1, num(u.speed, 100));
      u.atk = Math.max(1, Math.round(num(u.atk, 1) * 1.25));
      u.crit = round4(num(u.crit, 0) + 0.10);
      u.armor = Math.min(0.70, round4(num(u.armor, 0) + 0.05));
      u.radius = Math.round(num(u.radius, 55) + 6);
      changeSpeed(u, Math.max(1, Math.round(oldSpeed * 1.12)), num(b.time, 0));
      const label = phase === 1 ? '变招·狂怒' : '变招·终焉';
      addEvent(events, u.x, num(u.y, 0) - 58, label, COLORS.boss);
      addLog(b, u.name + ' ' + label);
    }
    return changed;
  }

  function applyReflect(r, b, from, u, amount, events) {
    if (!u || num(u.hp, 0) <= 0 || !(amount > 0)) return;
    let remain = Math.round(amount);
    const sh = Math.max(0, num(u.shield, 0));
    if (sh > 0 && remain > 0) {
      const absorb = Math.min(sh, remain);
      u.shield = round4(sh - absorb);
      remain -= absorb;
    }
    if (remain > 0) u.hp = Math.max(0, num(u.hp, 0) - remain);
    if (u.hp <= 0) onDeath(r, b, u, events);
    else checkBossPhase(r, b, u, events);
    addLog(b, from.name + ' 反弹 ' + Math.round(amount));
  }

  // 伤害结算：护甲、护盾、镜盾反弹、死亡与 Boss 变招都在此统一处理。
  function dealDamage(r, b, source, u, raw, meta, events, color) {
    if (!u || num(u.hp, 0) <= 0 || !(raw > 0)) {
      return { unit: u, taken: 0, hpLoss: 0, absorbed: 0, killed: false };
    }
    const penetrate = !!meta.penetrate;
    const armor = penetrate ? 0 : clamp(num(u.armor, 0), 0, 0.70);
    let taken = Math.round(raw * (1 - armor));
    if (taken < 1) taken = 1;

    let absorbed = 0;
    let hpLoss = taken;
    if (!penetrate) {
      const sh = Math.max(0, num(u.shield, 0));
      if (sh > 0) {
        absorbed = Math.min(sh, taken);
        u.shield = round4(sh - absorbed);
        hpLoss = taken - absorbed;
      }
    }

    u.hp = Math.max(0, num(u.hp, 0) - hpLoss);
    const evColor = meta.direct ? COLORS.direct : (color || COLORS.damage);
    addEvent(events, u.x, num(u.y, 0) - 48, '-' + taken, evColor);
    if (absorbed > 0) {
      addEvent(events, u.x, num(u.y, 0) - 40, '盾-' + absorbed, COLORS.shield);
    }

    const killed = u.hp <= 0;
    if (killed) onDeath(r, b, u, events);

    if (!meta.noReflect && taken > 0 && u.side === 'p' && u.job === 'guard' &&
      hasRelic(r, 'mirror') && source && num(source.hp, 0) > 0 &&
      source.side === 'e' && source.id !== u.id) {
      const ref = Math.round(taken * 0.70);
      if (ref > 0) {
        addEvent(events, source.x, num(source.y, 0) - 48,
          '反弹-' + ref, COLORS.reflect);
        applyReflect(r, b, u, source, ref, events);
      }
    }

    if (!killed && num(u.hp, 0) > 0) checkBossPhase(r, b, u, events);
    return { unit: u, taken: taken, hpLoss: hpLoss, absorbed: absorbed, killed: killed };
  }

  // 直击：护卫的 guardedBy 保护只拦一次直击，不拦爆炸。
  function resolveDirect(r, b, actor, victim, raw, penetrate, events) {
    let receiver = victim;
    let guard = null;
    if (!penetrate && victim.side === 'p' && victim.guardedBy) {
      const g = unitById(b, victim.guardedBy);
      if (g && num(g.hp, 0) > 0 && g.side === 'p' && g.job === 'guard' &&
        g.id !== victim.id) {
        receiver = g;
        guard = g;
        victim.guardedBy = null;
      } else {
        victim.guardedBy = null;
      }
    }

    const res = dealDamage(r, b, actor, receiver, raw, {
      direct: true,
      penetrate: !!penetrate,
      noReflect: false
    }, events, COLORS.damage);

    if (guard) {
      // 只消耗本次被护卫者的一次代挡效果；护卫者倒下时由 onDeath 清理其余护卫关系。
      const mult = hasRelic(r, 'mirror') ? 2 : 1;
      guard.echoCharge = Math.min(unitCap(guard, ECHO_CAP_MULT),
        Math.max(0, num(guard.echoCharge, 0)) + res.taken * mult);
      addEvent(events, guard.x, num(guard.y, 0) - 54, '代挡-' + res.taken, COLORS.shield);
      addLog(b, guard.name + ' 为 ' + victim.name + ' 代挡');
    }
    return receiver;
  }

  function applyBlast(r, b, source, cx, cy, base, radius, penetrate, exclude,
    noReflect, events, color) {
    if (!(base > 0) || !(radius > 0) || !Number.isFinite(cx) || !Number.isFinite(cy)) return;
    const targets = [];
    for (let i = 0; i < b.units.length; i++) {
      const u = b.units[i];
      if (!u || num(u.hp, 0) <= 0 || u.side === source.side) continue;
      if (exclude && exclude.indexOf(u.id) !== -1) continue;
      targets.push(u);
    }
    for (let i = 0; i < targets.length; i++) {
      const u = targets[i];
      if (num(u.hp, 0) <= 0) continue;
      const dx = num(u.x, 0) - cx;
      const dy = (num(u.y, 0) - TARGET_CENTER_UP) - cy;
      const d = Math.hypot(dx, dy);
      if (d > radius + 1e-9) continue;
      const amt = base * blastFactor(d, radius);
      if (amt > 0) {
        dealDamage(r, b, source, u, amt, {
          direct: false,
          penetrate: !!penetrate,
          noReflect: !!noReflect
        }, events, color || COLORS.damage);
      }
    }
  }

  function applyRainbow(r, b, actor, ctx, events) {
    if (!ctx || ctx.rainbowDone) return;
    ctx.rainbowDone = true;
    const base = ctx.totalAtk * 1.5;
    if (!(base > 0)) return;
    const targets = [];
    for (let i = 0; i < b.units.length; i++) {
      const u = b.units[i];
      if (u && num(u.hp, 0) > 0 && u.side !== actor.side) targets.push(u);
    }
    for (let i = 0; i < targets.length; i++) {
      const u = targets[i];
      if (num(u.hp, 0) <= 0) continue;
      addEvent(events, u.x, num(u.y, 0) - 62, '彩虹', COLORS.rainbow);
      dealDamage(r, b, actor, u, base, {
        direct: false,
        penetrate: false,
        noReflect: true
      }, events, COLORS.rainbow);
    }
    addLog(b, actor.name + ' 彩虹齐射');
  }

  function handleAttackShot(r, b, actor, shot, ctx, events, bursts) {
    if (!shot || shot.out) return;
    const P = getP();
    const R = ctx.blastRadius;
    addBurst(bursts, shot.x, shot.y, R, ctx.color);

    let directThisShot = false;
    const exclude = [];
    if (shot.hit !== null && shot.hit !== undefined) {
      const victim = unitById(b, shot.hit);
      if (victim && num(victim.hp, 0) > 0 && victim.side !== actor.side) {
        directThisShot = true;
        ctx.directHitAny = true;
        const rec = resolveDirect(r, b, actor, victim, ctx.directDamage,
          ctx.penetrate, events);
        exclude.push(victim.id);
        if (rec && exclude.indexOf(rec.id) === -1) exclude.push(rec.id);
      }
    }

    // 主爆炸：直击目标已按满伤结算，不再重复吃主爆炸。
    applyBlast(r, b, actor, shot.x, shot.y, ctx.blastBase, R, ctx.penetrate,
      exclude, false, events, ctx.color);

    // 齐爆：落点左右 65 像素各追加一次 35% 小爆炸。
    if (ctx.salvo && ctx.salvoBase > 0) {
      const offs = [-65, 65];
      for (let i = 0; i < offs.length; i++) {
        const bx = shot.x + offs[i];
        addBurst(bursts, bx, shot.y, R, ctx.color);
        applyBlast(r, b, actor, bx, shot.y, ctx.salvoBase, R, ctx.penetrate,
          null, true, events, ctx.color);
      }
    }

    // 雷暴：仅由本炮直击触发，左右各 120 像素追加 40% 爆炸，不递归。
    if (directThisShot && ctx.storm && ctx.stormBase > 0) {
      const offs = [-120, 120];
      for (let i = 0; i < offs.length; i++) {
        const bx = shot.x + offs[i];
        addBurst(bursts, bx, shot.y, R, ctx.color);
        applyBlast(r, b, actor, bx, shot.y, ctx.stormBase, R, ctx.penetrate,
          null, true, events, ctx.color);
      }
    }

    // 攻击弹会炸坑，地形下沉后所有单位（含倒地者）重新贴地。
    if (ctx.craterRadius > 0 && P && typeof P.crater === 'function') {
      P.crater(b.h, shot.x, shot.y, ctx.craterRadius);
      if (typeof P.settle === 'function') P.settle(b.h, b.units);
    }

    // 彩虹：同炮三技能且本炮首次直击后触发一次。
    if (ctx.rainbowReady && ctx.directHitAny && !ctx.rainbowDone) {
      applyRainbow(r, b, actor, ctx, events);
    }
  }

  function chooseSupportTarget(b, actor, shot, allowDead, radius, bloom) {
    const candidates = [];
    const selfAlive = num(actor.hp, 0) > 0;
    const selfHurt = selfAlive && num(actor.hp, 0) < Math.max(1, num(actor.maxHp, 1));
    const selfBloom = selfAlive && !!bloom &&
      Math.round(num(actor.atk, 0) * num(actor.heal, 1) * 1.8) > 0;
    for (let i = 0; i < b.units.length; i++) {
      const u = b.units[i];
      if (!u || u.side !== actor.side) continue;
      if (u.id === actor.id) {
        if (actor.job === 'medic' && (selfHurt || selfBloom)) candidates.push(u);
        continue;
      }
      const alive = num(u.hp, 0) > 0;
      if (alive || allowDead) candidates.push(u);
    }
    if (candidates.length === 0) return null;

    if (!shot || shot.out) return null;
    if (shot && shot.hit !== null && shot.hit !== undefined) {
      const hitU = unitById(b, shot.hit);
      if (hitU && hitU.id !== actor.id && candidates.indexOf(hitU) !== -1) {
        return { u: hitU, direct: true, dist: 0, factor: 1 };
      }
    }

    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const u = candidates[i];
      const dx = num(u.x, 0) - num(shot.x, 0);
      const dy = (num(u.y, 0) - TARGET_CENTER_UP) - num(shot.y, 0);
      const d = Math.hypot(dx, dy);
      if (d <= radius + 1e-9 && d < bestD) {
        bestD = d;
        best = u;
      }
    }
    if (!best) return null;
    // 支援不是爆炸：近失仍按完整支援效果结算。
    return { u: best, direct: false, dist: bestD, factor: 1 };
  }

  function applyHeal(r, b, actor, t, amount, bloom, events) {
    if (!t || num(t.hp, 0) <= 0 || !(amount > 0)) return 0;
    const oldHp = num(t.hp, 0);
    const maxHp = Math.max(1, num(t.maxHp, 1));
    const room = Math.max(0, maxHp - oldHp);
    const healed = Math.min(room, amount);
    t.hp = oldHp + healed;
    const overflow = Math.max(0, amount - healed);
    addEvent(events, t.x, num(t.y, 0) - 48, '+' + healed, COLORS.heal);
    if (bloom && overflow > 0) {
      const before = Math.max(0, num(t.shield, 0));
      const next = round4(Math.min(unitCap(t, SHIELD_CAP_MULT), before + overflow));
      t.shield = next;
      addEvent(events, t.x, num(t.y, 0) - 40, '盾+' + Math.max(0, next - before), COLORS.shield);
    }
    // 凝露：主动治疗的溢出量累计给治疗者，等待其下一次攻击；蓄能有上限。
    if (overflow > 0 && hasRelic(r, 'dew') && actor) {
      const cap = unitCap(actor, DEW_CAP_MULT);
      actor.dewCharge = Math.min(cap, Math.max(0, num(actor.dewCharge, 0)) + overflow);
    }
    return healed;
  }

  function applyHaste(b, t, events) {
    if (!t || num(t.hp, 0) <= 0 || t.hasted) return;
    const oldSpeed = Math.max(1, num(t.speed, 100));
    t.hasted = true;
    changeSpeed(t, Math.max(1, Math.round(oldSpeed * 1.3)), num(b.time, 0));
    addEvent(events, t.x, num(t.y, 0) - 54, '提速', COLORS.buff);
    addLog(b, t.name + ' 提速');
  }

  function applyPull(b, t, events) {
    if (!t || num(t.hp, 0) <= 0) return;
    const now = num(b.time, 0);
    const at = num(t.at, now);
    const rem = Math.max(0, at - now);
    t.at = now + rem * 0.5;
    addEvent(events, t.x, num(t.y, 0) - 54, '牵引', COLORS.buff);
    addLog(b, t.name + ' 下次行动提前');
  }

  function reviveUnit(b, t, events) {
    if (!t || num(t.hp, 0) > 0) return false;
    const maxHp = Math.max(1, num(t.maxHp, 1));
    t.hp = Math.max(1, Math.min(maxHp, Math.round(maxHp * 0.35)));
    t.shield = 0;
    t.selected = [];
    t.taunt = false;
    t.tauntEnd = false;
    t.baitedThisAction = false;
    // 复活后按当前速度重新排入正式行动时间轴。
    t.at = num(b.time, 0) + intervalOf(t);
    addEvent(events, t.x, num(t.y, 0) - 48, '复苏', COLORS.revive);
    addLog(b, t.name + ' 复苏');
    return true;
  }

  // 支援弹不炸地；直击队友优先，否则取爆心附近最近的合适单人。
  function resolveSupportShot(r, b, actor, shot, set, events, bursts) {
    if (!shot || shot.out) return;
    const radius = Math.max(1, num(actor.radius, 55));
    addBurst(bursts, shot.x, shot.y, radius, COLORS.support);
    const choice = chooseSupportTarget(b, actor, shot, !!set.revive, radius, !!set.bloom);
    if (!choice || !choice.u) return;
    const t = choice.u;

    if (num(t.hp, 0) <= 0) {
      if (set.revive && t.id !== actor.id) reviveUnit(b, t, events);
      return;
    }

    // 重装护卫弹命中友军：只建立一次代挡，不回血、不炸坑。
    if (actor.job === 'guard') {
      if (t.id !== actor.id) {
        t.guardedBy = actor.id;
        addEvent(events, t.x, num(t.y, 0) - 54, '护卫', COLORS.shield);
        addLog(b, actor.name + ' 为 ' + t.name + ' 警戒');
      }
      return;
    }

    let healAmt = num(actor.atk, 0) * num(actor.heal, 1);
    if (set.bloom) healAmt *= 1.8;
    healAmt = Math.round(healAmt);
    applyHeal(r, b, actor, t, healAmt, !!set.bloom, events);
    if (t.id === actor.id) return;

    if (set.haste) applyHaste(b, t, events);
    if (set.pull) applyPull(b, t, events);
    if (set.encore && !b.extra) {
      // 额外行动不能触发额外行动。
      enqueueExtra(b, t);
      addEvent(events, t.x, num(t.y, 0) - 54, '再演', COLORS.buff);
      addLog(b, t.name + ' 获得额外行动');
    }
  }

  // 执行一次完整投弹（玩家或敌方），返回约定格式并推进时间轴。
  function resolveAction(r, b, u, power, isEnemy) {
    const P = getP();
    const events = [];
    const bursts = [];

    const wasExtra = !!b.extra;
    const angle = clamp(num(u.angle, 45), 5, 88);
    const dir = num(u.dir, 1) < 0 ? -1 : 1;
    const pwr = clamp(num(power, num(u.power, 50)), 1, 100);

    const selected = isEnemy ? [] : sortSkillKeys(u.selected);
    const set = {};
    for (let i = 0; i < selected.length; i++) set[selected[i]] = true;
    const mode = getShotMode(u, selected);

    // 护卫技能按 回震→盾击→护墙→诱敌→破阵 的固定顺序生效。
    let echoBonus = 0;
    let bashBonus = 0;
    if (!isEnemy) {
      if (set.echo) {
        echoBonus = Math.max(0, num(u.echoCharge, 0)) * 1.5;
        u.echoCharge = 0;
        if (echoBonus > 0) addEvent(events, u.x, num(u.y, 0) - 56, '回震', COLORS.buff);
      }
      if (set.bash) {
        bashBonus = Math.max(0, num(u.shield, 0)) * 1.8;
        u.shield = 0;
        if (bashBonus > 0) addEvent(events, u.x, num(u.y, 0) - 56, '盾击', COLORS.buff);
      }
      if (set.wall) {
        const before = Math.max(0, num(u.shield, 0));
        u.shield = round4(Math.min(unitCap(u, SHIELD_CAP_MULT), before + 55));
        addEvent(events, u.x, num(u.y, 0) - 56, '护盾+' + Math.max(0, Math.round(u.shield - before)), COLORS.shield);
      }
      if (set.bait) {
        u.taunt = true;
        u.baitedThisAction = true;
        addEvent(events, u.x, num(u.y, 0) - 56, '嘲讽', COLORS.buff);
      }
    }

    // 枪油作用于下一炮（不论该炮是否为支援）；凝露只作用于下一次攻击。
    const oilBonus = Math.max(0, num(u.oil, 0));
    u.oil = 0;
    let dewBonus = 0;
    if (!isEnemy && !mode.support) {
      dewBonus = Math.max(0, num(u.dewCharge, 0));
      u.dewCharge = 0;
      if (dewBonus > 0) addEvent(events, u.x, num(u.y, 0) - 64, '凝露', COLORS.buff);
    }

    const attackCore = Math.max(0, num(u.atk, 0) + echoBonus + bashBonus + dewBonus);
    let dmgMult = 1;
    if (!isEnemy && W.Content) {
      dmgMult += W.Content.total('relics', r.relics, 'damage') + W.Content.total('skills', selected, 'damage');
      const extraShield = W.Content.total('skills', selected, 'shield');
      if (extraShield) u.shield = Math.min(unitCap(u, SHIELD_CAP_MULT), num(u.shield, 0) + extraShield);
    }
    if (set.nova) dmgMult += 0.68;
    if (set.breaker) dmgMult += 0.30;
    dmgMult += oilBonus;
    // 簇爆的 +15% 作用于本炮全部伤害，包括直击、爆炸、派生伤害与彩虹总攻击。
    if (set.cluster) dmgMult *= 1.15;
    const directMult = 1 + Math.max(0, num(u.crit, 0)) + (set.focus ? 0.70 : 0);

    const directDamage = attackCore * dmgMult * directMult;
    const blastBase = attackCore * dmgMult;
    const baseRadius = Math.max(1, num(u.radius, 55));
    const blastRadius = baseRadius + (set.cluster ? 26 : 0);
    const craterRadius = baseRadius + (set.cluster ? 26 : 0) + (set.breaker ? 30 : 0);
    const penetrate = !!isEnemy && !!u.boss && num(u.phase, 0) >= 1;
    const color = actorColor(u);

    u.angle = angle;
    u.dir = dir;
    u.power = pwr;
    u.prev = { dir: dir, angle: angle, power: pwr };

    const shots = P.trace(b.h, b.units, u, {
      angle: angle,
      dir: dir,
      power: pwr,
      wind: num(b.wind, 0),
      split: mode.split,
      drill: mode.drill,
      support: mode.support,
      revive: mode.revive
    }) || [];
    b.turn = Math.max(0, Math.floor(num(b.turn, 0))) + 1;

    if (mode.support) {
      for (let i = 0; i < shots.length; i++) {
        resolveSupportShot(r, b, u, shots[i], set, events, bursts);
      }
    } else {
      // 分裂弹三发均分直击、爆炸与派生伤害；每发仍按完整半径炸坑。
      const shotShare = mode.split ? 1 / 3 : 1;
      const ctx = {
        blastRadius: blastRadius,
        craterRadius: craterRadius,
        directDamage: directDamage * shotShare,
        blastBase: blastBase * shotShare,
        salvoBase: blastBase * 0.35 * shotShare,
        stormBase: blastBase * 0.40 * shotShare,
        salvo: !!set.salvo,
        storm: !isEnemy && hasRelic(r, 'storm'),
        penetrate: penetrate,
        color: color,
        directHitAny: false,
        rainbowReady: !isEnemy && selected.length === 3 && hasRelic(r, 'rainbow'),
        rainbowDone: false,
        totalAtk: attackCore * dmgMult
      };
      for (let i = 0; i < shots.length; i++) {
        handleAttackShot(r, b, u, shots[i], ctx, events, bursts);
      }
    }

    if (Array.isArray(u.selected)) u.selected = [];
    else u.selected = [];

    // 折风扇：本次投弹结束后恢复原风。
    if (b.fan) {
      b.wind = num(b.fanWind, 0);
      b.fan = false;
      b.fanWind = null;
    }

    addLog(b, u.name + ' 投弹');
    const res = updateResult(b);
    if (res) {
      b.active = null;
      b.extra = false;
      b.extraQueue = [];
    } else {
      endAction(r, b, u, wasExtra);
    }

    return {
      actor: u.id || u.name,
      shots: shots,
      events: events,
      bursts: bursts,
      support: !!mode.support
    };
  }

  function chooseEnemyTarget(b, enemy) {
    if (!b || !Array.isArray(b.units) || !enemy) return null;
    const candidates = [];
    for (let i = 0; i < b.units.length; i++) {
      const u = b.units[i];
      if (u && u.side === 'p' && num(u.hp, 0) > 0) candidates.push(u);
    }
    if (candidates.length === 0) return null;

    // 诱敌优先：多名嘲讽者时取最近，平局按阵列顺序。
    const taunters = [];
    for (let i = 0; i < candidates.length; i++) {
      if (candidates[i].taunt) taunters.push(candidates[i]);
    }
    if (taunters.length > 0) {
      let bestT = taunters[0];
      let bestD = Infinity;
      for (let i = 0; i < taunters.length; i++) {
        const u = taunters[i];
        const d = Math.hypot(num(u.x, 0) - num(enemy.x, 0),
          num(u.y, 0) - num(enemy.y, 0));
        if (d < bestD) {
          bestD = d;
          bestT = u;
        }
      }
      return bestT;
    }

    const rule = typeof enemy.rule === 'string' ? enemy.rule : 'near';
    let best = candidates[0];
    let bestVal = 0;
    let higher = false;

    function metric(u) {
      if (rule === 'high' || rule === 'low') return num(u.hp, 0);
      if (rule === 'weak' || rule === 'strong') return num(u.atk, 0);
      if (rule === 'ratio') return num(u.hp, 0) / Math.max(1, num(u.maxHp, 1));
      if (rule === 'summit' || rule === 'valley') return num(u.y, 0);
      return Math.hypot(num(u.x, 0) - num(enemy.x, 0),
        num(u.y, 0) - num(enemy.y, 0));
    }

    higher = rule === 'high' || rule === 'strong' || rule === 'valley';
    bestVal = metric(best);
    for (let i = 1; i < candidates.length; i++) {
      const u = candidates[i];
      const val = metric(u);
      const better = higher ? (val > bestVal) : (val < bestVal);
      if (better) {
        bestVal = val;
        best = u;
      }
    }
    return best;
  }

  function enemySpread(b, u) {
    const stage = Math.max(1, Math.floor(num(b.stage, 1)));
    let spread = Math.max(12, 36 - (stage - 1) * 4);
    if (b.kind === 'elite') spread = Math.max(8, spread * 0.60);
    if ((u && u.boss) || b.kind === 'boss') spread = Math.max(5, spread * 0.42);
    return Math.round(spread * 10) / 10;
  }

  function enemyAimClear(b, shooter, target, units, aim) {
    const P = getP();
    if (!P || !P.trace) return false;
    const sim = P.trace(b.h, units, shooter, {
      angle: aim.angle,
      dir: aim.dir,
      power: aim.power,
      wind: num(b.wind, 0),
      split: false,
      drill: false,
      support: false,
      revive: false
    });
    const s = sim && sim[0];
    if (!s) return false;
    if (s.hit !== null && s.hit !== undefined) return true;
    if (s.out) return true;
    const R = Math.max(20, num(shooter.radius, 55));
    const d = Math.hypot(num(s.x, 0) - num(target.x, 0),
      num(s.y, 0) - (num(target.y, 0) - TARGET_CENTER_UP));
    return d <= R + 1e-6;
  }

  // 被地形困住时，依次尝试朝目标/背向目标小步移动，找到可命中位置后落位。
  function unstickEnemy(r, b, u, target) {
    const P = getP();
    if (!P || !P.aim || !P.trace || !P.move) return false;
    const wind = num(b.wind, 0);
    const exact = P.aim(b.h, b.units, u, target, wind, 0);
    if (enemyAimClear(b, u, target, b.units, exact)) return false;

    const sign = num(target.x, 0) >= num(u.x, 0) ? 1 : -1;
    const offsets = [];
    for (let d = 24; d <= 120; d += 24) offsets.push(sign * d);
    for (let d = 24; d <= 120; d += 24) offsets.push(-sign * d);

    for (let oi = 0; oi < offsets.length; oi++) {
      const off = offsets[oi];
      const temp = { id: u.id, x: num(u.x, 0), y: num(u.y, 0), hp: num(u.hp, 0) };
      P.move(b.h, temp, off, b.units);
      if (Math.abs(temp.x - num(u.x, 0)) < 1e-6) continue;

      const testUnits = [];
      for (let i = 0; i < b.units.length; i++) {
        const v = b.units[i];
        if (v === u) {
          const copy = {};
          for (const k in v) {
            if (Object.prototype.hasOwnProperty.call(v, k)) copy[k] = v[k];
          }
          copy.x = temp.x;
          copy.y = temp.y;
          testUnits.push(copy);
        } else {
          testUnits.push(v);
        }
      }
      const shooter = unitById({ units: testUnits }, u.id);
      if (!shooter) continue;
      const testAim = P.aim(b.h, testUnits, shooter, target, wind, 0);
      if (enemyAimClear(b, shooter, target, testUnits, testAim)) {
        const moved = P.move(b.h, u, off, b.units);
        if (moved > 0) {
          const cost = Math.ceil(moved / MOVE_PX_PER_SP);
          u.sp = Math.max(0, num(u.sp, 0) - cost);
          addLog(b, u.name + ' 移动寻找角度');
          return true;
        }
      }
    }
    return false;
  }

  function makePreviewLine(b, u, baseAngle, dir, power, wind, angleOffset, speedMult) {
    const P = getP();
    if (!P || typeof P.muzzle !== 'function') return [];
    const base = clamp(baseAngle, 5, 88);
    const ang = base + angleOffset;
    const rad = ang * Math.PI / 180;
    if (typeof P.launchSpeed !== 'function') return [];
    const speed = P.launchSpeed(b.h, power) * speedMult;
    const vx0 = dir * speed * Math.cos(rad);
    const vy0 = -speed * Math.sin(rad);
    const ax = clamp(num(wind, 0), -5, 5) * WIND_ACCEL;
    const ay = GRAVITY;
    const m = P.muzzle(u, base, dir);
    const pts = [[m[0], m[1]]];
    let px = m[0];
    let py = m[1];
    let t = 0;
    let total = 0;
    let lastPush = 0;
    const dt = Math.min(0.03, 8 / Math.max(30, speed));
    for (let i = 0; i < 4000; i++) {
      t += dt;
      const nx = m[0] + vx0 * t + 0.5 * ax * t * t;
      const ny = m[1] + vy0 * t + 0.5 * ay * t * t;
      const seg = Math.hypot(nx - px, ny - py);
      if (total + seg >= PREVIEW_LEN) {
        const k = seg > 1e-12 ? (PREVIEW_LEN - total) / seg : 0;
        pts.push([px + (nx - px) * k, py + (ny - py) * k]);
        break;
      }
      total += seg;
      px = nx;
      py = ny;
      if (total - lastPush >= 7) {
        pts.push([nx, ny]);
        lastPush = total;
      }
    }
    if (pts.length < 2) pts.push([px, py]);
    return pts;
  }

  // 截取实际弹道的前 maxLen 像素弧长，只返回预览弧段，不返回落点。
  function trimPreviewPath(points, maxLen) {
    if (!Array.isArray(points) || points.length === 0) return [];
    const first = points[0];
    if (!Array.isArray(first)) return [];
    const x0 = Number(first[0]);
    const y0 = Number(first[1]);
    if (!Number.isFinite(x0) || !Number.isFinite(y0)) return [];
    const out = [[x0, y0]];
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      if (!Array.isArray(a) || !Array.isArray(b)) continue;
      const ax = Number(a[0]);
      const ay = Number(a[1]);
      const bx = Number(b[0]);
      const by = Number(b[1]);
      if (!Number.isFinite(ax) || !Number.isFinite(ay) ||
        !Number.isFinite(bx) || !Number.isFinite(by)) continue;
      const seg = Math.hypot(bx - ax, by - ay);
      if (!(seg > 1e-12)) continue;
      if (total + seg >= maxLen - 1e-9) {
        const t = clamp((maxLen - total) / seg, 0, 1);
        out.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
        return out;
      }
      out.push([bx, by]);
      total += seg;
    }
    if (out.length < 2) out.push([out[0][0], out[0][1]]);
    return out;
  }

  // ---------------------------------------------------------------------------
  // 公开 API
  // ---------------------------------------------------------------------------

  // 开始战斗：生成地形与单位，设置 r.battle 并自动开启首个行动，不改 r.step。
  function start(r, node) {
    try {
      const Dm = getD();
      const P = getP();
      if (!isObj(r) || !isObj(node)) return '参数无效';
      if (!Dm || !P || typeof Dm.stats !== 'function' ||
        typeof P.terrain !== 'function' || typeof P.ground !== 'function') {
        return '缺少数据或物理模块';
      }
      if (!Array.isArray(r.team) || r.team.length !== 3) return '队伍必须为三名队员';
      if (!Array.isArray(node.enemies) || node.enemies.length === 0) {
        return '关卡缺少敌人';
      }

      const usedNames = {};
      for (let i = 0; i < 3; i++) {
        const p = r.team[i];
        if (!isObj(p) || typeof p.name !== 'string' || !p.name) return '队员数据无效';
        if (own(usedNames, p.name)) return '角色姓名重复';
        usedNames[p.name] = true;
      }
      for (let i = 0; i < node.enemies.length; i++) {
        const e = node.enemies[i];
        if (!isObj(e) || typeof e.name !== 'string' || !e.name) return '敌人数据无效';
        if (own(usedNames, e.name)) return '角色姓名重复';
        usedNames[e.name] = true;
      }

      const h = P.terrain(node.seed, node.style, 1440);
      if (!Array.isArray(h) || h.length === 0) return '地形生成失败';

      const life = num(r.life, 500);
      const ratio = clamp(life / 300, 0, 1);
      const wide = h.length === 1440;
      const leftXs = spawnPositions('p', 3, wide ? 60 : 0);
      const rightXs = spawnPositions('e', node.enemies.length, wide ? 180 : 0);
      const units = [];
      const openingShield = (hasRelic(r, 'forge') ? 60 : 0) +
        (W.Content ? W.Content.total('relics', r.relics, 'shield') : 0);

      for (let i = 0; i < 3; i++) {
        const p = r.team[i];
        const st = Dm.stats(r, p) || {};
        const jobRaw = typeof Dm.job === 'function'
          ? Dm.job(p)
          : (p.card && p.card.job ? p.card.job : null);
        const job = jobRaw && Dm.jobs && own(Dm.jobs, jobRaw) ? jobRaw : null;
        const star = p.card && Number.isFinite(Number(p.card.star))
          ? clamp(Math.floor(Number(p.card.star)), 1, 5)
          : 1;
        const maxHp = Math.max(1, Math.round(num(st.maxHp, 100)));
        let hp = Math.round(maxHp * ratio);
        if (ratio > 0 && hp < 1) hp = 1;
        hp = clamp(hp, 0, maxHp);
        const maxSp = Math.max(1, Math.round(num(st.maxSp, 100)));
        const x = leftXs[i];
        const u = {
          id: p.name,
          name: p.name,
          side: 'p',
          look: num(p.look, i % 6),
          job: job,
          star: star,
          hp: hp,
          maxHp: maxHp,
          atk: Math.max(0, Math.round(num(st.atk, 50))),
          speed: Math.max(1, Math.round(num(st.speed, 100))),
          sp: maxSp,
          maxSp: maxSp,
          armor: clamp(num(st.armor, 0), 0, 0.70),
          radius: Math.max(1, Math.round(num(st.radius, 55))),
          heal: Math.max(0, num(st.heal, 1)),
          crit: Math.max(0, num(st.crit, 0.20)),
          shield: Math.min(openingShield, unitCap({ maxHp }, SHIELD_CAP_MULT)),
          skills: sanitizeSkills(p.skills, job, Dm),
          selected: [],
          ammo: num(p.ammo, 0) === 1 ? 1 : 0,
          angle: 45,
          dir: 1,
          power: 50,
          prev: null,
          x: x,
          y: P.ground(h, x),
          at: 0,
          rule: '',
          boss: false,
          guardedBy: null,
          taunt: false,
          tauntEnd: false,
          baitedThisAction: false,
          echoCharge: 0,
          dewCharge: 0,
          oil: 0,
          hasted: false,
          phase: 0
        };
        units.push(u);
      }

      for (let i = 0; i < node.enemies.length; i++) {
        const e = node.enemies[i];
        const x = rightXs[i];
        const boss = !!(e.boss || (node.kind === 'boss' && i === 0));
        const maxHp = Math.max(1, Math.round(num(e.maxHp, 100)));
        units.push({
          id: e.name,
          name: e.name,
          side: 'e',
          look: num(e.look, 6 + (i % 6)),
          job: null,
          star: 1,
          hp: maxHp,
          maxHp: maxHp,
          atk: Math.max(1, Math.round(num(e.atk, 50))),
          speed: Math.max(1, Math.round(num(e.speed, 100))),
          sp: 100,
          maxSp: 100,
          armor: 0,
          radius: 55,
          heal: 1,
          crit: 0,
          shield: 0,
          skills: [],
          selected: [],
          ammo: 0,
          angle: 45,
          dir: -1,
          power: 50,
          prev: null,
          x: x,
          y: P.ground(h, x),
          at: 0,
          rule: typeof e.rule === 'string' ? e.rule : 'near',
          boss: boss,
          guardedBy: null,
          taunt: false,
          tauntEnd: false,
          baitedThisAction: false,
          echoCharge: 0,
          dewCharge: 0,
          oil: 0,
          hasted: false,
          phase: 0
        });
      }

      let stageN = Number(r.stage);
      if (!Number.isFinite(stageN)) stageN = num(node.stage, 1);
      stageN = Math.max(1, Math.floor(stageN));

      const b = {
        h: h,
        units: units,
        active: null,
        extra: false,
        turn: 0,
        wind: clamp(num(node.wind, 0), -5, 5),
        result: null,
        log: [],
        time: 0,
        extraQueue: [],
        formalActs: 0,
        fan: false,
        fanWind: null,
        stage: stageN,
        kind: typeof node.kind === 'string' ? node.kind : 'normal'
      };
      for (let i = 0; i < units.length; i++) {
        units[i].at = intervalOf(units[i]);
      }
      addLog(b, '战斗开始');

      const res = updateResult(b);
      if (res) {
        b.active = null;
        b.extra = false;
        b.extraQueue = [];
      } else {
        beginNext(b);
      }

      r.battle = b;
      return '';
    } catch (err) {
      return '开战失败';
    }
  }

  // 返回当前行动单位，无行动单位时返回 null。
  function active(b) {
    try {
      if (!b || b.active === null || b.active === undefined) return null;
      return unitById(b, b.active);
    } catch (err) {
      return null;
    }
  }

  // 预测行动队列（含当前行动及已经排入的额外行动）。
  function order(b, n) {
    try {
      if (!b || !Array.isArray(b.units) || b.result) return [];
      let count = n === undefined ? 7 : Math.floor(Number(n));
      if (!Number.isFinite(count) || count < 0) count = 7;
      if (count === 0) return [];

      const out = [];
      const cur = active(b);
      if (cur && num(cur.hp, 0) > 0) out.push(cur);

      const queue = Array.isArray(b.extraQueue) ? b.extraQueue : [];
      for (let i = 0; i < queue.length; i++) {
        const u = unitById(b, queue[i]);
        if (u && num(u.hp, 0) > 0) out.push(u);
      }
      if (out.length >= count) return out.slice(0, count);

      const now = num(b.time, 0);
      const curFormal = !!(cur && num(cur.hp, 0) > 0 && !b.extra);
      const virt = [];
      for (let i = 0; i < b.units.length; i++) {
        const u = b.units[i];
        if (!u) continue;
        const isCurFormal = curFormal && cur && u.id === cur.id;
        virt.push({
          u: u,
          alive: num(u.hp, 0) > 0,
          at: isCurFormal ? now + intervalOf(u) : num(u.at, now)
        });
      }

      let guard = 0;
      while (out.length < count && guard < 10000) {
        guard++;
        let bi = -1;
        let bestAt = Infinity;
        for (let i = 0; i < virt.length; i++) {
          if (!virt[i].alive) continue;
          if (virt[i].at < bestAt) {
            bestAt = virt[i].at;
            bi = i;
          }
        }
        if (bi < 0) break;
        out.push(virt[bi].u);
        virt[bi].at += intervalOf(virt[bi].u);
      }
      return out.slice(0, count);
    } catch (err) {
      return [];
    }
  }

  // 返回敌方单位下一次行动的预告目标（考虑嘲讽与 rule，平局按阵列顺序）。
  function target(b, enemy) {
    try {
      if (!b || !Array.isArray(b.units)) return null;
      if (b.result) return null;
      let foe = enemy;
      if (typeof foe === 'string' || typeof foe === 'number') foe = unitById(b, foe);
      if (!foe) foe = active(b);
      if (!foe || foe.side !== 'e') return null;
      return chooseEnemyTarget(b, foe);
    } catch (err) {
      return null;
    }
  }

  // 玩家调整当前单位的瞄准角度与方向，不消耗体力。
  function aim(r, angle, dir) {
    try {
      if (!isObj(r) || !isObj(r.battle)) return '战斗尚未开始';
      const b = r.battle;
      if (b.result) return '战斗已结束';
      const u = active(b);
      if (!u) return '当前没有可行动单位';
      if (u.side !== 'p' || num(u.hp, 0) <= 0) return '当前不是我方行动';
      const a = Number(angle);
      const d = Number(dir);
      if (!Number.isFinite(a)) return '角度无效';
      if (d !== 1 && d !== -1) return '方向无效';
      u.angle = clamp(a, 5, 88);
      u.dir = d;
      return '';
    } catch (err) {
      return '调整角度失败';
    }
  }

  // 玩家步行：按实际移动像素消耗体力，失败不产生位移。
  function move(r, dx) {
    try {
      if (!isObj(r) || !isObj(r.battle)) return '战斗尚未开始';
      const b = r.battle;
      if (b.result) return '战斗已结束';
      const u = active(b);
      if (!u) return '当前没有可行动单位';
      if (u.side !== 'p' || num(u.hp, 0) <= 0) return '当前不是我方行动';
      const P = getP();
      if (!P || typeof P.move !== 'function') return '缺少数据或物理模块';
      const delta = Number(dx);
      if (!Number.isFinite(delta) || delta === 0) return '移动距离无效';
      const temp = { id: u.id, x: num(u.x, 0), y: num(u.y, 0), hp: num(u.hp, 0) };
      const moved = P.move(b.h, temp, delta, b.units);
      if (!(moved > 0)) return '前方无法通行';
      const cost = Math.ceil(moved / MOVE_PX_PER_SP);
      if (num(u.sp, 0) < cost) return '体力不足';
      u.x = temp.x;
      u.y = temp.y;
      u.sp = num(u.sp, 0) - cost;
      return '';
    } catch (err) {
      return '移动失败';
    }
  }

  // 战斗中切换弹药，消耗 12 点体力。
  function swap(r) {
    try {
      if (!isObj(r) || !isObj(r.battle)) return '战斗尚未开始';
      const b = r.battle;
      if (b.result) return '战斗已结束';
      const u = active(b);
      if (!u) return '当前没有可行动单位';
      if (u.side !== 'p' || num(u.hp, 0) <= 0) return '当前不是我方行动';
      if (!u.job) return '白板无职业，无法切换职业弹';
      if (num(u.sp, 0) < SWAP_COST) return '体力不足';
      u.sp = num(u.sp, 0) - SWAP_COST;
      u.ammo = num(u.ammo, 0) === 1 ? 0 : 1;
      return '';
    } catch (err) {
      return '切换弹药失败';
    }
  }

  // 切换预选技能：选中即预扣体力，反选返还体力；施放顺序固定。
  function skill(r, key) {
    try {
      if (!isObj(r) || !isObj(r.battle)) return '战斗尚未开始';
      const b = r.battle;
      if (b.result) return '战斗已结束';
      const u = active(b);
      if (!u) return '当前没有可行动单位';
      if (u.side !== 'p' || num(u.hp, 0) <= 0) return '当前不是我方行动';
      const Dm = getD();
      if (!Dm || !Dm.skills) return '缺少数据或物理模块';
      if (typeof key !== 'string' || !own(Dm.skills, key)) return '未知技能';
      if (!Array.isArray(u.skills) || u.skills.indexOf(key) === -1) {
        return '未装备该技能';
      }
      const def = Dm.skills[key];
      if (def.job !== u.job) return '技能与职业不符';

      const selected = Array.isArray(u.selected) ? u.selected.slice() : [];
      const cost = Math.max(0, num(def.cost, 0));
      const idx = selected.indexOf(key);
      if (idx !== -1) {
        selected.splice(idx, 1);
        u.sp = num(u.sp, 0) + cost;
        u.selected = sortSkillKeys(selected);
        return '';
      }
      if (selected.length >= 3) return '至多激活三个技能';
      if (num(u.sp, 0) < cost) return '体力不足';
      selected.push(key);
      u.sp = num(u.sp, 0) - cost;
      u.selected = sortSkillKeys(selected);
      return '';
    } catch (err) {
      return '切换技能失败';
    }
  }

  // 操作校验与指针说明共用，避免提示与实际扣费分离。
  function itemInfo(r, key) {
    const b = r && r.battle;
    const u = b && active(b);
    const defs = getD().items;
    const def = typeof key === 'string' && own(defs, key) && defs[key];
    let reason = '';
    if (!b) reason = '战斗尚未开始';
    else if (b.result) reason = '战斗已结束';
    else if (!u || u.side !== 'p' || u.hp <= 0) reason = '当前不是我方行动';
    else if (!def) reason = '未知道具';
    else if (!def.effects) reason = '仅整备时可用';
    else if (!r.items || num(r.items[key], 0) < 1) reason = '道具数量不足';
    else if (num(u.sp, 0) < def.cost) reason = '体力不足';
    else if (def.effects.calm && b.fan) reason = '本次投弹风力已归零';
    return { reason, def, u };
  }

  function item(r, key) {
    const { reason, def, u } = itemInfo(r, key);
    if (reason) return reason;
    const fx = def.effects, b = r.battle;
    r.items[key] = Math.floor(r.items[key]) - 1;
    u.sp = num(u.sp, 0) - def.cost + (fx.restore || 0);
    if (fx.oil) u.oil = Math.max(0, num(u.oil, 0)) + fx.oil;
    if (fx.shield) u.shield = Math.min(unitCap(u, SHIELD_CAP_MULT), Math.max(0, num(u.shield, 0)) + fx.shield);
    if (fx.calm) {
      b.fanWind = num(b.wind, 0);
      b.wind = 0;
      b.fan = true;
    }
    addLog(b, u.name + ' 使用' + def.name);
    return '';
  }

  // 仅返回每条弹道前 600 像素弧长的预览弧段，遇真实碰撞则提前截止，不返回落点。
  function preview(r, power) {
    try {
      if (!isObj(r) || !isObj(r.battle)) return [];
      const b = r.battle;
      if (b.result) return [];
      const u = active(b);
      if (!u || u.side !== 'p' || num(u.hp, 0) <= 0) return [];
      const P = getP();
      if (!P) return [];

      let pwr;
      if (power === undefined || power === null) pwr = Number(u.power);
      else pwr = Number(power);
      if (!Number.isFinite(pwr)) return [];
      pwr = clamp(pwr, 1, 100);

      const selected = sortSkillKeys(u.selected);
      const mode = getShotMode(u, selected);
      const baseAngle = clamp(num(u.angle, 45), 5, 88);
      const dir = num(u.dir, 1) < 0 ? -1 : 1;
      const wind = num(b.wind, 0);
      const lines = [];

      if (typeof P.trace === 'function') {
        const shots = P.trace(b.h, b.units, u, {
          angle: baseAngle,
          dir: dir,
          power: pwr,
          wind: wind,
          split: mode.split,
          drill: mode.drill,
          support: mode.support,
          revive: mode.revive
        });
        if (!Array.isArray(shots)) return [];
        for (let i = 0; i < shots.length; i++) {
          const shot = shots[i];
          lines.push(trimPreviewPath(shot && shot.points ? shot.points : [], PREVIEW_LEN));
        }
        return lines;
      }

      if (typeof P.muzzle !== 'function') return [];
      if (mode.split) {
        for (let k = 0; k < 3; k++) {
          lines.push(makePreviewLine(b, u, baseAngle, dir, pwr, wind,
            SPLIT_OFFSETS[k], SPLIT_MULTS[k]));
        }
      } else {
        lines.push(makePreviewLine(b, u, baseAngle, dir, pwr, wind, 0, 1));
      }
      return lines;
    } catch (err) {
      return [];
    }
  }

  // 玩家当前角度发射并立即结算，推进到下个行动或设置 result。
  function fire(r, power) {
    try {
      if (!isObj(r) || !isObj(r.battle)) return '战斗尚未开始';
      const b = r.battle;
      if (b.result) return '战斗已结束';
      const u = active(b);
      if (!u) return '当前没有可行动单位';
      if (u.side !== 'p' || num(u.hp, 0) <= 0) return '当前不是我方行动';
      const Dm = getD();
      const P = getP();
      if (!Dm || !P || typeof P.trace !== 'function') return '缺少数据或物理模块';
      const p = Number(power);
      if (!Number.isFinite(p)) return '力度无效';
      const pwr = clamp(p, 1, 100);

      if (Array.isArray(u.selected)) {
        for (let i = 0; i < u.selected.length; i++) {
          const k = u.selected[i];
          if (typeof k !== 'string' || !Dm.skills || !own(Dm.skills, k)) {
            return '技能状态无效';
          }
          if (Array.isArray(u.skills) && u.skills.indexOf(k) === -1) {
            return '技能状态无效';
          }
          if (Dm.skills[k].job !== u.job) return '技能状态无效';
        }
      }
      return resolveAction(r, b, u, pwr, false);
    } catch (err) {
      return '发射失败';
    }
  }

  // 敌方当前单位自动索敌、瞄准、必要时移动解困，并立即结算。
  function enemy(r) {
    try {
      if (!isObj(r) || !isObj(r.battle)) return '战斗尚未开始';
      const b = r.battle;
      if (b.result) return '战斗已结束';
      const u = active(b);
      if (!u) return '当前没有可行动单位';
      if (u.side !== 'e' || num(u.hp, 0) <= 0) return '当前不是敌方行动';
      const Dm = getD();
      const P = getP();
      if (!Dm || !P || typeof P.aim !== 'function' || typeof P.trace !== 'function') {
        return '缺少数据或物理模块';
      }
      const t = chooseEnemyTarget(b, u);
      if (!t) return '没有可攻击的目标';

      unstickEnemy(r, b, u, t);
      const spread = enemySpread(b, u);
      const aimRes = P.aim(b.h, b.units, u, t, num(b.wind, 0), spread, function () {
        return Dm.rand(r);
      });
      const angle = clamp(num(aimRes && aimRes.angle, 45), 5, 88);
      const dir = num(aimRes && aimRes.dir, 1) < 0 ? -1 : 1;
      const pwr = clamp(num(aimRes && aimRes.power, 50), 1, 100);
      u.angle = angle;
      u.dir = dir;
      u.power = pwr;
      return resolveAction(r, b, u, pwr, true);
    } catch (err) {
      return '敌方行动失败';
    }
  }

  W.Battle = {
    start: start,
    active: active,
    order: order,
    target: target,
    aim: aim,
    move: move,
    swap: swap,
    skill: skill,
    itemInfo,
    item: item,
    preview: preview,
    previewPath: points => trimPreviewPath(points, PREVIEW_LEN),
    fire: fire,
    enemy: enemy
  };
})();
