/**
 * 角色主題向量插畫（精準 88x58 構圖＋preserveAspectRatio="xMidYMid meet"）
 * 專為矮長型結算卡片（避開右側分數欄）與翻開後角色牌設計，保證完整顯示不裁切
 */

const ROLE_SVGS = {
  // 🐺 狼人：對稱狼頭剪影＋彎月
  wolf: `
    <svg viewBox="0 0 88 58" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <path d="M71 8 A9.5 9.5 0 1 0 80 22 A7.2 7.2 0 1 1 71 8 Z" fill="#E06356" opacity="0.48" />
      <path d="M40 20 L28 9 L24 25 L19 34 L27 42 L40 52 L53 42 L61 34 L56 25 L52 9 Z" fill="#D4504A" opacity="0.34" />
      <polygon points="29,14 33,21 26,23" fill="#B83B35" opacity="0.28" />
      <polygon points="51,14 47,21 54,23" fill="#B83B35" opacity="0.28" />
      <polygon points="30,29 36,31 32,33" fill="#FFF5F5" opacity="0.95" />
      <polygon points="50,29 44,31 48,33" fill="#FFF5F5" opacity="0.95" />
      <polygon points="37,40 43,40 40,44" fill="#9E2B2B" opacity="0.52" />
      <circle cx="14" cy="14" r="1.8" fill="#E06356" opacity="0.45" />
    </svg>`,

  // 🔮 預言家：完整水晶球＋底座＋魔法星芒
  seer: `
    <svg viewBox="0 0 88 58" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <circle cx="44" cy="25" r="19" fill="#7C5CE6" opacity="0.22" />
      <circle cx="44" cy="25" r="13.5" fill="#5B5BD6" opacity="0.3" />
      <path d="M36 19 Q42 13 50 17" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" opacity="0.88" />
      <path d="M29 45 Q44 39 59 45 L62 53 H26 Z" fill="#5B5BD6" opacity="0.38" />
      <path d="M16 18 L18 12 L20 18 L26 20 L20 22 L18 28 L16 22 L10 20 Z" fill="#7C5CE6" opacity="0.52" />
      <path d="M70 13 L71.5 9 L73 13 L77 14.5 L73 16 L71.5 20 L70 16 L66 14.5 Z" fill="#7C5CE6" opacity="0.55" />
    </svg>`,

  // 🧪 女巫：完整圓底魔藥燒瓶＋氣泡
  witch: `
    <svg viewBox="0 0 88 58" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <rect x="37" y="7" width="14" height="5" rx="2.5" fill="#0F766E" opacity="0.46" />
      <path d="M39 12 H49 V21 L61 42 Q64 51 54 53 H34 Q24 51 27 42 L39 21 Z" fill="#0F9B8E" opacity="0.28" stroke="#0F766E" stroke-width="1.6" stroke-opacity="0.36" />
      <path d="M29 40 Q44 35 59 40 L60 44 Q62 51 53 52 H35 Q26 51 28 44 Z" fill="#0F9B8E" opacity="0.42" />
      <circle cx="40" cy="31" r="2.8" fill="#FFFFFF" opacity="0.82" />
      <circle cx="48" cy="27" r="2" fill="#FFFFFF" opacity="0.75" />
      <circle cx="20" cy="22" r="3" fill="#14B8A6" opacity="0.45" />
      <circle cx="69" cy="18" r="2.4" fill="#14B8A6" opacity="0.48" />
      <circle cx="73" cy="29" r="1.8" fill="#0F9B8E" opacity="0.4" />
    </svg>`,

  // 🔫 獵人：完整狙擊準心＋羽箭
  hunter: `
    <svg viewBox="0 0 88 58" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <circle cx="44" cy="29" r="20" fill="#F59E0B" opacity="0.16" stroke="#D98218" stroke-width="2.4" stroke-opacity="0.48" />
      <circle cx="44" cy="29" r="11" fill="none" stroke="#D98218" stroke-width="2.2" stroke-opacity="0.55" />
      <circle cx="44" cy="29" r="3.8" fill="#B45309" opacity="0.62" />
      <line x1="44" y1="5" x2="44" y2="53" stroke="#D98218" stroke-width="2" stroke-opacity="0.46" />
      <line x1="20" y1="29" x2="68" y2="29" stroke="#D98218" stroke-width="2" stroke-opacity="0.46" />
      <path d="M64 11 L75 11 L75 22" fill="none" stroke="#B45309" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity="0.44" />
      <line x1="56" y1="29" x2="74" y2="11" stroke="#B45309" stroke-width="2.4" stroke-linecap="round" opacity="0.44" />
    </svg>`,

  // 🧑‍🌾 平民：完整溫馨小屋＋窗戶＋燈火
  villager: `
    <svg viewBox="0 0 88 58" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <circle cx="69" cy="14" r="7" fill="#3B82F6" opacity="0.24" />
      <polygon points="18,31 44,10 70,31" fill="#3B82F6" opacity="0.38" />
      <rect x="25" y="30" width="38" height="22" rx="3" fill="#2563EB" opacity="0.26" />
      <rect x="38" y="38" width="12" height="14" rx="2" fill="#FFFFFF" opacity="0.78" />
      <rect x="29" y="35" width="6" height="6" rx="1.5" fill="#FEF3C7" opacity="0.92" />
      <rect x="53" y="35" width="6" height="6" rx="1.5" fill="#FEF3C7" opacity="0.92" />
    </svg>`,

  // 🕵️ 誰是臥底・臥底：完整偵探帽＋放大鏡
  undercover: `
    <svg viewBox="0 0 88 58" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <ellipse cx="40" cy="31" rx="25" ry="6" fill="#E06356" opacity="0.35" />
      <path d="M23 30 L29 12 Q40 8 51 12 L57 30 Z" fill="#D4504A" opacity="0.4" />
      <circle cx="59" cy="40" r="9.5" fill="#FFF0ED" fill-opacity="0.65" stroke="#C8463D" stroke-width="2.8" stroke-opacity="0.55" />
      <line x1="66" y1="47" x2="75" y2="54" stroke="#C8463D" stroke-width="3.5" stroke-linecap="round" opacity="0.55" />
    </svg>`,

  // 🧧 誰是臥底・平民：完整微笑徽章＋星光
  civilian: `
    <svg viewBox="0 0 88 58" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <circle cx="44" cy="29" r="20" fill="#0F9B8E" opacity="0.24" stroke="#0F9B8E" stroke-width="2" stroke-opacity="0.36" />
      <circle cx="37" cy="25" r="2.6" fill="#0F645C" opacity="0.55" />
      <circle cx="51" cy="25" r="2.6" fill="#0F645C" opacity="0.55" />
      <path d="M35 33 Q44 41 53 33" fill="none" stroke="#0F645C" stroke-width="2.8" stroke-linecap="round" opacity="0.55" />
      <path d="M71 14 L72.5 10 L74 14 L78 15.5 L74 17 L72.5 21 L71 17 L67 15.5 Z" fill="#0F9B8E" opacity="0.5" />
    </svg>`,

  // 🃏 誰是臥底・白板：完整神秘問號卡
  white: `
    <svg viewBox="0 0 88 58" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <rect x="25" y="7" width="38" height="44" rx="7" transform="rotate(6 44 29)" fill="#F59E0B" opacity="0.22" stroke="#D98218" stroke-width="2.2" stroke-dasharray="4 3" stroke-opacity="0.55" />
      <text x="44" y="38" text-anchor="middle" font-size="25" font-weight="900" fill="#B45309" opacity="0.55">?</text>
    </svg>`,

  // 🔴 機密代碼・紅隊特務
  cn_red: `
    <svg viewBox="0 0 88 58" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <path d="M44 6 L64 14 V31 C64 43 54 50 44 54 C34 50 24 43 24 31 V14 Z" fill="#DF5B5B" opacity="0.28" stroke="#C84646" stroke-width="2" stroke-opacity="0.45" />
      <circle cx="44" cy="28" r="8.5" fill="none" stroke="#C84646" stroke-width="2.4" opacity="0.55" />
      <circle cx="44" cy="28" r="3.5" fill="#C84646" opacity="0.6" />
    </svg>`,

  // 🔵 機密代碼・藍隊特務
  cn_blue: `
    <svg viewBox="0 0 88 58" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <path d="M44 6 L64 14 V31 C64 43 54 50 44 54 C34 50 24 43 24 31 V14 Z" fill="#3B74E6" opacity="0.28" stroke="#2558C4" stroke-width="2" stroke-opacity="0.45" />
      <polygon points="44,17 47.5,25 56,28 47.5,31 44,39 40.5,31 32,28 40.5,25" fill="#2558C4" opacity="0.52" />
    </svg>`,

  // 💎 印加寶藏
  gem: `
    <svg viewBox="0 0 88 58" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <polygon points="28,12 60,12 72,26 44,52 16,26" fill="#F59E0B" opacity="0.26" stroke="#D98218" stroke-width="2" stroke-opacity="0.45" />
      <polyline points="16,26 72,26" stroke="#D98218" stroke-width="1.8" opacity="0.42" />
      <polyline points="28,12 44,26 60,12" fill="none" stroke="#D98218" stroke-width="1.8" opacity="0.42" />
    </svg>`,

  // 📡 心靈感應
  wave: `
    <svg viewBox="0 0 88 58" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <path d="M16 48 A28 28 0 0 1 72 48" fill="none" stroke="#5B5BD6" stroke-width="5" opacity="0.28" />
      <path d="M26 48 A18 18 0 0 1 62 48" fill="none" stroke="#0F9B8E" stroke-width="4" opacity="0.36" />
      <line x1="44" y1="48" x2="59" y2="24" stroke="#5B5BD6" stroke-width="3" stroke-linecap="round" opacity="0.55" />
      <circle cx="44" cy="48" r="4.5" fill="#5B5BD6" opacity="0.55" />
    </svg>`,

  // 🎉 其他派對遊戲
  party: `
    <svg viewBox="0 0 88 58" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <path d="M22 48 L36 16 L58 38 Z" fill="#5B5BD6" opacity="0.26" />
      <circle cx="62" cy="18" r="5" fill="#F59E0B" opacity="0.45" />
      <circle cx="71" cy="30" r="3.5" fill="#0F9B8E" opacity="0.45" />
      <path d="M48 12 L50 8 L52 12 L56 14 L52 16 L50 20 L48 16 L44 14 Z" fill="#5B5BD6" opacity="0.48" />
    </svg>`,
};

