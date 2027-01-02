(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.HelpParts ||= {};

  W.HelpParts.demo = function createDemo(options) {
    const {
      PAD_DESC, RULE_DEFS, compactKeyLabel, el, fitKeyCap, keyLabel, keyPhrase,
      matchKey, nowMs, numOr, physicalKeyId, pressPhrase, ruleLabel, setSvgHidden,
      svgEl
    } = options;

    const SCENE = {
      w: 900,
      h: 250,
      wind: 2,
      windK: 0.008,
      g: 0.35,
      baseV: 7.2,
      powerV: 0.066,
      minX: 118,
      maxX: 258,
      startX: 166,
      allyX: 535,
      downX: 648,
      targetX: 814
    };

    const BATTLE_HTML = `
<section class="wgh-panel wgh-battle" data-wgh-panel="battle">
  <div class="wgh-range" tabindex="0" role="application" aria-label="第一战操作练习台">
    <div class="wgh-range-top">
      <span class="wgh-stage-title">第一战练习台</span>
      <span class="wgh-pill wgh-pill--wind" data-wgh="windBadge">风 +2 · 顺风</span>
      <span class="wgh-pill wgh-pill--ammo" data-wgh="ammoBadge" title="战斗中花 12 体力切弹，持续到下次切换；整备免费">普通弹</span>
      <span class="wgh-stamina" aria-label="当前体力">
        <span class="wgh-stamina-label">体力</span>
        <span class="wgh-spbar"><i data-wgh="spFill"></i></span>
        <b data-wgh="spText">100</b>
      </span>
      <button type="button" class="wgh-reset" data-wgh="reset" aria-label="复位练习台">复位</button>
    </div>
    <div class="wgh-scene-wrap">
      <svg class="wgh-scene" viewBox="0 0 900 250" role="img" aria-label="海岛第一战练习场：左侧大炮、风向旗、虚线弹道预瞄、友军、倒地友军与右侧训练目标">
        <defs>
          <linearGradient id="wghSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#67d4dc"/>
            <stop offset="0.58" stop-color="#c9f4e9"/>
            <stop offset="1" stop-color="#fff3c8"/>
          </linearGradient>
          <linearGradient id="wghSea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#2bb3b6"/>
            <stop offset="1" stop-color="#0b6d80"/>
          </linearGradient>
          <linearGradient id="wghBrass" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#ffe69a"/>
            <stop offset="0.55" stop-color="#eab03d"/>
            <stop offset="1" stop-color="#a8691e"/>
          </linearGradient>
        </defs>
        <rect width="900" height="250" fill="url(#wghSky)"/>
        <circle cx="752" cy="47" r="27" fill="#ffdf78" stroke="#142e45" stroke-width="3"/>
        <g class="wgh-cloud wgh-cloud--a" fill="#fffdf2" stroke="#142e45" stroke-width="3" stroke-linejoin="round">
          <path d="M84 62 Q98 40 124 48 Q144 28 174 46 Q202 42 208 62 Z"/>
        </g>
        <g class="wgh-cloud wgh-cloud--b" fill="#fffdf2" stroke="#142e45" stroke-width="3" stroke-linejoin="round">
          <path d="M592 78 Q604 60 624 66 Q640 50 664 64 Q684 62 690 78 Z"/>
        </g>
        <path d="M0 150 Q120 136 240 149 T480 148 T720 150 T900 142 L900 250 L0 250 Z" fill="url(#wghSea)" stroke="#142e45" stroke-width="3"/>
        <g class="wgh-waves" fill="none" stroke="#9ff0e1" stroke-width="3" stroke-linecap="round">
          <path d="M28 168 q18 -7 36 0 t36 0"/>
          <path d="M300 160 q18 -7 36 0 t36 0"/>
          <path d="M536 170 q18 -7 36 0 t36 0"/>
          <path d="M710 158 q18 -7 36 0 t36 0"/>
          <path d="M112 184 q16 -6 32 0"/>
          <path d="M824 174 q16 -6 32 0"/>
        </g>
        <path d="M506 149 Q562 108 620 146 Z" fill="#55aa8d" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
        <path d="M596 147 Q634 118 676 148 Z" fill="#3e917b" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
        <g transform="translate(392 28)">
          <line x1="0" y1="8" x2="0" y2="210" stroke="#142e45" stroke-width="5" stroke-linecap="round"/>
          <circle cx="0" cy="4" r="6" fill="#ffbf39" stroke="#142e45" stroke-width="3"/>
          <g data-wgh="flag">
            <path d="M2 8 L62 15 L48 25 L64 36 L2 34 Z" fill="#cc4438" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
            <path d="M8 15 L40 19" fill="none" stroke="#ffbf39" stroke-width="3" stroke-linecap="round"/>
          </g>
          <text x="12" y="62" class="wgh-svg-label">风向</text>
        </g>
        <path data-wgh="terrain" class="wgh-terrain" d=""/>
        <path data-wgh="terrainLine" class="wgh-terrain-line" d=""/>
        <g class="wgh-palm" transform="translate(50 0)">
          <path d="M0 188 Q-4 152 6 116" fill="none" stroke="#8a552b" stroke-width="9" stroke-linecap="round"/>
          <path d="M6 116 Q-26 104 -40 120 Q-18 116 -2 126 Z" fill="#2d8f77" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
          <path d="M6 116 Q-18 88 -44 96 Q-20 102 0 122 Z" fill="#3bab88" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
          <path d="M6 116 Q26 90 52 100 Q28 104 10 124 Z" fill="#2d8f77" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
          <path d="M6 116 Q38 114 48 132 Q28 124 10 126 Z" fill="#3bab88" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
          <circle cx="2" cy="124" r="6" fill="#8a552b" stroke="#142e45" stroke-width="3"/>
        </g>
        <polyline data-wgh="previewBack" class="wgh-preview-back" points=""/>
        <polyline data-wgh="preview" class="wgh-preview" points=""/>
        <g data-wgh="ally">
          <g>
            <ellipse cx="0" cy="2" rx="17" ry="5" fill="#142e45" opacity=".2"/>
            <path d="M-9 0 Q-12 -17 -5 -27 L5 -27 Q12 -17 9 0 Z" fill="#fffdf2" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
            <path d="M-8 -22 L8 -26 L12 -9 L-4 -7 Z" fill="#037e85" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
            <path d="M6 -25 Q18 -28 20 -18 Q12 -18 7 -19 Z" fill="#6fead4" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
            <circle cx="0" cy="-34" r="9" fill="#fffdf2" stroke="#142e45" stroke-width="3"/>
            <path d="M-8 -39 Q0 -45 8 -39 L9 -43 Q0 -50 -9 -43 Z" fill="#037e85" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
            <circle cx="-3" cy="-34" r="1.5" fill="#142e45"/>
            <circle cx="4" cy="-34" r="1.5" fill="#142e45"/>
            <text x="0" y="20" class="wgh-svg-label" text-anchor="middle">友军 · 无伤</text>
          </g>
        </g>
        <g data-wgh="allyDown">
          <g>
            <ellipse cx="0" cy="2" rx="28" ry="6" fill="#142e45" opacity=".2"/>
            <path d="M-2 -8 L22 -12 L30 0 L-4 2 Z" fill="#fffdf2" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
            <circle cx="-18" cy="-8" r="8" fill="#fffdf2" stroke="#142e45" stroke-width="3"/>
            <path d="M-12 -4 Q2 -10 14 -5" fill="none" stroke="#037e85" stroke-width="7" stroke-linecap="round"/>
            <path d="M-6 -23 H6 M0 -29 V-17" fill="none" stroke="#cc4438" stroke-width="4" stroke-linecap="round"/>
            <text x="0" y="21" class="wgh-svg-label" text-anchor="middle">倒地友军</text>
          </g>
        </g>
        <g data-wgh="allyUp" hidden>
          <g>
            <ellipse cx="0" cy="2" rx="17" ry="5" fill="#142e45" opacity=".2"/>
            <path d="M-9 0 Q-12 -17 -5 -27 L5 -27 Q12 -17 9 0 Z" fill="#fffdf2" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
            <path d="M-8 -22 L8 -26 L12 -9 L-4 -7 Z" fill="#037e85" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
            <path d="M-7 -23 L-14 -34 M7 -23 L14 -34" fill="none" stroke="#cc4438" stroke-width="4" stroke-linecap="round"/>
            <circle cx="0" cy="-34" r="9" fill="#fffdf2" stroke="#142e45" stroke-width="3"/>
            <path d="M-8 -39 Q0 -45 8 -39 L9 -43 Q0 -50 -9 -43 Z" fill="#037e85" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
            <circle cx="-3" cy="-34" r="1.5" fill="#142e45"/>
            <circle cx="4" cy="-34" r="1.5" fill="#142e45"/>
            <text x="0" y="20" class="wgh-svg-label" text-anchor="middle">友军已复苏</text>
          </g>
        </g>
        <g data-wgh="target">
          <g data-wgh="targetBody" class="wgh-target-body">
            <ellipse cx="0" cy="2" rx="24" ry="6" fill="#142e45" opacity=".2"/>
            <rect x="-5" y="-30" width="10" height="30" fill="#8b5a2b" stroke="#142e45" stroke-width="3"/>
            <path d="M-17 -68 L-24 -90 L-7 -74 Z M17 -68 L24 -90 L7 -74 Z" fill="#cc4438" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
            <circle cx="0" cy="-52" r="26" fill="#fffdf2" stroke="#142e45" stroke-width="4"/>
            <circle cx="0" cy="-52" r="17" fill="#cc4438" stroke="#142e45" stroke-width="3"/>
            <circle cx="0" cy="-52" r="8" fill="#ffbf39" stroke="#142e45" stroke-width="3"/>
            <path d="M-8 -52 H8 M0 -60 V-44" fill="none" stroke="#142e45" stroke-width="2.5" stroke-linecap="round" opacity=".55"/>
            <text x="0" y="20" class="wgh-svg-label" text-anchor="middle">目标</text>
          </g>
        </g>
        <g data-wgh="cannon">
          <ellipse cx="-2" cy="26" rx="40" ry="7" fill="#142e45" opacity=".2"/>
          <path d="M-34 6 Q-62 -8 -72 -26 Q-44 -22 -22 -6 Z" fill="#fffdf2" stroke="#142e45" stroke-width="3" stroke-linejoin="round"/>
          <path d="M-28 1 Q-48 12 -62 24" fill="none" stroke="#cc4438" stroke-width="6" stroke-linecap="round"/>
          <path d="M-30 20 L22 20 L30 8 L-22 8 Z" fill="#9a5636" stroke="#142e45" stroke-width="4" stroke-linejoin="round"/>
          <circle cx="-15" cy="22" r="10" fill="#fff7dd" stroke="#142e45" stroke-width="4"/>
          <circle cx="-15" cy="22" r="3" fill="#142e45"/>
          <circle cx="16" cy="21" r="8" fill="#fff7dd" stroke="#142e45" stroke-width="4"/>
          <circle cx="16" cy="21" r="2.5" fill="#142e45"/>
          <g data-wgh="barrel">
            <path d="M-12 -9 L42 -6 L53 0 L42 6 L-12 9 Z" fill="url(#wghBrass)" stroke="#142e45" stroke-width="4" stroke-linejoin="round"/>
            <path d="M14 -7 V7 M34 -5.5 V5.5" fill="none" stroke="#142e45" stroke-width="3"/>
            <circle cx="-12" cy="0" r="9.5" fill="#ffbf39" stroke="#142e45" stroke-width="4"/>
            <circle cx="-12" cy="0" r="3" fill="#142e45"/>
          </g>
        </g>
        <g data-wgh="shield" hidden>
          <ellipse cx="0" cy="-6" rx="52" ry="44" fill="#6fead4" fill-opacity=".18" stroke="#037e85" stroke-width="4" stroke-dasharray="8 6"/>
          <text x="0" y="-58" class="wgh-svg-note" text-anchor="middle">护盾 55</text>
        </g>
        <circle data-wgh="shell" class="wgh-shell" r="6" cx="0" cy="0" hidden/>
        <g data-wgh="burst" hidden pointer-events="none">
          <circle r="24" fill="#ffbf39" stroke="#142e45" stroke-width="4"/>
          <path d="M-46 0 L-30 0 M46 0 L30 0 M0 -46 L0 -30 M0 46 L0 30 M-32 -32 L-22 -22 M32 32 L22 22 M32 -32 L22 -22 M-32 32 L-22 22" fill="none" stroke="#cc4438" stroke-width="6" stroke-linecap="round"/>
          <circle r="40" fill="none" stroke="#fffdf2" stroke-width="4" stroke-dasharray="6 8"/>
        </g>
        <g data-wgh="events"></g>
      </svg>
    </div>
    <div class="wgh-gauge-row">
      <span class="wgh-readout">角度 <b data-wgh="angleText">45°</b></span>
      <span class="wgh-readout">朝向 <b data-wgh="dirText">向右</b></span>
      <div class="wgh-power">
        <span class="wgh-power-label">力度 <b data-wgh="powerText">0</b></span>
        <div class="wgh-power-meter">
          <span class="wgh-prev-mark" data-wgh="prevMark"><em>上次 60</em></span>
          <div class="wgh-power-track"><i class="wgh-power-fill" data-wgh="powerFill"></i></div>
        </div>
      </div>
      <span class="wgh-preview-tag">弹道预瞄</span>
    </div>
    <div class="wgh-skill-row" data-wgh="skillRow" role="group" aria-label="本炮可激活的示例技能"></div>
    <div class="wgh-status" data-wgh="status" role="status" aria-live="polite"></div>
  </div>
  <div class="wgh-keypad-title">
    <strong>按键操作</strong>
    <span>键盘与触屏通用：点按或按住下方按键；长按蓄力，松手发射。改键请到「设置→按键设置」，键帽与提示会自动更新。</span>
  </div>
  <div class="wgh-keypad" role="group" aria-label="键盘与触屏按键">
    <button type="button" class="wgh-key" data-code="ArrowUp" tabindex="-1" aria-label="调高角度"><span class="wgh-key-cap"></span><span class="wgh-key-lab">调角</span></button>
    <button type="button" class="wgh-key" data-code="ArrowDown" tabindex="-1" aria-label="调低角度"><span class="wgh-key-cap"></span><span class="wgh-key-lab">调角</span></button>
    <button type="button" class="wgh-key" data-code="ArrowLeft" tabindex="-1" aria-label="向左走位"><span class="wgh-key-cap"></span><span class="wgh-key-lab">左移</span></button>
    <button type="button" class="wgh-key" data-code="ArrowRight" tabindex="-1" aria-label="向右走位"><span class="wgh-key-cap"></span><span class="wgh-key-lab">右移</span></button>
    <button type="button" class="wgh-key" data-code="KeyQ" tabindex="-1" aria-label="翻向"><span class="wgh-key-cap"></span><span class="wgh-key-lab">翻向</span></button>
    <button type="button" class="wgh-key" data-code="KeyE" tabindex="-1" aria-label="切换普通弹与职业弹，耗 12 体力"><span class="wgh-key-cap"></span><span class="wgh-key-lab">切弹</span></button>
    <button type="button" class="wgh-key" data-code="Digit1" tabindex="-1" aria-label="激活或取消第一个技能"><span class="wgh-key-cap"></span><span class="wgh-key-lab">技能</span></button>
    <button type="button" class="wgh-key" data-code="Digit2" tabindex="-1" aria-label="激活或取消第二个技能"><span class="wgh-key-cap"></span><span class="wgh-key-lab">技能</span></button>
    <button type="button" class="wgh-key" data-code="Digit3" tabindex="-1" aria-label="激活或取消第三个技能"><span class="wgh-key-cap"></span><span class="wgh-key-lab">技能</span></button>
    <button type="button" class="wgh-key wgh-key--hot" data-code="Space" tabindex="-1" aria-label="按住蓄力，松手发射"><span class="wgh-key-cap"></span><span class="wgh-key-lab">按住蓄力</span></button>
    <button type="button" class="wgh-key wgh-key--cancel" data-code="Escape" tabindex="-1" aria-label="取消蓄力、发射或技能选择"><span class="wgh-key-cap"></span><span class="wgh-key-lab">取消</span></button>
  </div>
  <div class="wgh-battle-notes">
    <div class="wgh-note-block">
      <h3 class="wgh-h3">手动瞄准</h3>
      <p class="wgh-copy">瞄准显示最多 600 像素的弹道虚线，遇到碰撞即截止。只有敌方会自动找角度；我方每一炮都要手瞄，风与上次力度只是参考。治疗、加速、减等待、赠额外行动、复苏等<b>所有支援弹也要亲手瞄准</b>，不会自动锁定。辅助受伤后可手动轻抛治疗弹至自身脚边；治疗直击队友优先，否则取半径内最近一人。自疗可触发技能「溢盾」，但不会对自己触发加速、牵引、再演或复苏。<b>没有友伤</b>，但<b>弹坑</b>会改变后续弹道。</p>
    </div>
    <div class="wgh-note-block">
      <h3 class="wgh-h3">行动与体力</h3>
      <p class="wgh-copy"><b>正式出手</b>按速度排先后，轮到谁，谁才回满自己的体力；走位、切弹、开技能都花体力，耗尽仍能打完当前弹。<b>额外行动</b>是插队多打一弹：不回体力、不能连锁，也不算正式行动次数。</p>
      <span class="wgh-mini-label">敌方索敌八种</span>
      <div class="wgh-rules" data-wgh="rules"></div>
      <p class="wgh-copy wgh-rule-note">索敌在<b>敌方出手那一刻</b>判定：按当时的站位、血量等重新选目标，不是我方开炮时就锁死，嘲讽优先。站位最高指站得最高的队员，站位最低指站得最低的队员。</p>
    </div>
  </div>
</section>`;

    function buildBattlePanel(D, bodyElement) {
      const holder = document.createElement('div');
      holder.innerHTML = BATTLE_HTML;
      const section = holder.firstElementChild;

      const stage = section.querySelector('.wgh-range');
      const windBadge = section.querySelector('[data-wgh="windBadge"]');
      const ammoBadge = section.querySelector('[data-wgh="ammoBadge"]');
      const spFill = section.querySelector('[data-wgh="spFill"]');
      const spText = section.querySelector('[data-wgh="spText"]');
      const resetBtn = section.querySelector('[data-wgh="reset"]');
      const flag = section.querySelector('[data-wgh="flag"]');
      const terrain = section.querySelector('[data-wgh="terrain"]');
      const terrainLine = section.querySelector('[data-wgh="terrainLine"]');
      const previewBack = section.querySelector('[data-wgh="previewBack"]');
      const preview = section.querySelector('[data-wgh="preview"]');
      const allyGroup = section.querySelector('[data-wgh="ally"]');
      const allyDownGroup = section.querySelector('[data-wgh="allyDown"]');
      const allyUpGroup = section.querySelector('[data-wgh="allyUp"]');
      const targetGroup = section.querySelector('[data-wgh="target"]');
      const targetBody = section.querySelector('[data-wgh="targetBody"]');
      const cannon = section.querySelector('[data-wgh="cannon"]');
      const barrel = section.querySelector('[data-wgh="barrel"]');
      const shieldGroup = section.querySelector('[data-wgh="shield"]');
      const shell = section.querySelector('[data-wgh="shell"]');
      const burst = section.querySelector('[data-wgh="burst"]');
      const eventsLayer = section.querySelector('[data-wgh="events"]');
      const angleText = section.querySelector('[data-wgh="angleText"]');
      const dirText = section.querySelector('[data-wgh="dirText"]');
      const powerText = section.querySelector('[data-wgh="powerText"]');
      const prevMark = section.querySelector('[data-wgh="prevMark"]');
      const powerFill = section.querySelector('[data-wgh="powerFill"]');
      const skillRow = section.querySelector('[data-wgh="skillRow"]');
      const statusEl = section.querySelector('[data-wgh="status"]');
      const rulesEl = section.querySelector('[data-wgh="rules"]');
      const padButtons = section.querySelectorAll('.wgh-key');

      const skillsSrc = (D && D.skills && typeof D.skills === 'object') ? D.skills : {};
      function demoSkill(key, digit, fallbackName, fallbackCost, fx) {
        const s = (skillsSrc[key] && typeof skillsSrc[key] === 'object') ? skillsSrc[key] : {};
        return {
          key: key,
          digit: String(digit),
          code: 'Digit' + digit,
          name: (typeof s.name === 'string' && s.name) ? s.name : fallbackName,
          cost: Math.max(0, Math.round(numOr(s.cost, fallbackCost))),
          fx: fx
        };
      }
      const demoSkills = [
        demoSkill('focus', 1, '凝神', 30, '直击 +70%'),
        demoSkill('wall', 2, '护墙', 30, '护盾 +55'),
        demoSkill('revive', 3, '复苏', 60, '救起 35%')
      ];
      const jobAmmoName = (D && D.jobs && D.jobs.gun && typeof D.jobs.gun.ammo === 'string' && D.jobs.gun.ammo)
        ? D.jobs.gun.ammo
        : '分裂弹';

      const held = new Map();
      const downPhys = new Set();
      const padByCode = {};
      const skillEls = {};
      const skillKeyEls = {};
      let active = false;
      let focusTimer = 0;
      let chargeOwner = null;
      let statusBuilder = null;
      let statusTone = '';
      let state = createState();

      function createState() {
        return {
          angle: 45,
          dir: 1,
          wind: SCENE.wind,
          cannonX: SCENE.startX,
          power: 0,
          lastPower: 60,
          prevLastPower: 60,
          firedPower: 0,
          charging: false,
          busy: false,
          ammoJob: false,
          sp: 100,
          spMax: 100,
          active: { focus: false, wall: false, revive: false },
          shield: 0,
          craters: [],
          flight: null,
          shotActive: null,
          hasBurst: false,
          impactAt: 0,
          resetAt: 0,
          impactX: 0,
          impactY: 0,
          allyDown: true,
          events: []
        };
      }

      function ammoLabel() {
        return state.ammoJob ? ('职业弹 · ' + jobAmmoName) : '普通弹';
      }

      function windLabel() {
        if (state.wind > 0) return '风 +' + state.wind + ' · 顺风';
        if (state.wind < 0) return '风 ' + state.wind + ' · 逆风';
        return '风 0 · 无风';
      }

      function baseGround(x) {
        return 190 - 6 * Math.sin(x * 0.008 + 0.5) - 3 * Math.sin(x * 0.021 + 1.1);
      }

      function groundY(x) {
        let y = baseGround(x);
        for (let i = 0; i < state.craters.length; i++) {
          const c = state.craters[i];
          const dx = Math.abs(x - c.x);
          if (dx < c.r) {
            const t = dx / c.r;
            y += c.d * Math.pow(Math.cos(t * Math.PI / 2), 2);
          }
        }
        return Math.min(224, y);
      }

      function terrainTopD() {
        let d = '';
        for (let x = 0; x <= SCENE.w; x += 12) {
          d += (x === 0 ? 'M' : 'L') + x + ' ' + groundY(x).toFixed(1) + ' ';
        }
        return d;
      }

      function updateTerrain() {
        const top = terrainTopD();
        terrain.setAttribute('d', top + 'L900 250 L0 250 Z');
        terrainLine.setAttribute('d', top);
      }

      function placeGroup(g, x) {
        g.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + groundY(x).toFixed(1) + ')');
      }

      function placeProps() {
        placeGroup(allyGroup, SCENE.allyX);
        placeGroup(allyDownGroup, SCENE.downX);
        placeGroup(allyUpGroup, SCENE.downX);
        placeGroup(targetGroup, SCENE.targetX);
      }

      function renderAllies() {
        setSvgHidden(allyDownGroup, !state.allyDown);
        setSvgHidden(allyUpGroup, state.allyDown);
      }

      function muzzlePos() {
        const cy = groundY(state.cannonX) - 20;
        const rad = state.angle * Math.PI / 180;
        return {
          x: state.cannonX + state.dir * Math.cos(rad) * 53,
          y: cy - Math.sin(rad) * 53,
          cy: cy
        };
      }

      function previewPoints() {
        const m = muzzlePos();
        const pwr = state.charging ? Math.max(4, state.power) : 22;
        const rad = state.angle * Math.PI / 180;
        const v = SCENE.baseV + pwr * SCENE.powerV;
        let x = m.x;
        let y = m.y;
        let vx = state.dir * Math.cos(rad) * v;
        let vy = -Math.sin(rad) * v;
        const pts = [x.toFixed(1) + ',' + y.toFixed(1)];
        for (let i = 0; i < 15; i++) {
          vx += SCENE.wind * SCENE.windK;
          vy += SCENE.g;
          x += vx;
          y += vy;
          pts.push(x.toFixed(1) + ',' + y.toFixed(1));
          if (x < 0 || x > SCENE.w || y >= groundY(x)) break;
        }
        return pts.join(' ');
      }

      function updateAimVisuals() {
        const cy = groundY(state.cannonX) - 20;
        cannon.setAttribute(
          'transform',
          'translate(' + state.cannonX.toFixed(1) + ' ' + cy.toFixed(1) + ') scale(' + state.dir + ' 1)'
        );
        barrel.setAttribute('transform', 'rotate(' + (-state.angle).toFixed(1) + ')');
        angleText.textContent = Math.round(state.angle) + '°';
        dirText.textContent = state.dir > 0 ? '向右' : '向左';
        const pts = previewPoints();
        previewBack.setAttribute('points', pts);
        preview.setAttribute('points', pts);
        const showPreview = !state.busy;
        preview.style.display = showPreview ? '' : 'none';
        previewBack.style.display = showPreview ? '' : 'none';

        const showShield = !!(state.shield > 0 || state.active.wall);
        setSvgHidden(shieldGroup, !showShield);
        if (showShield) {
          shieldGroup.setAttribute('transform', 'translate(' + state.cannonX.toFixed(1) + ' ' + (cy - 8).toFixed(1) + ')');
        }

        const windDir = state.wind >= 0 ? 1 : -1;
        flag.setAttribute(
          'transform',
          'translate(2 20) scale(' + windDir + ' 1) rotate(' + (-state.wind * 4 * windDir) + ') translate(-2 -20)'
        );
      }

      function refreshScene() {
        updateTerrain();
        placeProps();
        renderAllies();
        updateAimVisuals();
      }

      function renderPower() {
        const pwr = state.charging ? state.power : (state.busy ? state.firedPower : 0);
        const clamped = Math.max(0, Math.min(100, pwr));
        powerFill.style.width = clamped.toFixed(1) + '%';
        powerText.textContent = String(Math.round(clamped));
        const prev = Math.max(0, Math.min(100, state.lastPower));
        prevMark.style.left = prev.toFixed(1) + '%';
        const em = prevMark.querySelector('em');
        if (em) em.textContent = '上次 ' + Math.round(prev);
      }

      function renderHud() {
        windBadge.textContent = windLabel();
        ammoBadge.textContent = ammoLabel();
        ammoBadge.classList.toggle('is-job', state.ammoJob);
        const spPct = Math.max(0, Math.min(100, (state.sp / state.spMax) * 100));
        spFill.style.width = spPct.toFixed(1) + '%';
        spText.textContent = String(Math.round(state.sp));
        renderPower();
        demoSkills.forEach(function (sk) {
          const on = !!state.active[sk.key];
          const chip = skillEls[sk.key];
          if (chip) {
            chip.classList.toggle('is-on', on);
            chip.classList.toggle('is-short', !on && state.sp < sk.cost);
          }
          const btn = padByCode[sk.code];
          if (btn) {
            btn.classList.toggle('is-on', on);
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
          }
        });
      }

      function setStatus(text, tone, builder) {
        const build = typeof builder === 'function' ? builder : (typeof text === 'function' ? text : null);
        const out = build ? build() : text;
        statusBuilder = build;
        statusTone = tone || '';
        statusEl.textContent = out;
        statusEl.classList.toggle('is-warn', statusTone === 'warn');
        statusEl.classList.toggle('is-good', statusTone === 'good');
      }

      function heldHas(code) {
        const set = held.get(code);
        return !!(set && set.size);
      }

      function spawnEvent(x, y, text, color, delay, now) {
        const ex = Math.max(92, Math.min(SCENE.w - 92, x));
        const g = svgEl('g', { opacity: '0' });
        g.setAttribute('transform', 'translate(' + ex.toFixed(1) + ' ' + y.toFixed(1) + ')');
        const tx = svgEl('text', { x: '0', y: '0', 'text-anchor': 'middle', 'class': 'wgh-float' });
        tx.style.fill = color;
        tx.textContent = text;
        g.appendChild(tx);
        eventsLayer.appendChild(g);
        state.events.push({
          g: g,
          x: ex,
          y: y,
          born: (now || nowMs()) + (delay || 0),
          dur: 1200
        });
        if (state.events.length > 8) {
          const old = state.events.shift();
          if (old.g && old.g.parentNode) old.g.parentNode.removeChild(old.g);
        }
      }

      function updateEvents(now) {
        for (let i = state.events.length - 1; i >= 0; i--) {
          const ev = state.events[i];
          if (now < ev.born) {
            ev.g.style.opacity = '0';
            continue;
          }
          const t = (now - ev.born) / ev.dur;
          if (t >= 1) {
            if (ev.g.parentNode) ev.g.parentNode.removeChild(ev.g);
            state.events.splice(i, 1);
            continue;
          }
          const rise = 20 + 26 * Math.min(1, t * 1.6);
          ev.g.setAttribute('transform', 'translate(' + ev.x.toFixed(1) + ' ' + (ev.y - rise).toFixed(1) + ')');
          ev.g.style.opacity = t > 0.72 ? String(Math.max(0, 1 - (t - 0.72) / 0.28)) : '1';
        }
      }

      function focusStage() {
        if (!stage || !stage.isConnected) return;
        try {
          stage.focus({ preventScroll: true });
        } catch (err) {
          try { stage.focus(); } catch (err2) {}
        }
      }

      function isEngaged() {
        if (!stage || !stage.isConnected) return false;
        if (typeof stage.getClientRects === 'function' && stage.getClientRects().length === 0) return false;
        const ae = document.activeElement;
        if (!ae) return true;
        if (ae === stage) return true;
        const tag = ae.tagName ? ae.tagName.toLowerCase() : '';
        if (tag === 'button' || tag === 'a' || tag === 'input' || tag === 'select' || tag === 'textarea') return false;
        if (ae.closest && ae.closest('button, a, input, select, textarea, [role="button"], [role="tab"]')) return false;
        if (stage.contains(ae)) return true;
        if (ae === document.body || ae === document.documentElement) return true;
        if (bodyElement && bodyElement.contains(ae)) return false;
        let helpDialog = null;
        if (bodyElement) {
          if (typeof bodyElement.closest === 'function') {
            helpDialog = bodyElement.closest('[role="dialog"], .shell-dialog');
          }
          if (!helpDialog) {
            let node = bodyElement.parentNode;
            while (node && node.nodeType === 1) {
              const cls = node.className ? String(node.className) : '';
              const role = node.getAttribute ? String(node.getAttribute('role') || '') : '';
              if (role === 'dialog' || cls.indexOf('shell-dialog') !== -1) {
                helpDialog = node;
                break;
              }
              node = node.parentNode;
            }
          }
        }
        return !!(helpDialog && helpDialog.contains(ae));
      }

      function adjustAngle(delta) {
        if (state.busy) return;
        const next = Math.max(5, Math.min(88, state.angle + delta));
        if (next === state.angle) return;
        state.angle = next;
        updateAimVisuals();
      }

      function moveCannon(delta) {
        if (state.busy || state.charging) return;
        const next = Math.max(SCENE.minX, Math.min(SCENE.maxX, state.cannonX + delta));
        if (next === state.cannonX) return;
        state.cannonX = next;
        updateAimVisuals();
      }

      function flipDir() {
        if (state.busy) {
          setStatus('炮弹飞行中，不能翻向。', 'warn');
          return;
        }
        state.dir *= -1;
        updateAimVisuals();
        setStatus('已翻向：' + (state.dir > 0 ? '朝右' : '朝左') + '。');
      }

      function toggleSkill(idx) {
        const sk = demoSkills[idx];
        if (!sk) return;
        if (state.busy) {
          setStatus(function () { return '炮弹飞行中，稍等落点结算或' + pressPhrase('Escape') + '取消。'; }, 'warn');
          return;
        }
        if (state.charging) {
          setStatus(function () { return '蓄力中先' + pressPhrase('Escape') + '取消，再切换技能。'; }, 'warn');
          return;
        }
        if (state.active[sk.key]) {
          state.active[sk.key] = false;
          state.sp = Math.min(state.spMax, state.sp + sk.cost);
          renderHud();
          updateAimVisuals();
          setStatus('已取消 ' + sk.name + '，退还 ' + sk.cost + ' 体力。');
          return;
        }
        if (state.sp < sk.cost) {
          setStatus('体力不足：' + sk.name + ' 需要 ' + sk.cost + ' 体力；体力见底仍可发射当前弹。', 'warn');
          return;
        }
        state.active[sk.key] = true;
        state.sp -= sk.cost;
        renderHud();
        updateAimVisuals();
        let extra = '';
        if (sk.key === 'revive') extra = '本次按支援弹结算，需手瞄倒地友军。';
        else if (sk.key === 'wall') extra = '发射后获得 55 护盾。';
        else if (sk.key === 'focus') extra = '本炮直击伤害 +70%。';
        setStatus('已激活 ' + sk.name + '（' + sk.cost + ' 体力）。' + extra, 'good');
      }

      function switchAmmo() {
        if (state.busy) {
          setStatus('炮弹飞行中，不能切弹。', 'warn');
          return;
        }
        if (state.charging) {
          setStatus(function () { return '蓄力中不能切弹，先' + pressPhrase('Escape') + '取消或松手发射。'; }, 'warn');
          return;
        }
        if (state.sp < 12) {
          setStatus('切弹需要 12 体力，当前体力不足。', 'warn');
          return;
        }
        state.ammoJob = !state.ammoJob;
        state.sp -= 12;
        renderHud();
        updateAimVisuals();
        setStatus('已切换到' + ammoLabel() + '，耗 12 体力；弹种持续到下次切弹。', 'good');
      }

      function beginCharge() {
        if (state.busy) {
          setStatus(function () { return '炮弹飞行中：等落点结算，或' + pressPhrase('Escape') + '取消。'; }, 'warn');
          return false;
        }
        if (state.charging) return false;
        state.charging = true;
        state.power = 0;
        stage.classList.add('is-charging');
        setStatus(function () {
          return '蓄力中：按住' + keyPhrase('Space') + '别松手，松手发射；' + pressPhrase('Escape') + '取消。';
        });
        renderPower();
        return true;
      }

      function releaseCharge() {
        if (!state.charging || state.busy) return;
        const pwr = Math.max(1, Math.min(100, state.power));
        chargeOwner = null;
        state.charging = false;
        state.power = pwr;
        stage.classList.remove('is-charging');
        fireShot(nowMs());
      }

      function fireShot(now) {
        if (state.busy) return;
        const pwr = Math.max(1, Math.min(100, state.power));
        state.charging = false;
        state.power = pwr;
        state.prevLastPower = state.lastPower;
        state.lastPower = pwr;
        state.firedPower = pwr;
        state.busy = true;
        state.hasBurst = false;
        state.impactAt = 0;
        state.resetAt = 0;
        state.shotActive = {
          focus: !!state.active.focus,
          wall: !!state.active.wall,
          revive: !!state.active.revive,
          ammoJob: state.ammoJob
        };
        const m = muzzlePos();
        const rad = state.angle * Math.PI / 180;
        const v = SCENE.baseV + pwr * SCENE.powerV;
        state.flight = {
          x: m.x,
          y: m.y,
          vx: state.dir * Math.cos(rad) * v,
          vy: -Math.sin(rad) * v
        };
        state.shield = state.shotActive.wall ? 55 : 0;
        setSvgHidden(shell, false);
        shell.setAttribute('cx', m.x.toFixed(1));
        shell.setAttribute('cy', m.y.toFixed(1));
        setSvgHidden(burst, true);
        burst.style.opacity = '1';
        stage.classList.remove('is-charging');
        if (state.shotActive.wall) spawnEvent(state.cannonX, m.cy - 62, '护盾 +55', '#037e85', 0, now);
        renderHud();
        updateAimVisuals();
        let flightNote = state.shotActive.revive
          ? '本次按支援弹结算，需直接命中倒地友军。'
          : (state.ammoJob ? ('职业弹 · ' + jobAmmoName + '飞行中。') : '普通弹飞行中。');
        setStatus('力度 ' + pwr + ' 已发射：' + flightNote);
      }

      function land(x, y, now) {
        state.flight = null;
        setSvgHidden(shell, true);
        state.impactAt = now;
        state.resetAt = now + 1250;
        state.impactX = x;
        state.impactY = y;
        state.hasBurst = true;
        setSvgHidden(burst, false);
        burst.style.opacity = '1';
        burst.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') scale(.6)');

        const power = state.firedPower;
        state.craters.push({
          x: x,
          r: 34 + power * 0.14,
          d: 9 + power * 0.055
        });
        if (state.craters.length > 6) state.craters.shift();

        const activeShot = state.shotActive || {};
        const hitTarget = Math.abs(x - SCENE.targetX) <= 46;
        const nearAlly = Math.abs(x - SCENE.allyX) <= 54;
        const nearDown = Math.abs(x - SCENE.downX) <= 48;
        let revivedNow = false;

        if (hitTarget) {
          targetBody.classList.remove('is-hit');
          void targetBody.getBoundingClientRect();
          targetBody.classList.add('is-hit');
          spawnEvent(
            SCENE.targetX,
            groundY(SCENE.targetX) - 105,
            activeShot.ammoJob ? (jobAmmoName + '命中！') : '命中目标！',
            '#cc4438',
            0,
            now
          );
          if (activeShot.focus) {
            spawnEvent(
              SCENE.targetX + 8,
              groundY(SCENE.targetX) - 130,
              demoSkills[0].name + ' +70%',
              '#8a4a00',
              110,
              now
            );
          }
        }

        if (activeShot.revive) {
          if (nearDown && state.allyDown) {
            state.allyDown = false;
            revivedNow = true;
            spawnEvent(SCENE.downX, groundY(SCENE.downX) - 56, '复苏成功 · 35% 生命', '#037e85', 50, now);
          } else if (!nearDown) {
            spawnEvent(x, Math.max(36, y - 58), '未命中复苏目标', '#cc4438', 70, now);
          } else if (!state.allyDown) {
            spawnEvent(x, Math.max(36, y - 58), '友军已站立', '#142e45', 70, now);
          }
        }

        if (nearAlly) {
          spawnEvent(SCENE.allyX, groundY(SCENE.allyX) - 64, '友军无伤', '#037e85', 90, now);
        }

        if (!hitTarget && !nearAlly && !nearDown) {
          spawnEvent(x, Math.max(34, y - 50), '弹坑', '#142e45', 0, now);
        }

        refreshScene();

        let summary = '落点已记录：地形留下弹坑。';
        if (hitTarget) summary = activeShot.focus ? '直击命中！凝神加成已结算。' : '命中目标！';
        else if (nearAlly) summary = '命中友军附近：无友伤，队友安然无恙。';
        else if (activeShot.revive && nearDown && revivedNow) summary = '支援命中倒地友军：复苏成功，恢复 35% 生命。';
        else if (activeShot.revive && nearDown && !state.allyDown) summary = '这名友军已站起来，无需再次复苏。';
        else if (activeShot.revive) summary = '本次按支援弹结算；复苏需直接命中倒地友军。';
        if (activeShot.wall) summary += ' 护盾 +55。';
        setStatus(summary, (hitTarget || revivedNow) ? 'good' : '');
      }

      function finishAction() {
        state.busy = false;
        state.flight = null;
        state.impactAt = 0;
        state.resetAt = 0;
        state.hasBurst = false;
        state.active = { focus: false, wall: false, revive: false };
        state.sp = state.spMax;
        state.shield = 0;
        state.power = 0;
        state.firedPower = 0;
        stage.classList.remove('is-charging');
        setSvgHidden(shell, true);
        setSvgHidden(burst, true);
        burst.style.opacity = '1';
        targetBody.classList.remove('is-hit');
        renderHud();
        refreshScene();
        setStatus('练习台下一轮：体力重置为 ' + state.spMax + '，' + ammoLabel() + '持续到下次切弹。', 'good');
      }

      function cancelCurrent() {
        chargeOwner = null;
        if (state.busy && state.flight) {
          state.flight = null;
          state.busy = false;
          state.firedPower = 0;
          state.power = 0;
          state.shield = 0;
          state.lastPower = state.prevLastPower;
          setSvgHidden(shell, true);
          setSvgHidden(burst, true);
          stage.classList.remove('is-charging');
          renderHud();
          refreshScene();
          setStatus('已取消本炮，可重新蓄力；已激活技能仍保留。');
          return;
        }
        if (state.busy) {
          finishAction();
          setStatus('已跳过落点等待，回到练习台：体力回满，' + ammoLabel() + '持续到下次切弹。', 'good');
          return;
        }
        if (state.charging) {
          state.charging = false;
          state.power = 0;
          stage.classList.remove('is-charging');
          renderPower();
          setStatus('已取消蓄力。');
          return;
        }
        let refunded = 0;
        demoSkills.forEach(function (sk) {
          if (state.active[sk.key]) {
            refunded += sk.cost;
            state.active[sk.key] = false;
          }
        });
        if (refunded > 0) {
          state.sp = Math.min(state.spMax, state.sp + refunded);
          state.shield = 0;
          renderHud();
          updateAimVisuals();
          setStatus('已取消技能选择，退还 ' + refunded + ' 体力。');
          return;
        }
        setStatus('当前没有可取消的操作。');
      }

      function stepFlight(frames, now) {
        let left = frames;
        while (left > 0 && state.flight) {
          const f = state.flight;
          const step = Math.min(1, left);
          left -= step;
          f.vx += SCENE.wind * SCENE.windK * step;
          f.vy += SCENE.g * step;
          f.x += f.vx * step;
          f.y += f.vy * step;
          if (f.x >= 0 && f.x <= SCENE.w && f.y >= groundY(f.x)) {
            const lx = f.x;
            const ly = groundY(lx);
            land(lx, ly, now);
            return;
          }
          if (f.x < -30 || f.x > SCENE.w + 30) {
            state.flight = null;
            setSvgHidden(shell, true);
            state.firedPower = 0;
            state.impactAt = now;
            state.resetAt = now + 500;
            state.impactX = Math.max(0, Math.min(SCENE.w, f.x));
            state.impactY = Math.min(SCENE.h - 20, Math.max(40, f.y));
            renderPower();
            setStatus('炮弹飞出练习场，下一动重新装填。', 'warn');
            return;
          }
        }
        if (state.flight) {
          shell.setAttribute('cx', state.flight.x.toFixed(1));
          shell.setAttribute('cy', state.flight.y.toFixed(1));
        }
      }

      function update(now, dt) {
        if (active && (state.charging || held.size) && !isEngaged()) {
          const wasCharging = state.charging;
          releaseAll();
          if (wasCharging) setStatus('焦点已移开，已取消蓄力。');
        }
        if (state.busy) {
          if (state.flight) {
            stepFlight(dt * 60, now);
            if (state.flight) {
              shell.setAttribute('cx', state.flight.x.toFixed(1));
              shell.setAttribute('cy', state.flight.y.toFixed(1));
            }
          } else if (state.impactAt) {
            const age = now - state.impactAt;
            if (state.hasBurst) {
              if (age < 480) {
                const sc = 0.55 + Math.min(1, age / 260) * 0.9;
                setSvgHidden(burst, false);
                burst.setAttribute(
                  'transform',
                  'translate(' + state.impactX.toFixed(1) + ' ' + state.impactY.toFixed(1) + ') scale(' + sc.toFixed(3) + ')'
                );
                burst.style.opacity = String(Math.max(0, 1 - age / 480));
              } else {
                setSvgHidden(burst, true);
              }
            }
            if (state.resetAt && now >= state.resetAt) finishAction();
          }
        } else {
          if (state.charging) {
            if (state.power < 100) {
              state.power = Math.min(100, state.power + dt * 86);
              renderPower();
              updateAimVisuals();
            }
          }
          if (heldHas('ArrowUp')) adjustAngle(dt * 36);
          if (heldHas('ArrowDown')) adjustAngle(-dt * 36);
          if (heldHas('ArrowLeft')) moveCannon(-dt * 80);
          if (heldHas('ArrowRight')) moveCannon(dt * 80);
        }
        updateEvents(now);
      }

      function resetAll() {
        releaseAll();
        eventsLayer.textContent = '';
        setSvgHidden(shell, true);
        setSvgHidden(burst, true);
        burst.style.opacity = '1';
        targetBody.classList.remove('is-hit');
        state = createState();
        refreshScene();
        renderHud();
        setStatus(function () { return '练习台已复位：可先调角、走位、切弹，再长按' + keyPhrase('Space') + '蓄力。'; });
        focusStage();
      }

      function dropSource(code, source) {
        const set = held.get(code);
        if (set) {
          set.delete(source);
          if (!set.size) held.delete(code);
        }
        if (code === 'Space' && chargeOwner === source) {
          chargeOwner = null;
          if (state.charging) {
            state.charging = false;
            state.power = 0;
            stage.classList.remove('is-charging');
            renderPower();
            setStatus('已取消蓄力。');
          }
        }
      }

      function releaseAll() {
        held.clear();
        chargeOwner = null;
        const keys = section.querySelectorAll('.wgh-key.is-down');
        for (let i = 0; i < keys.length; i++) keys[i].classList.remove('is-down');
        if (state.charging) {
          state.charging = false;
          state.power = 0;
          stage.classList.remove('is-charging');
          renderPower();
        }
      }

      function press(code, source) {
        let set = held.get(code);
        if (!set) {
          set = new Set();
          held.set(code, set);
        }
        if (set.has(source)) return;
        set.add(source);
        if (code === 'Space') {
          if (state.charging) return;
          if (beginCharge()) chargeOwner = source;
          return;
        }
        if (set.size > 1) return;
        onPress(code);
      }

      function release(code, source) {
        const set = held.get(code);
        if (!set || !set.has(source)) return;
        set.delete(source);
        const empty = set.size === 0;
        if (empty) held.delete(code);
        if (code === 'Space') {
          if (chargeOwner === source) {
            chargeOwner = null;
            onRelease(code);
          }
          return;
        }
        if (empty) onRelease(code);
      }

      function onPress(code) {
        if (!active) return;
        if (code === 'Escape') {
          cancelCurrent();
          return;
        }
        switch (code) {
          case 'ArrowUp':
            adjustAngle(1);
            break;
          case 'ArrowDown':
            adjustAngle(-1);
            break;
          case 'ArrowLeft':
            moveCannon(-6);
            break;
          case 'ArrowRight':
            moveCannon(6);
            break;
          case 'KeyQ':
            flipDir();
            break;
          case 'KeyE':
            switchAmmo();
            break;
          case 'Digit1':
            toggleSkill(0);
            break;
          case 'Digit2':
            toggleSkill(1);
            break;
          case 'Digit3':
            toggleSkill(2);
            break;
          default:
            break;
        }
      }

      function onRelease(code) {
        if (code === 'Space') releaseCharge();
      }

      function swallowKey(e) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      }

      function handleKeyDown(e) {
        if (!active) return;
        if (!isEngaged()) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const action = matchKey(e);
        if (!action) return;
        const source = 'k:' + physicalKeyId(e);
        swallowKey(e);
        if (e.repeat) return;
        downPhys.add(source);
        press(action, source);
      }

      function handleKeyUp(e) {
        if (!active) return;
        const source = 'k:' + physicalKeyId(e);
        const trackedDown = downPhys.delete(source);
        const action = matchKey(e);
        let inHeld = false;
        if (action) {
          const set = held.get(action);
          inHeld = !!(set && set.has(source));
        }
        if (!trackedDown && !inHeld) return;
        swallowKey(e);
        if (action && inHeld) release(action, source);
      }

      function clearDownPhysical() {
        downPhys.clear();
      }

      function onWindowBlur() {
        if (!active) return;
        const wasCharging = state.charging;
        releaseAll();
        clearDownPhysical();
        if (wasCharging && !state.charging) setStatus('窗口失焦，已取消蓄力。');
      }

      function onDocFocusIn(e) {
        if (!active) return;
        const target = e && e.target;
        if (!target || target === stage) return;
        if (section && typeof section.contains === 'function' && section.contains(target)) return;
        const wasCharging = state.charging;
        releaseAll();
        if (wasCharging) setStatus('焦点已移开，已取消蓄力。');
      }

      function activate(focus) {
        active = true;
        if (focus) {
          if (focusTimer) clearTimeout(focusTimer);
          focusTimer = setTimeout(function () {
            focusTimer = 0;
            if (active && stage.isConnected) focusStage();
          }, 45);
        }
      }

      function deactivate() {
        active = false;
        if (focusTimer) {
          clearTimeout(focusTimer);
          focusTimer = 0;
        }
        cancelCurrent();
        releaseAll();
        clearDownPhysical();
      }

      function destroy() {
        active = false;
        if (focusTimer) {
          clearTimeout(focusTimer);
          focusTimer = 0;
        }
        window.removeEventListener('keydown', handleKeyDown, true);
        window.removeEventListener('keyup', handleKeyUp, true);
        window.removeEventListener('blur', onWindowBlur);
        document.removeEventListener('focusin', onDocFocusIn);
        clearDownPhysical();
        releaseAll();
      }

      // 本炮示例技能条
      const skillTitle = el('span', 'wgh-skill-row-label', '本炮技能（示例）');
      skillRow.appendChild(skillTitle);
      demoSkills.forEach(function (sk, i) {
        const chip = el('div', 'wgh-skill');
        chip.setAttribute('data-skill', sk.key);
        const keynum = el('span', 'wgh-keynum', '');
        chip.appendChild(keynum);
        chip.appendChild(el('span', 'wgh-sk-name', sk.name));
        chip.appendChild(el('em', 'wgh-cost', sk.cost + ' 体力'));
        chip.appendChild(el('span', 'wgh-sk-fx', sk.fx));
        skillRow.appendChild(chip);
        skillEls[sk.key] = chip;
        skillKeyEls[sk.key] = keynum;
      });

      // 敌方索敌八种，优先取界面层的中文短名
      RULE_DEFS.forEach(function (rule) {
        const label = ruleLabel(rule.key, rule.fallback);
        const chip = el('span', 'wgh-rule-chip', label);
        chip.setAttribute('title', label + '：' + rule.desc);
        rulesEl.appendChild(chip);
      });

      // 触屏 / 鼠标按键：按住持续，松开结算
      for (let i = 0; i < padButtons.length; i++) {
        (function (btn) {
          const code = btn.getAttribute('data-code');
          if (!code) return;
          padByCode[code] = btn;
          if (code.indexOf('Digit') === 0) btn.setAttribute('aria-pressed', 'false');
          let pointerId = null;

          btn.addEventListener('pointerdown', function (e) {
            if (!active) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.preventDefault();
            if (pointerId !== null) return;
            pointerId = e.pointerId;
            try { btn.setPointerCapture(e.pointerId); } catch (err) {}
            btn.classList.add('is-down');
            focusStage();
            press(code, 'p' + e.pointerId);
          });

          btn.addEventListener('pointerup', function (e) {
            if (pointerId !== e.pointerId) return;
            pointerId = null;
            btn.classList.remove('is-down');
            release(code, 'p' + e.pointerId);
          });

          function drop(e) {
            if (pointerId !== e.pointerId) return;
            pointerId = null;
            btn.classList.remove('is-down');
            dropSource(code, 'p' + e.pointerId);
          }
          btn.addEventListener('pointercancel', drop);
          btn.addEventListener('lostpointercapture', drop);
          btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        })(padButtons[i]);
      }

      resetBtn.addEventListener('click', function (e) {
        e.preventDefault();
        if (active) resetAll();
      });

      stage.addEventListener('pointerdown', function (e) {
        if (!active) return;
        if (e.target && e.target.closest && e.target.closest('button')) return;
        focusStage();
      });

      function stageAriaText() {
        return '第一战操作练习台。调角：' + keyLabel('ArrowUp', true) + ' 调高，' +
          keyLabel('ArrowDown', true) + ' 调低；走位：' + keyLabel('ArrowLeft', true) + ' 向左，' +
          keyLabel('ArrowRight', true) + ' 向右；' + keyLabel('KeyQ', true) + ' 翻向，' +
          keyLabel('KeyE', true) + ' 切弹；技能：' + keyLabel('Digit1', true) + '、' +
          keyLabel('Digit2', true) + '、' + keyLabel('Digit3', true) + '；长按' +
          keyLabel('Space', true) + '蓄力松手发射，' + keyLabel('Escape', true) + '取消。';
      }

      function refreshKeyLabels() {
        if (stage) stage.setAttribute('aria-label', stageAriaText());
        demoSkills.forEach(function (sk) {
          const kn = skillKeyEls[sk.key];
          if (kn) {
            kn.textContent = compactKeyLabel(sk.code);
            kn.setAttribute('title', keyLabel(sk.code, true));
          }
        });
        for (let i = 0; i < padButtons.length; i++) {
          const btn = padButtons[i];
          const action = btn.getAttribute('data-code');
          if (!action) continue;
          const capEl = btn.querySelector('.wgh-key-cap');
          if (capEl) capEl.textContent = fitKeyCap(action);
          const desc = PAD_DESC[action] || '操作';
          const aria = keyLabel(action, true) + '：' + desc;
          btn.setAttribute('aria-label', aria);
          btn.setAttribute('title', aria);
        }
      }

      function onKeysChanged() {
        const wasCharging = state.charging;
        releaseAll();
        refreshKeyLabels();
        if (wasCharging) {
          setStatus('按键已更改，已取消蓄力。', 'warn');
        } else if (statusBuilder) {
          setStatus(statusBuilder, statusTone, statusBuilder);
        }
      }

      function initialHintText() {
        return '先调好角度与力度：长按' + keyPhrase('Space') + '或触屏“蓄力”键，松手发射。';
      }

      window.addEventListener('keydown', handleKeyDown, true);
      window.addEventListener('keyup', handleKeyUp, true);
      window.addEventListener('blur', onWindowBlur);
      document.addEventListener('focusin', onDocFocusIn);

      refreshKeyLabels();
      refreshScene();
      renderHud();
      setStatus(initialHintText);

      return {
        panel: section,
        activate: activate,
        deactivate: deactivate,
        update: update,
        destroy: destroy,
        onKeysChanged: onKeysChanged
      };
    }

    return { buildBattlePanel };
  };
})();
