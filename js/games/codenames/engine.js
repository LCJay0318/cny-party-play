import { getOrderedPlayers, shuffle } from '../undercover/engine.js';
import { normalizeTerm } from '../just_one/engine.js';
import { pickCodenamesBoardWords } from './words.js';

export const CODENAMES_DEFAULT_SETTINGS = {
  wordPack: 'all', // 'all' | 'cny' | 'classic'
  gridSize: 20, // 20 (4x5 手機好點) | 25 (5x5 經典)
};

/**
 * 自動將玩家均分為紅藍兩隊，並指定兩位隊長
 */
export function autoAssignCodenamesTeams(players) {
  const ordered = shuffle(players.map((p) => p.id));
  const red = [];
  const blue = [];
  ordered.forEach((uid, idx) => {
    if (idx % 2 === 0) red.push(uid);
    else blue.push(uid);
  });
  return {
    teams: { red, blue },
    spymasters: {
      red: red[0] || null,
      blue: blue[0] || null,
    },
  };
}

/**
 * 開啟全新一局《機密代碼》（先進入分隊與選隊長畫面 cn_setup）
 */
export function buildNewCodenamesMatch(publicState) {
  const players = getOrderedPlayers(publicState);
  if (players.length < 4) {
    throw new Error('《機密代碼》至少需要 4 位玩家（紅藍兩隊各至少 2 人）！');
  }
  const settings = { ...CODENAMES_DEFAULT_SETTINGS, ...(publicState.codenamesSettings || {}) };
  const matchId = (publicState.matchCount || 0) + 1;
  const { teams, spymasters } = autoAssignCodenamesTeams(players);

  const game = {
    gameId: 'codenames',
    phase: 'cn_setup',
    matchId,
    gridSize: settings.gridSize,
    wordPack: settings.wordPack,
    teams,
    spymasters,
    firstTeam: 'red',
    activeTeam: 'red',
    board: [], // [{ idx, word, revealed, color: null | 'red'|'blue'|'neutral'|'assassin' }]
    remaining: { red: 0, blue: 0 },
    currentClue: null, // { word, count, guessesLeft, team }
    clueLog: [],
    lastEvent: '',
    revealedSummary: null,
  };

  const hostMeta = {
    gameId: 'codenames',
    matchId,
    keymap: [],
    tags: [],
  };

  return {
    nextPublicPatch: {
      matchCount: matchId,
      game,
    },
    secretsByUid: {},
    hostMeta,
  };
}

/**
 * 分隊確認後正式發牌，並僅將顏色密圖寄給紅藍兩位隊長！
 */
export function dealCodenamesBoard(publicState) {
  const game = publicState.game;
  const players = getOrderedPlayers(publicState);
  const red = game.teams?.red || [];
  const blue = game.teams?.blue || [];
  if (red.length < 2 || blue.length < 2) {
    throw new Error('紅隊與藍隊每隊至少要有 2 人（1 位隊長 + 1 位隊員）！');
  }

  const redSpy = red.includes(game.spymasters?.red) ? game.spymasters.red : red[0];
  const blueSpy = blue.includes(game.spymasters?.blue) ? game.spymasters.blue : blue[0];

  const gridSize = game.gridSize === 25 ? 25 : 20;
  const firstTeam = Math.random() < 0.5 ? 'red' : 'blue';
  const secondTeam = firstTeam === 'red' ? 'blue' : 'red';
  const firstCount = gridSize === 25 ? 9 : 8;
  const secondCount = gridSize === 25 ? 8 : 7;
  const neutralCount = gridSize - firstCount - secondCount - 1;

  const colors = [];
  for (let i = 0; i < firstCount; i += 1) colors.push(firstTeam);
  for (let i = 0; i < secondCount; i += 1) colors.push(secondTeam);
  for (let i = 0; i < neutralCount; i += 1) colors.push('neutral');
  colors.push('assassin');
  const keymap = shuffle(colors);

  const pickedWords = pickCodenamesBoardWords(game.wordPack || 'all', gridSize);
  const board = pickedWords.map((item, idx) => ({
    idx,
    word: item.word,
    revealed: false,
    color: null,
  }));
  const tags = pickedWords.map((item) => item.tag);

  const secretsByUid = {};
  players.forEach((p) => {
    const isSpymaster = p.id === redSpy || p.id === blueSpy;
    const team = red.includes(p.id) ? 'red' : 'blue';
    secretsByUid[p.id] = {
      gameId: 'codenames',
      matchId: game.matchId,
      team,
      isSpymaster,
      keymap: isSpymaster ? keymap : null,
    };
  });

  const hostMeta = {
    gameId: 'codenames',
    matchId: game.matchId,
    keymap,
    tags,
  };

  const nextGame = {
    ...game,
    phase: 'cn_clue',
    spymasters: { red: redSpy, blue: blueSpy },
    firstTeam,
    activeTeam: firstTeam,
    board,
    remaining: {
      red: firstTeam === 'red' ? firstCount : secondCount,
      blue: firstTeam === 'blue' ? firstCount : secondCount,
    },
    currentClue: null,
    clueLog: [],
    lastEvent: `${firstTeam === 'red' ? '🔴 紅隊' : '🔵 藍隊'}先攻！請隊長看色卡並給出線索`,
  };

  return { nextGame, secretsByUid, hostMeta };
}

