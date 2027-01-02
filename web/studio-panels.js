(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  W.StudioParts ||= {};

  W.StudioParts.panels = function createPanels({ desk, edits, images, roster, pixels, paint, options }) {
    const { a, hardBusy, reg, state } = desk;
    const { atelier, esc } = edits;
    const { hostOnline } = images;
    const {
      allChars, castChars, charKindLabel, customChars, editHasMode, ensureSelection,
      foeChars, isInTeam, isLockedMode, listByGroup, missingWearModes,
      wearOpenedCount, wearSummary
    } = roster;
    const { mountGalleryPixel, pendingForGallery } = pixels;
    const { paintBlockHtml, paintView } = paint;
    const {
      ALL_MODES, GROUP_TITLE, MANAGE_PAGE_SIZE, MODE_CARD_NOTE, MODE_LABEL,
      MODE_SHORT, clampBrief, errorBoxHtml, hostStatus, icon, lockHint
    } = options;

    function previewNote(p) {
      if (p.mode !== 'pixel' && isLockedMode(p.name, p.mode)) {
        return '该档位尚未解锁：不显示预览图；封存后写入「' + (MODE_LABEL[p.mode] || '战损') + '」档并保存，战斗达到此档时使用，不会提前解锁图鉴。';
      }
      const archive = p.paintMode === 'host'
        ? (p.mode === 'pixel' ? '成片归档到邻舍相册，已自动注入像素 LoRA。' : '成片归档到邻舍相册。')
        : (p.mode === 'pixel' ? '像素成片随游戏存档保存，已自动注入像素 LoRA。' : '成片随游戏存档保存。');
      if (p.mode === 'pixel') return '确认后写入像素覆盖并保存，上战场自动使用；' + archive;
      return '确认后写入' + (MODE_LABEL[p.mode] || '立绘') + '覆盖并保存；' + archive;
    }

    function genNoteHtml(genMode) {
      if (genMode === 'cutin') return '职业弹搭配技能或蓄力达到 70 时登场。可单独绘制或一键补齐，缺图时使用完好立绘。';
      if (genMode === 'pixel') return '确认预览后才会替换像素。';
      return '确认预览后才会替换立绘；未解锁档位只封存、不显示预览图。';
    }

    function restoreTargetText(mode, ch) {
      if (mode === 'cutin') return '当前完好立绘';
      if (mode === 'pixel') return '备用像素外形（六款内置备用外形之一）';
      return ch.kind === 'custom' ? '导入原图或内置回退' : '内置原画';
    }

    function batchProgressHtml() {
      const b = state.batch;
      if (!b || !b.active) return '';
      const label = b.all ? String(b.current || '') : (MODE_LABEL[b.current] || '战损');
      const stopText = b.stopRequested ? '当前张完成后停止' : '停止后续';
      const verb = b.all ? '补齐缺失立绘' : (b.overwrite ? '重绘战损' : '补齐战损');
      return '<div class="st-batch" data-role="batch-progress" role="status">'
        + '<div class="st-batch-head"><span class="st-spin" aria-hidden="true"></span><strong>正在' + verb + ' ' + b.saved + ' / ' + b.total + '</strong></div>'
        + '<p class="st-batch-note">' + esc('正在处理：' + label + '（第 ' + b.index + ' / ' + b.total + ' 张）· 已保存 ' + b.saved + ' 张 · 未解锁档位仅封存、不显示预览图') + '</p>'
        + '<button type="button" class="st-ghost-btn" data-action="batch-stop"' + (b.stopRequested ? ' disabled' : '') + '>' + stopText + '</button>'
        + '</div>';
    }

    function renderHeaderStatus() {
      if (!reg.status) return;
      const online = hostOnline();
      const label = online ? '邻舍在线' : '离线 · 画册可用';
      reg.status.className = 'st-hostchip ' + (online ? 'is-online' : 'is-offline');
      reg.status.title = hostStatus() || label;
      reg.status.innerHTML = '<span class="st-hostdot" aria-hidden="true"></span><span>' + esc(label) + '</span>';
    }

    function galleryModeTab(ch, m) {
      const on = state.mode === m;
      const locked = isLockedMode(ch.name, m);
      let title;
      if (locked) title = lockHint(m) + '；可在右侧先预制封存';
      else if (m === 'pixel') title = '查看像素小人（应用后上战场自动使用）';
      else title = '查看' + (MODE_LABEL[m] || '') + '立绘';
      return '<button type="button" class="st-mode-tab' + (m === 'pixel' ? ' st-mode-tab-pix' : '')
        + (on ? ' is-on' : '') + (locked ? ' is-locked' : '')
        + '" data-action="mode" data-source="left" data-mode="' + m + '" aria-pressed="' + (on ? 'true' : 'false')
        + '" title="' + esc(title) + '">' + (locked ? icon('lock', 16) : '') + '<span>' + esc(MODE_SHORT[m]) + '</span></button>';
    }

    function renderGallery() {
      const ch = ensureSelection();
      if (!ch) {
        reg.gallery.innerHTML = '<div class="st-roster-empty"><strong>画册暂无角色</strong><p>请稍后重新进入旅团画册。</p></div>';
        return;
      }
      const all = allChars();
      let idx = 0;
      for (let i = 0; i < all.length; i += 1) {
        if (all[i].name === ch.name) { idx = i; break; }
      }
      const opened = !isLockedMode(ch.name, state.mode);
      const longName = Array.from(ch.name).length > 8;
      const pageNo = String(idx + 1).padStart(2, '0');
      const totalNo = String(all.length).padStart(2, '0');
      const wearCount = wearOpenedCount(ch.name);
      const wearText = wearSummary(ch.name);
      let modeTabs = '';
      ALL_MODES.forEach(function (m) { modeTabs += galleryModeTab(ch, m); });

      let stageHtml = '';
      if (state.mode === 'pixel') {
        const pixelPending = pendingForGallery(ch);
        stageHtml = '<div class="st-art-frame st-pixel-frame' + (pixelPending ? ' is-pending' : '') + '">'
          + '<canvas class="st-pixel-canvas" data-role="pixel-stage" width="360" height="480" aria-label="' + esc(ch.name) + (pixelPending ? '的待确认像素小人预览' : '的像素小人') + '"></canvas>'
          + (pixelPending ? '<span class="st-pending-badge" data-role="pending-badge" role="status">预览 · 未保存</span>' : '')
          + '</div>';
      } else if (!opened) {
        stageHtml = '<div class="st-lock" role="status">'
          + '<div class="st-lock-seal">' + icon('lock', 48) + '</div>'
          + '<strong>' + esc(MODE_LABEL[state.mode] || '战损') + '立绘未解锁</strong>'
          + '<p>' + esc(lockHint(state.mode)) + '</p>'
          + '<small>战斗中达到该血量档位后解锁；也可以点下方按钮主动解放本档立绘。</small>'
          + '<div class="st-lock-actions"><button type="button" class="btn sea slim st-unlock-btn" data-action="unlock" data-mode="' + state.mode + '"' + (hardBusy() ? ' disabled' : '') + '>' + icon('check', 16) + '<span>主动解放本档立绘</span></button></div>'
          + '</div>';
      } else {
        const pending = pendingForGallery(ch);
        if (pending) {
          stageHtml = '<div class="st-art-frame st-pending-frame">'
            + '<img class="st-big-img st-pending-img" data-role="gallery-pending-img" src="' + esc(pending.url) + '" alt="' + esc(ch.name) + ' · ' + esc(MODE_LABEL[pending.mode] || '待确认预览') + '待确认预览">'
            + '<span class="st-pending-badge" data-role="pending-badge" role="status">预览 · 未保存</span>'
            + '</div>';
        } else {
          stageHtml = '<div class="st-art-frame">' + a.portrait({ name: ch.name, look: ch.look }, state.mode, 'st-big-img') + '</div>';
        }
      }
      if (state.mode === 'ko' && opened) {
        stageHtml += '<div class="st-ko-replay"><button type="button" class="btn slim sea st-replay-ko" data-action="replay-ko">' + icon('flag', 18) + '<span>回看倒地演出</span></button></div>';
      }

      reg.gallery.innerHTML = ''
        + '<div class="st-gal-head">'
        +   '<div class="st-gal-top">'
        +     '<span class="st-kicker">' + esc(charKindLabel(ch)) + ' · 画册 ' + pageNo + '</span>'
        +     '<span class="st-unlock-tag ' + (wearCount > 0 ? 'is-open' : 'is-locked') + '">' + (wearCount > 0 ? icon('check', 15) : icon('lock', 15)) + '<span>' + esc(wearText) + '</span></span>'
        +   '</div>'
        +   '<h2 class="' + (longName ? 'is-long' : '') + '" title="' + esc(ch.name) + '">' + esc(ch.name) + '</h2>'
        + '</div>'
        + '<div class="st-mode-tabs at-tabs" role="group" aria-label="立绘形态">' + modeTabs + '</div>'
        + '<div class="st-stage"><span class="st-stage-no">画册 ' + pageNo + '</span>' + stageHtml + '</div>'
        + '<div class="st-gal-foot">'
        +   '<button type="button" class="st-nav" data-action="prev" aria-label="上一张">' + icon('left', 20) + '<span>上一张</span></button>'
        +   '<span class="st-page" aria-live="polite"><b>' + pageNo + '</b><span>/ ' + totalNo + '</span></span>'
        +   '<button type="button" class="st-nav" data-action="next" aria-label="下一张"><span>下一张</span><span class="st-flip" aria-hidden="true">' + icon('left', 20) + '</span></button>'
        + '</div>';
      mountGalleryPixel(ch);
    }

    function rosterRowHtml(ch, idx) {
      const selected = ch.name === state.sel;
      const wearCount = wearOpenedCount(ch.name);
      const inTeam = isInTeam(ch.name);
      const kindLabel = ch.kind === 'foe' ? (ch.boss ? '自建首领' : '自建敌人') : (ch.group === 'team' ? '内置队员' : (ch.group === 'enemy' ? '内置敌人' : '邻舍导入'));
      const meta = kindLabel + ' · ' + wearSummary(ch.name);
      return '<button type="button" class="st-char' + (selected ? ' is-sel' : '') + (ch.kind === 'foe' ? ' is-foe' : '') + '" data-action="select" data-kind="' + ch.group
        + '" data-idx="' + idx + '" aria-pressed="' + (selected ? 'true' : 'false') + '" title="' + esc(ch.name) + '">'
        + '<span class="st-char-face">' + a.portrait({ name: ch.name, look: ch.look }, 'face', 'st-face') + '</span>'
        + '<span class="st-char-info"><span class="st-char-name">' + esc(ch.name) + '</span>'
        + '<span class="st-char-meta">' + (wearCount > 0 ? '' : '<span class="st-meta-lock">' + icon('lock', 15) + '</span>') + esc(meta) + '</span></span>'
        + '<span class="st-char-side">' + (inTeam ? '<span class="st-mini-badge team">队伍</span>' : '')
        + (selected ? '<span class="st-sel-check">' + icon('check', 19) + '</span>' : '') + '</span>'
        + '</button>';
    }

    function renderRoster(options) {
      options = options || {};
      const oldScroll = reg.roster.querySelector('.st-roster-scroll');
      const prevTop = oldScroll ? oldScroll.scrollTop : 0;
      const list = listByGroup(state.cat);
      const foes = foeChars();
      const candidates = castChars();
      let teamCount = 0;
      let enemyCount = foes.length;
      candidates.forEach(function (c) {
        if (c.group === 'team') teamCount += 1;
        else enemyCount += 1;
      });
      const customCount = customChars().length;

      function catTab(cat, label, count) {
        const on = state.cat === cat;
        return '<button type="button" class="st-cat-tab' + (on ? ' is-on' : '') + '" role="tab" aria-selected="' + (on ? 'true' : 'false')
          + '" data-action="cat" data-cat="' + cat + '"><span>' + label + '</span><i>' + count + '</i></button>';
      }

      let itemsHtml = '';
      if (!list.length) {
        if (state.cat === 'custom') {
          itemsHtml = '<div class="st-roster-empty"><strong>还没有邻舍队员</strong>'
            + '<p>从右侧导入页主动读取邻舍角色名称与图片，再挑选备用像素外形；导入后首次选中会自动读取邻舍原词，AI 可按需整理，外观词也可手动修改。</p>'
            + '<button type="button" class="st-empty-btn" data-action="goto-import">' + icon('plus', 18) + '<span>去右侧导入邻舍角色</span></button></div>';
        } else {
          itemsHtml = '<div class="st-roster-empty"><strong>暂无可展示角色</strong><p>请稍后重新进入画册。</p></div>';
        }
      } else {
        list.forEach(function (ch, i) {
          itemsHtml += rosterRowHtml(ch, i);
        });
      }

      reg.roster.innerHTML = ''
        + '<div class="st-roster-head">'
        +   '<div><span class="st-kicker">角色名册</span><h3>' + esc(GROUP_TITLE[state.cat] || '角色名册') + '</h3></div>'
        +   '<span class="st-roster-side"><button type="button" class="st-batch-all" data-action="batch-all"' + (hardBusy() ? ' disabled' : '') + ' title="为画册里所有角色补齐缺失的立绘档位（' + ALL_MODES.map(mode => MODE_LABEL[mode]).join('/') + '），不覆盖已有立绘；未解锁档位仅封存、不预览，可随时停止" aria-label="一键补齐所有缺失立绘">' + icon('refresh', 15) + '<span>一键补齐缺失立绘</span></button><span class="st-roster-count">共 ' + list.length + ' 位</span></span>'
        + '</div>'
        + '<div class="st-cat-tabs" role="tablist" aria-label="角色分类">'
        +   catTab('team', '队员', teamCount) + catTab('enemy', '敌人', enemyCount) + catTab('custom', '邻舍', customCount)
        + '</div>'
        + (state.cat === 'enemy'
          ? '<div class="st-foe-toolbar">'
            + '<button type="button" class="st-foe-new" data-action="foe-new"' + (hardBusy() ? ' disabled' : '') + '>' + icon('plus', 17) + '<span>新建敌人</span></button>'
            + '<span class="st-foe-toolbar-note">自建敌人只换立绘、爆衣与战败 CG</span>'
            + '</div>'
          : '')
        + '<div class="st-roster-scroll scroll" role="tabpanel">' + itemsHtml + '</div>'
        + '<div class="st-roster-foot">' + icon('book', 15) + '<span>滚动浏览头像 · 四档战损随血量逐档解锁</span></div>';

      const newScroll = reg.roster.querySelector('.st-roster-scroll');
      if (!newScroll) return;
      newScroll.scrollTop = options.resetScroll ? 0 : prevTop;
      if (options.scrollSel) {
        const row = newScroll.querySelector('.st-char.is-sel');
        if (row) {
          const top = row.offsetTop;
          const bottom = top + row.offsetHeight;
          if (top < newScroll.scrollTop) newScroll.scrollTop = top;
          else if (bottom > newScroll.scrollTop + newScroll.clientHeight) newScroll.scrollTop = bottom - newScroll.clientHeight;
        }
      }
    }

    function foePanelHtml(ch, busy) {
      if (!ch || ch.kind !== 'foe') return '';
      const brief = clampBrief(ch.brief || '');
      return '<div class="st-foe-panel">'
        + '<div class="st-foe-panel-head">'
        +   '<span class="st-foe-tag">' + icon('skull', 15) + '<span>自建敌人</span></span>'
        +   (ch.boss ? '<span class="st-foe-tag is-boss">' + icon('flag', 15) + '<span>首领</span></span>' : '')
        +   '<span class="st-foe-panel-note">只换立绘 / 爆衣 / 战败 CG，机制不变</span>'
        + '</div>'
        + '<p class="st-foe-brief' + (brief ? '' : ' is-empty') + '">' + (brief ? esc(brief) : '还没写设定。点「编辑设定」写下外观与气质，或让 AI 帮你扩写。') + '</p>'
        + '<div class="st-foe-panel-actions">'
        +   '<button type="button" class="st-foe-btn" data-action="foe-edit"' + (busy ? ' disabled' : '') + '>' + icon('gear', 15) + '<span>编辑设定</span></button>'
        +   '<button type="button" class="st-foe-btn' + (ch.boss ? ' is-on' : '') + '" data-action="foe-toggle-boss"' + (busy ? ' disabled' : '') + ' title="首领战时优先登场（沿用内置首领机制与数值规则）">' + (ch.boss ? icon('check', 15) + '<span>已设为首领</span>' : icon('flag', 15) + '<span>设为首领</span>') + '</button>'
        +   '<button type="button" class="st-foe-btn is-danger" data-action="foe-remove"' + (busy ? ' disabled' : '') + '>' + icon('close', 15) + '<span>删除敌人</span></button>'
        + '</div>'
        + '</div>';
    }

    function redrawHtml() {
      const ch = ensureSelection();
      if (!ch) return '';
      const genMode = ALL_MODES.indexOf(state.genMode) >= 0 ? state.genMode : 'normal';
      state.genMode = genMode;
      const modeTitle = MODE_LABEL[genMode];
      const lockedMode = isLockedMode(ch.name, genMode);
      const busy = hardBusy();
      const flowBusy = busy || !!state.preview;
      const hasEdit = editHasMode(ch.name, genMode);
      const paint = paintView();
      const missing = missingWearModes(ch);
      const targetFace = genMode === 'pixel'
        ? '<span class="st-target-face st-target-face-pix"><canvas class="st-pixel-canvas st-pixel-thumb" data-role="pixel-thumb" width="72" height="72" aria-label="' + esc(ch.name) + '当前像素小人"></canvas></span>'
        : '<span class="st-target-face">' + a.portrait({ name: ch.name, look: ch.look }, 'face', 'st-face') + '</span>';

      const errorHtml = state.error ? errorBoxHtml(state.errorTitle || '操作未完成', state.error) : '';

      let previewHtml = '';
      if (state.preview) {
        const p = state.preview;
        const pixelMode = p.mode === 'pixel';
        const sealed = !pixelMode && isLockedMode(p.name, p.mode);
        const canApply = !busy && (!pixelMode || !!p.pixelReady);
        let picHtml;
        if (pixelMode) {
          picHtml = '<div class="st-preview-pic st-preview-pic-pix"><canvas class="st-pixel-canvas" data-role="preview-canvas" width="180" height="240" aria-label="像素小人透明抠图预览"></canvas></div>';
        } else if (sealed) {
          picHtml = '<div class="st-preview-pic st-preview-sealed" role="img" aria-label="封存预览，不显示图片"><div class="st-sealed-seal">' + icon('lock', 48) + '<span>已封存 · 不显示预览图</span></div></div>';
        } else {
          picHtml = '<div class="st-preview-pic"><img data-role="preview-img" alt="重绘预览图"></div>';
        }
        const pixelStatus = pixelMode
          ? '<p class="st-pix-status' + (p.error ? ' is-error' : '') + '" data-role="preview-status">' + (p.pixelReady ? '透明抠图完成，可确认使用。' : (p.error ? '透明抠图未完成，暂不可使用。' : '正在校验并透明抠图…')) + '</p>'
          : '';
        const applyLabel = state.saving ? '保存中…' : (sealed ? '封存' : (pixelMode && !p.pixelReady ? (p.error ? '暂不可用' : '透明抠图中…') : '确认使用'));
        const showReadyCue = pixelMode && p.pixelReady && !p.mountFailed && !p.error && canApply && p.readyCueDone;
        const compareReopenReady = pixelMode && !!p.pixelReady && !p.mountFailed;
        previewHtml = '<div class="st-preview' + (sealed ? ' is-sealed' : '') + '" data-role="preview">'
          + picHtml
          + '<div class="st-preview-info">'
          +   '<span class="st-kicker">' + (sealed ? '未解锁 · 封存预览' : '待确认预览') + '</span>'
          +   '<strong title="' + esc(p.name) + '">' + esc(p.name) + ' · ' + esc(MODE_LABEL[p.mode] || '完好') + '</strong>'
          +   '<p>' + esc(previewNote(p)) + '</p>'
          +   pixelStatus
          +   '<p class="st-preview-error" data-role="preview-error" role="alert"' + (p.error ? '' : ' hidden') + '>' + esc(p.error || '') + '</p>'
          +   '<div class="st-preview-actions">'
          +     '<button type="button" class="btn sea slim' + (showReadyCue ? ' is-pixel-ready' : '') + '" data-action="apply-preview"' + (canApply ? '' : ' disabled') + '>' + applyLabel + '</button>'
          +     '<button type="button" class="st-ghost-btn" data-action="discard-preview"' + (busy ? ' disabled' : '') + '>' + (sealed ? '放弃' : '放弃预览') + '</button>'
          +     (pixelMode
                ? '<button type="button" class="st-ghost-btn st-compare-btn" data-role="pixel-compare-reopen" data-action="pixel-compare"'
                  + (compareReopenReady ? '' : ' hidden')
                  + (busy || !compareReopenReady ? ' disabled' : '')
                  + ' title="重新打开大幅左右对比窗口；关闭窗口不会丢失预览">重新查看对比</button>'
                : '')
          +   '</div>'
          + '</div>'
          + '</div>';
      }

      let modeCards = '';
      ALL_MODES.forEach(function (m) {
        const on = genMode === m;
        const locked = isLockedMode(ch.name, m);
        const note = locked ? '未解锁 · 可封存' : MODE_CARD_NOTE[m];
        const title = locked ? lockHint(m) + '；仍可先生成并封存' : ('生成' + MODE_LABEL[m] + '图');
        modeCards += '<button type="button" class="st-pick' + (on ? ' is-on' : '') + (locked ? ' is-locked' : '')
          + '" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" data-action="mode" data-source="right" data-mode="' + m + '"'
          + (busy ? ' disabled' : '') + ' title="' + esc(title) + '"><b>' + esc(MODE_SHORT[m]) + '</b><small>' + esc(note) + '</small></button>';
      });

      const atelierHtml = atelier && typeof atelier.html === 'function' ? String(atelier.html(ch, genMode) || '') : '';
      const missingLabels = missing.map(function (m) { return MODE_LABEL[m] || m; }).join('、');
      const batchHint = missing.length
        ? '「补齐战损」还缺 ' + missing.length + ' 档（' + missingLabels + '），将逐张生成并保存，可随时停止。'
        : '四张战损图已齐全；改完提示词后点「重绘全部战损」可覆盖旧图。';

      return '<div class="st-redraw' + (ch.kind === 'foe' ? ' st-foe' : '') + '">'
        + '<div class="st-target">'
        +   targetFace
        +   '<div class="st-target-info">'
        +     '<span class="st-kicker">' + esc(charKindLabel(ch)) + ' · ' + esc(wearSummary(ch.name)) + '</span>'
        +     '<strong title="' + esc(ch.name) + '">' + esc(ch.name) + '</strong>'
        +   '</div>'
        +   '<div class="st-target-side">'
        +     (ch.kind === 'cast'
              ? '<button type="button" class="st-restore-btn" data-action="cast-rename"' + (flowBusy ? ' disabled' : '') + ' title="给内置角色改名：不删除内置角色；画册、角色偏好与存档里的队伍会同步改名">' + icon('gear', 15) + '<span>改名</span></button>'
              : '')
        +     (hasEdit
              ? '<span class="st-applied-tag">' + (lockedMode ? esc(modeTitle) + '已封存' : esc(modeTitle) + '已重绘') + '</span>'
                + '<button type="button" class="st-restore-btn" data-action="restore" data-mode="' + genMode + '"' + (busy ? ' disabled' : '') + ' title="恢复该档位的默认/备用外观（不影响其他档位）">' + icon('refresh', 15) + '<span>' + (genMode === 'pixel' ? '恢复备用' : '恢复默认') + '</span></button>'
              : '')
        +   '</div>'
        + '</div>'
        + foePanelHtml(ch, busy)
        + paintBlockHtml(genMode)
        + '<div class="st-step">'
        +   '<div class="st-step-head"><span class="st-step-no">1</span><span>选择重绘形态</span><span class="st-step-aside">' + (lockedMode ? '未解锁 · 可封存' : '每次生成一张') + '</span></div>'
        +   '<div class="st-mode-cards st-mode-cards-6 at-cards" role="radiogroup" aria-label="重绘形态">' + modeCards + '</div>'
        +   (lockedMode ? '<p class="st-inline-warn">' + icon('lock', 16) + '<span>' + esc(lockHint(genMode)) + '；可先生成并封存用于战斗，不显示预览图，也不会提前解锁图鉴。</span></p>' : '')
        + '</div>'
        + '<div class="st-step">'
        +   '<div class="st-step-head"><span class="st-step-no">2</span><span>外观与绘图设置</span><span class="st-step-aside">' + (lockedMode ? '封存不预览' : '确认后生效') + '</span></div>'
        +   atelierHtml
        + '</div>'
        + '<p class="st-batch-hint">' + esc(batchHint) + '</p>'
        + batchProgressHtml()
        + errorHtml
        + previewHtml
        + '</div>';
    }

    function genRowHtml(ch, genMode) {
      const mode = ALL_MODES.indexOf(genMode) >= 0 ? genMode : 'normal';
      const modeTitle = MODE_LABEL[mode];
      const flowBusy = hardBusy() || !!state.preview;
      let atelierReady = false;
      try {
        atelierReady = !!(atelier && typeof atelier.ready === 'function' && atelier.ready(ch));
      } catch (e2) { atelierReady = false; }
      const genButton = state.generating
        ? '<span class="st-spin" aria-hidden="true"></span><span>' + (state.batch ? '补齐中…' : '绘制中…') + '</span>'
        : icon('fire', 20) + '<span>' + (mode === 'pixel' ? '生成像素小人（1张）' : '生成' + esc(modeTitle) + '重绘（1张）') + '</span>';
      const genDisabled = flowBusy || !atelierReady;
      const batchDisabled = flowBusy || !atelierReady;
      return '<button type="button" class="btn hot st-gen-btn" data-action="generate"' + (genDisabled ? ' disabled' : '') + ' aria-busy="' + (state.generating ? 'true' : 'false') + '">' + genButton + '</button>'
        + '<button type="button" class="btn sea st-batch-btn" data-action="batch-wear"' + (batchDisabled ? ' disabled' : '') + ' title="只补 75%、50%、25%、0% 四档中缺失的图，不覆盖已有档位；未解锁档位仅封存、不预览" aria-label="补齐战损">' + icon('refresh', 18) + '<span>补齐战损</span></button>'
        + '<button type="button" class="btn sea st-batch-btn st-reroll-btn" data-action="reroll-wear"' + (batchDisabled ? ' disabled' : '') + ' title="用当前外观词与各档提示词重新生成 75%、50%、25%、0% 四张战损图，覆盖旧图；未解锁档位仅封存、不预览" aria-label="重绘全部战损">' + icon('refresh', 18) + '<span>重绘全部战损</span></button>'
        + '<p class="st-gen-note">' + esc(genNoteHtml(mode)) + '</p>';
    }

    function importPageHtml() {
      const chars = customChars();
      const pages = Math.max(1, Math.ceil(chars.length / MANAGE_PAGE_SIZE));
      if (state.customPage > pages) state.customPage = pages;
      if (state.customPage < 1) state.customPage = 1;
      const start = (state.customPage - 1) * MANAGE_PAGE_SIZE;
      const pageItems = chars.slice(start, start + MANAGE_PAGE_SIZE);
      const busy = hardBusy();
      let listHtml = '';

      if (!pageItems.length) {
        listHtml = '<div class="st-manage-empty"><span>还没有导入角色。点击上方按钮读取名称和图片，再选择备用像素外形导入。</span></div>';
      } else {
        pageItems.forEach(function (ch, j) {
          const inTeam = isInTeam(ch.name);
          listHtml += '<div class="st-manage-row">'
            + '<span class="st-manage-face">' + a.portrait({ name: ch.name, look: ch.look }, 'face', 'st-face') + '</span>'
            + '<div class="st-manage-info"><strong title="' + esc(ch.name) + '">' + esc(ch.name) + '</strong><small>' + (inTeam ? '当前队伍中 · 不可移除' : '邻舍导入 · 可移除') + '</small></div>'
            + '<button type="button" class="st-remove-btn" data-action="remove-custom" data-idx="' + (start + j) + '"' + (inTeam || busy ? ' disabled' : '')
            + ' title="' + (inTeam ? '当前队伍中的角色不可移除' : '从画册移除此导入角色') + '">' + icon('close', 16) + '<span>移除</span></button>'
            + '</div>';
        });
      }

      let pagerHtml = '';
      if (pages > 1) {
        pagerHtml = '<div class="st-pager">'
          + '<button type="button" class="st-pager-btn" data-action="custom-page" data-dir="-1"' + (state.customPage <= 1 || busy ? ' disabled' : '') + '>' + icon('left', 16) + '<span>上一页</span></button>'
          + '<span class="st-pager-label">第 ' + state.customPage + ' / ' + pages + ' 页</span>'
          + '<button type="button" class="st-pager-btn" data-action="custom-page" data-dir="1"' + (state.customPage >= pages || busy ? ' disabled' : '') + '><span>下一页</span><span class="st-flip" aria-hidden="true">' + icon('left', 16) + '</span></button>'
          + '</div>';
      }

      const cta = state.loadingPeople
        ? '<span class="st-spin" aria-hidden="true"></span><span>正在读取邻舍角色…</span>'
        : icon('plus', 22) + '<span>从邻舍导入角色</span>';

      return '<div class="st-import-page">'
        + '<div class="st-import-head"><span class="st-kicker">邻舍角色</span><h3>导入成年原创角色</h3></div>'
        + '<div class="st-import-remind">' + icon('book', 20) + '<p><strong>读取范围提醒：</strong>点击后读取角色列表，导入所选角色的名称、图片地址和备用外形。首次选中时画室会读取人设外观与本机 LoRA 绑定，默认不调用 AI。仅限成年原创角色，名称不超过 12 字。</p></div>'
        + '<button type="button" class="btn hot st-import-cta" data-action="import-people"' + (busy || state.loadingPeople ? ' disabled' : '') + ' aria-busy="' + (state.loadingPeople ? 'true' : 'false') + '">' + cta + '</button>'
        + '<p class="st-import-cta-note">仅在你点击后读取；自动排除重名、过长名与已入队名。</p>'
        + (state.importError ? errorBoxHtml('读取或保存失败', state.importError) : '')
        + '<div class="st-divider"><span>已导入角色 ' + chars.length + ' 人</span></div>'
        + '<div class="st-manage-list">' + listHtml + '</div>'
        + pagerHtml
        + '</div>';
    }

    return {
      renderGallery, renderHeaderStatus, restoreTargetText, importPageHtml,
      redrawHtml, genRowHtml, renderRoster
    };
  };
})();
