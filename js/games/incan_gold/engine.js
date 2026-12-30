import { getOrderedPlayers } from '../undercover/engine.js';

export const INCAN_DEFAULT_SETTINGS = {
  totalExpeditions: 5, // 3 或 5 輪探險
  enableArtifacts: true,
};

const TREASURE_VALUES = [1, 2, 3, 4, 5, 5, 7, 7, 9, 11, 11, 13, 14, 15, 17];

export const TRAP_TYPES = {
  snake: { id: 'snake', icon: '🐍', name: '青竹絲' },
  rock: { id: 'rock', icon: '🪨', name: '落石崩塌' },
  spider: { id: 'spider', icon: '🕷️', name: '巨型毒蛛' },
  fire: { id: 'fire', icon: '🔥', name: '年獸噴火' },
  ghost: { id: 'ghost', icon: '👹', name: '守墓機關' },
};

const ARTIFACT_DEFS = [
  { id: 'art_1', icon: '🏺', name: '翡翠玉白菜', value: 5 },
  { id: 'art_2', icon: '👑', name: '金龍鳳冠', value: 7 },
  { id: 'art_3', icon: '🐉', name: '傳國玉璽', value: 8 },
  { id: 'art_4', icon: '🏮', name: '百年金燈籠', value: 10 },
  { id: 'art_5', icon: '🪙', name: '聚寶金元寶', value: 12 },
];

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildFreshDeck(expeditionIndex, enableArtifacts, removedTraps = [], usedArtifacts = []) {
  const deck = [];

  TREASURE_VALUES.forEach((value, idx) => {
    deck.push({
      uid: `tr_${expeditionIndex}_${idx}`,
      type: 'treasure',
      value,
      icon: value >= 13 ? '👑' : value >= 7 ? '💎' : '🪙',
      label: `${value} 寶石`,
    });
  });

  // 每種陷阱原本有 3 張，若先前輪次觸發崩塌則永久移除 1 張該陷阱（原版印加寶藏經典規則）
  const removedCountByTrap = {};
  removedTraps.forEach((tid) => {
    removedCountByTrap[tid] = (removedCountByTrap[tid] || 0) + 1;
  });

  Object.values(TRAP_TYPES).forEach((trap) => {
    const count = Math.max(1, 3 - (removedCountByTrap[trap.id] || 0));
    for (let i = 0; i < count; i += 1) {
      deck.push({
        uid: `tp_${expeditionIndex}_${trap.id}_${i}`,
        type: 'trap',
        trapId: trap.id,
        icon: trap.icon,
        label: trap.name,
      });
    }
  });

  // 每輪依序加入 1 張尚未被拿走的古董神器
  if (enableArtifacts) {
    const usedSet = new Set(usedArtifacts);
    const available = ARTIFACT_DEFS.slice(0, expeditionIndex).filter((a) => !usedSet.has(a.id));
    available.forEach((art) => {
      deck.push({
        uid: `art_${expeditionIndex}_${art.id}`,
        type: 'artifact',
        artifactId: art.id,
        value: art.value,
        icon: art.icon,
        label: art.name,
      });
    });
  }

  return shuffle(deck);
}

/**
 * 開始一場全新《印加寶藏》並翻開第 1 輪第 1 張牌
 */
export function buildNewIncanMatch(publicState) {
  const players = getOrderedPlayers(publicState);
  if (players.length < 2) {
    throw new Error('《印加寶藏》至少需要 2 位玩家才能開始！');
  }

  const settings = { ...INCAN_DEFAULT_SETTINGS, ...(publicState.incanSettings || {}) };
  const matchId = (publicState.matchCount || 0) + 1;

  const banked = {};
  players.forEach((p) => {
    banked[p.id] = 0;
  });

  const startState = startExpeditionRound({
    matchId,
    expedition: 1,
    totalExpeditions: settings.totalExpeditions,
    enableArtifacts: settings.enableArtifacts,
    players,
    banked,
    removedTraps: [],
    usedArtifacts: [],
  });

  return {
    nextPublicPatch: {
      matchCount: matchId,
      game: startState.game,
    },
    hostMeta: startState.hostMeta,
  };
}

