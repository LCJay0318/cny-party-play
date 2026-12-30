/**
 * 可擴充的派對遊戲註冊表
 * 未來新增《印加寶藏》、《語破天機》、《阿瓦隆》時，只需在此註冊新模組即可共用房間大廳與即時同步層。
 */
export const GAME_REGISTRY = [
  {
    id: 'undercover',
    name: '誰是臥底',
    subtitle: '過年派對版',
    icon: '🕵️',
    minPlayers: 3,
    maxPlayers: 12,
    duration: '5–10 分鐘',
    status: 'ready',
    description: '每人手機秘密拿一個詞，輪流形容、匿名投票揪出詞彙不同的臥底！',
  },
  {
    id: 'incan_gold',
    name: '印加寶藏',
    subtitle: '即將推出',
    icon: '💎',
    minPlayers: 3,
    maxPlayers: 10,
    duration: '10 分鐘',
    status: 'coming_soon',
    description: '全員同時決定繼續挖寶或見好就收，考驗過年賭徒心理。',
  },
  {
    id: 'just_one',
    name: '語破天機',
    subtitle: '即將推出',
    icon: '✍️',
    minPlayers: 3,
    maxPlayers: 8,
    duration: '10 分鐘',
    status: 'coming_soon',
    description: '大家一起寫提示詞幫隊友猜題，撞詞會被系統自動消掉！',
  },
];

export function getGameMeta(gameId) {
  return GAME_REGISTRY.find((g) => g.id === gameId) || GAME_REGISTRY[0];
}
