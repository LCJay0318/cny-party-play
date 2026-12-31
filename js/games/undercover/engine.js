import { pickRandomWordPair } from './words.js';

export const DEFAULT_SETTINGS = {
  wordPack: 'cny', // 'cny' | 'food' | 'life' | 'all'
  undercoverCount: 0, // 0 = 自動依人數決定
  hasWhiteCard: false,
  turnSeconds: 45, // 0 = 不限時
  customCivilianWord: '',
  customUndercoverWord: '',
};

export const AVATAR_LIST = ['🧧', '🏮', '🦁', '🐉', '🍊', '🥟', '🀄', '🎆', '🐱', '🐶', '🦊', '🐼'];

const BOT_NAMES = ['小福氣', '大吉橘', '招財貓', '元寶哥', '年糕妹', '紅包王', '麻將神', '鞭炮俠'];
const BOT_LINES = [
  '這個我每年過年都會遇到，超有感覺！',
  '其實平常也有，但過年氣氛特別濃。',
  '我覺得它跟大家想的應該很接近啦～',
  '不要懷疑我，我拿到這個詞超正常的！',
  '提示不能講太白，總之大人小孩都知道。',
  '剛剛前面那位講得有點怪怪的喔…',
];

export function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getOrderedPlayers(publicState) {
  const map = publicState?.players || {};
  return Object.values(map).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
}

export function getAlivePlayers(publicState) {
  const eliminated = new Set(publicState?.game?.eliminatedIds || []);
  return getOrderedPlayers(publicState).filter((p) => !eliminated.has(p.id));
}

export function computeRecommendedUndercovers(playerCount) {
  if (playerCount <= 5) return 1;
  if (playerCount <= 8) return 2;
  return 3;
}

export function createInitialRoomState({ roomCode, hostPlayer, gameId = 'undercover' }) {
  return {
    roomCode,
    gameId,
    hostId: hostPlayer.id,
    createdAt: Date.now(),
    matchCount: 0,
    usedPairs: [],
    settings: { ...DEFAULT_SETTINGS },
    players: {
      [hostPlayer.id]: hostPlayer,
    },
    game: {
      phase: 'lobby',
      matchId: 0,
      round: 0,
      eliminatedIds: [],
      turnOrder: [],
      currentSpeakerIndex: 0,
      turnStartedAt: 0,
      readyIds: [],
      votedIds: [],
      tieRound: 0,
      tieCandidates: [],
      lastClueLog: [],
      voteResult: null,
      revealedSummary: null,
    },
  };
}

