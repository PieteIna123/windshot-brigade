(function () {
  'use strict';
  const W = globalThis.WG ||= {};
  if (W.Audio?.__wgAudio) return;
  // 邻舍只允许静态媒体请求。每次只打开当前配乐和必要的短音。
  const scenes = new Set(['home','travel','battle','boss','victory']);
  const mix = new Map(Object.entries({
    tap:.28, switch:.45, coin:.46, merge:.51, choose:.47, turn:.42, drop:.37,
    shot:.78, hit:.82, wind:.46, charge:.46, guard:.58, heal:.56, win:.64,
    loss:.64, 'cut-gun':.76, 'cut-guard':.77, 'cut-medic':.74
  }));
  const music = new Map(), voices = new Set();
  let level = .5, enabled = false, want = 'off', frame = 0, last = 0;
  const ready = () => enabled && level > 0 && !document.hidden && typeof Audio === 'function';
  function track(key, loop) {
    const audio = new Audio('sound/' + key + '.ogg');
    audio.loop = loop;
    audio.volume = 0;
    return audio;
  }
  function quiet(v) {
    v.audio.pause();
    voices.delete(v);
  }
  function play(m) {
    if (!m.audio.paused || m.pending) return;
    m.pending = true;
    if (m.audio.error) m.audio.load();
    Promise.resolve(m.audio.play()).catch(() => {
      if (!m.audio.loop) quiet(m);
    }).finally(() => { m.pending = false; });
  }
  function blend(now) {
    const step = Math.min(.25, Math.max(0, (now - last) / 580));
    last = now;
    frame = 0;
    let changing = false;
    for (const [key, m] of music) {
      const target = ready() && key === want ? 1 : 0;
      m.gain = target ? Math.min(1, m.gain + step) : Math.max(0, m.gain - step);
      m.audio.volume = .39 * level * m.gain;
      if (!target && !m.gain) m.audio.pause();
      if (m.gain !== target) changing = true;
    }
    if (changing) frame = requestAnimationFrame(blend);
  }
  function sync() {
    if (!ready()) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      for (const v of voices) quiet(v);
      for (const m of music.values()) { m.audio.pause(); m.gain = 0; m.audio.volume = 0; }
      return;
    }
    if (want !== 'off') {
      if (!music.has(want)) music.set(want, { audio:track(want, true), gain:0 });
      play(music.get(want));
    }
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(blend); }
    for (const v of voices) v.audio.volume = v.gain * level;
  }
  function scene(key) {
    const next = scenes.has(key) ? key : 'off';
    if (next !== want && music.has(next) && next === 'victory') music.get(next).audio.currentTime = 0;
    want = next;
    sync();
  }
  function set(value) {
    if (Number.isFinite(+value)) level = Math.max(0, Math.min(1, +value));
    sync();
  }
  function sfx(key) {
    if (!mix.has(key) || !ready()) return;
    if (voices.size >= 8) quiet(voices.values().next().value);
    const v = { audio:track(key, false), gain:mix.get(key) };
    voices.add(v);
    v.audio.volume = v.gain * level;
    v.audio.onended = v.audio.onerror = () => quiet(v);
    play(v);
  }
  function unlock() { enabled = true; sync(); }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', sync);
    const retry = () => { if (enabled && music.get(want)?.audio.paused) sync(); };
    document.addEventListener('pointerdown', retry, true);
    document.addEventListener('keydown', retry, true);
  }
  W.Audio = { unlock, scene, set, sfx, __wgAudio:true };
})();