/**
 * 開始第 N 輪探險，自動翻出該輪第 1 張牌
 */
export function startExpeditionRound({
  matchId,
  expedition,
  totalExpeditions,
  enableArtifacts,
  players,
  banked,
  removedTraps = [],
  usedArtifacts = [],
}) {
  const deck = buildFreshDeck(expedition, enableArtifacts, removedTraps, usedArtifacts);
  const inCaveIds = players.map((p) => p.id);
  const pocketGems = {};
  inCaveIds.forEach((id) => {
    pocketGems[id] = 0;
  });

  const firstCard = deck.pop();
  let leftoverGems = 0;
  const pathCards = [firstCard];
  const trapsSeen = [];
  const artifactsOnPath = [];

  if (firstCard.type === 'treasure') {
    const share = Math.floor(firstCard.value / inCaveIds.length);
    const rem = firstCard.value % inCaveIds.length;
    inCaveIds.forEach((id) => {
      pocketGems[id] += share;
    });
    leftoverGems += rem;
  } else if (firstCard.type === 'trap') {
    trapsSeen.push(firstCard.trapId);
  } else if (firstCard.type === 'artifact') {
    artifactsOnPath.push(firstCard);
  }

  const game = {
    gameId: 'incan_gold',
    phase: 'incan_decide',
    matchId,
    expedition,
    totalExpeditions,
    step: 1,
    inCaveIds,
    returnedIds: [],
    decidedIds: [],
    pocketGems,
    bankedGems: { ...banked },
    leftoverGems,
    pathCards,
    trapsSeen,
    artifactsOnPath,
    lastEvent: {
      kind: 'card',
      title: `第 ${expedition} 輪洞穴開啟！`,
      detail:
        firstCard.type === 'treasure'
          ? `發現 ${firstCard.value} 顆寶石！每人先拿 ${Math.floor(firstCard.value / inCaveIds.length)} 顆，路邊剩 ${firstCard.value % inCaveIds.length} 顆。`
          : firstCard.type === 'artifact'
            ? `發現傳家古董「${firstCard.label}」（值 ${firstCard.value} 分）！唯有獨自撤退才能帶走。`
            : `遇到第 1 個陷阱「${firstCard.label}」！目前平安，但再踩到一次就會崩塌！`,
      returnedSummary: [],
    },
    roundEndReason: null,
    revealedSummary: null,
  };

  const hostMeta = {
    gameId: 'incan_gold',
    matchId,
    expedition,
    deck,
    removedTraps,
    usedArtifacts,
    enableArtifacts,
  };

  return { game, hostMeta };
}

/**
 * 結算本回合所有洞內玩家的「繼續 / 見好就收」選擇，並翻下一張牌或結束本輪
 */