/**
 * 供翻開後的身分卡背面（大張卡片）嵌入角色插畫浮水印
 */
export function getRoleCardArt(roleKey) {
  const svg = ROLE_SVGS[roleKey];
  if (!svg) return '';
  return `<div class="role-card-art" aria-hidden="true">${svg}</div>`;
}

/**
 * 回傳結算頁該玩家卡片的背景樣式類別與角色背景插畫 HTML
 */
export function getGameOverRoleBackdrop(gId, summary, playerId) {
  let themeKey = '';

  if (gId === 'werewolf') {
    const role = summary?.rolesByUid?.[playerId];
    if (role && ROLE_SVGS[role]) themeKey = role;
  } else if (gId === 'undercover') {
    const role = summary?.rolesByUid?.[playerId];
    if (role && ROLE_SVGS[role]) themeKey = role;
  } else if (gId === 'codenames') {
    const isRed = (summary?.teams?.red || []).includes(playerId);
    themeKey = isRed ? 'cn_red' : 'cn_blue';
  } else if (gId === 'incan_gold') {
    themeKey = 'gem';
  } else if (gId === 'wavelength') {
    themeKey = 'wave';
  } else {
    themeKey = 'party';
  }

  if (!themeKey || !ROLE_SVGS[themeKey]) {
    return { className: '', html: '' };
  }

  return {
    className: `role-bg role-bg-${themeKey}`,
    html: `<div class="role-row-art" aria-hidden="true">${ROLE_SVGS[themeKey]}</div>`,
  };
}
