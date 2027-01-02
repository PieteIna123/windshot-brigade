// 单次投掷只提交落点和体力。瞄准态属于界面，退出或重载时不恢复。
(function () {
  'use strict';
  const W = globalThis.WG;
  const P = W.Physics, B = W.Battle, COST = 100;

  function reason(r) {
    const b = r && r.battle;
    const u = b && B.active(b);
    if (!u || b.result || u.side !== 'p' || !(u.hp > 0)) return '等待我方行动';
    if (!Number.isFinite(u.sp) || u.sp < COST) return '需要 100 体力';
    if (!Array.isArray(b.h) || ![1200,1440].includes(b.h.length) ||
        ![u.x,u.y,u.angle,u.dir].every(Number.isFinite)) return '无法确定起飞位置';
    return '';
  }

  function path(r, power) {
    const b = r.battle, u = B.active(b);
    return P.trace(b.h, b.units, u, {angle:u.angle, dir:u.dir, power, wind:b.wind})[0];
  }

  function preview(r, power) {
    if (reason(r) || !Number.isFinite(power)) return [];
    return [B.previewPath(path(r, power).points)];
  }

  // 地面碰撞点可向两边各寻 24px。等距优先来向，不穿人，不反跳。
  function landing(targetX, startX, width, margin, canLand) {
    if (typeof targetX !== "number" || !Number.isFinite(targetX)) return null;
    if (typeof startX !== "number" || !Number.isFinite(startX)) return null;
    if (typeof width !== "number" || !Number.isFinite(width)) return null;
    if (typeof margin !== "number" || !Number.isFinite(margin)) return null;
    if (typeof canLand !== "function") return null;

    const left = margin;
    const right = width - margin;
    if (Math.abs(targetX - startX) < 12 || targetX < left || targetX > right) return null;

    const dir = targetX >= startX ? 1 : -1;
    const from = Math.ceil(Math.max(left, targetX - 24));
    const to = Math.floor(Math.min(right, targetX + 24));
    const candidates = [];

    for (let x = from; x <= to; x++) candidates.push(x);

    candidates.sort((a, b) =>
      Math.abs(a - targetX) - Math.abs(b - targetX) || dir * (a - b)
    );

    for (const x of candidates) {
      if ((x - startX) * dir >= 12 && canLand(x)) return x;
    }

    return null;
  }

  function fly(r, power) {
    const why = reason(r);
    if (why) return why;
    if (!Number.isFinite(power) || power < 1 || power > 100) return '力度无效';
    const b = r.battle, u = B.active(b);
    const shot = path(r, power);
    if (!shot || shot.out || !Number.isFinite(shot.y)) return '飞出界外，未消耗体力';
    const free = x => b.units.every(v => v === u || !(v.hp > 0) || Math.abs(x - v.x) >= P.UNIT_SPACING);
    if (shot.hit != null || !free(shot.x)) return '落点有人，未消耗体力';
    const x = landing(shot.x, u.x, b.h.length, P.WALK_MARGIN, n => {
      const y = P.ground(b.h,n);
      return free(n) && Number.isFinite(y) && Math.abs(y-shot.y) <= P.MAX_STEP_UP &&
        [-1,1].every(d=> Math.abs(P.ground(b.h,n+d)-y) <= P.MAX_STEP_UP);
    });
    if (x == null) return '落点太近或地形不稳，未消耗体力';
    const y = P.ground(b.h,x);
    const result = {plane:true, actor:u.id, shots:[shot], events:[], bursts:[]};
    u.x = x;
    u.y = y;
    u.sp -= COST;
    return result;
  }

  W.Paper = {reason, preview, fly};
})();