export function resolveIncanStep(publicState, actionsMap, hostMeta) {
  const game = publicState.game;
  const players = publicState.players || {};
  const inCaveIds = game.inCaveIds || [];
  const stepKey = `${game.matchId}_${game.expedition}_${game.step}`;

  const stayingIds = [];
  const leavingIds = [];

  inCaveIds.forEach((uid) => {
    const act = actionsMap?.[uid];
    const choice = act?.incanKey === stepKey ? act.incanChoice : 'continue';
    if (choice === 'return') leavingIds.push(uid);
    else stayingIds.push(uid);
  });

  const pocketGems = { ...(game.pocketGems || {}) };
  const bankedGems = { ...(game.bankedGems || {}) };
  let leftoverGems = game.leftoverGems || 0;
  let artifactsOnPath = [...(game.artifactsOnPath || [])];
  const usedArtifacts = [...(hostMeta.usedArtifacts || [])];
  const removedTraps = [...(hostMeta.removedTraps || [])];
  const deck = [...(hostMeta.deck || [])];

  const returnedSummary = [];

  // 1. 先結算選擇「見好就收」的玩家
  if (leavingIds.length > 0) {
    const bonusPerLeaver = Math.floor(leftoverGems / leavingIds.length);
    leftoverGems = leftoverGems % leavingIds.length;

    let soloArtifactBonus = 0;
    const claimedArtifactNames = [];
    if (leavingIds.length === 1 && artifactsOnPath.length > 0) {
      artifactsOnPath.forEach((art) => {
        soloArtifactBonus += art.value;
        claimedArtifactNames.push(`${art.icon}${art.label}(+${art.value})`);
        usedArtifacts.push(art.artifactId);
      });
      artifactsOnPath = [];
    }

    leavingIds.forEach((uid) => {
      const gained = (pocketGems[uid] || 0) + bonusPerLeaver + soloArtifactBonus;
      bankedGems[uid] = (bankedGems[uid] || 0) + gained;
      pocketGems[uid] = 0;
      returnedSummary.push({
        id: uid,
        name: players[uid]?.name || '玩家',
        avatar: players[uid]?.avatar || '🧧',
        gained,
        bonus: bonusPerLeaver,
        artifacts: claimedArtifactNames,
      });
    });
  }

  const nextReturnedIds = [...(game.returnedIds || []), ...leavingIds];

  // 2. 若所有人都平安撤退（或牌庫抽完），結束本輪
  if (stayingIds.length === 0 || deck.length === 0) {
    return {
      nextGame: {
        ...game,
        phase: 'incan_round_end',
        inCaveIds: [],
        returnedIds: nextReturnedIds,
        decidedIds: [],
        pocketGems,
        bankedGems,
        leftoverGems,
        artifactsOnPath,
        lastEvent: {
          kind: 'all_safe',
          title: '🏕️ 全員平安撤退！',
          detail: '大家都把寶石安穩存進紅包袋，準備挑戰下一座寶藏洞穴！',
          returnedSummary,
        },
        roundEndReason: 'all_returned',
      },
      nextHostMeta: { ...hostMeta, deck, usedArtifacts, removedTraps },
    };
  }

  // 3. 還有人在洞內 → 翻開下一張探險卡！
  const nextCard = deck.pop();
  const pathCards = [...(game.pathCards || []), nextCard];
  const trapsSeen = [...(game.trapsSeen || [])];

  // 檢查是否踩到重複陷阱 → 洞穴崩塌！
  if (nextCard.type === 'trap' && trapsSeen.includes(nextCard.trapId)) {
    trapsSeen.push(nextCard.trapId);
    removedTraps.push(nextCard.trapId);

    const bustedNames = stayingIds.map((uid) => players[uid]?.name || '玩家');
    stayingIds.forEach((uid) => {
      pocketGems[uid] = 0;
    });

    return {
      nextGame: {
        ...game,
        phase: 'incan_round_end',
        step: (game.step || 1) + 1,
        inCaveIds: stayingIds,
        returnedIds: nextReturnedIds,
        decidedIds: [],
        pocketGems,
        bankedGems,
        leftoverGems,
        pathCards,
        trapsSeen,
        artifactsOnPath,
        lastEvent: {
          kind: 'bust',
          title: `💥 踩到第 2 張「${nextCard.icon} ${nextCard.label}」！洞穴崩塌！`,
          detail: `${bustedNames.join('、')} 留在洞內來不及逃跑，本輪手上的寶石全數歸零！`,
          returnedSummary,
        },
        roundEndReason: 'trap_bust',
      },
      nextHostMeta: { ...hostMeta, deck, usedArtifacts, removedTraps },
    };
  }

  // 沒崩塌：分配新卡片效果
  let eventTitle = '';
  let eventDetail = '';

  if (nextCard.type === 'treasure') {
    const share = Math.floor(nextCard.value / stayingIds.length);
    const rem = nextCard.value % stayingIds.length;
    stayingIds.forEach((uid) => {
      pocketGems[uid] = (pocketGems[uid] || 0) + share;
    });
    leftoverGems += rem;
    eventTitle = `${nextCard.icon} 挖到 ${nextCard.value} 顆寶石！`;
    eventDetail = `洞內 ${stayingIds.length} 人各分得 ${share} 顆，路邊目前累積 ${leftoverGems} 顆散落寶石。`;
  } else if (nextCard.type === 'artifact') {
    artifactsOnPath.push(nextCard);
    eventTitle = `${nextCard.icon} 發現古董「${nextCard.label}」！`;
    eventDetail = `價值 ${nextCard.value} 分！只要下回合唯獨你 1 人撤退就能獨吞！`;
  } else if (nextCard.type === 'trap') {
    trapsSeen.push(nextCard.trapId);
    eventTitle = `${nextCard.icon} 出現陷阱「${nextCard.label}」！`;
    eventDetail = `這是第 1 次遇到 ${nextCard.label}（目前安全），再翻到一張就會立刻崩塌！`;
  }

  return {
    nextGame: {
      ...game,
      phase: 'incan_decide',
      step: (game.step || 1) + 1,
      inCaveIds: stayingIds,
      returnedIds: nextReturnedIds,
      decidedIds: [],
      pocketGems,
      bankedGems,
      leftoverGems,
      pathCards,
      trapsSeen,
      artifactsOnPath,
      lastEvent: {
        kind: nextCard.type,
        title: eventTitle,
        detail: eventDetail,
        returnedSummary,
      },
    },
    nextHostMeta: { ...hostMeta, deck, usedArtifacts, removedTraps },
  };
}

