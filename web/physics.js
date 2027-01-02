(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  // ---------------------------------------------------------------------------
  // 公共常数（均为屏幕像素 / 秒制）
  // ---------------------------------------------------------------------------
  const BASE_W = 1200;
  const WIDE_W = 1440;
  const WIDE_WING = 120;
  const BEDROCK = 512;            // 基岩表面，所有地形与弹坑最深到此
  const TERRAIN_LEN = BASE_W;
  const TERRAIN_MIN = 260;        // 山脊可达到的高度（y 越小越高）
  const TERRAIN_MAX = 430;        // 普通地面最低处，地表不越过基岩
  const SPAWN_X = [112, 245, 380, 796, 942, 1082];
  const PLATEAU_HALF = 34;        // 出生点左右各 >=32px 的绝对平台
  const PLATEAU_FADE = 26;        // 平台外侧平滑过渡宽度

  const UNIT_HEIGHT = 40;
  const UNIT_HALF_WIDTH = 16;     // 碰撞体宽 32px，活人间距 34px
  const UNIT_SPACING = 34;
  const WALK_MARGIN = 22;
  const WALK_LEFT = WALK_MARGIN;
  const MAX_STEP_UP = 16;         // 每像素高差超过 16px 视为陡壁

  const GRAVITY = 600;            // 竖直加速度 px/s^2
  const WIND_ACCEL = 8;           // 每 1 单位风产生的水平加速度 px/s^2
  const SPEED_FULL = 860;         // 力度 100 的初速；平地 45° 无风射程约 1270px（距炮口约 1265px）
  const WIDE_POWER_START = 70;    // 宽图高蓄力增益起始力度
  const WIDE_POWER_SPAN = 30;     // 宽图高蓄力增益跨度（70..100）
  const WIDE_POWER_BONUS = 120;   // 宽图满力额外初速
  const MIN_POWER = 1;
  const MAX_POWER = 100;
  const MIN_ANGLE = 5;
  const MAX_ANGLE = 88;
  const SPLIT_ANGLE_OFFSETS = [-2, 0, 2];
  const SPLIT_SPEED_MULT = [0.96194, 1, 1.04574];

  const MUZZLE_BASE_X = 5;        // 炮口相对身体中线的前伸
  const MUZZLE_PIVOT_Y = 26;      // 炮口枢轴在脚底上方 26px（身体中上部）
  const MUZZLE_BARREL = 10;       // 炮管长度

  const FLIGHT_STEP = 1 / 240;    // 弹道事件采样步长（秒），配合线段检测防穿透
  const UNDERGROUND_STEP = 1 / 600;
  const DISPLAY_INTERVAL = 0.03;  // points 记录间隔，约 33 点/秒，适合动画
  const MAX_FLIGHT_TIME = 12;
  const DRILL_DEPTH = 90;         // 钻地弹可忽略的第一段土层路径长度

  const PI = Math.PI;

  // 地图宽度只由地形数组长度决定：1440 为宽图，其余按 1200 旧地图处理。
  function mapWidth(h) {
    return h && h.length === WIDE_W ? WIDE_W : BASE_W;
  }

  // 发射初速：旧 1200 图保持原线性曲线；1440 宽图仅对 >70 力度附加高蓄力增益。
  function launchSpeed(h, power) {
    const base = SPEED_FULL * (power / 100);
    if (mapWidth(h) !== WIDE_W) return base;
    const over = power - WIDE_POWER_START;
    if (!(over > 0)) return base;
    const k = over / WIDE_POWER_SPAN;
    return base + WIDE_POWER_BONUS * k * k;
  }

  // launchSpeed 的解析反解：旧图沿用原式，宽图 >70 段解二次方程。
  function powerFromSpeed(h, v) {
    if (mapWidth(h) !== WIDE_W) return v / SPEED_FULL * 100;
    const low = v / SPEED_FULL * 100;
    const vStart = SPEED_FULL * WIDE_POWER_START / 100;
    if (!(v > vStart)) return low;
    const a = WIDE_POWER_BONUS / (WIDE_POWER_SPAN * WIDE_POWER_SPAN);
    const b = SPEED_FULL / 100;
    const root = Math.sqrt(b * b + 4 * a * (v - vStart));
    const t = 2 * (v - vStart) / (root + b);
    return WIDE_POWER_START + t;
  }

  // ---------------------------------------------------------------------------
  // 基础工具
  // ---------------------------------------------------------------------------
  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function numeric(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function seedToInt(seed) {
    const n = Number(seed);
    if (!Number.isFinite(n)) return 0;
    const whole = Math.floor(n);
    const frac = Math.floor((n - whole) * 0x7fffffff);
    return (Math.imul(whole | 0, 0x9e3779b1) ^ Math.imul(frac | 0, 0x85ebca6b)) | 0;
  }

  function hash01(n, seedInt) {
    let x = (Math.imul((n | 0) ^ 0x1b873593, 0x9e3779b1) ^
      Math.imul(seedInt | 0, 0x85ebca6b)) | 0;
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b);
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  }

  // 一维确定性值噪声，返回 [-1, 1)
  function valueNoise(x, period, salt, seedInt) {
    const p = x / period;
    const i = Math.floor(p);
    const f = p - i;
    const u = f * f * (3 - 2 * f);
    const key = i + salt * 131;
    const a = hash01(key, seedInt);
    const b = hash01(key + 1, seedInt);
    return (a + (b - a) * u) * 2 - 1;
  }

  // 柔和阶梯：形成可通行的多级台地，过渡峰值斜率约为原斜率的 0.75/ramp 倍
  function softStair(y, step, ramp) {
    const q = y / step;
    const i = Math.floor(q);
    const f = q - i;
    const t = clamp((f - (0.5 - ramp)) / (2 * ramp), 0, 1);
    const s = t * t * (3 - 2 * t);
    return (i + s) * step;
  }

  // 平滑断崖台阶：w 为过渡宽度，drop 为高差
  function cliffStep(x, center, width, drop) {
    const t = clamp((x - (center - width * 0.5)) / width, 0, 1);
    return drop * (t * t * (3 - 2 * t));
  }

  // 将 y 朝 peakY 拉拢，u=1 时达到峰顶；用于山脊与山包
  function ridgeBlend(y, x, center, halfWidth, peakY, power) {
    const u = 1 - Math.abs(x - center) / halfWidth;
    if (u <= 0) return y;
    if (u >= 1) return peakY;
    const w = Math.pow(u, power);
    return y + (peakY - y) * w;
  }

  // ---------------------------------------------------------------------------
  // 地形：terrain(seed, style, width) -> 默认长度 1200 的整数高度数组；
  // width=1440 时保留中心 1200 列并在两翼各平坦延长 120 列端点高度。
  // style 0 起伏草甸；style 1 台地断崖；style 2 多峰山脊
  // ---------------------------------------------------------------------------
  function terrain(seed, style, width) {
    const stRaw = Math.floor(numeric(style === undefined ? 0 : style, 0));
    const st = ((stRaw % 3) + 3) % 3;
    const baseSeed = seedToInt(seed);
    const hs = (baseSeed ^ Math.imul(st + 1, 0x27d4eb2f)) | 0;

    const targetsPattern = [
      [352, 410, 338, 382, 424, 344],
      [418, 344, 394, 366, 342, 426],
      [340, 400, 356, 428, 384, 334]
    ];
    const targets = new Array(6);
    for (let i = 0; i < 6; i++) {
      const jitter = Math.round((hash01(i + 911, hs) * 2 - 1) * 5);
      targets[i] = clamp(targetsPattern[st][i] + jitter, 332, 428);
    }

    function jitter(key, span) {
      return (hash01(key, hs) * 2 - 1) * span;
    }

    const cfg = {};
    if (st === 0) {
      cfg.c0 = Math.round(535 + jitter(21, 20));
      cfg.w0 = Math.round(86 + jitter(22, 8));
      cfg.p0 = 260 + hash01(23, hs) * 4;
      cfg.c1 = Math.round(870 + jitter(24, 7));
      cfg.w1 = Math.round(31 + jitter(25, 4));
      cfg.p1 = 305 + hash01(26, hs) * 6;
    } else if (st === 1) {
      cfg.c0 = Math.round(608 + jitter(31, 22));
      cfg.w0 = Math.round(90 + jitter(32, 6));
      cfg.p0 = 260 + hash01(33, hs) * 4;
      cfg.c1 = Math.round(744 + jitter(34, 6));
      cfg.w1 = Math.round(46 + jitter(35, 4));
      cfg.p1 = 306 + hash01(36, hs) * 6;
    } else {
      cfg.c0 = Math.round(514 + jitter(41, 16));
      cfg.w0 = Math.round(66 + jitter(42, 6));
      cfg.p0 = 260 + hash01(43, hs) * 4;
      cfg.c1 = Math.round(704 + jitter(44, 10));
      cfg.w1 = Math.round(50 + jitter(45, 5));
      cfg.p1 = 281 + hash01(46, hs) * 7;
      cfg.c2 = Math.round(866 + jitter(47, 8));
      cfg.w2 = Math.round(58 + jitter(48, 5));
      cfg.p2 = 287 + hash01(49, hs) * 7;
    }

    const h = new Array(TERRAIN_LEN);

    for (let x = 0; x < TERRAIN_LEN; x++) {
      let y;

      if (st === 0) {
        const n = 0.62 * valueNoise(x + 17, 220, 11, hs) +
          0.27 * valueNoise(x + 53, 104, 23, hs) +
          0.11 * valueNoise(x + 91, 46, 37, hs);
        y = 376 + 26 * n;
        y = ridgeBlend(y, x, cfg.c0, cfg.w0, cfg.p0, 1.2);
        y = ridgeBlend(y, x, cfg.c1, cfg.w1, cfg.p1, 1.15);
        y = ridgeBlend(y, x, 688, 34, 318, 1.15);
      } else if (st === 1) {
        const n = 0.72 * valueNoise(x + 29, 260, 51, hs) +
          0.28 * valueNoise(x + 83, 130, 67, hs);
        y = 383 + 24 * n;
        y = softStair(y, 20, 0.12);
        y += cliffStep(x, 455, 4.5, 22) -
          cliffStep(x, 688, 4.2, 20) +
          cliffStep(x, 1015, 4.5, 18);
        y = ridgeBlend(y, x, cfg.c0, cfg.w0, cfg.p0, 1.2);
        y = ridgeBlend(y, x, cfg.c1, cfg.w1, cfg.p1, 1.15);
      } else {
        const n = 0.55 * valueNoise(x + 41, 165, 101, hs) +
          0.30 * valueNoise(x + 77, 78, 113, hs) +
          0.15 * valueNoise(x + 103, 37, 127, hs);
        y = 372 + 25 * n;
        y = ridgeBlend(y, x, cfg.c0, cfg.w0, cfg.p0, 1.25);
        y = ridgeBlend(y, x, cfg.c1, cfg.w1, cfg.p1, 1.2);
        y = ridgeBlend(y, x, cfg.c2, cfg.w2, cfg.p2, 1.25);
      }

      // 出生平台：核心 68px 完全水平，外侧平滑接回自然地形
      for (let k = 0; k < 6; k++) {
        const d = Math.abs(x - SPAWN_X[k]);
        if (d <= PLATEAU_HALF) {
          y = targets[k];
          break;
        }
        if (d < PLATEAU_HALF + PLATEAU_FADE) {
          const u = 1 - (d - PLATEAU_HALF) / PLATEAU_FADE;
          const w = u * u * (3 - 2 * u);
          y = y * (1 - w) + targets[k] * w;
        }
      }

      h[x] = Math.round(clamp(y, TERRAIN_MIN, TERRAIN_MAX));
    }

    if (Number(width) === WIDE_W) {
      const wide = new Array(WIDE_W);
      const leftEdge = h[0];
      const rightEdge = h[TERRAIN_LEN - 1];
      for (let x = 0; x < WIDE_WING; x++) wide[x] = leftEdge;
      for (let x = 0; x < TERRAIN_LEN; x++) wide[x + WIDE_WING] = h[x];
      for (let x = 0; x < WIDE_WING; x++) {
        wide[WIDE_WING + TERRAIN_LEN + x] = rightEdge;
      }
      return wide;
    }

    return h;
  }

  // ---------------------------------------------------------------------------
  // ground(h, x)：按最近列取样并 clamp 到地图范围
  // ---------------------------------------------------------------------------
  function ground(h, x) {
    if (!h || h.length === 0) return BEDROCK;
    const n = Number(x);
    let i;
    if (Number.isNaN(n)) i = 0;
    else i = Math.max(0, Math.min(h.length - 1, Math.round(n)));
    return h[i];
  }

  // ---------------------------------------------------------------------------
  // move(h, unit, dx, units)：水平移动，返回实际消耗的非负像素数
  // 逐像素推进：检测 34px 活人间距、[22, 宽度-22] 边界、>16px 陡壁；缓坡双向贴地
  // ---------------------------------------------------------------------------
  function move(h, unit, dx, units) {
    if (!unit) return 0;
    const delta = Number(dx);
    if (!Number.isFinite(delta) || delta === 0) return 0;

    const list = Array.isArray(units) ? units : [];
    const stepDir = delta > 0 ? 1 : -1;
    let curX = Number(unit.x);
    let curY = Number(unit.y);
    if (!Number.isFinite(curX) || !Number.isFinite(curY)) return 0;

    let remaining = delta;
    let moved = 0;
    const rightLimit = mapWidth(h) - WALK_MARGIN;

    while (Math.abs(remaining) > 1e-12) {
      const stepLen = Math.abs(remaining) > 1 ? 1 : Math.abs(remaining);
      let nx = curX + stepDir * stepLen;
      if (nx < WALK_LEFT) nx = WALK_LEFT;
      else if (nx > rightLimit) nx = rightLimit;

      if (stepDir > 0 ? nx <= curX + 1e-12 : nx >= curX - 1e-12) break;

      let blocked = false;
      for (let i = 0; i < list.length; i++) {
        const other = list[i];
        if (!other || other === unit) continue;
        if (unit.id !== undefined && unit.id !== null &&
          other.id === unit.id) continue;
        if (!(numeric(other.hp, 0) > 0)) continue;
        const dNew = Math.abs(nx - other.x);
        if (dNew < UNIT_SPACING - 1e-9) {
          const dOld = Math.abs(curX - other.x);
          if (!(dNew > dOld + 1e-9)) {
            blocked = true;
            break;
          }
        }
      }
      if (blocked) break;

      const ny = ground(h, nx);
      if (Math.abs(ny - curY) > MAX_STEP_UP + 1e-9) break;

      const advanced = Math.abs(nx - curX);
      if (advanced <= 1e-12) break;
      curX = nx;
      curY = ny;
      moved += advanced;
      remaining -= stepDir * advanced;
    }

    unit.x = curX;
    unit.y = curY;
    return moved;
  }

  // ---------------------------------------------------------------------------
  // crater(h, x, y, r)：以 (x,y) 为圆心、r 为半径向下炸出圆坑，最深到基岩 512
  // ---------------------------------------------------------------------------
  function crater(h, x, y, r) {
    if (!h || typeof h.length !== 'number') return h;
    const cx = Number(x);
    const cy = Number(y);
    const rr = Number(r);
    if (!Number.isFinite(cx) || !Number.isFinite(cy) ||
      !Number.isFinite(rr) || rr <= 0) return h;

    const i0 = Math.max(0, Math.ceil(cx - rr));
    const i1 = Math.min(h.length - 1, Math.floor(cx + rr));
    for (let i = i0; i <= i1; i++) {
      const dx = i - cx;
      const rem = rr * rr - dx * dx;
      if (rem < -1e-9) continue;
      const sq = Math.sqrt(Math.max(0, rem));
      const carved = Math.round(cy + sq);
      if (carved > h[i]) {
        const target = Math.min(BEDROCK, carved);
        if (target > h[i]) h[i] = target;
      }
    }
    return h;
  }

  // ---------------------------------------------------------------------------
  // settle(h, units)：所有单位（包括 hp<=0 的倒地单位）脚底贴地
  // ---------------------------------------------------------------------------
  function settle(h, units) {
    if (!Array.isArray(units)) return units;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (u) u.y = ground(h, u.x);
    }
    return units;
  }

  // ---------------------------------------------------------------------------
  // 炮口：身体中上部枢轴 + 沿瞄准方向的炮管
  // ---------------------------------------------------------------------------
  function muzzle(shooter, angle, dir) {
    const sx = numeric(shooter && shooter.x, 0);
    const sy = numeric(shooter && shooter.y, 0);
    const d = numeric(dir, 1) < 0 ? -1 : 1;
    const rad = numeric(angle, 45) * PI / 180;
    return [
      sx + d * (MUZZLE_BASE_X + Math.cos(rad) * MUZZLE_BARREL),
      sy - MUZZLE_PIVOT_Y - Math.sin(rad) * MUZZLE_BARREL
    ];
  }

  // ---------------------------------------------------------------------------
  // 弹道碰撞辅助
  // ---------------------------------------------------------------------------
  function buildTargets(units, shooter, support, revive) {
    const arr = [];
    if (!Array.isArray(units) || !shooter) return arr;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u || u === shooter) continue;
      if (shooter.id !== undefined && shooter.id !== null &&
        u.id === shooter.id) continue;

      const sameSide = u.side === shooter.side;
      const alive = numeric(u.hp, 0) > 0;
      let ok = false;
      if (support && revive) ok = sameSide;
      else if (revive) ok = sameSide && !alive;
      else if (support) ok = sameSide && alive;
      else ok = !sameSide && alive;

      if (ok) arr.push(u);
    }
    return arr;
  }

  // 线段进入矩形的首个参数 s∈[0,1]，不相交返回 -1
  function segmentRectParam(x0, y0, x1, y1, left, top, right, bottom) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    let tmin = 0;
    let tmax = 1;

    if (Math.abs(dx) < 1e-12) {
      if (x0 < left || x0 > right) return -1;
    } else {
      let a = (left - x0) / dx;
      let b = (right - x0) / dx;
      if (a > b) { const tmp = a; a = b; b = tmp; }
      if (a > tmin) tmin = a;
      if (b < tmax) tmax = b;
      if (tmin > tmax) return -1;
    }

    if (Math.abs(dy) < 1e-12) {
      if (y0 < top || y0 > bottom) return -1;
    } else {
      let a = (top - y0) / dy;
      let b = (bottom - y0) / dy;
      if (a > b) { const tmp = a; a = b; b = tmp; }
      if (a > tmin) tmin = a;
      if (b < tmax) tmax = b;
      if (tmin > tmax) return -1;
    }

    if (tmin < 0 || tmin > 1) return -1;
    return tmin;
  }

  function findUnitHit(x0, y0, x1, y1, targets) {
    let bestS = 2;
    let bestUnit = null;
    for (let i = 0; i < targets.length; i++) {
      const u = targets[i];
      const s = segmentRectParam(
        x0, y0, x1, y1,
        u.x - UNIT_HALF_WIDTH, u.y - UNIT_HEIGHT,
        u.x + UNIT_HALF_WIDTH, u.y
      );
      if (s >= 0 && s < bestS) {
        bestS = s;
        bestUnit = u;
      }
    }
    return bestUnit ? { s: bestS, unit: bestUnit } : null;
  }

  // 线段横向越界参数：x<=0 或 x>=width 时返回 s，否则 -1
  function outParam(x0, x1, width) {
    if (x0 <= 0 || x0 >= width) return 0;
    const dx = x1 - x0;
    if (dx > 0 && x1 >= width) return clamp((width - x0) / dx, 0, 1);
    if (dx < 0 && x1 <= 0) return clamp((0 - x0) / dx, 0, 1);
    return -1;
  }

  // 横向越界终点：落到边界外侧极小量，保证浮点结果严格位于画面外
  function outBoundaryX(fx, width) {
    if (fx >= width - 1e-6) return width + 1e-6;
    if (fx <= 1e-6) return -1e-6;
    return fx;
  }

  // 线段与高度图地形的首个相交参数。与 ground 一致：按最近列取高度，
  // 并逐列检查，避免高速弹丸在采样间穿过薄山脊/峭壁。
  function findTerrainHit(h, x0, y0, x1, y1) {
    const width = mapWidth(h);
    const dx = x1 - x0;
    const dy = y1 - y0;
    if (Math.abs(dx) < 1e-12 && Math.abs(dy) < 1e-12) return -1;

    let sLo = 0;
    let sHi = 1;
    if (Math.abs(dx) >= 1e-12) {
      const sa = (0 - x0) / dx;
      const sb = (width - x0) / dx;
      const lo = Math.min(sa, sb);
      const hi = Math.max(sa, sb);
      if (lo > sLo) sLo = lo;
      if (hi < sHi) sHi = hi;
    } else if (x0 < 0 || x0 > width) {
      return -1;
    }
    if (sLo > sHi) return -1;

    const xa = x0 + dx * sLo;
    const xb = x0 + dx * sHi;
    const step = xb >= xa ? 1 : -1;
    const ca = Math.round(clamp(xa, 0, width - 1));
    const cb = Math.round(clamp(xb, 0, width - 1));
    if ((cb - ca) * step < 0) return -1;

    let curr = sLo;
    for (let col = ca; ; col += step) {
      let sa = sLo;
      let sb = sHi;
      if (Math.abs(dx) >= 1e-12) {
        let xl = col - 0.5;
        let xr = col + 0.5;
        if (col === width - 1) xr = width;
        let a = (xl - x0) / dx;
        let b = (xr - x0) / dx;
        if (a > b) { const tmp = a; a = b; b = tmp; }
        if (a > sa) sa = a;
        if (b < sb) sb = b;
      }

      if (sb >= sa - 1e-12) {
        const a = Math.max(sa, curr);
        if (a <= sb + 1e-12) {
          const ya = y0 + dy * a;
          const yb = y0 + dy * sb;
          const g = h[col];
          if (ya >= g) return clamp(a, 0, 1);
          if (yb >= g && dy > 1e-15) {
            const denom = yb - ya;
            const s = denom > 1e-15 ? a + (g - ya) / denom * (sb - a) : a;
            return clamp(s, 0, 1);
          }
        }
      }

      if (col === cb) break;
      if (sb > curr) curr = sb;
    }
    return -1;
  }

  // ---------------------------------------------------------------------------
  // 单发弹道模拟（不修改任何输入）
  // 返回 {points, x, y, hit, out}
  // ---------------------------------------------------------------------------
  function simulateShot(h, targets, startX, startY, angleDeg, dir, power, wind, drill, speedMult) {
    const width = mapWidth(h);
    const rad = angleDeg * PI / 180;
    const speed = launchSpeed(h, power) * speedMult;
    const vx0 = dir * speed * Math.cos(rad);
    const vy0 = -speed * Math.sin(rad);
    const ax = wind * WIND_ACCEL;

    function xAt(tt) {
      return startX + vx0 * tt + 0.5 * ax * tt * tt;
    }
    function yAt(tt) {
      return startY + vy0 * tt + 0.5 * GRAVITY * tt * tt;
    }

    const points = [[startX, startY]];
    let t = 0;
    let x = startX;
    let y = startY;
    let lastRecordT = 0;
    let hit = null;
    let out = false;
    let done = false;
    let finalX = x;
    let finalY = y;
    let underground = false;
    let firstSoil = true;
    let drillLeft = DRILL_DEPTH;

    function record() {
      if (t - lastRecordT >= DISPLAY_INTERVAL - 1e-12) {
        points.push([x, y]);
        lastRecordT = t;
      }
    }

    function finish(fx, fy, hitId, isOut) {
      finalX = fx;
      finalY = fy;
      hit = hitId;
      out = !!isOut;
      done = true;
    }

    let guard = 0;
    while (!done && t < MAX_FLIGHT_TIME - 1e-12 && guard < 100000) {
      guard++;
      const dt = underground ? UNDERGROUND_STEP : FLIGHT_STEP;
      const t2 = Math.min(t + dt, MAX_FLIGHT_TIME);
      const px = xAt(t2);
      const py = yAt(t2);

      if (!underground) {
        const uHit = findUnitHit(x, y, px, py, targets);
        const sOut = outParam(x, px, width);
        const sT = findTerrainHit(h, x, y, px, py);

        let ev = Infinity;
        let kind = 'none';
        if (uHit && uHit.s >= 0 && uHit.s < ev) { ev = uHit.s; kind = 'unit'; }
        if (sOut >= 0 && sOut < ev) { ev = sOut; kind = 'out'; }
        if (sT >= 0 && sT < ev) { ev = sT; kind = 'terrain'; }

        if (kind === 'none') {
          x = px;
          y = py;
          t = t2;
          record();
        } else {
          const ex = x + (px - x) * ev;
          const ey = y + (py - y) * ev;
          const te = t + (t2 - t) * ev;
          if (kind === 'unit') {
            finish(ex, ey, uHit ? uHit.unit.id : null, false);
          } else if (kind === 'out') {
            finish(outBoundaryX(ex, width), ey, null, true);
          } else {
            // 第一段土层：钻地弹在基岩之上可钻入，并进入地下推进模式
            if (firstSoil && drill && ey < BEDROCK - 1e-9) {
              x = ex;
              y = ey;
              t = te;
              underground = true;
              firstSoil = false;
              drillLeft = DRILL_DEPTH;
              record();
            } else {
              finish(ex, ey, null, false);
            }
          }
        }
      } else {
        // 地下推进：只处理第一段土层的钻深、基岩、出地、越界与异常命中
        const uHit = findUnitHit(x, y, px, py, targets);
        const sOut = outParam(x, px, width);
        const segLen = Math.hypot(px - x, py - y);

        let sBed = -1;
        if (y >= BEDROCK - 1e-9) sBed = 0;
        else if (py >= BEDROCK - 1e-9 && py > y + 1e-15) {
          sBed = (BEDROCK - y) / (py - y);
          if (sBed > 1) sBed = -1;
        }

        let exitAvailable = false;
        let sExit = -1;
        if (px >= 0 && px <= width) {
          const endSolid = py >= ground(h, px);
          if (!endSolid) {
            exitAvailable = true;
            const rev = findTerrainHit(h, px, py, x, y);
            sExit = rev >= 0 ? clamp(1 - rev, 0, 1) : 1;
          }
        }

        const soilLen = exitAvailable ? sExit * segLen : segLen;
        let ev = Infinity;
        let kind = 'none';
        if (uHit && uHit.s >= 0 && uHit.s < ev) { ev = uHit.s; kind = 'unit'; }
        if (sOut >= 0 && sOut < ev) { ev = sOut; kind = 'out'; }
        if (sBed >= 0 && sBed <= 1 && sBed < ev) { ev = sBed; kind = 'bedrock'; }

        if (drillLeft <= soilLen + 1e-9) {
          let budgetS = segLen > 1e-15 ? drillLeft / segLen : 0;
          budgetS = clamp(budgetS, 0, 1);
          if (exitAvailable && budgetS > sExit + 1e-9) budgetS = sExit;
          if (budgetS < ev) {
            ev = budgetS;
            kind = 'budget';
          }
        }
        if (exitAvailable && sExit < ev) { ev = sExit; kind = 'exit'; }

        if (kind === 'none') {
          if (segLen < 1e-12) {
            t = t2;
            x = px;
            y = py;
            continue;
          }
          t = t2;
          x = px;
          y = py;
          drillLeft -= segLen;
          record();
        } else {
          const ex = x + (px - x) * ev;
          const ey = y + (py - y) * ev;
          const te = t + (t2 - t) * ev;
          if (kind === 'unit') {
            finish(ex, ey, uHit ? uHit.unit.id : null, false);
          } else if (kind === 'out') {
            finish(outBoundaryX(ex, width), ey, null, true);
          } else if (kind === 'bedrock' || kind === 'budget') {
            finish(ex, ey, null, false);
          } else {
            // 钻出第一段土层：忽略余量，之后恢复普通碰撞；向上微移避免贴面误判
            drillLeft = 0;
            t = te;
            x = ex;
            y = Math.min(ey, ground(h, ex) - 1e-6);
            underground = false;
            record();
          }
        }
      }
    }

    if (!done) {
      finalX = x;
      finalY = y;
    }

    const last = points[points.length - 1];
    if (!last || Math.abs(last[0] - finalX) > 1e-8 || Math.abs(last[1] - finalY) > 1e-8) {
      points.push([finalX, finalY]);
    } else {
      last[0] = finalX;
      last[1] = finalY;
    }

    return { points: points, x: finalX, y: finalY, hit: hit, out: out };
  }

  // ---------------------------------------------------------------------------
  // trace(h, units, shooter, opt)
  // opt = {angle, dir, power, wind, split, drill, support, revive}
  // 返回每发 {points:[[x,y],...], x, y, hit, out}；不修改输入，所有弹丸使用同一初始地形
  // ---------------------------------------------------------------------------
  function trace(h, units, shooter, opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const baseAngle = clamp(numeric(o.angle, 45), MIN_ANGLE, MAX_ANGLE);
    const dir = numeric(o.dir, 1) < 0 ? -1 : 1;
    const power = clamp(numeric(o.power, 50), MIN_POWER, MAX_POWER);
    const wind = clamp(numeric(o.wind, 0), -5, 5);
    const split = !!o.split;
    const drill = !!o.drill;
    const support = !!o.support;
    const revive = !!o.revive;

    const targets = buildTargets(units, shooter, support, revive);
    const m = muzzle(shooter, baseAngle, dir);
    const results = [];

    if (split) {
      for (let k = 0; k < 3; k++) {
        results.push(simulateShot(
          h, targets, m[0], m[1],
          baseAngle + SPLIT_ANGLE_OFFSETS[k], dir, power, wind, drill,
          SPLIT_SPEED_MULT[k]
        ));
      }
    } else {
      results.push(simulateShot(
        h, targets, m[0], m[1],
        baseAngle, dir, power, wind, drill, 1
      ));
    }
    return results;
  }

  // ---------------------------------------------------------------------------
  // aim(h, units, shooter, target, wind, spread, rng)
  // 仅用于敌方 AI / 自动验收：解析求出经过瞄准点的力度，再用 trace 少量模拟验证；
  // 依次尝试常见角度、不同身体高度与高抛弧线，以避开墙体与其他单位。
  // spread 为水平目标误差上限（像素）；仅在提供 rng 时取一次随机数。
  // ---------------------------------------------------------------------------
  function solveAimPower(h, shooter, aimX, aimY, angleDeg, dir, wind) {
    const rad = angleDeg * PI / 180;
    const c = Math.cos(rad);
    const tan = Math.tan(rad);
    if (!(c > 1e-6)) return null;

    const m = muzzle(shooter, angleDeg, dir);
    const dx = aimX - m[0];
    const dy = aimY - m[1];
    if (dx * dir <= 1e-9) return null;

    const ax = wind * WIND_ACCEL;
    const den = GRAVITY + dir * tan * ax;
    if (den <= 1e-6) return null;
    const num = 2 * (dy + dir * tan * dx);
    if (num <= 1e-9) return null;

    const tSq = num / den;
    if (!(tSq > 1e-12)) return null;
    const time = Math.sqrt(tSq);
    const v = (dx - 0.5 * ax * tSq) / (dir * c * time);
    if (!(v > 0)) return null;

    const power = powerFromSpeed(h, v);
    if (!Number.isFinite(power)) return null;
    if (power < MIN_POWER - 1e-6 || power > MAX_POWER + 1e-6) return null;
    return clamp(power, MIN_POWER, MAX_POWER);
  }

  const AIM_PRIMARY_ANGLES = [
    45, 50, 40, 55, 35, 60, 30, 65, 25, 70, 20, 75, 15, 80, 10, 84, 6, 87
  ];
  const AIM_Y_OFFSETS = [-20, -30, -10, -36, -4];

  function searchAimSolution(h, units, shooter, target, aimX, wind, dir, requireHit, preferMiss) {
    function tryAngles(angles) {
      let hitFallback = null;
      const offsetCount = requireHit ? AIM_Y_OFFSETS.length : 1;
      for (let ai = 0; ai < angles.length; ai++) {
        const angle = angles[ai];
        for (let oi = 0; oi < offsetCount; oi++) {
          const aimY = target.y + AIM_Y_OFFSETS[oi];
          const power = solveAimPower(h, shooter, aimX, aimY, angle, dir, wind);
          if (power === null) continue;

          const sim = trace(h, units, shooter, {
            angle: angle,
            dir: dir,
            power: power,
            wind: wind
          });
          const r = sim[0];
          if (!r) continue;

          if (r.hit === target.id) {
            const hitSol = { angle: angle, dir: dir, power: power };
            if (!preferMiss) return hitSol;
            if (!hitFallback) hitFallback = hitSol;
            continue;
          }
          if (!requireHit) {
            // 误差弹不要求命中目标，只需保证在到达偏移瞄准点前未被地形/单位截停
            const reached = dir > 0 ? r.x >= aimX - 1e-6 : r.x <= aimX + 1e-6;
            if (reached) return { angle: angle, dir: dir, power: power };
          }
        }
      }
      return hitFallback;
    }

    let sol = tryAngles(AIM_PRIMARY_ANGLES);
    if (sol) return sol;

    const rest = [];
    for (let a = MIN_ANGLE; a <= MAX_ANGLE; a++) {
      if (AIM_PRIMARY_ANGLES.indexOf(a) < 0) rest.push(a);
    }
    return tryAngles(rest);
  }

  function aim(h, units, shooter, target, wind, spread, rng) {
    if (!shooter || !target) return { angle: 45, dir: 1, power: 50 };

    const w = clamp(numeric(wind, 0), -5, 5);
    const sx = numeric(shooter.x, 0);
    const tx = numeric(target.x, sx);
    const ty = numeric(target.y, 0);
    const dir = tx >= sx ? 1 : -1;
    const spreadPx = Math.max(0, numeric(spread, 0));

    let offset = 0;
    if (spreadPx > 0 && typeof rng === 'function') {
      let r = Number(rng());
      if (!Number.isFinite(r)) r = 0.5;
      r = clamp(r, 0, 1);
      offset = (r * 2 - 1) * spreadPx;
    }

    const exactX = tx;
    let aimX = clamp(tx + offset, 2, mapWidth(h) - 2);
    const shifted = Math.abs(aimX - exactX) > 1e-9;
    const preferMiss = shifted && Math.abs(aimX - exactX) > UNIT_HALF_WIDTH;

    let sol = searchAimSolution(
      h, units, shooter, target, aimX, w, dir, shifted ? false : true, preferMiss
    );
    if (!sol && shifted) {
      // 偏移瞄准点不可达时回退到精确点，保证仍能形成有效射击
      sol = searchAimSolution(h, units, shooter, target, exactX, w, dir, true, false);
    }
    if (sol) return sol;

    // 极少数无解情形：返回一个解析上最合理的有效参数
    for (let i = 0; i < AIM_PRIMARY_ANGLES.length; i++) {
      const angle = AIM_PRIMARY_ANGLES[i];
      for (let j = 0; j < AIM_Y_OFFSETS.length; j++) {
        const power = solveAimPower(
          h, shooter, exactX, ty + AIM_Y_OFFSETS[j], angle, dir, w
        );
        if (power !== null) return { angle: angle, dir: dir, power: power };
      }
    }
    return { angle: 45, dir: dir, power: 50 };
  }

  // ---------------------------------------------------------------------------
  // 导出
  // ---------------------------------------------------------------------------
  W.Physics = {
    WALK_MARGIN, UNIT_SPACING, MAX_STEP_UP,
    terrain: terrain,
    launchSpeed: launchSpeed,
    ground: ground,
    move: move,
    crater: crater,
    settle: settle,
    trace: trace,
    muzzle: muzzle,
    aim: aim
  };
})();
