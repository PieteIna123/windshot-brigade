(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.HelpParts ||= {};

  W.HelpParts.panels = function createPanels(options) {
    const {
      CODEX_OVERRIDES, CODEX_PAGE_SIZE, FALLBACK_JOBS, el, jobGlyph, numOr,
      safeColor, tap
    } = options;

    function buildJobsPanel(D) {
      const section = el('section', 'wgh-panel wgh-jobs-panel');
      section.setAttribute('data-wgh-panel', 'jobs');
      section.innerHTML = `
      <div class="wgh-callout">
        <b>整备换弹免费</b>
        <span>战斗中可花 <strong>12 体力</strong>切弹，新弹种会一直用到下次切弹；整备时随意切换，不耗体力与金币。</span>
      </div>
      <div class="wgh-jobs" data-wgh-jobs></div>
      <div class="wgh-notes-grid">
        <div class="wgh-note-block">
          <h3 class="wgh-h3">空职业：白板基础炮</h3>
          <p class="wgh-copy">卸下职业卡后没有职业弹与职业技能，基础面板最低；整备中装回职业卡即可恢复本职业弹与技能。</p>
        </div>
        <div class="wgh-note-block">
          <h3 class="wgh-h3">两种装填与支援</h3>
          <p class="wgh-copy">普通弹与职业弹可自由切换：整备免费，战斗按 <b data-wgh-key="KeyE" data-wgh-key-all="false"></b> 花 12 体力切换，弹种持续到下次切换。疗愈师用辅助技能时，本炮自动按支援弹结算，普通弹装填不变；<b>所有支援都要亲手瞄准</b>，辅助受伤后可轻抛治疗弹至自身脚边，直击队友优先，否则取半径内最近一人。自疗可触发技能「溢盾」，但不会对自己触发加速、牵引、再演或复苏。加速 +30% 只限本场且不叠加；复苏救起倒地友军至 35% 生命。</p>
          <p class="wgh-copy"><b>奥义特写</b>　装填职业弹，蓄力到 70 或开启技能再发射。每位队员每场最多演出一次，伤害和命中照常计算。画室可以单独绘制或一键补齐奥义图，缺图时沿用立绘。可在设置中关闭特写。</p>
        </div>
        <div class="wgh-note-block">
          <h3 class="wgh-h3">技能与道具</h3>
          <p class="wgh-copy">技能限本职业，每人最多 3 个且不可重名。一炮可同时开启最多 3 个技能，效果叠加、按固定顺序结算；开启先预扣体力，取消退还，体力见底也能打完当前弹。<b>消耗道具</b>点击即用：油（20 体力）下一炮伤害 +50%，扇子（10 体力）让风归零到本次投弹结束，靴子立刻 +45 体力且可超上限；蚕丝、织机、扣带和补给券留在整备用。</p>
          <p class="wgh-copy">实战中按 <b data-wgh-key="KeyV" data-wgh-key-all="false"></b> 切换全景与聚焦，<b data-wgh-key="KeyL" data-wgh-key-all="false"></b> 查看战斗记录，<b data-wgh-key="KeyI" data-wgh-key-all="false"></b> 查看右栏单位详情。枪油 <b data-wgh-key="Digit4" data-wgh-key-all="false"></b>、飞靴 <b data-wgh-key="Digit5" data-wgh-key-all="false"></b>、折风扇 <b data-wgh-key="Digit6" data-wgh-key-all="false"></b> 的按键各自固定，用完后不会错位。</p>
          <p class="wgh-copy"><b>纸飞机</b>　按 <b data-wgh-key="KeyF" data-wgh-key-all="false"></b> 选择或取消。选中后调角、蓄力，松开飞向空地。成功落地消耗 100 体力，仍能开炮。落点有人、太近、出界或站不稳都不扣费。瞄准时按 Esc 取消。</p>
        </div>
      </div>`;

      const jobsWrap = section.querySelector('[data-wgh-jobs]');
      const jobsData = (D && D.jobs && typeof D.jobs === 'object') ? D.jobs : {};
      const skillsData = (D && D.skills && typeof D.skills === 'object') ? D.skills : {};
      const jobOrder = ['gun', 'guard', 'medic'];

      jobOrder.forEach(function (key) {
        const fb = FALLBACK_JOBS[key];
        const info = (jobsData[key] && typeof jobsData[key] === 'object') ? jobsData[key] : fb;
        const card = el('article', 'wgh-job');
        card.style.setProperty('--wgh-job', safeColor(info.color, fb.color));

        const head = el('div', 'wgh-job-head');
        const emblem = el('span', 'wgh-job-emblem');
        emblem.innerHTML = jobGlyph(key);
        const titles = el('div', 'wgh-job-titles');
        titles.appendChild(el('h3', '', (typeof info.name === 'string' && info.name) ? info.name : fb.name));
        const ammo = el('p', 'wgh-job-ammo');
        ammo.appendChild(document.createTextNode('职业弹：'));
        ammo.appendChild(el('b', '', (typeof info.ammo === 'string' && info.ammo) ? info.ammo : fb.ammo));
        titles.appendChild(ammo);
        head.appendChild(emblem);
        head.appendChild(titles);

        const desc = el('p', 'wgh-copy', (typeof info.desc === 'string' && info.desc) ? info.desc : fb.desc);
        const list = el('div', 'wgh-job-skills');
        const skillKeys = Object.keys(skillsData).filter(function (sk) {
          return skillsData[sk] && typeof skillsData[sk] === 'object' && skillsData[sk].job === key;
        });
        if (skillKeys.length) {
          skillKeys.forEach(function (sk) {
            const skInfo = skillsData[sk];
            const chip = el('div', 'wgh-skill-chip');
            chip.appendChild(el('span', '', (typeof skInfo.name === 'string' && skInfo.name) ? skInfo.name : '技能'));
            chip.appendChild(el('i', '', Math.max(0, Math.round(numOr(skInfo.cost, 0))) + ' 体力'));
            if (typeof skInfo.desc === 'string' && skInfo.desc) chip.setAttribute('title', skInfo.desc);
            list.appendChild(chip);
          });
        } else {
          list.appendChild(el('div', 'wgh-skill-chip wgh-skill-chip--empty', '暂无职业技能条目'));
        }

        card.appendChild(head);
        card.appendChild(desc);
        card.appendChild(list);
        jobsWrap.appendChild(card);
      });

      return section;
    }

    function buildPrepPanel() {
      const section = el('section', 'wgh-panel wgh-prep');
      section.setAttribute('data-wgh-panel', 'prep');
      section.innerHTML = `
      <div class="wgh-callout wgh-callout--gold">
        <b>开局与战后都能逛商店</b>
        <span>开局（战前）和每场战后（含败战）的整备都开放商店。拖动或点选配装、拆装技能、三合一、换弹不花金币和体力，特质锁定与消耗品规则见下。</span>
      </div>
      <div class="wgh-reset-rule" aria-label="整备重置规则">
        <span>首轮 6 金</span>
        <span>新节点战后 +1 补满</span>
        <span>基础封顶 12 金</span>
        <span class="is-warn">前往下一关清零</span>
        <span>重试保留钱与货</span>
        <span class="is-keep">结晶保留</span>
      </div>
      <div class="wgh-merge-demo" aria-hidden="true">
        <div class="wgh-merge-cards">
          <span class="wgh-mini-card"><b>1 星</b><span>风铳手</span><i>同职业</i></span>
          <span class="wgh-mini-card"><b>1 星</b><span>风铳手</span><i>同星</i></span>
          <span class="wgh-mini-card"><b>1 星</b><span>风铳手</span><i>第三张</i></span>
        </div>
        <span class="wgh-merge-op">合</span>
        <span class="wgh-mini-card wgh-mini-card--up"><b>2 星</b><span>风铳手</span><i>升一星</i></span>
        <span class="wgh-merge-plus">+</span>
        <span class="wgh-merge-skill">三选一技能入背包</span>
      </div>
      <div class="wgh-prep-grid">
        <div class="wgh-note-block">
          <h3 class="wgh-h3">拖拽、点选与三合一</h3>
          <p class="wgh-copy">背包里的技能可拖到<b>任意同职队员</b>，已装备技能拖回背包即可<b>自由卸下</b>，不耗资源。拖拽之外仍<b>保留点选</b>操作。同职业同星满 3 张后可<b>手动三合一</b>，合成升至下一星（最高 5 星），并从本职业 3 个技能中三选一入背包。新卡优先给参与合成的第一位队员，否则入背包，被合走职业卡的队员暂成白板。</p>
        </div>
        <div class="wgh-note-block">
          <h3 class="wgh-h3">特质锁定与拆装</h3>
          <p class="wgh-copy">每人至多 3 个技能且不可重名。特质默认 3 槽，同名同星特质第三份装给该队员时<b>优先合成升星</b>（最高 5 星）。特质<b>装上后锁定</b>，不能直接卸下，替换会<b>销毁原特质并需确认</b>。只有<b>蚕丝或织机</b>可无损取下（蚕丝用后消耗）。扣带用后消耗，让一人多 1 个特质槽。</p>
        </div>
        <div class="wgh-note-block">
          <h3 class="wgh-h3">金币、聚宝袋与补给券</h3>
          <p class="wgh-copy">开局第 1 轮 <b>6 金</b>。每到一个新节点，首次战后整备上限 <b>+1 并补满</b>，基础封顶 <b>12 金</b>，新节点首次战败也照常补金，但没有胜利奖励。离开整备前往下一关时清零。<b>重试</b>保留当前金币与货架，不重复发放。<b>聚宝袋</b>使本局金币上限 <b>+2</b>，获得即刻生效。<b>补给券</b>消耗一张，仅本轮上限与余额各 <b>+3</b>（不延续到下一轮），可留到以后用。</p>
        </div>
        <div class="wgh-note-block">
          <h3 class="wgh-h3">商店与升本</h3>
          <p class="wgh-copy">商店初始为<b>一星店</b>，可手动升本，费用依次为 <b>4 / 5 / 6 / 7 金</b>。每次进入新的一轮整备，当前档升本费 <b>-1（最低 1 金）</b>，升本后下一档重置。升本会<b>保留当前货架</b>，到下一次刷新或新轮才生效。职业卡与特质最高抽到当前本级，未满本时界面会显示当前与下一级的 1 至 5 星基础概率。每次升本后的下一批新货<b>保底至少 1 张新等级职业卡</b>，连续升本按最高档保底。职业卡 1 至 5 星价格为 <b>2 至 6 金</b>，购买赠同星特质。单买特质 1 至 5 星价格为 <b>1 至 5 金</b>，价格等于星级。</p>
        </div>
        <div class="wgh-note-block">
          <h3 class="wgh-h3">刷新、结晶与重试</h3>
          <p class="wgh-copy"><b>刷新始终 1 金</b>，整备中也可按 <b data-wgh-key="roll"></b> 刷新，改键请到「设置→按键设置」。<b>金币</b>买职业卡、特质、枪油、飞靴和折风扇。<b>结晶</b>买遗物、蚕丝、扣带和补给券，补给券 <b>3 结晶</b>，结晶<b>跨整备保留</b>。技能不在商店出售。开局从队伍已有职业中自选一职，随机送全队一张该职业技能，由首位该职业队员携带。职业卡赠同星特质，买卡不送技能。技能后续只来自手动三合一后的三选一与胜利奖励。战败会按阵亡人数扣总生命并进入整备，普通与紧急败场可跳过，首领不可跳过。新节点首次战败照常补金但无胜利奖励，重试保留金币与货架，总生命不回退，重试再败继续扣血，重试获胜仍可拿该节点首次胜利奖励。</p>
        </div>
        <div class="wgh-note-block">
          <h3 class="wgh-h3">画室、导入与自定义角色</h3>
          <p class="wgh-copy">在画室选用导入角色并首次打开重绘时，会自动从邻舍人设的「## 你的外观」或「【基础外观】」提取原词填入外观词，并自动读取 LoRA 绑定；已有外观偏好优先。也可点「AI 生成全套提示词」：读取邻舍人物外观片段，由邻舍游戏模型一次生成外观词、体型/体态，以及完好、轻损（75%）、战损（50%）、重损（25%）、倒地（0%）、像素六个档位各自不同的提示词（成人向，允许露骨描述）。点「重读邻舍原词和绑定」只更新外观词与 LoRA，不会覆盖体型、seed、负面提示词和各档附加词。</p>
          <p class="wgh-copy">内置 Turbo 使用与邻舍官方默认 Turbo 相同的模型、采样参数、画师串与质量词（anima_turboV10 + anima_baseV10_txt、12 步 / cfg 1、@ebora）；内置 Base 使用 anima_baseV10、31 步 / cfg 5。两种内置模式都走本机 ComfyUI，会自动尝试使用已有本地同步的绑定，也支持自选或手填角色 LoRA、权重与触发词；跟随邻舍模式下所有档位（含角色 LoRA 与像素小人）都走邻舍的工作流设置，角色 LoRA 与全局 LoRA 一并载入，像素小人自动注入像素 LoRA 且不叠加邻舍全局 LoRA。种子为 0 时首次随机，之后复用；回执只在成片元数据可读时显示工作流记录的 seed 与 LoRA，不可读时标注未核实。</p>
        </div>
        <div class="wgh-note-block">
          <h3 class="wgh-h3">生命战损与画册</h3>
          <p class="wgh-copy">生命战损立绘共 5 档：满血、75%、50%、25%、0%；生命降到对应阈值或更低时解锁，回血后立绘恢复，图鉴解锁记录保留。可单张预制，也可批量补齐；未解锁档位封存，倒地时的短暂静态 CG 可跳过，解锁后可在画册回放。</p>
          <p class="wgh-copy">重绘正词 = 外观词 + 体型/体态 + 当前档位附加词 + 已启用的 LoRA 触发词，不注入风格词或安全底线词；完好档缺少 full body 时会在合成时自动补一次。各档提示词与负面提示词都可在「DIY 提示词」里改，留空就不追加（完好档仍自动补 full body）；负面提示词留空时跟随邻舍官方默认。默认模板按生命值逐档加深衣物破损与暴露（完好 → 轻损 → 战损 → 重损 → 倒地全裸），像素小人始终无战损。成人向（NSFW），角色均为成年人。</p>
        </div>
      </div>`;
      return section;
    }

    function buildRoutePanel() {
      const section = el('section', 'wgh-panel wgh-route');
      section.setAttribute('data-wgh-panel', 'route');
      section.innerHTML = `
      <svg class="wgh-route-map" viewBox="0 0 900 160" role="img" aria-label="六关航线示意图：普通与紧急节点通向第六关首领，通关后可继续无尽">
        <defs>
          <pattern id="wghMapDots" width="18" height="18" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.5" fill="#037e85" opacity=".2"/>
          </pattern>
        </defs>
        <rect width="900" height="160" fill="#e8fbf5"/>
        <rect width="900" height="160" fill="url(#wghMapDots)"/>
        <path d="M0 124 Q120 96 230 126 T460 120 T700 132 T900 108 L900 160 L0 160 Z" fill="#bfeee2" opacity=".8"/>
        <path d="M38 140 q18 -7 36 0 t36 0 M768 36 q18 -7 36 0 t36 0 M296 26 q18 -7 36 0 t36 0" fill="none" stroke="#037e85" stroke-width="3" stroke-linecap="round" opacity=".55"/>
        <path d="M70 82 C120 42 164 42 214 82 S306 122 354 82 S446 42 494 82 S586 122 634 82 S716 42 774 82" fill="none" stroke="#142e45" stroke-width="6" stroke-linecap="round" stroke-dasharray="2 12"/>
        <path d="M802 86 C828 92 838 104 844 116" fill="none" stroke="#cc4438" stroke-width="5" stroke-linecap="round" stroke-dasharray="7 7"/>

        <g transform="translate(70 82)">
          <circle r="20" class="wgh-map-node"/>
          <text y="6" class="wgh-map-num">1</text>
        </g>
        <text x="70" y="122" class="wgh-map-label">普通</text>

        <g transform="translate(214 82)">
          <circle r="20" class="wgh-map-node"/>
          <text y="6" class="wgh-map-num">2</text>
        </g>
        <text x="214" y="122" class="wgh-map-label">普通</text>

        <g transform="translate(354 82)">
          <circle r="21" class="wgh-map-node wgh-map-node--elite"/>
          <text y="6" class="wgh-map-num">3</text>
        </g>
        <text x="354" y="123" class="wgh-map-label">紧急</text>

        <g transform="translate(494 82)">
          <circle r="20" class="wgh-map-node"/>
          <text y="6" class="wgh-map-num">4</text>
        </g>
        <text x="494" y="122" class="wgh-map-label">普通</text>

        <g transform="translate(634 82)">
          <circle r="21" class="wgh-map-node wgh-map-node--elite"/>
          <text y="6" class="wgh-map-num">5</text>
        </g>
        <text x="634" y="123" class="wgh-map-label">紧急</text>

        <g transform="translate(774 82)">
          <circle r="26" class="wgh-map-node wgh-map-node--boss"/>
          <circle r="19" class="wgh-map-ring"/>
          <text y="7" class="wgh-map-num">6</text>
        </g>
        <text x="774" y="128" class="wgh-map-label wgh-map-label--boss">首领</text>

        <g transform="translate(844 118)">
          <circle r="18" class="wgh-map-node wgh-map-node--endless"/>
          <text y="6" class="wgh-map-num wgh-map-num--in">续</text>
        </g>
        <text x="844" y="152" class="wgh-map-label">无尽</text>
      </svg>
      <div class="wgh-route-grid">
        <div class="wgh-note-block">
          <h3 class="wgh-h3">六关航线</h3>
          <p class="wgh-copy">共 6 关，每层从可选节点择一前进：<b>普通、紧急、首领</b>。每场有独立风况，开战前先看风向。</p>
        </div>
        <div class="wgh-note-block">
          <h3 class="wgh-h3">败场与跳过</h3>
          <p class="wgh-copy"><b>普通和紧急可跳败场</b>，战败后在整备中可直接绕过该关继续。<b>首领不可跳</b>，只能重试或结束本局。</p>
        </div>
        <div class="wgh-note-block">
          <h3 class="wgh-h3">入场生命与重试</h3>
          <p class="wgh-copy"><b>入场生命</b>按队伍当前总生命计算，每人生命为各自最大生命 × min(1, 队伍当前总生命 / 300)。队伍当前总生命 300 及以上时人人满血，200 时每人只有各自最大生命的 2/3，与队伍总生命上限无关。<b>战败会扣总生命</b>，按阵亡人数扣除（通常每人 100，有渡资时每人 65），归零本局结束。战败与重试均不恢复总生命。新节点首次战败照常补金，但没有胜利奖励。重试保留金币与货架，不重复发放已领奖励，重试获胜仍可拿该节点首次胜利奖励。</p>
        </div>
        <div class="wgh-note-block">
          <h3 class="wgh-h3">6 关之后 · 无尽</h3>
          <p class="wgh-copy">通关第 6 关后可进入<b>无尽</b>继续本局，或收官结算；无尽沿用当前构筑与总生命。</p>
        </div>
      </div>`;
      return section;
    }

    function codexOverride(kindId, entry) {
      const group = CODEX_OVERRIDES[kindId];
      if (!group || !entry) return null;
      if (Object.prototype.hasOwnProperty.call(group, entry.key)) return group[entry.key];
      const keys = Object.keys(group);
      for (let i = 0; i < keys.length; i++) {
        const item = group[keys[i]];
        if (item && item.name && item.name === entry.name) return item;
      }
      return null;
    }

    function buildCodexPanel(D, a) {
      const section = el('section', 'wgh-panel wgh-codex');
      section.setAttribute('data-wgh-panel', 'codex');

      const kinds = [
        { id: 'skills', label: '技能', src: 'skills', glyph: '技' },
        { id: 'items', label: '道具', src: 'items', glyph: '具' },
        { id: 'relics', label: '遗物', src: 'relics', glyph: '遗' },
        { id: 'traits', label: '特质', src: 'traits', glyph: '质' }
      ];

      const note = el('div', 'wgh-callout');
      note.innerHTML = '<b>图鉴提示</b><span>条目按当前规则收录：<strong>补给券</strong>仅本轮增加上限与余额，<strong>聚宝袋</strong>增加本局金币上限；特质装上后锁定，替换会销毁原特质并需确认，只有蚕丝或织机可无损取下。</span>';

      const sub = el('div', 'wgh-codex-subtabs');
      sub.setAttribute('role', 'tablist');
      sub.setAttribute('aria-label', '图鉴类别');
      const bar = el('div', 'wgh-codex-bar');
      const countEl = el('span', 'wgh-codex-count', '');
      const pager = el('div', 'wgh-pager');
      const prevBtn = el('button', 'wgh-page-btn', '上一页');
      prevBtn.type = 'button';
      const nowEl = el('span', 'wgh-page-now', '');
      const nextBtn = el('button', 'wgh-page-btn', '下一页');
      nextBtn.type = 'button';
      pager.appendChild(prevBtn);
      pager.appendChild(nowEl);
      pager.appendChild(nextBtn);
      bar.appendChild(countEl);
      bar.appendChild(pager);
      const grid = el('div', 'wgh-codex-grid');
      grid.setAttribute('data-kind', 'skills');
      const empty = el('div', 'wgh-codex-empty', '暂无条目');
      empty.hidden = true;
      section.appendChild(note);
      section.appendChild(sub);
      section.appendChild(bar);
      section.appendChild(grid);
      section.appendChild(empty);

      const buttons = {};
      let kindId = 'skills';
      let page = 0;

      function kindById(id) {
        for (let i = 0; i < kinds.length; i++) {
          if (kinds[i].id === id) return kinds[i];
        }
        return kinds[0];
      }

      function getEntries(kind) {
        const srcObj = (D && D[kind.src] && typeof D[kind.src] === 'object') ? D[kind.src] : {};
        const list = Object.keys(srcObj).map(function (key) {
          const v = (srcObj[key] && typeof srcObj[key] === 'object') ? srcObj[key] : {};
          return {
            key: key,
            data: v,
            name: (typeof v.name === 'string' && v.name) ? v.name : '未命名',
            desc: (typeof v.desc === 'string' && v.desc) ? v.desc : '暂无说明。'
          };
        });
        const extras = CODEX_OVERRIDES[kind.id] || {};
        Object.keys(extras).forEach(function (key) {
          const item = extras[key];
          let exists = false;
          for (let i = 0; i < list.length; i++) {
            if (list[i].key === key || (item.name && list[i].name === item.name)) {
              exists = true;
              break;
            }
          }
          if (!exists) {
            list.push({
              key: key,
              data: { name: item.name },
              name: item.name,
              desc: item.desc
            });
          }
        });
        return list;
      }

      function tagFor(kind, entry) {
        const custom = codexOverride(kind.id, entry);
        if (custom && custom.tag) return custom.tag;
        const v = entry.data;
        if (kind.id === 'skills') {
          const parts = [];
          if (typeof v.job === 'string') {
            const jobs = (D && D.jobs && typeof D.jobs === 'object') ? D.jobs : {};
            const job = (jobs[v.job] && typeof jobs[v.job] === 'object') ? jobs[v.job] : null;
            if (job && typeof job.name === 'string' && job.name) parts.push(job.name);
          }
          if (Number.isFinite(Number(v.cost))) parts.push(Math.max(0, Math.round(Number(v.cost))) + ' 体力');
          return parts.join(' · ');
        }
        if (kind.id === 'traits') {
          try {
            if (typeof D.traitText === 'function') {
              const t = D.traitText(entry.key, 1);
              if (typeof t === 'string' && t.trim()) return '1 星：' + t.trim();
            }
          } catch (err) {}
          return '最高 5 星';
        }
        if (kind.id === 'items') return '道具';
        return '遗物';
      }

      function render() {
        kinds.forEach(function (k) {
          const b = buttons[k.id];
          const on = k.id === kindId;
          b.setAttribute('aria-selected', on ? 'true' : 'false');
          b.classList.toggle('is-on', on);
          b.tabIndex = on ? 0 : -1;
        });

        const kind = kindById(kindId);
        const entries = getEntries(kind);
        const pages = Math.max(1, Math.ceil(entries.length / CODEX_PAGE_SIZE));
        if (page < 0) page = 0;
        if (page > pages - 1) page = pages - 1;

        grid.setAttribute('data-kind', kind.id);
        grid.textContent = '';
        const slice = entries.slice(page * CODEX_PAGE_SIZE, page * CODEX_PAGE_SIZE + CODEX_PAGE_SIZE);
        if (!slice.length) {
          grid.hidden = true;
          empty.hidden = false;
        } else {
          grid.hidden = false;
          empty.hidden = true;
          slice.forEach(function (entry) {
            const card = el('article', 'wgh-entry');
            const custom = codexOverride(kind.id, entry);
            const head = el('div', 'wgh-entry-head');
            head.appendChild(el('span', 'wgh-entry-glyph', kind.glyph));
            head.appendChild(el('h3', '', (custom && custom.name) ? custom.name : entry.name));
            const tagText = tagFor(kind, entry);
            if (tagText) head.appendChild(el('span', 'wgh-entry-tag', tagText));
            card.appendChild(head);
            card.appendChild(el('p', 'wgh-copy', (custom && custom.desc) ? custom.desc : entry.desc));
            grid.appendChild(card);
          });
        }

        countEl.textContent = kind.label + ' · 共 ' + entries.length + ' 条';
        nowEl.textContent = '第 ' + (page + 1) + ' / ' + pages + ' 页';
        prevBtn.disabled = page <= 0;
        nextBtn.disabled = page >= pages - 1;
      }

      kinds.forEach(function (k) {
        const b = el('button', 'wgh-subtab', k.label);
        b.type = 'button';
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', 'false');
        b.setAttribute('data-kind', k.id);
        b.addEventListener('click', function () {
          if (kindId === k.id) return;
          kindId = k.id;
          page = 0;
          tap(a);
          render();
        });
        sub.appendChild(b);
        buttons[k.id] = b;
      });

      prevBtn.addEventListener('click', function () {
        if (page <= 0) return;
        page -= 1;
        tap(a);
        render();
      });
      nextBtn.addEventListener('click', function () {
        if (nextBtn.disabled) return;
        page += 1;
        tap(a);
        render();
      });

      sub.addEventListener('keydown', function (e) {
        const k = e.key;
        if (k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'Home' && k !== 'End') return;
        let idx = 0;
        for (let i = 0; i < kinds.length; i++) {
          if (kinds[i].id === kindId) {
            idx = i;
            break;
          }
        }
        let ni = idx;
        if (k === 'ArrowLeft') ni = (idx + kinds.length - 1) % kinds.length;
        else if (k === 'ArrowRight') ni = (idx + 1) % kinds.length;
        else if (k === 'Home') ni = 0;
        else if (k === 'End') ni = kinds.length - 1;
        e.preventDefault();
        e.stopPropagation();
        if (ni !== idx) {
          kindId = kinds[ni].id;
          page = 0;
          tap(a);
          render();
        }
        try { buttons[kindId].focus({ preventScroll: true }); } catch (err) { buttons[kindId].focus(); }
      });

      render();
      return section;
    }

    return { buildJobsPanel, buildPrepPanel, buildRoutePanel };
  };
})();
