(function () {
  'use strict';

  const W = globalThis.WG ||= {};
  const JOB_ORDER = ['gun', 'guard', 'medic'];
  const JOB_COLOR = { gun: '#cf4d2f', guard: '#1c6f89', medic: '#23855f' };
  const SEAT_NAMES = ['一号舱门', '二号舱门', '三号舱门'];
  const SEED_MAX = 4294967295;
  const FALLBACK_CAST = [['岚铃', 0], ['焰梨', 1], ['雪苓', 2]];
  const MAX_NAME_LEN = 12;
  const LOOK_COUNT = 6;
  const PIXEL_ART = [
    '................',
    '.....HHHHHH.....',
    '....HHHHHHHH....',
    '....HHHHHHHH....',
    '....HSSSSSSH....',
    '....HSESSESH....',
    '....HSSSSSSH....',
    '.....SSSSSS.....',
    '....CCCCCCCC....',
    '...CCGGGGGGCC...',
    '...CCCCCCCCCC...',
    '...CCCCCCCCCC...',
    '...CCCCCCCCCC...',
    '...CCCCCCCCCC...',
    '....BB....BB....',
    '....BB....BB....'
  ];
  const PIXEL_PALETTES = [
    ['#cc4438', '#153c59', '#ffbf39'],
    ['#037e85', '#fff7dd', '#cc4438'],
    ['#7a4b12', '#6fead4', '#153c59'],
    ['#5b3c8a', '#fff7dd', '#ffbf39'],
    ['#b3432f', '#f5e6bd', '#037e85'],
    ['#1c5f8a', '#ffd36b', '#cc4438']
  ];

  function esc(value) {
    const text = value == null ? '' : String(value);
    try {
      if (W.UI && typeof W.UI.esc === 'function') return W.UI.esc(text);
    } catch (err) { /* fall through to local escaping */ }
    return text.replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function sfx(a, key) {
    if (a && typeof a.audio === 'function') a.audio(key);
  }

  function saveNow(a) {
    if (a && typeof a.save === 'function') a.save();
  }

  function toast(a, text) {
    if (a && typeof a.toast === 'function') a.toast(text);
  }

  function go(a, screen) {
    saveNow(a);
    if (a && typeof a.go === 'function') a.go(screen);
  }

  function formatScore(value) {
    return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function uiIcon(key, size) {
    const s = Math.max(12, Math.min(64, Math.round(Number(size) || 24)));
    try {
      if (W.UI && typeof W.UI.icon === 'function') {
        const out = W.UI.icon(key, s);
        if (typeof out === 'string' && out) return out;
      }
    } catch (err) { /* fall back to a neutral mark */ }
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8"/><path d="M8 12h8"/></svg>';
  }

  function chevSvg(dir) {
    const d = dir < 0 ? 'M15 5 L8 12 L15 19' : 'M9 5 L16 12 L9 19';
    return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="' + d + '" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function plusSvg() {
    return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M12 4v16M4 12h16" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>';
  }

  function wingArrowSvg(cls) {
    return '<svg class="' + (cls || '') + '" viewBox="0 0 46 38" aria-hidden="true" focusable="false">' +
      '<path d="M3 18 L27 4 L22 15 L42 12 L26 20 L33 33 L14 24 L5 29 L11 20 Z" fill="#fff7dd" stroke="#142e45" stroke-width="3.4" stroke-linejoin="round"/>' +
      '<path d="M13 18 H29" fill="none" stroke="#cc4438" stroke-width="3.2" stroke-linecap="round"/>' +
      '</svg>';
  }

  function wingMiniSvg() {
    return '<svg viewBox="0 0 34 24" width="26" height="19" aria-hidden="true" focusable="false">' +
      '<path d="M3 14 C10 5 21 3 31 4 C24 8 21 11 19 14 C24 13 28 14 31 16 C22 19 12 19 5 17 Z" fill="#ffbf39" stroke="#0b243d" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M11 12 C15 10 19 9 24 8" fill="none" stroke="#cc4438" stroke-width="2.2" stroke-linecap="round"/>' +
      '</svg>';
  }

  function seedIconSvg() {
    return '<svg viewBox="0 0 26 26" width="22" height="22" aria-hidden="true" focusable="false">' +
      '<circle cx="13" cy="13" r="10" fill="#fff7dd" stroke="currentColor" stroke-width="2.6"/>' +
      '<path d="M13 3v3M13 20v3M3 13h3M20 13h3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
      '<circle cx="13" cy="13" r="3.4" fill="#cc4438" stroke="currentColor" stroke-width="2"/>' +
      '</svg>';
  }

  function nameKey(value) {
    return String(value == null ? '' : value).trim().toLowerCase();
  }

  function clampLook(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    return Math.min(LOOK_COUNT - 1, Math.max(0, Math.trunc(n)));
  }

  function safeLocalPath(value) {
    if (typeof value !== 'string') return '';
    const s = value.trim();
    if (!s || s.length > 2048) return '';
    if (s.charAt(0) !== '/' || s.charAt(1) === '/') return '';
    const q = s.indexOf('?');
    const path = q === -1 ? s : s.slice(0, q);
    const query = q === -1 ? '' : s.slice(q + 1);
    if (q !== -1 && (!query || query.indexOf('?') !== -1 || query.length > 512)) return '';
    for (let i = 0; i < path.length; i++) {
      const ch = path.charAt(i);
      const code = ch.charCodeAt(0);
      if (code <= 0x20 || code === 0x7f) return '';
      if (ch === '<' || ch === '>' || ch === '"' || ch === "'" || ch === '`' ||
        ch === '\\' || ch === '#' || ch === ';' || ch === ':') return '';
    }
    let decoded;
    try {
      decoded = decodeURIComponent(path);
    } catch (err) {
      return '';
    }
    if (decoded.charAt(0) !== '/' || decoded.charAt(1) === '/' || decoded.length < 2) return '';
    for (let i = 0; i < decoded.length; i++) {
      const ch = decoded.charAt(i);
      const code = ch.charCodeAt(0);
      if (code <= 0x20 || code === 0x7f) return '';
      if (ch === '<' || ch === '>' || ch === '"' || ch === "'" || ch === '`' ||
        ch === '\\' || ch === '#' || ch === ';' || ch === ':' || ch === '?') return '';
    }
    const segments = decoded.split('/');
    for (let i = 1; i < segments.length; i++) {
      const seg = segments[i];
      if (!seg || seg === '.' || seg === '..') return '';
    }
    if (q !== -1) {
      if (!/^[A-Za-z0-9._~%&=\-+\/]+$/.test(query)) return '';
      let decodedQuery;
      try {
        decodedQuery = decodeURIComponent(query);
      } catch (err) {
        return '';
      }
      if (/[\s\u0000-\u001f\u007f\\#<>"'`]/.test(decodedQuery)) return '';
    }
    return s;
  }

  function shortError(err, fallback) {
    let msg = '';
    if (err && typeof err.message === 'string') msg = err.message;
    else if (typeof err === 'string') msg = err;
    msg = msg.replace(/\s+/g, ' ').trim();
    if (Array.from(msg).length > 140) msg = Array.from(msg).slice(0, 140).join('') + '…';
    return msg || fallback || '';
  }

  function cloneJson(value) {
    try {
      return JSON.parse(JSON.stringify(value));
    } catch (err) {
      return Array.isArray(value) ? value.slice() : [];
    }
  }

  function drawPixelLook(canvas, look) {
    if (!canvas || typeof canvas.getContext !== 'function') return;
    let ctx = null;
    try { ctx = canvas.getContext('2d'); } catch (err) { return; }
    if (!ctx) return;
    const pal = PIXEL_PALETTES[clampLook(look)] || PIXEL_PALETTES[0];
    const colors = { H: pal[0], C: pal[1], G: pal[2], S: '#ffe0bd', E: '#142e45', B: '#142e45' };
    const size = Math.min(Number(canvas.width) || 64, Number(canvas.height) || 64);
    const rows = PIXEL_ART.length;
    const cols = PIXEL_ART[0].length;
    const cell = Math.max(1, Math.floor(size / Math.max(rows, cols)));
    const offX = Math.floor((size - cell * cols) / 2);
    const offY = Math.floor((size - cell * rows) / 2);
    try {
      ctx.clearRect(0, 0, size, size);
      ctx.imageSmoothingEnabled = false;
      for (let y = 0; y < rows; y++) {
        const row = PIXEL_ART[y];
        for (let x = 0; x < cols; x++) {
          const color = colors[row.charAt(x)];
          if (!color) continue;
          ctx.fillStyle = color;
          ctx.fillRect(offX + x * cell, offY + y * cell, cell, cell);
        }
      }
    } catch (err) { /* decorative fallback only */ }
  }

  function builtinKeysOf(D) {
    const keys = Object.create(null);
    const cast = D && Array.isArray(D.cast) ? D.cast.slice(0, 12) : [];
    cast.forEach(function (c) {
      const key = nameKey(c && c.name);
      if (key) keys[key] = true;
    });
    for (let i = 0; i < 12; i += 1) {
      const slot = cast[i];
      if (slot && nameKey(slot.name)) continue;
      const fb = FALLBACK_CAST.find(function (item) { return item[1] === i; });
      const key = fb ? nameKey(fb[0]) : '';
      if (key) keys[key] = true;
    }
    return keys;
  }

  function pickerCandidates(list, profile, D) {
    const builtin = builtinKeysOf(D);
    const existingMap = Object.create(null);
    const existing = [];
    const custom = profile && Array.isArray(profile.custom) ? profile.custom : [];
    custom.forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      if (item.foe === true) return;
      const name = typeof item.name === 'string' ? item.name.trim() : '';
      if (!name || Array.from(name).length > MAX_NAME_LEN) return;
      const key = nameKey(name);
      if (!key || builtin[key] || existingMap[key]) return;
      let look = Number(item.look);
      if (!Number.isFinite(look)) look = 0;
      look = Math.trunc(look);
      if (look < 0) look = 0;
      const entry = {
        key: key,
        name: name,
        normal: safeLocalPath(item.normal),
        look: look,
        existing: true,
        raw: item
      };
      existingMap[key] = entry;
      existing.push(entry);
    });

    const counts = { total: 0, empty: 0, long: 0, builtin: 0, dup: 0, invalid: 0, valid: 0 };
    const added = [];
    const seen = Object.create(null);
    const items = Array.isArray(list) ? list : [];
    counts.total = items.length;
    items.forEach(function (item) {
      if (!item || typeof item !== 'object') {
        counts.invalid += 1;
        return;
      }
      const name = typeof item.name === 'string' ? item.name.trim() : '';
      if (!name) {
        counts.empty += 1;
        return;
      }
      if (Array.from(name).length > MAX_NAME_LEN) {
        counts.long += 1;
        return;
      }
      const key = nameKey(name);
      if (!key) {
        counts.empty += 1;
        return;
      }
      if (seen[key]) {
        counts.dup += 1;
        return;
      }
      seen[key] = true;
      if (builtin[key]) {
        counts.builtin += 1;
        return;
      }
      if (existingMap[key]) return;
      const entry = {
        key: key,
        name: name,
        normal: safeLocalPath(item.normal),
        look: -1,
        existing: false,
        raw: item
      };
      existingMap[key] = entry;
      added.push(entry);
    });
    counts.valid = added.length;
    return { candidates: existing.concat(added), counts: counts };
  }

  function planSeats(oldSeats, picked, startSel) {
    const start = Math.max(0, Math.min(2, Number(startSel) || 0));
    const order = [start, (start + 1) % 3, (start + 2) % 3];
    const out = [null, null, null];
    const used = Object.create(null);
    const old = [0, 1, 2].map(function (i) {
      const m = oldSeats && oldSeats[i] ? oldSeats[i] : null;
      return m && m.name != null ? { name: String(m.name), look: m.look } : null;
    });
    const list = Array.isArray(picked) ? picked.slice(0, 3) : [];
    list.forEach(function (m, j) {
      if (!m || m.name == null) return;
      const name = String(m.name);
      const key = nameKey(name);
      if (!key || used[key]) return;
      used[key] = true;
      out[order[j]] = { name: name, look: m.look };
    });
    for (let j = 0; j < 3; j++) {
      const pos = order[j];
      if (out[pos]) continue;
      const m = old[pos];
      if (!m) continue;
      const key = nameKey(m.name);
      if (!key || used[key]) continue;
      used[key] = true;
      out[pos] = { name: m.name, look: m.look };
    }
    for (let j = 0; j < 3; j++) {
      const pos = order[j];
      if (out[pos]) continue;
      for (let x = 0; x < 3; x++) {
        const m = old[order[x]];
        if (!m) continue;
        const key = nameKey(m.name);
        if (!key || used[key]) continue;
        used[key] = true;
        out[pos] = { name: m.name, look: m.look };
        break;
      }
    }
    return out;
  }

  function neighborReminderHtml() {
    return '<div class="sl-nb-remind" role="note">' +
      '<span class="sl-nb-remind-ico" aria-hidden="true">' + uiIcon('book', 18) + '</span>' +
      '<p><strong>提醒：</strong>请只选择成年原创角色。游戏只保存所选角色的名字、图片地址和像素外形。</p>' +
      '</div>';
  }

  function neighborMessageHtml(kind, title, text) {
    return '<div class="sl-nb-msg' + (kind === 'error' ? ' is-error' : ' is-offline') + '" role="alert">' +
      '<span class="sl-nb-msg-ico" aria-hidden="true">' + uiIcon(kind === 'error' ? 'close' : 'book', 20) + '</span>' +
      '<div class="sl-nb-msg-copy"><strong>' + esc(title) + '</strong><p>' + esc(text) + '</p></div>' +
      '</div>';
  }

  function neighborNoticeInnerHtml(kind, title, text) {
    return neighborReminderHtml() + neighborMessageHtml(kind, title, text) +
      '<div class="sl-nb-foot"><span class="sl-nb-count"></span><div class="sl-nb-acts">' +
      '<button type="button" class="sl-nb-btn" data-nb="close">关闭</button>' +
      '</div></div>';
  }

  function cloudSvg(cls) {
    return '<svg class="' + cls + '" viewBox="0 0 360 130" aria-hidden="true" focusable="false">' +
      '<path d="M24 102 C4 102 -4 84 12 70 C8 48 30 32 54 40 C62 14 102 6 126 26 C148 0 196 4 212 34 C242 22 278 40 280 66 C312 64 336 82 330 102 Z" fill="#fffdf2"/>' +
      '<path d="M28 112 C108 104 200 118 342 106" fill="none" stroke="#d3eef5" stroke-width="4" stroke-linecap="round" opacity=".85"/>' +
      '<path d="M62 86 C104 78 170 80 238 86" fill="none" stroke="#e2f4f8" stroke-width="3.5" stroke-linecap="round" opacity=".9"/>' +
      '</svg>';
  }

  /* ------------------------------------------------------------------ */
  /* 主页                                                                */
  /* ------------------------------------------------------------------ */

  function emblemSvg(side) {
    const flip = side === 'r' ? ' transform="translate(96 0) scale(-1 1)"' : '';
    return '<svg class="hm-emblem hm-emblem-' + side + '" viewBox="0 0 96 88" width="84" height="77" aria-hidden="true" focusable="false">' +
      '<g' + flip + ' stroke="#0d2a44" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">' +
      '<path d="M56 40 C40 18 22 12 6 15 C18 24 25 32 28 39 C20 37 12 39 6 44 C18 49 24 52 27 57 C20 60 14 65 11 72 C28 70 44 62 58 52 Z" fill="#fff7dd"/>' +
      '<path d="M26 29 C36 36 44 42 52 46" fill="none" stroke="#cc4438" stroke-width="4"/>' +
      '<path d="M24 45 C32 48 40 51 48 53" fill="none" stroke="#037e85" stroke-width="3.6"/>' +
      '<path d="M26 60 C34 58 42 56 48 53" fill="none" stroke="#cc4438" stroke-width="3.4"/>' +
      '<circle cx="66" cy="45" r="22" fill="#ffbf39" stroke-width="5"/>' +
      '<circle cx="66" cy="45" r="15" fill="#fff7dd" stroke-width="4"/>' +
      '<path d="M66 33 L70 41 L78 45 L70 49 L66 57 L62 49 L54 45 L62 41 Z" fill="#cc4438" stroke-width="3.5"/>' +
      '<circle cx="66" cy="45" r="3.6" fill="#0d2a44" stroke="none"/>' +
      '</g>' +
      '</svg>';
  }

  function homeVaneSvg() {
    return '<svg viewBox="0 0 112 112" width="92" height="92" aria-hidden="true" focusable="false">' +
      '<circle cx="56" cy="56" r="45" fill="rgba(255,247,221,.9)" stroke="#0d2a44" stroke-width="5"/>' +
      '<circle cx="56" cy="56" r="35" fill="#fff7dd" stroke="#037e85" stroke-width="3.5"/>' +
      '<g fill="none" stroke="#153c59" stroke-width="3" stroke-linecap="round">' +
      '<path d="M56 14v8M56 90v8M14 56h8M90 56h8"/>' +
      '<path d="M26 26l6 6M86 26l-6 6M26 86l6-6M86 86l-6-6" stroke="#ffbf39" stroke-width="4"/>' +
      '</g>' +
      '<g class="hm-vane-rot">' +
      '<path d="M56 13 L67 48 L56 43 L45 48 Z" fill="#cc4438" stroke="#0d2a44" stroke-width="4.2" stroke-linejoin="round"/>' +
      '<path d="M56 63 L66 94 L56 87 L46 94 Z" fill="#037e85" stroke="#0d2a44" stroke-width="4.2" stroke-linejoin="round"/>' +
      '<path d="M51 87 L56 99 L61 87" fill="#ffbf39" stroke="#0d2a44" stroke-width="3.2" stroke-linejoin="round"/>' +
      '<circle cx="56" cy="55" r="8" fill="#ffbf39" stroke="#0d2a44" stroke-width="4"/>' +
      '<circle cx="56" cy="55" r="2.6" fill="#0d2a44"/>' +
      '</g>' +
      '</svg>';
  }

  function homeTitleWindSvg() {
    return '<svg class="hm-wind-bg" viewBox="0 0 840 300" fill="none" aria-hidden="true" focusable="false">' +
      '<defs>' +
      '<linearGradient id="hm-wind-grad" x1="0" y1="0" x2="840" y2="0" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0" stop-color="#fff7dd" stop-opacity="0"/>' +
      '<stop offset=".22" stop-color="#fff7dd" stop-opacity=".95"/>' +
      '<stop offset=".68" stop-color="#c9fff2" stop-opacity=".9"/>' +
      '<stop offset="1" stop-color="#6fead4" stop-opacity="0"/>' +
      '</linearGradient>' +
      '</defs>' +
      '<g stroke-linecap="round">' +
      '<path d="M6 64 C96 20 224 12 338 32 C420 46 512 44 600 20 C648 8 706 10 770 34" stroke="rgba(8,34,58,.4)" stroke-width="10"/>' +
      '<path d="M6 64 C96 20 224 12 338 32 C420 46 512 44 600 20 C648 8 706 10 770 34" stroke="url(#hm-wind-grad)" stroke-width="5"/>' +
      '<path d="M508 86 C580 62 664 62 736 84 C764 92 794 88 826 70" stroke="rgba(8,34,58,.36)" stroke-width="9"/>' +
      '<path d="M508 86 C580 62 664 62 736 84 C764 92 794 88 826 70" stroke="url(#hm-wind-grad)" stroke-width="4.5"/>' +
      '<path class="hm-wind-dash" d="M44 218 C96 200 150 202 204 222" stroke="#fff7dd" stroke-width="4.5"/>' +
      '<path class="hm-wind-curl" d="M622 224 C676 202 736 202 792 220 C812 226 824 216 818 204 C812 194 796 196 796 208" stroke="#fff7dd" stroke-width="4"/>' +
      '</g>' +
      '<g class="hm-ribbon">' +
      '<path d="M4 146 C92 110 178 106 272 132 C372 160 462 164 558 136 C650 110 730 108 816 126 L784 143 L822 162 C724 148 642 150 560 174 C464 202 372 198 272 168 C182 140 96 144 16 168 Z" fill="#cc4438" stroke="#0d2a44" stroke-width="6" stroke-linejoin="round"/>' +
      '<path d="M28 150 C104 126 184 122 264 142 C366 168 454 172 548 148 C640 124 724 118 802 132" fill="none" stroke="#ff9580" stroke-width="4.5" stroke-linecap="round" opacity=".85"/>' +
      '<path d="M60 168 C140 150 208 154 286 174" fill="none" stroke="#8f2c26" stroke-width="4" stroke-linecap="round" opacity=".6"/>' +
      '</g>' +
      '</svg>';
  }

  function homeFgCloudSvg() {
    return '<svg class="hm-fg-cloud" aria-hidden="true" focusable="false" width="750" height="196" viewBox="0 0 750 196" fill="none">' +
      '<defs><linearGradient id="fog" x2="0" y2="1"><stop stop-color="#fffae6"/><stop offset=".57" stop-color="#efe1cd"/><stop offset="1" stop-color="#96b4c5"/></linearGradient></defs>' +
      '<path fill="url(#fog)" stroke="#493d43" stroke-width="3" d="M-15 218 Q4 175 70 177 Q82 147 130 152 C142 120 184 112 211 130 Q222 108 254 114 C285 56 370 72 391 108 Q429 88 459 118 Q482 96 514 101 Q521 62 586 70 Q597 34 644 39 Q676 -9 708 22 Q738 5 771 10 L775 215 Z"/>' +
      '<path fill="#d5b6a3" d="M101 176 Q134 145 157 164 Q184 136 239 156 Q214 120 274 118 Q318 70 368 95 Q321 81 297 127 L314 121 Q300 141 310 159 Q356 131 385 150 Q359 141 343 165 L166 204 Z M472 143 Q494 112 536 115 Q540 75 595 79 Q595 60 632 49 Q614 64 615 81 Q637 76 654 92 Q586 85 580 129 Q565 115 549 135 Q499 127 472 143 M646 58 Q690 8 708 35 L734 21 Q699 49 699 62 Q678 37 646 58"/>' +
      '<path fill="#7f9db7" d="M-5 211 Q71 155 122 188 Q168 132 238 180 Q258 157 309 173 Q383 138 448 179 Q501 140 532 168 Q576 111 627 131 Q661 82 692 111 Q718 69 772 82 L776 218Z"/>' +
      '<path fill="#486782" d="M202 212 Q257 172 295 194 Q324 172 404 198 Q463 166 529 187 Q566 159 626 164 Q704 113 781 134 L768 206Z"/>' +
      '<g stroke-linecap="round" stroke="#fff6df"><path d="M70 155 Q322 211 630 92 M453 144 Q589 127 723 61" stroke-width="3"/><path d="M302 174 Q580 167 758 58 L709 76" stroke-width="5"/><path d="M142 127 l8 -5 M656 46 l25 -11" stroke-width="4"/></g>' +
      '</svg>';
  }

  function mountHome(root, a) {
    root.classList.add('screen', 'hm-screen');

    const profile = (a && a.profile) || {};
    const bestNum = Number(profile.best);
    const best = Number.isFinite(bestNum) && bestNum > 0 ? Math.floor(bestNum) : 0;
    const hasRun = !!(a && a.r && a.r.step !== 'end');
    const primaryLabel = hasRun ? '继续航程' : '启程';

    const moteData = [
      [9, 31, 6, 11, 0], [17, 47, 4, 13, 0.8], [26, 22, 5, 12, 1.6], [35, 39, 4, 14, 0.4],
      [43, 19, 5, 12, 2.0], [51, 53, 6, 15, 1.1], [59, 29, 4, 13, 2.5], [66, 45, 5, 16, 1.7],
      [73, 67, 4, 12, 0.2], [14, 64, 5, 15, 2.2], [31, 72, 4, 12, 1.4], [49, 68, 5, 16, 2.8]
    ];
    const motesHtml = moteData.map(function (m) {
      return '<i class="hm-mote" style="--mx:' + m[0] + '%;--my:' + m[1] + '%;--ms:' + m[2] + 'px;--md:' + m[3] + 's;--mde:' + m[4] + 's"></i>';
    }).join('');

    root.innerHTML =
      '<img class="hm-bg" src="art/home.webp" alt="" draggable="false">' +
      '<div class="hm-tint" aria-hidden="true"></div>' +
      '<div class="hm-ambient" aria-hidden="true">' +
        cloudSvg('hm-cloud hm-cloud-1') +
        cloudSvg('hm-cloud hm-cloud-2') +
        cloudSvg('hm-cloud hm-cloud-3') +
        cloudSvg('hm-cloud hm-cloud-4') +
        '<div class="hm-mist hm-mist-1"></div>' +
        '<div class="hm-mist hm-mist-2"></div>' +
        motesHtml +
      '</div>' +
      '<div class="hm-hero-wrap">' +
        '<div class="hm-hero-halo" aria-hidden="true"></div>' +
        '<img class="hm-hero" src="art/hero.webp" alt="岚铃" draggable="false">' +
      '</div>' +
      homeFgCloudSvg() +
      '<div class="hm-vane" aria-hidden="true">' + homeVaneSvg() + '</div>' +
      '<div class="hm-title-wrap">' +
        homeTitleWindSvg() +
        '<div class="hm-title-row">' +
          emblemSvg('l') +
          '<h1 class="hm-title" aria-label="风铳旅团">' +
            '<span class="hm-ch" data-ch="风" aria-hidden="true"><span class="hm-ch-face">风</span></span>' +
            '<span class="hm-ch" data-ch="铳" aria-hidden="true"><span class="hm-ch-face">铳</span></span>' +
            '<span class="hm-ch" data-ch="旅" aria-hidden="true"><span class="hm-ch-face">旅</span></span>' +
            '<span class="hm-ch" data-ch="团" aria-hidden="true"><span class="hm-ch-face">团</span></span>' +
          '</h1>' +
          emblemSvg('r') +
        '</div>' +
        '<div class="hm-sub-row">' +
          '<div class="hm-sub"><span class="hm-sub-mark" aria-hidden="true"></span><span>浮空群岛 · 炮术远征</span><span class="hm-sub-mark" aria-hidden="true"></span></div>' +
        '</div>' +
      '</div>' +
      '<div class="hm-cta">' +
        '<div class="hm-cta-main">' +
          '<div class="hm-go-shell">' +
            '<button type="button" class="hm-go" data-hm="primary" aria-label="' + primaryLabel + '">' +
              '<span class="hm-go-face">' + wingArrowSvg('hm-go-ico') + '<span class="hm-go-txt">' + primaryLabel + '</span></span>' +
            '</button>' +
          '</div>' +
          (hasRun ? '<button type="button" class="hm-new-btn" data-hm="new"><span class="hm-new-in">' + plusSvg() + '<span>新航程</span></span></button>' : '') +
        '</div>' +
        '<div class="hm-cta-sub">' +
          '<div class="hm-sec-wrap">' +
            '<button type="button" class="hm-sec" data-hm="studio" title="导入邻舍角色，在旅团画册用 AI 填词，生成立绘与像素小人" aria-label="旅团画册：为已导入角色AI填词，本地生成立绘和像素小人"><span class="hm-sec-in">' + uiIcon('card', 22) + '<span>旅团画册</span></span></button>' +
            '<span class="hm-sec-cap">AI 填词 · 立绘与像素小人</span>' +
          '</div>' +
          '<div class="hm-sec-wrap">' +
            '<button type="button" class="hm-sec" data-hm="codex" title="图鉴：查看我方角色的全部立绘与战败，以及敌方角色与立绘" aria-label="旅团图鉴：查看我方立绘与战败、敌方角色与立绘"><span class="hm-sec-in">' + uiIcon('star', 22) + '<span>旅团图鉴</span></span></button>' +
            '<span class="hm-sec-cap">立绘 · 战败 · 敌人</span>' +
          '</div>' +
          '<div class="hm-sec-wrap">' +
            '<button type="button" class="hm-sec" data-hm="help"><span class="hm-sec-in">' + uiIcon('book', 22) + '<span>炮术手册</span></span></button>' +
            '<span class="hm-sec-cap">规则 · 操作 · 炮术</span>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="hm-meta">' +
        '<span class="hm-meta-in"><span class="hm-meta-beta">V1.2.2内测</span><span class="hm-meta-sep" aria-hidden="true"></span><span class="hm-meta-best">最好成绩 <b>' + esc(formatScore(best)) + '</b></span></span>' +
        '<button type="button" class="hm-update-btn" data-hm="check-update" aria-label="检查更新">检查更新</button>' +
      '</div>' +
      '<div class="hm-update-bar" data-role="update-bar" role="status" aria-live="polite" hidden></div>';

    let alive = true;
    let raf = 0;
    let nx = 0;
    let ny = 0;
    const offs = [];

    function on(el, type, fn, opts) {
      if (!el) return;
      el.addEventListener(type, fn, opts);
      offs.push(function () { el.removeEventListener(type, fn, opts); });
    }

    function applyParallax() {
      raf = 0;
      if (!alive) return;
      root.style.setProperty('--hm-px', nx.toFixed(3));
      root.style.setProperty('--hm-py', ny.toFixed(3));
    }

    function handleMove(e) {
      const rect = root.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
      ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
      if (!raf) raf = requestAnimationFrame(applyParallax);
    }

    function handleLeave() {
      nx = 0;
      ny = 0;
      if (!raf) raf = requestAnimationFrame(applyParallax);
    }

    let updateBusy = false;

    function setUpdateBar(kind, text) {
      const bar = root.querySelector('[data-role="update-bar"]');
      if (!bar) return;
      bar.className = 'hm-update-bar' + (kind ? ' is-' + kind : '');
      bar.textContent = text || '';
      bar.hidden = !text;
    }

    function describeUpdateError(err) {
      const raw = err && err.message ? String(err.message) : String(err || '');
      const text = raw.trim();
      return text ? text.slice(0, 120) : '请检查网络或邻舍代理设置后重试';
    }

    async function runUpdateCheck(manual) {
      if (updateBusy) return;
      const host = W.Host;
      if (!host || typeof host.checkUpdate !== 'function') {
        if (manual) setUpdateBar('warn', '当前环境不支持检查更新；请把邻舍更新到 5.1.0 或更高版本。');
        return;
      }
      updateBusy = true;
      const btn = root.querySelector('[data-hm="check-update"]');
      if (btn) { btn.disabled = true; btn.textContent = '检查中…'; }
      if (manual) setUpdateBar('', '正在向 GitHub 检查新版本…');
      try {
        const result = await host.checkUpdate();
        if (!alive) return;
        const latest = result && result.latest ? String(result.latest) : '';
        const current = result && result.current ? String(result.current) : '';
        if (result && result.ok === true && result.hasUpdate === true) {
          setUpdateBar('new', '发现新版本 ' + latest + '（当前 ' + current + '）：到邻舍「我的游戏 → 风铳旅团 → 更多 → 从仓库更新」更新；若没有这一项，说明本机是早期 zip 安装，在邻舍导入 GitHub 仓库 PieteIna123/windshot-brigade 重新安装即可。更新只替换游戏文件，存档、角色档案与随档图片都会保留。');
        } else if (result && result.ok === true) {
          setUpdateBar('', '当前已是最新版本 ' + (latest || current || '') + '。');
        } else if (manual) {
          setUpdateBar('warn', '检查更新失败：' + (result && result.error ? String(result.error) : '请稍后重试') + '。');
        }
      } catch (err) {
        if (!alive) return;
        if (manual) setUpdateBar('warn', '检查更新失败：' + describeUpdateError(err) + '。');
      } finally {
        updateBusy = false;
        if (alive) {
          const again = root.querySelector('[data-hm="check-update"]');
          if (again) { again.disabled = false; again.textContent = '检查更新'; }
        }
      }
    }

    function handleClick(e) {
      const t = e.target;
      const btn = t && typeof t.closest === 'function' ? t.closest('[data-hm]') : null;
      if (!btn || !root.contains(btn) || btn.disabled) return;
      const action = btn.getAttribute('data-hm');
      if (action === 'primary') {
        sfx(a, 'tap');
        if (hasRun) go(a, 'run');
        else go(a, 'select');
      } else if (action === 'new') {
        sfx(a, 'tap');
        go(a, 'select');
      } else if (action === 'studio') {
        sfx(a, 'tap');
        go(a, 'studio');
      } else if (action === 'codex') {
        sfx(a, 'tap');
        go(a, 'codex');
      } else if (action === 'help') {
        sfx(a, 'tap');
        if (a && typeof a.help === 'function') a.help('battle');
      } else if (action === 'check-update') {
        sfx(a, 'tap');
        runUpdateCheck(true);
      }
    }

    function handleError(e) {
      const t = e.target;
      if (!t || !t.classList) return;
      if (t.classList.contains('hm-bg')) t.classList.add('is-missing');
      if (t.classList.contains('hm-hero')) {
        const wrap = root.querySelector('.hm-hero-wrap');
        if (wrap) wrap.classList.add('is-missing');
      }
    }

    on(root, 'click', handleClick);
    on(root, 'error', handleError, true);
    on(root, 'pointermove', handleMove);
    on(root, 'pointerleave', handleLeave);
    runUpdateCheck(false);

    return function cleanup() {
      if (!alive) return;
      alive = false;
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      offs.forEach(function (off) {
        try { off(); } catch (err) { /* ignore */ }
      });
      root.classList.remove('hm-screen');
      root.style.removeProperty('--hm-px');
      root.style.removeProperty('--hm-py');
    };
  }

  /* ------------------------------------------------------------------ */
  /* 选角                                                                */
  /* ------------------------------------------------------------------ */

  function buildCandidates(D, profile) {
    const out = [];
    const seen = new Set();
    const builtin = builtinKeysOf(D);

    function add(source, custom) {
      if (!source) return;
      const rawName = source.name == null ? '' : String(source.name);
      const name = rawName.trim();
      if (name === '' || seen.has(name)) return;
      if (custom) {
        if (Array.from(name).length > MAX_NAME_LEN) return;
        const key = nameKey(name);
        if (!key || builtin[key]) return;
      }
      seen.add(name);
      let look = Number(source.look);
      if (!Number.isFinite(look)) look = 0;
      look = Math.trunc(look);
      if (look < 0) look = 0;
      out.push({ name: name, look: look, custom: !!custom, raw: source });
    }

    const custom = profile && Array.isArray(profile.custom) ? profile.custom : [];
    custom.forEach(function (c) {
      if (c && c.foe === true) return;
      add(c, true);
    });
    const cast = D && Array.isArray(D.cast) ? D.cast.slice(0, 6) : [];
    cast.forEach(function (c) { add(c, false); });
    return out;
  }

  function jobKeysOf(D) {
    const jobs = D && D.jobs ? D.jobs : {};
    const found = JOB_ORDER.filter(function (k) { return !!jobs[k]; });
    return found.length ? found : JOB_ORDER.slice();
  }

  function jobInfoOf(D, key) {
    const jobs = D && D.jobs ? D.jobs : {};
    const info = jobs[key];
    if (info) return info;
    const names = { gun: '输出', guard: '护卫', medic: '辅助' };
    return { name: names[key] || key, ammo: '', desc: '', color: '' };
  }

  function jobNameOf(D, key) {
    return String(jobInfoOf(D, key).name || key);
  }

  function jobColorOf(key) {
    return JOB_COLOR[key] || '#037e85';
  }

  function jobShortOf(key) {
    if (key === 'gun') return '分裂弹';
    if (key === 'guard') return '护卫弹';
    if (key === 'medic') return '治疗弹';
    return '职业弹';
  }

  function jobDiagramSvg(job) {
    const frame = '<rect x="2" y="2" width="110" height="78" rx="10" fill="#fff9e6" stroke="#153c59" stroke-width="3"/>' +
      '<path d="M12 66 H102" fill="none" stroke="#e7d6ad" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="2 7"/>';
    if (job === 'gun') {
      return '<svg class="sl-diagram-svg" viewBox="0 0 114 82" aria-hidden="true" focusable="false">' + frame +
        '<path d="M10 62 L30 56 L34 66 L14 72 Z" fill="#153c59"/>' +
        '<path d="M24 58 Q34 34 52 40" fill="none" stroke="#153c59" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="5 5"/>' +
        '<path d="M52 40 Q74 22 98 20" fill="none" stroke="#cf4d2f" stroke-width="3.4" stroke-linecap="round"/>' +
        '<path d="M52 40 Q78 36 103 40" fill="none" stroke="#cf4d2f" stroke-width="3.4" stroke-linecap="round"/>' +
        '<path d="M52 40 Q74 56 98 62" fill="none" stroke="#cf4d2f" stroke-width="3.4" stroke-linecap="round"/>' +
        '<circle cx="52" cy="40" r="9" fill="#ffbf39" stroke="#153c59" stroke-width="3"/>' +
        '<circle cx="99" cy="20" r="6" fill="#cf4d2f" stroke="#153c59" stroke-width="2.6"/>' +
        '<circle cx="104" cy="40" r="5.5" fill="#cf4d2f" stroke="#153c59" stroke-width="2.6"/>' +
        '<circle cx="99" cy="62" r="6" fill="#cf4d2f" stroke="#153c59" stroke-width="2.6"/>' +
        '<text x="82" y="15" text-anchor="middle" font-size="13" font-weight="900" fill="#153c59" font-family="Microsoft YaHei UI, sans-serif">×3</text>' +
        '</svg>';
    }
    if (job === 'guard') {
      return '<svg class="sl-diagram-svg" viewBox="0 0 114 82" aria-hidden="true" focusable="false">' + frame +
        '<path d="M104 22 Q96 26 91 31" fill="none" stroke="#cf4d2f" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M106 46 L93 46" fill="none" stroke="#cf4d2f" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M104 66 Q96 62 91 57" fill="none" stroke="#cf4d2f" stroke-width="3.2" stroke-linecap="round"/>' +
        '<circle cx="104" cy="22" r="5" fill="#cf4d2f" stroke="#153c59" stroke-width="2.4"/>' +
        '<circle cx="105" cy="46" r="4.5" fill="#cf4d2f" stroke="#153c59" stroke-width="2.4"/>' +
        '<circle cx="104" cy="66" r="5" fill="#cf4d2f" stroke="#153c59" stroke-width="2.4"/>' +
        '<path d="M86 31 L92 27 M88 46 L95 46 M86 57 L92 61" fill="none" stroke="#ffbf39" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M56 11 L84 16 L88 38 C86 54 74 64 58 70 C42 64 30 54 28 38 L32 16 Z" fill="#1c6f89" stroke="#153c59" stroke-width="3.6" stroke-linejoin="round"/>' +
        '<path d="M56 18 L78 22 L81 38 C79 50 70 58 58 63 C46 58 37 50 35 38 L38 22 Z" fill="none" stroke="#ffbf39" stroke-width="3"/>' +
        '<path d="M44 40 L56 28 L68 40" fill="none" stroke="#fff9e6" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M44 51 L56 39 L68 51" fill="none" stroke="#fff9e6" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>' +
        '</svg>';
    }
    return '<svg class="sl-diagram-svg" viewBox="0 0 114 82" aria-hidden="true" focusable="false">' + frame +
      '<path d="M14 64 L30 58 L34 68 L18 74 Z" fill="#153c59"/>' +
      '<path d="M28 60 Q34 52 42 50" fill="none" stroke="#037e85" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="4 5"/>' +
      '<circle cx="58" cy="44" r="27" fill="none" stroke="#6fead4" stroke-width="4" stroke-dasharray="6 5"/>' +
      '<circle cx="58" cy="44" r="18" fill="#23855f" stroke="#153c59" stroke-width="3.4"/>' +
      '<rect x="53" y="34" width="10" height="20" rx="3" fill="#fff9e6"/>' +
      '<rect x="48" y="39" width="20" height="10" rx="3" fill="#fff9e6"/>' +
      '<circle cx="92" cy="24" r="8" fill="#ffbf39" stroke="#153c59" stroke-width="2.6"/>' +
      '<path d="M92 20v8M88 24h8" fill="none" stroke="#153c59" stroke-width="2.6" stroke-linecap="round"/>' +
      '<circle cx="96" cy="56" r="5.5" fill="#6fead4" stroke="#153c59" stroke-width="2.4"/>' +
      '<path d="M34 22v8M30 26h8" fill="none" stroke="#23855f" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="42" cy="36" r="3" fill="#ffbf39"/>' +
      '</svg>';
  }

  function makeSeed() {
    try {
      if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
        const buf = new Uint32Array(1);
        globalThis.crypto.getRandomValues(buf);
        return (buf[0] % SEED_MAX) + 1;
      }
    } catch (err) { /* use Math.random below */ }
    return Math.floor(Math.random() * SEED_MAX) + 1;
  }

  function mountSelect(root, a) {
    root.classList.add('screen', 'sl-screen');

    const D = W.D || {};
    const profile = (a && a.profile) || {};
    const pool = [];

    function refreshPool() {
      const next = buildCandidates(D, (a && a.profile) || profile);
      FALLBACK_CAST.forEach(function (item) {
        if (next.length < 3 && !next.some(function (c) { return c.name === item[0]; })) {
          const raw = { name: item[0], look: item[1] };
          next.push({ name: item[0], look: item[1], custom: false, raw: raw });
        }
      });
      pool.length = 0;
      next.forEach(function (c) { pool.push(c); });
    }
    refreshPool();

    const jk = jobKeysOf(D);
    const j2 = jk[1] || jk[0];
    const j3 = jk[2] || j2;
    const defaultJobs = [jk[0], j2, j3];
    const state = {
      sel: 0,
      seats: [
        { name: pool[0].name, look: pool[0].look },
        { name: pool[1].name, look: pool[1].look },
        { name: pool[2].name, look: pool[2].look }
      ],
      jobs: defaultJobs,
      gift: defaultJobs[0],
      seed: makeSeed(),
      starting: false
    };

    let alive = true;
    let suppressClickUntil = 0;
    let drag = null;
    let nbToken = 0;
    let nbLoading = false;
    let nbSaving = false;
    let nbBody = null;
    const offs = [];

    root.innerHTML =
      '<div class="sl-bg" aria-hidden="true">' +
        '<img class="sl-sky" src="art/sky0.webp" alt="" draggable="false">' +
        '<div class="sl-sunwash"></div>' +
        cloudSvg('sl-cloud sl-cloud-1') +
        cloudSvg('sl-cloud sl-cloud-2') +
        '<div class="sl-deck"></div>' +
        '<div class="sl-vig"></div>' +
      '</div>' +
      '<header class="sl-head">' +
        '<div class="sl-head-title">' +
          '<div class="sl-kicker"><span class="sl-kicker-wing" aria-hidden="true">' + wingMiniSvg() + '</span><span>浮空港 · 登舱区</span></div>' +
          '<h2 class="sl-title">登舱队列</h2>' +
        '</div>' +
        '<p class="sl-sub">先选席位，再点头像替换或互换</p>' +
      '</header>' +
      '<section class="sl-doors" id="sl-doors" aria-label="三座登舱门"></section>' +
      '<section class="sl-roster" aria-label="队员名册">' +
        '<div class="sl-roster-label">' +
          '<span class="sl-roster-ico" aria-hidden="true">' + wingMiniSvg() + '</span>' +
          '<span class="sl-roster-lt"><b>队员名册</b><small id="sl-roster-count"></small></span>' +
        '</div>' +
        '<button type="button" class="sl-roll sl-roll-l" data-roll="-1" aria-label="向左滚动头像">' + chevSvg(-1) + '</button>' +
        '<div class="sl-avatars-view">' +
          '<div class="sl-avatars" id="sl-avatars" tabindex="0" aria-label="可横向滚动的队员头像"></div>' +
        '</div>' +
        '<button type="button" class="sl-roll sl-roll-r" data-roll="1" aria-label="向右滚动头像">' + chevSvg(1) + '</button>' +
        '<div class="sl-roster-tools">' +
          '<button type="button" class="sl-mini sl-mini-import" data-tool="import" title="在编队中直接选择邻舍角色并登舱">' + uiIcon('shop', 16) + '<span>选择邻舍角色</span></button>' +
          '<button type="button" class="sl-mini" data-tool="draw" title="去旅团画册本地绘制新立绘">' + uiIcon('plus', 16) + '<span>本地绘制</span></button>' +
        '</div>' +
      '</section>' +
      '<section class="sl-config" id="sl-config" aria-label="当前席位职业配置"></section>' +
      '<footer class="sl-bottom">' +
        '<button type="button" class="sl-back" data-action="back" aria-label="返回主页">' + chevSvg(-1) + '<span>返回主页</span></button>' +
        '<div class="sl-mid">' +
          '<div class="sl-gift" id="sl-gift" role="group" aria-label="开局赠技职业选择"></div>' +
          '<button type="button" class="sl-seed" data-action="seed" title="自设 1–4294967295 的航程种子" aria-label="自设航程种子">' +
            seedIconSvg() +
            '<span class="sl-seed-txt"><small>航程种子</small><b id="sl-seed-val">' + state.seed + '</b></span>' +
            '<span class="sl-seed-edit" aria-hidden="true">自设</span>' +
          '</button>' +
        '</div>' +
        '<button type="button" class="sl-depart" data-action="start" aria-label="出发，开启新航程">' +
          '<span class="sl-depart-face">' + wingArrowSvg('sl-depart-ico') +
            '<span class="sl-depart-txt"><small>整备完毕</small><b>出发</b></span>' +
          '</span>' +
        '</button>' +
      '</footer>';

    const box = root.querySelector('#sl-avatars');

    function on(el, type, fn, opts) {
      if (!el) return;
      el.addEventListener(type, fn, opts);
      offs.push(function () { el.removeEventListener(type, fn, opts); });
    }

    function jobInfo(key) { return jobInfoOf(D, key); }
    function jobName(key) { return jobNameOf(D, key); }
    function jobColor(key) { return jobColorOf(key); }

    function portraitHtml(source, mode, cls) {
      try {
        if (a && typeof a.portrait === 'function') {
          const out = a.portrait(source, mode, cls);
          if (typeof out === 'string') return out;
        }
      } catch (err) { /* fallback below */ }
      const look = source && Number.isFinite(Number(source.look)) ? Math.trunc(Number(source.look)) : 0;
      const file = mode === 'face' ? 'art/a' + look + '.webp' : 'art/p' + look + '.webp';
      return '<img class="' + cls + '" src="' + file + '" alt="' + esc(source && source.name ? source.name : '') + '" draggable="false">';
    }

    function rawFor(member) {
      for (let i = 0; i < pool.length; i++) {
        if (pool[i].name === member.name) return pool[i].raw || member;
      }
      return member;
    }

    function seatIndexOf(name) {
      for (let i = 0; i < state.seats.length; i++) {
        if (state.seats[i].name === name) return i;
      }
      return -1;
    }

    function updateRollButtons() {
      if (!box) return;
      const max = Math.max(0, box.scrollWidth - box.clientWidth);
      const left = root.querySelector('.sl-roll-l');
      const right = root.querySelector('.sl-roll-r');
      if (left) left.disabled = box.scrollLeft <= 1;
      if (right) right.disabled = box.scrollLeft >= max - 1;
    }

    function scrollAvatars(dir) {
      if (!box || !dir) return;
      const amount = Math.max(240, Math.round(box.clientWidth * 0.72));
      if (typeof box.scrollBy === 'function') {
        try {
          box.scrollBy({ left: dir * amount, behavior: 'smooth' });
        } catch (err) {
          box.scrollLeft += dir * amount;
        }
      } else {
        box.scrollLeft += dir * amount;
      }
    }

    function renderDoors() {
      const el = root.querySelector('#sl-doors');
      if (!el) return;
      el.innerHTML = state.seats.map(function (m, i) {
        const job = state.jobs[i];
        const active = i === state.sel;
        return '<div class="sl-door' + (active ? ' is-active' : '') + '" data-pos="' + i + '">' +
          '<span class="sl-door-flag" aria-hidden="true">' + (active ? '当前席位' : '') + '</span>' +
          '<button type="button" class="sl-door-btn" data-action="seat" data-pos="' + i + '" aria-pressed="' + active + '" aria-label="选择' + SEAT_NAMES[i] + '，队员' + esc(m.name) + '，职业' + esc(jobName(job)) + '">' +
            '<span class="sl-door-inner">' +
              portraitHtml(rawFor(m), 'normal', 'sl-door-img') +
              '<span class="sl-door-shade" aria-hidden="true"></span>' +
              '<span class="sl-door-top">' + SEAT_NAMES[i] + '</span>' +
              '<span class="sl-door-plate">' +
                '<span class="sl-door-jobico" style="--jc:' + jobColor(job) + '" aria-hidden="true">' + uiIcon(job, 20) + '</span>' +
                '<span class="sl-door-txt"><b>' + esc(m.name) + '</b><small>' + esc(jobName(job)) + '</small></span>' +
              '</span>' +
            '</span>' +
          '</button>' +
        '</div>';
      }).join('');
    }

    function renderRoster(keepScroll) {
      if (!box) return;
      const prev = keepScroll ? box.scrollLeft : 0;
      box.innerHTML = pool.map(function (c, idx) {
        const seatIdx = seatIndexOf(c.name);
        const inTeam = seatIdx >= 0;
        const isCur = inTeam && seatIdx === state.sel;
        const label = inTeam
          ? (isCur ? '当前席位队员' + c.name : '队员' + c.name + '，已在' + SEAT_NAMES[seatIdx] + '，点击与当前席位互换')
          : '队员' + c.name + '，点击替换当前席位';
        const tip = inTeam ? (isCur ? '当前席位队员' : '点击与当前席位互换') : '点击替换当前席位';
        return '<button type="button" class="sl-ava' + (inTeam ? ' is-in' : '') + (isCur ? ' is-cur' : '') + (c.custom ? ' is-custom' : '') + '" data-action="pick" data-idx="' + idx + '" aria-pressed="' + inTeam + '" aria-label="' + esc(label) + '" title="' + esc(tip) + '">' +
          '<span class="sl-ava-pic">' +
            portraitHtml(c.raw || c, 'face', 'sl-ava-img') +
            (inTeam ? '<span class="sl-ava-seat" aria-hidden="true">' + (seatIdx + 1) + '</span>' : '') +
          '</span>' +
          '<span class="sl-ava-name">' + esc(c.name) + '</span>' +
        '</button>';
      }).join('');
      box.scrollLeft = prev;
      const cnt = root.querySelector('#sl-roster-count');
      if (cnt) cnt.textContent = pool.length + '人 · 不重复';
      updateRollButtons();
    }

    function renderConfig() {
      const el = root.querySelector('#sl-config');
      if (!el) return;
      const pos = state.sel;
      const m = state.seats[pos];
      const job = state.jobs[pos];
      const info = jobInfo(job);
      const jobsHtml = jk.map(function (k) {
        const on = k === job;
        const jn = jobName(k);
        return '<button type="button" class="sl-job' + (on ? ' is-on' : '') + '" data-action="job" data-job="' + esc(k) + '" aria-pressed="' + on + '" style="--jc:' + jobColor(k) + '" title="选择' + esc(jn) + '职业">' +
          '<span class="sl-job-ico" aria-hidden="true">' + uiIcon(k, 19) + '</span><span>' + esc(jn) + '</span>' +
        '</button>';
      }).join('');
      el.innerHTML =
        '<div class="sl-cfg-pos">' +
          '<div class="sl-cfg-who"><span class="sl-cfg-kicker">当前席位 · ' + SEAT_NAMES[pos] + '</span><strong class="sl-cfg-name">' + esc(m.name) + '</strong></div>' +
          '<div class="sl-cfg-jobs" role="group" aria-label="' + SEAT_NAMES[pos] + '职业选择，三种职业可重复">' + jobsHtml + '</div>' +
        '</div>' +
        '<div class="sl-cfg-desc">' +
          '<span class="sl-cfg-badge" style="--jc:' + jobColor(job) + '" aria-hidden="true">' + uiIcon(job, 31) + '</span>' +
          '<div class="sl-cfg-copy">' +
            '<div class="sl-cfg-line"><strong>' + esc(info.name || jobName(job)) + '</strong><span class="sl-cfg-ammo">职业弹：' + esc(info.ammo || '') + '</span></div>' +
            '<p class="sl-cfg-text">' + esc(info.desc || '') + '</p>' +
          '</div>' +
        '</div>' +
        '<div class="sl-cfg-diagram" aria-label="职业弹图解：' + esc(info.ammo || jobShortOf(job)) + '">' +
          jobDiagramSvg(job) +
          '<div class="sl-cfg-diagram-cap"><small>职业弹图解</small><b>' + esc(jobShortOf(job)) + '</b></div>' +
        '</div>';
    }

    function giftList() {
      const list = [];
      state.jobs.forEach(function (k) {
        if (list.indexOf(k) < 0) list.push(k);
      });
      return list;
    }

    function ensureGift() {
      if (state.jobs.indexOf(state.gift) < 0) state.gift = state.jobs[0];
    }

    function renderGift() {
      const el = root.querySelector('#sl-gift');
      if (!el) return;
      ensureGift();
      const list = giftList();
      el.innerHTML = '<span class="sl-gift-lab"><b><span class="sl-gift-die" aria-hidden="true">' + uiIcon('refresh', 15) + '</span>开局赠技</b><small>选职业 · 随机抽</small></span>' +
        '<span class="sl-gift-opts">' + list.map(function (k) {
          const on = k === state.gift;
          const jn = jobName(k);
          return '<button type="button" class="sl-gift-btn' + (on ? ' is-on' : '') + '" data-action="gift" data-job="' + esc(k) + '" aria-pressed="' + on + '" style="--jc:' + jobColor(k) + '" title="从' + esc(jn) + '职业中随机赠送一项技能">' +
            '<span class="sl-gift-ico" aria-hidden="true">' + uiIcon(k, 17) + '</span><span>' + esc(jn) + '</span>' +
          '</button>';
        }).join('') + '</span>';
    }

    function updateSeed() {
      const el = root.querySelector('#sl-seed-val');
      if (el) el.textContent = String(state.seed);
    }

    function selectSeat(pos) {
      if (!(pos >= 0 && pos < 3)) return;
      if (pos === state.sel) {
        sfx(a, 'tap');
        return;
      }
      state.sel = pos;
      sfx(a, 'tap');
      renderDoors();
      renderRoster(true);
      renderConfig();
    }

    function pickCandidate(idx) {
      const c = pool[idx];
      if (!c) return;
      const cur = state.seats[state.sel];
      if (cur.name === c.name) {
        sfx(a, 'tap');
        return;
      }
      const other = seatIndexOf(c.name);
      let msg;
      if (other >= 0) {
        const tmp = state.seats[state.sel];
        state.seats[state.sel] = state.seats[other];
        state.seats[other] = tmp;
        sfx(a, 'switch');
        msg = SEAT_NAMES[state.sel] + ' 与 ' + SEAT_NAMES[other] + ' 已互换席位';
      } else {
        state.seats[state.sel] = { name: c.name, look: c.look };
        sfx(a, 'choose');
        msg = c.name + ' 已登舱 · ' + SEAT_NAMES[state.sel];
      }
      renderDoors();
      renderRoster(true);
      renderConfig();
      toast(a, msg);
    }

    function setJob(job) {
      if (jk.indexOf(job) < 0) return;
      if (state.jobs[state.sel] === job) {
        sfx(a, 'tap');
        return;
      }
      state.jobs[state.sel] = job;
      ensureGift();
      sfx(a, 'switch');
      renderDoors();
      renderConfig();
      renderGift();
      toast(a, SEAT_NAMES[state.sel] + ' 转为「' + jobName(job) + '」');
    }

    function setGift(job) {
      if (state.jobs.indexOf(job) < 0) return;
      ensureGift();
      if (state.gift === job) {
        sfx(a, 'tap');
        return;
      }
      state.gift = job;
      sfx(a, 'switch');
      renderGift();
      toast(a, '开局赠技将从「' + jobName(job) + '」中随机抽取');
    }

    function openSeedModal() {
      if (!a || typeof a.modal !== 'function') return;
      sfx(a, 'tap');
      const html = '<div class="sl-seed-modal">' +
        '<p class="sl-seed-tip">输入 <b>1</b> 到 <b>4294967295</b> 之间的整数，作为本次航程的随机种子。</p>' +
        '<label class="sl-seed-lab" for="sl-seed-input">航程种子</label>' +
        '<input id="sl-seed-input" class="sl-seed-input" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="10" autocomplete="off" spellcheck="false" value="' + esc(String(state.seed)) + '" aria-describedby="sl-seed-err">' +
        '<p class="sl-seed-err" id="sl-seed-err" role="alert"></p>' +
        '<div class="sl-seed-actions">' +
          '<button type="button" class="btn" id="sl-seed-rand">随机一个</button>' +
          '<button type="button" class="btn hot" id="sl-seed-ok">应用种子</button>' +
        '</div>' +
      '</div>';

      a.modal('自设航程种子', html, function (body, close) {
        if (!body) return;
        const input = body.querySelector('#sl-seed-input');
        const err = body.querySelector('#sl-seed-err');
        const okBtn = body.querySelector('#sl-seed-ok');
        const randBtn = body.querySelector('#sl-seed-rand');
        if (!input || !okBtn) return;

        function clearErr() {
          if (err) err.textContent = '';
          input.classList.remove('is-bad');
        }

        function fail(msg) {
          if (err) err.textContent = msg;
          input.classList.add('is-bad');
          input.focus();
          try { input.select(); } catch (e) { /* ignore */ }
        }

        function apply() {
          if (!alive) {
            if (typeof close === 'function') close();
            return;
          }
          const raw = String(input.value == null ? '' : input.value).trim();
          if (!/^[0-9]+$/.test(raw)) {
            sfx(a, 'tap');
            fail('请输入 1–4294967295 之间的整数');
            return;
          }
          const num = parseInt(raw, 10);
          if (!Number.isFinite(num) || num < 1 || num > SEED_MAX) {
            sfx(a, 'tap');
            fail('种子超出范围：请输入 1–4294967295');
            return;
          }
          state.seed = num;
          updateSeed();
          sfx(a, 'coin');
          toast(a, '航程种子已设为 ' + num);
          if (typeof close === 'function') close();
        }

        okBtn.addEventListener('click', apply);
        if (randBtn) {
          randBtn.addEventListener('click', function () {
            input.value = String(makeSeed());
            clearErr();
            sfx(a, 'switch');
            input.focus();
            try { input.select(); } catch (e) { /* ignore */ }
          });
        }
        input.addEventListener('input', clearErr);
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            apply();
          }
        });
        input.focus();
        try { input.select(); } catch (e) { /* ignore */ }
      }, 520);
    }

    /* ------------------------- 编队内选择邻舍角色 ------------------------- */

    function openNeighborNotice(kind, title, text) {
      if (!a || typeof a.modal !== 'function') {
        toast(a, title + '：' + text);
        return;
      }
      const html = '<div class="sl-nb-modal" data-nb-root>' + neighborNoticeInnerHtml(kind, title, text) + '</div>';
      try {
        a.modal('选择邻舍角色', html, function (body, close) {
          if (!alive || !body || !body.isConnected) return;
          nbBody = body;
          const wrap = body.querySelector ? (body.querySelector('[data-nb-root]') || body) : body;
          if (!wrap || !wrap.addEventListener) return;
          wrap.addEventListener('click', function (e) {
            const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-nb]') : null;
            if (!btn || !wrap.contains(btn) || btn.disabled) return;
            if (btn.getAttribute('data-nb') === 'close') {
              sfx(a, 'tap');
              if (typeof close === 'function') {
                try { close(); } catch (err) { /* modal already closed */ }
              }
            }
          });
        }, 720);
      } catch (err) {
        toast(a, title + '：' + text);
      }
    }

    function openNeighborPicker() {
      if (nbSaving) {
        toast(a, '正在保存并登舱，请稍候');
        return;
      }
      if (nbLoading) {
        toast(a, '正在读取邻舍角色，请稍候');
        return;
      }
      if (nbBody && nbBody.isConnected) {
        toast(a, '选择窗口已打开，请先完成或取消');
        return;
      }
      if (!a || typeof a.modal !== 'function') {
        toast(a, '无法打开选择窗口，请稍后重试');
        return;
      }
      sfx(a, 'tap');
      const host = W.Host;
      let online = false;
      if (host && typeof host.online === 'function') {
        try { online = !!host.online(); } catch (err) { online = false; }
      }
      if (!online) {
        openNeighborNotice('offline', '独立浏览器离线',
          '当前未连接邻舍游戏中心，无法读取邻舍角色。请从邻舍游戏中心进入《风铳旅团》后再试；已导入或内置队员仍可在编队中选择。');
        return;
      }
      if (!host || typeof host.people !== 'function') {
        openNeighborNotice('error', '邻舍接口不可用',
          '未能连接邻舍游戏中心，无法读取邻舍角色。请从邻舍游戏中心进入《风铳旅团》后再试。');
        return;
      }

      nbToken += 1;
      const token = nbToken;
      nbLoading = true;
      const html = '<div class="sl-nb-modal" data-nb-root>' + neighborReminderHtml() +
        '<div class="sl-nb-loading" role="status"><span class="sl-nb-spin" aria-hidden="true"></span><span>正在读取邻舍角色，请稍候…</span></div></div>';
      try {
        a.modal('选择邻舍角色', html, function (body, close) {
          if (!alive || token !== nbToken || !body || !body.isConnected) {
            if (token === nbToken) nbLoading = false;
            return;
          }
          nbBody = body;
          const wrap = body.querySelector ? (body.querySelector('[data-nb-root]') || body) : body;
          if (!wrap) {
            if (token === nbToken) nbLoading = false;
            return;
          }
          mountNeighborPicker(wrap, body, close, token);
        }, 720);
      } catch (err) {
        if (token === nbToken) nbLoading = false;
        toast(a, '无法打开选择窗口，请稍后重试');
      }
    }

    function mountNeighborPicker(wrap, body, close, token) {
      const local = {
        loaded: false,
        failed: '',
        candidates: [],
        counts: null,
        selected: [],
        error: '',
        broken: Object.create(null)
      };
      const localWrap = wrap;

      function stillHere() {
        return !!(alive && token === nbToken && body && body.isConnected);
      }

      function closeModal() {
        if (typeof close !== 'function') return;
        try { close(); } catch (err) { /* modal already closed */ }
      }

      function scanLine() {
        const counts = local.counts || { total: 0, empty: 0, long: 0, builtin: 0, dup: 0, invalid: 0, valid: 0 };
        const parts = [];
        if (counts.empty) parts.push('空名称 ' + counts.empty + ' 人');
        if (counts.long) parts.push('超过12字 ' + counts.long + ' 人');
        if (counts.builtin) parts.push('与内置同名 ' + counts.builtin + ' 人');
        if (counts.dup) parts.push('名称重复 ' + counts.dup + ' 人');
        if (counts.invalid) parts.push('无效条目 ' + counts.invalid + ' 人');
        const newCount = local.candidates.filter(function (c) { return !c.existing; }).length;
        if (counts.total === 0) {
          return { warn: true, text: '邻舍暂未返回新角色，可重选已导入角色；如需导入新角色，请从邻舍游戏中心进入游戏后重试。' };
        }
        if (parts.length) {
          return {
            warn: true,
            text: '已排除：' + parts.join('、') + '。' + (newCount ? '可新增 ' + newCount + ' 人。' : '暂无可新增角色。')
          };
        }
        if (!newCount) {
          return { warn: false, text: '已读取的邻舍角色均已导入，可直接重选，不会重复入库。' };
        }
        return { warn: false, text: '已读取 ' + counts.total + ' 位邻舍角色，可新增 ' + newCount + ' 人；已导入角色可直接重选。' };
      }

      function drawCanvases() {
        const list = localWrap.querySelectorAll('canvas[data-nb-canvas]');
        for (let i = 0; i < list.length; i++) {
          drawPixelLook(list[i], Number(list[i].getAttribute('data-nb-canvas')));
        }
      }

      function modalHtml() {
        let out = neighborReminderHtml();
        if (local.failed) {
          out += neighborMessageHtml('error', '读取邻舍角色失败', local.failed);
          out += '<div class="sl-nb-foot"><span class="sl-nb-count"></span><div class="sl-nb-acts">' +
            '<button type="button" class="sl-nb-btn" data-nb="close">关闭</button></div></div>';
          return out;
        }
        if (!local.loaded) {
          out += '<div class="sl-nb-loading" role="status"><span class="sl-nb-spin" aria-hidden="true"></span><span>正在读取邻舍角色，请稍候…</span></div>';
          return out;
        }
        if (!local.candidates.length) {
          const detail = local.counts && local.counts.total > 0
            ? '邻舍返回的角色均未通过筛选（空名称、超过12字或与内置同名）。'
            : '邻舍暂未返回可选择的成年原创角色。';
          out += neighborMessageHtml('offline', '没有可选择的邻舍角色',
            detail + '请从邻舍游戏中心进入《风铳旅团》，确认成年原创角色资料后再试。');
          out += '<div class="sl-nb-foot"><span class="sl-nb-count"></span><div class="sl-nb-acts">' +
            '<button type="button" class="sl-nb-btn" data-nb="close">关闭</button></div></div>';
          return out;
        }

        const scan = scanLine();
        out += '<div class="sl-nb-scan' + (scan.warn ? ' is-warn' : '') + '" role="status">' + esc(scan.text) + '</div>';
        out += '<div class="sl-nb-targets" aria-label="选择顺序与目标席位">';
        for (let j = 0; j < 3; j++) {
          const seatIdx = (state.sel + j) % 3;
          const pickedCand = local.candidates[local.selected[j]];
          out += '<div class="sl-nb-target' + (pickedCand ? ' is-on' : '') + '">' +
            '<span class="sl-nb-target-seat">目标席位 · ' + SEAT_NAMES[seatIdx] + '</span>' +
            '<span class="sl-nb-target-name">' + (pickedCand
              ? (j + 1) + '. ' + esc(pickedCand.name)
              : (j === 0 ? '从当前席起选' : '待选择')) + '</span>' +
            '</div>';
        }
        out += '</div>';
        out += '<p class="sl-nb-hint">按点选顺序从当前席起循环补入，最多3人；未选中的原在席队员尽量保留，再点一次可取消。</p>';
        out += '<div class="sl-nb-grid" tabindex="0" aria-label="可选择的邻舍角色，可滚动">';
        local.candidates.forEach(function (c, idx) {
          const pos = local.selected.indexOf(idx);
          const on = pos >= 0;
          const targetSeat = (state.sel + (on ? pos : 0)) % 3;
          const initial = Array.from(c.name)[0] || '?';
          const lookDraw = c.existing ? clampLook(c.look) : (on ? targetSeat : 0);
          const label = (on ? '取消选择' : '选择') + c.name + (c.existing ? '，已导入' : '') +
            (on ? '，第' + (pos + 1) + '位，目标' + SEAT_NAMES[targetSeat] : '');
          out += '<button type="button" class="sl-nb-cand' + (on ? ' is-on' : '') + (c.existing ? ' is-old' : '') +
            '" data-nb="pick" data-idx="' + idx + '" aria-pressed="' + (on ? 'true' : 'false') +
            '" aria-label="' + esc(label) + '" title="' + esc(c.name) + '"' + (nbSaving ? ' disabled' : '') + '>' +
            '<span class="sl-nb-ava">' +
              '<span class="sl-nb-fb" aria-hidden="true"><span class="sl-nb-initial">' + esc(initial) + '</span>' +
                '<canvas class="sl-nb-pix" data-nb-canvas="' + lookDraw + '" width="64" height="64"></canvas></span>' +
              (c.normal && !local.broken[c.normal] ? '<img class="sl-nb-img" src="' + esc(c.normal) + '" alt="" draggable="false">' : '') +
            '</span>' +
            '<span class="sl-nb-info">' +
              '<span class="sl-nb-name" title="' + esc(c.name) + '">' + esc(c.name) + '</span>' +
              (on
                ? '<span class="sl-nb-badge is-go">第' + (pos + 1) + '位 → ' + SEAT_NAMES[targetSeat] + '</span>'
                : (c.existing
                  ? '<span class="sl-nb-badge is-old">已导入·可重选</span>'
                  : '<span class="sl-nb-badge">邻舍角色</span>')) +
            '</span>' +
            (on ? '<span class="sl-nb-order" aria-hidden="true">' + (pos + 1) + '</span>' : '') +
            '</button>';
        });
        out += '</div>';
        out += '<p class="sl-nb-error" role="alert">' + esc(local.error || '') + '</p>';
        const n = local.selected.length;
        out += '<div class="sl-nb-foot">' +
          '<span class="sl-nb-count">已选 ' + n + ' / 3</span>' +
          '<div class="sl-nb-acts">' +
            '<button type="button" class="sl-nb-btn" data-nb="close"' + (nbSaving ? ' disabled' : '') + '>取消</button>' +
            '<button type="button" class="sl-nb-btn sl-nb-btn-hot" data-nb="confirm"' +
              (nbSaving || !n ? ' disabled' : '') + '>' +
              (nbSaving ? '保存并登舱中…' : '一次登舱' + (n ? '（' + n + '人）' : '')) +
            '</button>' +
          '</div>' +
        '</div>';
        return out;
      }

      function paint() {
        if (!stillHere()) return;
        const oldGrid = localWrap.querySelector('.sl-nb-grid');
        const oldScroll = oldGrid ? oldGrid.scrollTop : 0;
        localWrap.innerHTML = modalHtml();
        const newGrid = localWrap.querySelector('.sl-nb-grid');
        if (newGrid) newGrid.scrollTop = oldScroll;
        drawCanvases();
      }

      async function confirmPick() {
        if (!stillHere() || nbSaving) return;
        const picked = [];
        const pickedKeys = Object.create(null);
        for (let i = 0; i < local.selected.length; i++) {
          const c = local.candidates[local.selected[i]];
          if (!c) continue;
          const key = nameKey(c.name);
          if (!key || pickedKeys[key]) continue;
          pickedKeys[key] = true;
          picked.push(c);
        }
        if (!picked.length) {
          local.error = '请先选择1至3名邻舍角色';
          paint();
          return;
        }
        const builtin = builtinKeysOf(D);
        for (let i = 0; i < picked.length; i++) {
          const c = picked[i];
          const key = nameKey(c.name);
          if (!c.name || Array.from(c.name).length > MAX_NAME_LEN) {
            local.error = '所选角色名称超过12字或为空，无法导入。';
            paint();
            return;
          }
          if (builtin[key]) {
            local.error = '所选角色与内置角色同名，无法导入。';
            paint();
            return;
          }
        }
        const profileNow = a && a.profile;
        if (!profileNow || typeof profileNow !== 'object') {
          local.error = '存档资料不可用，无法登舱。';
          paint();
          return;
        }
        const hadArray = Array.isArray(profileNow.custom);
        const prevCustom = cloneJson(hadArray ? profileNow.custom : []);
        const customNow = hadArray ? profileNow.custom.slice() : [];
        const existingMap = Object.create(null);
        customNow.forEach(function (item) {
          if (!item || typeof item !== 'object') return;
          const nm = typeof item.name === 'string' ? item.name.trim() : '';
          const key = nameKey(nm);
          if (!key || existingMap[key]) return;
          existingMap[key] = item;
        });

        const additions = [];
        const members = [];
        for (let j = 0; j < picked.length && j < 3; j++) {
          const c = picked[j];
          const key = nameKey(c.name);
          const targetSeat = (state.sel + j) % 3;
          const old = existingMap[key];
          if (old) {
            const oldName = typeof old.name === 'string' && old.name.trim() ? old.name.trim() : c.name;
            let lk = Number(old.look);
            if (!Number.isFinite(lk)) lk = 0;
            lk = Math.trunc(lk);
            if (lk < 0) lk = 0;
            members.push({ name: oldName, look: lk });
          } else {
            const lk = targetSeat;
            additions.push({
              name: c.name,
              look: lk,
              normal: safeLocalPath(c.normal),
              damage: ''
            });
            members.push({ name: c.name, look: lk });
          }
        }

        if (additions.length) {
          try {
            profileNow.custom = customNow.concat(additions);
          } catch (err) {
            local.error = '写入角色资料失败，本次未登舱。';
            paint();
            return;
          }
        }
        nbSaving = true;
        local.error = '';
        paint();

        let saved = false;
        let failDetail = '';
        try {
          if (a && typeof a.save === 'function') {
            saved = await a.save();
          } else {
            failDetail = '存档接口不可用';
          }
        } catch (err) {
          saved = false;
          failDetail = shortError(err, '');
        }
        const here = stillHere();

        if (!saved) {
          if (additions.length) {
            try { profileNow.custom = prevCustom; } catch (err) { /* rollback best effort */ }
          }
          if (token === nbToken) nbSaving = false;
          if (!here || !stillHere()) return;
          local.error = (failDetail ? '保存失败：' + failDetail + '。' : '保存失败。') +
            '本次新增角色已回滚，席位未变更，请重试。';
          paint();
          toast(a, '登舱失败：存档未保存');
          return;
        }

        if (token === nbToken) nbSaving = false;
        if (!stillHere()) {
          if (alive) {
            refreshPool();
            renderDoors();
            renderRoster(true);
            renderConfig();
            if (here) toast(a, '角色已加入画册，登舱已取消');
          }
          return;
        }

        refreshPool();
        const planned = planSeats(state.seats, members, state.sel);
        const used = Object.create(null);
        planned.forEach(function (m) {
          if (m && m.name) used[nameKey(m.name)] = true;
        });
        for (let i = 0; i < 3; i++) {
          if (planned[i]) continue;
          for (let j = 0; j < pool.length; j++) {
            const c = pool[j];
            const key = nameKey(c.name);
            if (!key || used[key]) continue;
            used[key] = true;
            planned[i] = { name: c.name, look: c.look };
            break;
          }
        }
        state.seats = planned;
        state.sel = Math.max(0, Math.min(2, state.sel));
        renderDoors();
        renderRoster(true);
        renderConfig();
        sfx(a, 'choose');
        closeModal();
        toast(a, '已选择 ' + members.length + ' 名角色登舱');
      }

      function onNeighborClick(e) {
        const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-nb]') : null;
        if (!btn || !localWrap.contains(btn) || btn.disabled) return;
        const cmd = btn.getAttribute('data-nb');
        if (cmd === 'close') {
          if (nbSaving) return;
          sfx(a, 'tap');
          closeModal();
          return;
        }
        if (cmd === 'confirm') {
          if (nbSaving || !local.loaded || local.failed) return;
          sfx(a, 'tap');
          confirmPick();
          return;
        }
        if (cmd === 'pick') {
          if (nbSaving || !local.loaded) return;
          const idx = Number(btn.getAttribute('data-idx'));
          if (!(idx >= 0 && idx < local.candidates.length)) return;
          const at = local.selected.indexOf(idx);
          if (at >= 0) {
            local.selected.splice(at, 1);
            local.error = '';
            sfx(a, 'switch');
            paint();
            return;
          }
          if (local.selected.length >= 3) {
            local.error = '最多选择3名角色，请先点选已选角色取消一名。';
            sfx(a, 'tap');
            paint();
            return;
          }
          local.selected.push(idx);
          local.error = '';
          sfx(a, 'switch');
          paint();
        }
      }

      function onNeighborError(e) {
        const img = e.target;
        if (!img || !img.classList || !img.classList.contains('sl-nb-img')) return;
        img.classList.add('is-broken');
        img.setAttribute('aria-hidden', 'true');
        img.style.display = 'none';
        const src = img.getAttribute('src');
        if (src) local.broken[src] = true;
      }

      async function loadPeople() {
        let list;
        try {
          const host = W.Host;
          if (!host || typeof host.people !== 'function') throw new Error('邻舍角色接口不可用');
          list = await host.people();
        } catch (err) {
          if (token === nbToken) nbLoading = false;
          if (!stillHere()) return;
          const detail = shortError(err, '读取邻舍角色失败').replace(/[。.!！?？]+$/, '');
          local.failed = detail + '。请从邻舍游戏中心进入《风铳旅团》后重试。';
          paint();
          return;
        }
        if (token === nbToken) nbLoading = false;
        if (!stillHere()) return;
        if (!Array.isArray(list)) {
          local.failed = '邻舍未返回有效的角色列表。请从邻舍游戏中心进入《风铳旅团》后重试。';
          paint();
          return;
        }
        const built = pickerCandidates(list, a && a.profile, D);
        local.candidates = built.candidates;
        local.counts = built.counts;
        local.loaded = true;
        local.failed = '';
        paint();
      }

      if (localWrap.addEventListener) {
        localWrap.addEventListener('click', onNeighborClick);
        localWrap.addEventListener('error', onNeighborError, true);
      }
      paint();
      loadPeople();
    }

    function startRun() {
      if (state.starting) return;

      const jobs = state.jobs.map(function (k) { return jk.indexOf(k) >= 0 ? k : jk[0]; });
      const roster = [];
      const names = new Set();
      for (let i = 0; i < 3; i++) {
        const m = state.seats[i];
        const nm = m && m.name != null ? String(m.name) : '';
        let lk = m ? Number(m.look) : 0;
        if (!Number.isFinite(lk)) lk = 0;
        roster.push({ name: nm, look: Math.trunc(lk) });
        names.add(nm);
      }
      if (roster.length !== 3 || names.size !== 3) {
        sfx(a, 'tap');
        toast(a, '三名队员不可重复');
        return;
      }

      let skillJob = jobs.indexOf(state.gift) >= 0 ? state.gift : jobs[0];
      state.gift = skillJob;

      let seed = Math.trunc(Number(state.seed));
      if (!(seed >= 1 && seed <= SEED_MAX)) {
        seed = makeSeed();
        state.seed = seed;
        updateSeed();
      }

      state.starting = true;
      sfx(a, 'charge');
      saveNow(a);

      let ret;
      try {
        ret = a && typeof a.start === 'function' ? a.start(roster, jobs, skillJob, seed) : undefined;
      } catch (err) {
        state.starting = false;
        throw err;
      }
      if (ret && typeof ret.then === 'function') {
        ret.then(function () {
          if (alive) state.starting = false;
        }, function () {
          if (alive) state.starting = false;
        });
      } else {
        state.starting = false;
      }
    }

    function openStudio(kind) {
      sfx(a, 'tap');
      toast(a, kind === 'import' ? '前往旅团画册 · 导入邻舍立绘' : '前往旅团画册 · 本地绘制新立绘');
      go(a, 'studio');
    }

    function handleClick(e) {
      const t = e.target;
      if (!t || typeof t.closest !== 'function') return;

      const roll = t.closest('[data-roll]');
      if (roll && root.contains(roll)) {
        if (roll.disabled) return;
        sfx(a, 'tap');
        scrollAvatars(Number(roll.getAttribute('data-roll')) || 0);
        return;
      }

      const tool = t.closest('[data-tool]');
      if (tool && root.contains(tool)) {
        if (tool.disabled) return;
        if (tool.getAttribute('data-tool') === 'import') openNeighborPicker();
        else openStudio('draw');
        return;
      }

      const el = t.closest('[data-action]');
      if (!el || !root.contains(el) || el.disabled) return;
      const action = el.getAttribute('data-action');
      if (action === 'seat') {
        selectSeat(Number(el.getAttribute('data-pos')));
      } else if (action === 'pick') {
        if (Date.now() < suppressClickUntil) return;
        pickCandidate(Number(el.getAttribute('data-idx')));
      } else if (action === 'job') {
        setJob(el.getAttribute('data-job') || '');
      } else if (action === 'gift') {
        setGift(el.getAttribute('data-job') || '');
      } else if (action === 'seed') {
        openSeedModal();
      } else if (action === 'back') {
        sfx(a, 'tap');
        go(a, 'home');
      } else if (action === 'start') {
        startRun();
      }
    }

    function handleError(e) {
      const t = e.target;
      if (t && t.classList && t.classList.contains('sl-sky')) t.classList.add('is-missing');
    }

    function finishDrag(e) {
      if (!drag) return;
      if (e && e.pointerId !== undefined && e.pointerId !== drag.id) return;
      const moved = drag.moved;
      drag = null;
      if (box) box.classList.remove('is-dragging');
      if (moved) suppressClickUntil = Date.now() + 200;
    }

    on(root, 'click', handleClick);
    on(root, 'error', handleError, true);

    if (box) {
      on(box, 'pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (box.scrollWidth <= box.clientWidth + 1) return;
        drag = { id: e.pointerId, x: e.clientX, left: box.scrollLeft, moved: false };
      });
      on(box, 'pointermove', function (e) {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x;
        if (!drag.moved && Math.abs(dx) > 7) {
          drag.moved = true;
          box.classList.add('is-dragging');
          try { box.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        }
        if (drag.moved) {
          box.scrollLeft = drag.left - dx;
          if (e.cancelable) e.preventDefault();
        }
      });
      on(box, 'pointerup', finishDrag);
      on(box, 'pointercancel', finishDrag);
      on(box, 'lostpointercapture', finishDrag);
      on(box, 'wheel', function (e) {
        if (box.scrollWidth <= box.clientWidth + 1) return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          const before = box.scrollLeft;
          const max = Math.max(0, box.scrollWidth - box.clientWidth);
          const next = Math.max(0, Math.min(max, before + e.deltaY));
          if (next !== before) {
            box.scrollLeft = next;
            e.preventDefault();
          }
        }
      }, { passive: false });
      on(box, 'keydown', function (e) {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          sfx(a, 'tap');
          scrollAvatars(e.key === 'ArrowLeft' ? -1 : 1);
        }
      });
      on(box, 'scroll', updateRollButtons, { passive: true });
    }

    renderDoors();
    renderRoster(false);
    renderConfig();
    renderGift();
    updateSeed();

    return function cleanup() {
      if (!alive) return;
      alive = false;
      nbToken += 1;
      nbLoading = false;
      nbSaving = false;
      nbBody = null;
      drag = null;
      offs.forEach(function (off) {
        try { off(); } catch (err) { /* ignore */ }
      });
      root.classList.remove('sl-screen');
    };
  }

  W.Home = { mount: mountHome };
  W.Select = { mount: mountSelect };
})();
