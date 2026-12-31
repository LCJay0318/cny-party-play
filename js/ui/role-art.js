/**
 * 結算頁各遊戲角色的背景插畫 SVG 與主題樣式
 * 採輕量內嵌向量插畫，零外部圖檔延遲且確保前景文字清晰可讀
 */

const ROLE_SVGS = {
  // 🐺 狼人：滿月與仰天狼影
  wolf: `
    <svg viewBox="0 0 180 76" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <circle cx="142" cy="24" r="18" fill="#FDA4AF" opacity="0.55" />
      <path d="M98 76 L114 48 L120 34 L126 42 L134 30 L137 44 L148 42 L156 50 L150 56 L160 66 L166 76 Z" fill="#E11D48" opacity="0.22" />
      <path d="M126 48 L131 46 L129 51 Z" fill="#FFF1F2" opacity="0.8" />
      <circle cx="94" cy="18" r="2" fill="#FB7185" opacity="0.55" />
      <circle cx="108" cy="12" r="1.6" fill="#FB7185" opacity="0.45" />
      <circle cx="168" cy="16" r="2.2" fill="#FB7185" opacity="0.5" />
    </svg>`,

  // 🔮 預言家：水晶球與星芒
  seer: `
    <svg viewBox="0 0 180 76" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <circle cx="136" cy="36" r="24" fill="#A78BFA" opacity="0.24" />
      <circle cx="136" cy="36" r="16" fill="#7C3AED" opacity="0.22" />
      <path d="M128 28 Q134 22 142 26" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" opacity="0.7" />
      <path d="M118 62 Q136 54 154 62 L158 72 L114 72 Z" fill="#6D28D9" opacity="0.24" />
      <path d="M102 22 L104 16 L106 22 L112 24 L106 26 L104 32 L102 26 L96 24 Z" fill="#7C3AED" opacity="0.32" />
      <path d="M164 18 L165.5 14 L167 18 L171 19.5 L167 21 L165.5 25 L164 21 L160 19.5 Z" fill="#7C3AED" opacity="0.36" />
    </svg>`,

  // 🧪 女巫：魔藥燒瓶與氣泡
  witch: `
    <svg viewBox="0 0 180 76" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <path d="M130 18 H144 V28 L158 56 Q162 66 151 68 H123 Q112 66 116 56 L130 28 Z" fill="#0D9488" opacity="0.22" />
      <path d="M120 52 Q137 47 154 52 L157 59 Q159 66 150 67 H124 Q115 66 117 59 Z" fill="#059669" opacity="0.28" />
      <rect x="127" y="13" width="20" height="5" rx="2.5" fill="#0F766E" opacity="0.3" />
      <circle cx="132" cy="40" r="3" fill="#34D399" opacity="0.55" />
      <circle cx="142" cy="34" r="2.2" fill="#34D399" opacity="0.5" />
      <circle cx="110" cy="24" r="3.5" fill="#10B981" opacity="0.28" />
      <circle cx="164" cy="28" r="2.5" fill="#10B981" opacity="0.32" />
    </svg>`,

  // 🔫 獵人：狙擊準心與羽箭
  hunter: `
    <svg viewBox="0 0 180 76" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <circle cx="138" cy="38" r="22" fill="none" stroke="#D97706" stroke-width="2.5" opacity="0.28" />
      <circle cx="138" cy="38" r="11" fill="none" stroke="#D97706" stroke-width="2" opacity="0.34" />
      <circle cx="138" cy="38" r="3.5" fill="#B45309" opacity="0.4" />
      <line x1="138" y1="10" x2="138" y2="66" stroke="#D97706" stroke-width="2" opacity="0.26" />
      <line x1="110" y1="38" x2="166" y2="38" stroke="#D97706" stroke-width="2" opacity="0.26" />
      <path d="M94 56 L118 32" stroke="#B45309" stroke-width="2.5" stroke-linecap="round" opacity="0.24" />
    </svg>`,

  // 🧑‍🌾 平民：平安燈籠與村莊屋簷
  villager: `
    <svg viewBox="0 0 180 76" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <path d="M96 76 L118 46 L140 76 Z" fill="#0284C7" opacity="0.14" />
      <path d="M126 76 L148 40 L172 76 Z" fill="#0369A1" opacity="0.18" />
      <rect x="142" y="56" width="12" height="14" rx="2" fill="#E0F2FE" opacity="0.65" />
      <circle cx="116" cy="24" r="11" fill="#38BDF8" opacity="0.24" />
      <path d="M154 20 Q162 14 170 20" fill="none" stroke="#0284C7" stroke-width="2" stroke-linecap="round" opacity="0.25" />
    </svg>`,

  // 🕵️ 誰是臥底・臥底
  undercover: `
    <svg viewBox="0 0 180 76" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <ellipse cx="136" cy="40" rx="28" ry="7" fill="#DC2626" opacity="0.2" />
      <path d="M118 39 L124 18 Q136 14 148 18 L154 39 Z" fill="#DC2626" opacity="0.24" />
      <circle cx="146" cy="54" r="11" fill="none" stroke="#B91C1C" stroke-width="3" opacity="0.28" />
      <line x1="154" y1="62" x2="164" y2="71" stroke="#B91C1C" stroke-width="3.5" stroke-linecap="round" opacity="0.3" />
    </svg>`,

  // 🧧 誰是臥底・平民
  civilian: `
    <svg viewBox="0 0 180 76" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <ellipse cx="138" cy="38" rx="18" ry="22" fill="#0D9488" opacity="0.2" />
      <line x1="138" y1="10" x2="138" y2="68" stroke="#0F766E" stroke-width="2" opacity="0.25" />
      <rect x="130" y="14" width="16" height="4" rx="2" fill="#0F766E" opacity="0.3" />
      <rect x="130" y="58" width="16" height="4" rx="2" fill="#0F766E" opacity="0.3" />
      <path d="M98 54 Q108 44 118 54 Q124 48 130 56" fill="none" stroke="#14B8A6" stroke-width="2.5" stroke-linecap="round" opacity="0.28" />
    </svg>`,

  // 🃏 誰是臥底・白板
  white: `
    <svg viewBox="0 0 180 76" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <rect x="116" y="14" width="38" height="48" rx="7" transform="rotate(8 135 38)" fill="#F59E0B" opacity="0.2" stroke="#D97706" stroke-width="2" stroke-dasharray="4 3" />
      <text x="135" y="47" text-anchor="middle" font-size="24" font-weight="900" fill="#B45309" opacity="0.34">?</text>
    </svg>`,

  // 🔴 機密代碼・紅隊特務
  cn_red: `
    <svg viewBox="0 0 180 76" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <path d="M138 12 L160 22 V42 C160 56 149 65 138 70 C127 65 116 56 116 42 V22 Z" fill="#DC2626" opacity="0.2" />
      <circle cx="138" cy="38" r="10" fill="none" stroke="#DC2626" stroke-width="2.5" opacity="0.34" />
      <circle cx="138" cy="38" r="4" fill="#DC2626" opacity="0.36" />
    </svg>`,

  // 🔵 機密代碼・藍隊特務
  cn_blue: `
    <svg viewBox="0 0 180 76" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <path d="M138 12 L160 22 V42 C160 56 149 65 138 70 C127 65 116 56 116 42 V22 Z" fill="#2563EB" opacity="0.2" />
      <polygon points="138,24 142,34 152,38 142,42 138,52 134,42 124,38 134,34" fill="#1D4ED8" opacity="0.3" />
    </svg>`,

  // 💎 印加寶藏
  gem: `
    <svg viewBox="0 0 180 76" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <polygon points="122,22 154,22 166,38 138,66 110,38" fill="#F59E0B" opacity="0.2" />
      <polyline points="110,38 166,38" stroke="#D97706" stroke-width="2" opacity="0.28" />
      <polyline points="122,22 138,38 154,22" fill="none" stroke="#D97706" stroke-width="2" opacity="0.28" />
    </svg>`,

  // 📡 心靈感應
  wave: `
    <svg viewBox="0 0 180 76" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <path d="M106 66 A34 34 0 0 1 174 66" fill="none" stroke="#0D9488" stroke-width="5" opacity="0.18" />
      <path d="M118 66 A22 22 0 0 1 162 66" fill="none" stroke="#0D9488" stroke-width="4" opacity="0.24" />
      <circle cx="140" cy="64" r="5" fill="#0D9488" opacity="0.32" />
    </svg>`,

  // 🎨 你畫我猜 / ✍️ 語破天機 / 🤥 唬爛王
  party: `
    <svg viewBox="0 0 180 76" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <circle cx="144" cy="36" r="22" fill="#F59E0B" opacity="0.14" />
      <circle cx="122" cy="52" r="14" fill="#DC2626" opacity="0.12" />
      <path d="M158 18 L160 13 L162 18 L167 20 L162 22 L160 27 L158 22 L153 20 Z" fill="#D97706" opacity="0.32" />
    </svg>`,
};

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
