/* 《风铳旅团》界面基础工具：转义、索敌规则、奖励短名与风航主题图标。 */
(function () {
  'use strict';

  const W = (globalThis.WG ||= {});
  const UI = (W.UI = W.UI || {});

  const ESCAPE_MAP = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };

  /* HTML 转义：空值返回空串，其余值按文本处理并转义五个敏感字符。 */
  function esc(value) {
    if (value === null || value === undefined) return '';
    try {
      return String(value).replace(/[&<>"']/g, (ch) => ESCAPE_MAP[ch]);
    } catch (err) {
      return '';
    }
  }

  const RULE_TEXT = {
    high: '血量最高',
    low: '血量最低',
    weak: '攻击最低',
    strong: '攻击最高',
    ratio: '血比最低',
    near: '距离最近',
    summit: '站位最高',
    valley: '站位最低'
  };

  /* 索敌规则短中文：覆盖八种规则，未知或空键返回空串。 */
  function rule(key) {
    if (typeof key !== 'string') return '';
    return RULE_TEXT[key.trim().toLowerCase()] || '';
  }

  const BONUS_TEXT = {
    skill: '技能',
    slot: '特质槽',
    relic: '遗物',
    life: '生命'
  };

  /* 节点额外奖励短中文：skill/slot/relic/life，未知键返回空串。 */
  function bonus(key) {
    if (typeof key !== 'string') return '';
    return BONUS_TEXT[key.trim().toLowerCase()] || '';
  }

  const ICONS = {
    gun: `
      <path d="M8.2 15.5 16.8 6.7l3.2 3-8.6 8.9z" fill="currentColor" fill-opacity=".16"/>
      <path d="M15.8 7.8 19 10.8"/>
      <circle cx="6.4" cy="18" r="2.5" fill="currentColor" fill-opacity=".16"/>
      <circle cx="6.4" cy="18" r=".85" fill="currentColor" stroke="none"/>
      <path d="M17.5 4c1.2-.7 2.4-.5 3.2.3M19.9 2.6c.8-.3 1.5-.2 2.1.2"/>
    `,
    guard: `
      <path d="M12 3.2 19.4 6v6c0 4.4-3 7.5-7.4 9.2C7.6 19.5 4.6 16.4 4.6 12V6z" fill="currentColor" fill-opacity=".15"/>
      <path d="M8.6 12.5 12 9.2l3.4 3.3M10 15.6l2-2 2 2"/>
    `,
    medic: `
      <path d="M5.2 8.6h13.6a1.8 1.8 0 0 1 1.8 1.8v7.6a2.2 2.2 0 0 1-2.2 2.2H5.6a2.2 2.2 0 0 1-2.2-2.2v-7.6a1.8 1.8 0 0 1 1.8-1.8Z" fill="currentColor" fill-opacity=".15"/>
      <path d="M8.8 8.6V7a2 2 0 0 1 2-2h2.4a2 2 0 0 1 2 2v1.6"/>
      <rect x="8.1" y="11.1" width="7.8" height="6.4" rx="2" fill="currentColor" fill-opacity=".14" stroke="none"/>
      <path d="M12 11.3v6M8.9 14.3h6.2"/>
    `,
    empty: `
      <circle cx="12" cy="12" r="7.7" fill="currentColor" fill-opacity=".07" stroke-dasharray="3 3.1" stroke-dashoffset="1.4"/>
      <path d="M12 9.2 14.8 12 12 14.8 9.2 12z" fill="currentColor" fill-opacity=".2"/>
    `,
    heart: `
      <path d="M12 20.3C8.4 17.7 4.4 14.6 4.4 10.3 4.4 7.7 6.4 5.8 9 5.8c1.4 0 2.5.6 3 1.5.5-.9 1.6-1.5 3-1.5 2.6 0 4.6 1.9 4.6 4.5 0 4.3-4 7.4-7.6 10Z" fill="currentColor" fill-opacity=".22"/>
      <path d="M7.5 10.2c.2-1.3 1-2.2 2.3-2.4" stroke-opacity=".65"/>
    `,
    sp: `
      <path d="M4.7 19.3c-.3-5 2.6-9.2 7.9-11.9 1.8-.9 3.8-1.5 6.2-1.7.1 2.4-.5 4.5-1.6 6.4-2.6 5-6.8 7.7-11.6 7.4-.3-.1-.6-.2-.9-.2Z" fill="currentColor" fill-opacity=".16"/>
      <path d="M5.3 18.8 15.2 8.7"/>
      <path d="M11.1 12.8c1.1.1 2 .5 2.8 1.2M13.5 10.4c.9.1 1.7.4 2.3.9" stroke-opacity=".65"/>
    `,
    speed: `
      <circle cx="12" cy="12.5" r="7.8" fill="currentColor" fill-opacity=".1"/>
      <path d="M12 6.4V8.2M7.3 8.5l1.4 1.2M16.7 8.5l-1.4 1.2" stroke-opacity=".65"/>
      <path d="M12 12.8 16.1 8.4"/>
      <circle cx="12" cy="12.9" r="1.6" fill="currentColor" stroke="none"/>
    `,
    gold: `
      <circle cx="12" cy="12" r="8.3" fill="currentColor" fill-opacity=".18"/>
      <circle cx="12" cy="12" r="5.2" stroke-opacity=".45"/>
      <path d="M8.7 12.4c1.3.1 2.4-.5 3.3-1.7 1 1.2 2 1.8 3.3 1.7M10.6 14.5h2.8"/>
    `,
    gems: `
      <path d="M7.2 5.5h9.6L20.3 10 12 19.2 3.7 10z" fill="currentColor" fill-opacity=".18"/>
      <path d="M3.9 10h16.2M8.4 10 12 19M15.6 10 12 19M8.6 5.7 12 10l3.4-4.3" stroke-opacity=".65"/>
    `,
    star: `
      <path d="M12 3.2 14.8 8.9l6.2.9-4.5 4.4 1.1 6.2L12 17.4l-5.6 3 1.1-6.2L3 9.8l6.2-.9z" fill="currentColor" fill-opacity=".28"/>
    `,
    plus: `
      <path d="M12 5.2v13.6M5.2 12h13.6" stroke-width="2.6"/>
    `,
    arrow: `
      <path d="M4.4 12h14.8M13.2 6.2 19 12l-5.8 5.8"/>
      <path d="M4.3 8.6h4.4M4.3 15.4h4.4" stroke-opacity=".55"/>
    `,
    left: `
      <path d="M19.6 12H4.8M10.8 6.2 5 12l5.8 5.8"/>
      <path d="M19.7 8.6h-4.4M19.7 15.4h-4.4" stroke-opacity=".55"/>
    `,
    refresh: `
      <path d="M4.5 9.2A8 8 0 0 1 18.1 6.9M19.5 14.7A8 8 0 0 1 5.9 17.1"/>
      <path d="M15.6 6.1 18.1 6.9 17.8 4.3M8.4 17.9 5.9 17.1 6.2 19.7"/>
      <path d="M12 9.6 14.4 12 12 14.4 9.6 12z" fill="currentColor" fill-opacity=".18"/>
    `,
    bag: `
      <path d="M5 8.8h14a1.6 1.6 0 0 1 1.6 1.6v7.9a2.2 2.2 0 0 1-2.2 2.2H5.6a2.2 2.2 0 0 1-2.2-2.2v-7.9A1.6 1.6 0 0 1 5 8.8Z" fill="currentColor" fill-opacity=".16"/>
      <path d="M8.8 8.8V7a2 2 0 0 1 2-2h2.4a2 2 0 0 1 2 2v1.8"/>
      <path d="M3.8 12.2c2.8 1.5 5.5 2.3 8.2 2.3s5.4-.8 8.2-2.3"/>
      <rect x="10.7" y="13.2" width="2.6" height="3.2" rx=".8" fill="currentColor" stroke="none"/>
    `,
    card: `
      <rect x="5.6" y="4.2" width="12.8" height="15.6" rx="2.4" fill="currentColor" fill-opacity=".14"/>
      <path d="M8.5 4.4c-.9 4.3-.9 8.8 0 15.2M15.5 4.4c.9 4.3.9 8.8 0 15.2" stroke-opacity=".45"/>
      <path d="M12 7.9 14.3 10.5 12 13.1 9.7 10.5z" fill="currentColor" fill-opacity=".5"/>
      <path d="M9.7 15.9h4.6"/>
    `,
    skill: `
      <path d="M18.9 6.5A8.1 8.1 0 1 0 19.3 17.4"/>
      <path d="M12 6.8Q12.5 11.5 17 12Q12.5 12.5 12 17.2Q11.5 12.5 7 12Q11.5 11.5 12 6.8Z" fill="currentColor" fill-opacity=".26"/>
      <circle cx="20.1" cy="12" r="1.25" fill="currentColor" stroke="none"/>
    `,
    trait: `
      <path d="M12 3.8 14.4 6.2 12 8.6 9.6 6.2z" fill="currentColor" fill-opacity=".42"/>
      <path d="M11.3 10.2C8.8 9.2 6.1 9.1 3.2 9.9c1 1.6 2.4 2.6 4.2 3.1-1 .1-1.9 0-2.8-.2.9 1.7 2.4 2.7 4.4 3.1.8.1 1.6.1 2.3-.1z" fill="currentColor" fill-opacity=".16"/>
      <path d="M12.7 10.2c2.5-1 5.2-1.1 8.1-.3-1 1.6-2.4 2.6-4.2 3.1 1 .1 1.9 0 2.8-.2-.9 1.7-2.4 2.7-4.4 3.1-.8.1-1.6.1-2.3-.1z" fill="currentColor" fill-opacity=".16"/>
      <circle cx="12" cy="12.8" r="1.5" fill="currentColor" stroke="none"/>
      <path d="M12 14.8v3.1"/>
      <circle cx="12" cy="19.4" r="1.4" fill="currentColor" stroke="none"/>
    `,
    relic: `
      <circle cx="12" cy="3.9" r="1.7" fill="currentColor" fill-opacity=".18"/>
      <path d="M12 5.6v1.8"/>
      <circle cx="12" cy="14" r="6.6" fill="currentColor" fill-opacity=".14"/>
      <path d="M12 9.2v9.4M7.2 14h9.6" stroke-opacity=".85"/>
      <path d="M12 10.6 13.4 14 12 17.4 10.6 14z" fill="currentColor" fill-opacity=".5"/>
    `,
    item: `
      <path d="M7.2 15.4c1.7.8 3.3.8 4.8.1 1.5.7 3.1.7 4.8-.1l1 2.1c.5 1.3-.4 2.6-1.8 2.6H8c-1.4 0-2.3-1.3-1.8-2.6z" fill="currentColor" fill-opacity=".34" stroke="none"/>
      <path d="M10.4 3.8v4.2c0 .5-.2 1-.5 1.4l-4.1 6.1c-1.4 2 .1 4.7 2.5 4.7h7.4c2.4 0 3.9-2.7 2.5-4.7l-4.1-6.1c-.3-.4-.5-.9-.5-1.4V3.8" fill="currentColor" fill-opacity=".06"/>
      <path d="M9.4 3.8h5.2"/>
      <circle cx="10.1" cy="17.5" r=".85" fill="currentColor" stroke="none"/>
      <circle cx="13.9" cy="18" r=".55" fill="currentColor" stroke="none"/>
    `,
    lock: `
      <rect x="5" y="10.4" width="14" height="9.8" rx="2.6" fill="currentColor" fill-opacity=".18"/>
      <path d="M8.3 10.4V7.9a3.7 3.7 0 0 1 7.4 0v2.5"/>
      <circle cx="12" cy="14.4" r="1.35" fill="currentColor" stroke="none"/>
      <path d="M12 15.2v2.4"/>
    `,
    gear: `
      <path d="M12 2.9v2.7M12 18.4v2.7M2.9 12h2.7M18.4 12h2.7M5.6 5.6 7.5 7.5M16.5 16.5l1.9 1.9M18.4 5.6 16.5 7.5M7.5 16.5l-1.9 1.9" stroke-width="2.4"/>
      <circle cx="12" cy="12" r="6.1" fill="currentColor" fill-opacity=".14"/>
      <circle cx="12" cy="12" r="2.5"/>
    `,
    book: `
      <path d="M12 6.5C9.6 5 7.1 4.5 4.4 4.9v11.4c2.7-.4 5.2.1 7.6 1.6 2.4-1.5 4.9-2 7.6-1.6V4.9c-2.7-.4-5.2.1-7.6 1.6Z" fill="currentColor" fill-opacity=".14"/>
      <path d="M12 6.5v11.4"/>
      <path d="M6.7 8.6c1.3-.1 2.4.1 3.4.5M6.7 11.8c1.3-.1 2.4.1 3.4.5M13.9 9.1c1-.4 2.1-.6 3.4-.5M13.9 12.3c1-.4 2.1-.6 3.4-.5" stroke-opacity=".55"/>
    `,
    volume: `
      <path d="M4.4 9.3h3.1c.3 0 .6-.1.8-.3l4.2-3.3c.5-.4 1.2-.1 1.2.6v11.4c0 .7-.7 1-1.2.6L8.3 15c-.2-.2-.5-.3-.8-.3H4.4c-.6 0-1.1-.5-1.1-1.1v-3.2c0-.6.5-1.1 1.1-1.1Z" fill="currentColor" fill-opacity=".2"/>
      <path d="M15.5 9.2a4.2 4.2 0 0 1 0 5.6M18.1 6.8a7.8 7.8 0 0 1 0 10.4"/>
    `,
    mute: `
      <path d="M4.4 9.3h3.1c.3 0 .6-.1.8-.3l4.2-3.3c.5-.4 1.2-.1 1.2.6v11.4c0 .7-.7 1-1.2.6L8.3 15c-.2-.2-.5-.3-.8-.3H4.4c-.6 0-1.1-.5-1.1-1.1v-3.2c0-.6.5-1.1 1.1-1.1Z" fill="currentColor" fill-opacity=".2"/>
      <path d="M15.4 9.4 20 15.2M20 9.4l-4.6 5.8"/>
    `,
    close: `
      <path d="M6.2 6.2 17.8 17.8M17.8 6.2 6.2 17.8" stroke-width="2.6"/>
    `,
    pause: `
      <rect x="6.2" y="4.8" width="4.2" height="14.4" rx="2" fill="currentColor" fill-opacity=".3"/>
      <rect x="13.6" y="4.8" width="4.2" height="14.4" rx="2" fill="currentColor" fill-opacity=".3"/>
    `,
    check: `
      <path d="M4.8 12.8 9.5 17.4 19.2 6.8" stroke-width="2.6"/>
    `,
    flag: `
      <path d="M6.4 20.6V4.1"/>
      <path d="M6.4 4.4c2.7-1.5 5.3-1.5 8 0s5.3 1.5 8 0v7.5c-2.7 1.5-5.3 1.5-8 0s-5.3-1.5-8 0z" fill="currentColor" fill-opacity=".15"/>
      <path d="M9.6 7.6 13.5 9.5l-3.9 1.9z" fill="currentColor" stroke="none"/>
      <path d="M3.8 20.7h5.2"/>
    `,
    skull: `
      <path d="M12 3.2c-4.5 0-7.6 3-7.6 7.1 0 2.3 1 4.1 2.8 5.4v3.2c0 1 .8 1.8 1.8 1.8h6c1 0 1.8-.8 1.8-1.8v-3.2c1.8-1.3 2.8-3.1 2.8-5.4 0-4.1-3.1-7.1-7.6-7.1Z" fill="currentColor" fill-opacity=".16"/>
      <circle cx="9" cy="10.8" r="1.75" fill="currentColor" stroke="none"/>
      <circle cx="15" cy="10.8" r="1.75" fill="currentColor" stroke="none"/>
      <path d="M12 13.1 13.2 15.2h-2.4z" fill="currentColor" stroke="none"/>
      <path d="M9.6 17.2v3.3M12 17.2v3.3M14.4 17.2v3.3"/>
    `,
    target: `
      <circle cx="12" cy="12" r="7.7" fill="currentColor" fill-opacity=".07"/>
      <circle cx="12" cy="12" r="3.3"/>
      <path d="M12 2.2v3.8M12 18v3.8M2.2 12h3.8M18 12h3.8"/>
      <circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none"/>
    `,
    wind: `
      <path d="M3.8 8.3h9a2.6 2.6 0 1 0-2.6-2.6"/>
      <path d="M2.8 12h14.8a2.8 2.8 0 1 1-2.8 2.8"/>
      <path d="M4.6 15.7h5.6a2.3 2.3 0 1 1-2.3 2.3"/>
    `,
    cross: `
      <circle cx="12" cy="12" r="8.3" fill="currentColor" fill-opacity=".12"/>
      <path d="M8.6 8.6 15.4 15.4M15.4 8.6 8.6 15.4" stroke-width="2.4"/>
    `,
    trophy: `
      <path d="M7.8 3.8h8.4v5a4.2 4.2 0 0 1-8.4 0z" fill="currentColor" fill-opacity=".18"/>
      <path d="M7.8 5.2H5.1v1.7a3 3 0 0 0 3 3M16.2 5.2h2.7v1.7a3 3 0 0 1-3 3"/>
      <path d="M12 6.2c.2 1.1.8 1.7 1.9 1.9-1.1.2-1.7.8-1.9 1.9-.2-1.1-.8-1.7-1.9-1.9 1.1-.2 1.7-.8 1.9-1.9Z" fill="currentColor" stroke="none"/>
      <path d="M12 13v4M8.6 20.2h6.8M9.8 17h4.4l1 3.2H8.8z" fill="currentColor" fill-opacity=".15"/>
    `,
    map: `
      <path d="M3.6 6.4 9 4.2l6 2.2 5.4-2.2v13.4L15 19.8l-6-2.2-5.4 2.2z" fill="currentColor" fill-opacity=".12"/>
      <path d="M9 4.2v13.4M15 6.4v13.4"/>
      <path d="M6.1 16.1c1.6-2.4 3.4-2.5 5.1-1.5 1.5.9 2.8.4 5.1-2.1" stroke-dasharray="1.8 2.6"/>
      <circle cx="16.3" cy="12.5" r="1.6" fill="currentColor" stroke="none"/>
    `,
    play: `
      <path d="M8.2 5.1 18.5 10.9c.7.4.7 1.4 0 1.8L8.2 18.9c-.7.4-1.7-.1-1.7-.9V6c0-.8 1-1.3 1.7-.9Z" fill="currentColor" fill-opacity=".26"/>
    `,
    retry: `
      <path d="M17.1 18.1A8 8 0 1 1 18.9 8"/>
      <path d="M16.6 6.8 18.9 8 19.1 5.4"/>
      <path d="M12 9.3 14.7 12 12 14.7 9.3 12z" fill="currentColor" fill-opacity=".18"/>
    `,
    wings: `
      <path d="M11.3 10.2C8.8 9.2 6.1 9.1 3.2 9.9c1 1.6 2.4 2.6 4.2 3.1-1 .1-1.9 0-2.8-.2.9 1.7 2.4 2.7 4.4 3.1.8.1 1.6.1 2.3-.1z" fill="currentColor" fill-opacity=".16"/>
      <path d="M12.7 10.2c2.5-1 5.2-1.1 8.1-.3-1 1.6-2.4 2.6-4.2 3.1 1 .1 1.9 0 2.8-.2-.9 1.7-2.4 2.7-4.4 3.1-.8.1-1.6.1-2.3-.1z" fill="currentColor" fill-opacity=".16"/>
      <path d="M12 3.9 14.2 6.2 12 8.5 9.8 6.2z" fill="currentColor" fill-opacity=".42"/>
      <circle cx="12" cy="12.8" r="1.5" fill="currentColor" stroke="none"/>
      <path d="M12 14.8v3.1"/>
      <circle cx="12" cy="19.4" r="1.4" fill="currentColor" stroke="none"/>
    `,
    shop: `
      <path d="M5.9 11.6h12.2v8H5.9z" fill="currentColor" fill-opacity=".08" stroke="none"/>
      <path d="M4.5 9.6 6.2 4.4h11.6l1.7 5.2z" fill="currentColor" fill-opacity=".18"/>
      <path d="M4.7 9.7c0 2.1 5 2.1 5 0 0 2.1 5 2.1 5 0 0 2.1 5 2.1 5 0"/>
      <path d="M5.9 11.6v8M18.1 11.6v8M4.2 19.6h15.6"/>
      <path d="M8.2 16.2h7.6"/>
    `,
    up: `
      <path d="M12 19.6V5.2M6.1 11.1 12 5.2l5.9 5.9" stroke-width="2.4"/>
    `,
    down: `
      <path d="M12 4.4v14.4M6.1 12.9 12 18.8l5.9-5.9" stroke-width="2.4"/>
    `,
    fire: `
      <path d="M12.3 2.9c.6 2.8 2 4.7 4 6.5 1.9 1.7 2.9 3.5 2.8 5.6-.2 3.5-3.1 5.9-7.1 5.9s-7-2.5-7.1-6.1c-.1-2.1.9-3.8 2.7-5.5.2 1.4.8 2.5 1.8 3.1.1-3.8 1-6.9 2.9-9.5Z" fill="currentColor" fill-opacity=".18"/>
      <path d="M12 11.8c1 1.2 1.7 2.3 1.7 3.6a1.7 1.7 0 0 1-3.4 0c0-1.3.7-2.4 1.7-3.6Z" fill="currentColor" fill-opacity=".45"/>
      <circle cx="18.2" cy="5.5" r="1.2" fill="currentColor" stroke="none"/>
    `,
    swap: `
      <path d="M3.8 8.2h13M13.4 4.8l3.4 3.4-3.4 3.4"/>
      <path d="M20.2 15.8h-13M10.6 12.4 7.2 15.8l3.4 3.4"/>
      <path d="M12 9.8c.8 1 1.25 1.8 1.25 2.6a1.25 1.25 0 0 1-2.5 0c0-.8.45-1.6 1.25-2.6Z" fill="currentColor" fill-opacity=".5" stroke="none"/>
    `,
    boots: `
      <path d="M8.2 10.4c-1.7-.7-3.3-.5-4.7.6 1 1.2 2.3 1.8 3.9 1.8" fill="currentColor" fill-opacity=".2"/>
      <path d="M8.4 4.2h5.1v8c0 .8.3 1.5.9 2l3.8 2.5c.9.6 1.4 1.3 1.4 2.2v.7H5.3v-4c0-.8.3-1.5.9-2.1l1.5-1.5c.5-.5.7-1.1.7-1.8z" fill="currentColor" fill-opacity=".16"/>
      <path d="M10.1 6.4h2.3M10.1 8.7h2.3" stroke-opacity=".6"/>
    `,
    oil: `
      <path d="M12 3.1c3 3.8 5.7 6.8 5.7 10.3a5.7 5.7 0 0 1-11.4 0c0-3.5 2.7-6.5 5.7-10.3Z" fill="currentColor" fill-opacity=".2"/>
      <path d="M9.2 13.6c.1-1.3.7-2.5 1.8-3.7" stroke-opacity=".75"/>
      <circle cx="14.3" cy="15.8" r=".85" fill="currentColor" stroke="none"/>
    `,
    fan: `
      <path d="M12 19.6 2.7 11.8A12.2 12.2 0 0 1 21.3 11.8Z" fill="currentColor" fill-opacity=".14"/>
      <path d="M12 19.6V7.4M12 19.6 6.8 8.6M12 19.6l5.2-11" stroke-opacity=".65"/>
      <circle cx="12" cy="19.6" r="1.5" fill="currentColor" stroke="none"/>
    `,
    silk: `
      <path d="M3.4 8.4c2.8-2.6 5.6-2.7 8.4-.4 2.8 2.3 5.6 2.2 8.8-.4v6.2c-3.2 2.6-6 2.7-8.8.4-2.8-2.3-5.6-2.2-8.4.4z" fill="currentColor" fill-opacity=".18"/>
      <path d="M3.7 11.7c2.8-2.6 5.6-2.7 8.4-.4 2.8 2.3 5.6 2.2 8.8-.4" stroke-opacity=".55"/>
    `,
    slot: `
      <rect x="7.4" y="7.4" width="9.2" height="9.2" rx="2" fill="currentColor" fill-opacity=".1" stroke="none"/>
      <path d="M8.2 4.2H5.6A1.4 1.4 0 0 0 4.2 5.6v2.6M15.8 4.2h2.6a1.4 1.4 0 0 1 1.4 1.4v2.6M8.2 19.8H5.6a1.4 1.4 0 0 1-1.4-1.4v-2.6M15.8 19.8h2.6a1.4 1.4 0 0 0 1.4-1.4v-2.6"/>
      <path d="M12 8.7v6.6M8.7 12h6.6"/>
    `
  };

  /* 生成内联 currentColor SVG 图标；key 未收录时回退到 empty，非正数尺寸回退 24。 */
  function icon(key, size) {
    const name = typeof key === 'string' ? key.trim() : '';
    const body = Object.prototype.hasOwnProperty.call(ICONS, name) ? ICONS[name] : ICONS.empty;
    const parsed = Number(size);
    const px = Number.isFinite(parsed) && parsed > 0 ? parsed : 24;
    return `<svg width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
  }

  UI.esc = esc;
  UI.rule = rule;
  UI.icon = icon;
  UI.bonus = bonus;
})();