/**
 * 檢查隊長線索詞是否合法（不能直接包含未翻開詞卡的字）
 */
export function validateCodenamesClue(clueRaw, board = []) {
  const clue = String(clueRaw || '').trim();
  const norm = normalizeTerm(clue);
  if (!norm) return '請輸入一個線索詞！';
  if (clue.length > 8) return '線索詞最多 8 個字！';
  for (const tile of board) {
    if (tile.revealed) continue;
    const tileNorm = normalizeTerm(tile.word);
    if (tileNorm && (norm === tileNorm || norm.includes(tileNorm) || tileNorm.includes(norm))) {
      return `線索詞不能直接包含桌上未翻開的「${tile.word}」！`;
    }
  }
  return null;
}

/**
 * 處理隊員翻開一張詞卡
 */
export function resolveCodenamesPick(publicState, hostMeta, tileIdx, pickerId) {
  const game = publicState.game;
  const board = (game.board || []).map((t) => ({ ...t }));
  const tile = board[tileIdx];
  if (!tile || tile.revealed) return null;

  const trueColor = hostMeta?.keymap?.[tileIdx] || 'neutral';
  tile.revealed = true;
  tile.color = trueColor;

  const activeTeam = game.activeTeam;
  const otherTeam = activeTeam === 'red' ? 'blue' : 'red';
  const pickerName = publicState.players?.[pickerId]?.name || '特務';
  const teamLabel = activeTeam === 'red' ? '🔴 紅隊' : '🔵 藍隊';

  const remaining = {
    red: board.filter((t, i) => !t.revealed && hostMeta.keymap[i] === 'red').length,
    blue: board.filter((t, i) => !t.revealed && hostMeta.keymap[i] === 'blue').length,
  };

  // 將本張翻開的卡片寫入當前回合的提示紀錄
  const clueLog = Array.isArray(game.clueLog)
    ? game.clueLog.map((entry) => ({
        ...entry,
        picks: Array.isArray(entry.picks) ? [...entry.picks] : [],
      }))
    : [];
  if (clueLog.length > 0) {
    clueLog[clueLog.length - 1].picks.push({
      word: tile.word,
      color: trueColor,
      pickerName,
    });
  }

  // 1. 踩到黑衣殺手 -> 立即落敗！
  if (trueColor === 'assassin') {
    return buildCodenamesGameOver(publicState, hostMeta, {
      winnerTeam: otherTeam,
      board,
      remaining,
      clueLog,
      reason: `${teamLabel}的 ${pickerName} 不慎翻開了黑衣殺手「${tile.word}」☠️，${otherTeam === 'red' ? '🔴 紅隊' : '🔵 藍隊'}直接獲勝！`,
    });
  }

  // 2. 任一隊找齊全部特務 -> 立即獲勝！
  if (remaining.red === 0 || remaining.blue === 0) {
    const winnerTeam = remaining.red === 0 ? 'red' : 'blue';
    return buildCodenamesGameOver(publicState, hostMeta, {
      winnerTeam,
      board,
      remaining,
      clueLog,
      reason: `${winnerTeam === 'red' ? '🔴 紅隊' : '🔵 藍隊'}率先找齊所有己方機密特務，任務圓滿成功！`,
    });
  }

  // 3. 翻中己方顏色 -> 可繼續猜（直到次數用完）
  if (trueColor === activeTeam) {
    const nextGuessesLeft = Math.max(0, (game.currentClue?.guessesLeft ?? 1) - 1);
    const keepTurn = nextGuessesLeft > 0;
    return {
      game: {
        ...game,
        phase: keepTurn ? 'cn_guess' : 'cn_clue',
        activeTeam: keepTurn ? activeTeam : otherTeam,
        board,
        remaining,
        clueLog,
        currentClue: keepTurn ? { ...game.currentClue, guessesLeft: nextGuessesLeft } : null,
        lastEvent: keepTurn
          ? `✅ ${pickerName} 翻中「${tile.word}」！${teamLabel}可繼續猜或結束回合`
          : `✅ ${pickerName} 翻中「${tile.word}」！本輪猜題次數用完，換${otherTeam === 'red' ? '🔴 紅隊' : '🔵 藍隊'}`,
      },
    };
  }

  // 4. 翻中路人或敵隊 -> 立即換隊！
  const hitLabel = trueColor === 'neutral' ? '無辜路人 ⬜' : `對手特務 ${otherTeam === 'red' ? '🔴' : '🔵'}`;
  return {
    game: {
      ...game,
      phase: 'cn_clue',
      activeTeam: otherTeam,
      board,
      remaining,
      clueLog,
      currentClue: null,
      lastEvent: `${pickerName} 翻開「${tile.word}」竟是${hitLabel}！回合結束，換${otherTeam === 'red' ? '🔴 紅隊' : '🔵 藍隊'}`,
    },
  };
}

