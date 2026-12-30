/**
 * 派對遊戲合輯註冊表（三款經典過年桌遊皆可直接遊玩）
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
    rules: [
      '<strong>秘密拿詞</strong>：大多數人拿到相同的「平民詞」，少數臥底拿到意思相近但不同的「臥底詞」（若開啟白板，白板玩家沒有詞）。',
      '<strong>輪流形容</strong>：依手機上的順序，每人用一句話形容自己的詞，<strong>不能直接講出詞裡的字</strong>，也不能太明顯讓臥底猜到。',
      '<strong>匿名投票</strong>：所有人講完後，在各自手機秘密投票選出最像臥底的人；最高票者出局並揭曉身分（平票則進入 PK 再投一次）。',
      '<strong>勝負條件</strong>：所有臥底出局則<strong>平民勝利</strong>；若臥底存活到人數大於等於平民（或最後僅剩 2 人），則<strong>臥底逆轉勝</strong>！',
    ],
  },
  {
    id: 'incan_gold',
    name: '印加寶藏',
    subtitle: '過年淘金版',
    icon: '💎',
    minPlayers: 2,
    maxPlayers: 12,
    duration: '8–12 分鐘',
    status: 'ready',
    description: '全員同步決定「繼續挖寶」或「見好就收」，踩到重複陷阱就全空！',
    rules: [
      '<strong>前進探險</strong>：每回合翻開一張牌——可能是大家平分的<strong>元寶寶石</strong>、值錢的<strong>古董神器</strong>，或是危險的<strong>陷阱</strong>。',
      '<strong>同步盲選</strong>：每翻完一張牌，洞內所有人在自己手機同時選擇「<strong>繼續往裡走</strong>」或「<strong>見好就收</strong>」。',
      '<strong>見好就收</strong>：選擇撤退的人把身上寶石安全存進紅包袋，並平分路邊散落寶石；若<strong>唯獨你 1 人撤退</strong>，還能獨吞路上的古董神器！',
      '<strong>洞穴崩塌</strong>：同一種陷阱出現<strong>第 2 次</strong>時立刻崩塌，還留在洞裡的人本輪寶石全歸零！跑完所有回合後紅包最多者奪冠。',
    ],
  },
  {
    id: 'just_one',
    name: '語破天機',
    subtitle: '默契猜詞版',
    icon: '✍️',
    minPlayers: 3,
    maxPlayers: 12,
    duration: '8–12 分鐘',
    status: 'ready',
    description: '大家秘密寫提示詞幫隊友猜題，撞詞會被系統自動消掉，笑料百出！',
    rules: [
      '<strong>分工合作</strong>：每回合輪流由 1 位玩家當<strong>猜題者</strong>（看不到謎底），其他人手機都會看到同一個謎底詞。',
      '<strong>秘密寫提示</strong>：每位提示者各自輸入<strong>一個簡短提示詞</strong>（不可包含謎底中的字），幫猜題者聯想出答案。',
      '<strong>撞詞消除</strong>：全員送出後，系統自動比對並<strong>消去重複的提示詞</strong>（也可手動點選消除太相似的詞），只剩獨特的提示給猜題者看！',
      '<strong>猜題得分</strong>：猜題者根據倖存的提示猜出答案，全隊一起累積默契星級與個人紅包積分！',
    ],
  },
];

export function getGameMeta(gameId) {
  return GAME_REGISTRY.find((g) => g.id === gameId) || GAME_REGISTRY[0];
}