export function createBotPlayer(existingPlayers) {
  const usedNames = new Set(existingPlayers.map((p) => p.name));
  const usedAvatars = new Set(existingPlayers.map((p) => p.avatar));
  const name = BOT_NAMES.find((n) => !usedNames.has(n)) || `試玩員${existingPlayers.length + 1}`;
  const avatar = AVATAR_LIST.find((a) => !usedAvatars.has(a)) || '🤖';
  const id = `bot_${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    name,
    avatar,
    score: 0,
    online: true,
    isBot: true,
    joinedAt: Date.now() + Math.floor(Math.random() * 50),
  };
}

/**
 * 開始新的一局《誰是臥底》，回傳 { nextPublicPatch, secretsByUid, hostMeta }
 */
export function buildNewMatch(publicState) {
  const players = getOrderedPlayers(publicState);
  if (players.length < 3) {
    throw new Error('至少需要 3 位玩家才能開始遊戲！');
  }

  const settings = { ...DEFAULT_SETTINGS, ...(publicState.settings || {}) };
  const matchId = (publicState.matchCount || 0) + 1;

  // 決定詞組（支援自訂詞彙或內建台灣過年詞庫）
  let civilianWord = (settings.customCivilianWord || '').trim();
  let undercoverWord = (settings.customUndercoverWord || '').trim();
  let pairKey = null;

  if (!civilianWord || !undercoverWord || civilianWord === undercoverWord) {
    const picked = pickRandomWordPair(settings.wordPack, publicState.usedPairs || []);
    civilianWord = picked.civilianWord;
    undercoverWord = picked.undercoverWord;
    pairKey = picked.pairKey;
  }

  // 計算各角色數量
  let undercoverCount =
    settings.undercoverCount > 0
      ? settings.undercoverCount
      : computeRecommendedUndercovers(players.length);
  const maxUndercover = Math.max(1, Math.floor((players.length - 1) / 2));
  undercoverCount = Math.min(undercoverCount, maxUndercover);

  const whiteCount = settings.hasWhiteCard && players.length >= 4 ? 1 : 0;
  if (undercoverCount + whiteCount >= players.length - 1) {
    undercoverCount = Math.max(1, players.length - 2 - whiteCount);
  }

  // 隨機分配身分
  const shuffledIds = shuffle(players.map((p) => p.id));
  const rolesByUid = {};
  const secretsByUid = {};

  shuffledIds.forEach((uid, idx) => {
    let role = 'civilian';
    let word = civilianWord;
    if (idx < undercoverCount) {
      role = 'undercover';
      word = undercoverWord;
    } else if (idx < undercoverCount + whiteCount) {
      role = 'white';
      word = '【白板・無詞彙】';
    }
    rolesByUid[uid] = role;
    secretsByUid[uid] = {
      matchId,
      role,
      word,
      isWhite: role === 'white',
    };
  });

  // 隨機排定發言順序（首輪盡量不讓白板第一位發言）
  let turnOrder = shuffle(players.map((p) => p.id));
  if (whiteCount > 0 && rolesByUid[turnOrder[0]] === 'white' && turnOrder.length > 1) {
    [turnOrder[0], turnOrder[turnOrder.length - 1]] = [turnOrder[turnOrder.length - 1], turnOrder[0]];
  }

  const usedPairs = pairKey
    ? [...(publicState.usedPairs || []).slice(-30), pairKey]
    : publicState.usedPairs || [];

  const hostMeta = {
    matchId,
    civilianWord,
    undercoverWord,
    rolesByUid,
  };

  const nextPublicPatch = {
    matchCount: matchId,
    usedPairs,
    game: {
      phase: 'reveal',
      matchId,
      round: 1,
      totalPlayers: players.length,
      undercoverCount,
      whiteCount,
      eliminatedIds: [],
      revealedRoles: {},
      turnOrder,
      currentSpeakerIndex: 0,
      turnStartedAt: Date.now(),
      readyIds: [],
      votedIds: [],
      tieRound: 0,
      tieCandidates: [],
      lastClueLog: [],
      voteResult: null,
      revealedSummary: null,
    },
  };

  return { nextPublicPatch, secretsByUid, hostMeta };
}

/**
 * 檢查勝負條件
 * 回傳 null（繼續遊戲）或 { winner: 'civilians' | 'undercover' | 'white', reason: string }
 */
export function evaluateWinCondition(publicState, hostMeta, eliminatedIds) {
  const players = getOrderedPlayers(publicState);
  const elimSet = new Set(eliminatedIds);
  const alive = players.filter((p) => !elimSet.has(p.id));
  const roles = hostMeta?.rolesByUid || {};

  let aliveCiv = 0;
  let aliveUnd = 0;
  let aliveWhite = 0;

  alive.forEach((p) => {
    const r = roles[p.id] || 'civilian';
    if (r === 'undercover') aliveUnd += 1;
    else if (r === 'white') aliveWhite += 1;
    else aliveCiv += 1;
  });

  // 所有臥底與白板都被抓出 → 平民勝利
  if (aliveUnd === 0 && aliveWhite === 0) {
    return {
      winner: 'civilians',
      title: '🧧 平民陣營大獲全勝！',
      reason: '所有臥底都已被成功揪出，團圓平安過好年！',
    };
  }

  // 臥底數量 >= 平民數量，或總存活 <= 2 且仍有臥底 → 臥底勝利
  if (aliveUnd > 0 && (aliveUnd >= aliveCiv + aliveWhite || alive.length <= 2)) {
    return {
      winner: 'undercover',
      title: '🕵️ 臥底陣營逆轉勝！',
      reason: '臥底成功潛伏到最後，全場都被騙過啦！',
    };
  }

  // 沒有臥底了，但白板撐到最後兩人 → 白板勝利
  if (aliveUnd === 0 && aliveWhite > 0 && alive.length <= 2) {
    return {
      winner: 'white',
      title: '🃏 白板玩家奇蹟獲勝！',
      reason: '完全沒詞也能演到最後，演技堪稱奧斯卡！',
    };
  }

  return null;
}

/**
 * 統計匿名投票結果
 */
export function tallyVotes(publicState, actionsMap, hostMeta) {
  const game = publicState.game;
  const alive = getAlivePlayers(publicState);
  const aliveSet = new Set(alive.map((p) => p.id));
  const validCandidates =
    game.tieCandidates && game.tieCandidates.length > 0
      ? new Set(game.tieCandidates)
      : aliveSet;

  const voteKey = `${game.matchId}_${game.round}_${game.tieRound}`;
  const tally = {}; // targetId -> [voterId, ...]

  alive.forEach((voter) => {
    const act = actionsMap?.[voter.id];
    const targetId = act?.voteKey === voteKey ? act.voteTarget : null;
    if (targetId && validCandidates.has(targetId) && targetId !== voter.id) {
      if (!tally[targetId]) tally[targetId] = [];
      tally[targetId].push(voter.id);
    }
  });

  // 找出最高票
  let maxVotes = 0;
  Object.values(tally).forEach((voters) => {
    if (voters.length > maxVotes) maxVotes = voters.length;
  });

  const topIds = Object.keys(tally).filter((id) => tally[id].length === maxVotes && maxVotes > 0);

  // 沒人投票或平票
  if (topIds.length === 0 || topIds.length > 1) {
    const isFinalTie = (game.tieRound || 0) >= 1 || topIds.length === 0;
    return {
      isTie: true,
      isFinalTie,
      tiedIds: topIds,
      tally,
      eliminatedId: null,
      eliminatedRole: null,
      winInfo: null,
    };
  }

  const eliminatedId = topIds[0];
  const eliminatedRole = hostMeta?.rolesByUid?.[eliminatedId] || 'civilian';
  const nextEliminatedIds = [...(game.eliminatedIds || []), eliminatedId];
  const winInfo = evaluateWinCondition(publicState, hostMeta, nextEliminatedIds);

  return {
    isTie: false,
    isFinalTie: false,
    tiedIds: [],
    tally,
    eliminatedId,
    eliminatedRole,
    winInfo,
  };
}

/**
 * 計算本局結束後的紅包積分更新
 */
export function buildGameOverUpdate(publicState, hostMeta, winInfo) {
  const players = { ...(publicState.players || {}) };
  const roles = hostMeta?.rolesByUid || {};
  const elimSet = new Set(publicState.game.eliminatedIds || []);
  const scoreDeltas = {};

  Object.keys(players).forEach((uid) => {
    const role = roles[uid] || 'civilian';
    const survived = !elimSet.has(uid);
    let delta = 20; // 過年參與安慰紅包

    const isWinner =
      (winInfo.winner === 'civilians' && role === 'civilian') ||
      (winInfo.winner === 'undercover' && role === 'undercover') ||
      (winInfo.winner === 'white' && role === 'white');

    if (isWinner) {
      delta = role === 'civilian' ? 100 : 150;
      if (survived) delta += 30;
    }

    scoreDeltas[uid] = delta;
    players[uid] = {
      ...players[uid],
      score: (players[uid].score || 0) + delta,
    };
  });

  return {
    players,
    game: {
      ...publicState.game,
      phase: 'gameover',
      revealedSummary: {
        winner: winInfo.winner,
        title: winInfo.title,
        reason: winInfo.reason,
        civilianWord: hostMeta.civilianWord,
        undercoverWord: hostMeta.undercoverWord,
        rolesByUid: roles,
        scoreDeltas,
      },
    },
  };
}

export function getRandomBotLine() {
  return BOT_LINES[Math.floor(Math.random() * BOT_LINES.length)];
}

export function roleLabel(role) {
  if (role === 'undercover') return '🕵️ 臥底';
  if (role === 'white') return '🃏 白板';
  return '🧧 平民';
}