/**
 * 結算整局《機密代碼》與紅包榜
 */
export function buildCodenamesGameOver(publicState, hostMeta, { winnerTeam, board, remaining, clueLog, reason }) {
  const players = { ...(publicState.players || {}) };
  const game = publicState.game;
  const fullBoard = board.map((t, i) => ({
    ...t,
    color: hostMeta?.keymap?.[i] || t.color || 'neutral',
  }));
  const finalClueLog = Array.isArray(clueLog) ? clueLog : Array.isArray(game.clueLog) ? game.clueLog : [];
  const winners = new Set(game.teams?.[winnerTeam] || []);
  const scoreDeltas = {};

  Object.keys(players).forEach((uid) => {
    const delta = winners.has(uid) ? 110 : 35;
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
      board: fullBoard,
      remaining,
      clueLog: finalClueLog,
      currentClue: null,
      lastEvent: reason,
      revealedSummary: {
        gameId: 'codenames',
        winner: 'civilians',
        winnerTeam,
        title: `${winnerTeam === 'red' ? '🔴 紅隊' : '🔵 藍隊'}特務大獲全勝！`,
        reason,
        teams: game.teams,
        spymasters: game.spymasters,
        clueLog: finalClueLog,
        scoreDeltas,
      },
    },
  };
}

/**
 * AI 隊長自動看己方未翻開的詞卡標籤產生聯想線索
 */
export function buildBotCodenamesClue(game, hostMeta) {
  const team = game.activeTeam;
  const tagCounts = {};
  (game.board || []).forEach((tile, idx) => {
    if (tile.revealed) return;
    if (hostMeta?.keymap?.[idx] === team) {
      const tag = hostMeta?.tags?.[idx] || '聯想';
      tagCounts[tag] = (tagCounts[tag] || 0) + 1;
    }
  });
  const sorted = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]);
  if (sorted.length > 0) {
    const [word, cnt] = sorted[0];
    return { word, count: Math.min(3, Math.max(1, cnt)) };
  }
  return { word: '直覺', count: 1 };
}

/**
 * AI 隊員自動挑一張詞卡（約 70% 機率猜中己方特務）
 */
export function pickBotCodenamesTile(game, hostMeta) {
  const team = game.activeTeam;
  const unrevealed = (game.board || []).filter((t) => !t.revealed);
  if (unrevealed.length === 0) return null;
  const own = unrevealed.filter((t) => hostMeta?.keymap?.[t.idx] === team);
  const safeOther = unrevealed.filter((t) => hostMeta?.keymap?.[t.idx] !== team && hostMeta?.keymap?.[t.idx] !== 'assassin');

  if (own.length > 0 && (Math.random() < 0.72 || safeOther.length === 0)) {
    return own[Math.floor(Math.random() * own.length)].idx;
  }
  if (safeOther.length > 0) {
    return safeOther[Math.floor(Math.random() * safeOther.length)].idx;
  }
  return unrevealed[Math.floor(Math.random() * unrevealed.length)].idx;
}