/**
 * 計算《印加寶藏》最終紅包結算（累加至房間總分）
 */
export function buildIncanGameOver(publicState) {
  const game = publicState.game;
  const players = { ...(publicState.players || {}) };
  const banked = game.bankedGems || {};

  let maxGems = -1;
  Object.keys(players).forEach((uid) => {
    const g = banked[uid] || 0;
    if (g > maxGems) maxGems = g;
  });

  const winnerIds = Object.keys(players).filter((uid) => (banked[uid] || 0) === maxGems);
  const winnerNames = winnerIds.map((uid) => players[uid]?.name || '玩家').join('、');

  const scoreDeltas = {};
  Object.keys(players).forEach((uid) => {
    const gems = banked[uid] || 0;
    // 每顆寶石換算 5 元過年紅包，冠軍額外 +50 紅包
    const delta = gems * 5 + (winnerIds.includes(uid) ? 50 : 0);
    scoreDeltas[uid] = delta;
    players[uid] = {
      ...players[uid],
      score: (players[uid].score || 0) + delta,
    };
  });

  return {
    players,
    game: {
      ...game,
      phase: 'gameover',
      revealedSummary: {
        gameId: 'incan_gold',
        winner: 'incan',
        title: `🏆 淘金王：${winnerNames}！`,
        reason: `在 ${game.totalExpeditions} 輪探險中共奪下 ${Math.max(0, maxGems)} 顆寶石！`,
        bankedGems: banked,
        scoreDeltas,
      },
    },
  };
}

/**
 * AI 試玩機器人的見好就收策略
 */
export function decideBotIncanChoice(game, botId) {
  const trapsCount = (game.trapsSeen || []).length;
  const myPocket = game.pocketGems?.[botId] || 0;
  const artifacts = (game.artifactsOnPath || []).length;
  const riskScore = trapsCount * 0.22 + (myPocket >= 12 ? 0.35 : myPocket >= 6 ? 0.15 : 0) + (artifacts > 0 ? 0.18 : 0);
  return Math.random() < Math.min(0.85, riskScore) ? 'return' : 'continue';
}
