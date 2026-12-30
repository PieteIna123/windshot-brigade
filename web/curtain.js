(function () {
  'use strict';

  const W = globalThis.WG ||= {};

  const SLIDE_MS = 1600;
  const LOAD_TIMEOUT_MS = 2000;
  const ROOT_ID = 'wg-curtain';
  const FALLBACK_PALETTE = [
    { bg: '#c8eee4', cloth: '#037e85', hair: '#173a58' },
    { bg: '#ffe5bd', cloth: '#cc4438', hair: '#5a2b23' },
    { bg: '#d7ebfa', cloth: '#2b6f95', hair: '#243a62' },
    { bg: '#f6e0ef', cloth: '#9a4b82', hair: '#3b294d' },
    { bg: '#e8efc9', cloth: '#67833d', hair: '#3f3a22' },
    { bg: '#d9f0d7', cloth: '#2d8a6b', hair: '#204b45' },
    { bg: '#ffe0d2', cloth: '#b94a36', hair: '#4b2430' },
    { bg: '#d8e9ff', cloth: '#3e5f9c', hair: '#1e2e56' },
    { bg: '#f7e4c7', cloth: '#b87728', hair: '#513724' },
    { bg: '#ffd7dc', cloth: '#b63b54', hair: '#5b2232' },
    { bg: '#e4dbf8', cloth: '#6650a4', hair: '#33285a' },
    { bg: '#fff0c2', cloth: '#c59019', hair: '#5c3c1d' }
  ];

  const pending = [];
  let active = null;
  let callingDone = false;
  let sessionSeq = 0;

  /* ------------------------------------------------------------
   * 基础工具
   * ---------------------------------------------------------- */

  function stringValue(value) {
    return value == null ? '' : String(value);
  }

  function clampInt(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.trunc(n)));
  }

  function escapeHtml(value) {
    return stringValue(value).replace(/[&<>"']/g, function (ch) {
      if (ch === '&') return '&amp;';
      if (ch === '<') return '&lt;';
      if (ch === '>') return '&gt;';
      if (ch === '"') return '&quot;';
      return '&#39;';
    });
  }

  function escapeXml(value) {
    return stringValue(value).replace(/[&<>"']/g, function (ch) {
      if (ch === '&') return '&amp;';
      if (ch === '<') return '&lt;';
      if (ch === '>') return '&gt;';
      if (ch === '"') return '&quot;';
      return '&apos;';
    });
  }

  function cleanImageUrl(input) {
    let s = typeof input === 'string' ? input.trim() : '';
    if (!s) return '';
    if (/[\u0000-\u001f\u007f<>"']/.test(s)) return '';
    if (/^data:/i.test(s)) {
      return /^data:image\/(?:png|jpe?g|webp|gif|avif);/i.test(s) ? s : '';
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return '';
    if (s.slice(0, 2) === '//') return '';
    return s;
  }

  function reportError(err) {
    try {
      if (globalThis.console && typeof globalThis.console.error === 'function') {
        globalThis.console.error(err);
      }
    } catch (ignored) { /* 忽略日志异常 */ }
  }

  function stopEvent(ev, prevent) {
    if (!ev) return;
    if (prevent && typeof ev.preventDefault === 'function') {
      try { ev.preventDefault(); } catch (ignored) { /* 忽略 */ }
    }
    if (typeof ev.stopPropagation === 'function') {
      try { ev.stopPropagation(); } catch (ignored) { /* 忽略 */ }
    }
    if (typeof ev.stopImmediatePropagation === 'function') {
      try { ev.stopImmediatePropagation(); } catch (ignored) { /* 忽略 */ }
    }
  }

  /* ------------------------------------------------------------
   * 单位与专属战败图判定
   * ---------------------------------------------------------- */

  function displayName(unit) {
    const raw = unit && typeof unit === 'object' ? unit.name : '';
    const name = stringValue(raw).trim();
    return name || '旅人';
  }

  function firstChar(name) {
    const chars = Array.from(stringValue(name).trim());
    return chars.length ? chars[0] : '旅';
  }

  function shortName(name, count) {
    const chars = Array.from(stringValue(name).trim());
    if (!chars.length) return '旅人';
    return chars.slice(0, count).join('');
  }

  function normalizeUnits(units) {
    let source = [];
    if (Array.isArray(units)) source = units;
    else if (typeof units === 'string' || (units && typeof units === 'object')) source = [units];
    const out = [];
    for (let i = 0; i < source.length; i++) {
      const raw = source[i];
      if (typeof raw === 'string') {
        out.push({ name: raw });
      } else if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        out.push(raw);
      }
    }
    return out;
  }

  function findEditEntry(app, name) {
    const profile = app && typeof app === 'object' ? app.profile : null;
    const edits = profile && Array.isArray(profile.edits) ? profile.edits : null;
    if (!edits || !name) return null;
    for (let i = 0; i < edits.length; i++) {
      const item = edits[i];
      if (item && typeof item === 'object' && stringValue(item.name).trim() === name) return item;
    }
    return null;
  }

  function dedicatedKoUrl(app, name) {
    const entry = findEditEntry(app, name);
    if (entry) {
      const url = cleanImageUrl(entry.ko);
      if (url) return url;
    }
    const profile = app && typeof app === 'object' ? app.profile : null;
    const custom = profile && Array.isArray(profile.custom) ? profile.custom : null;
    if (custom && name) {
      for (let i = 0; i < custom.length; i++) {
        const item = custom[i];
        if (!item || typeof item !== 'object') continue;
        if (stringValue(item.name).trim() !== name) continue;
        const url = cleanImageUrl(item.ko);
        if (url) return url;
      }
    }
    return '';
  }

  /* ------------------------------------------------------------
   * 本组件内的图像回退占位（内联数据图，不依赖任何外部素材）
   * ---------------------------------------------------------- */

  function fallbackPortraitDataUri(name, look) {
    const idx = ((clampInt(look, 0, 11, 0) % 12) + 12) % 12;
    const pal = FALLBACK_PALETTE[idx % FALLBACK_PALETTE.length];
    const initial = escapeXml(firstChar(name));
    const shownName = escapeXml(shortName(name, 8));
    const font = 'Microsoft YaHei UI, PingFang SC, Microsoft YaHei, sans-serif';
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="840" viewBox="0 0 600 840">' +
      '<defs><linearGradient id="ctg" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#061a2d"/><stop offset="0.58" stop-color="#0d2e4b"/><stop offset="1" stop-color="#164468"/>' +
      '</linearGradient></defs>' +
      '<rect width="600" height="840" fill="url(#ctg)"/>' +
      '<path d="M0 0h186L76 840H0Z" fill="#04131f" fill-opacity="0.55"/>' +
      '<path d="M600 0h-128L414 840h186Z" fill="#04131f" fill-opacity="0.45"/>' +
      '<rect x="26" y="26" width="548" height="788" fill="none" stroke="#e2b45a" stroke-width="2"/>' +
      '<circle cx="300" cy="336" r="184" fill="' + pal.bg + '" fill-opacity="0.2" stroke="#e2b45a" stroke-width="3"/>' +
      '<circle cx="300" cy="336" r="164" fill="' + pal.cloth + '" fill-opacity="0.42" stroke="#fff7dd" stroke-opacity="0.26" stroke-width="2" stroke-dasharray="5 11"/>' +
      '<text x="300" y="402" text-anchor="middle" font-family="' + font + '" font-size="176" font-weight="900" fill="#fff7dd">' + initial + '</text>' +
      '<rect x="198" y="582" width="204" height="46" fill="#b3262e" stroke="#f5dca6" stroke-width="2"/>' +
      '<text x="300" y="614" text-anchor="middle" font-family="' + font + '" font-size="24" font-weight="800" letter-spacing="4" fill="#fff7dd">暂别战线</text>' +
      '<text x="300" y="680" text-anchor="middle" font-family="' + font + '" font-size="30" font-weight="900" fill="#f6dca4">' + shownName + '</text>' +
      '<text x="300" y="722" text-anchor="middle" font-family="' + font + '" font-size="17" font-weight="700" letter-spacing="2" fill="#cfe2ec">风铳旅团 · 战败留影</text>' +
      '</svg>';
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  function ownPortraitHtml(unit, name, dedicated) {
    const look = clampInt(unit && unit.look, 0, 11, 0);
    const src = dedicated || '';
    const srcAttr = src ? ' src="' + escapeHtml(src) + '"' : '';
    return '<img class="portrait ct-img"' + srcAttr +
      ' alt="' + escapeHtml(name + ' · 战败留影') + '"' +
      ' draggable="false" data-portrait="1" data-pkind="ko" data-look="' + look +
      '" data-name="' + escapeHtml(name) + '" data-fallbacks="[]">';
  }

  /* ------------------------------------------------------------
   * 焦点与全局事件
   * ---------------------------------------------------------- */

  function focusElement(el) {
    if (!el || typeof el.focus !== 'function') return;
    try {
      el.focus({ preventScroll: true });
    } catch (err) {
      try { el.focus(); } catch (ignored) { /* 忽略 */ }
    }
  }

  function focusDialog(session) {
    if (!session || !session.root) return;
    focusElement(session.root);
  }

  function focusSkip(session) {
    if (!session) return;
    if (session.els && session.els.skip) focusElement(session.els.skip);
    else focusDialog(session);
  }

  function addSessionListener(session, target, type, handler, options) {
    if (!session || !target || typeof target.addEventListener !== 'function') return;
    target.addEventListener(type, handler, options);
    session.listeners.push({ target: target, type: type, handler: handler, options: options });
  }

  function removeSessionListeners(session) {
    const list = session.listeners;
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      const rec = list[i];
      try {
        rec.target.removeEventListener(rec.type, rec.handler, rec.options);
      } catch (ignored) { /* 忽略 */ }
    }
    list.length = 0;
  }

  function readKeyInfo(ev) {
    const key = stringValue(ev && ev.key);
    const code = stringValue(ev && ev.code);
    const which = Number(ev && (ev.which || ev.keyCode) || 0);
    return {
      key: key,
      code: code,
      which: which,
      esc: key === 'Escape' || key === 'Esc' || which === 27,
      tab: key === 'Tab' || code === 'Tab' || which === 9,
      space: key === ' ' || key === 'Spacebar' || key === 'Space' || code === 'Space' || which === 32,
      enter: key === 'Enter' || code === 'Enter' || code === 'NumpadEnter' || which === 13
    };
  }

  function isSkipEventTarget(session, target) {
    const skip = session && session.els ? session.els.skip : null;
    if (!skip || !target) return false;
    if (target === skip) return true;
    if (typeof target.closest === 'function') {
      try { return target.closest('[data-curtain-skip]') === skip; } catch (ignored) { /* 忽略 */ }
    }
    return false;
  }

  function rootIsConnected(session) {
    const root = session && session.root;
    if (!root) return false;
    if (typeof root.isConnected === 'boolean') return root.isConnected;
    return !!(typeof document !== 'undefined' && document.documentElement &&
      typeof document.documentElement.contains === 'function' &&
      document.documentElement.contains(root));
  }

  function sessionAlive(session) {
    if (!session || session.state !== 'active' || session.tearingDown) return false;
    if (session.root && !rootIsConnected(session)) {
      closeSession(session, false);
      return false;
    }
    return true;
  }

  function bindSessionEvents(session) {
    function keyDown(ev) {
      if (!sessionAlive(session)) return;
      const info = readKeyInfo(ev);
      const handled = info.esc || info.tab || info.space || info.enter;

      // 阻断下层按键监听；仅对已接管的按键取消浏览器默认动作，保留刷新等浏览器快捷键。
      if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
      if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
      if (handled && typeof ev.preventDefault === 'function') ev.preventDefault();
      if (ev.repeat === true) return;

      if (info.esc) {
        skipAll(session);
        return;
      }
      if (info.tab) {
        focusSkip(session);
        return;
      }
      if (info.space || info.enter) {
        if (session.state !== 'active' || session.tearingDown) return;
        if (session.review) {
          finishSession(session);
          return;
        }
        const activeIsSkip = !!(session.els && session.els.skip && document.activeElement === session.els.skip);
        if (isSkipEventTarget(session, ev.target) || activeIsSkip) skipAll(session);
        else nextSlide(session);
      }
    }

    function keyUp(ev) {
      if (!sessionAlive(session)) return;
      const info = readKeyInfo(ev);
      const handled = info.esc || info.tab || info.space || info.enter;
      stopEvent(ev, handled);
    }

    function keyPress(ev) {
      if (!sessionAlive(session)) return;
      const info = readKeyInfo(ev);
      stopEvent(ev, info.esc || info.tab || info.space || info.enter);
    }

    function click(ev) {
      if (!sessionAlive(session)) return;
      stopEvent(ev, true);
      if (!sessionAlive(session)) return;
      if (session.review) {
        finishSession(session);
        return;
      }
      if (isSkipEventTarget(session, ev.target)) {
        skipAll(session);
        return;
      }
      focusDialog(session);
      nextSlide(session);
    }

    function pointerBlock(ev) {
      if (!sessionAlive(session)) return;
      // 不取消默认动作，保证点击与聚焦仍由本组件接管。
      stopEvent(ev, false);
    }

    function suppress(ev) {
      if (!sessionAlive(session)) return;
      stopEvent(ev, true);
    }

    function touchMove(ev) {
      if (!sessionAlive(session)) return;
      stopEvent(ev, true);
    }

    function focusIn(ev) {
      if (!sessionAlive(session)) return;
      const root = session.root;
      if (!root) return;
      const target = ev && ev.target;
      if (target === root || (target && typeof root.contains === 'function' && root.contains(target))) return;
      focusDialog(session);
    }

    function pageHide() {
      if (!session || session.state !== 'active') return;
      abortEverythingSilently();
    }

    addSessionListener(session, window, 'keydown', keyDown, true);
    addSessionListener(session, window, 'keyup', keyUp, true);
    addSessionListener(session, window, 'keypress', keyPress, true);
    addSessionListener(session, window, 'click', click, true);
    addSessionListener(session, window, 'dblclick', suppress, true);
    addSessionListener(session, window, 'auxclick', suppress, true);
    addSessionListener(session, window, 'contextmenu', suppress, true);
    addSessionListener(session, window, 'dragstart', suppress, true);
    addSessionListener(session, window, 'mousedown', pointerBlock, true);
    addSessionListener(session, window, 'mouseup', pointerBlock, true);
    addSessionListener(session, window, 'pointerdown', pointerBlock, true);
    addSessionListener(session, window, 'pointerup', pointerBlock, true);
    addSessionListener(session, window, 'pointercancel', pointerBlock, true);
    addSessionListener(session, window, 'touchstart', pointerBlock, { capture: true, passive: true });
    addSessionListener(session, window, 'touchend', pointerBlock, { capture: true, passive: true });
    addSessionListener(session, window, 'touchcancel', pointerBlock, { capture: true, passive: true });
    addSessionListener(session, window, 'touchmove', touchMove, { capture: true, passive: false });
    addSessionListener(session, window, 'wheel', touchMove, { capture: true, passive: false });
    addSessionListener(session, window, 'focusin', focusIn, true);
    addSessionListener(session, window, 'pagehide', pageHide, true);
  }

  /* ------------------------------------------------------------
   * 建立与销毁舞台
   * ---------------------------------------------------------- */

  function buildRoot(session) {
    const review = session.review;
    const uid = 'ct-' + session.id + '-';
    const headingId = uid + 'heading';
    const metaId = uid + 'meta';
    const root = document.createElement('div');
    root.className = 'ct-root' + (review ? ' is-review' : '');
    root.id = ROOT_ID;
    root.setAttribute('data-curtain-root', '1');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', headingId);
    root.setAttribute('aria-describedby', metaId);
    root.setAttribute('tabindex', '-1');
    root.innerHTML =
      '<div class="ct-stage">' +
        '<div class="ct-bg" aria-hidden="true"></div>' +
        '<div class="ct-halo" aria-hidden="true"></div>' +
        '<div class="ct-wing ct-wing-l" aria-hidden="true">' +
          '<svg viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">' +
            '<line x1="99.4" y1="0" x2="63.4" y2="100" vector-effect="non-scaling-stroke"/>' +
            '<line class="ct-wing-line2" x1="95" y1="0" x2="59" y2="100" vector-effect="non-scaling-stroke"/>' +
          '</svg>' +
        '</div>' +
        '<div class="ct-wing ct-wing-r" aria-hidden="true">' +
          '<svg viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">' +
            '<line x1="36.6" y1="0" x2="0.6" y2="100" vector-effect="non-scaling-stroke"/>' +
            '<line class="ct-wing-line2" x1="41" y1="0" x2="5" y2="100" vector-effect="non-scaling-stroke"/>' +
          '</svg>' +
        '</div>' +
        '<div class="ct-gold-top" aria-hidden="true"></div>' +
        '<header class="ct-top">' +
          '<h2 class="ct-kicker" id="' + headingId + '">' +
            '<span class="ct-kicker-mark" aria-hidden="true"></span>' +
            '<span>战败留影档案</span>' +
          '</h2>' +
        '</header>' +
        '<div class="ct-brand" aria-hidden="true">' +
          '<span class="ct-brand-diamond"></span>' +
          '<span class="ct-brand-text">风铳旅团</span>' +
          '<span class="ct-brand-rule"></span>' +
          '<span class="ct-brand-text ct-brand-sub">战败留影</span>' +
        '</div>' +
        '<div class="ct-seal" aria-hidden="true"><span>暂</span><span>别</span><span>战</span><span>线</span></div>' +
        '<div class="ct-art" data-curtain-art></div>' +
        '<div class="ct-caption">' +
          '<p class="ct-title-line">' +
            '<span class="ct-name" data-curtain-name></span>' +
            '<span class="ct-dot"> · </span>' +
            '<span class="ct-sub">暂别战线</span>' +
          '</p>' +
          '<p class="ct-meta-line">' +
            '<span class="ct-meta-main" id="' + metaId + '">战败留影 · 0%</span>' +
            '<span class="ct-badge" data-curtain-badge hidden></span>' +
          '</p>' +
        '</div>' +
        '<div class="ct-actions">' +
          '<span class="ct-count" data-curtain-count hidden></span>' +
          '<button type="button" class="ct-skip" data-curtain-skip aria-label="' +
            (review ? '关闭战败留影回看（Esc）' : '跳过全部战败留影（Esc）') + '">' +
            '<span class="ct-skip-text">' + (review ? '关闭' : '跳过') + '</span>' +
            '<kbd class="ct-skip-key" aria-hidden="true">Esc</kbd>' +
          '</button>' +
        '</div>' +
        '<div class="ct-sr" role="status" aria-live="polite" aria-atomic="true" data-curtain-live></div>' +
      '</div>';

    session.root = root;
    session.els = {
      art: root.querySelector('[data-curtain-art]'),
      name: root.querySelector('[data-curtain-name]'),
      meta: root.querySelector('#' + metaId),
      badge: root.querySelector('[data-curtain-badge]'),
      count: root.querySelector('[data-curtain-count]'),
      skip: root.querySelector('[data-curtain-skip]'),
      live: root.querySelector('[data-curtain-live]'),
      inner: null
    };

    document.body.appendChild(root);

    // 将背景内容移出焦点与无障碍树，关闭时原样恢复。
    session.inerted = [];
    const children = document.body.children;
    for (let i = 0; i < children.length; i++) {
      const el = children[i];
      if (!el || el === root) continue;
      const tag = String(el.tagName || '').toUpperCase();
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK' || tag === 'META' || tag === 'TITLE' || tag === 'BASE' || tag === 'NOSCRIPT' || tag === 'TEMPLATE') continue;
      const had = typeof el.hasAttribute === 'function' && el.hasAttribute('inert');
      session.inerted.push({ el: el, had: had });
      if (!had && typeof el.setAttribute === 'function') el.setAttribute('inert', '');
    }

    // 监听外部卸载：若舞台被其他代码从 body 移走，则静默收尾，避免残留监听与计时器。
    if (typeof MutationObserver === 'function') {
      try {
        session.observer = new MutationObserver(function () {
          if (!session || session.state !== 'active' || session.tearingDown) return;
          if (session.root && !rootIsConnected(session)) closeSession(session, false);
        });
        session.observer.observe(document.body, { childList: true });
      } catch (err) {
        session.observer = null;
      }
    }
  }

  function teardownActive(session) {
    if (!session || session.teardownDone) return;
    session.teardownDone = true;
    session.tearingDown = true;

    if (session.emptyTimer) {
      try { clearTimeout(session.emptyTimer); } catch (ignored) { /* 忽略 */ }
      session.emptyTimer = null;
    }
    if (session.loadTimer) {
      try { clearTimeout(session.loadTimer); } catch (ignored) { /* 忽略 */ }
      session.loadTimer = null;
    }
    if (session.displayTimer) {
      try { clearTimeout(session.displayTimer); } catch (ignored) { /* 忽略 */ }
      session.displayTimer = null;
    }
    session.slideToken++;

    if (typeof session.clearImgListeners === 'function') {
      try { session.clearImgListeners(); } catch (ignored) { /* 忽略 */ }
      session.clearImgListeners = null;
    }
    session.img = null;
    removeSessionListeners(session);
    if (session.observer) {
      try { session.observer.disconnect(); } catch (ignored) { /* 忽略 */ }
      session.observer = null;
    }

    if (Array.isArray(session.inerted)) {
      for (let i = 0; i < session.inerted.length; i++) {
        const rec = session.inerted[i];
        if (!rec || !rec.el) continue;
        if (!rec.had && typeof rec.el.removeAttribute === 'function') {
          rec.el.removeAttribute('inert');
        }
      }
    }
    session.inerted = null;

    const root = session.root;
    session.root = null;
    session.els = null;
    if (root && root.parentNode) {
      try { root.parentNode.removeChild(root); } catch (ignored) { /* 忽略 */ }
    }

    const prev = session.prevFocus;
    session.prevFocus = null;
    if (prev && prev !== document.body && prev.isConnected && typeof prev.focus === 'function') {
      focusElement(prev);
    }
    session.tearingDown = false;
  }

  /* ------------------------------------------------------------
   * 图片回退链与计时
   * ---------------------------------------------------------- */

  function parseFallbackList(img) {
    const raw = img ? img.getAttribute('data-fallbacks') : '';
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (x) { return typeof x === 'string' && x.trim(); });
    } catch (err) {
      return [];
    }
  }

  function resetWideLayout(session) {
    const root = session && session.root;
    if (!root) return;
    if (root.classList) root.classList.remove('is-wide');
    if (root.style) {
      try { root.style.removeProperty('--ct-wide-ratio'); } catch (ignored) { /* 忽略 */ }
    }
  }

  function updateWideLayout(session, img) {
    const root = session && session.root;
    if (!root) return;
    const width = img ? Number(img.naturalWidth) : 0;
    const height = img ? Number(img.naturalHeight) : 0;
    const ratio = Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0
      ? width / height
      : 0;
    if (!img || isFinalFallback(img) || ratio < 1.2) {
      resetWideLayout(session);
      return;
    }
    if (root.classList) root.classList.add('is-wide');
    if (root.style) {
      try { root.style.setProperty('--ct-wide-ratio', String(ratio)); } catch (ignored) { /* 忽略 */ }
    }
  }

  function snapshotImage(session, img) {
    if (!session) return;
    session.seenSrc = img ? (img.getAttribute('src') || '') : '';
    session.seenFallbacks = img ? img.getAttribute('data-fallbacks') : null;
  }

  function advanceFallbackOnce(session, img) {
    if (!img) return false;
    const list = parseFallbackList(img);
    const current = img.getAttribute('src') || '';
    while (list.length) {
      const next = cleanImageUrl(list.shift());
      img.setAttribute('data-fallbacks', JSON.stringify(list));
      if (!next || next === current) continue;
      img.removeAttribute('loading');
      resetWideLayout(session);
      img.src = next;
      snapshotImage(session, img);
      return true;
    }
    img.removeAttribute('data-fallbacks');
    return false;
  }

  function setFinalFallback(session, img) {
    if (!session || !img) return;
    img.dataset.ctFinal = '1';
    img.dataset.fallbackFinal = '1';
    img.removeAttribute('data-fallbacks');
    img.removeAttribute('loading');
    resetWideLayout(session);
    img.src = fallbackPortraitDataUri(session.curName, session.curLook);
    snapshotImage(session, img);
  }

  function isFinalFallback(img) {
    if (!img) return false;
    return img.dataset.ctFinal === '1' || img.dataset.fallbackFinal === '1';
  }

  function showFallbackPanel(session, inner) {
    if (!inner) return;
    resetWideLayout(session);
    inner.classList.add('is-missing');
    inner.classList.remove('is-ready');
  }

  function hideBrokenImage(session, img, inner) {
    if (img) {
      img.classList.add('is-dead');
      img.style.visibility = 'hidden';
    }
    showFallbackPanel(session, inner);
  }

  function startDisplayTimer(session, token) {
    if (!session || session.state !== 'active' || session.slideToken !== token) return;
    if (session.review) return;
    if (session.phase !== 'timing') return;
    if (session.displayTimer) {
      try { clearTimeout(session.displayTimer); } catch (ignored) { /* 忽略 */ }
      session.displayTimer = null;
    }
    session.displayTimer = setTimeout(function () {
      session.displayTimer = null;
      if (!sessionAlive(session) || session.slideToken !== token) return;
      nextSlide(session);
    }, SLIDE_MS);
  }

  function handleImageLoad(session, token, img, inner) {
    if (!session || session.state !== 'active' || session.slideToken !== token) return;
    if (session.img !== img) return;
    updateWideLayout(session, img);
    if (session.phase === 'loading') {
      session.phase = 'timing';
      if (session.loadTimer) {
        try { clearTimeout(session.loadTimer); } catch (ignored) { /* 忽略 */ }
        session.loadTimer = null;
      }
      if (inner) {
        inner.classList.remove('is-missing');
        inner.classList.add('is-ready');
      }
      if (!session.review) startDisplayTimer(session, token);
      return;
    }
    if (session.phase === 'timing' && inner) {
      inner.classList.remove('is-missing');
      inner.classList.add('is-ready');
    }
  }

  function handleLoadTimeout(session, token, img, inner) {
    if (!sessionAlive(session) || session.slideToken !== token) return;
    if (session.img !== img || session.phase !== 'loading') return;
    session.phase = 'timing';
    // 预算耗尽时先尝试下一张回退图；无论其是否就绪，都立即进入展示计时，绝不卡死。
    if (!advanceFallbackOnce(session, img)) {
      if (!isFinalFallback(img)) setFinalFallback(session, img);
    }
    if (!session.review) startDisplayTimer(session, token);
  }

  function handleImageError(session, token, img, inner) {
    if (!session || session.state !== 'active' || session.slideToken !== token) return;
    if (session.img !== img) return;

    // 若宿主或其他监听器已经推进了回退链，这里只同步快照，避免连续跳过两级图片。
    const currentSrc = img.getAttribute('src') || '';
    const currentFallbacks = img.getAttribute('data-fallbacks');
    if (session.seenSrc !== currentSrc || session.seenFallbacks !== currentFallbacks) {
      snapshotImage(session, img);
      return;
    }

    if (session.phase === 'timing') {
      if (isFinalFallback(img)) {
        hideBrokenImage(session, img, inner);
      } else {
        setFinalFallback(session, img);
      }
      return;
    }
    if (session.phase !== 'loading') return;

    if (advanceFallbackOnce(session, img)) return;

    if (isFinalFallback(img)) hideBrokenImage(session, img, inner);
    else setFinalFallback(session, img);
    session.phase = 'timing';
    if (session.loadTimer) {
      try { clearTimeout(session.loadTimer); } catch (ignored) { /* 忽略 */ }
      session.loadTimer = null;
    }
    if (!session.review) startDisplayTimer(session, token);
  }

  function clearNode(node) {
    if (!node) return;
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function makeFallbackPanel(name) {
    const panel = document.createElement('div');
    panel.className = 'ct-art-fallback';
    panel.setAttribute('aria-hidden', 'true');
    const mark = document.createElement('span');
    mark.className = 'ct-fallback-mark';
    mark.textContent = firstChar(name);
    const full = document.createElement('span');
    full.className = 'ct-fallback-name';
    full.textContent = name;
    const cap = document.createElement('span');
    cap.className = 'ct-fallback-cap';
    cap.textContent = '立绘暂缺 · 战败留影';
    panel.appendChild(mark);
    panel.appendChild(full);
    panel.appendChild(cap);
    return panel;
  }

  function renderArt(session, token, unit, name, dedicated) {
    resetWideLayout(session);
    if (typeof session.clearImgListeners === 'function') {
      try { session.clearImgListeners(); } catch (ignored) { /* 忽略 */ }
      session.clearImgListeners = null;
    }
    session.img = null;
    if (session.els) session.els.inner = null;

    const frame = document.createElement('div');
    frame.className = 'ct-frame';
    const inner = document.createElement('div');
    inner.className = 'ct-art-inner';
    const panel = makeFallbackPanel(name);
    const host = document.createElement('div');
    host.className = 'ct-img-host';

    const app = session.app;
    let html = '';
    if (app && typeof app.portrait === 'function') {
      try {
        const out = app.portrait(unit, 'ko', 'ct-img');
        if (typeof out === 'string') html = out.trim();
      } catch (err) {
        html = '';
      }
    }
    if (!html || !/<img[\s>]/i.test(html)) html = ownPortraitHtml(unit, name, dedicated);
    host.innerHTML = html;
    let img = host.querySelector('img');
    if (!img) {
      host.innerHTML = ownPortraitHtml(unit, name, dedicated);
      img = host.querySelector('img');
    }

    inner.appendChild(panel);
    inner.appendChild(host);
    frame.appendChild(inner);
    if (session.els && session.els.art) {
      clearNode(session.els.art);
      session.els.art.appendChild(frame);
    }
    if (session.els) session.els.inner = inner;

    if (!img) {
      showFallbackPanel(session, inner);
      session.phase = 'timing';
      if (!session.review) startDisplayTimer(session, token);
      return;
    }

    const rawLook = img.getAttribute('data-look');
    const look = clampInt(rawLook != null && rawLook !== '' ? rawLook : (unit && unit.look), 0, 11, 0);
    const initialSrc = img.getAttribute('src') || '';
    img.removeAttribute('src');
    if (initialSrc) img.setAttribute('data-ct-src', initialSrc);
    img.removeAttribute('loading');
    img.setAttribute('loading', 'eager');
    img.setAttribute('decoding', 'sync');
    img.setAttribute('draggable', 'false');
    img.setAttribute('alt', name + ' · 战败留影');
    img.classList.add('ct-img');

    session.img = img;
    session.curName = name;
    session.curLook = look;
    session.phase = 'loading';

    const onLoad = function () { handleImageLoad(session, token, img, inner); };
    const onError = function () { handleImageError(session, token, img, inner); };
    img.addEventListener('load', onLoad);
    img.addEventListener('error', onError);
    session.clearImgListeners = function () {
      img.removeEventListener('load', onLoad);
      img.removeEventListener('error', onError);
    };

    session.loadTimer = setTimeout(function () {
      session.loadTimer = null;
      handleLoadTimeout(session, token, img, inner);
    }, LOAD_TIMEOUT_MS);

    if (initialSrc) {
      img.src = initialSrc;
      snapshotImage(session, img);
      if (img.complete && img.naturalWidth > 0) {
        handleImageLoad(session, token, img, inner);
      }
    } else {
      snapshotImage(session, img);
      handleImageError(session, token, img, inner);
    }
  }

  /* ------------------------------------------------------------
   * 队列、翻页与收尾
   * ---------------------------------------------------------- */

  function updateCaption(session, name, dedicated, index) {
    if (!session.els) return;
    const els = session.els;
    if (els.name) els.name.textContent = name;
    if (els.badge) {
      els.badge.hidden = !!dedicated;
      els.badge.textContent = dedicated ? '' : '暂用现有立绘';
    }
    if (els.count) {
      if (!session.review && session.units.length > 1) {
        els.count.textContent = (index + 1) + ' / ' + session.units.length;
        els.count.hidden = false;
      } else {
        els.count.textContent = '';
        els.count.hidden = true;
      }
    }
    if (els.live) {
      els.live.textContent = '第 ' + (index + 1) + ' 张，共 ' + session.units.length + ' 张：' +
        name + ' · 暂别战线' + (dedicated ? '' : '，暂用现有立绘');
    }
  }

  function showSlide(session, index) {
    if (!session || session.state !== 'active' || session.tearingDown) return;
    session.slideIndex = index;
    const token = ++session.slideToken;

    if (session.loadTimer) {
      try { clearTimeout(session.loadTimer); } catch (ignored) { /* 忽略 */ }
      session.loadTimer = null;
    }
    if (session.displayTimer) {
      try { clearTimeout(session.displayTimer); } catch (ignored) { /* 忽略 */ }
      session.displayTimer = null;
    }
    session.phase = 'loading';

    const unit = session.units[index];
    const name = displayName(unit);
    const dedicated = dedicatedKoUrl(session.app, name);
    updateCaption(session, name, dedicated, index);
    renderArt(session, token, unit, name, dedicated);
  }

  function nextSlide(session) {
    if (!session || session.state !== 'active' || session.tearingDown) return;
    if (session.review) {
      finishSession(session);
      return;
    }
    const next = session.slideIndex + 1;
    if (next >= session.units.length) {
      finishSession(session);
      return;
    }
    showSlide(session, next);
  }

  function skipAll(session) {
    if (!session || session.state !== 'active' || session.tearingDown) return;
    finishSession(session);
  }

  function closeSession(session, callDone) {
    if (!session) return;
    if (session.state === 'done' || session.state === 'cancelled') return;

    if (session.state === 'pending') {
      const idx = pending.indexOf(session);
      if (idx >= 0) pending.splice(idx, 1);
      session.state = 'cancelled';
      return;
    }
    if (session.state !== 'active') return;

    session.state = callDone ? 'done' : 'cancelled';
    teardownActive(session);
    if (active === session) active = null;

    if (callDone) {
      callingDone = true;
      try {
        if (typeof session.doneFn === 'function') session.doneFn();
      } catch (err) {
        reportError(err);
      } finally {
        callingDone = false;
      }
    }
    pumpQueue();
  }

  function finishSession(session) {
    if (!session || session.state !== 'active' || session.finishing) return;
    session.finishing = true;
    closeSession(session, true);
  }

  function abortEverythingSilently() {
    const current = active;
    if (current) {
      current.state = 'cancelled';
      teardownActive(current);
      active = null;
    }
    while (pending.length) {
      const item = pending.shift();
      if (item) item.state = 'cancelled';
    }
  }

  function pumpQueue() {
    if (active || callingDone) return;
    let next = null;
    while (pending.length) {
      const item = pending.shift();
      if (item && item.state === 'pending') {
        next = item;
        break;
      }
    }
    if (next) startSession(next);
  }

  function startSession(session) {
    if (!session || session.state !== 'pending') return;
    if (typeof document === 'undefined' || !document.body) {
      session.state = 'done';
      callingDone = true;
      try {
        if (typeof session.doneFn === 'function') session.doneFn();
      } catch (err) {
        reportError(err);
      } finally {
        callingDone = false;
      }
      pumpQueue();
      return;
    }

    session.state = 'active';
    active = session;
    const focusedNow = document.activeElement;
    session.prevFocus = (focusedNow && focusedNow !== document.body) ? focusedNow : null;

    if (!session.units.length) {
      session.emptyTimer = setTimeout(function () {
        session.emptyTimer = null;
        if (session.state === 'active') finishSession(session);
      }, 0);
      return;
    }

    try {
      buildRoot(session);
      bindSessionEvents(session);
      focusDialog(session);
      showSlide(session, 0);
    } catch (err) {
      reportError(err);
      finishSession(session);
    }
  }

  /* ------------------------------------------------------------
   * 公开 API
   * ---------------------------------------------------------- */

  function show(a, units, done, opts) {
    const app = (a && (typeof a === 'object' || typeof a === 'function'))
      ? a
      : (W.App || W.app || null);
    const doneFn = typeof done === 'function' ? done : null;
    const options = opts && typeof opts === 'object' ? opts : {};

    const session = {
      id: ++sessionSeq,
      state: 'pending',
      app: app,
      units: normalizeUnits(units),
      doneFn: doneFn,
      review: !!options.review,
      finishing: false,
      teardownDone: false,
      tearingDown: false,
      listeners: [],
      inerted: null,
      prevFocus: null,
      root: null,
      els: null,
      slideIndex: 0,
      slideToken: 0,
      phase: 'idle',
      img: null,
      curName: '',
      curLook: 0,
      seenSrc: '',
      seenFallbacks: null,
      loadTimer: null,
      displayTimer: null,
      emptyTimer: null,
      clearImgListeners: null,
      observer: null,
      cancel: null
    };

    session.cancel = function () {
      closeSession(session, false);
    };

    // 没有可放映单位且当前空闲时，直接视为放映完成，不创建舞台。
    if (!session.units.length && !active && !pending.length && !callingDone) {
      session.state = 'done';
      callingDone = true;
      try {
        if (doneFn) doneFn();
      } catch (err) {
        reportError(err);
      } finally {
        callingDone = false;
      }
      pumpQueue();
      return function () {};
    }

    if (active || callingDone) {
      pending.push(session);
    } else {
      startSession(session);
    }
    return session.cancel;
  }

  W.Curtain = W.Curtain || {};
  W.Curtain.show = show;
})();
